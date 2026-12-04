/*
 * Discovery: read the repository and return the model every page,
 * README.md and llms*.txt are generated from. Nothing here is hard-coded
 * per component, token group or principle; adding a file under css/ or
 * examples/ is enough for it to appear (see site/README.md).
 */
import { COMPONENT_GROUPS } from "../taxonomy.mjs";
import { loadBase, loadComponentGroups, loadLayoutsAndUtilities } from "./components.mjs";
import { loadDemoViews, loadDiagrams, loadOtherSystems, loadThemes } from "./data.mjs";
import { loadDemos, loadExamples, loadExplainers, loadGuides, loadLayers, loadPrinciples, loadTokenFiles, readOptional, releasedVersion } from "./content.mjs";
import { loadPatternFiles, loadPatterns } from "./patterns.mjs";
import { createRepo } from "./repo.mjs";
import { SNIPPET_NOTES_PATH, ownSnippets, ownedBy } from "./snippets.mjs";
import { readMarkdownDoc } from "./text.mjs";
import { loadVocabulary } from "./vocabulary.mjs";

/**
 * @typedef {import("./components.mjs").Component} Component
 * @typedef {import("./components.mjs").ComponentGroup} ComponentGroup
 * @typedef {import("./components.mjs").GroupReadme} GroupReadme
 * @typedef {import("./patterns.mjs").Pattern} Pattern
 * @typedef {import("./snippets.mjs").Snippet} Snippet
 * @typedef {import("./content.mjs").Guide} Guide
 * @typedef {import("./content.mjs").Explainer} Explainer
 * @typedef {import("./content.mjs").Principle} Principle
 * @typedef {import("../tokens.mjs").TokenFile} TokenFile
 *
 * @typedef {object} Model
 * @property {string} intro              site/content/readme-intro.md
 * @property {string} version            the released version (package.json), or "" before the first release
 * @property {string[]} layers           the cascade layer order in css/domestic.css
 * @property {import("./content.mjs").Principles} principles
 * @property {TokenFile[]} tokenFiles    every file in css/tokens/, values resolved
 * @property {Record<ComponentGroup, Component[]>} components  atoms, molecules and organisms, in index order
 * @property {Record<ComponentGroup, GroupReadme | null>} readmes  each group's README, null when it has none
 * @property {Component[]} layouts
 * @property {Component[]} utilities
 * @property {Component} base
 * @property {Pattern[]} patterns        in registry file order
 * @property {Guide[]} guides
 * @property {Explainer[]} explainers
 * @property {string} explainersReadme   explainers/README.md without its H1, or ""
 * @property {string} webComponentsReadme web-components/README.md without its H1, or ""
 * @property {import("./content.mjs").Demo[]} demos
 * @property {string} demosIntro         the first paragraph of demos/README.md, or ""
 * @property {import("../demo-views.mjs").DemoViews | null} demoViews  null without demo apps (a fixture root)
 * @property {string} contributing       CONTRIBUTING.md, or ""
 * @property {string} changelog          CHANGELOG.md, or ""
 * @property {Map<string, import("../diagrams.mjs").Diagram>} diagrams  site/assets/diagrams/<name>.svg by name
 * @property {import("./content.mjs").Example[]} examples
 * @property {Snippet[]} snippets        every snippet, each on exactly one page
 * @property {Record<string, Snippet[]>} principleSnippets  snippets shown on a principle page or the Themes page, by site path
 * @property {Record<string, string>} exampleTargets  where each old example URL now lives: example path → site path
 * @property {import("./data.mjs").ThemeDiff[]} themes  each prebuilt theme's tokens against their defaults
 * @property {import("../other-systems.mjs").OtherSystems | null} otherSystems  site/data/other-systems.json, null in a fixture root without it
 * @property {import("../vocabulary.mjs").Vocabulary} vocabulary  every documented attribute, word, class, element and knob
 */

/** Every component-like page, in docs order. @param {Model} model @returns {Component[]} */
export const allComponents = (model) => [model.base, ...COMPONENT_GROUPS.flatMap(({ group }) => model.components[group]), ...model.layouts, ...model.utilities];

/** The Themes page (site/lib/pages/tokens.mjs), under Principles after Theming: it shows the snippets with page="principles/themes". */
export const THEMES_PAGE = "principles/themes.html";

