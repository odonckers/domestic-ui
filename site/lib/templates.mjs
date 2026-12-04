/*
 * Page templates: the HTML document around each page, and its Markdown twin.
 *
 * Accessibility notes (WCAG 2.2 AA):
 * - The frame is the app shell (css/layout/app-shell.css,
 *   web-components/dui-app-shell.js): landmarks in source order, app bar
 *   <header>, the Docs <nav> sidebar, <main>, an optional "On this page"
 *   <aside>. The page footer (previous and next, small print) ends <main>,
 *   which scrolls inside its panel beside the sidebar. Narrow screens get the sidebar as a modal drawer from
 *   the Menu button; without JavaScript it stacks above main.
 * - The skip link comes before the shell and is the first focusable
 *   element (2.4.1 Bypass Blocks). It reuses the .visually-hidden utility,
 *   which shows it on focus.
 * - <main tabindex="-1"> so following the skip link moves focus there,
 *   not only the sequential focus starting point.
 * - One <h1> per page; Markdown headings start at h2.
 * - Wide tables and code blocks scroll in a named, focusable
 *   [data-scroll="inline"] region (site.css).
 * - Visible focus, color-scheme and forced colors come from the base CSS.
 */
import { inline } from "./markdown.mjs";
import { markdownToHtml, uniqueId } from "./markdown-html.mjs";
import { renderBreadcrumb, renderNav, renderPrevNext, renderSections } from "./nav.mjs";
import { REPO_URL, SITE_URL, BLOB_URL, THEMES, THEME_KEY, THEME_RESTORE, escapeHtml, relativeUrl, twinPath } from "./util.mjs";

/** @typedef {import("./pages/page.mjs").Page} Page */

/** The data-scroll="inline" API is an element with role="region" (css/layout/scroll.css), which html-validate would have be a <section>. */
const REGIONS_NOTE = '<!-- [html-validate-disable-block prefer-native-element: data-scroll="inline" regions (code blocks, wide tables) are elements with role="region", the css/layout/scroll.css API] -->';

/**
 * @param {Page} page
 * @param {ReturnType<typeof import("./nav.mjs").navTree>} tree the sidebar
 */
export function renderHtml(page, tree) {
  const link = (/** @type {string} */ target) => relativeUrl(page.path, target);
  const resolveLink = (/** @type {string} */ href) => (href.startsWith("site:") ? link(href.slice(5)) : href);
  const ids = new Set(["main"]);
  /** @type {import("./pages/page.mjs").HtmlContext} */
  const ctx = {
    link,
    inline: (text) => inline(text, { resolveLink }),
    heading: (/** @type {number} */ level, /** @type {string} */ text) => `<h${level} id="${uniqueId(text, ids)}">${escapeHtml(text)}</h${level}>`,
  };
  const body = page.blocks.map((b) => (b.html ? b.html(ctx) : markdownToHtml(b.md, { resolveLink, ids, caption: page.heading }))).join("\n");

  const toc = page.wide ? "" : tocHtml(body);

  return `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>${escapeHtml(page.title)} · domestic-ui docs</title>
    <meta name="description" content="${escapeHtml(page.description)}">
    <link rel="stylesheet" href="${link("css/domestic.css")}">
    <link rel="stylesheet" href="${link("css/fonts/inter.css")}">
${THEMES.map((t) => `    <link rel="stylesheet" href="${link(`css/themes/${t.id}.css`)}">`).join("\n")}
    <script>${THEME_RESTORE}</script>
    <link rel="stylesheet" href="${link("site.css")}">
    <link rel="alternate" type="text/markdown" href="${link(twinPath(page.path))}">
    <script type="module" src="${link("web-components/dui-app-shell.js")}"></script>
    <script type="module" src="${link("web-components/dui-tooltip.js")}"></script>
    <script type="module" src="${link("web-components/dui-combobox.js")}"></script>
    <script src="${link("site.js")}" defer></script>
    <script src="${link("highlight.js")}" defer></script>
  </head>
  <body>
    <a class="skip-link visually-hidden" href="#main">Skip to content</a>

    <dui-app-shell data-app-shell class="docs-shell">
      ${appBarHtml(page, link)}
      ${renderNav(page, tree, link)}
      <main id="main" tabindex="-1">
        <article class="docs-content"${page.wide ? " data-wide" : ""}>
${/role="region"/.test(body) ? `${REGIONS_NOTE}\n` : ""}${renderBreadcrumb(page, link)}
<h1>${escapeHtml(page.heading)}</h1>
${body}
        </article>
        <footer class="docs-footer">
${renderPrevNext(page, tree, link)}
          <p><small>domestic-ui is <a href="${BLOB_URL}LICENSE">MIT licensed</a>. <a href="${REPO_URL}">Source on GitHub</a>. <a href="${escapeHtml(page.source.href)}">${escapeHtml(page.source.label)}</a>. <a href="${link("llms.txt")}">llms.txt</a></small></p>
        </footer>
      </main>${toc}
    </dui-app-shell>
${searchDialogHtml(link)}
  </body>
</html>
`;
}

/**
 * The app bar: the Menu toggle, the site name, the section links, Search,
 * the theme menu and GitHub.
 * @param {Page} page
 * @param {(target: string) => string} link
 */
