/*
 * Comment prose and repository text as docs Markdown: bare URLs as
 * autolinks, Markdown characters kept literal, and repo-relative links
 * rewritten to the site page that now holds them (or GitHub).
 */
import { allComponents } from "./discovery/index.mjs";
import { plainText, tokenize } from "./markdown.mjs";
import { sectionPath } from "./taxonomy.mjs";
import { BLOB_URL, slugify } from "./util.mjs";

/**
 * @typedef {import("./discovery/index.mjs").Model} Model
 */

/** Inline Markdown as one line of plain text, for descriptions. */
export const plainMd = (/** @type {string} */ text) => plainText(text).replace(/\s+/g, " ").trim();

/** A bare URL in comment prose. */
const URL_IN_PROSE = /(https?:\/\/[^\s<>()"']+[^\s<>()"'.,;:])/;

/**
 * Comment prose to Markdown: bare URLs become autolinks, kept unescaped
 * (CommonMark does not process backslash escapes inside autolinks), and
 * elsewhere characters Markdown would read as emphasis, code or HTML are
 * kept literal ("use <small> for …").
 * @param {string} text
 */
export const commentMd = (text) =>
  text
    .split(URL_IN_PROSE)
    .map((part, i) => (i % 2 ? `<${part}>` : part.replace(/([*_`[\]\\<])/g, "\\$1")))
    .join("");

/**
 * Comment prose without its URLs: every URL in a header comment is already
 * listed, labelled, under Specifications. Drops "(URL)", "Label: URL" and
 * bare URLs.
 * @param {string} text
 */
export const withoutUrls = (text) =>
  text
    .replace(/\s*\(\s*https?:\/\/[^\s)]+\s*\)/g, "")
    .replace(/(^|[.;]\s+)[A-Z][\w ]{0,40}:\s*https?:\/\/\S+/g, "$1")
    .replace(/\s*https?:\/\/\S+/g, "")
    .replace(/\s+([.,;)]|:(?!\S))/g, "$1")
    .replace(/[,:;]\)/g, ")")
    .replace(/[,:;]\s*$/, ".")
    .trim();

/** Sentences of comment prose. @param {string} text */
export const sentences = (text) => text.split(/(?<=[.!?])\s+(?=[A-Z<"`(])/).map((s) => s.trim()).filter(Boolean);

/**
 * A repo-relative link target as a site page where one exists, else GitHub.
 * @param {string} href
 * @param {Model} model
 */
export function repoTarget(href, model) {
  const [path, hash = ""] = href.replace(/^\.\//, "").split(/(?=#)/);
  // Example pages are not published; their snippets live on one docs page each.
  if (path.startsWith("examples/")) return `site:${model.exampleTargets[path] ?? "index.html"}`;
  if (path === "PRINCIPLES.md") return principlesTarget(hash.slice(1), model);
  return pageTarget(path, hash, model) ?? `${BLOB_URL}${path}${hash}`;
}

/** Repo documents that are one fixed docs page. */
const FIXED_PAGES = /** @type {Record<string, string>} */ ({ "CONTRIBUTING.md": "contributing.html", "CHANGELOG.md": "changelog.html" });

/**
 * GitHub's heading anchors keep the numbering ("#3-accessibility-…"); find the page the heading lives on.
 * @param {string} anchor
 * @param {Model} model
 */
function principlesTarget(anchor, model) {
  for (const s of model.principles.sections) {
    if (githubSlug(s.heading) === anchor) return `site:${s.sitePath}`;
    const sub = tokenize(s.body).find((b) => b.type === "heading" && githubSlug(b.text) === anchor);
    if (sub && sub.type === "heading") return `site:${s.sitePath}#${slugify(sub.text)}`;
  }
  return "site:principles/index.html";
}

/** The docs page for a repo file, or null when it has none. @param {string} path @param {string} hash @param {Model} model @returns {string | null} */
function pageTarget(path, hash, model) {
  if (path in FIXED_PAGES) return `site:${FIXED_PAGES[path]}${hash}`;
  if (path === "explainers/README.md" && model.explainersReadme) return `site:explainers/index.html${hash}`;
  if (path === "web-components/README.md" && model.webComponentsReadme) return `site:${sectionPath("web-components")}${hash}`;
  if (path.startsWith("css/base/")) return "site:components/base.html";
  const page = [...model.explainers, ...model.tokenFiles].find((x) => x.path === path) ?? allComponents(model).find((c) => c.cssPath === path) ?? model.patterns.find((p) => p.cssPaths.includes(path));
  return page ? `site:${page.sitePath}${hash}` : null;
}

/** GitHub's heading anchor: lowercase, punctuation dropped, spaces to hyphens. @param {string} heading */
const githubSlug = (heading) =>
  plainText(heading)
    .toLowerCase()
    .replace(/[^\w\s-]/g, "")
    .replace(/\s/g, "-");

/** Rewrite relative Markdown links with repoTarget(). @param {string} text @param {Model} model */
export const rewriteRepoLinks = (text, model) =>
  text.replace(/\]\(([^)\s]+)\)/g, (m, href) => (/^(?:[a-z]+:|#)/i.test(href) ? m : `](${repoTarget(href, model)})`));

/** The title of a docs page by site path, for "Used in" links. @param {Model} model @param {string} path */
export const pageTitle = (model, path) =>
  [...allComponents(model), ...model.patterns, ...model.principles.sections].find((x) => x.sitePath === path)?.title ?? path;

/**
 * Links whose text is a file name ("tabs.html", "toast.md") that now point
 * at a docs page get that page's title instead.
 * @param {Model} model
 * @param {string} text
 */
export const titledLinks = (model, text) =>
  text.replace(/\[([\w.-]+\.(?:html|md))\]\(site:([^)#\s]+)\)/g, (m, _file, path) => {
    const explainer = model.explainers.find((e) => e.sitePath === path);
    const title = explainer ? `${explainer.title} explainer` : pageTitle(model, path);
    return title === path ? m : `[${title}](site:${path})`;
  });
