/*
 * Header diagrams: site/assets/diagrams/<slug>.svg, one per element and
 * pattern page, inlined under the page's lead (site/README.md, "Diagrams").
 *
 * The build fails when a reference page has no diagram, a diagram has no
 * page, or a file breaks the rules below: one root <svg> with
 * viewBox="0 0 320 180" and no width or height, role="img" labelled by its
 * <title> ("Where … is used") and described by its <desc> (one sentence),
 * and colours only as currentColor, none, transparent or a semantic
 * var(--dui-…) token. No scripts, styles, classes or links, so the file
 * is safe to inline.
 */
import { unescapeHtml } from "./util.mjs";

/** Where the files are, relative to the repository root. */
export const DIAGRAM_DIR = "site/assets/diagrams";

const VIEWBOX = "0 0 320 180";

/** Over this many bytes a diagram is no longer small and hand-readable. */
const MAX_BYTES = 3072;

/** Attributes that take a colour. */
const COLOR_ATTRS = ["fill", "stroke", "color", "stop-color", "flood-color", "lighting-color"];

/**
 * The fill and stroke values site.css maps in forced colours ("Diagrams" in
 * site/README.md); anything else would keep its token colour there. Strokes
 * also take var(--dui-color-accent-…), which site.css matches by prefix.
 */
const FORCED = {
  fill: ["currentColor", "none", "transparent", "var(--dui-color-surface)", "var(--dui-color-accent-surface)", "var(--dui-color-accent)", "var(--dui-color-backdrop)"],
  stroke: ["currentColor", "none", "var(--dui-color-border)", "var(--dui-color-accent)"],
};