/**
 * @param {string} root repository root
 * @returns {Model}
 */
export function loadModel(root) {
  const repo = createRepo(root);
  const examples = loadExamples(repo);
  const { principles, purposes } = loadPrinciples(repo);
  const patternFiles = loadPatternFiles(repo);
  const owned = new Set(patternFiles.flatMap((p) => p.names));
  const groups = loadComponentGroups(repo, examples, owned);
  const { layouts, utilities } = loadLayoutsAndUtilities(repo, examples, owned);
  const base = loadBase(repo);
  const patterns = loadPatterns(repo, patternFiles);

  // Snippets: each one is shown and rendered on exactly one docs page, its owner.
  /** @type {Map<string, string>} example path → its component or pattern page */
  const exampleOwner = new Map();
  for (const c of [base, ...Object.values(groups.components).flat(), ...layouts, ...utilities]) if (c.examplePath) exampleOwner.set(c.examplePath, c.sitePath);
  for (const p of patterns) for (const e of p.examplePaths) exampleOwner.set(e, p.sitePath);
  const notes = /** @type {Record<string, Record<string, string>>} */ (repo.exists(SNIPPET_NOTES_PATH) ? repo.json(SNIPPET_NOTES_PATH) : {});
  const snippets = ownSnippets(examples, exampleOwner, notes);
  /** A component with its snippets, and where an API with no snippet of its own is used: the pages that render those examples. @param {Component} c @returns {Component} */
  const withSnippets = (c) => ({
    ...c,
    snippets: ownedBy(snippets, c.sitePath),
    usedIn: [...new Set(c.usedIn.flatMap((p) => snippets.filter((s) => s.source === p).map((s) => s.owner)))].filter((p) => p !== c.sitePath),
  });
  const { explainers, explainersReadme } = loadExplainers(repo);
  const { demos, demosIntro } = loadDemos(repo);

  return {
    intro: repo.read("site/content/readme-intro.md").trim(),
    version: releasedVersion(repo),
    layers: loadLayers(repo),
    principles,
    tokenFiles: loadTokenFiles(repo, purposes),
    components: { atoms: groups.components.atoms.map(withSnippets), molecules: groups.components.molecules.map(withSnippets), organisms: groups.components.organisms.map(withSnippets) },
    readmes: groups.readmes,
    layouts: layouts.map(withSnippets),
    utilities: utilities.map(withSnippets),
    base: withSnippets(base),
    patterns: patterns.map((p) => ({ ...p, snippets: ownedBy(snippets, p.sitePath) })),
    guides: loadGuides(repo),
    explainers,
    explainersReadme,
    webComponentsReadme: readMarkdownDoc(repo, "web-components/README.md").body,
    demos,
    demosIntro,
    // Only with demo apps present: a fixture root without demos/ has no views to link.
    demoViews: demos.length ? loadDemoViews(repo) : null,
    contributing: readOptional(repo, "CONTRIBUTING.md"),
    changelog: readOptional(repo, "CHANGELOG.md"),
    diagrams: loadDiagrams(repo),
    examples,
    snippets,
    principleSnippets: Object.fromEntries([...principles.sections.map((s) => s.sitePath), THEMES_PAGE].map((path) => [path, ownedBy(snippets, path)])),
    exampleTargets: exampleTargets(examples, snippets, exampleOwner),
    themes: loadThemes(repo),
    otherSystems: loadOtherSystems(repo),
    vocabulary: loadVocabulary(repo),
  };
}

/**
 * Where each old example URL now lives: the page that shows its snippets, a
 * group's showcase → that level's index, anything else → Getting started.
 * @param {import("./content.mjs").Example[]} examples
 * @param {Snippet[]} snippets
 * @param {Map<string, string>} exampleOwner
 * @returns {Record<string, string>}
 */
function exampleTargets(examples, snippets, exampleOwner) {
  return Object.fromEntries(
    examples.map((e) => {
      if (e.showcase) return [e.path, COMPONENT_GROUPS.some((g) => g.group === e.group) ? `${e.group}/index.html` : "index.html"];
      return [e.path, snippets.find((s) => s.source === e.path && !s.head)?.owner ?? exampleOwner.get(e.path) ?? "index.html"];
    }),
  );
}
