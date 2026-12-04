/*
 * The API block and labelled blocks (States, Sizes, Motion, …) of a CSS
 * header comment, as Markdown: tables and prose instead of the
 * space-aligned text of the comment. See site/README.md, "Header comment
 * fields".
 *
 * An API block is rows of "attribute or value", two or more spaces, then
 * what it does:
 *
 *   data-dialog="drawer [start | end]"  a drawer at the inline-start or inline-end
 *                                       edge (end is the default)
 *
 * A line indented to the second column, or starting in lower case right
 * under a row, continues that row. A line with no second column is an
 * attribute alone when it reads as code (data-…, <tag>, --property, …),
 * else prose ("Children, in source order:"), shown as a paragraph
 * between the tables. "on <element>" at the start of the second column
 * becomes the Where column.
 */
import { capitalize, escapeMdCell } from "./util.mjs";

/** A row start: something, two or more spaces, something. */
const ROW_RE = /^(\S.*?)\s{2,}(\S.*)$/;
/** A line that reads as code: an attribute, a tag, a custom property or a method. */
const CODE_LINE_RE = /^(?:<|--|\[|[a-z][\w-]*=|data-|aria-|role\b|class\b|element\.|[a-z]+-[a-z-]+\s)/;

/**
 * Inline code in comment prose, as Markdown code spans: tags, attributes
 * with their values, custom properties, attribute selectors. Everything
 * else goes through `prose` (escaping).
 */
const CODE_RE =
  /(var\([^()]*\)|(?:css|web-components|explainers|examples|demos)\/[\w./-]*\w|\b[\w-]+\.(?:css|js|md)\b|<\/?[a-z][\w-]*(?:\s[^<>]*)?>|--[a-z][\w-]*(?:\([^)]*\))?|\b(?:data|aria)-[a-z][\w-]*(?:="[^"]*")?|\b(?:role|class|type|popover|popovertarget|closedby|name|activation|tabindex|rel|href|list|value|label|hidden|open)="[^"]*"|\[[a-z][\w-]*\]|:focus-visible|:root\b|@starting-style|\b[a-z][a-z-]*\(\)|element\.[a-zA-Z]+\([^)]*\))/;

/**
 * Comment prose to Markdown with code spans.
 * @param {string} text
 * @param {(text: string) => string} prose escapes plain text (commentMd)
 */
export const codeMd = (text, prose) =>
  text
    .split(CODE_RE)
    .map((part, i) => (i % 2 ? `\`${part}\`` : prose(part)))
    .join("");

/** Join wrapped comment lines; a line ending in "-" was cut inside a word or name. @param {string[]} lines */
const joinLines = (lines) => lines.reduce((out, l) => (!out || out.endsWith("-") ? out + l : `${out} ${l}`), "");

/**
 * @typedef {{ type: "row", attr: string, text: string[], col: number, indent: number }} Row
 * @typedef {{ type: "prose", text: string[] }} Prose
 */

/**
 * Parse an API block (dedented) into rows and prose, in order.
 * @param {string} text
 * @returns {(Row | Prose)[]}
 */
function parseApi(text) {
  /** @type {(Row | Prose)[]} */
  const out = [];
  for (const raw of text.split("\n")) {
    if (!raw.trim()) continue;
    const indent = raw.match(/^\s*/)?.[0].length ?? 0;
    const line = raw.trim();
    const last = out.at(-1);
    const m = line.match(ROW_RE);
    if (continuesRow(last, line, indent, m) || (last?.type === "prose" && !/[.:]$/.test(last.text.at(-1) ?? ""))) {
      /** @type {Row | Prose} */ (last).text.push(line);
    } else out.push(newItem(raw, line, indent, m));
  }
  return out;
}

/**
 * Whether `line` continues the previous row: indented to (or near) its second
 * column, under a row without one, or an unindented lowercase sentence.
 * @param {Row | Prose | undefined} last
 * @param {string} line
 * @param {number} indent
 * @param {RegExpMatchArray | null} m the line's ROW_RE match
 * @returns {boolean}
 */
