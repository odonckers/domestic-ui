/*
 * Components: the CSS files under css/components/<group>/ (atoms,
 * molecules, organisms) listed by each group README's index table, the
 * layout primitives in css/layout/, the utilities in css/utilities/, and
 * the base elements in css/base/. A file a pattern owns fills in that
 * pattern's page instead (./patterns.mjs).
 */
import { posix } from "node:path";
import { comments, findUrls, headerComment, parseHeader, specLabel } from "../css-comments.mjs";
import { plainText, splitSections, tokenize } from "../markdown.mjs";
import { byString, capitalize, unescapeHtml } from "../util.mjs";
import { COMPONENT_GROUPS } from "../taxonomy.mjs";
import { MD_LINK_RE, parseFrontMatter, rootLinks, specsFrom, str, strList, titleFromName } from "./text.mjs";

/**
 * @typedef {import("./text.mjs").Spec} Spec
 * @typedef {import("./snippets.mjs").Snippet} Snippet
 * @typedef {import("../css-comments.mjs").HeaderDoc} HeaderDoc
 * @typedef {{ key: string, action: string }} Key
 * @typedef {import("../taxonomy.mjs").ComponentGroup} ComponentGroup
 * @typedef {ComponentGroup | "layouts" | "utilities" | "base"} ComponentKind
 * @typedef {{ path: string, html: string }} ExamplePage
 *
 * @typedef {object} Component
 * @property {ComponentKind} group
 * @property {string} name       slug: CSS file name, or the example file name for an index row with no CSS file
 * @property {string} title      front matter, else the index row's name, else from the file name
 * @property {string} summary    front matter, else the example's meta description, else the header's first sentence
 * @property {string} cssPath    repo path of the CSS file ("css/base/" for base; the linked base file for a row with no CSS of its own)
 * @property {boolean} ownCss    false for an index row such as "Form controls | none: css/base/forms.css"
 * @property {string | null} examplePath repo path of the standalone example page
 * @property {string | null} api API block, as written
 * @property {string[]} apiInline "API: …" one-liners
 * @property {string | null} indexApi the group README index row's API cell, inline Markdown
 * @property {string | null} indexPath repo path of that README
 * @property {{ label: string, text: string }[]} blocks labelled header blocks (States, Sizes, Focus, …)
 * @property {Key[]} keyboard    the header's Keyboard block
 * @property {string[]} choices  the group README's Our choices bullets about this component
 * @property {string[]} notes    prose paragraphs after the summary, or the override's `usage` list
 * @property {boolean} notesFromOverride notes are Markdown from an override
 * @property {string} a11y       accessibility notes, Markdown
 * @property {boolean} a11yFromOverride
 * @property {Spec[]} specs
 * @property {Snippet[]} snippets
 * @property {string[]} usedIn   docs pages whose snippets use the API (only when it has no snippet of its own)
 * @property {{ path: string, summary: string }[]} files  (base only) every file in css/base/
 * @property {string | null} overridePath
 * @property {string} ourChoice  why, when no native element or APG pattern covers it ("" otherwise)
 * @property {string} sitePath
 *
 * @typedef {object} IndexRow
 * @property {string} title   the row's name cell, plain text
 * @property {string | null} cssPath the File cell's link, as a repo path
 * @property {boolean} ownCss  false when the File cell starts with "none" (a row with no CSS file of its own)
 * @property {string} api      the API cell, inline Markdown, `\|` unescaped
 * @property {string | null} examplePath
 * @property {Spec[]} specs    the Specs cell's links (label is inline Markdown)
 * @property {string[]} terms  attribute names in the API cell's code spans, for matching Our choices bullets
 *
 * @typedef {object} GroupReadme
 * @property {string} path
 * @property {IndexRow[]} rows        the index table, in row order
 * @property {string[]} choices       "Our choices" bullets, inline Markdown with the label kept
 * @property {string} convention      the bullet about the data-<component> attribute, or ""
 * @property {string} notShipped      the "Not shipped, and why" table, Markdown, or ""
 */

/**
 * Read css/components/<group>/README.md: the index table (columns
 * Name | File | API | Example | Specs), the "Our choices" bullets and the
 * "Not shipped, and why" table. Relative links become repo-root paths.
 * @param {string} md
 * @param {string} path
 * @returns {GroupReadme}
 */
function parseGroupReadme(md, path) {
  const text = rootLinks(md, posix.dirname(path));
  const index = tokenize(text).find((b) => b.type === "table" && b.rows[0][1] === "File" && b.rows[0][2] === "API");
  const rows = (index?.type === "table" ? index.rows.slice(1) : []).map(indexRow);
  const { sections } = splitSections(text, 2);
  const body = (/** @type {RegExp} */ re) => sections.find((s) => re.test(s.heading))?.body ?? "";
  const list = tokenize(body(/^Our choices$/i)).find((b) => b.type === "list");
  const all = list?.type === "list" ? list.items.map((i) => i.text.replace(/\s*\n\s*/g, " ")) : [];
  const convention = all.find((c) => c.includes("`data-<")) ?? "";
  const table = tokenize(body(/^Not shipped/i)).find((b) => b.type === "table");
  return { path, rows, choices: all, convention, notShipped: table?.raw ?? "" };
}

