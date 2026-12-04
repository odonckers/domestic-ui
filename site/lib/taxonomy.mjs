/*
 * How the docs are organized, in one table: the Docs sidebar entries in
 * order, each a section that pages are filed under (Page["section"]). The
 * app bar's top sections, the levels patterns are filed by, and the
 * component groups under css/components/ all derive from it.
 */

/**
 * The Docs sidebar, in order. A row with `level` is a level of the docs
 * (Atomic Design): a pattern's `level` front matter names one. A row with
 * `milestone` is also a component group, css/components/<id>/, planned in
 * that milestone.
 */
export const NAV = /** @type {const} */ ([
  { id: "home", title: "Getting started", icon: "rocket", path: "index.html", top: "Get started" },
  { id: "principles", title: "Principles", icon: "compass", path: "principles/index.html", top: "Foundations" },
  { id: "tokens", title: "Tokens", icon: "palette", path: "tokens/index.html", top: "Foundations", level: { title: "Tokens", singular: "token" } },
  { id: "base", title: "Base", icon: "type", path: "components/base.html", top: "Foundations" },
  { id: "layouts", title: "Layout", icon: "layout-panel-left", path: "layouts/index.html", top: "Foundations", level: { title: "Layouts", singular: "layout" } },
  { id: "atoms", title: "Atoms", icon: "atom", path: "atoms/index.html", top: "Components", level: { title: "Atoms", singular: "atom" }, milestone: "M2" },
  { id: "molecules", title: "Molecules", icon: "share-2", path: "molecules/index.html", top: "Components", level: { title: "Molecules", singular: "molecule" }, milestone: "M3" },
  { id: "organisms", title: "Organisms", icon: "network", path: "organisms/index.html", top: "Components", level: { title: "Organisms", singular: "organism" }, milestone: "M3b" },
  { id: "web-components", title: "Web components", icon: "code-xml", path: "components/web-components.html", top: "Components" },
  { id: "patterns", title: "Patterns", icon: "puzzle", path: "patterns/index.html", top: "Patterns & guides" },
  { id: "guides", title: "Guides", icon: "book-open", path: "guides/index.html", top: "Patterns & guides" },
  { id: "explainers", title: "Explainers", icon: "scroll-text", path: "explainers/index.html", top: "Patterns & guides" },
  { id: "demos", title: "Demos", icon: "app-window", path: "demos.html", top: "Demos" },
  { id: "contributing", title: "Contributing", icon: "git-pull-request-arrow", path: "contributing.html", top: "Get started" },
  { id: "changelog", title: "Changelog", icon: "history", path: "changelog.html", top: "Get started" },
]);

/**
 * @typedef {(typeof NAV)[number]} NavEntry
 * @typedef {NavEntry["id"]} Section  where a page is listed in the Docs sidebar
 * @typedef {Extract<NavEntry, { level: object }>["id"]} Level  tokens | layouts | atoms | molecules | organisms
 * @typedef {Extract<NavEntry, { milestone: string }>["id"]} ComponentGroup  atoms | molecules | organisms
 */

/** The site path of a section's own page. @param {Section} section */
export const sectionPath = (section) => /** @type {NavEntry} */ (NAV.find((e) => e.id === section)).path;

/** The app bar's sections, in order. Each links its first entry's page. */
export const TOP = [...new Set(NAV.map((e) => e.top))].map((title) => ({ title, path: /** @type {NavEntry} */ (NAV.find((e) => e.top === title)).path }));

/** The levels, in sidebar order. */
export const LEVELS = NAV.flatMap((e) => ("level" in e ? [{ level: /** @type {Level} */ (e.id), title: e.level.title, singular: e.level.singular }] : []));

/** The component groups under css/components/, and the milestone each lands in. */
export const COMPONENT_GROUPS = NAV.flatMap((e) => ("milestone" in e ? [{ group: /** @type {ComponentGroup} */ (e.id), title: e.title, milestone: e.milestone }] : []));
