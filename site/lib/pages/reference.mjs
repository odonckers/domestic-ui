/*
 * Element and pattern pages: the shared reference outline (site/README.md,
 * "Page structure") with live examples, attributes, keyboard,
 * accessibility, specifications and See also.
 */
import { apiMd, labelledMd } from "../api-table.mjs";
import { specName } from "../css-comments.mjs";
import { demoViewMd } from "../demo-views.mjs";
import { diagramBlock, diagramName } from "../diagrams.mjs";
import { CONVENTION_LINK, ourChoiceMd, patternNavNote, principleLink, specLink, specListMd, summaryMd } from "../fragments.mjs";
import { inline } from "../markdown.mjs";
import { commentMd, pageTitle, plainMd, rewriteRepoLinks, sentences, withoutUrls } from "../prose.mjs";
import { LEVELS, sectionPath } from "../taxonomy.mjs";
import { BLOB_URL, escapeHtml, escapeMdCell, fence, mdCode, REPO_URL } from "../util.mjs";
import { edit, md } from "./page.mjs";

/**
 * @typedef {import("../discovery/index.mjs").Model} Model
 * @typedef {import("../discovery/index.mjs").Component} Component
 * @typedef {import("../discovery/index.mjs").Pattern} Pattern
 * @typedef {import("../discovery/index.mjs").Snippet} Snippet
 * @typedef {import("./page.mjs").HtmlContext} HtmlContext
 * @typedef {import("./page.mjs").Block} Block
 * @typedef {import("./page.mjs").Page} Page
 * @typedef {import("../css-comments.mjs").HeaderDoc} HeaderDoc
 */

/**
 * A layout header comment sentence dropped from its page: examples/ is not
 * published, and the live example is on the page itself.
 */
const STALE_LAYOUT_NOTE = "Live examples are in examples/base.html#layout.";

/** Snippets that open something in the top layer need a taller frame. */
const TALL_RE = /<dialog\b|\spopover\b|<dui-(?:menu|toaster|tooltip)\b/;

/**
 * The live example: per snippet, its name, its render (an iframe of its
 * build-generated page under live/, see ./live.mjs) and directly below, its
 * markup from the same text (HTML: <pre data-snippet>; Markdown: a
 * long-enough fence). A head snippet (a theme's <style>) has no render of its
 * own: it follows the first render of its example, which loads it.
 * @param {Model} model
 * @param {Snippet[]} snippets owned by the page, in the order shown (ownedBy() in ../discovery/snippets.mjs)
 * @param {string[]} [usedIn] docs pages that use it, when it has no snippet of its own
 * @returns {Block[]}
 */
export function liveExampleBlocks(model, snippets, usedIn = []) {
  if (!snippets.length) {
    const used = usedIn.map((p) => `[${pageTitle(model, p)}](site:${p})`);
    return [md(`## Live example\n\nNone yet.${used.length ? ` Used in ${used.join(", ")}.` : ""}`)];
  }
  return [
    { md: "## Live example", html: (ctx) => ctx.heading(2, "Live example") },
    ...snippets.map((s) => {
      const note = s.head ? "In the `<head>` of the live example above." : "";
      const about = s.note ?? "";
      return {
        md: `### ${s.name}\n\n${about ? `${about}\n\n` : ""}${note ? `${note}\n\n` : ""}${fence(s.code, "html")}`,
        html: (/** @type {HtmlContext} */ ctx) =>
          [
            ctx.heading(3, s.name),
            ...(about ? [`<p>${ctx.inline(about)}</p>`] : []),
            s.live
              ? `<iframe class="example-frame" data-live${TALL_RE.test(s.code) ? " data-tall" : ""} src="${escapeHtml(ctx.link(s.live))}" title="Live example: ${escapeHtml(s.name)}"></iframe>`
              : `<p>${inline(note)}</p>`,
            `<pre data-snippet="${escapeHtml(s.source)}" data-scroll="inline" role="region" tabindex="0" aria-label="Markup: ${escapeHtml(s.name)}"><code>${escapeHtml(s.code)}</code></pre>`,
          ].join("\n"),
      };
    }),
  ];
}

/**
 * The header diagram under the lead (summary and Our choice line), before
 * the first section; none when the file is missing, which build.mjs reports.
 * @param {Model} model
 * @param {string | undefined} name
 * @returns {Block[]}
 */