/** The links of a README table cell. @param {string} cell */
const cellLinks = (cell) => [...cell.matchAll(MD_LINK_RE)].map((m) => ({ label: m[1], url: m[2] }));

/** One row of a group README's index table. @param {string[]} cells Name | File | API | Example | Specs @returns {IndexRow} */
function indexRow([name, file, api, example, specs = ""]) {
  const css = cellLinks(file)[0]?.url ?? null;
  const terms = [...api.matchAll(/`([^`]+)`/g)].flatMap((m) => m[1].match(/^([a-z][\w-]*)(?:=|$)/)?.[1] ?? []);
  return {
    title: plainText(name),
    cssPath: css,
    ownCss: Boolean(css) && !/^none\b/i.test(file),
    api,
    examplePath: cellLinks(example)[0]?.url ?? null,
    specs: cellLinks(specs).map((s) => ({ label: /^\d/.test(s.label) ? `${specLabel(s.url)} ${s.label}` : s.label, url: s.url })),
    terms: [...new Set(terms)],
  };
}

/**
 * The Our choices bullets about one component: a bullet matches when one of
 * its code spans uses an attribute from the component's API, or its text
 * names the component's title (singular or plural). The general convention
 * bullet is left out; it is shown with the component API convention.
 * @param {GroupReadme | null} readme
 * @param {string} title
 * @param {string[]} terms
 */
function choicesFor(readme, title, terms) {
  if (!readme) return [];
  const phrase = title.toLowerCase().replace(/s\b/g, "").replace(/[^\w\s-]/g, "");
  const titleRe = new RegExp(`\\b${phrase.replace(/\s+/g, "\\s+")}s?\\b`, "i");
  const termRes = terms.map((t) => new RegExp(`(?:^|[\\s<])${t}(?:=|$|[\\s>])`));
  return readme.choices.filter((c) => {
    if (c === readme.convention) return false;
    const codes = [...c.matchAll(/`([^`]+)`/g)].map((m) => m[1]);
    return codes.some((code) => termRes.some((re) => re.test(code))) || titleRe.test(plainText(c));
  });
}

/** The content of <meta name="description">, or "". @param {string} html */
const metaDescription = (html) => {
  const m = html.match(/<meta\s+name="description"\s+content="([^"]*)"/i);
  return m ? unescapeHtml(m[1]).trim() : "";
};

/**
 * Example pages that use the markup API: a class="x" or an attribute name
 * from the first API line.
 * @param {string | null} api
 * @param {ExamplePage[]} pages
 */
function findUsage(api, pages) {
  const first = api?.split("\n")[0].trim() ?? "";
  const klass = first.match(/^class="([\w-]+)"/);
  const attr = first.match(/^([a-z][\w-]*)(?:=|$)/);
  /** @type {RegExp | null} */
  let re = null;
  if (klass) re = new RegExp(`class="(?:[^"]*\\s)?${klass[1]}(?:\\s[^"]*)?"`);
  else if (attr && attr[1] !== "class") re = new RegExp(`\\s${attr[1]}(?:[=\\s>])`);
  return re ? pages.filter((p) => re.test(p.html)).map((p) => p.path) : [];
}

/** Prose left in the first paragraph after its first sentence. @param {string} first @param {string} summary */
const restOfFirst = (first, summary) => {
  const rest = first.startsWith(summary) ? first.slice(summary.length).trim() : "";
  return rest ? [rest] : [];
};

/** A CSS file's header comment, parsed. @param {import("./repo.mjs").Repo} repo @param {string} path @returns {HeaderDoc} */
export const cssDoc = (repo, path) => {
  const css = repo.read(path);
  return parseHeader(headerComment(css), comments(css));
};

/** An override page under site/content/components/, or null. @param {import("./repo.mjs").Repo} repo @param {string} key */
const override = (repo, key) => {
  const path = `site/content/components/${key}.md`;
  return repo.exists(path) ? { path, ...parseFrontMatter(repo.read(path)) } : null;
};

/** The notes: an override's `usage` list (`usage: none` drops them), else the comment prose after the summary. */
function notesOf(/** @type {ReturnType<typeof override>} */ over, /** @type {HeaderDoc} */ doc, /** @type {string} */ description) {
  if (over && "usage" in over.data) return strList(over.data.usage).filter((u) => u !== "none");
  return description ? doc.prose : [...restOfFirst(doc.prose[0] ?? "", doc.summary), ...doc.prose.slice(1)];
}

