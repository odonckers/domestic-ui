/*
 * Read documentation out of CSS comments. Header comments are the
 * documentation for every file under css/ (see PRINCIPLES.md, "One API
 * per thing"), so the docs site reads them instead of repeating them.
 *
 * Header comment fields the parser understands:
 *
 *   Layout: .stack                  optional one-line label, skipped
 *
 *   Vertical flow with a gap.       first sentence = summary
 *   More prose.                     prose paragraphs = notes
 *
 *   API                             indented block = API
 *     class="stack"
 *
 *   Example                         indented block = markup
 *     <div class="stack">…</div>
 *
 *   Keyboard                        indented block = keyboard notes
 *     Tab: moves focus into the widget
 *
 *   Accessibility: named by <label>. paragraph (or heading over an
 *                                   indented block) = accessibility notes
 *
 *   Specs                           indented block of URLs, read only
 *     https://…                     for its URLs (see below)
 *
 *   States                          any other one-word heading over an
 *     disabled   Native. …          indented block, or a paragraph that
 *                                   opens with "Word: ", is a labelled
 *   Sizes: default is 44px tall.    block, kept verbatim without its label
 *
 *   https://…                       every URL = a spec link
 */
import { firstSentence, capitalize } from "./util.mjs";

/**
 * @typedef {object} HeaderDoc
 * @property {string} label       one-line label such as "Layout: .stack", or ""
 * @property {string} summary     first sentence of the first prose paragraph
 * @property {string[]} prose     prose paragraphs, wrapped lines joined
 * @property {string | null} api  dedented API block
 * @property {string[]} apiInline "API: …" one-liners found in any comment
 * @property {string | null} example dedented Example block
 * @property {{ key: string, action: string }[]} keyboard lines of the Keyboard block
 * @property {{ label: string, text: string }[]} blocks other labelled blocks (States, Sizes, Focus, …), verbatim
 * @property {string[]} urls      every URL, in order, without duplicates
 * @property {string[]} a11y      sentences of the Accessibility block, and prose sentences about accessibility
 */