function continuesRow(last, line, indent, m) {
  if (last?.type !== "row") return false;
  if (last.col > 0 && indent >= last.col - 1) return true;
  if (indent > last.indent && !m) return true;
  return indent === 0 && !m && /^[a-z(]/.test(line) && !CODE_LINE_RE.test(line);
}

/** A new row (an attribute with text, or alone with an optional "(…)" note) or a prose paragraph. @param {string} raw @param {string} line @param {number} indent @param {RegExpMatchArray | null} m @returns {Row | Prose} */
function newItem(raw, line, indent, m) {
  if (m) return { type: "row", attr: m[1].trim(), text: [m[2].trim()], col: indent + raw.trim().indexOf(m[2]), indent };
  if (!CODE_LINE_RE.test(line)) return { type: "prose", text: [line] };
  const note = line.match(/^(.*?\S)\s+\((.*)\)$/);
  return { type: "row", attr: note ? note[1] : line, text: note ? [note[2]] : [], col: 0, indent };
}

/** "on the <table>: header surface…" → Where "the <table>", Effect "header surface…". @param {string} text */
function splitWhere(text) {
  if (!/^on\s/.test(text)) return { where: "", effect: text };
  let depth = 0;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if ("([<".includes(c)) depth++;
    else if (")]>".includes(c)) depth--;
    else if (depth === 0 && (c === ":" || c === ";") && /\s/.test(text[i + 1] ?? " ")) return { where: text.slice(3, i).trim(), effect: text.slice(i + 1).trim() };
  }
  return { where: text.slice(3).trim(), effect: "" };
}

/**
 * Rows to a Markdown table: Attribute or value | Where | Effect (Where
 * only when a row has one).
 * @param {Row[]} rows
 * @param {(text: string) => string} prose
 */
function tableMd(rows, prose) {
  const parsed = rows.map((r) => ({ attr: r.attr, ...splitWhere(joinLines(r.text).replace(/\s+/g, " ")) }));
  const where = parsed.some((r) => r.where);
  const head = where ? ["Attribute or value", "Where", "Effect"] : ["Attribute or value", "Effect"];
  const lines = parsed.map((r) => {
    const cells = [`\`${r.attr.replace(/`/g, "")}\``, ...(where ? [codeMd(r.where, prose)] : []), codeMd(r.effect, prose)];
    return `| ${cells.map(escapeMdCell).join(" | ")} |`;
  });
  return [`| ${head.join(" | ")} |`, `| ${head.map(() => "---").join(" | ")} |`, ...lines].join("\n");
}

/** Sentence case, unless the text opens with code ("data-alert=…"). @param {string} text */
const capital = (text) => (text.search(CODE_RE) === 0 || /^[a-z][\w-]*[=(]/.test(text) ? text : capitalize(text));

/**
 * An API block as Markdown: tables of rows, prose paragraphs between them.
 * @param {string} text
 * @param {(text: string) => string} prose
 */
export function apiMd(text, prose) {
  /** @type {string[]} */
  const parts = [];
  /** @type {Row[]} */
  let rows = [];
  const flush = () => {
    if (rows.length) parts.push(tableMd(rows, prose));
    rows = [];
  };
  for (const item of parseApi(text)) {
    if (item.type === "row") rows.push(item);
    else {
      flush();
      parts.push(codeMd(capital(joinLines(item.text)), prose));
    }
  }
  flush();
  return parts.join("\n\n");
}

/** Split a labelled block into paragraphs and "- " list items. @param {string} text @returns {{ list: boolean, lines: string[] }[]} */
function labelParts(text) {
  /** @type {{ list: boolean, lines: string[] }[]} */
  const parts = [];
  for (const line of text.split("\n").map((l) => l.trim()).filter(Boolean)) {
    const last = parts.at(-1);
    if (line.startsWith("- ")) parts.push({ list: true, lines: [line.slice(2)] });
    else if (last && (!last.list || !/[.;]$/.test(last.lines.at(-1) ?? ""))) last.lines.push(line);
    else parts.push({ list: false, lines: [line] });
  }
  return parts;
}

/**
 * A labelled block (States, Sizes, Motion, …) as Markdown: a table when it
 * is written as rows (button States), else prose, with "- " lines as a list.
 * @param {string} text the block without its label
 * @param {(text: string) => string} prose escapes plain text; URLs are dropped first by the caller
 */
export function labelledMd(text, prose) {
  if (ROW_RE.test(text.split("\n")[0].trim())) return apiMd(text, prose);
  const parts = labelParts(text);
  const out = [];
  for (const [i, p] of parts.entries()) {
    const md = codeMd(capital(joinLines(p.lines)), prose);
    out.push(p.list ? `${parts[i - 1]?.list ? "" : "\n"}- ${md}` : `${i ? "\n" : ""}${md}`);
  }
  return out.join("\n").trim();
}
