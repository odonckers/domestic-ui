/*
 * Pages written in Markdown elsewhere in the repository: Getting started,
 * each principle, guide and explainer, Web components, Contributing and
 * Changelog.
 */
import { allComponents } from "../discovery/index.mjs";
import { ATOMIC_DESIGN_URL, componentLine, conventionMd, installMd, layersMd, patternLine, themingMd } from "../fragments.mjs";
import { shiftHeadings, tokenize } from "../markdown.mjs";
import { plainMd, rewriteRepoLinks, titledLinks } from "../prose.mjs";
import { COMPONENT_GROUPS, sectionPath } from "../taxonomy.mjs";
import { BLOB_URL, EDIT_URL, escapeHtml, fence, firstSentence, REPO_URL } from "../util.mjs";
import { vocabularyMd } from "../vocabulary.mjs";
import { edit, md } from "./page.mjs";
import { liveExampleBlocks } from "./reference.mjs";

/**
 * @typedef {import("../discovery/index.mjs").Model} Model
 * @typedef {import("../discovery/index.mjs").Component} Component
 * @typedef {import("../discovery/index.mjs").Guide} Guide
 * @typedef {import("./page.mjs").HtmlContext} HtmlContext
 * @typedef {import("./page.mjs").Page} Page
 */

/**
 * A one-line description of a principle: the first sentence of its first
 * paragraph or list item, or, when it opens with a table, that table's
 * first column ("Class: .stack, .cluster, .grid.").
 * @param {string} body
 */
function firstSentenceOf(body) {
  for (const block of tokenize(body)) {
    if (block.type === "paragraph") return firstSentence(plainMd(block.text)).replace(/:$/, ".");
    if (block.type === "list") return firstSentence(plainMd(block.items[0].text)).replace(/:$/, ".");
    if (block.type === "table") {
      const [head, ...rows] = block.rows;
      return `${plainMd(head[0])}: ${rows.map((r) => plainMd(r[0])).join(", ")}.`;
    }
  }
  return "";
}

/**
 * The live examples the home hero shows, by source and snippet name: a
 * field, cards and a table, rendered from their own snippets (no copies).
 */
const HERO_SNIPPETS = [
  ["examples/atoms/field.html", "With a hint"],
  ["examples/molecules/card.html", "Cards in a grid"],
  ["examples/organisms/data-table.html", "Sortable table"],
];

/**
 * The home hero: the value in one line, Get started as the one primary
 * action and GitHub as secondary, the rest of the intro, then live renders
 * of three snippets. Its Markdown twin is the intro alone.
 * @param {Model} model
 * @param {HtmlContext} ctx
 */
function heroHtml(model, ctx) {
  const intro = model.intro.replace(/\s+/g, " ").trim();
  const lead = firstSentence(intro);
  const rest = intro.slice(lead.length).trim();
  // A preview whose snippet is missing (a fork, a fixture repo) is left out, never an error.
  const frames = HERO_SNIPPETS.flatMap(([source, name]) => {
    const s = model.snippets.find((x) => x.source === source && x.name === name);
    if (!s?.live) return [];
    return `<iframe class="example-frame" data-live data-preview src="${escapeHtml(ctx.link(s.live))}" title="Live example: ${escapeHtml(name)}" loading="lazy"></iframe>`;
  });
  return `<div class="docs-hero">
<p class="docs-hero-lead">${ctx.inline(lead)}</p>
<p class="docs-hero-actions"><a href="#install-and-use" data-button="primary">Get started</a> <a href="${REPO_URL}" data-button="secondary">GitHub</a></p>
${rest ? `<p>${ctx.inline(rest)}</p>` : ""}
${frames.length ? `<div class="docs-hero-preview" role="group" aria-label="Live examples">
${frames.join("\n")}
</div>` : ""}
</div>`;
}

/** @param {Model} model @returns {Page} */
export function homePage(model) {
  return {
    path: sectionPath("home"),
    section: "home",
    title: "Getting started",
    heading: "domestic-ui",
    description: firstSentence(plainMd(model.intro)),
    source: edit("site/content/readme-intro.md"),
    blocks: [
      { md: model.intro, html: (/** @type {HtmlContext} */ ctx) => heroHtml(model, ctx) },
      md(`## Install and use\n\n${installMd(model)}`),
      md(`## Layer order\n\n${layersMd(model)}`),
      md(`## Theming\n\n${themingMd(model)}`),
      md(`## Component API\n\n${conventionMd(model)}`),
      md(`## How these docs are organized

${organizationMd(model)}`),
      md(`## For coding agents

[llms.txt](site:llms.txt) ([format](https://llmstxt.org/)) indexes these docs; [llms-full.txt](site:llms-full.txt) has every page. Each page has a Markdown twin: same path, \`.md\`.`),
    ],
  };
}