function leadDiagram(model, name) {
  const d = name ? model.diagrams.get(name) : undefined;
  return d ? [diagramBlock(d)] : [];
}

/**
 * The shared outline of every element and pattern page (site/README.md,
 * "Page structure"): Live example; Attributes (or API) with ### labelled
 * blocks (States, Sizes, Focus, Motion, …) and ### Keyboard; Accessibility;
 * Specifications; See also. "How other systems do it" is added last by
 * ./other-systems.mjs. Empty sections are left out.
 * @param {{ live: Block[], apiTitle: string, api: string, choices: string[], labelled: { label: string, text: string }[], keyboard: string, a11y: string, specs: string, seeAlso: string[] }} parts
 * @returns {Block[]}
 */
function referenceBlocks({ live, apiTitle, api, choices, labelled, keyboard, a11y, specs, seeAlso }) {
  /** @type {Block[]} */
  const blocks = [...live];
  const h3s = [...labelled.map((b) => `### ${b.label}\n\n${labelledMd(withoutUrls(b.text), commentMd)}`), ...(keyboard ? [`### Keyboard\n\n${keyboard}`] : [])];
  if (api || choices.length || h3s.length) {
    blocks.push(md(`## ${apiTitle}${api ? `\n\n${api}` : ""}`));
    // Each bullet keeps its "Our choice:" label (no heading of its own).
    if (choices.length) blocks.push({ ...md(choices.map((x) => `- ${x}`).join("\n")), inFull: false });
    if (h3s.length) blocks.push(md(h3s.join("\n\n")));
  }
  if (a11y) blocks.push(md(`## Accessibility\n\n${a11y}`));
  if (specs) blocks.push(md(`## Specifications\n\n${specs}`));
  if (seeAlso.length) blocks.push(md(`## See also\n\n${seeAlso.map((x) => `- ${x}`).join("\n")}`));
  return blocks;
}

/**
 * The page a component page sits under, linked first under See also: its
 * level's index, or Base elements for a utility; none for Base elements.
 * @param {Model} model
 * @param {Component} c
 */
function parentOf(model, c) {
  if (c.group === "base") return null;
  if (c.group === "utilities") return { title: "Base elements", path: model.base.sitePath };
  const level = /** @type {(typeof LEVELS)[number]} */ (LEVELS.find((l) => l.level === c.group));
  return { title: level.title, path: sectionPath(c.group) };
}

/**
 * The See also line naming the demo views that use a page, with each app's
 * source file. Empty when no view lists the page.
 * @param {Model} model
 * @param {string} sitePath "patterns/nav.html"
 * @returns {string[]}
 */
function demosLine(model, sitePath) {
  const data = model.demoViews;
  if (!data) return [];
  const page = sitePath.replace(/\.html$/, "");
  const views = data.views.filter((v) => v.pages.includes(page));
  return views.length ? [`Demos: ${views.map((v) => demoViewMd(data, v, page)).join("; ")}`] : [];
}

/** Keys as <kbd>, one per alternative ("Left Arrow / Right Arrow"). @param {string} key @param {boolean} markdown */
const kbdMd = (key, markdown) =>
  key
    .split(/\s+\/\s+/)
    .map((k) => `<kbd>${markdown ? k : commentMd(k)}</kbd>`)
    .join(" / ");

/** A Key | Action table. @param {{ key: string, action: string }[]} keys @param {boolean} markdown the notes are Markdown already */
const keyboardTable = (keys, markdown) =>
  `| Key | Action |\n| --- | --- |\n${keys.map((k) => `| ${escapeMdCell(kbdMd(k.key, markdown))} | ${escapeMdCell(markdown ? k.action : commentMd(k.action))} |`).join("\n")}`;

/**
 * Keyboard notes: the Keyboard block of the example page or CSS header,
 * else the registry's list, else one line pointing at the standard's
 * keyboard section; "" when there is no standard to point at.
 * @param {Pattern} p
 */
function keyboardMd(p) {
  if (p.keyboard.length) return keyboardTable(p.keyboard, p.keyboardFrom === "front matter");
  const apg = p.standards.find((s) => s.url.startsWith("https://www.w3.org/WAI/ARIA/apg/"));
  if (apg) return `See the keyboard section of the ${specLink(apg)}.`;
  if (p.standards.length) return `Native keyboard behavior; see ${specLink(p.standards[0])}.`;
  return "";
}

