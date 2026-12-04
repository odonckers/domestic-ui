/*
 * Design tokens from every file in css/tokens/: each custom property with
 * its value as written, its resolved light and dark values, its group and
 * its description. Zero dependencies; a line-based reader for the plain
 * style those files use (one declaration per line, or continued until ";").
 *
 * Comments:
 *   /* Primitive tokens (internal). … *\/   the file's header comment: title (tier), then the intro
 *   /* 1. Independent tokens: … *\/          a comment before a top-level rule starts a group
 *   /* Space *\/                             a comment inside a rule, after a blank line or "{", starts a group
 *   /* What it is for *\/                    a comment directly after a declaration (no blank line)
 *   --dui-x: 1rem;                           and directly above the next one describes that one
 *   --dui-y: 2rem; /* What it is for *\/     a trailing comment describes its own line
 *
 * Declarations inside an at-rule (@media, @supports, …) or a rule whose
 * selector does not include :root are conditions on the token, not tokens.
 */
import { stripDecoration } from "./css-comments.mjs";
import { capitalize } from "./util.mjs";

/**
 * @typedef {{ condition: string, value: string, light: string, dark: string }} Condition
 * @typedef {object} Token
 * @property {string} name
 * @property {string} value         as written
 * @property {string} light         resolved for a light color scheme
 * @property {string} dark          resolved for a dark color scheme
 * @property {string} description   from its comment, or ""
 * @property {string} purpose       from the semantic token table in PRINCIPLES.md, or ""
 * @property {Condition[]} conditions
 * @property {string} file          repo path
 * @typedef {{ name: string, note: string, tokens: Token[] }} TokenGroup
 * @typedef {object} TokenFile
 * @property {string} path          repo path, e.g. "css/tokens/semantic.css"
 * @property {string} slug          file name without .css
 * @property {string} title         "Semantic tokens"
 * @property {string} tier          "public theming API", from the header's parenthesis
 * @property {string} intro         the rest of the header comment, paragraphs joined
 * @property {TokenGroup[]} groups
 * @property {string} sitePath
 */

