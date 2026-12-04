/*
 * Every docs page, in Docs sidebar order. Each page is a list of blocks;
 * a block is Markdown (rendered to HTML by ../markdown.mjs and used as-is
 * for the .md twin) or a pair of custom HTML and its Markdown equivalent.
 *
 * Links between pages are written as "site:<path>" and resolved per
 * output: relative in HTML, absolute in Markdown (see ../templates.mjs).
 */
import { sortedPatterns } from "../fragments.mjs";
import { COMPONENT_GROUPS } from "../taxonomy.mjs";
import { explainerPage, guidePage, homePage, principlePage, repoFilePage, webComponentsPage } from "./content.mjs";
import { demosPage, explainersIndex, guidesIndex, layoutsIndex, levelIndex, patternsIndex, principlesIndex } from "./indexes.mjs";
import { componentPage, patternPage } from "./reference.mjs";
import { themesPage, tokenFilePage, tokensIndex } from "./tokens.mjs";

/**
 * @typedef {import("../discovery/index.mjs").Model} Model
 * @typedef {import("./page.mjs").Page} Page
 */

/** @param {Model} model @returns {Page[]} */
export function buildPages(model) {
  // In the order of the Docs sidebar (./taxonomy.mjs), which lists each section's pages in this order.
  return [
    homePage(model),
    principlesIndex(model),
    ...model.principles.sections.flatMap((s) => (s.slug === "theming" ? [principlePage(model, s), themesPage(model)] : [principlePage(model, s)])),
    tokensIndex(model),
    ...model.tokenFiles.map((f) => tokenFilePage(model, f)),
    componentPage(model, model.base),
    ...model.utilities.map((c) => componentPage(model, c)),
    layoutsIndex(model),
    ...model.layouts.map((c) => componentPage(model, c)),
    ...COMPONENT_GROUPS.flatMap(({ group }) => [levelIndex(model, group), ...model.components[group].map((c) => componentPage(model, c))]),
    patternsIndex(model),
    ...sortedPatterns(model).map((p) => patternPage(model, p)),
    webComponentsPage(model),
    guidesIndex(model),
    ...model.guides.map((g) => guidePage(model, g)),
    explainersIndex(model),
    ...model.explainers.map((e) => explainerPage(model, e)),
    demosPage(model),
    repoFilePage(model, "CONTRIBUTING.md", model.contributing, "contributing"),
    repoFilePage(model, "CHANGELOG.md", model.changelog, "changelog"),
  ];
}
