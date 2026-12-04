/**
 * Cross-checks between discovery and the built pages. Each returns a problem
 * message or nothing; checkSite throws once with every problem, so a build
 * reports all of them together.
 */
import { NAV } from "./taxonomy.mjs";

/** @typedef {import("./pages/page.mjs").Page} Page */
/** @typedef {import("./discovery/index.mjs").Model} Model */

/** @param {Page[]} pages @returns {string[]} */
const navProblems = (pages) =>
  NAV.filter((entry) => !pages.some((p) => p.path === entry.path)).map(
    (entry) => `The Docs sidebar entry "${entry.title}" links ${entry.path}, which no page builds`,
  );

/** Every snippet is shown and rendered on exactly one docs page. @param {Model} model @param {Page[]} pages @returns {string[]} */
function snippetProblems(model, pages) {
  return model.snippets.flatMap((s) => {
    const on = pages.filter((p) => p.snippets?.includes(s)).map((p) => p.path);
    if (on.length === 1) return [];
    return [`${s.source}: snippet "${s.name}" must be on exactly one docs page; it is on ${on.join(", ") || "none"} (owner ${s.owner})`];
  });
}

/** Every page a demo view names is built (site/data/demo-views.json). @param {Model} model @param {Page[]} pages @returns {string[]} */
function demoViewProblems(model, pages) {
  return (model.demoViews?.views ?? []).flatMap((v) =>
    [...v.pages, ...Object.keys(v.notes ?? {})]
      .filter((page) => !pages.some((p) => p.path === `${page}.html`))
      .map((page) => `site/data/demo-views.json: view "${v.id}" names ${page}, which no page builds`),
  );
}

/**
 * Throw one error listing every broken invariant.
 * @param {Model} model
 * @param {Page[]} pages
 */
export function checkSite(model, pages) {
  const problems = [...navProblems(pages), ...snippetProblems(model, pages), ...demoViewProblems(model, pages)];
  if (problems.length) throw new Error(problems.join("\n"));
}