/** The fields a component takes from its parsed CSS header. @param {HeaderDoc} doc */
const docFields = (doc) => ({ api: doc.api, apiInline: doc.apiInline, blocks: doc.blocks, keyboard: doc.keyboard });

/**
 * The fields the maintainer's override file (site/content/components/<name>.md) can replace.
 * @param {ReturnType<typeof override>} over
 * @param {HeaderDoc} doc
 * @param {string} description the example page's meta description
 */
const overrideFields = (over, doc, description) => ({
  ...overrideMeta(over),
  notes: notesOf(over, doc, description),
  a11y: over?.body || doc.a11y.join(" "),
  notesFromOverride: Boolean(over && "usage" in over.data),
});

/** Where the override lives, its "Our choice" line, and whether it wrote the accessibility notes. @param {ReturnType<typeof override>} over */
const overrideMeta = (over) => ({
  overridePath: over?.path ?? null,
  ourChoice: str(over?.data["our-choice"]),
  a11yFromOverride: Boolean(over?.body),
});

/**
 * What the group README's index row adds: its API cell, its specs (first,
 * then header URLs the index does not list, labelled by host) and the "Our choices" bullets.
 * @param {{ row: IndexRow, readme: GroupReadme } | null} indexed
 * @param {ReturnType<typeof override>} over
 * @param {HeaderDoc} doc
 * @param {string} title
 */
function indexFields(indexed, over, doc, title) {
  const indexSpecs = indexed?.row.specs ?? [];
  const known = new Set(indexSpecs.map((s) => s.url));
  return {
    indexApi: indexed?.row.api ?? null,
    indexPath: indexed?.readme.path ?? null,
    choices: choicesFor(indexed?.readme ?? null, title, indexed?.row.terms ?? []),
    specs: [...indexSpecs, ...specsFrom(over?.data.specs, doc.urls).filter((s) => !known.has(s.url))],
  };
}

/**
 * Where a component comes from.
 * @typedef {object} ComponentSource
 * @property {ComponentKind} group
 * @property {string} cssPath
 * @property {string | null} examplePath
 * @property {{ row: IndexRow, readme: GroupReadme } | null} [indexed] the group README's index row, when it has one
 */

/**
 * One component from its CSS file, example page, override and index row.
 * Its snippets are attached once every page's owner is known (./index.mjs).
 * @param {import("./repo.mjs").Repo} repo
 * @param {ExamplePage[]} examples
 * @param {ComponentSource} source
 * @returns {Component}
 */
