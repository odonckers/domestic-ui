/*
 * The markup vocabulary: every attribute, word, class, custom property and
 * custom element a page may use, read from the API blocks of the header
 * comments under css/ (PRINCIPLES.md, "One API per thing") and from the
 * file names under css/themes/ and web-components/ (read by
 * ./discovery/vocabulary.mjs). The docs build prints it for agents
 * (llms.txt), and scripts/check-markup.mjs checks pages against it, so the
 * list an agent reads is the list a page is held to.
 */

/**
 * @typedef {object} AttributeApi
 * @property {Set<string>} words   space-separated words it accepts ("" excluded)
 * @property {boolean} bare        it is also documented with no value (or an empty one)
 * @property {Set<string>} files   CSS files that document it, relative to css/
 * @property {Set<string>} homes   the files whose API lists it first on a line: its own docs
 *
 * @typedef {object} Vocabulary
 * @property {Map<string, AttributeApi>} attributes  data-* attributes
 * @property {Map<string, string>} classes           class name → file
 * @property {Map<string, string>} properties        documented layout custom properties (--stack-gap, --dui-size-sidebar) → file
 * @property {Set<string>} tokens                    semantic --dui-* tokens (public theming API)
 * @property {Map<string, string>} elements          custom element name → file under web-components/
 * @property {Map<string, Set<string>>} selectorWords data-* words used in CSS selectors, for the drift check
 */

/**
 * Words used in CSS selectors that no API block documents: a page could
 * use them, but an agent reading the docs would never find them.
 * @param {Vocabulary} vocab
 * @returns {string[]} "data-x=\"word\"" entries
 */
export function undocumentedWords(vocab) {
  const out = [];
  for (const [name, words] of vocab.selectorWords) {
    const api = vocab.attributes.get(name);
    for (const w of words) if (!api?.words.has(w)) out.push(`${name}="${w}"`);
  }
  return out.sort();
}

/**
 * The vocabulary as compact Markdown: one line per attribute with its
 * words, then classes, custom elements and custom properties.
 * @param {Vocabulary} vocab
 * @param {(cssFile: string) => string | null} [pageOf] docs page (site: link) of a file under css/, to link each attribute
 */
export function vocabularyMd(vocab, pageOf = () => null) {
  const code = (/** @type {string} */ s) => `\`${s}\``;
  const attrs = [...vocab.attributes]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([name, a]) => {
      const words = [...a.words].sort();
      const value = words.length ? `${a.bare ? "bare, or " : ""}${words.map(code).join(", ")}` : "bare";
      const pages = [...new Set([...(a.homes.size ? a.homes : a.files)].map(pageOf).filter(Boolean))];
      return `- ${code(name)}: ${value}${pages.length ? ` (${pages.map((p) => `[docs](site:${p})`).join(", ")})` : ""}`;
    });
  const list = (/** @type {Iterable<string>} */ names) => [...names].sort().map(code).join(", ");
  return [
    "Attributes (words combine, space-separated, where it makes sense: `data-button=\"primary small\"`):",
    "",
    ...attrs,
    "",
    `Classes: ${list(vocab.classes.keys())}.`,
    "",
    `Custom elements (load \`web-components/<name>.js\` as a module): ${list(vocab.elements.keys())}.`,
    "",
    `Knobs, the only custom properties a \`style\` attribute should set besides semantic \`--dui-*\` tokens: ${list(vocab.properties.keys())}.`,
  ].join("\n");
}
