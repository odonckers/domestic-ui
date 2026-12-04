import { test, expect } from "@playwright/test";
import { existsSync, mkdtempSync, readdirSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, posix } from "node:path";
import { GENERATED, ROOT, build } from "../site/build.mjs";
import { parseTokenFile, resolveTokens, resolveValue } from "../site/lib/tokens.mjs";
import { DIAGRAM_DIR, checkDiagrams, diagramProblems } from "../site/lib/diagrams.mjs";
import { navLabel } from "../site/lib/nav.mjs";
import { markdownToHtml } from "../site/lib/markdown-html.mjs";
import { shiftHeadings, splitSections } from "../site/lib/markdown.mjs";
import { escapeHtml, unescapeHtml } from "../site/lib/util.mjs";
import { SITE_DIR, livePages, redirectPages } from "./docs-helpers.js";
import { examples } from "./helpers.js";
import { site, read, htmlValidate, diagramPages, fixtureDiagram, snippetBlocks, htmlFences, isDedentedSlice } from "./docs-source.js";

/*
 * Docs build checks: the generated files, the Markdown parser and the token pages, read from disk and the in-memory site model.
 */

/**
 * Every frame on a docs page, by the render page it shows. Every frame is a live example
 * followed by its code, except the home page's previews (data-preview), whose code is on their own pages.
 * @returns {Map<string, { page: string, code: string }[]>} render page → frames that show it
 */
function framesByRender() {
  /** @type {Map<string, { page: string, code: string }[]>} */
  const frames = new Map();
  for (const p of site.pages) {
    const html = read(join(SITE_DIR, p.path));
    for (const m of html.matchAll(/<iframe\b[^>]*\bsrc="([^"]+)"[^>]*><\/iframe>\n<pre data-snippet="[^"]*"[^>]*><code>([\s\S]*?)<\/code><\/pre>/g)) {
      const target = posix.join(posix.dirname(p.path), unescapeHtml(m[1]));
      frames.set(target, [...(frames.get(target) ?? []), { page: p.path, code: unescapeHtml(m[2]) }]);
    }
    expect((html.match(/<iframe\b(?![^>]*\bdata-preview\b)/g) ?? []).length, `${p.path}: frames`).toBe([...html.matchAll(/<\/iframe>\n<pre data-snippet=/g)].length);
  }
  return frames;
}

/**
 * One snippet's render page: the page body is the snippet text, it validates, and every
 * local link and source on it resolves.
 * @param {typeof site.model.snippets[number]} s
 * @param {{ page: string, code: string }[]} on the frames that show it
 */
