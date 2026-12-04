/*
 * Patterns: the handwritten registry in site/content/patterns/. A pattern
 * owns its file names, so a matching component or layout file fills in the
 * pattern page instead of getting a page of its own.
 */
import { headerComment, htmlKeyboard, parseHeader, parseKeyboard } from "../css-comments.mjs";
import { LEVELS } from "../taxonomy.mjs";
import { cssDoc } from "./components.mjs";
import { parseFrontMatter, specsFrom, str, strList, titleFromName } from "./text.mjs";

/**
 * @typedef {import("./text.mjs").Spec} Spec
 * @typedef {import("./components.mjs").Key} Key
 * @typedef {import("./snippets.mjs").Snippet} Snippet
 * @typedef {(typeof LEVELS)[number]["level"]} Level
 *
 * @typedef {object} Pattern
 * @property {string} slug
 * @property {string} title
 * @property {string} summary     Markdown
 * @property {string} milestone   M3 | M3b
 * @property {Level} level
 * @property {Spec[]} standards   the standards it follows (label is Markdown)
 * @property {string} ourChoice   Markdown, only when no standard exists
 * @property {Spec[]} specs       further reading
 * @property {string[]} seeAlso   extra See also lines, Markdown (site: links to related pages)
 * @property {Key[]} keyboard     resolved: example comment, else CSS header, else front matter
 * @property {"example" | "css" | "front matter" | ""} keyboardFrom
 * @property {string[]} names     file names (without extension) that fill it in
 * @property {string[]} examplePaths matching example pages
 * @property {string[]} cssPaths  matching CSS files
 * @property {import("../css-comments.mjs").HeaderDoc | null} doc header comment of the first CSS file
 * @property {Snippet[]} snippets
 * @property {boolean} available  true once an example page or CSS file exists
 * @property {string} body        Markdown after the front matter
 * @property {string} contentPath
 * @property {string} sitePath
 *
 * @typedef {{ path: string, slug: string, data: Record<string, string | string[]>, body: string, names: string[] }} PatternFile
 */

/** Where a pattern's example page is looked for, in order. */
const PATTERN_EXAMPLE_DIRS = /** @type {const} */ (["molecules", "organisms", "layouts", "layout", "patterns"]);

/**
 * The registry files, each with the file names it owns: its slug and its `sources`.
 * @param {import("./repo.mjs").Repo} repo
 * @returns {PatternFile[]}
 */
export function loadPatternFiles(repo) {
  return repo.list("site/content/patterns", ".md").map((f) => {
    const path = `site/content/patterns/${f}`;
    const slug = f.replace(/\.md$/, "");
    const { data, body } = parseFrontMatter(repo.read(path));
    const names = [slug, ...strList(data.sources).map((s) => s.replace(/\.(?:html|css)$/, ""))];
    return { path, slug, data, body, names: [...new Set(names)] };
  });
}

/**
 * Keyboard notes: the first example page's Keyboard comment, else the first
 * CSS header's Keyboard block, else the registry's list.
 * @param {import("./repo.mjs").Repo} repo
 * @param {string[]} examplePaths
 * @param {string[]} cssPaths
 * @param {unknown} declared the front matter `keyboard` value
 * @returns {{ keyboard: Key[], keyboardFrom: Pattern["keyboardFrom"] }}
 */
function keyboardOf(repo, examplePaths, cssPaths, declared) {
  /** @type {[Pattern["keyboardFrom"], () => Key[][]][]} */
  const sources = [
    ["example", () => examplePaths.map((p) => htmlKeyboard(repo.read(p)))],
    ["css", () => cssPaths.map((p) => parseHeader(headerComment(repo.read(p))).keyboard)],
    ["front matter", () => [parseKeyboard(strList(declared))]],
  ];
  for (const [from, lists] of sources) {
    const keyboard = lists().find((k) => k.length);
    if (keyboard) return { keyboard, keyboardFrom: from };
  }
  return { keyboard: [], keyboardFrom: "" };
}

/**
 * @param {import("./repo.mjs").Repo} repo
 * @param {PatternFile} file
 * @param {string[]} allCss every CSS file under css/ except base and reset
 * @returns {Pattern}
 */
function pattern(repo, { path, slug, data, body, names }, allCss) {
  const examplePaths = names.flatMap((n) => PATTERN_EXAMPLE_DIRS.map((d) => `examples/${d}/${n}.html`)).filter(repo.exists);
  const cssPaths = names.flatMap((n) => allCss.filter((p) => p.endsWith(`/${n}.css`)));
  const level = LEVELS.find((l) => l.singular === str(data.level) || l.level === str(data.level))?.level;
  if (!level) throw new Error(`${path}: level must be one of ${LEVELS.map((l) => l.singular).join(", ")}`);
  const milestone = str(data.milestone);
  if (!/^M\d+b?$/.test(milestone)) throw new Error(`${path}: milestone must look like M3 or M3b`);
  const standards = specsFrom(strList(data.standard), []);
  const ourChoice = str(data["our-choice"]);
  if (!standards.length && !ourChoice) throw new Error(`${path}: needs a standard or an our-choice line`);
  return {
    slug,
    title: str(data.title) || titleFromName(slug),
    summary: str(data.summary),
    milestone,
    level,
    standards,
    ourChoice,
    specs: specsFrom(strList(data.specs), []),
    seeAlso: strList(data["see-also"]),
    ...keyboardOf(repo, examplePaths, cssPaths, data.keyboard),
    names,
    examplePaths,
    cssPaths,
    doc: cssPaths[0] ? cssDoc(repo, cssPaths[0]) : null,
    snippets: [],
    available: examplePaths.length > 0 || cssPaths.length > 0,
    body,
    contentPath: path,
    sitePath: `patterns/${slug}.html`,
  };
}

/**
 * @param {import("./repo.mjs").Repo} repo
 * @param {PatternFile[]} files
 */
export function loadPatterns(repo, files) {
  // Every CSS file under css/ except css/base/ and css/reset/.
  const allCss = repo.walk("css", ".css").filter((p) => !/^css\/(?:base|reset)\//.test(p));
  return files.map((f) => pattern(repo, f, allCss));
}
