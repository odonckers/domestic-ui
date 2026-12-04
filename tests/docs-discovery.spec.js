import { test, expect } from "@playwright/test";
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { ROOT, build, generate } from "../site/build.mjs";
import { DIAGRAM_DIR } from "../site/lib/diagrams.mjs";
import { read, htmlValidate, fixtureDiagram, snippetBlocks, htmlFences, isDedentedSlice } from "./docs-source.js";

/*
 * Docs discovery: a new component with no site changes is picked up from a fixture root.
 */
test("discovery picks up a new component with no site changes", { tag: "@chromium" }, async () => {
  const fixture = mkdtempSync(join(tmpdir(), "dui-docs-"));
  try {
    for (const path of ["PRINCIPLES.md", "css", "examples", "site/content", DIAGRAM_DIR]) cpSync(join(ROOT, path), join(fixture, path), { recursive: true });
    // The fixture starts before any molecule exists (M3 "coming"); the test adds its own tabs files below.
    for (const path of ["css/components/molecules", "examples/molecules"]) rmSync(join(fixture, path), { recursive: true, force: true });
    const put = (/** @type {string} */ path, /** @type {string} */ text) => {
      mkdirSync(dirname(join(fixture, path)), { recursive: true });
      writeFileSync(join(fixture, path), text);
    };
    put(
      "css/components/atoms/demo.css",
      `/*
 * Atom: demo
 *
 * A demo atom used by the docs discovery test. It keeps a visible focus ring (WCAG 2.4.7).
 *
 * API
 *   class="demo"
 *
 * https://developer.mozilla.org/en-US/docs/Web/HTML/Element/button
 * https://www.w3.org/WAI/WCAG22/Understanding/focus-visible.html
 */
.demo {
  font-weight: var(--dui-font-weight-strong);
}
`,
    );
    const demo = `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="utf-8">
    <title>Demo · domestic-ui</title>
    <link rel="stylesheet" href="../../css/domestic.css">
  </head>
  <body>
    <main>
      <h1>Demo</h1>
      <!-- dui:snippet name="Plain" -->
      <p class="demo">
        Plain <code>\`\`\`</code> text.
      </p>
      <!-- /dui:snippet -->
      <!-- dui:snippet name="With a link" -->
      <p class="demo"><a href="#x">Link</a></p>
      <!-- /dui:snippet -->
    </main>
  </body>
</html>
`;
    put("examples/atoms/demo.html", demo);
    put(`${DIAGRAM_DIR}/demo.svg`, fixtureDiagram("demo", "Where a demo is used"));
    put("examples/atoms/index.html", demo.replace("Demo · domestic-ui", "Atoms · domestic-ui"));

    // Before its files land, the tabs pattern page is a short "coming" page.
    const before = generate(fixture);
    const tabsBefore = before.pages.find((p) => p.path === "patterns/tabs.html");
    if (!tabsBefore) throw new Error("no patterns/tabs.html page");
    const tabsBeforeMd = before.markdown(tabsBefore);
    expect(tabsBeforeMd).toContain("\n\nComing in M3.\n\n");
    expect(tabsBeforeMd).toContain("[APG Tabs pattern](https://www.w3.org/WAI/ARIA/apg/patterns/tabs/)");
    for (const absent of ["## Live example", "## Markup", "## Keyboard", "```"]) expect(tabsBeforeMd).not.toContain(absent);
    expect(tabsBefore?.snippets ?? []).toEqual([]);
    expect(before.files["llms.txt"]).toContain("- Tabs: Coming in M3.");

    // Then a molecule CSS file (with a Keyboard block) and its example page fill it in.
    put(
      "css/components/molecules/tabs.css",
      `/*
 * Molecule: tabs
 *
 * Tabs for the docs discovery test, following the APG Tabs pattern.
 *
 * API
 *   class="tabs"
 *
 * Keyboard
 *   Left Arrow / Right Arrow: moves focus between tabs (fixture)
 *   Home  moves focus to the first tab (fixture)
 *
 * https://www.w3.org/WAI/ARIA/apg/patterns/tabs/
 */
.tabs {
  display: block;
}
`,
    );
    const tabs = `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="utf-8">
    <title>Tabs · domestic-ui</title>
    <link rel="stylesheet" href="../../css/domestic.css">
  </head>
  <body>
    <main>
      <h1>Tabs</h1>
      <!-- dui:snippet name="Fixture tabs" -->
      <div class="tabs">
        <p>Fixture tabs.</p>
      </div>
      <!-- /dui:snippet -->
    </main>
  </body>
</html>
`;
    put("examples/molecules/tabs.html", tabs);

    // A layout primitive in css/layouts/ (plural) with an example in examples/layouts/.
    put(
      "css/layouts/demo-layout.css",
      `/*
 * Layout: .demo-layout
 *
 * A demo layout used by the docs discovery test.
 *
 * API
 *   class="demo-layout"
 */
.demo-layout {
  display: grid;
}
`,
    );
    put("examples/layouts/demo-layout.html", demo.replace("Demo · domestic-ui", "Demo layout · domestic-ui"));
    put(`${DIAGRAM_DIR}/demo-layout.svg`, fixtureDiagram("demo-layout", "Where a demo layout is used"));

    const result = build({ root: fixture });
    const out = (/** @type {string} */ path) => read(join(fixture, "_site", path));

    const page = out("components/atoms/demo.html");
    expect(page).toContain("<h1>Demo</h1>");
    expect(page, "the new page's diagram is inlined").toContain('aria-labelledby="diagram-demo-title" aria-describedby="diagram-demo-desc"');
    expect(page).toContain('src="../../live/atoms/demo--plain.html"');
    expect(page).toContain('src="../../live/atoms/demo--with-a-link.html"');
    expect(page).toContain('<a href="https://www.w3.org/WAI/WCAG22/Understanding/focus-visible.html">');
    expect(page).toContain("It keeps a visible focus ring (WCAG 2.4.7).");
    const expected = ['<p class="demo">\n  Plain <code>```</code> text.\n</p>', '<p class="demo"><a href="#x">Link</a></p>'];
    expect(snippetBlocks(page)).toEqual(expected);
    for (const code of expected) expect(isDedentedSlice(demo, code, /^[ \t]*$/)).toBe(true);
    const report = await htmlValidate.validateString(page, join(fixture, "_site/components/atoms/demo.html"));
    expect(report.valid, JSON.stringify(report.results)).toBe(true);
    expect(result.pages.map((p) => p.path)).not.toContain("components/atoms/index.html");

    const atoms = out("atoms/index.md");
    expect(atoms).toContain("[Demo](https://odonckers.github.io/domestic-ui/components/atoms/demo.md)");
    expect(atoms).not.toMatch(/coming in M2/i);
    // demo.css is not in the README index table: it still gets a page, after the table's rows.
    const atomPaths = result.pages.filter((p) => p.path.startsWith("components/atoms/")).map((p) => p.path);
    expect(atomPaths[atomPaths.length - 1]).toBe("components/atoms/demo.html");
    expect(page).toMatch(/<details open>\s*<summary><svg data-icon [^>]*aria-hidden="true" focusable="false">[\s\S]*?<\/svg>Atoms<\/summary>[\s\S]*aria-current="page">Demo<\/a>/);
    const molecules = out("molecules/index.md");
    expect(molecules, "an available pattern has no status note").toContain("[Tabs](https://odonckers.github.io/domestic-ui/patterns/tabs.md): Sections of content shown one at a time, chosen from a list of tabs.\n");
    expect(molecules).toContain("Coming in M3.");
    expect(page, "an available pattern has no status note in the sidebar").toContain('<a href="../../patterns/tabs.html">Tabs</a>');
    expect(page).toContain('<a href="../../patterns/disclosure.html">Disclosure <span class="docs-nav-note">(coming in M3)</span></a>');
    // The fixture has no demos/, CONTRIBUTING.md or CHANGELOG.md: the pages still exist and say so.
    expect(out("demos.md")).toContain("Coming in M5.");
    expect(out("examples/atoms/index.html"), "the showcase redirects to the level index").toContain('url=../../atoms/index.html"');
    expect(out("examples/atoms/demo.html")).toContain('url=../../components/atoms/demo.html"');

    // The tabs pattern page is filled in: demo, byte-identical markup, keyboard notes from the CSS.
    const paths = result.pages.map((p) => p.path);
    expect(paths, "a pattern owns its file names").not.toContain("components/molecules/tabs.html");
    const tabsPage = out("patterns/tabs.html");
    expect(tabsPage).not.toContain("Coming in M3.");
    expect(tabsPage).toContain('src="../live/molecules/tabs--fixture-tabs.html"');
    const tabsCode = ['<div class="tabs">\n  <p>Fixture tabs.</p>\n</div>'];
    expect(out("live/molecules/tabs--fixture-tabs.html"), "the render page is the same text").toContain(`\n${tabsCode[0]}\n`);
    expect(snippetBlocks(tabsPage)).toEqual(tabsCode);
    expect(result.pages.find((p) => p.path === "patterns/tabs.html")?.snippets?.map((s) => s.code)).toEqual(tabsCode);
    expect(isDedentedSlice(tabs, tabsCode[0], /^[ \t]*$/)).toBe(true);
    expect(htmlFences(out("patterns/tabs.md"))).toEqual(tabsCode);
    expect(tabsPage).toContain('<th scope="row"><kbd>Left Arrow</kbd> / <kbd>Right Arrow</kbd></th><td>moves focus between tabs (fixture)</td>');
    expect(tabsPage).toContain('<th scope="row"><kbd>Home</kbd></th><td>moves focus to the first tab (fixture)</td>');
    expect(tabsPage, "the CSS Keyboard block wins over the registry list").not.toContain("moves focus into the tab list");
    expect(tabsPage).toContain('<a href="https://www.w3.org/WAI/ARIA/apg/patterns/tabs/">APG Tabs pattern</a>');
    const tabsReport = await htmlValidate.validateString(tabsPage, join(fixture, "_site/patterns/tabs.html"));
    expect(tabsReport.valid, JSON.stringify(tabsReport.results)).toBe(true);
    // Grouped by level, as in the sidebar.
    const patternsIndex = out("patterns/index.md");
    expect(patternsIndex).toContain("| [Tabs](https://odonckers.github.io/domestic-ui/patterns/tabs.md) | Available |");
    expect(patternsIndex.indexOf("## Molecules")).toBeLessThan(patternsIndex.indexOf("[Tabs]"));
    expect(patternsIndex).not.toMatch(/^## M3/m);
    const guide = out("guides/simple-site-to-erp-app.md");
    expect(guide).toContain("chosen from a list of tabs.\n");
    expect(guide).not.toContain("tabs. Available.");
    expect(guide).not.toContain("Tabs (M3)");
    expect(guide).toContain("Not available yet: Disclosure (M3), Dialog and drawer (M3),");

    // The layout lands under Layouts, from css/layouts/ with its example in examples/layouts/.
    const layoutPage = out("layouts/demo-layout.html");
    expect(layoutPage).toContain('src="../live/layouts/demo-layout--plain.html"');
    expect(layoutPage).toMatch(/<details open>\s*<summary><svg data-icon [^>]*aria-hidden="true" focusable="false">[\s\S]*?<\/svg>Layout<\/summary>[\s\S]*aria-current="page">Demo layout<\/a>/);
    expect(out("layouts/index.md")).toContain("- [Demo layout](https://odonckers.github.io/domestic-ui/layouts/demo-layout.md): A demo layout used by the docs discovery test.");

    const readme = read(join(fixture, "README.md"));
    expect(readme).toContain('| Atoms | Demo | `class="demo"` | [Demo](https://odonckers.github.io/domestic-ui/components/atoms/demo.html) |');
    expect(readme).not.toContain("| Atoms | Coming in M2 |");
    expect(readme).toContain('| Molecules | Tabs | `class="tabs"` | [Tabs](https://odonckers.github.io/domestic-ui/patterns/tabs.html) |');
    expect(readme).toContain("| [Tabs](https://odonckers.github.io/domestic-ui/patterns/tabs.html) | M3 | Available |");
    expect(readme).toContain('| Layout | Demo layout | `class="demo-layout"` | [Demo layout](https://odonckers.github.io/domestic-ui/layouts/demo-layout.html) |');

    const llms = read(join(fixture, "llms.txt"));
    expect(llms).toContain("- [Demo](https://odonckers.github.io/domestic-ui/components/atoms/demo.md): A demo atom used by the docs discovery test.");
    expect(llms).toContain("- [Tabs](https://odonckers.github.io/domestic-ui/patterns/tabs.md): Available.");
    expect(llms).not.toContain("- Tabs: Coming in M3.");
    expect(llms.slice(llms.indexOf("## Layout\n"), llms.indexOf("## Atoms\n"))).toContain("- [Demo layout](https://odonckers.github.io/domestic-ui/layouts/demo-layout.md)");
    const full = read(join(fixture, "llms-full.txt"));
    // The snippet contains ``` so its fence must be longer.
    expect(full).toContain(`\`\`\`\`html\n${expected[0]}\n\`\`\`\``);
    expect(htmlFences(full)).toEqual(expect.arrayContaining([...expected, ...tabsCode]));
  } finally {
    rmSync(fixture, { recursive: true, force: true });
  }
});