async function checkRender(s, on) {
  expect(on.map((f) => f.page), `${s.source}: ${s.name}`).toEqual([s.owner]);
  expect(on[0].code, `${s.source}: ${s.name}, code below its render`).toBe(s.code);
  // The render is the same text: the snippet is the render page's body, line for line.
  const render = read(join(SITE_DIR, s.live ?? ""));
  expect(render, `${s.live} renders the snippet text`).toContain(`  <body>\n${s.code}\n`);
  expect(render).toContain('<meta name="robots" content="noindex">');
  const report = await htmlValidate.validateString(render, s.live);
  expect(report.results.flatMap((r) => r.messages.map((m) => `${s.live}:${m.line}:${m.column} ${m.ruleId} ${m.message}`))).toEqual([]);
  for (const [, url] of render.matchAll(/<[a-z][^>]*?\s(?:href|src)="([^"#?][^"]*)"/g)) {
    if (/^(?:[a-z][a-z\d+.-]*:|\/\/)/i.test(url)) continue;
    expect(existsSync(join(SITE_DIR, posix.join(posix.dirname(s.live ?? ""), url.split("#")[0]))), `${s.live}: ${url}`).toBe(true);
  }
}

test.describe("docs build", { tag: "@chromium" }, () => {
  test("README.md, llms.txt and llms-full.txt are not stale", () => {
    for (const name of GENERATED) {
      const committed = existsSync(join(ROOT, name)) ? read(join(ROOT, name)) : "";
      expect(committed === site.files[name], `${name} is stale; run node site/build.mjs`).toBe(true);
    }
  });

  test("every docs page passes html-validate", async () => {
    const problems = [];
    for (const page of site.pages) {
      const file = join(SITE_DIR, page.path);
      const report = await htmlValidate.validateString(read(file), file);
      for (const result of report.results) {
        for (const m of result.messages) problems.push(`${page.path}:${m.line}:${m.column} ${m.ruleId} ${m.message}`);
      }
    }
    expect(problems).toEqual([]);
  });

  test("every element and pattern page has one valid header diagram under its lead; its twin has the description", () => {
    expect(diagramPages.map((p) => p.path)).not.toContain("components/base.html");
    for (const p of site.pages.filter((x) => /^(components\/(atoms|molecules|organisms|utilities)|layouts\/(?!index)|patterns\/(?!index))/.test(x.path))) expect(p.diagram, p.path).toBeTruthy();
    for (const p of diagramPages) {
      const d = site.model.diagrams.get(p.diagram ?? "");
      expect(d, p.path).toBeDefined();
      const html = site.html(p);
      expect(html.match(/<figure class="docs-diagram">/g), p.path).toHaveLength(1);
      const at = html.indexOf('<figure class="docs-diagram">');
      expect(at, `${p.path}: after the h1`).toBeGreaterThan(html.indexOf("<h1>"));
      expect(at, `${p.path}: before the first section`).toBeLessThan(html.indexOf("<h2 id="));
      const md = site.markdown(p);
      expect(md, p.path).toContain(`\n\n_Diagram: ${d?.desc}_\n\n`);
      expect(md, "no diagram markup in the twin").not.toContain("diagram-");
    }
    const full = read(join(ROOT, "llms-full.txt"));
    expect(full, "no diagram markup in llms-full.txt").not.toContain("aria-labelledby=\"diagram-");
    expect(full.match(/^_Diagram: .+_$/gm)).toHaveLength(diagramPages.length);
  });

  test("the build rejects a missing, orphan or invalid diagram with a clear message", () => {
    const tokens = new Set(["--dui-color-accent", "--dui-color-accent-surface", "--dui-color-border", "--dui-color-accent-hover"]);
    const good = fixtureDiagram("demo", "Where a demo is used");
    const problems = (/** @type {string} */ svg) => diagramProblems({ name: "demo", path: `${DIAGRAM_DIR}/demo.svg`, svg: svg.trim(), ...titleDesc(svg) }, ["Demo"], tokens);
    const titleDesc = (/** @type {string} */ svg) => ({ title: svg.match(/<title[^>]*>([^<]*)/)?.[1] ?? "", desc: svg.match(/<desc[^>]*>([^<]*)/)?.[1] ?? "" });
    expect(problems(good)).toEqual([]);
    expect(problems(good.replace('stroke="var(--dui-color-accent)"', 'stroke="var(--dui-color-accent-hover)"')), "site.css maps accent strokes by prefix").toEqual([]);
    const cases = /** @type {[string, string, RegExp][]} */ ([
      ["hex", good.replace('stroke="var(--dui-color-accent)"', 'stroke="#0055ff"'), /hex colour/],
      ["rgb", good.replace('fill="var(--dui-color-accent-surface)"', 'fill="rgb(0 0 255)"'), /colour function/],
      ["named", good.replace('fill="var(--dui-color-accent-surface)"', 'fill="blue"'), /fill="blue": use currentColor/],
      ["unknown token", good.replace("--dui-color-accent-surface", "--dui-color-nope"), /--dui-color-nope is not in css\/tokens\/semantic\.css/],
      ["viewBox", good.replace("0 0 320 180", "0 0 100 100"), /viewBox="0 0 320 180"/],
      ["width", good.replace('role="img"', 'width="320" role="img"'), /must not have width or height/],
      ["hidden", good.replace('role="img"', 'role="img" aria-hidden="true"'), /aria-hidden/],
      ["name with desc", good.replace('aria-labelledby="diagram-demo-title"', 'aria-labelledby="diagram-demo-title diagram-demo-desc"'), /aria-labelledby="diagram-demo-title" \(the title id alone; it is "diagram-demo-title diagram-demo-desc"\)/],
      ["no name", good.replace(' aria-labelledby="diagram-demo-title"', ""), /aria-labelledby="diagram-demo-title" \(the title id alone; it is missing\)/],
      ["no description", good.replace(' aria-describedby="diagram-demo-desc"', ""), /aria-describedby="diagram-demo-desc" \(the desc id; it is missing\)/],
      ["description not the desc", good.replace('aria-describedby="diagram-demo-desc"', 'aria-describedby="diagram-demo-title"'), /aria-describedby="diagram-demo-desc"/],
      ["title", good.replace("Where a demo is used", "A demo"), /<title> must be "Where … is used"/],
      ["desc", good.replace("A fixture element in the content area.", ""), /<desc> must be one sentence/],
      ["script", good.replace("</svg>", "<script>alert(1)</script></svg>"), /<script>/],
      ["style", good.replace("</svg>", "<style>rect{}</style></svg>"), /<style>/],
      ["xlink", good.replace("<rect", '<a xlink:href="https://example.com/"></a><rect'), /href/],
      ["two roots", `${good}${good}`, /exactly one root/],
      ["fill not in forced colours", good.replace('fill="var(--dui-color-accent-surface)"', 'fill="var(--dui-color-border)"'), /fill="var\(--dui-color-border\)": site\.css has no forced-colours rule for it; use one of currentColor, none, transparent/],
      ["stroke not in forced colours", good.replace('stroke="var(--dui-color-accent)"', 'stroke="transparent"'), /stroke="transparent": site\.css has no forced-colours rule for it/],
      ["no accent", good.replace(/var\(--dui-color-accent[a-z-]*\)/g, "currentColor"), /accent token/],
    ]);
    for (const [label, svg, message] of cases) expect(problems(svg).join("\n"), label).toMatch(message);

    // Missing and orphan files, through checkDiagrams() as build.mjs calls it.
    const pages = [{ ...diagramPages[0], path: "components/atoms/demo.html", heading: "Demo", title: "Demo", navLabel: undefined, diagram: "demo" }];
    const one = (/** @type {string} */ name, /** @type {string} */ svg) => new Map([[name, { name, path: `${DIAGRAM_DIR}/${name}.svg`, svg: svg.trim(), ...titleDesc(svg) }]]);
    expect(() => checkDiagrams(pages, one("demo", good), navLabel, tokens)).not.toThrow();
    expect(() => checkDiagrams(pages, new Map(), navLabel, tokens)).toThrow(`${DIAGRAM_DIR} is invalid (see site/README.md, "Diagrams"):\n  ${DIAGRAM_DIR}/demo.svg: missing; components/atoms/demo.html needs a diagram`);
    expect(() => checkDiagrams([], one("demo", good), navLabel, tokens)).toThrow(`${DIAGRAM_DIR}/demo.svg: no element or pattern page is named demo`);
    // The real files: one per page, and every file is used.
    expect([...site.model.diagrams.keys()].sort()).toEqual(diagramPages.map((p) => p.diagram).sort());
  });

  test("search-index.json: one record per page; every heading is an article heading with an id that resolves", () => {
    /** @type {{ title: string, url: string, level: string, summary: string, headings: { text: string, id: string }[] }[]} */
    const index = JSON.parse(read(join(SITE_DIR, "search-index.json")));
    expect(index.map((r) => r.url)).toEqual(site.pages.map((p) => p.path));
    for (const record of index) {
      const page = site.pages.find((p) => p.path === record.url);
      expect(record.title, record.url).toBe(page?.title);
      expect(record.summary, record.url).toBe(page?.description);
      expect(Object.keys(record), record.url).toEqual(["title", "url", "level", "summary", "headings"]);
      const html = read(join(SITE_DIR, record.url));
      const article = html.slice(html.indexOf("<article"), html.indexOf("</article>"));
      for (const h of record.headings) {
        expect(Object.keys(h), record.url).toEqual(["text", "id"]);
        expect(h.text, `${record.url}: the "On this page" heading is not content`).not.toBe("On this page");
        expect(article, `${record.url}#${h.id} resolves inside the article`).toContain(` id="${escapeHtml(h.id)}"`);
      }
    }
    // Deterministic: a second build writes the same bytes.
    const again = mkdtempSync(join(tmpdir(), "dui-search-"));
    try {
      build({ outDir: again, writeRoot: false });
      expect(read(join(again, "search-index.json"))).toBe(read(join(SITE_DIR, "search-index.json")));
    } finally {
      rmSync(again, { recursive: true, force: true });
    }
  });

  test("every relative href and src resolves inside _site/", () => {
    const broken = [];
    for (const page of site.pages) {
      const html = read(join(SITE_DIR, page.path));
      for (const [, url] of html.matchAll(/\s(?:href|src)="([^"]*)"/g)) {
        if (/^(?:[a-z][a-z\d+.-]*:|\/\/)/i.test(url)) continue;
        const [path, fragment] = unescapeHtml(url).split("#");
        const target = path ? posix.join(posix.dirname(page.path), path) : page.path;
        const file = join(SITE_DIR, target);
        if (target.startsWith("..") || !existsSync(file) || !statSync(file).isFile()) {
          broken.push(`${page.path}: ${url} (no file ${target})`);
          continue;
        }
        if (fragment && target.endsWith(".html") && !read(file).includes(`id="${fragment}"`)) broken.push(`${page.path}: ${url} (no id "${fragment}")`);
      }
    }
    expect(broken).toEqual([]);
  });

  test("printed markup is the snippet text in examples/, byte for byte, on the page, its twin and in llms-full.txt", () => {
    const withSnippets = site.pages.filter((p) => p.snippets?.length);
    expect(withSnippets.length).toBeGreaterThan(0);
    const llmsFences = htmlFences(read(join(SITE_DIR, "llms-full.txt")));
    for (const page of withSnippets) {
      const snippets = page.snippets ?? [];
      const shown = snippetBlocks(read(join(SITE_DIR, page.path)));
      expect(shown, page.path).toEqual(snippets.map((s) => s.code));
      for (const s of snippets) {
        const source = read(join(ROOT, s.source));
        // The named marker is in the source, and the code is that region with one indentation removed.
        expect(source, `${s.source}: marker for "${s.name}"`).toMatch(new RegExp(`<!-- dui:snippet name="${s.name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}"`));
        expect(isDedentedSlice(source, s.code, /^[ \t]*$/), `${page.path}: ${s.name} is not a slice of ${s.source}`).toBe(true);
        expect(llmsFences, `llms-full.txt has ${s.source}: ${s.name}`).toContain(s.code);
        expect(htmlFences(read(join(SITE_DIR, page.path.replace(/\.html$/, ".md")))), `${page.path} Markdown twin`).toContain(s.code);
      }
    }
  });

  test("markup exists once in examples/: every demo is a named snippet, no <pre> copies, every snippet on one page", () => {
    const pages = site.pages.flatMap((p) => p.snippets ?? []);
    for (const path of examples) {
      const html = read(join(ROOT, path));
      const markers = [...html.matchAll(/<!-- dui:snippet\b([^>]*)-->/g)];
      expect(markers.every((m) => /\bname="[^"]+"/.test(m[1])), `${path}: every snippet is named`).toBe(true);
      // A <pre> outside a snippet would be a copy of markup shown elsewhere.
      const outside = html.replace(/<!-- dui:snippet\b[\s\S]*?<!-- \/dui:snippet -->/g, "");
      expect(outside.match(/<pre\b/g) ?? [], `${path}: <pre> outside a snippet`).toEqual([]);
      // Showcases (examples/<group>/index.html) are fixtures only; every other example's snippets are each on one docs page.
      const own = site.model.snippets.filter((s) => s.source === path);
      expect(own.length, `${path}: snippets`).toBe(path.endsWith("/index.html") && path.split("/").length > 2 ? 0 : markers.length);
      for (const s of own) expect(pages.filter((x) => x === s).length, `${path}: ${s.name} is on one page`).toBe(1);
    }
    expect(pages.length).toBe(site.model.snippets.length);
  });

  test("every snippet is rendered live on exactly one page, its code directly below the render", async () => {
    const frames = framesByRender();
    const all = site.model.snippets;
    for (const s of all.filter((x) => !x.head)) await checkRender(s, frames.get(s.live ?? "") ?? []);
    // A head snippet (a theme's <style>) is printed on one page and loaded by every render of its example.
    for (const s of all.filter((x) => x.head)) {
      const renders = all.filter((x) => x.source === s.source && x.live);
      expect(renders.length, `${s.source}: ${s.name} has renders`).toBeGreaterThan(0);
      for (const r of renders) {
        const render = read(join(SITE_DIR, r.live ?? ""));
        expect(isDedentedSlice(render.slice(0, render.indexOf("</head>")), s.code, /^[ \t]*$/), `${r.live} loads ${s.name}`).toBe(true);
      }
    }
    expect([...frames.keys()].sort(), "no frame without a snippet").toEqual(all.filter((s) => s.live).map((s) => s.live).sort());
    expect(livePages, "no render page without a snippet").toEqual([...frames.keys()].sort());
  });

  test("prose never repeats snippet markup", () => {
    // Any snippet line long enough to be markup rather than a word or a closing tag.
    const lines = [...new Set(site.model.snippets.flatMap((s) => s.code.split("\n").map((l) => l.trim())))].filter((l) => l.length >= 30 && /<[a-z]/.test(l));
    expect(lines.length).toBeGreaterThan(0);
    // Collect every repeat and assert once: an expect() per page and line cost minutes.
    const repeats = [];
    // Explainers are proposals rendered as written (explainers/*.md), quoting the markup they propose.
    for (const page of site.pages.filter((p) => p.section !== "explainers")) {
      const html = read(join(SITE_DIR, page.path));
      const main = html.slice(html.indexOf("<main"), html.indexOf("</main>")).replace(/<(pre|iframe)\b[\s\S]*?<\/\1>/g, "");
      const prose = unescapeHtml(main.replace(/<[^>]*>/g, ""));
      const mdPath = page.path.replace(/\.html$/, ".md");
      const md = read(join(SITE_DIR, mdPath)).replace(/^(`{3,})\w*\n[\s\S]*?\n\1$/gm, "");
      for (const line of lines) {
        if (prose.includes(line)) repeats.push(`${page.path} repeats ${line}`);
        if (md.includes(line)) repeats.push(`${mdPath} repeats ${line}`);
      }
    }
    expect(repeats).toEqual([]);
  });

  test("every old example URL is a static redirect to the page that now holds it", async () => {
    const old = ["examples.html", ...examples].sort();
    expect(redirectPages, "a redirect for each example page and examples.html").toEqual(old);
    const paths = site.pages.map((p) => p.path);
    for (const path of old) {
      const { to } = site.redirects[path];
      expect(paths, `${path} → ${to}`).toContain(to);
      const href = escapeHtml(posix.relative(posix.dirname(path), to));
      const html = read(join(SITE_DIR, path));
      expect(html, path).toContain(`<meta http-equiv="refresh" content="0; url=${href}">`);
      expect(html, path).toContain(`<link rel="canonical" href="https://odonckers.github.io/domestic-ui/${to}">`);
      expect(html, path).toContain('<meta name="robots" content="noindex">');
      expect(html, path).toMatch(/<title>Moved: [^<]+ · domestic-ui docs<\/title>/);
      expect(html, `${path}: a plain visible link`).toContain(`<a href="${href}">`);
      expect(html, `${path}: no docs content`).not.toContain("<main");
      const report = await htmlValidate.validateString(html, path);
      expect(report.results.flatMap((r) => r.messages.map((m) => `${path}:${m.line} ${m.ruleId} ${m.message}`))).toEqual([]);
      // The target shows the example's snippets (a showcase goes to its level index).
      const own = site.model.snippets.filter((s) => s.source === path);
      if (own.length) expect(own.some((s) => s.owner === to), `${path}: ${to} shows its snippets`).toBe(true);
    }
    expect(site.redirects["examples.html"].to).toBe("index.html");
    expect(site.redirects["examples/atoms/index.html"].to).toBe("atoms/index.html");
    expect(site.redirects["examples/molecules/index.html"].to).toBe("molecules/index.html");
    expect(site.redirects["examples/atoms/button.html"].to).toBe("components/atoms/button.html");
    expect(site.redirects["examples/molecules/tabs.html"].to).toBe("patterns/tabs.html");
    expect(site.redirects["examples/theming.html"].to).toBe("principles/theming.html");
    expect(read(join(SITE_DIR, "examples.md"))).toContain("](https://odonckers.github.io/domestic-ui/index.md)");
    // Nothing published links an old example URL any more.
    for (const name of GENERATED) expect(site.files[name], name).not.toMatch(/domestic-ui\/examples[./]/);
  });
});

test.describe("markdown parser", { tag: "@chromium" }, () => {

  test("a pipe table inside a list item renders as a table in that item (Density explainer)", () => {
    const html = markdownToHtml("## Tokens\n\n- The knob:\n\n  | Token | Value |\n  | --- | --- |\n  | `--a` | 1 |\n- Next", {});
    expect(html).toContain('<li>The knob:\n<div data-scroll="inline" role="region" tabindex="0" aria-labelledby="tokens">\n<table aria-labelledby="tokens">');
    expect(html).toContain('<tr><th scope="row"><code>--a</code></th><td>1</td></tr>');
    expect(html).not.toContain("| --- |");
    const density = read(join(SITE_DIR, "explainers/density.html"));
    expect(density).not.toMatch(/\| --- \|/);
    expect(density).toContain('<th scope="col">Token</th>');
  });

  test("a list right after a paragraph line is a list, not paragraph text (PRINCIPLES.md, Opinions we hold)", () => {
    expect(markdownToHtml("Each of these:\n- one\n- two", {})).toBe("<p>Each of these:</p>\n<ul>\n<li>one</li>\n<li>two</li>\n</ul>");
    expect(markdownToHtml("- item, the main ones:\n  - nested", {})).toBe("<ul>\n<li>item, the main ones:\n<ul>\n<li>nested</li>\n</ul>\n</li>\n</ul>");
    expect(read(join(SITE_DIR, "principles/opinions-we-hold.html"))).not.toMatch(/^\s*- /m);
  });

  test("a fence closes only on a bare fence line, the same for rendering, splitting and shifting headings", () => {
    // CommonMark 4.5: a closing fence has no info string, so "```js" inside a ```md block is code.
    const md = "## A\n\n```md\n```js\n## Not a heading\n```\n\n## B\n\n~~~ sh\n## Also code\n~~~";
    expect(splitSections(md, 2).sections.map((s) => s.heading)).toEqual(["A", "B"]);
    expect([...markdownToHtml(md).matchAll(/<h2 id="([^"]+)"/g)].map((m) => m[1])).toEqual(["a", "b"]);
    expect(shiftHeadings(md, 1).split("\n").filter((l) => l.startsWith("#"))).toEqual(["### A", "## Not a heading", "### B", "## Also code"]);
  });

  test("reference links resolve and their definitions render as nothing (Changelog)", () => {
    const html = markdownToHtml("## [Unreleased]\n\nSee [the log][Log] and [log][] and [nope].\n\n[unreleased]: https://example.com/u\n[LOG]: https://example.com/l", {});
    expect(html).toContain('<h2 id="unreleased"><a href="https://example.com/u">Unreleased</a></h2>');
    expect(html).toContain('See <a href="https://example.com/l">the log</a> and <a href="https://example.com/l">log</a> and [nope].');
    expect(html).not.toContain("example.com/u\n");
    expect(html).not.toMatch(/\[unreleased\]:/i);
    expect(read(join(SITE_DIR, "changelog.html"))).not.toMatch(/\[Unreleased\]:/);
  });
});

test.describe("tokens from css/tokens/", { tag: "@chromium" }, () => {

  const files = readdirSync(join(ROOT, "css/tokens")).filter((f) => f.endsWith(".css")).sort();

  test("every custom property in every token file has exactly one row, with light and dark values", () => {
    expect(files.length).toBeGreaterThan(1);
    const llmsFull = site.files["llms-full.txt"];
    for (const f of files) {
      const css = read(join(ROOT, "css/tokens", f));
      const names = [...new Set([...css.matchAll(/^\s*(--[\w-]+)\s*:/gm)].map((m) => m[1]))];
      expect(names.length, f).toBeGreaterThan(0);
      const page = f.replace(/\.css$/, "");
      const html = read(join(SITE_DIR, `tokens/${page}.html`));
      const md = read(join(SITE_DIR, `tokens/${page}.md`));
      for (const name of names) {
        expect(html.split(`<th scope="row"><code>${name}</code></th>`).length - 1, `${f}: ${name} row`).toBe(1);
        expect(md, `${f}: ${name} in the Markdown twin`).toMatch(new RegExp(`^\\| \`${name}\` \\| \`[^\`]+\` \\| \`[^\`]+\` \\| \\S`, "m"));
        expect(llmsFull, `${name} in llms-full.txt`).toContain(`| \`${name}\` |`);
      }
      expect(site.files["llms.txt"]).toContain(`(https://odonckers.github.io/domestic-ui/tokens/${page}.md)`);
    }
    expect(site.pages.map((p) => p.path).filter((p) => p.startsWith("tokens/"))).toEqual(["tokens/index.html", ...files.map((f) => `tokens/${f.replace(/\.css$/, ".html")}`)]);
    expect(existsSync(join(SITE_DIR, "tokens/space.html")), "the old per-group pages are gone").toBe(false);
  });

  test("values resolve through var() and light-dark(), and descriptions come from comments", () => {
    const values = new Map([
      ["--a", "#fff"],
      ["--b", "#000"],
      ["--c", "light-dark(var(--a), var(--b))"],
      ["--d", "color-mix(in oklab, var(--c) 10%, var(--a))"],
      ["--loop", "var(--loop)"],
    ]);
    expect(resolveValue("var(--c)", "light", values)).toBe("#fff");
    expect(resolveValue("var(--c)", "dark", values)).toBe("#000");
    expect(resolveValue("var(--d)", "dark", values)).toBe("color-mix(in oklab, #000 10%, #fff)");
    expect(resolveValue("var(--nope, var(--a))", "light", values)).toBe("#fff");
    expect(resolveValue("var(--nope)", "light", values)).toBe("var(--nope)");
    expect(resolveValue("var(--loop)", "light", values, ["--loop"])).toBe("var(--loop)");

    const [file] = resolveTokens([
      parseTokenFile(
        `/*
 * Example tokens (internal).
 *
 * Intro line.
 */

/* 1. First: the section comment. */
:root,
::backdrop {
  /* Group A */
  --x-one: 1rem; /* Trailing description */
  /* Above, after a declaration */
  --x-two: var(--x-one);

  /* Group B */
  /* Above, under the group heading */
  --x-three: light-dark(red, blue);
  --x-four: 2px;
}

@media (prefers-reduced-motion: reduce) {
  :root {
    --x-two: 0s;
  }
}
`,
        "css/tokens/example.css",
      ),
    ]);
    expect([file.title, file.tier, file.intro, file.sitePath]).toEqual(["Example tokens", "internal", "Intro line.", "tokens/example.html"]);
    expect(file.groups.map((g) => g.name)).toEqual(["Group A", "Group B"]);
    const tokens = Object.fromEntries(file.groups.flatMap((g) => g.tokens).map((t) => [t.name, t]));
    expect(tokens["--x-one"].description).toBe("Trailing description");
    expect(tokens["--x-two"].description).toBe("Above, after a declaration");
    expect(tokens["--x-two"].light).toBe("1rem");
    expect(tokens["--x-two"].conditions).toEqual([{ condition: "@media (prefers-reduced-motion: reduce)", value: "0s", light: "0s", dark: "0s" }]);
    expect(tokens["--x-three"].description).toBe("Above, under the group heading");
    expect([tokens["--x-three"].light, tokens["--x-three"].dark]).toEqual(["red", "blue"]);
    expect(tokens["--x-four"].description).toBe("");
  });

  test("token tables are labelled by their heading, have column headers and sit in a named horizontal scroll region", () => {
    for (const f of files) {
      const html = read(join(SITE_DIR, `tokens/${f.replace(/\.css$/, ".html")}`));
      const tables = [...html.matchAll(/<h2 id="([^"]+)">[^<]*<\/h2>\n(?:<p>.*<\/p>\n)?<div data-scroll="inline" tabindex="0" role="region" aria-labelledby="([^"]+)">\n<table class="token-table" aria-labelledby="([^"]+)">/g)];
      expect(tables.length, f).toBe(html.split("<table").length - 1);
      for (const [, id, region, table] of tables) expect([region, table]).toEqual([id, id]);
      expect(html, "no caption repeats the heading").not.toContain("<caption>");
      expect(html).toContain('<th scope="col">Token</th><th scope="col">Preview</th><th scope="col">Light</th><th scope="col">Dark</th><th scope="col">Description</th>');
    expect(html).not.toMatch(/style="[^"]*var\(/);
      // Missing descriptions say so, never an empty cell.
      expect(html).not.toContain("<td></td>");
    }
    const primitives = read(join(SITE_DIR, "tokens/primitives.html"));
    expect(primitives).toContain('<span class="token-missing">No description yet</span>');
    const semantic = read(join(SITE_DIR, "tokens/semantic.html"));
    expect(semantic).toContain('<span class="token-chip" style="--preview: oklch(28% 0.035 45deg)"></span>');
    expect(semantic).toMatch(/With <code>@media \(prefers-reduced-motion: reduce\)<\/code>: <code>var\(--dui-factor-0\)<\/code>, resolves to <code>0<\/code>\./);
    expect(read(join(SITE_DIR, "tokens/index.md"))).toMatch(/Primitive.*Internal, may change in any release/);
  });
});
