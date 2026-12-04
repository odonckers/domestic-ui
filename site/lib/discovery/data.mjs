/*
 * The data files and assets the docs read as they are: site/data/*.json,
 * the header diagrams, and the theme files. Each is checked here, at the
 * boundary, so the pages can trust what they get.
 */
import { parseDiagram, DIAGRAM_DIR } from "../diagrams.mjs";
import { LIVE_DEMO } from "../demo-views.mjs";
import { OTHER_SYSTEMS_PATH } from "../other-systems.mjs";
import { REPO_URL, THEMES } from "../util.mjs";

/**
 * @typedef {import("./repo.mjs").Repo} Repo
 * @typedef {import("../demo-views.mjs").DemoViews} DemoViews
 * @typedef {{ id: string, title: string, file: string, tokens: { name: string, value: string, default: string }[] }} ThemeDiff
 */

const DEMO_VIEWS_PATH = "site/data/demo-views.json";

/**
 * site/data/demo-views.json, checked, with each view's source URLs and
 * live path. Null when the file does not exist.
 * @param {Repo} repo
 * @returns {DemoViews | null}
 */
export function loadDemoViews(repo) {
  if (!repo.exists(DEMO_VIEWS_PATH)) return null;
  const data = /** @type {DemoViews} */ (repo.json(DEMO_VIEWS_PATH));
  const problems = demoViewProblems(repo, data);
  if (problems.length) throw new Error(`${DEMO_VIEWS_PATH} is invalid:\n  ${problems.join("\n  ")}`);
  // GitHub links a directory with /tree/ and a file with /blob/.
  const url = (/** @type {string} */ path) => `${REPO_URL}/${repo.isDir(path) ? "tree" : "blob"}/main/${path}`;
  return {
    apps: data.apps,
    views: data.views.map((v) => {
      const vanilla = v.paths.vanilla;
      return {
        ...v,
        sourceUrls: Object.fromEntries(data.apps.map((a) => [a.id, url(v.paths[a.id])])),
        livePath: vanilla?.startsWith(`${LIVE_DEMO}/`) && repo.exists(vanilla) ? vanilla : "",
      };
    }),
  };
}

/** @param {DemoViews["views"][number]} v @returns {string[]} */
function viewShapeProblems(v) {
  const problems = [];
  for (const key of /** @type {const} */ (["id", "title", "description"])) if (typeof v[key] !== "string" || !v[key]) problems.push(`views["${v.id}"].${key}: a string is required`);
  if (!Array.isArray(v.pages)) problems.push(`views["${v.id}"].pages: a list is required`);
  return problems;
}

/** Every app has an existing source path in every view. @param {Repo} repo @param {DemoViews["views"][number]} v @param {DemoViews["apps"]} apps @returns {string[]} */
function viewPathProblems(repo, v, apps) {
  return apps.flatMap((app) => {
    const path = v.paths?.[app.id];
    if (!path) return [`views["${v.id}"].paths.${app.id}: missing`];
    return repo.exists(path) ? [] : [`views["${v.id}"].paths.${app.id}: ${path} does not exist`];
  });
}

/** @param {Repo} repo @param {DemoViews} data @returns {string[]} */
function demoViewProblems(repo, data) {
  const problems = [];
  if (!Array.isArray(data.apps) || !data.apps.length) problems.push("apps: a non-empty list is required");
  if (!Array.isArray(data.views) || !data.views.length) problems.push("views: a non-empty list is required");
  for (const v of data.views ?? []) problems.push(...viewShapeProblems(v), ...viewPathProblems(repo, v, data.apps ?? []));
  return problems;
}

/**
 * Every header diagram, by name. Never throws for content; see checkDiagrams().
 * @param {Repo} repo
 */
export const loadDiagrams = (repo) => new Map(repo.list(DIAGRAM_DIR, ".svg").map((file) => [file.slice(0, -4), parseDiagram(file, repo.read(`${DIAGRAM_DIR}/${file}`))]));

/**
 * site/data/other-systems.json, or null when the repository has none (test
 * fixtures). Checked against the built pages by ../other-systems.mjs.
 * @param {Repo} repo
 * @returns {import("../other-systems.mjs").OtherSystems | null}
 */
export const loadOtherSystems = (repo) => (repo.exists(OTHER_SYSTEMS_PATH) ? /** @type {import("../other-systems.mjs").OtherSystems} */ (repo.json(OTHER_SYSTEMS_PATH)) : null);

/**
 * Each theme file's tokens, with the default value from
 * css/tokens/semantic.css and the theme's value, so the Themes page table
 * cannot drift.
 * @param {Repo} repo
 * @returns {ThemeDiff[]}
 */
export function loadThemes(repo) {
  const strip = (/** @type {string} */ css) => css.replace(/\/\*[\s\S]*?\*\//g, "");
  const semantic = repo.exists("css/tokens/semantic.css") ? strip(repo.read("css/tokens/semantic.css")) : "";
  const defaultOf = (/** @type {string} */ name) => semantic.match(new RegExp(`${name}\\s*:\\s*([^;]+);`))?.[1].trim() ?? "";
  return THEMES.filter((t) => repo.exists(`css/themes/${t.id}.css`)).map((t) => {
    const file = `css/themes/${t.id}.css`;
    const tokens = [...strip(repo.read(file)).matchAll(/(--dui-[\w-]+)\s*:\s*([^;]+);/g)].map((m) => ({ name: m[1], value: m[2].trim(), default: defaultOf(m[1]) }));
    return { ...t, file, tokens };
  });
}
