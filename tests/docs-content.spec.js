import { test, expect } from "@playwright/test";
import { cpSync, existsSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ROOT, generate } from "../site/build.mjs";
import { extractSnippets } from "../site/lib/discovery/snippets.mjs";
import { linksOf, validateOtherSystems } from "../site/lib/other-systems.mjs";
import { DIAGRAM_DIR } from "../site/lib/diagrams.mjs";
import { escapeHtml } from "../site/lib/util.mjs";
import { SITE_DIR, builtPages } from "./docs-helpers.js";
import { site, read, fixtureDiagram, snippetBlocks } from "./docs-source.js";

/*
 * Docs content checks: the "how other systems do it" section and the atoms pages built from the group README.
 */
test.describe("how other systems do it", { tag: "@chromium" }, () => {

  // Read the data here, independently of the build's renderer.
  const data = JSON.parse(read(join(ROOT, "site/data/other-systems.json")));
  const order = ["apple", "material", "geist"];
  const NOTE = "For comparison only; these are not the standard this system follows.";
  /** The expected Markdown section for one key, with its heading at `hashes`. @param {string} key @param {string} hashes */
  const expectedMd = (key, hashes) =>
    [
      `${hashes} How other systems do it`,
      "",
      NOTE,
      "",
      ...order.flatMap((s) => {
        const links = linksOf(data.pages[key][s]);
        return links.length ? links.map((link) => `- [${data.systems[s].name}: ${link.title}](${link.url})`) : [`- ${data.systems[s].name}: No equivalent`];
      }),
    ].join("\n");

  test("every entry is the last section of its page, Markdown twin and llms-full.txt part, after the spec links", () => {
    const keys = Object.keys(data.pages);
    expect(keys.length).toBeGreaterThan(0);
    const full = read(join(SITE_DIR, "llms-full.txt"));
    for (const key of keys) {
      const html = read(join(SITE_DIR, `${key}.html`));
      // The page's own content: main's <article> (previous and next links follow it).
      const main = html.slice(html.indexOf("<main"), html.indexOf("</article>"));
      const headings = [...main.matchAll(/<h2 id="([^"]*)">/g)].map((m) => m[1]);
      expect(headings.at(-1), `${key}: last h2`).toBe("how-other-systems-do-it");
      expect(headings.filter((h) => h === "how-other-systems-do-it"), `${key}: once`).toHaveLength(1);
      // After the spec links ("Specifications") and after Keyboard.
      const specs = "specifications";
      expect(headings, `${key}: has spec links`).toContain(specs);
      expect(headings.indexOf("how-other-systems-do-it")).toBeGreaterThan(headings.indexOf(specs));
      if (headings.includes("keyboard")) expect(headings.indexOf("how-other-systems-do-it")).toBeGreaterThan(headings.indexOf("keyboard"));

      const section = main.slice(main.indexOf('<h2 id="how-other-systems-do-it">'));
      expect(section, key).toContain(`How other systems do it</h2>\n<p>${NOTE}</p>\n<ul>\n`);
      const items = [...section.matchAll(/<li>([\s\S]*?)<\/li>/g)].map((m) => m[1]);
      expect(items, key).toEqual(
        order.flatMap((s) => {
          const links = linksOf(data.pages[key][s]);
          const name = escapeHtml(data.systems[s].name);
          return links.length ? links.map((link) => `<a href="${escapeHtml(link.url)}">${name}: ${escapeHtml(link.title)}</a>`) : [`${name}: No equivalent`];
        }),
      );
      expect(section, `${key}: plain links`).not.toContain("target=");

      const md = read(join(SITE_DIR, `${key}.md`));
      expect(md.endsWith(`\n\n${expectedMd(key, "##")}\n`), `${key}.md ends with the section`).toBe(true);

      const start = full.indexOf(`\nPage: https://odonckers.github.io/domestic-ui/${key}.html\n`);
      expect(start, `${key} in llms-full.txt`).toBeGreaterThan(0);
      const next = full.indexOf("\nPage: ", start + 1);
      const part = full.slice(start, next < 0 ? undefined : full.lastIndexOf("\n## ", next));
      expect(part.trimEnd().endsWith(`\n\n${expectedMd(key, "###")}`), `${key}: llms-full.txt part ends with the section`).toBe(true);
    }
    expect(site.files["llms.txt"]).not.toContain("How other systems do it");
    expect(site.files["README.md"]).toContain("for comparison only");
    for (const name of Object.values(data.systems).map((s) => s.name)) expect(site.files["README.md"]).not.toContain(name);
  });

  test("pages with no entry get no section", () => {
    const keys = new Set(Object.keys(data.pages));
    for (const page of site.pages.filter((p) => !keys.has(p.path.replace(/\.html$/, "")))) {
      expect(read(join(SITE_DIR, page.path)), page.path).not.toContain("How other systems do it");
    }
    expect(site.warnings, "every comparable page has an entry").toEqual([]);
  });

  test("the build rejects invalid data and warns about comparable pages with no entry", () => {
    const paths = site.pages.map((p) => p.path);
    expect(validateOtherSystems(data, paths)).toEqual([]);
    const tabs = data.pages["patterns/tabs"];
    // The build reads this data from disk, so the validator sees what JSON.parse returns, not our types.
    /** @param {Record<string, unknown>} pages */
    const bad = (pages, systems = data.systems) => validateOtherSystems(JSON.parse(JSON.stringify({ systems, pages })), paths);
    expect(bad({ "patterns/nope": tabs })).toEqual(['pages["patterns/nope"]: no built page patterns/nope.html']);
    expect(bad({ "patterns/tabs": { ...tabs, carbon: null } })).toEqual(['pages["patterns/tabs"].carbon: unknown system; expected one of apple, material, geist']);
    expect(bad({ "patterns/tabs": { apple: null, material: null } })).toEqual(['pages["patterns/tabs"]: missing "geist" (use null for no equivalent)']);
    for (const value of [{ url: "http://example.com/", title: "T" }, { url: "https://example.com/" }, { url: "https://example.com/", title: "T", note: "x" }, "https://example.com/", false, [], [{ url: "https://example.com/", title: "T" }, null]]) {
      expect(bad({ "patterns/tabs": { ...tabs, geist: value } }), JSON.stringify(value)).toEqual(['pages["patterns/tabs"].geist: must be null, { "url": "https://…", "title": "…" }, or a non-empty list of those']);
    }
    // A list of links is valid.
    expect(bad({ "patterns/tabs": { ...tabs, geist: [{ url: "https://example.com/a", title: "A" }, { url: "https://example.com/b", title: "B" }] } })).toEqual([]);
    expect(bad({}, { ...data.systems, carbon: { name: "Carbon" } })).toEqual(["systems.carbon: unknown system; expected one of apple, material, geist"]);

    // End to end, with the fixture approach below: a bad key fails the build with a clear message.
    const fixture = mkdtempSync(join(tmpdir(), "dui-docs-other-"));
    try {
      for (const path of ["PRINCIPLES.md", "css", "examples", "site/content", "site/data", DIAGRAM_DIR]) cpSync(join(ROOT, path), join(fixture, path), { recursive: true });
      const file = join(fixture, "site/data/other-systems.json");
      // A new atom with no entry builds, with a warning naming it.
      cpSync(join(ROOT, "css/components/atoms/badge.css"), join(fixture, "css/components/atoms/demo.css"));
      writeFileSync(join(fixture, DIAGRAM_DIR, "demo.svg"), fixtureDiagram("demo", "Where a demo is used"));
      const warned = generate(fixture);
      expect(warned.warnings).toEqual([`site/data/other-systems.json has no entry for: components/atoms/demo. Add one (null for no equivalent) to list how other systems do it.`]);
      expect(warned.pages.find((p) => p.path === "components/atoms/demo.html")?.blocks.some((b) => b.md.includes("How other systems do it"))).toBe(false);

      writeFileSync(file, JSON.stringify({ ...data, pages: { ...data.pages, "patterns/nope": tabs } }));
      expect(() => generate(fixture)).toThrow('site/data/other-systems.json is invalid:\n  pages["patterns/nope"]: no built page patterns/nope.html');
      writeFileSync(file, "{");
      expect(() => generate(fixture)).toThrow(/site\/data\/other-systems\.json: not valid JSON/);
    } finally {
      rmSync(fixture, { recursive: true, force: true });
    }
  });
});

