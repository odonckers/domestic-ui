/*
 * The written content: PRINCIPLES.md, the token files, the example pages,
 * the guides, the explainers, the demo apps and the repository files the
 * docs publish.
 */
import { parseLayerOrder } from "../css-comments.mjs";
import { plainText, splitSections, tokenize } from "../markdown.mjs";
import { COMPONENT_GROUPS } from "../taxonomy.mjs";
import { parseTokenFile, resolveTokens } from "../tokens.mjs";
import { firstSentence, readTitle, slugify, capitalize } from "../util.mjs";
import { parseFrontMatter, readMarkdownDoc, rootLinks, str, titleFromName } from "./text.mjs";

/**
 * @typedef {import("./repo.mjs").Repo} Repo
 * @typedef {{ heading: string, title: string, slug: string, body: string, sitePath: string }} Principle
 * @typedef {{ intro: string, sections: Principle[] }} Principles
 * @typedef {{ path: string, group: string, html: string, title: string, showcase: boolean }} Example
 * @typedef {{ name: string, title: string, path: string, description: string }} Demo
 *
 * @typedef {object} Guide
 * @property {string} slug
 * @property {string} title
 * @property {string} summary
 * @property {string} body       Markdown, with {{patterns: …}}, {{layouts}}, {{vocabulary}} and {{page: …}} lines
 * @property {boolean} full      front matter "full: true": also in llms-full.txt (a reference, not a walkthrough)
 * @property {Record<string, string>} embeds  the example page each {{page: …}} line names: repo path → its text
 * @property {string} contentPath
 * @property {string} sitePath
 *
 * @typedef {object} Explainer
 * @property {string} slug
 * @property {string} title
 * @property {string} body       Markdown without the H1, links repo-relative
 * @property {string} path       "explainers/toast.md"
 * @property {string} sitePath   "explainers/toast.html"
 */

/** "atoms" → "Atoms", from COMPONENT_GROUPS where listed. @param {string} group */
const groupTitle = (group) => COMPONENT_GROUPS.find((g) => g.group === group)?.title ?? titleFromName(group);

/**
 * Examples: examples/*.html and examples/*\/*.html. examples/<group>/index.html
 * is the group's showcase, never a component.
 * @param {Repo} repo
 * @returns {Example[]}
 */
export function loadExamples(repo) {
  return [
    ...repo.list("examples", ".html").map((f) => ({ path: `examples/${f}`, group: "" })),
    ...repo.dirs("examples").flatMap((d) => repo.list(`examples/${d}`, ".html").map((f) => ({ path: `examples/${d}/${f}`, group: d }))),
  ].map((e) => {
    const html = repo.read(e.path);
    const showcase = Boolean(e.group) && e.path.endsWith("/index.html");
    const title = showcase ? `${groupTitle(e.group)} showcase` : readTitle(html).replace(/\s+·\s+domestic-ui$/, "") || e.path;
    return { ...e, html, title, showcase };
  });
}

/**
 * PRINCIPLES.md, one section per "## " heading, and the purpose of each
 * semantic token from its token table.
 * @param {Repo} repo
 */
export function loadPrinciples(repo) {
  const md = repo.read("PRINCIPLES.md");
  const { intro, sections } = splitSections(md, 2);
  /** @type {Principles} */
  const principles = {
    intro: intro.replace(/^#\s+.*\n+/, "").trim(),
    sections: sections.map((s) => {
      const slug = slugify(s.heading);
      return { heading: s.heading, title: plainText(s.heading.replace(/^\d+\.\s+/, "")), slug, body: s.body, sitePath: `principles/${slug}.html` };
    }),
  };
  /** @type {Map<string, string>} */
  const purposes = new Map();
  for (const block of tokenize(md)) {
    if (block.type !== "table") continue;
    for (const [first, second] of block.rows.slice(1)) {
      const name = first?.match(/^`(--dui-[\w-]+)`$/);
      if (name && second) purposes.set(name[1], second);
    }
  }
  return { principles, purposes };
}

/**
 * Every file in css/tokens/, resolved together so semantic values resolve
 * through primitives.
 * @param {Repo} repo
 * @param {Map<string, string>} purposes token name → its purpose in PRINCIPLES.md
 */
export const loadTokenFiles = (repo, purposes) => resolveTokens(repo.list("css/tokens", ".css").map((f) => parseTokenFile(repo.read(`css/tokens/${f}`), `css/tokens/${f}`, purposes)));

/** A guide line that embeds a whole example page: {{page: examples/pages/x.html}}. */
const GUIDE_PAGE_RE = /^\{\{\s*page\s*(?::\s*([^}]*))?\}\}[ \t]*$/gm;