/** Group name and note from a section comment ("2. Dependent tokens: defined …"). @param {string} comment */
function groupFrom(comment) {
  const text = comment.split(/\n\s*\n/)[0].replace(/\s+/g, " ").replace(/^\d+\.\s*/, "").trim();
  const colon = text.match(/^([^:(]+):\s*([\s\S]*)$/);
  const paren = text.match(/^([^(]+?)\s*\(([^)]*)\)\s*\.?$/);
  const match = colon ?? paren;
  const [name, note] = match ? [match[1].trim(), match[2].trim()] : [text.replace(/\.$/, ""), ""];
  return { name, note, tokens: /** @type {Token[]} */ ([]) };
}


/**
 * @typedef {object} ScanState  where the reader is in a token file
 * @property {TokenGroup[]} groups
 * @property {Map<string, Token>} byName  tokens declared on :root so far
 * @property {TokenGroup | null} group    the group a new token joins
 * @property {string[]} stack     open blocks: at-rule preludes and selectors, outermost first
 * @property {string} pending     a top-level comment, waiting for its rule
 * @property {string} describe    a comment directly above the next declaration
 * @property {boolean} afterDecl  the previous line was a declaration
 * @property {boolean} blank      the previous line was blank or opened a block
 * @property {string} selector    the start of a selector list split over lines
 *
 * @typedef {{ file: string, title: string, purposes: Map<string, string> }} FileInfo
 */

/** Start a group from its section comment. @param {ScanState} st @param {string} comment */
function startGroup(st, comment) {
  st.group = groupFrom(comment);
  st.groups.push(st.group);
}

/**
 * One declaration: a new token when it is on :root itself, else a
 * condition of the token it overrides (an at-rule, or a selector other
 * than :root).
 * @param {ScanState} st
 * @param {RegExpMatchArray} decl name, value and trailing comment
 * @param {FileInfo} info
 */
function addDeclaration(st, decl, info) {
  const [, name, value, trailing] = decl;
  const description = (trailing ? trailing.replace(/\s+/g, " ").trim() : st.describe).trim();
  const conditional = st.stack.filter((s) => s.startsWith("@"));
  const rule = st.stack.filter((s) => !s.startsWith("@")).pop() ?? "";
  const known = st.byName.get(name);
  if (conditional.length || !/:root\b/.test(rule)) {
    const condition = [...conditional, ...(/:root\b/.test(rule) ? [] : [rule])].join(" ");
    if (known) known.conditions.push({ condition, value, light: "", dark: "" });
  } else if (!known) {
    if (!st.group) startGroup(st, info.title);
    const token = { name, value, light: "", dark: "", description, purpose: info.purposes.get(name) ?? "", conditions: [], file: info.file };
    st.byName.set(name, token);
    /** @type {TokenGroup} */ (st.group).tokens.push(token);
  }
}

/**
 * Read a token file's lines (after its header) into groups: a section
 * comment at the top level or first in a block starts a group; a comment
 * right above a declaration describes it.
 * @param {string[]} lines
 * @param {FileInfo} info
 * @returns {TokenGroup[]}
 */
function readGroups(lines, info) {
  /** @type {ScanState} */
  const st = { groups: [], byName: new Map(), group: null, stack: [], pending: "", describe: "", afterDecl: false, blank: true, selector: "" };
  for (let i = 0; i < lines.length; i++) i = readLine(st, lines, i, info);
  return st.groups;
}

/**
 * Read the line at `i`, and any lines it continues over.
 * @param {ScanState} st
 * @param {string[]} lines
 * @param {number} i
 * @param {FileInfo} info
 * @returns {number} the index of the last line read
 */
function readLine(st, lines, i, info) {
  const trimmed = lines[i].trim();
  if (!trimmed) {
    Object.assign(st, { blank: true, afterDecl: false, describe: "" });
    return i;
  }
  if (trimmed.startsWith("/*")) return readComment(st, lines, i);
  if (!trimmed.startsWith("--") && trimmed.endsWith(",")) {
    st.selector += `${trimmed} `;
  } else if (trimmed.endsWith("{")) {
    openBlock(st, trimmed);
  } else if (trimmed.startsWith("}")) {
    st.stack.pop();
    Object.assign(st, { blank: false, afterDecl: false });
  } else {
    return readDeclaration(st, lines, i, info);
  }
  return i;
}

/** A comment, which may span lines: a top-level one waits for its rule, a first one in a block starts a group, else it describes the next declaration. @param {ScanState} st @param {string[]} lines @param {number} start @returns {number} */
function readComment(st, lines, start) {
  let end = start;
  let body = lines[start].trim();
  while (!body.includes("*/") && end + 1 < lines.length) body += `\n${lines[++end]}`;
  const text = stripDecoration(body.replace(/^\/\*/, "").replace(/\*\/[\s\S]*$/, ""));
  if (!st.stack.length) st.pending = text;
  else if (st.blank && !st.afterDecl && !st.describe) startGroup(st, text);
  else st.describe = st.describe ? `${st.describe} ${text}` : text;
  st.blank = false;
  return end;
}

/** A line ending in "{": a pending top-level comment names the group of a non-at-rule block. @param {ScanState} st @param {string} line */
function openBlock(st, line) {
  const prelude = `${st.selector}${line.slice(0, -1)}`.trim();
  st.selector = "";
  if (!st.stack.length && st.pending && !prelude.startsWith("@")) startGroup(st, st.pending);
  st.pending = "";
  st.stack.push(prelude);
  Object.assign(st, { blank: true, afterDecl: false });
}

/** A declaration, continued over lines until ";". @param {ScanState} st @param {string[]} lines @param {number} start @param {FileInfo} info @returns {number} */
function readDeclaration(st, lines, start, info) {
  let end = start;
  let text = lines[start].trim();
  while (/^--[\w-]+\s*:/.test(text) && !/;\s*(?:\/\*[\s\S]*\*\/)?$/.test(text) && end + 1 < lines.length) text += ` ${lines[++end].trim()}`;
  const decl = text.match(/^(--[\w-]+)\s*:\s*([\s\S]+?)\s*;\s*(?:\/\*([\s\S]*?)\*\/)?$/);
  if (decl) addDeclaration(st, decl, info);
  Object.assign(st, { afterDecl: Boolean(decl), describe: "", blank: false });
  return end;
}

/**
 * Parse one token file. Values are not resolved yet (see resolveTokens()).
 * @param {string} css
 * @param {string} path repo path
 * @param {Map<string, string>} [purposes] token name → its purpose in PRINCIPLES.md
 * @returns {TokenFile}
 */
export function parseTokenFile(css, path, purposes = new Map()) {
  const slug = path.replace(/^.*\//, "").replace(/\.css$/, "");
  const header = css.match(/^\s*\/\*([\s\S]*?)\*\//);
  const [first = "", ...rest] = (header ? stripDecoration(header[1]) : "").split(/\n\s*\n/);
  // The header's first paragraph is the title, with the tier in parentheses: "Semantic tokens (public theming API)."
  const head = first.replace(/\s+/g, " ").trim().match(/^(.*?)\s*(?:\(([^)]*)\))?\.?$/);
  const title = head?.[1] || `${capitalize(slug)} tokens`;
  const tier = head?.[2] ?? "";

  const lines = (header ? css.slice(header[0].length) : css).split("\n");
  const groups = readGroups(lines, { file: path, title, purposes });
  return {
    path,
    slug,
    title,
    tier,
    intro: rest.map((p) => p.replace(/\s*\n\s*/g, " ").trim()).join("\n\n"),
    groups: groups.filter((g) => g.tokens.length),
    sitePath: `tokens/${slug}.html`,
  };
}

/**
 * The index of the bracket that closes the one opening at `open`.
 * @param {string} text
 * @param {number} open index of "("
 */
function closing(text, open) {
  let depth = 0;
  for (let i = open; i < text.length; i++) {
    if (text[i] === "(") depth++;
    else if (text[i] === ")" && --depth === 0) return i;
  }
  return -1;
}

/** Split function arguments at top-level commas. @param {string} args */
function splitArgs(args) {
  const out = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < args.length; i++) {
    if (args[i] === "(") depth++;
    else if (args[i] === ")") depth--;
    else if (args[i] === "," && depth === 0) {
      out.push(args.slice(start, i).trim());
      start = i + 1;
    }
  }
  out.push(args.slice(start).trim());
  return out;
}

/**
 * Substitute var() references (recursively, through `values`) and pick
 * one side of light-dark(). Unknown names keep their fallback, or stay as
 * written. A reference cycle stays as written.
 * @param {string} value
 * @param {"light" | "dark"} scheme
 * @param {Map<string, string>} values token name → value as written
 * @param {string[]} [seen]
 * @returns {string}
 */
export function resolveValue(value, scheme, values, seen = []) {
  let out = "";
  let i = 0;
  const re = /\b(var|light-dark)\(/g;
  for (let m = re.exec(value); m; m = re.exec(value)) {
    const open = m.index + m[1].length;
    const end = closing(value, open);
    if (end < 0) break;
    const args = splitArgs(value.slice(open + 1, end));
    let replacement;
    if (m[1] === "light-dark" && args.length === 2) {
      replacement = resolveValue(scheme === "light" ? args[0] : args[1], scheme, values, seen);
    } else if (m[1] === "var") {
      const name = args[0];
      const fallback = value.slice(open + 1, end).slice(value.slice(open + 1, end).indexOf(",") + 1).trim();
      if (values.has(name) && !seen.includes(name)) replacement = resolveValue(/** @type {string} */ (values.get(name)), scheme, values, [...seen, name]);
      else if (args.length > 1) replacement = resolveValue(fallback, scheme, values, seen);
      else replacement = value.slice(m.index, end + 1);
    } else replacement = value.slice(m.index, end + 1);
    out += value.slice(i, m.index) + replacement;
    i = end + 1;
    re.lastIndex = i;
  }
  return out + value.slice(i);
}

/**
 * Resolve every token (and condition) against all files' tokens at once,
 * so semantic tokens resolve through primitives.
 * @param {TokenFile[]} files
 */
export function resolveTokens(files) {
  const tokens = files.flatMap((f) => f.groups.flatMap((g) => g.tokens));
  const values = new Map(tokens.map((t) => [t.name, t.value]));
  for (const t of tokens) {
    t.light = resolveValue(t.value, "light", values, [t.name]);
    t.dark = resolveValue(t.value, "dark", values, [t.name]);
    for (const c of t.conditions) {
      c.light = resolveValue(c.value, "light", values, [t.name]);
      c.dark = resolveValue(c.value, "dark", values, [t.name]);
    }
  }
  return files;
}

/** @typedef {"color" | "shadow" | "length" | "font-family" | "font-size" | "font-weight" | "line-height" | "letter-spacing" | "radius" | "border-width"} PreviewKind */

/**
 * The kind of preview a token gets, from its name, then its value.
 * @param {Token} t
 * @returns {PreviewKind | "text"}
 */
export function previewKind(t) {
  const hit = PREVIEW_RULES.find(([, matches]) => matches(t.name, t.light));
  return hit ? hit[0] : "text";
}

/**
 * Preview kind rules, first match wins: [kind, (name, light value) => matches].
 * @type {[PreviewKind, (name: string, value: string) => boolean][]}
 */
const PREVIEW_RULES = [
  ["shadow", (n) => /-shadow-/.test(n) && !/-color-/.test(n)],
  ["color", (n, v) => /-color-/.test(n) || /^(?:#[\da-f]{3,8}|(?:rgb|hsl|hwb|lab|lch|oklab|oklch|color|color-mix)\()/i.test(v)],
  ["font-family", (n) => /-font-(?:stack-|body$|mono$|heading$)|-font-family/.test(n)],
  ["font-weight", (n) => /-font-weight-/.test(n)],
  ["font-size", (n) => /-(?:step-|font-size-)/.test(n)],
  ["line-height", (n) => /-(?:leading|line-height)-/.test(n)],
  ["letter-spacing", (n) => /-(?:tracking|letter-spacing)-/.test(n)],
  ["radius", (n) => /-radius-/.test(n)],
  ["border-width", (n) => /-(?:border|focus)-(?:width|offset|\d)|-border-width$|-focus-width$|-focus-offset$|-border-\d/.test(n)],
  ["length", (n, v) => /-(?:space|size)-|-measure$/.test(n) && /^-?[\d.]+(?:rem|em|px|ch|vw|vh|%)?$|^0$/.test(v)],
];
