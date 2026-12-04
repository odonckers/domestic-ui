# domestic-ui demos: accessibility checker

Checks the built demo apps the same way the repository checks `examples/`: Playwright with
[axe](https://github.com/dequelabs/axe-core) (tags `wcag2a`, `wcag2aa`, `wcag21a`, `wcag21aa`,
`wcag22aa`), in light and dark, with every `<details>` opened and checked again. Any request that
leaves the local server fails the test.

For each view it also checks `lang="en"`, the page title, exactly one `<h1>` and one `main#main`. It
checks that a `<dui-app-shell data-app-shell>` upgraded (its Menu toggle shows) and that the shell's main
navigation (`nav[aria-label="Main"]`) has one `aria-current="page"` link. It checks that the first Tab
stop is the skip link and that following it stays on the view. It checks that domestic-ui's CSS applied
(`--dui-space-m` is set, `.cluster` is flex, `.visually-hidden` hides the skip link) and that the atoms
applied: a `data-text` lead (except on orders) and footer, a tinted `data-badge` on the dashboard, and
the `role="switch"` checkboxes drawn with `appearance: none` on settings. On orders it checks a page
header, a filter bar, two upgraded `<dui-combobox>` fields, a `<dui-table>` with sort buttons and "select
all" around a `table[data-table]` in a `data-scroll="inline"` region, a tinted badge in it, and a
"Compact table" switch that sets `data-density="compact"` on that region. On orders it also filters by
status, and checks that an order link in the table or in the `data-list-detail` list shows that order in
the order details sidebar with `aria-current="page"` on its list link. For the prerendered apps (vanilla,
Astro) it checks with JavaScript off that every row, the order list and the default order are there and
fit 320px.

Small screens: every view also loads at 320×640 and 375×812. It must not scroll sideways
(`scrollWidth > clientWidth` on `<html>` or `<body>`), with `<details>` closed and open. The failure
lists the elements that stick out. Axe runs again at both sizes in light and dark.

- `apps.js`: where each app's static output lives and the URL of each view.
- `serve.mjs`: tiny zero-dependency static server (`--root`, `--port`, `--spa` for a fallback to
  `/index.html`). `/foo/` serves `/foo/index.html`.
- `playwright.config.js`: one project and one server per app.

## Ports

Each app gets its own server. By default they listen on 4301 (vanilla), 4302 (react),
4303 (angular), 4304 (astro), 4305 (vue) and 4306 (svelte), and an already running server on
those ports is reused outside CI. Set `PORT` to move all six, for example to run two checkouts
side by side: `PORT=4373 npm test` uses 4373 to 4378 (vanilla, react, angular, astro, vue, svelte).

## Prerequisites

- Node 24
- The app you want to check, built (`npm ci && npm run build` in its folder; vanilla needs nothing)

## Run

```sh
cd demos/a11y
npm ci
npx playwright install chromium

npm test                  # all six apps (build every app but vanilla first)
DEMO_APP=react npm test   # one app: vanilla, react, angular, astro, vue or svelte
PORT=4373 npm test        # servers on 4373-4378 instead of 4301-4306

npm run lint:html         # html-validate on vanilla and the built astro pages
npm run lint:html:vanilla # or one of them
npm run lint:html:astro
```
