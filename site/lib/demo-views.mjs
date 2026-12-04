/*
 * The demo views (dashboard, account settings, orders), from
 * site/data/demo-views.json (read and checked by ./discovery/data.mjs):
 * each view's source file per app, and the docs pages it uses. demos.html
 * lists them; each listed page gets a "Demos:" line under See also. The
 * build fails on a path that does not exist, so a renamed demo file cannot
 * leave a dead link.
 */

/** The demo app published with the docs: it needs no build (site/build.mjs copies it). */
export const LIVE_DEMO = "demos/vanilla";

/**
 * @typedef {object} DemoApp
 * @property {string} id     directory under demos/ ("vanilla")
 * @property {string} title  "Plain HTML"
 *
 * @typedef {object} DemoView
 * @property {string} id
 * @property {string} title        "Account settings"
 * @property {string} description  one plain line
 * @property {Record<string, string>} paths  app id → repo path of the view's source (file or directory)
 * @property {string[]} pages      docs pages it uses, site paths without ".html" ("patterns/nav")
 * @property {Record<string, string>} [notes]  page → a short note shown after the view's name there
 * @property {Record<string, string>} sourceUrls  app id → GitHub URL of its source (set by discovery)
 * @property {string} livePath     the plain HTML view published with the docs (under LIVE_DEMO), or "" (set by discovery)
 *
 * @typedef {{ apps: DemoApp[], views: DemoView[] }} DemoViews
 */

/**
 * "[Plain HTML](…), [React](…), …": each app linking the view's source.
 * @param {DemoViews} data
 * @param {DemoView} view
 */
export const demoAppLinksMd = (data, view) => data.apps.map((a) => `[${a.title}](${view.sourceUrls[a.id]})`).join(", ");

/**
 * "Dashboard view ([Plain HTML](…), [React](…), …)"
 * @param {DemoViews} data
 * @param {DemoView} view
 * @param {string} [page] site path without ".html", for the view's note on that page
 */
export const demoViewMd = (data, view, page) => {
  const note = page && view.notes?.[page] ? `, ${view.notes[page]}` : "";
  return `${view.title} view${note} (${demoAppLinksMd(data, view)})`;
};