/** How the sidebar is organized, in one paragraph. @param {Model} model */
const organizationMd = (model) => {
  const levels = COMPONENT_GROUPS.map(({ group, title }) => `[${title.toLowerCase()}](site:${group}/index.html)`);
  return `The sidebar follows Brad Frost's [Atomic Design](${ATOMIC_DESIGN_URL}): [tokens](site:tokens/index.html), then [base elements](site:${model.base.sitePath}) and [layouts](site:layouts/index.html), then ${levels.slice(0, -1).join(", ")} and ${levels.at(-1)}. [Patterns](site:patterns/index.html) combine them, and [web components](site:${sectionPath("web-components")}) add the behavior HTML lacks. The [principles](site:principles/index.html) explain each choice; [explainers](site:explainers/index.html) cover the patterns no standard does.`;
};

/**
 * @param {Model} model
 * @param {Model["principles"]["sections"][number]} s
 * @returns {Page}
 */
export function principlePage(model, s) {
  // A principle shows the snippets that name it (page="principles/theming"), after its text.
  const snippets = model.principleSnippets[s.sitePath] ?? [];
  return {
    path: s.sitePath,
    section: "principles",
    title: s.title,
    heading: s.title,
    description: firstSentenceOf(s.body) || s.title,
    source: edit("PRINCIPLES.md"),
    blocks: [md(shiftHeadings(rewriteRepoLinks(s.body, model), -1)), ...(snippets.length ? liveExampleBlocks(model, snippets) : [])],
    snippets,
  };
}

/**
 * Expand the generated lines of a guide, so its status never goes stale:
 *   {{patterns: tabs, disclosure}}  those patterns with their status, then which are not available yet
 *   {{layouts}}                     the layout primitives
 *   {{vocabulary}}                  every documented attribute, word, class, element and knob (site/lib/vocabulary.mjs)
 *   {{page: examples/pages/x.html}} that whole file as an HTML code block, so the markup has one home
 * @param {Model} model
 * @param {Guide} g
 */
function expandGuide(model, g) {
  return g.body.replace(/^\{\{\s*(patterns|layouts|vocabulary|page)\s*(?::\s*([^}]*))?\}\}[ \t]*$/gm, (_, /** @type {string} */ kind, /** @type {string} */ args = "") => {
    if (kind === "layouts") return model.layouts.map(componentLine).join("\n");
    if (kind === "vocabulary") {
      /** @type {Map<string, string>} css path → docs page */
      const pages = new Map();
      for (const c of allComponents(model)) if (c.ownCss) pages.set(c.cssPath, c.sitePath);
      for (const p of model.patterns) for (const css of p.cssPaths) if (!pages.has(css)) pages.set(css, p.sitePath);
      // Scopes set on any element are documented with the tokens, not on a component page.
      const fallback = (/** @type {string} */ file) => {
        if (file.startsWith("themes/")) return "principles/themes.html";
        return /^(tokens|base)\//.test(file) ? "principles/theming.html" : null;
      };
      return vocabularyMd(model.vocabulary, (file) => pages.get(`css/${file}`) ?? fallback(file));
    }
    if (kind === "page") {
      // Read and checked by discovery (./discovery/content.mjs).
      const file = args.trim();
      const html = g.embeds[file].trimEnd();
      return `[\`${file}\`](${BLOB_URL}${file}):\n\n${fence(html, "html")}`;
    }
    const list = args
      .split(",")
      .map((/** @type {string} */ s) => s.trim())
      .filter(Boolean)
      .map((/** @type {string} */ slug) => {
        const p = model.patterns.find((x) => x.slug === slug);
        if (!p) throw new Error(`${g.contentPath}: no pattern "${slug}" in site/content/patterns/`);
        return p;
      });
    const coming = list.filter((p) => !p.available).map((p) => `${p.title} (${p.milestone})`);
    let status = `Not available yet: ${coming.join(", ")}.`;
    if (!coming.length) status = "All of these are available.";
    else if (coming.length === list.length) status = `None of these are available yet: ${coming.join(", ")}.`;
    return `${list.map(patternLine).join("\n")}\n\n${status}`;
  });
}