function component(repo, examples, { group, cssPath, examplePath, indexed = null }) {
  const ownCss = indexed ? indexed.row.ownCss : true;
  const name = (ownCss ? cssPath : (examplePath ?? cssPath)).replace(/^.*\//, "").replace(/\.(?:css|html)$/, "");
  const doc = ownCss ? cssDoc(repo, cssPath) : parseHeader("", []);
  const over = override(repo, `${group}/${name}`);
  const description = metaDescription(examplePath ? repo.read(examplePath) : "");
  const { title, summary } = headline(over, indexed?.row ?? null, { name, description, doc });
  return {
    group,
    name,
    title,
    summary,
    cssPath,
    ownCss,
    examplePath,
    ...docFields(doc),
    ...overrideFields(over, doc, description),
    ...indexFields(indexed, over, doc, title),
    snippets: [],
    usedIn: examplePath ? [] : findUsage(doc.api, examples),
    files: [],
    sitePath: group === "layouts" ? `layouts/${name}.html` : `components/${group}/${name}.html`,
  };
}

/**
 * Title and summary: the override's, else the index row's or the example page's, else derived.
 * @param {ReturnType<typeof override>} over
 * @param {IndexRow | null} row
 * @param {{ name: string, description: string, doc: HeaderDoc }} from
 */
const headline = (over, row, { name, description, doc }) => ({
  title: str(over?.data.title) || row?.title || titleFromName(name),
  summary: str(over?.data.summary) || description || doc.summary,
});

/**
 * Every component group: the README's index table is the source of truth
 * for its rows, in row order; CSS files it does not list follow, sorted, so
 * nothing is dropped silently.
 * @param {import("./repo.mjs").Repo} repo
 * @param {ExamplePage[]} examples
 * @param {Set<string>} owned file names (no extension) a pattern owns
 */
export function loadComponentGroups(repo, examples, owned) {
  /** @type {Record<ComponentGroup, Component[]>} */
  const components = { atoms: [], molecules: [], organisms: [] };
  /** @type {Record<ComponentGroup, GroupReadme | null>} */
  const readmes = { atoms: null, molecules: null, organisms: null };
  for (const { group } of COMPONENT_GROUPS) {
    const dir = `css/components/${group}`;
    const readme = repo.exists(`${dir}/README.md`) ? parseGroupReadme(repo.read(`${dir}/README.md`), `${dir}/README.md`) : null;
    readmes[group] = readme;
    const rows = readme?.rows ?? [];
    for (const r of rows) {
      const file = r.ownCss ? r.cssPath : r.examplePath;
      if (!file || !repo.exists(file)) throw new Error(`${readme?.path}: the "${r.title}" row links ${file ?? "no file"}, which does not exist`);
    }
    const fromIndex = rows
      .map((row) => {
        const examplePath = row.examplePath && repo.exists(row.examplePath) ? row.examplePath : null;
        const cssPath = /** @type {string} */ (row.cssPath ?? row.examplePath);
        return component(repo, examples, { group, cssPath, examplePath, indexed: { row, readme: /** @type {GroupReadme} */ (readme) } });
      })
      .filter((c) => !owned.has(c.name));
    const listed = new Set(rows.filter((r) => r.ownCss).map((r) => r.cssPath));
    const rest = repo
      .list(dir, ".css")
      .filter((f) => !owned.has(f.replace(/\.css$/, "")) && !listed.has(`${dir}/${f}`))
      .map((f) => {
        const example = `examples/${group}/${f.replace(/\.css$/, ".html")}`;
        return component(repo, examples, { group, cssPath: `${dir}/${f}`, examplePath: repo.exists(example) ? example : null });
      });
    components[group] = [...fromIndex, ...rest];
  }
  return { components, readmes };
}

/** Layout primitives may live in any of these; the first file of a name wins. */
const LAYOUT_CSS_DIRS = /** @type {const} */ (["css/layout", "css/layouts", "css/components/layouts"]);
/** Standalone layout examples, joined to the CSS by file name. */
const LAYOUT_EXAMPLE_DIRS = /** @type {const} */ (["examples/layout", "examples/layouts"]);

/**
 * Layout primitives (LAYOUT_CSS_DIRS, examples in LAYOUT_EXAMPLE_DIRS)
 * and utilities (css/utilities/).
 * @param {import("./repo.mjs").Repo} repo
 * @param {ExamplePage[]} examples
 * @param {Set<string>} owned
 */
export function loadLayoutsAndUtilities(repo, examples, owned) {
  /** @type {Map<string, string>} file name → CSS path, first directory wins */
  const layoutCss = new Map();
  for (const dir of LAYOUT_CSS_DIRS) for (const f of repo.list(dir, ".css")) if (!owned.has(f.replace(/\.css$/, "")) && !layoutCss.has(f)) layoutCss.set(f, `${dir}/${f}`);
  const layouts = [...layoutCss.keys()].sort(byString).map((f) => {
    const example = LAYOUT_EXAMPLE_DIRS.map((d) => `${d}/${f.replace(/\.css$/, ".html")}`).find((p) => repo.exists(p)) ?? null;
    return component(repo, examples, { group: "layouts", cssPath: /** @type {string} */ (layoutCss.get(f)), examplePath: example });
  });
  const utilities = repo.list("css/utilities", ".css").map((f) => component(repo, examples, { group: "utilities", cssPath: `css/utilities/${f}`, examplePath: null }));
  return { layouts, utilities };
}

/**
 * Base elements: one page for every file in css/base/, live example
 * examples/base.html.
 * @param {import("./repo.mjs").Repo} repo
 * @returns {Component}
 */
export function loadBase(repo) {
  const files = repo.list("css/base", ".css").map((f) => ({ path: `css/base/${f}`, doc: cssDoc(repo, `css/base/${f}`) }));
  const over = override(repo, "base");
  const urls = [...new Set(files.flatMap((f) => comments(repo.read(f.path)).flatMap(findUrls)))];
  return {
    group: "base",
    name: "base",
    title: str(over?.data.title) || "Base elements",
    summary: str(over?.data.summary) || "Native HTML elements styled by the base layer.",
    cssPath: "css/base/",
    ownCss: true,
    examplePath: repo.exists("examples/base.html") ? "examples/base.html" : null,
    api: null,
    apiInline: [...new Set(files.flatMap((f) => f.doc.apiInline))],
    indexApi: null,
    indexPath: null,
    blocks: [],
    keyboard: [],
    choices: [],
    notes: [],
    notesFromOverride: false,
    a11y: over?.body || files.flatMap((f) => f.doc.a11y).join(" "),
    ...overrideMeta(over),
    specs: specsFrom(over?.data.specs, urls),
    snippets: [],
    usedIn: [],
    files: files.map((f) => ({ path: f.path, summary: capitalize((f.doc.label || f.doc.summary).replace(/^Base:\s*/, "")) })),
    sitePath: "components/base.html",
  };
}