function appBarHtml(page, link) {
  return `<header>
        <dui-tooltip>
          <button type="button" data-button="quiet icon" aria-controls="docs-nav" aria-expanded="true" hidden>
            <svg data-icon viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><rect width="18" height="18" x="3" y="3" rx="2"></rect><path d="M9 3v18"></path></svg>
            <span class="visually-hidden">Menu</span>
          </button>
          <span popover="hint" role="tooltip" aria-hidden="true">Menu</span>
        </dui-tooltip>
        <a class="docs-name" href="${link("index.html")}">domestic-ui</a>
        ${renderSections(page, link)}
        <!-- Site search: hidden until site.js runs, so with JavaScript off nothing broken shows. -->
        <div class="docs-search" data-docs-search hidden>
          <button type="button" data-button="secondary" commandfor="docs-search-dialog" command="show-modal" aria-haspopup="dialog" aria-keyshortcuts="Control+K Meta+K">
            <!-- Lucide: search -->
            <svg data-icon viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><circle cx="11" cy="11" r="8"></circle><path d="m21 21-4.3-4.3"></path></svg>
            <span class="docs-search-label">Search</span>
            <kbd class="docs-search-kbd" aria-hidden="true">Ctrl K</kbd>
          </button>
        </div>
        <div class="docs-theme" data-docs-theme="${THEME_KEY}" hidden>
          <label for="docs-theme-select">Theme</label>
          <select id="docs-theme-select">
            <option value="">Default</option>
${THEMES.map((t) => `            <option value="${t.id}">${t.title}</option>`).join("\n")}
          </select>
        </div>
        <dui-tooltip class="docs-github">
          <a href="${REPO_URL}" data-button="quiet icon">
            <!-- Lucide: github -->
            <svg data-icon viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M15 22v-4a4.8 4.8 0 0 0-1-3.5c3 0 6-2 6-5.5.08-1.25-.27-2.48-1-3.5.28-1.15.28-2.35 0-3.5 0 0-1 0-3 1.5-2.64-.5-5.36-.5-8 0C6 2 5 2 5 2c-.3 1.15-.3 2.35 0 3.5A5.403 5.403 0 0 0 4 9c0 3.5 3 5.5 6 5.5-.39.49-.68 1.05-.85 1.65-.17.6-.22 1.23-.15 1.85v4"></path><path d="M9 18c-4.51 2-5-2-7-2"></path></svg>
            <span class="visually-hidden">GitHub</span>
          </a>
          <span popover="hint" role="tooltip" aria-hidden="true">GitHub</span>
        </dui-tooltip>
      </header>`;
}

/**
 * The search dialog (APG Dialog (Modal) holding an APG Combobox), opened by
 * the app bar's Search button. site.js fills the empty datalist from
 * search-index.json on first open; see explainers/search-dialog.md. The
 * title row is a <div>, not dialog.css's <header>: outside a sectioning
 * element a <header> is a second banner landmark on the page.
 * @param {(target: string) => string} link
 */
function searchDialogHtml(link) {
  return `    <dialog id="docs-search-dialog" class="docs-search-dialog" data-dialog closedby="any" aria-labelledby="docs-search-title" data-search-index="${escapeHtml(link("search-index.json"))}">
      <div class="docs-search-head">
        <h2 id="docs-search-title">Search</h2>
        <button type="button" data-button="quiet icon" commandfor="docs-search-dialog" command="close">
          <!-- Lucide: x -->
          <svg data-icon viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M18 6 6 18"></path><path d="m6 6 12 12"></path></svg>
          <span class="visually-hidden">Close</span>
        </button>
      </div>
      <dui-combobox>
        <label for="docs-search-input">Search the docs</label>
        <input type="text" id="docs-search-input" list="docs-search-options" autocomplete="off" spellcheck="false" enterkeyhint="go" autofocus>
        <datalist id="docs-search-options"></datalist>
      </dui-combobox>
      <p class="docs-search-message" data-search-empty hidden></p>
      <p class="docs-search-message" data-search-load role="status"></p>
    </dialog>`;
}

/**
 * The "On this page" auxiliary sidebar: a link to each h2 of the body, or
 * "" when there are fewer than two.
 * @param {string} body
 */
function tocHtml(body) {
  const h2s = [...body.matchAll(/<h2 id="([^"]+)">([\s\S]*?)<\/h2>/g)].map((m) => ({ id: m[1], text: m[2].replace(/<[^>]*>/g, "") }));
  if (h2s.length < 2) return "";
  return `
      <aside class="docs-toc" aria-labelledby="docs-toc-title">
        <h2 id="docs-toc-title">On this page</h2>
        <ul>
${h2s.map((h) => `          <li><a href="#${h.id}">${h.text}</a></li>`).join("\n")}
        </ul>
      </aside>`;
}

/**
 * Resolve "site:" links to absolute URLs. Links to docs pages point at
 * their Markdown twin when `twins` is given (for llms files), else at HTML.
 * @param {string} md
 * @param {Set<string>} [twins] site paths of pages that have a .md twin
 */
export function resolveSiteLinks(md, twins) {
  return md.replace(/\]\(site:([^)\s]*)\)/g, (_, target) => {
    const [path, hash = ""] = target.split(/(?=#)/);
    const url = twins?.has(path) ? twinPath(path) : path;
    return `](${SITE_URL}${url}${hash})`;
  });
}

/**
 * The Markdown twin of a page: its title, then every block's Markdown.
 * @param {Page} page
 * @param {Set<string>} twins
 * @param {{ full?: boolean }} [options] full: for llms-full.txt, without the blocks marked inFull: false
 */
export function renderMarkdown(page, twins, { full = false } = {}) {
  const parts = [`# ${page.heading}`, ...page.blocks.filter((b) => !full || b.inFull !== false).map((b) => b.md).filter(Boolean)];
  return `${resolveSiteLinks(parts.join("\n\n"), twins)}\n`;
}