/** @param {Model} model @param {Guide} g @returns {Page} */
export function guidePage(model, g) {
  return {
    path: g.sitePath,
    ...(g.full ? {} : { inFull: /** @type {const} */ (false) }),
    section: "guides",
    title: g.title,
    heading: g.title,
    description: plainMd(g.summary),
    source: edit(g.contentPath),
    blocks: [md(rewriteRepoLinks(expandGuide(model, g), model))],
  };
}

/**
 * The README's five-column Index table, one "###" section per element:
 * why it exists, then its CSS, example and source as one line. A wide
 * table squeezed the prose column to a few words a line.
 * @param {string} readme
 */
function indexAsSections(readme) {
  const table = tokenize(readme).find((b) => b.type === "table" && /^Element$/i.test(b.rows[0]?.[0]?.trim() ?? "") && b.rows[0].length >= 5);
  if (!table || table.type !== "table") return readme;
  const [, ...rows] = table.rows;
  const sections = rows.map(([element, file, why, css, example]) =>
    `### ${element.trim()}\n\n${why.trim()}\n\nStyles: ${css.trim()}. Example: ${example.trim()}. Source: ${file.trim()}.`,
  );
  return readme.replace(table.raw, sections.join("\n\n"));
}

/**
 * web-components/README.md as a docs page: the rule, the index and the
 * events of every custom element.
 * @param {Model} model
 * @returns {Page}
 */
export function webComponentsPage(model) {
  return {
    path: sectionPath("web-components"),
    section: "web-components",
    title: "Web components",
    heading: "Web components",
    description: "The custom elements domestic-ui ships for what HTML cannot do yet: what each one adds, its events and how to load it.",
    source: edit("web-components/README.md"),
    blocks: [
      md(
        model.webComponentsReadme
          ? `Each element's attributes, keyboard and accessibility are on the page of the pattern it enhances.\n\n${titledLinks(model, rewriteRepoLinks(indexAsSections(model.webComponentsReadme), model))}`
          : "No web components yet: every pattern works with HTML and CSS alone.",
      ),
    ],
  };
}

/**
 * One explainer, rendered read-only from explainers/<slug>.md.
 * @param {Model} model
 * @param {import("../discovery/index.mjs").Explainer} e
 * @returns {Page}
 */
export function explainerPage(model, e) {
  let firstPara;
  for (const b of tokenize(e.body)) {
    if (b.type === "paragraph" && !/^Status:/.test(b.text)) {
      firstPara = b;
      break;
    }
  }
  return {
    path: e.sitePath,
    section: "explainers",
    title: `${e.title} explainer`,
    navLabel: e.title,
    heading: e.title,
    description: firstPara ? firstSentence(plainMd(firstPara.text)) : `The ${e.title} explainer.`,
    source: edit(e.path),
    blocks: [md(titledLinks(model, rewriteRepoLinks(e.body, model)))],
  };
}

/**
 * A repository Markdown file rendered read-only: its H1 is the page
 * heading, relative links go to the matching site page or GitHub.
 * @param {Model} model
 * @param {string} file "CONTRIBUTING.md"
 * @param {string} text the file's content, "" when missing
 * @param {"contributing" | "changelog"} section
 * @returns {Page}
 */
export function repoFilePage(model, file, text, section) {
  const title = section === "contributing" ? "Contributing" : "Changelog";
  const h1 = text.match(/^#\s+(.+)$/m)?.[1].trim() ?? title;
  // A release heading with nothing under it (an empty "[Unreleased]") is left out.
  const body = text
    .replace(/^#\s+.+\n+/m, "")
    .replace(/^##\s+.+\n+(?=##\s|$(?![\s\S]))/gm, "")
    .trim();
  const note = `From [\`${file}\`](${BLOB_URL}${file}); [edit ${file} on GitHub](${EDIT_URL}${file}).`;
  return {
    path: sectionPath(section),
    inFull: false,
    section,
    title,
    heading: h1,
    description: body ? firstSentence(plainMd(tokenize(body).find((b) => b.type === "paragraph")?.text ?? title)) : `${file} is not written yet.`,
    source: edit(file),
    blocks: [md(note), md(body ? rewriteRepoLinks(body, model) : `There is no \`${file}\` yet.`)],
  };
}