/** Markup that must not be inlined into a docs page. */
const FORBIDDEN = [
  [/<script\b/i, "<script>"],
  [/<style\b/i, "<style>"],
  [/<foreignObject\b/i, "<foreignObject>"],
  [/<image\b/i, "<image>"],
  [/<use\b/i, "<use>"],
  [/\b(?:xlink:)?href\s*=/i, "an href (no external references)"],
  [/\burl\(/i, "url()"],
  [/\sstyle\s*=/i, "a style attribute (use fill and stroke attributes)"],
  [/\sclass\s*=/i, "a class attribute"],
  [/\son[a-z]+\s*=/i, "an event handler attribute"],
  [/#[0-9a-f]{3,8}\b/i, "a hex colour"],
  [/\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color)\(/i, "a colour function (use a var(--dui-…) token)"],
];

/**
 * @typedef {object} Diagram
 * @property {string} name   the file name without .svg: the page's slug
 * @property {string} path   repo-relative path
 * @property {string} svg    the file's text, trimmed
 * @property {string} title  plain text of <title>
 * @property {string} desc   plain text of <desc>
 */

/** The diagram name of a page: the last segment of its path without .html. @param {string} sitePath */
export const diagramName = (sitePath) => sitePath.split("/").pop()?.replace(/\.html$/, "") ?? "";

/**
 * One diagram file. Never throws for content; see checkDiagrams().
 * @param {string} file its name in DIAGRAM_DIR, "button.svg"
 * @param {string} text its content
 * @returns {Diagram}
 */
export function parseDiagram(file, text) {
  const svg = text.trim();
  const plain = (/** @type {string} */ tag) => unescapeHtml(svg.match(new RegExp(`<${tag}\\b[^>]*>([\\s\\S]*?)</${tag}>`))?.[1] ?? "").replace(/\s+/g, " ").trim();
  return { name: file.slice(0, -4), path: `${DIAGRAM_DIR}/${file}`, svg, title: plain("title"), desc: plain("desc") };
}

/** The root <svg>'s attribute reader, or undefined values when there is no root. @param {string} svg */
function rootAttrs(svg) {
  const attrs = svg.match(/^<svg\b([^>]*)>/)?.[1] ?? "";
  return { attrs, get: (/** @type {string} */ name) => attrs.match(new RegExp(`\\s${name}="([^"]*)"`))?.[1] };
}

/** The root <svg> must be alone, sized by viewBox only, and exposed as an image. @param {Diagram} d @returns {string[]} */
function rootProblems(d) {
  const problems = [];
  const { svg } = d;
  if (!/^<svg\b([^>]*)>/.test(svg) || !svg.endsWith("</svg>") || (svg.match(/<svg\b/g) ?? []).length !== 1) problems.push("must be exactly one root <svg>…</svg>, with nothing before or after it");
  const { attrs, get: attr } = rootAttrs(svg);
  if (attr("viewBox") !== VIEWBOX) problems.push(`the root svg needs viewBox="${VIEWBOX}"`);
  if (attr("width") !== undefined || attr("height") !== undefined) problems.push("the root svg must not have width or height (viewBox only; site.css sizes it)");
  if (attr("role") !== "img") problems.push('the root svg needs role="img"');
  if (/\saria-hidden=/.test(attrs)) problems.push("must not be aria-hidden");
  return problems;
}

/** The root's aria-labelledby and aria-describedby, and the <title> and <desc> ids they point at. @param {Diagram} d @returns {string[]} */
function labelProblems(d) {
  const problems = [];
  const { svg } = d;
  const attr = rootAttrs(svg).get;
  const ids = { title: `diagram-${d.name}-title`, desc: `diagram-${d.name}-desc` };
  const shown = (/** @type {string | undefined} */ v) => (v === undefined ? "missing" : `"${v}"`);
  // SVG-AAM: the name is the <title> alone, the description the <desc> (https://www.w3.org/TR/svg-aam-1.0/#mapping_additional_nd).
  const labelledby = attr("aria-labelledby");
  if (labelledby !== ids.title) problems.push(`the root svg needs aria-labelledby="${ids.title}" (the title id alone; it is ${shown(labelledby)})`);
  const describedby = attr("aria-describedby");
  if (describedby !== ids.desc) problems.push(`the root svg needs aria-describedby="${ids.desc}" (the desc id; it is ${shown(describedby)})`);
  if (!new RegExp(`<title id="${ids.title}">`).test(svg)) problems.push(`needs <title id="${ids.title}">`);
  if (!new RegExp(`<desc id="${ids.desc}">`).test(svg)) problems.push(`needs <desc id="${ids.desc}">`);
  return problems;
}

/** The <title> must name the page and the <desc> be one sentence. @param {Diagram} d @param {string[]} names @returns {string[]} */
function wordingProblems(d, names) {
  const problems = [];
  const subject = d.title.match(/^Where (.+) (?:is|are) used$/)?.[1]?.toLowerCase();
  // The name from a word start, so "Where a data table is used" and "Where switches are used" pass.
  if (!subject || !names.some((n) => (` ${subject}`).includes(` ${n.toLowerCase()}`))) {
    problems.push(`<title> must be "Where … is used" (or "are used") and name the page (${names.join(" or ")}); it is "${d.title}"`);
  }
  if (!/^[A-Z][^.]*[^.\s]\.$/.test(d.desc)) problems.push(`<desc> must be one sentence ending in a full stop; it is "${d.desc}"`);
  return problems;
}

/** The problem with one colour attribute, if any. @param {string} name @param {string} value @param {Set<string>} tokens @returns {string | undefined} */
function colorProblem(name, value, tokens) {
  const token = value.match(/^var\((--dui-[a-z0-9-]+)\)$/)?.[1];
  const known = token ? tokens.has(token) : ["currentColor", "none", "transparent"].includes(value);
  if (!known) return `${name}="${value}": use currentColor, none, transparent or var(--dui-…) with a semantic token${token ? ` (${token} is not in css/tokens/semantic.css)` : ""}`;
  const allowed = FORCED[/** @type {keyof typeof FORCED} */ (name)];
  if (allowed && !allowed.includes(value) && !(name === "stroke" && token?.startsWith("--dui-color-accent-"))) {
    return `${name}="${value}": site.css has no forced-colours rule for it; use one of ${allowed.join(", ")}`;
  }
  return undefined;
}

/**
 * Problems with one diagram file.
 * @param {Diagram} d
 * @param {string[]} names the page's names, for the title: its heading and sidebar label
 * @param {Set<string>} tokens semantic token names (css/tokens/semantic.css)
 */
export function diagramProblems(d, names, tokens) {
  const { svg } = d;
  const problems = [...rootProblems(d), ...labelProblems(d), ...wordingProblems(d, names)];
  for (const [re, what] of FORBIDDEN) if (/** @type {RegExp} */ (re).test(svg)) problems.push(`must not contain ${what}`);
  for (const [, name, value] of svg.matchAll(new RegExp(`\\s(${COLOR_ATTRS.join("|")})="([^"]*)"`, "g"))) {
    const problem = colorProblem(name, value, tokens);
    if (problem) problems.push(problem);
  }
  if (!/="var\(--dui-color-accent[a-z-]*\)"/.test(svg)) problems.push("must highlight the element with the accent token (var(--dui-color-accent…))");
  const bytes = Buffer.byteLength(svg);
  if (bytes > MAX_BYTES) problems.push(`is ${bytes} bytes; keep it under ${MAX_BYTES}`);
  return problems;
}

/**
 * Throw when a page that needs a diagram has none, a file has no page, or
 * a file breaks the rules. Pages that need one have `diagram` set.
 * @param {import("./pages/page.mjs").Page[]} pages
 * @param {Map<string, Diagram>} diagrams
 * @param {(page: import("./pages/page.mjs").Page) => string} label the page's sidebar label
 * @param {Set<string>} tokens semantic token names (css/tokens/semantic.css)
 */
export function checkDiagrams(pages, diagrams, label, tokens) {
  const errors = [];
  /** @type {Map<string, typeof pages[number]>} */
  const wanted = new Map();
  for (const p of pages) if (p.diagram) wanted.set(p.diagram, p);
  for (const [name, page] of wanted) if (!diagrams.has(name)) errors.push(`${DIAGRAM_DIR}/${name}.svg: missing; ${page.path} needs a diagram`);
  for (const d of diagrams.values()) {
    const page = wanted.get(d.name);
    if (!page) {
      errors.push(`${d.path}: no element or pattern page is named ${d.name}`);
      continue;
    }
    for (const p of diagramProblems(d, [...new Set([page.heading, label(page)])], tokens)) errors.push(`${d.path}: ${p}`);
  }
  if (errors.length) throw new Error(`${DIAGRAM_DIR} is invalid (see site/README.md, "Diagrams"):\n  ${errors.join("\n  ")}`);
}

/**
 * The page block: the inline svg in a figure, and one line of Markdown.
 * @param {Diagram} d
 */
export function diagramBlock(d) {
  return { md: `_Diagram: ${d.desc}_`, html: () => `<figure class="docs-diagram">\n${d.svg}\n</figure>` };
}
