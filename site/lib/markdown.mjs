/*
 * A minimal Markdown to HTML converter for PRINCIPLES.md and the
 * handwritten pages under site/content/. It covers the subset those use,
 * following CommonMark (https://spec.commonmark.org/) and GFM tables
 * (https://github.github.com/gfm/#tables-extension-):
 *
 *   ATX headings, paragraphs, nested lists (by indentation) whose items
 *   may hold a pipe table, pipe tables, fenced code blocks, inline code,
 *   **bold**, *italics* / _italics_, [links](url), reference links
 *   ([text][label], [label][] and [label], with "[label]: url"
 *   definitions; https://spec.commonmark.org/0.31.2/#link-reference-definitions),
 *   <https://autolinks>, backslash escapes, and a short allowlist of inline
 *   HTML tags such as <kbd> and <br>.
 *
 * Everything else is escaped. It is not a general Markdown parser: no
 * block quotes, setext headings or raw HTML blocks. This file parses
 * blocks and renders inline Markdown; ./markdown-html.mjs renders blocks.
 */
import { escapeHtml, unescapeHtml } from "./util.mjs";

/**
 * @typedef {object} Options
 * @property {(href: string) => string} [resolveLink] rewrite link targets
 * @property {Set<string>} [ids] heading ids already used on the page
 * @property {number} [headingShift] added to every heading level
 * @property {string} [caption] name for tables and code with no heading above them (the page's h1)
 * @property {Map<string, string>} [refs] link reference definitions, by normalized label (set by markdownToHtml)
 *
 * @typedef {{ type: "heading", level: number, text: string, raw: string }
 *   | { type: "code", lang: string, code: string, raw: string }
 *   | { type: "table", rows: string[][], raw: string }
 *   | { type: "list", items: ListItem[], raw: string }
 *   | { type: "paragraph", text: string, raw: string }} Block
 *
 * @typedef {{ ordered: boolean, start: number, text: string, children: ListItem[] }} ListItem
 */

/** An opening code fence and its info string; a backtick fence's info has no backtick (CommonMark 4.5). */
const FENCE = /^ {0,3}(?:(`{3,})([^`]*)|(~{3,})(.*))$/;

const HEADING = /^ {0,3}(#{1,6})\s+(.*?)(?:\s+#+)?\s*$/;

const LIST_ITEM = /^(\s*)([-*+]|\d{1,9}[.)])(\s+)(.*)$/;

const TABLE_DELIMITER = /^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/;

/** Labels match case-insensitively with runs of whitespace collapsed (CommonMark). @param {string} label */
export const normalizeLabel = (label) => label.trim().replace(/\s+/g, " ").toLowerCase();

/**
 * @param {string[]} lines
 * @param {number} i
 */
export const isTableStart = (lines, i) => lines[i].trim().startsWith("|") && i + 1 < lines.length && TABLE_DELIMITER.test(lines[i + 1]);

/**
 * @param {string[]} lines
 * @param {LineKind[]} kinds
 * @param {number} i
 */
const startsBlock = (lines, kinds, i) => kinds[i] === "open" || HEADING.test(lines[i]) || isTableStart(lines, i) || LIST_ITEM.test(lines[i]);

/** @typedef {"text" | "open" | "code" | "close"} LineKind */

/**
 * Classify each line as text or part of a fenced code block (CommonMark
 * 4.5, https://spec.commonmark.org/0.31.2/#fenced-code-blocks): a fence
 * closes only on a line of the same character, at least as long, with
 * nothing after it. An unclosed fence runs to the end. tokenize,
 * shiftHeadings and splitSections all read fences through this.
 * @param {string[]} lines
 * @returns {LineKind[]}
 */
