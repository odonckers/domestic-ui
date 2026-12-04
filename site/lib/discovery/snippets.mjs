/*
 * Snippets: the named regions of the example pages (the snippet convention
 * in site/README.md). Each one is shown and rendered on exactly one docs
 * page, its owner.
 */
import { dedent } from "../css-comments.mjs";
import { slugify, unescapeHtml } from "../util.mjs";

/**
 * @typedef {object} SnippetRegion  a region as written in its example page
 * @property {string} name    shown as its heading
 * @property {string} code    the region's text, dedented, never reformatted
 * @property {string} source  repo path of the example page
 * @property {string} page    the page="…" attribute ("layouts/stack"), or ""
 * @property {boolean} head   the region is inside <head> (a <style>): printed, rendered by the page's other snippets
 *
 * @typedef {SnippetRegion & { owner: string, live: string, note: string }} Snippet
 *   owner: site path of the one docs page it is shown and rendered on;
 *   live: site path of its render page (live/…), "" for a head snippet;
 *   note: prose shown under its name, Markdown (site/data/snippet-notes.json), or ""
 */

/** A snippet region: <!-- dui:snippet name="…" [page="…"] --> … <!-- /dui:snippet -->. */
const SNIPPET_RE = /<!--\s*dui:snippet\b([^>]*?)\s*-->([\s\S]*?)<!--\s*\/dui:snippet\s*-->/g;

/** Repo path of the snippet notes: prose about a snippet, since snippets hold working code only. */
export const SNIPPET_NOTES_PATH = "site/data/snippet-notes.json";

/**
 * The named snippets of an example page: each region between
 * <!-- dui:snippet name="…" --> and <!-- /dui:snippet -->. The line break
 * after the opening marker and the indentation before the closing marker
 * are dropped, then the lines are dedented. Never reformatted.
 * `page="layouts/stack"` sends the snippet to another docs page than the
 * example's own; a region inside <head> (a theme's <style>) is a head
 * snippet, printed but rendered by the page's other snippets. Throws on a
 * region with no name.
 * @param {string} html
 * @param {string} source repo path, recorded on each snippet
 * @returns {SnippetRegion[]}
 */
export function extractSnippets(html, source) {
  const headEnd = html.search(/<\/head>/i);
  return [...html.matchAll(SNIPPET_RE)].map((m) => {
    const attr = (/** @type {string} */ key) => m[1].match(new RegExp(`\\b${key}="([^"]*)"`))?.[1] ?? "";
    const name = unescapeHtml(attr("name"));
    if (!name) throw new Error(`${source}: every <!-- dui:snippet --> needs a name="…"`);
    return { name, code: trimRegion(m[2]), source, page: attr("page"), head: headEnd >= 0 && /** @type {number} */ (m.index) < headEnd };
  });
}

/** @param {string} region */
function trimRegion(region) {
  const lines = region.split("\n");
  if (lines.length > 1 && !lines[0].trim()) lines.shift();
  if (lines.length > 1 && !lines[lines.length - 1].trim()) lines.pop();
  return dedent(lines).text;
}

/**
 * Every snippet of the examples with its owner, render page and note.
 * The owner is the page its page="…" attribute names, else the page of the
 * component or pattern its example belongs to.
 * @param {{ path: string, html: string, showcase: boolean }[]} examples
 * @param {Map<string, string>} exampleOwner example path → its component or pattern page
 * @param {Record<string, Record<string, string>>} notes { "<example path>": { "<snippet name>": "Markdown" } }
 * @returns {Snippet[]}
 */
export function ownSnippets(examples, exampleOwner, notes) {
  /** @type {Snippet[]} */
  const snippets = [];
  /** @type {Map<string, string>} */
  const livePaths = new Map();
  for (const e of examples.filter((x) => !x.showcase)) {
    for (const s of extractSnippets(e.html, e.path)) {
      const owner = s.page ? `${s.page}.html` : exampleOwner.get(e.path);
      if (!owner) throw new Error(`${e.path}: snippet "${s.name}" belongs to no docs page; add page="<site path without .html>"`);
      snippets.push({ ...s, owner, live: claimLive(livePaths, e.path, s), note: notes[e.path]?.[s.name] ?? "" });
    }
  }
  checkNotes(snippets, notes);
  return snippets;
}

/** The render page of a snippet ("" for a head snippet), claimed so no two snippets share one. @param {Map<string, string>} livePaths @param {string} source @param {{ name: string, head: boolean }} s */
function claimLive(livePaths, source, s) {
  if (s.head) return "";
  const live = `live/${source.replace(/^examples\//, "").replace(/\.html$/, "")}--${slugify(s.name)}.html`;
  if (livePaths.has(live)) throw new Error(`${source}: snippets "${livePaths.get(live)}" and "${s.name}" have the same render page ${live}; rename one`);
  livePaths.set(live, s.name);
  return live;
}

/** Every note names a snippet that exists. @param {Snippet[]} snippets @param {Record<string, Record<string, string>>} notes */
function checkNotes(snippets, notes) {
  for (const [source, byName] of Object.entries(notes)) {
    for (const name of Object.keys(byName)) {
      if (!snippets.some((s) => s.source === source && s.name === name)) throw new Error(`${SNIPPET_NOTES_PATH}: no snippet "${name}" in ${source}`);
    }
  }
}

/**
 * A page's snippets in the order shown: source order, a head snippet right
 * after the first render of its example.
 * @param {Snippet[]} snippets
 * @param {string} sitePath
 */
export function ownedBy(snippets, sitePath) {
  const mine = snippets.filter((s) => s.owner === sitePath);
  /** @type {Snippet[]} */
  const ordered = [];
  for (const s of mine.filter((x) => !x.head)) {
    ordered.push(s);
    if (ordered.filter((x) => x.source === s.source).length === 1) ordered.push(...mine.filter((x) => x.head && x.source === s.source));
  }
  return [...ordered, ...mine.filter((x) => !ordered.includes(x))];
}
