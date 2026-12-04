/*
 * Index pages: Principles, the levels (Atoms, Molecules, Organisms),
 * Layouts, Patterns, Guides, Explainers and Demos.
 */
import { demoAppLinksMd } from "../demo-views.mjs";
import { ATOMIC_DESIGN_URL, componentLine, CONVENTION_LINK, demoListMd, followsMd, patternLine, patternStatus, principleLink, principleListMd, sortedPatterns } from "../fragments.mjs";
import { plainMd, rewriteRepoLinks, titledLinks } from "../prose.mjs";
import { COMPONENT_GROUPS, LEVELS, sectionPath } from "../taxonomy.mjs";
import { BLOB_URL, escapeMdCell, firstSentence, REPO_URL } from "../util.mjs";
import { edit, md } from "./page.mjs";

/**
 * @typedef {import("../discovery/index.mjs").Model} Model
 * @typedef {import("../discovery/index.mjs").Component} Component
 * @typedef {import("../discovery/index.mjs").ComponentGroup} ComponentGroup
 * @typedef {import("../discovery/index.mjs").Pattern} Pattern
 * @typedef {import("./page.mjs").Block} Block
 * @typedef {import("./page.mjs").Page} Page
 */

/** @param {Model} model @returns {Page} */
export function principlesIndex(model) {
  return {
    path: sectionPath("principles"),
    section: "principles",
    title: "Principles",
    heading: "Principles",
    description: firstSentence(plainMd(model.principles.intro)),
    source: edit("PRINCIPLES.md"),
    blocks: [md(rewriteRepoLinks(model.principles.intro, model)), md(`## Sections\n\n${principleListMd(model)}`)],
  };
}

/** One line on what each component level holds. */
const LEVEL_INTROS = /** @type {Record<string, string>} */ ({
  atoms: "Small additions to the base layer, for what a native element cannot express on its own.",
  molecules: "Small groups of atoms that work as one unit.",
  organisms: "Larger sections of an interface built from molecules and atoms.",
});

/**
 * A component group's README sections: every Our choices bullet, labels
 * kept and with no heading of their own (each bullet says "Our choice:"),
 * and the Not shipped table under its heading.
 * @param {Model} model
 * @param {ComponentGroup} group
 */
function groupDetailsMd(model, group) {
  const readme = model.readmes[group];
  if (!readme) return { choices: "", notShipped: "" };
  const src = `[\`${readme.path}\`](${BLOB_URL}${readme.path})`;
  return {
    choices: readme.choices.length ? `From ${src}:\n\n${readme.choices.map((c) => `- ${titledLinks(model, rewriteRepoLinks(c, model))}`).join("\n")}` : "",
    notShipped: readme.notShipped ? `## Not shipped, and why\n\n${rewriteRepoLinks(readme.notShipped, model)}` : "",
  };
}

/**
 * The index page of one component level (Atoms, Molecules, Organisms):
 * its components, the patterns planned at that level, and the group
 * README's choices.
 * @param {Model} model
 * @param {ComponentGroup} group
 * @returns {Page}
 */
export function levelIndex(model, group) {
  const { title } = /** @type {(typeof COMPONENT_GROUPS)[number]} */ (COMPONENT_GROUPS.find((g) => g.group === group));
  const readme = model.readmes[group];
  const apiLine = (/** @type {Component} */ c) => (c.indexApi ? ` API: ${c.indexApi}.` : "");
  const items = model.components[group].map((c) => `${componentLine(c)}${apiLine(c)}`);
  const patterns = sortedPatterns(model).filter((p) => p.level === group).map(patternLine);
  const empty = !items.length && !patterns.length;
  const milestone = COMPONENT_GROUPS.find((g) => g.group === group)?.milestone;
  /** @type {Block[]} */
  const blocks = [
    md(
      `${LEVEL_INTROS[group] ?? ""} A level of [Atomic Design](${ATOMIC_DESIGN_URL}); APIs follow the [component API convention](site:${CONVENTION_LINK}).`.trim(),
    ),
  ];
  const details = groupDetailsMd(model, group);
  // The list repeats each page's summary, which opens that page's own part of llms-full.txt.
  blocks.push({ ...md(`## Pages\n\n${[...items, ...patterns].join("\n") || `Coming in ${milestone}; see the [components README](${BLOB_URL}css/components/README.md).`}`), inFull: false });
  if (details.choices) blocks.push(md(`## Our choices\n\n${details.choices}`));
  if (details.notShipped) blocks.push(md(details.notShipped));
  return {
    path: sectionPath(group),
    ...(details.choices || details.notShipped ? {} : { inFull: /** @type {const} */ (false) }),
    section: group,
    title,
    heading: title,
    description: empty ? `${title} of domestic-ui: coming in ${milestone}.` : `Every ${title.toLowerCase().replace(/s$/, "")} in domestic-ui${patterns.length ? ", with the patterns planned at this level" : ""}.`,
    source: readme ? edit(readme.path) : edit("css/components/README.md"),
    blocks,
  };
}

