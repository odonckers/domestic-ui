/*
 * The shape of a docs page, and the two helpers every page builder uses.
 */
import { EDIT_URL } from "../util.mjs";

/**
 * @typedef {import("../discovery/index.mjs").Model} Model
 * @typedef {import("../discovery/index.mjs").Component} Component
 * @typedef {import("../discovery/index.mjs").ComponentGroup} ComponentGroup
 * @typedef {import("../discovery/index.mjs").Pattern} Pattern
 * @typedef {import("../discovery/index.mjs").Guide} Guide
 * @typedef {import("../discovery/index.mjs").Snippet} Snippet
 * @typedef {object} HtmlContext what an HTML block needs from the page it renders on
 * @property {(target: string) => string} link  a site path as a URL relative to the page
 * @property {(md: string) => string} inline    inline Markdown to HTML, "site:" links resolved
 * @property {(level: number, text: string) => string} heading  a heading with an id unique on the page
 * @typedef {{ md: string, html?: (ctx: HtmlContext) => string, inFull?: false }} Block  inFull false: on the page and its twin, not in llms-full.txt
 * @typedef {import("../taxonomy.mjs").Section} Section
 * @typedef {object} Page
 * @property {string} path         site path of the HTML page, e.g. "tokens/semantic.html"
 * @property {Section} section     where it is listed in the Docs sidebar (see ../taxonomy.mjs)
 * @property {string} [navLabel]   sidebar link text, when not the title
 * @property {string} [navNote]    shown after the sidebar link in parentheses, e.g. "coming in M3"
 * @property {string} title        used in <title>, nav and llms.txt
 * @property {string} heading      the page's h1
 * @property {string} description  meta description and llms.txt note
 * @property {{ href: string, label: string }} source  footer link to the source
 * @property {Block[]} blocks
 * @property {Snippet[]} [snippets] the snippets rendered and printed on the page, in order
 * @property {false} [inFull]      false: left out of llms-full.txt (a list of other pages, a guide, a repository file)
 * @property {true} [wide]         wide tables are the content (token pages): the full width of main, no "On this page"
 * @property {string} [diagram]    element and pattern pages: the name of their header diagram, site/assets/diagrams/<name>.svg (../diagrams.mjs)
 */

/** A Markdown block, rendered to HTML and used as-is in the .md twin. @returns {Block} */
export const md = (/** @type {string} */ text) => ({ md: text });

/** The footer link to a page's source. */
export const edit = (/** @type {string} */ path) => ({ href: `${EDIT_URL}${path}`, label: "Edit this page on GitHub" });