/** @param {Repo} repo @returns {Guide[]} */
export function loadGuides(repo) {
  return repo.list("site/content/guides", ".md").map((f) => {
    const path = `site/content/guides/${f}`;
    const slug = f.replace(/\.md$/, "");
    const { data, body } = parseFrontMatter(repo.read(path));
    /** @type {Record<string, string>} */
    const embeds = {};
    for (const [, arg = ""] of body.matchAll(GUIDE_PAGE_RE)) {
      const file = arg.trim();
      if (!/^examples\/[\w/-]+\.html$/.test(file) || !repo.exists(file)) throw new Error(`${path}: no example "${file}"`);
      embeds[file] = repo.read(file);
    }
    return { slug, title: str(data.title) || titleFromName(slug), summary: str(data.summary), body, full: str(data.full) === "true", embeds, contentPath: path, sitePath: `guides/${slug}.html` };
  });
}

/**
 * Explainers (explainers/*.md): one docs page each, the README as their
 * index. Links are made repo-relative; the H1 is the page heading.
 * @param {Repo} repo
 */
export function loadExplainers(repo) {
  /** @type {Explainer[]} */
  const explainers = repo
    .list("explainers", ".md")
    .filter((f) => f !== "README.md")
    .map((f) => {
      const path = `explainers/${f}`;
      const slug = f.replace(/\.md$/, "");
      const { h1, body } = readMarkdownDoc(repo, path);
      return { slug, title: h1 || titleFromName(slug), body, path, sitePath: `explainers/${slug}.html` };
    });
  return { explainers, explainersReadme: readMarkdownDoc(repo, "explainers/README.md").body };
}

/**
 * Demo apps: every demos/<name>/ with a README.md: its H1 (less a
 * "domestic-ui demo: " prefix) and the first sentence of its first
 * paragraph, inline Markdown with repo-root links.
 * @param {Repo} repo
 */
export function loadDemos(repo) {
  /** @type {Demo[]} */
  const demos = repo
    .dirs("demos")
    .filter((d) => repo.exists(`demos/${d}/README.md`))
    .map((d) => {
      const blocks = tokenize(rootLinks(repo.read(`demos/${d}/README.md`), `demos/${d}`));
      const h1 = blocks.find((b) => b.type === "heading" && b.level === 1);
      const title = h1?.type === "heading" ? plainText(h1.text).replace(/^domestic-ui demos?:\s*/i, "") : d;
      const para = blocks.find((b) => b.type === "paragraph");
      return { name: d, title: capitalize(title), path: `demos/${d}/`, description: para?.type === "paragraph" ? firstSentence(para.text) : "" };
    });
  const intro = repo.exists("demos/README.md") ? (tokenize(rootLinks(repo.read("demos/README.md"), "demos")).find((b) => b.type === "paragraph")?.raw ?? "") : "";
  return { demos, demosIntro: intro };
}

/**
 * package.json's version, or "" for 0.0.0 (nothing released yet) and in
 * fixture roots without one.
 * @param {Repo} repo
 */
export function releasedVersion(repo) {
  if (!repo.exists("package.json")) return "";
  const version = String(/** @type {{ version?: unknown }} */ (repo.json("package.json")).version ?? "");
  return /^\d+\.\d+\.\d+$/.test(version) && version !== "0.0.0" ? version : "";
}

/** The declared layer order in css/domestic.css. @param {Repo} repo */
export const loadLayers = (repo) => parseLayerOrder(repo.read("css/domestic.css"));

/** A repository file's text, "" when it is missing. @param {Repo} repo @param {string} path */
export const readOptional = (repo, path) => (repo.exists(path) ? repo.read(path) : "");
