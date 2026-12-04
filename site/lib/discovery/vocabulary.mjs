/*
 * Reads the markup vocabulary (../vocabulary.mjs) from the API blocks of
 * the header comments under css/ and the file names under css/themes/ and
 * web-components/.
 */
import { comments, headerComment, parseHeader } from "../css-comments.mjs";

/** @typedef {import("../vocabulary.mjs").Vocabulary} Vocabulary */

/** Words in one quoted value: split on spaces, "|" and brackets; placeholders dropped. @param {string} value */
const wordsOf = (value) =>
  value
    .split(/[\s|[\]]+/)
    .map((w) => w.trim())
    .filter((w) => w && /^[\w:.-]+$/.test(w));

/** @returns {Vocabulary["attributes"] extends Map<string, infer E> ? E : never} */
const newEntry = () => ({ words: new Set(), bare: false, files: new Set(), homes: new Set() });

/**
 * data-x, data-x="a | b" and data-x="light" | "dark" in one API block.
 * @param {Vocabulary} vocab
 * @param {string} text
 * @param {string} file
 */
function readDataAttributes(vocab, text, file) {
  for (const m of text.matchAll(/\b(data-[a-z][a-z-]*)((?:\s*(?:=|\|)\s*"[^"]*")*)/g)) {
    const [, name, tail] = m;
    const entry = vocab.attributes.get(name) ?? newEntry();
    entry.files.add(file);
    const lineStart = text.lastIndexOf("\n", (m.index ?? 0) - 1) + 1;
    if (!text.slice(lineStart, m.index).trim()) entry.homes.add(file);
    readValues(entry, tail);
    vocab.attributes.set(name, entry);
  }
  readEmptyMeans(vocab, text);
}

/** The quoted values after an attribute name. @param {ReturnType<typeof newEntry>} entry @param {string} tail */
function readValues(entry, tail) {
  const values = [...tail.matchAll(/"([^"]*)"/g)].map((v) => v[1]);
  if (!values.length) entry.bare = true;
  for (const v of values) {
    const words = wordsOf(v);
    if (!words.length || /^\s*\[/.test(v)) entry.bare = true; // "" or "[a | b]" (optional)
    for (const w of words) entry.words.add(w);
  }
}

/** @param {Vocabulary} vocab @param {string} text */
function readEmptyMeans(vocab, text) {
  // "(empty means neutral)": the attribute named last before it also works with no value.
  for (const m of text.matchAll(/empty means\b/gi)) {
    const before = [...text.slice(0, m.index).matchAll(/\b(data-[a-z][a-z-]*)/g)].at(-1);
    const entry = before && vocab.attributes.get(before[1]);
    if (entry) entry.bare = true;
  }
}

/**
 * Read one block of API text into the vocabulary.
 * @param {Vocabulary} vocab
 * @param {string} text
 * @param {string} file
 */
function readApi(vocab, text, file) {
  readDataAttributes(vocab, text, file);
  for (const m of text.matchAll(/\bclass="([^"]+)"/g)) for (const c of wordsOf(m[1])) vocab.classes.set(c, file);
  // A line that opens with custom properties: "--a", or "--a, --b", then two spaces and its description.
  for (const m of text.matchAll(/^\s*(--[a-z][a-z0-9-]*(?:,\s*--[a-z][a-z0-9-]*)*)/gm)) for (const k of m[1].split(/,\s*/)) vocab.properties.set(k, file);
}

/** One CSS file: its API blocks, theme name, semantic tokens and the data-* words its selectors use. @param {Vocabulary} vocab @param {string} file path under css/ @param {string} css */
function readCss(vocab, file, css) {
  const doc = parseHeader(headerComment(css));
  if (doc.api) readApi(vocab, doc.api, file);
  // "API: …" paragraphs in any comment, read to the end of the paragraph.
  for (const c of comments(css)) for (const m of c.matchAll(/^\s*API:\s+(\S[\s\S]*?)(?=\n\s*\n|(?![\s\S]))/gm)) readApi(vocab, m[1], file);
  // A theme is applied with data-theme="<file name>".
  if (file.startsWith("themes/")) {
    const entry = vocab.attributes.get("data-theme") ?? newEntry();
    entry.words.add(file.slice("themes/".length, -".css".length));
    entry.files.add(file);
    entry.homes.add(file);
    vocab.attributes.set("data-theme", entry);
  }
  if (file === "tokens/semantic.css") for (const m of css.matchAll(/^\s*(--dui-[a-z0-9-]+)\s*:/gm)) vocab.tokens.add(m[1]);
  for (const m of css.matchAll(/\[(data-[a-z][a-z-]*)[~|^$*]?="([^"]*)"\]/g)) {
    const set = vocab.selectorWords.get(m[1]) ?? new Set();
    for (const w of wordsOf(m[2])) set.add(w);
    vocab.selectorWords.set(m[1], set);
  }
}

/**
 * @param {import("./repo.mjs").Repo} repo
 * @returns {Vocabulary}
 */
export function loadVocabulary(repo) {
  /** @type {Vocabulary} */
  const vocab = { attributes: new Map(), classes: new Map(), properties: new Map(), tokens: new Set(), elements: new Map(), selectorWords: new Map() };
  for (const path of repo.walk("css", ".css")) readCss(vocab, path.slice("css/".length), repo.read(path));
  for (const f of repo.list("web-components", ".js").filter((f) => /^dui-[a-z-]+\.js$/.test(f))) vocab.elements.set(f.slice(0, -3), `web-components/${f}`);
  return vocab;
}