const URL_RE = /https?:\/\/[^\s<>"'`]+/g;
const A11Y_RE = /\b(?:WCAG|ARIA|APG|focus\w*|contrast|accessib\w*|screen reader\w*|forced[- ]colors|reduced motion)\b/i;
const LABEL_RE = /^[A-Z][\w-]*(?: [\w-]+)?: \S.*$/;
/** A labelled block: "States" alone over indented lines, or a paragraph opening with "Sizes: ". */
const BLOCK_HEAD_RE = /^([A-Z][a-z]+):?$/;
const BLOCK_INLINE_RE = /^([A-Z][a-z]+): (\S.*)$/;

/** All comments in a CSS file, with the leading " * " decoration removed. @param {string} css */
export function comments(css) {
  return [...css.matchAll(/\/\*([\s\S]*?)\*\//g)].map((m) => stripDecoration(m[1]));
}

/** A comment's text without the leading " * " decoration. @param {string} body */
export function stripDecoration(body) {
  const lines = body.split("\n").map((line) => line.replace(/^\s*\* ?/, "").replace(/\s+$/, ""));
  while (lines.length && !lines[0].trim()) lines.shift();
  while (lines.length && !lines[lines.length - 1].trim()) lines.pop();
  return lines.join("\n");
}

/** The comment that opens the file, or "". @param {string} css */
export function headerComment(css) {
  const m = css.match(/^\s*\/\*([\s\S]*?)\*\//);
  return m ? stripDecoration(m[1]) : "";
}

/**
 * Remove the common leading whitespace of the non-blank lines. Blank
 * lines lose whatever whitespace they have up to that width.
 * @param {string[]} lines
 */
export function dedent(lines) {
  const indents = lines.filter((l) => l.trim()).map((l) => l.match(/^\s*/)?.[0].length ?? 0);
  const width = indents.length ? Math.min(...indents) : 0;
  return { width, text: lines.map((l) => (l.trim() ? l.slice(width) : l.slice(Math.min(width, l.length)))).join("\n") };
}

/** URLs in text, without trailing punctuation, deduplicated. @param {string} text */
export function findUrls(text) {
  const urls = [...text.matchAll(URL_RE)].map((m) => m[0].replace(/[.,;:)]+$/, ""));
  return [...new Set(urls)];
}

/** Sentences of prose, split after . ! or ? followed by a capital letter. @param {string} text */
const sentences = (text) => text.split(/(?<=[.!?])\s+(?=[A-Z(])/);

/**
 * Parse a header comment into its documented fields.
 * @param {string} text output of headerComment()
 * @param {string[]} [others] the file's other comments, searched for "API:" lines
 * @returns {HeaderDoc}
 */
export function parseHeader(text, others = []) {
  const paragraphs = text.split(/\n\s*\n/).map((p) => p.split("\n"));
  const label = takeLabel(paragraphs);
  /** @type {Fields} */
  const fields = { api: null, example: null, keyboard: [], blocks: [], prose: [], a11y: [] };
  for (const lines of paragraphs) readParagraph(fields, lines, label);
  const apiInline = [text, ...others].flatMap((c) => [...c.matchAll(/^\s*API:\s+(.+)$/gm)].map((m) => m[1].trim()));
  const { prose } = fields;
  return {
    label,
    summary: prose.length ? firstSentence(prose[0]) : label.replace(/^[^:]+:\s*/, ""),
    prose,
    api: fields.api,
    apiInline,
    example: fields.example,
    keyboard: fields.keyboard,
    blocks: fields.blocks,
    urls: findUrls(text),
    a11y: fields.a11y,
  };
}

/**
 * The fields a header's paragraphs fill in.
 * @typedef {object} Fields
 * @property {string | null} api
 * @property {string | null} example
 * @property {{ key: string, action: string }[]} keyboard
 * @property {{ label: string, text: string }[]} blocks
 * @property {string[]} prose
 * @property {string[]} a11y
 */

/** The one-line label ("Button: …") that opens a header; removed from `paragraphs` when other paragraphs follow it. @param {string[][]} paragraphs */
function takeLabel(paragraphs) {
  const lone = paragraphs[0]?.length === 1 && LABEL_RE.test(paragraphs[0][0]);
  if (!lone) return "";
  return paragraphs.length > 1 ? (paragraphs.shift()?.[0] ?? "") : paragraphs[0][0];
}

/** Sentences of the text, from lines joined by spaces. @param {string[]} lines */
const joined = (lines) => lines.map((l) => l.trim()).join(" ");

/**
 * Fill the field a named section ("API", "Keyboard", …) documents.
 * @param {Fields} fields
 * @param {string[]} lines
 * @returns {boolean} whether the paragraph opened a named section
 */
function readSection(fields, lines) {
  const head = lines[0].trim();
  const rest = lines.slice(1);
  if (/^API:?$/.test(head)) fields.api = dedent(rest).text;
  else if (/^Examples?:?$/.test(head)) fields.example = dedent(rest).text;
  else if (/^Keyboard:?$/.test(head)) fields.keyboard = parseKeyboard(rest);
  else if (/^Accessibility:?(?:\s|$)/.test(head)) fields.a11y.push(...sentences(capitalize(joined(lines).replace(/^Accessibility:?\s*/, "").trim())));
  else return /^Specs:?(?:\s|$)/.test(head); // its URLs are collected by the caller
  return true;
}

/**
 * Sort one paragraph into the field it documents. A paragraph that matches
 * no field is prose, and its accessibility sentences are collected too.
 * @param {Fields} fields
 * @param {string[]} lines
 * @param {string} label
 */
function readParagraph(fields, lines, label) {
  if (readSection(fields, lines)) return;
  const head = lines[0].trim();
  const rest = lines.slice(1);
  const block = head.match(BLOCK_HEAD_RE);
  const inlineBlock = lines[0].match(BLOCK_INLINE_RE);
  if (block && lines.length > 1 && rest.every((l) => !l.trim() || /^\s/.test(l))) fields.blocks.push({ label: block[1], text: dedent(rest).text });
  else if (inlineBlock && lines[0] !== label) fields.blocks.push({ label: inlineBlock[1], text: [inlineBlock[2], ...rest].join("\n") });
  else if (!/^API:\s/.test(head) && !(label && lines.length === 1 && lines[0] === label)) {
    const paragraph = joined(lines);
    fields.prose.push(paragraph);
    fields.a11y.push(...sentences(paragraph).filter((s) => A11Y_RE.test(s)));
  }
}

/**
 * Keyboard lines, "Key: action" or "Key  action" (two or more spaces),
 * optionally starting with "- ". Lines that do not split are dropped.
 * @param {string[]} lines
 * @returns {{ key: string, action: string }[]}
 */
export function parseKeyboard(lines) {
  return lines.flatMap((l) => {
    const m = l.trim().replace(/^-\s+/, "").match(/^(.+?)(?::\s+|\s{2,})(\S.*)$/);
    return m ? [{ key: m[1].trim(), action: m[2].trim() }] : [];
  });
}

/**
 * The Keyboard block of the first HTML comment that has one (example pages).
 * @param {string} html
 */
export function htmlKeyboard(html) {
  for (const m of html.matchAll(/<!--([\s\S]*?)-->/g)) {
    const { keyboard } = parseHeader(stripDecoration(m[1]));
    if (keyboard.length) return keyboard;
  }
  return [];
}

/**
 * Name a spec link by its host, as the docs list them.
 * @param {string} url
 * @returns {"MDN" | "WHATWG" | "WCAG" | "APG" | "W3C" | "Other"}
 */
export function specLabel(url) {
  const { hostname, pathname } = new URL(url);
  if (hostname === "developer.mozilla.org") return "MDN";
  if (hostname === "whatwg.org" || hostname.endsWith(".whatwg.org")) return "WHATWG";
  if (hostname === "www.w3.org" && pathname.startsWith("/WAI/ARIA/apg")) return "APG";
  if (hostname === "www.w3.org" && /\/WCAG2\d|\/Understanding\//.test(pathname)) return "WCAG";
  if (hostname === "www.w3.org" || hostname === "w3.org" || hostname.endsWith(".csswg.org") || hostname === "w3c.github.io") return "W3C";
  return "Other";
}

/** Hosts outside the standards bodies, by their own names. */
const HOST_NAMES = /** @type {Record<string, string>} */ ({
  "every-layout.dev": "Every Layout",
  "alistapart.com": "A List Apart",
  "dequeuniversity.com": "Deque University",
  "a11yproject.com": "The A11Y Project",
  "adrianroselli.com": "Adrian Roselli",
  "inclusive-components.design": "Inclusive Components",
  "open-ui.org": "Open UI",
});

/**
 * A readable label for a bare URL: its host label and the page it names,
 * from the fragment or else the last path segment ("MDN `color-scheme`",
 * "MDN `combobox` role", "WCAG Use of color", "Every Layout stack").
 * @param {string} url
 */
export function specName(url) {
  const { hostname, pathname, hash } = new URL(url);
  const host = specLabel(url);
  const name = host === "Other" ? (HOST_NAMES[hostname.replace(/^www\./, "")] ?? hostname.replace(/^www\./, "")) : host;
  const segment = decodeURIComponent(hash.slice(1) || pathname.split("/").filter(Boolean).at(-1) || "").replace(/\.html?$/, "");
  if (!segment) return name;
  if (host === "MDN") {
    // MDN slugs: "combobox_role" → MDN `combobox` role, "CSS_anchor_positioning" → MDN CSS anchor positioning.
    const role = segment.match(/^([a-z]+)_role$/);
    if (role) return `${name} \`${role[1]}\` role`;
    return segment.includes("_") ? `${name} ${segment.replace(/_+/g, " ")}` : `${name} \`${segment}\``;
  }
  const words = segment.replace(/[-_]+/g, " ");
  return `${name} ${host === "WCAG" ? capitalize(words) : words}`;
}

/** The declared layer order in css/domestic.css. @param {string} css */
export function parseLayerOrder(css) {
  const m = css.replace(/\/\*[\s\S]*?\*\//g, "").match(/@layer\s+([^;{]+);/);
  return m ? m[1].split(",").map((s) => s.trim()) : [];
}

/* Token files are read by ./tokens.mjs. */