test.describe("atoms from the group README", { tag: "@chromium" }, () => {

  // Read the index table here, independently of the build's parser.
  const readme = read(join(ROOT, "css/components/atoms/README.md"));
  const table = readme.slice(readme.indexOf("## Index"), readme.indexOf("\n## ", readme.indexOf("## Index") + 1));
  const rows = table
    .split("\n")
    .filter((l) => l.startsWith("| ") && !l.startsWith("| Atom ") && !l.startsWith("| ---"))
    .map((l) => l.slice(2, -2).split(/ (?<!\\)\| /).map((c) => c.replace(/\\\|/g, "|")));

  test("every row of the index table has a complete page, in row order", () => {
    expect(rows.length).toBeGreaterThan(0);
    const atomPages = site.pages.filter((p) => p.path.startsWith("components/atoms/"));
    expect(atomPages.slice(0, rows.length).map((p) => p.title)).toEqual(rows.map((r) => r[0]));
    for (const [title, , api, example] of rows) {
      const exampleFile = example.match(/\]\(([^)]+)\)/)?.[1].replace(/^(\.\.\/)+/, "") ?? "";
      const page = atomPages.find((p) => p.title === title);
      if (!page) throw new Error(`no atoms page titled ${title}`);
      const { snippets = [] } = page;
      const html = read(join(SITE_DIR, page.path));
      const md = read(join(SITE_DIR, page.path.replace(/\.html$/, ".md")));
      expect(page.path, title).toBe(`components/atoms/${exampleFile.replace(/^.*\//, "")}`);
      expect(md, `${title}: API cell as written`).toContain(`\n\n${api}\n\n`);
      expect(md, `${title}: specs`).toMatch(/## Specifications\n\n- \[/);
      // Live example: one block per named snippet in the example, in order: name, render, code.
      const source = read(join(ROOT, exampleFile));
      const names = [...source.matchAll(/<!-- dui:snippet name="([^"]+)"/g)].map((m) => m[1]);
      expect(names.length, `${title}: snippets`).toBeGreaterThan(0);
      expect(snippets.map((s) => s.name), title).toEqual(names);
      expect(snippetBlocks(html), title).toEqual(extractSnippets(source, exampleFile).map((s) => s.code));
      for (const s of snippets) {
        const name = s.name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        expect(html).toMatch(new RegExp(`<h3 id="[^"]*">${name}</h3>\\n<iframe class="example-frame" data-live[^>]* src="../../${s.live}" title="Live example: ${name}"></iframe>\\n<pre data-snippet=`));
      }
    }
    const button = read(join(SITE_DIR, "components/atoms/button.md"));
    expect(button).not.toContain("# Buttons\n\nPlain <button>");
    // Labelled header blocks are h3s under Attributes; the Our choice bullets keep their label, with no heading.
    for (const h of ["## Attributes", "### States", "### Sizes", "### Focus"]) expect(button).toContain(`\n${h}\n`);
    expect(button).not.toContain("\n## Our choice\n");
    expect(button).toContain("| `aria-disabled=\"true\"` | Looks disabled");
    expect(button).toContain("- **Our choice:** small buttons are 32px tall");
    const controls = read(join(SITE_DIR, "components/atoms/controls.md"));
    expect(controls).toContain("[`css/base/forms.css`](https://github.com/odonckers/domestic-ui/blob/main/css/base/forms.css) (base layer; no CSS file of its own)");
  });

  test("Getting started has the API convention; the atoms index has every Our choice and the Not shipped table", () => {
    const home = read(join(SITE_DIR, "index.md"));
    expect(home).toContain("## Component API\n\nEach component exposes one `data-<component>` attribute.");
    expect(home).toMatch(/\*\*Our choice:\*\* One attribute is one API to learn/);
    const atoms = read(join(SITE_DIR, "atoms/index.md"));
    const choices = [...readme.matchAll(/^- \*\*Our choice:\*\*/gm)].length;
    expect([...atoms.matchAll(/^- \*\*Our choice:\*\*/gm)].length).toBe(choices);
    expect(atoms).toContain("## Not shipped, and why\n\n| Candidate | Decision |");
    expect(read(join(SITE_DIR, "examples/atoms/index.html")), "the showcase redirects to the level index").toContain('url=../../atoms/index.html"');
    expect(site.pages.some((p) => p.path === "components/atoms/index.html"), "the showcase is not a component").toBe(false);
    expect(site.pages.some((p) => p.path === "components/index.html"), "the all-levels overview is gone; its parts live on Getting started and the level indexes").toBe(false);
    for (const name of /** @type {const} */ (["README.md", "llms.txt", "llms-full.txt"])) expect(site.files[name], name).toContain('`data-button="primary small"`');
    expect(site.files["llms-full.txt"]).toContain("\n### Component API\n\nEach component exposes one `data-<component>` attribute.");
  });

  test("demos.html lists demos/ by name with the first sentence of each README", () => {
    const names = readdirSync(join(ROOT, "demos"), { withFileTypes: true }).filter((e) => e.isDirectory() && existsSync(join(ROOT, "demos", e.name, "README.md")));
    expect(names.length).toBeGreaterThan(0);
    const demos = read(join(SITE_DIR, "demos.md"));
    for (const { name } of names) {
      const text = read(join(ROOT, "demos", name, "README.md"));
      const h1 = text.split("\n")[0].replace(/^#\s*/, "").replace(/^domestic-ui demos?:\s*/i, "");
      // The first paragraph after the H1, up to its first sentence end.
      const para = text.split(/\n\s*\n/)[1].replace(/\s*\n\s*/g, " ");
      const sentence = para.match(/^.*?[.!?](?=\s|$)/)?.[0] ?? para;
      const start = `- **${h1.charAt(0).toUpperCase()}${h1.slice(1)}** ([\`demos/${name}/\`](https://github.com/odonckers/domestic-ui/tree/main/demos/${name})): `;
      expect(demos).toContain(start);
      expect(site.files["README.md"]).toContain(start);
      // Relative links in the sentence point at GitHub or the site, so compare the text up to the first link.
      expect(demos.slice(demos.indexOf(start) + start.length).split("\n")[0].split("](")[0]).toBe(sentence.split("](")[0]);
    }
    // Only the plain HTML demo is published (it needs no build), file for file, without its README.
    expect(readdirSync(join(SITE_DIR, "demos")), "only demos/vanilla/ is copied into _site/").toEqual(["vanilla"]);
    const vanilla = readdirSync(join(ROOT, "demos/vanilla")).filter((f) => !f.endsWith(".md")).sort();
    expect(readdirSync(join(SITE_DIR, "demos/vanilla")).sort()).toEqual(vanilla);
    for (const view of ["index", "settings", "orders"]) expect(demos).toContain(`[Open live](https://odonckers.github.io/domestic-ui/demos/vanilla/${view}.html)`);
  });

  test("Contributing and Changelog are rendered read-only from the repository files", () => {
    for (const [page, file] of [["contributing", "CONTRIBUTING.md"], ["changelog", "CHANGELOG.md"]]) {
      const md = read(join(SITE_DIR, `${page}.md`));
      const source = read(join(ROOT, file));
      expect(md).toContain(`# ${source.match(/^#\s+(.+)$/m)?.[1]}`);
      expect(md).toContain(`[edit ${file} on GitHub](https://github.com/odonckers/domestic-ui/edit/main/${file})`);
      // Every heading with something under it; an empty one ("[Unreleased]" between releases) is left out.
      for (const [, heading, after] of source.matchAll(/^##+\s+(.+)\n+(.?.?.?)/gm)) {
        if (after.startsWith("##") && !after.startsWith("###")) expect(md, `${file}: empty ${heading}`).not.toContain(`## ${heading}\n`);
        else expect(md, `${file}: ${heading}`).toContain(heading);
      }
      // No relative links left: each points at a site page or GitHub.
      expect(md).not.toMatch(/\]\((?![a-z]+:|#)[^)]*\)/);
    }
  });

  test("web components and explainers have docs pages, and every docs link to them stays on the site", () => {
    const wc = read(join(SITE_DIR, "components/web-components.md"));
    for (const f of readdirSync(join(ROOT, "web-components")).filter((f) => /^dui-.+\.js$/.test(f))) {
      expect(wc, `${f} has its own section`).toContain(`### \`<${f.replace(/\.js$/, "")}>\``);
    }
    expect(wc).toContain("## Events");
    const explainers = readdirSync(join(ROOT, "explainers")).filter((f) => f.endsWith(".md") && f !== "README.md");
    for (const f of explainers) expect(existsSync(join(SITE_DIR, "explainers", f.replace(/\.md$/, ".html"))), f).toBe(true);
    for (const p of builtPages) {
      const html = read(join(SITE_DIR, p));
      expect(html, `${p} links an explainer or the web components README on GitHub`).not.toMatch(/github\.com\/odonckers\/domestic-ui\/blob\/main\/(?:explainers\/|web-components\/README\.md)/);
    }
  });

  test("snippets are named marker regions only", () => {
    const page = (/** @type {string} */ head, /** @type {string} */ main) => `<!DOCTYPE html><html lang="en"><head><title>x</title>${head}</head><body><main>\n${main}\n</main></body></html>`;
    const region = '    <!-- dui:snippet name="Lead" -->\n    <p data-text="lead">A &amp; B</p>\n      <span>indented</span>\n    <!-- /dui:snippet -->';
    expect(extractSnippets(page("", `${region}\n<pre><code>&lt;hr&gt;</code></pre>`), "x.html")).toEqual([
      { name: "Lead", code: '<p data-text="lead">A &amp; B</p>\n  <span>indented</span>', source: "x.html", page: "", head: false },
    ]);
    // page="…" sends it to another docs page; a region in <head> is a head snippet.
    expect(extractSnippets(page('<!-- dui:snippet name="Theme" page="principles/theming" --><style>p {}</style><!-- /dui:snippet -->', ""), "x.html")).toEqual([
      { name: "Theme", code: "<style>p {}</style>", source: "x.html", page: "principles/theming", head: true },
    ]);
    // <pre> blocks and <main> are not snippets; an unnamed region is an error.
    expect(extractSnippets(page("", "<h2>Two</h2>\n<pre><code>&lt;hr&gt;</code></pre>"), "x.html")).toEqual([]);
    expect(() => extractSnippets(page("", "<!-- dui:snippet -->\n<p>x</p>\n<!-- /dui:snippet -->"), "x.html")).toThrow(/needs a name/);
  });
});