/**
 * A component's Attributes (or API) section: the index row's cell as
 * written, the CSS header's API block as tables, the inline API lines, the
 * base files, then the notes that Accessibility does not repeat.
 * @param {Model} model
 * @param {Component} c
 */
function componentApiMd(model, c) {
  const api = [];
  if (c.group === "base") api.push("None: write semantic HTML.");
  if (c.indexApi) api.push(c.indexApi);
  if (c.api) api.push(apiMd(c.api, commentMd));
  if (c.apiInline.length) api.push(c.apiInline.map((line) => `- ${mdCode(line)}`).join("\n"));
  if (c.files.length) {
    const rows = c.files.map((f) => `| [${mdCode(f.path)}](${BLOB_URL}${f.path}) | ${escapeMdCell(commentMd(f.summary)) || "–"} |`);
    api.push(`| File | Covers |\n| --- | --- |\n${rows.join("\n")}`);
  }
  if (c.notesFromOverride) return [...api, ...(c.notes.length ? [c.notes.map((n) => `- ${rewriteRepoLinks(n, model)}`).join("\n")] : [])].join("\n\n");
  const a11ySentences = new Set(sentences(c.a11yFromOverride ? "" : c.a11y));
  const kept = (/** @type {string} */ s) => !a11ySentences.has(s) && !(c.group === "layouts" && s === STALE_LAYOUT_NOTE);
  const notes = c.notes
    .map((n) => withoutUrls(sentences(n).filter(kept).join(" ")))
    .filter((n) => /\w/.test(n))
    .map(commentMd);
  return [...api, ...notes].join("\n\n");
}

/**
 * A component's Accessibility section: the override's text, else the
 * header comment's sentences as a list.
 * @param {Model} model
 * @param {Component} c
 */
function componentA11yMd(model, c) {
  if (!c.ownCss) return `- Styled by the base layer; see [Base elements](site:${model.base.sitePath}).`;
  if (c.a11yFromOverride) return rewriteRepoLinks(c.a11y, model);
  return sentences(c.a11y)
    .map((s) => withoutUrls(s))
    .filter((s) => /\w/.test(s))
    .map((s) => `- ${commentMd(s)}`)
    .join("\n");
}

/**
 * The file "Edit this page" opens: the override, else the CSS file (the
 * first base file for Base elements; the index README for a row with no
 * CSS of its own).
 * @param {Component} c
 */
function editPath(c) {
  if (c.overridePath) return c.overridePath;
  if (c.group === "base") return c.files[0]?.path ?? "css/base/document.css";
  return c.ownCss ? c.cssPath : (c.indexPath ?? c.cssPath);
}

/** The "Source:" line: the CSS file or folder, then each example page. @param {Component} c */
function componentSources(c) {
  const cssLink = `[\`${c.cssPath}\`](${BLOB_URL}${c.cssPath})`;
  const css = c.group === "base" ? `[\`css/base/\`](${REPO_URL}/tree/main/css/base)` : `${cssLink}${c.ownCss ? "" : " (base layer; no CSS file of its own)"}`;
  return [css, ...[...new Set(c.snippets.map((s) => s.source))].map((src) => `[\`${src}\`](${BLOB_URL}${src})`)];
}

/** @param {Model} model @param {Component} c */
function componentSeeAlso(model, c) {
  const level = parentOf(model, c);
  return [
    ...(level ? [`[${level.title}](site:${level.path})`] : []),
    ...(c.group === "base" ? [] : [`[Component API convention](site:${CONVENTION_LINK})`]),
    `[Accessibility baseline](site:${principleLink(model, "accessibility-baseline-wcag-22-aa")})`,
    `Source: ${componentSources(c).join(", ")}`,
    ...demosLine(model, c.sitePath),
  ];
}

/**
 * @param {Model} model
 * @param {Component} c
 * @returns {Page}
 */
