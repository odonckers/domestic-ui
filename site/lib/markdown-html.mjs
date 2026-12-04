/*
 * Markdown to HTML: the block renderer over ./markdown.mjs's tokens, with
 * heading ids, named scroll regions for tables and code, and link
 * reference definitions.
 */
import { inline, isTableStart, normalizeLabel, plainText, readTable, tokenize } from "./markdown.mjs";
import { escapeHtml, slugify } from "./util.mjs";

/** @typedef {import("./markdown.mjs").Options} Options @typedef {import("./markdown.mjs").ListItem} ListItem */

/** A link reference definition on one line: [label]: url, optionally "title". */
const DEFINITION = /^ {0,3}\[([^\]]+)\]:\s*<?([^\s>]+)>?(?:\s+(?:"[^"]*"|'[^']*'|\([^)]*\)))?\s*$/;

/**
 * A heading id unique on the page: "theming", then "theming-2", ...
 * @param {string} text
 * @param {Set<string>} ids
 */
export function uniqueId(text, ids) {
  const slug = slugify(text) || "section";
  // Version headings ("0.1.0 - 2026-11-23" in the changelog) would start with a digit; html-validate's
  // valid-id rule wants a letter first, so they read "v010-2026-11-23".
  const base = /^\d/.test(slug) ? `v${slug}` : slug;
  let id = base;
  for (let n = 2; ids.has(id); n++) id = `${base}-${n}`;
  ids.add(id);
  return id;
}

/**
 * @param {ListItem[]} items
 * @param {Options} options
 * @param {(rows: string[][]) => string} table renders a pipe table inside an item
 * @returns {string}
 */
function renderList(items, options, table) {
  const ordered = items[0]?.ordered;
  const start = ordered && items[0].start !== 1 ? ` start="${items[0].start}"` : "";
  const tag = ordered ? "ol" : "ul";
  const lis = items.map((item) => {
    const nested = item.children.length ? `\n${renderList(item.children, options, table)}\n` : "";
    return `<li>${itemContent(item.text, options, table)}${nested}</li>`;
  });
  return `<${tag}${start}>\n${lis.join("\n")}\n</${tag}>`;
}

/**
 * An item's text as inline Markdown, except pipe tables in it, which
 * render as tables (a list item holds blocks: https://spec.commonmark.org/0.31.2/#list-items).
 * @param {string} text
 * @param {Options} options
 * @param {(rows: string[][]) => string} table
 */
function itemContent(text, options, table) {
  const lines = text.split("\n");
  /** @type {string[]} */
  const parts = [];
  /** @type {string[]} */
  let run = [];
  const flush = () => {
    if (run.length) parts.push(inline(run.join("\n"), options));
    run = [];
  };
  for (let i = 0; i < lines.length; ) {
    if (isTableStart(lines, i)) {
      flush();
      const { rows, end } = readTable(lines, i);
      i = end;
      parts.push(table(rows));
    } else run.push(lines[i++]);
  }
  flush();
  return parts.join("\n");
}

/**
 * Render Markdown to HTML.
 * Wide blocks scroll in a named, focusable [data-scroll="inline"] region
 * (css/layout/scroll.css; WCAG 1.4.10 Reflow, 2.1.1 Keyboard):
 * - a table sits in a region; both are labelled by the nearest heading
 *   above them (aria-labelledby), or options.caption at the top of a
 *   page; the visible heading is the caption
 *   (https://www.w3.org/WAI/tutorials/tables/caption-summary/). th scope as
 *   in https://www.w3.org/WAI/tutorials/tables/.
 * - a code block of several lines is its own region, named
 *   "Code: <heading>" (pre[data-scroll~="inline"] keeps its lines); a
 *   one-line block wraps, as css/base/typography.css does by default.
 * A second table or code block under one heading gets "(2)" in its name.
 * @param {string} md
 * @param {Options} [options]
 */
export function markdownToHtml(md, options = {}) {
  const ids = options.ids ?? new Set();
  const shift = options.headingShift ?? 0;
  /** The nearest heading above: its id (none at the top of a page) and text. */
  let heading = { id: "", text: options.caption ?? "" };
  /** @type {Map<string, number>} */
  const seen = new Map();
  /** Count of blocks of a kind under the current heading. @param {string} kind */
  const nth = (kind) => {
    const key = `${kind}\u0000${heading.id}\u0000${heading.text}`;
    const n = (seen.get(key) ?? 0) + 1;
    seen.set(key, n);
    return n;
  };
  const blocks = tokenize(md);
  // Link reference definitions start a paragraph (they cannot interrupt one); they render as nothing.
  /** @type {Map<string, string>} */
  const refs = new Map();
  for (const block of blocks) {
    if (block.type !== "paragraph") continue;
    const lines = block.text.split("\n");
    let n = 0;
    for (let m; n < lines.length && (m = lines[n].match(DEFINITION)); n++) {
      const label = normalizeLabel(m[1]);
      if (!refs.has(label)) refs.set(label, m[2]); // the first definition wins
    }
    if (n) block.text = lines.slice(n).join("\n");
  }
  options = refs.size ? { ...options, refs } : options;
  /** A pipe table in a region, named by the nearest heading. @param {string[][]} rows */
  const table = (rows) => {
    const [head, ...body] = rows;
    const n = nth("table");
    const name = n === 1 && heading.id ? `aria-labelledby="${heading.id}"` : `aria-label="${escapeHtml(`${heading.text || "Table"}${n > 1 ? ` (${n})` : ""}`)}"`;
    const ths = head.map((cell) => `<th scope="col">${inline(cell, options)}</th>`).join("");
    const trs = body.map(
      (row) =>
        `<tr>${row.map((cell, c) => (c === 0 ? `<th scope="row">${inline(cell, options)}</th>` : `<td>${inline(cell, options)}</td>`)).join("")}</tr>`,
    );
    return `<div data-scroll="inline" role="region" tabindex="0" ${name}>\n<table ${name}>\n<thead>\n<tr>${ths}</tr>\n</thead>\n<tbody>\n${trs.join("\n")}\n</tbody>\n</table>\n</div>`;
  };
  return blocks
    .map((block) => {
      switch (block.type) {
        case "heading": {
          const level = Math.min(6, Math.max(1, block.level + shift));
          const text = plainText(block.text);
          heading = { id: uniqueId(text, ids), text };
          return `<h${level} id="${heading.id}">${inline(block.text, options)}</h${level}>`;
        }
        case "code": {
          const lang = block.lang ? ` class="language-${escapeHtml(block.lang)}"` : "";
          // A one-line block wraps (css/base/typography.css): no line structure to keep, no extra focus stop.
          if (!block.code.includes("\n")) return `<pre><code${lang}>${escapeHtml(block.code)}</code></pre>`;
          const n = nth("code");
          const name = `Code${heading.text ? `: ${heading.text}` : ""}${n > 1 ? ` (${n})` : ""}`;
          return `<pre data-scroll="inline" role="region" tabindex="0" aria-label="${escapeHtml(name)}"><code${lang}>${escapeHtml(block.code)}</code></pre>`;
        }
        case "table":
          return table(block.rows);
        case "list":
          return renderList(block.items, options, table);
        default:
          return block.text.trim() ? `<p>${inline(block.text, options)}</p>` : "";
      }
    })
    .join("\n");
}