function fenceKinds(lines) {
  let fence = "";
  return lines.map((line) => {
    if (!fence) {
      const m = line.match(FENCE);
      if (!m) return "text";
      fence = m[1] ?? m[3];
      return "open";
    }
    const close = line.match(/^ {0,3}(`{3,}|~{3,})[ \t]*$/);
    if (close && close[1][0] === fence[0] && close[1].length >= fence.length) {
      fence = "";
      return "close";
    }
    return "code";
  });
}

/** Split a pipe-table row into raw cells. `\|` is a literal pipe (GFM). @param {string} line */
const splitRow = (line) =>
  line
    .trim()
    .replace(/^\|/, "")
    .replace(/(?<!\\)\|$/, "")
    .split(/(?<!\\)\|/)
    .map((cell) => cell.trim().replace(/\\\|/g, "|"));

/**
 * The rows of the pipe table that starts at line i, and the line after it.
 * @param {string[]} lines
 * @param {number} i a line where isTableStart() holds
 */
export function readTable(lines, i) {
  const rows = [splitRow(lines[i])];
  let end = i + 2;
  while (end < lines.length && lines[end].trim().startsWith("|")) rows.push(splitRow(lines[end++]));
  return { rows, end };
}

/**
 * Parse Markdown into blocks. Each block keeps its raw source text.
 * @param {string} md
 * @returns {Block[]}
 */
export function tokenize(md) {
  const lines = md.replace(/\r\n?/g, "\n").split("\n");
  const kinds = fenceKinds(lines);
  /** @type {Block[]} */
  const blocks = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) {
      i++;
      continue;
    }
    const start = i;
    let m;
    if (kinds[i] === "open") {
      const fence = line.match(FENCE);
      const info = fence?.[2] ?? fence?.[4] ?? "";
      i++;
      while (kinds[i] === "code") i++;
      const code = lines.slice(start + 1, i).join("\n");
      if (kinds[i] === "close") i++;
      blocks.push({ type: "code", lang: info.trim().split(/\s+/)[0], code, raw: lines.slice(start, i).join("\n") });
    } else if ((m = line.match(HEADING))) {
      i++;
      blocks.push({ type: "heading", level: m[1].length, text: m[2], raw: line });
    } else if (isTableStart(lines, i)) {
      const { rows, end } = readTable(lines, i);
      i = end;
      blocks.push({ type: "table", rows, raw: lines.slice(start, i).join("\n") });
    } else if (LIST_ITEM.test(line)) {
      i++;
      while (i < lines.length) {
        if (kinds[i] === "code" || kinds[i] === "close") i++;
        else if (lines[i].trim()) {
          // Item, indented continuation, or a lazy continuation line.
          if (LIST_ITEM.test(lines[i]) || /^\s/.test(lines[i]) || !startsBlock(lines, kinds, i)) i++;
          else break;
        } else {
          // A blank line ends the list unless an item or indented text follows.
          let j = i;
          while (j < lines.length && !lines[j].trim()) j++;
          if (j < lines.length && (LIST_ITEM.test(lines[j]) || /^\s+\S/.test(lines[j]))) i = j;
          else break;
        }
      }
      const raw = lines.slice(start, i).join("\n").replace(/\n+$/, "");
      blocks.push({ type: "list", items: parseList(raw.split("\n")), raw });
    } else {
      i++;
      while (i < lines.length && lines[i].trim() && !startsBlock(lines, kinds, i)) i++;
      const raw = lines.slice(start, i).join("\n");
      blocks.push({ type: "paragraph", text: raw.split("\n").map((l) => l.trim()).join("\n"), raw });
    }
  }
  return blocks;
}

/**
 * Build a list tree from its lines. A marker indented past the current
 * item's marker starts a nested list; other lines continue the last item.
 * @param {string[]} lines
 * @returns {ListItem[]}
 */
function parseList(lines) {
  /** @type {ListItem} */
  const root = { ordered: false, start: 1, text: "", children: [] };
  /** @type {{ indent: number, item: ListItem }[]} */
  const stack = [{ indent: -1, item: root }];
  let last = root;
  for (const line of lines) {
    if (!line.trim()) continue;
    const m = line.match(LIST_ITEM);
    if (m) {
      const indent = m[1].length;
      while (stack.length > 1 && stack[stack.length - 1].indent >= indent) stack.pop();
      const ordered = /\d/.test(m[2]);
      last = { ordered, start: ordered ? Number.parseInt(m[2], 10) : 1, text: m[4].trim(), children: [] };
      stack[stack.length - 1].item.children.push(last);
      stack.push({ indent, item: last });
    } else {
      last.text += `\n${line.trim()}`;
    }
  }
  return root.children;
}

const INLINE_TAGS = "kbd|br|sub|sup|small|mark|abbr|em|strong|code|samp|var|cite|q|s|del|ins|dfn|time";

const INLINE_HTML = new RegExp(`</?(?:${INLINE_TAGS})(?:\\s+[a-z-]+(?:="[^"<>]*")?)*\\s*/?>`, "gi");

/**
 * Inline Markdown to HTML. Code spans, escapes, links and allowed tags are
 * set aside first so emphasis never reaches inside them.
 * @param {string} text
 * @param {Options} [options]
 */
export function inline(text, options = {}) {
  const resolve = options.resolveLink ?? ((href) => href);
  /** @type {string[]} */
  const slots = [];
  /** @param {string} html */
  const hold = (html) => `\u0000${slots.push(html) - 1}\u0000`;

  let s = text.replace(/(?<!`)(`+)(?!`)([\s\S]*?[^`])\1(?!`)/g, (_, _ticks, code) => {
    const body = code.replace(/\n/g, " ");
    const trimmed = /^ .*\S.* $/.test(body) ? body.slice(1, -1) : body;
    return hold(`<code>${escapeHtml(trimmed)}</code>`);
  });
  s = s.replace(/\\([!-/:-@[-`{-~])/g, (_, c) => hold(escapeHtml(c)));
  s = s.replace(/<(https?:\/\/[^\s<>]+)>/g, (_, url) => hold(`<a href="${escapeHtml(resolve(url))}">${escapeHtml(url)}</a>`));
  s = s.replace(/\[([^\]]*)\]\(([^()\s]+)(?:\s+"([^"]*)")?\)/g, (_, label, href) =>
    hold(`<a href="${escapeHtml(resolve(href))}">${emphasis(label)}</a>`),
  );
  const refs = options.refs;
  if (refs?.size) {
    // Full [text][label], collapsed [label][] and shortcut [label]; an undefined label stays text.
    s = s.replace(/\[([^\[\]]+)\](?:\[([^\[\]]*)\])?(?!\()/g, (all, text, label) => {
      const href = refs.get(normalizeLabel(label || text));
      return href === undefined ? all : hold(`<a href="${escapeHtml(resolve(href))}">${emphasis(text)}</a>`);
    });
  }
  s = s.replace(INLINE_HTML, (tag) => hold(tag));
  s = emphasis(s);
  while (/\u0000\d+\u0000/.test(s)) s = s.replace(/\u0000(\d+)\u0000/g, (_, n) => slots[Number(n)]);
  return s;
}

/** Escape, then apply strong and em. @param {string} text */
function emphasis(text) {
  return escapeHtml(text)
    .replace(/\*\*(?=\S)([\s\S]*?\S)\*\*/g, "<strong>$1</strong>")
    .replace(/(?<![\w])__(?=\S)([\s\S]*?\S)__(?![\w])/g, "<strong>$1</strong>")
    .replace(/(?<![*\w])\*(?=[^\s*])([\s\S]*?[^\s*])\*(?![*\w])/g, "<em>$1</em>")
    .replace(/(?<![\w])_(?=[^\s_])([\s\S]*?[^\s_])_(?![\w])/g, "<em>$1</em>");
}

/** Plain text of inline Markdown, for ids, captions and titles. @param {string} text */
export const plainText = (text) => unescapeHtml(inline(text).replace(/<[^>]*>/g, ""));

/**
 * Add `delta` to every ATX heading level, outside fenced code.
 * @param {string} md
 * @param {number} delta
 */
export function shiftHeadings(md, delta) {
  const lines = md.split("\n");
  const kinds = fenceKinds(lines);
  return lines
    .map((line, i) => (kinds[i] === "text" ? line.replace(/^(#{1,6})(?=\s)/, (h) => "#".repeat(Math.min(6, Math.max(1, h.length + delta)))) : line))
    .join("\n");
}

/**
 * Split Markdown at headings of `level` (outside fenced code).
 * @param {string} md
 * @param {number} level
 * @returns {{ intro: string, sections: { heading: string, body: string }[] }}
 */
export function splitSections(md, level) {
  const marker = new RegExp(`^${"#".repeat(level)}\\s+(.*?)\\s*$`);
  /** @type {{ heading: string, lines: string[] }[]} */
  const sections = [];
  /** @type {string[]} */
  const intro = [];
  /** @type {string[]} */
  let current = intro;
  const lines = md.replace(/\r\n?/g, "\n").split("\n");
  const kinds = fenceKinds(lines);
  lines.forEach((line, i) => {
    const m = kinds[i] === "text" && line.match(marker);
    if (m) {
      current = [];
      sections.push({ heading: m[1], lines: current });
    } else current.push(line);
  });
  return {
    intro: intro.join("\n").trim(),
    sections: sections.map((s) => ({ heading: s.heading, body: s.lines.join("\n").trim() })),
  };
}