export function componentPage(model, c) {
  /** @type {Block[]} */
  const blocks = [md(summaryMd(c))];
  if (c.ourChoice) blocks.push(md(ourChoiceMd(c.ourChoice)));
  // Base elements is an overview of many elements: no single place to draw.
  const diagram = c.group === "base" ? undefined : diagramName(c.sitePath);
  blocks.push(...leadDiagram(model, diagram));

  const isClass = c.group === "layouts" || c.group === "utilities";
  const seeAlso = componentSeeAlso(model, c);
  blocks.push(
    ...referenceBlocks({
      live: liveExampleBlocks(model, c.snippets, c.usedIn),
      apiTitle: isClass ? "API" : "Attributes",
      api: componentApiMd(model, c),
      // In llms-full.txt these bullets appear once, with all the others, on the level index.
      choices: c.indexPath ? c.choices.map((x) => rewriteRepoLinks(x, model)) : [],
      labelled: c.blocks,
      keyboard: c.keyboard.length ? keyboardTable(c.keyboard, false) : "",
      a11y: componentA11yMd(model, c),
      specs: c.specs.length ? specListMd(c.specs) : "",
      seeAlso,
    }),
  );

  return {
    path: c.sitePath,
    // Utilities are listed with the base elements.
    section: c.group === "utilities" ? "base" : c.group,
    title: c.title,
    heading: c.title,
    description: plainMd(summaryMd(c)),
    source: edit(editPath(c)),
    blocks,
    snippets: c.snippets,
    diagram,
  };
}

/** The CSS header's API block as tables, then its inline API lines. @param {HeaderDoc | null} doc */
function patternApiMd(doc) {
  if (!doc) return "";
  const parts = [...(doc.api ? [apiMd(doc.api, commentMd)] : []), ...(doc.apiInline.length ? [doc.apiInline.map((l) => `- ${mdCode(l)}`).join("\n")] : [])];
  return parts.join("\n\n");
}

/** The registry body is the accessibility notes; without one, the CSS header's. @param {Model} model @param {Pattern} p @param {HeaderDoc | null} doc */
function patternA11yMd(model, p, doc) {
  if (!p.available) return "";
  if (p.body) return rewriteRepoLinks(p.body, model);
  const derived = (doc?.a11y ?? []).flatMap(sentences).map(withoutUrls).filter((s) => s.split(/\s+/).length > 3 && !/[<>]/.test(s));
  return derived.map((s) => `- ${commentMd(s)}`).join("\n");
}

/** Standards, specs, then CSS header URLs the page does not already link. @param {Pattern} p @param {HeaderDoc | null} doc */
function patternSpecs(p, doc) {
  const known = new Set([...p.standards, ...p.specs].map((s) => s.url));
  const fromCss = (doc?.urls ?? []).filter((u) => !known.has(u) && !p.body.includes(`(${u})`)).map((url) => ({ label: specName(url), url }));
  return [...p.standards, ...p.specs, ...fromCss];
}

/**
 * A pattern page. Until an example page or CSS file exists it shows only
 * the summary, the standard (or Our choice line) and when it is planned.
 * @param {Model} model
 * @param {Pattern} p
 * @returns {Page}
 */
export function patternPage(model, p) {
  const level = /** @type {(typeof LEVELS)[number]} */ (LEVELS.find((l) => l.level === p.level));
  /** @type {Block[]} */
  const blocks = [md(p.summary)];
  if (p.ourChoice) blocks.push(md(ourChoiceMd(p.ourChoice)));
  if (!p.available) blocks.push(md(`Coming in ${p.milestone}.`));
  const diagram = diagramName(p.sitePath);
  blocks.push(...leadDiagram(model, diagram));

  const doc = p.available ? p.doc : null;
  const specs = patternSpecs(p, doc);
  const seeAlso = [
    `[${level.title}](site:${sectionPath(p.level)})`,
    ...p.seeAlso,
    ...(p.available ? [`Source: ${[...p.cssPaths, ...p.examplePaths].map((s) => `[\`${s}\`](${BLOB_URL}${s})`).join(", ")}`] : []),
    ...demosLine(model, p.sitePath),
  ];
  blocks.push(
    ...referenceBlocks({
      live: p.available ? liveExampleBlocks(model, p.snippets) : [],
      apiTitle: "Attributes",
      api: patternApiMd(doc),
      choices: [],
      labelled: doc?.blocks ?? [],
      keyboard: p.available ? keyboardMd(p) : "",
      a11y: patternA11yMd(model, p, doc),
      specs: specs.length ? specListMd(specs) : "None: no native element or WAI-ARIA APG pattern covers this.",
      seeAlso,
    }),
  );

  return {
    path: p.sitePath,
    // Listed with the elements of its level: a molecule under Molecules, a layout under Layout.
    section: p.level,
    navNote: patternNavNote(p),
    title: p.title,
    heading: p.title,
    description: plainMd(p.summary),
    source: edit(p.contentPath),
    blocks,
    snippets: p.available ? p.snippets : [],
    diagram,
  };
}