/** @param {Model} model @returns {Page} */
export function layoutsIndex(model) {
  const layoutPatterns = sortedPatterns(model).filter((p) => p.level === "layouts");
  return {
    path: sectionPath("layouts"),
    inFull: false,
    section: "layouts",
    title: "Layouts",
    heading: "Layouts",
    description: "Layout primitives and planned page layouts of domestic-ui.",
    source: edit(model.layouts[0]?.cssPath ?? "PRINCIPLES.md"),
    blocks: [
      md(`Layout primitives arrange their children and nothing else ([Layout primitives](site:${principleLink(model, "layout-primitives")})). Each is one class or attribute, tuned with custom properties.`),
      md(`## Primitives\n\nArrange the children of one element.\n\n${model.layouts.map(componentLine).join("\n")}`),
      ...(layoutPatterns.length ? [md(`## Page layouts\n\nWhole-page and whole-region arrangements built from the primitives.\n\n${layoutPatterns.map(patternLine).join("\n")}`)] : []),
    ],
  };
}

const patternIntroMd = `Each pattern follows a native HTML element or a [WAI-ARIA APG pattern](https://www.w3.org/WAI/ARIA/apg/patterns/) where one exists. Otherwise it stays close to plain HTML and is labeled **Our choice**.`;

/** @param {Model} model @returns {Page} */
export function patternsIndex(model) {
  // The Status column only while something is still planned.
  const planned = model.patterns.some((p) => !p.available);
  const row = (/** @type {Pattern} */ p) => `| [${p.title}](site:${p.sitePath}) |${planned ? ` ${patternStatus(p)} |` : ""} ${escapeMdCell(p.standards.length ? followsMd(p) : "Our choice")} |`;
  // Grouped by level, as in the sidebar.
  const levels = LEVELS.filter((l) => model.patterns.some((p) => p.level === l.level));
  const guide = model.guides[0];
  const guideMd = guide ? ` Step by step: [${guide.title}](site:${guide.sitePath}).` : "";
  return {
    path: sectionPath("patterns"),
    inFull: false,
    section: "patterns",
    title: "Patterns",
    heading: "Patterns",
    description: "Planned and available interface patterns, from site navigation to app shells, with the standard each one follows.",
    source: { href: `${REPO_URL}/tree/main/site/content/patterns`, label: "Browse the pattern registry on GitHub" },
    blocks: [
      md(`${patternIntroMd}${guideMd}`),
      ...levels.map((l) => {
        const rows = sortedPatterns(model).filter((p) => p.level === l.level).map(row);
        const head = planned ? "| Pattern | Status | Follows |\n| --- | --- | --- |" : "| Pattern | Follows |\n| --- | --- |";
        return md(`## ${l.title}\n\n${head}\n${rows.join("\n")}`);
      }),
    ],
  };
}

/** @param {Model} model */
const guideListMd = (model) => model.guides.map((g) => `- [${g.title}](site:${g.sitePath}): ${g.summary}`).join("\n") || "No guides yet.";

/** @param {Model} model @returns {Page} */
export function guidesIndex(model) {
  return {
    path: sectionPath("guides"),
    inFull: false,
    section: "guides",
    title: "Guides",
    heading: "Guides",
    description: "Step-by-step guides for building with domestic-ui.",
    source: { href: `${REPO_URL}/tree/main/site/content/guides`, label: "Browse the guides source on GitHub" },
    blocks: [md(guideListMd(model))],
  };
}

/** @param {Model} model @returns {Page} */
export function explainersIndex(model) {
  return {
    path: sectionPath("explainers"),
    section: "explainers",
    title: "Explainers",
    heading: "Explainers",
    description: "Proposals, in the W3C TAG explainer format, for the patterns that have no native element and no APG pattern.",
    source: edit("explainers/README.md"),
    blocks: [md(model.explainersReadme ? titledLinks(model, rewriteRepoLinks(model.explainersReadme, model)) : "No explainers yet.")],
  };
}

/**
 * The Views section on demos.html: one item per view, in the format of the
 * app list, with each app's source on GitHub.
 * @param {Model} model
 * @returns {Block[]}
 */
function demoViewsBlocks(model) {
  const data = model.demoViews;
  if (!data) return [];
  const live = (/** @type {typeof data.views[number]} */ v) => (v.livePath ? `[Open live](site:${v.livePath}). ` : "");
  const note = `The plain HTML views run live on this site (each **Open live** link). The framework apps need a build; run them locally as [\`demos/README.md\`](${BLOB_URL}demos/README.md) explains.`;
  const items = data.views.map((v) => `- **${v.title}**: ${v.description} ${live(v)}Source: ${demoAppLinksMd(data, v)}.`);
  return [md(`## Views\n\n${note}\n\n${items.join("\n")}`)];
}

/** @param {Model} model @returns {Page} */
export function demosPage(model) {
  const intro = model.demosIntro ? `${rewriteRepoLinks(model.demosIntro, model)}\n\n` : "";
  return {
    path: sectionPath("demos"),
    inFull: false,
    section: "demos",
    title: "Demos",
    heading: "Demos",
    description: model.demos.length ? "Demo apps in demos/ that use domestic-ui, each with a link to its source on GitHub." : "Demo apps: coming in M5.",
    source: { href: `${REPO_URL}/tree/main/demos`, label: "Browse demos/ on GitHub" },
    blocks: [
      md(
        model.demos.length
          ? `${intro}Source and run instructions are on GitHub.\n\n${demoListMd(model)}`
          : "Coming in M5.",
      ),
      ...demoViewsBlocks(model),
    ],
  };
}
