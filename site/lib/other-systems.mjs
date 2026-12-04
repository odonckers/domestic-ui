/*
 * "How other systems do it": links to how other design systems handle the
 * same thing, from site/data/other-systems.json (read by ./discovery/data.mjs). For comparison only;
 * links and their titles, never text or visuals copied from those systems.
 * See site/README.md for the data format. Checked for dead links by
 * site/check-other-systems.mjs.
 */
import { COMPONENT_GROUPS } from "./taxonomy.mjs";

/** Repo path of the data file. */
export const OTHER_SYSTEMS_PATH = "site/data/other-systems.json";

/** The systems, in the order they are listed on each page. */
const SYSTEM_KEYS = /** @type {const} */ (["apple", "material", "geist"]);

const OTHER_SYSTEMS_HEADING = "How other systems do it";
const OTHER_SYSTEMS_NOTE = "For comparison only; these are not the standard this system follows.";

/**
 * @typedef {{ url: string, title: string }} Link
 * @typedef {{ name: string, home?: string, soft404Title?: string }} System
 * @typedef {Link | Link[] | null} Entry  one link, a non-empty list of links, or null ("No equivalent")
 * @typedef {{ systems: Record<string, System>, pages: Record<string, Record<string, Entry>> }} OtherSystems
 */

/**
 * The links of one system's entry, in order; [] for null.
 * @param {Entry | undefined} entry
 * @returns {Link[]}
 */
export const linksOf = (entry) => {
  const links = entry ?? [];
  return Array.isArray(links) ? links : [links];
};

/** @param {unknown} url */
const isHttps = (url) => {
  if (typeof url !== "string") return false;
  try {
    return new URL(url).protocol === "https:";
  } catch {
    return false;
  }
};

/** @type {Set<string>} */
const KNOWN = new Set(SYSTEM_KEYS);

/** A link is exactly { url: https, title: non-empty string }. @param {unknown} link */
function isLink(link) {
  if (!link || typeof link !== "object" || Array.isArray(link)) return false;
  if (Object.keys(link).sort().join(",") !== "title,url") return false;
  return "url" in link && "title" in link && isHttps(link.url) && typeof link.title === "string" && !!link.title.trim();
}

/** The systems block: every known system is named and has a valid home, and no other is present. @param {OtherSystems["systems"] | undefined} systems @returns {string[]} */
function systemProblems(systems = {}) {
  const problems = [];
  for (const key of SYSTEM_KEYS) {
    const s = systems[key];
    if (!s || typeof s.name !== "string" || !s.name) problems.push(`systems.${key}: missing, or has no "name"`);
    else if (s.home !== undefined && !isHttps(s.home)) problems.push(`systems.${key}.home: not an https URL`);
  }
  for (const key of Object.keys(systems)) if (!KNOWN.has(key)) problems.push(`systems.${key}: unknown system; expected one of ${SYSTEM_KEYS.join(", ")}`);
  return problems;
}

/** One page's entry: every system present, null or valid links, and no unknown system. @param {string} at @param {Record<string, Entry>} entry @returns {string[]} */
function entryProblems(at, entry) {
  const problems = [];
  for (const system of Object.keys(entry)) if (!KNOWN.has(system)) problems.push(`${at}.${system}: unknown system; expected one of ${SYSTEM_KEYS.join(", ")}`);
  for (const system of SYSTEM_KEYS) {
    if (!(system in entry)) {
      problems.push(`${at}: missing "${system}" (use null for no equivalent)`);
      continue;
    }
    const value = entry[system];
    if (value === null) continue;
    const links = Array.isArray(value) ? value : [value];
    if (!links.length || !links.every(isLink)) problems.push(`${at}.${system}: must be null, { "url": "https://…", "title": "…" }, or a non-empty list of those`);
  }
  return problems;
}

/**
 * Every problem with the data, as one message per problem; [] when valid.
 * @param {OtherSystems} data
 * @param {string[]} pagePaths site paths of every built page ("patterns/tabs.html")
 */
export function validateOtherSystems(data, pagePaths) {
  const problems = systemProblems(data?.systems);
  if (!data?.pages || typeof data.pages !== "object") return [...problems, `"pages" is missing`];
  const paths = new Set(pagePaths.map((p) => p.replace(/\.html$/, "")));
  for (const [key, entry] of Object.entries(data.pages)) {
    const at = `pages["${key}"]`;
    if (!paths.has(key)) problems.push(`${at}: no built page ${key}.html`);
    if (!entry || typeof entry !== "object") problems.push(`${at}: not an object`);
    else problems.push(...entryProblems(at, entry));
  }
  return problems;
}

/**
 * Pages that are expected to have an entry: base elements, every component
 * in css/components/ and every pattern.
 * @param {import("./discovery/index.mjs").Model} model
 */
const comparablePaths = (model) => [
  model.base.sitePath,
  ...COMPONENT_GROUPS.flatMap(({ group }) => model.components[group].map((c) => c.sitePath)),
  ...model.patterns.map((p) => p.sitePath),
];

/** Link text kept literal in Markdown. @param {string} text */
const mdText = (text) => text.replace(/([\\`*_[\]<])/g, "\\$1");

/**
 * The section's Markdown: heading, the comparison-only line, one item per system.
 * @param {OtherSystems} data
 * @param {Record<string, Entry>} entry
 */
function otherSystemsMd(data, entry) {
  const items = SYSTEM_KEYS.flatMap((key) => {
    const name = data.systems[key].name;
    const links = linksOf(entry[key]);
    return links.length ? links.map((link) => `- [${mdText(`${name}: ${link.title}`)}](${link.url})`) : [`- ${mdText(name)}: No equivalent`];
  });
  return `## ${OTHER_SYSTEMS_HEADING}\n\n${OTHER_SYSTEMS_NOTE}\n\n${items.join("\n")}`;
}

/**
 * Append the section to every page with an entry, as its last block.
 * Throws on invalid data; returns warnings for comparable pages with no entry.
 * @param {import("./pages/page.mjs").Page[]} pages
 * @param {import("./discovery/index.mjs").Model} model its otherSystems, null in a fixture root without the file
 * @returns {{ pages: import("./pages/page.mjs").Page[], warnings: string[] }}
 */
export function addOtherSystems(pages, model) {
  const data = model.otherSystems;
  if (!data) return { pages, warnings: [] };
  const problems = validateOtherSystems(data, pages.map((p) => p.path));
  if (problems.length) throw new Error(`${OTHER_SYSTEMS_PATH} is invalid:\n  ${problems.join("\n  ")}`);
  const missing = comparablePaths(model)
    .map((p) => p.replace(/\.html$/, ""))
    .filter((key) => !(key in data.pages));
  const warnings = missing.length ? [`${OTHER_SYSTEMS_PATH} has no entry for: ${missing.join(", ")}. Add one (null for no equivalent) to list how other systems do it.`] : [];
  return {
    pages: pages.map((p) => {
      const entry = data.pages[p.path.replace(/\.html$/, "")];
      return entry ? { ...p, blocks: [...p.blocks, { md: otherSystemsMd(data, entry) }] } : p;
    }),
    warnings,
  };
}
