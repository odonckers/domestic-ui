import { test, expect } from "@playwright/test";
import { NAV } from "../site/lib/taxonomy.mjs";
import { builtPages, livePages, redirectPages } from "./docs-helpers.js";
import { blockExternalRequests, schemes } from "./helpers.js";
import { axe, box, summarize } from "./support/page.js";
import { site, diagramPages } from "./docs-source.js";

/*
 * Docs pages in the browser: axe, diagrams, the sidebar and redirects over every built page.
 */
test.describe("docs pages in the browser", { tag: "@chromium" }, () => {

  for (const page of site.pages) {
    const url = `_site/${page.path}`;
    for (const colorScheme of schemes) {
      test(`${page.path} has no axe violations and no external requests (${colorScheme})`, async ({ page: browser, baseURL }) => {
        const external = await blockExternalRequests(browser, baseURL ?? "");
        await browser.emulateMedia({ colorScheme });
        await browser.goto(url, { waitUntil: "networkidle" });
        const { violations } = await axe(browser);
        expect(violations, summarize(violations)).toEqual([]);
        expect(external, "external network requests").toEqual([]);
      });
    }
  }

  for (const path of livePages) {
    test(`render page ${path} has no axe violations and no external requests (light and dark)`, async ({ page, baseURL }) => {
      const external = await blockExternalRequests(page, baseURL ?? "");
      for (const colorScheme of schemes) {
        await page.emulateMedia({ colorScheme });
        await page.goto(`_site/${path}`, { waitUntil: "networkidle" });
        const { violations } = await axe(page);
        expect(violations, `${colorScheme}\n${summarize(violations)}`).toEqual([]);
      }
      expect(external, "external network requests").toEqual([]);
    });
  }

  test("every element and pattern page has one diagram between the h1 and the first h2, named and drawn with tokens", async ({ page }) => {
    // Two loads (light, dark) per page in one test, so budget time per page, not per test.
    test.setTimeout(30_000 + diagramPages.length * 2_000);
    for (const p of diagramPages) {
      const strokes = [];
      for (const colorScheme of /** @type {const} */ (["light", "dark"])) {
        await page.emulateMedia({ colorScheme });
        await page.goto(`_site/${p.path}`);
        const svg = page.locator("figure.docs-diagram > svg[role=img]");
        await expect(svg, p.path).toHaveCount(1);
        await expect(page.locator("main svg[role=img]"), `${p.path}: one diagram`).toHaveCount(1);
        const placed = await svg.evaluate((el) => {
          const h1 = document.querySelector("main h1");
          const h2 = document.querySelector("main h2");
          return Boolean(h1 && h2 && h1.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING && el.compareDocumentPosition(h2) & Node.DOCUMENT_POSITION_FOLLOWING);
        });
        expect(placed, `${p.path}: after the h1, before the first h2`).toBe(true);
        // SVG-AAM: aria-labelledby names it by its <title> alone ("Where … used"); aria-describedby describes it by its <desc> (one sentence).
        const title = (await svg.locator("title").textContent())?.trim() ?? "";
        const desc = (await svg.locator("desc").textContent())?.trim() ?? "";
        expect(title, p.path).toMatch(/^Where .+ used$/);
        expect(desc, p.path).toMatch(/^[A-Z].+\.$/);
        await expect(svg, p.path).toHaveAccessibleName(title);
        const described = await svg.evaluate((el) => document.getElementById(el.getAttribute("aria-describedby") ?? "")?.textContent?.trim());
        expect(described, `${p.path}: aria-describedby points at the <desc>`).toBe(desc);
        await expect(svg, p.path).toHaveAccessibleDescription(desc);
        await expect(svg).not.toHaveAttribute("aria-hidden", /.*/);
        // The accent resolves to a painted color. The page surface follows the scheme
        // (the accent solid is the same indigo in light and dark).
        const sample = await svg.evaluate((el) => {
          const accent = el.querySelector('g[stroke="var(--dui-color-accent)"]');
          const frame = el.querySelector('[fill="var(--dui-color-surface)"]');
          return {
            accent: accent ? getComputedStyle(accent).stroke : "",
            surface: frame ? getComputedStyle(frame).fill : "",
          };
        });
        strokes.push(sample);
      }
      expect(strokes[0].accent, `${p.path}: accent stroke resolves to a colour`).not.toMatch(/var\(|none|^$/);
      expect(strokes[1].accent, `${p.path}: accent stroke resolves in dark mode`).not.toMatch(/var\(|none|^$/);
      expect(strokes[1].surface, `${p.path}: page surface differs in dark mode`).not.toBe(strokes[0].surface);
    }
  });

  test("in forced colors a diagram draws its element in Highlight and the rest in CanvasText on Canvas", async ({ page }) => {
    await page.emulateMedia({ forcedColors: "active" });
    await page.goto("_site/components/atoms/button.html");
    const colors = await page.locator("figure.docs-diagram > svg").evaluate((svg) => {
      // Each system colour as the browser resolves it, from a probe element.
      const system = (/** @type {string} */ name) => {
        const probe = document.body.appendChild(document.createElement("span"));
        probe.style.color = name;
        const value = getComputedStyle(probe).color;
        probe.remove();
        return value;
      };
      const style = (/** @type {string} */ selector) => {
        const el = svg.querySelector(selector);
        if (!el) throw new Error(`No ${selector} in the diagram`);
        const s = getComputedStyle(el);
        return { fill: s.fill, stroke: s.stroke, fillOpacity: s.fillOpacity };
      };
      return {
        system: { Canvas: system("Canvas"), CanvasText: system("CanvasText"), Highlight: system("Highlight"), HighlightText: system("HighlightText") },
        frame: style('rect[fill="var(--dui-color-surface)"][stroke="var(--dui-color-border)"]'),
        line: style('g[stroke="currentColor"] > *'),
        textBar: style('g[fill="currentColor"] > rect'),
        accent: style('g[stroke="var(--dui-color-accent)"] > rect'),
        solid: style('rect[fill="var(--dui-color-accent)"]'),
        tint: style('g[fill="var(--dui-color-accent-surface)"] > rect:not([fill])'),
        onSolid: style('g[fill="var(--dui-color-accent)"] > rect[fill="var(--dui-color-surface)"]'),
      };
    });
    const { system } = colors;
    // HighlightText may equal Canvas (it does in Chromium's emulation); the other pairs must differ.
    expect(new Set([system.Canvas, system.CanvasText, system.Highlight]).size, "Canvas, CanvasText and Highlight differ").toBe(3);
    expect(system.HighlightText, "HighlightText differs from Highlight").not.toBe(system.Highlight);
    expect(colors.frame).toMatchObject({ fill: system.Canvas, stroke: system.CanvasText });
    expect(colors.line.stroke, "region lines").toBe(system.CanvasText);
    expect(colors.textBar, "text bars stay visible: CanvasText, fully opaque").toMatchObject({ fill: system.CanvasText, fillOpacity: "1" });
    expect(colors.accent.stroke, "the element's outline").toBe(system.Highlight);
    expect(colors.accent.stroke, "the element differs from the muted shapes").not.toBe(colors.line.stroke);
    expect(colors.solid.fill, "the element's solid fill").toBe(system.Highlight);
    expect(colors.tint.fill, "the element's tint").toBe(system.Canvas);
    expect(colors.onSolid.fill, "text bars on the solid fill").toBe(system.HighlightText);
  });

  test("redirect pages have no axe violations, refresh at once and land on their page", async ({ page }) => {
    // Each target page loads its live frames eagerly, so budget time per redirect, not per test.
    test.setTimeout(30_000 + redirectPages.length * 5_000);
    for (const path of redirectPages) {
      const { to } = site.redirects[path];
      // Answer the target with 204 No Content, so the browser stays on the redirect page for axe (meta-refresh rule included).
      const target = (/** @type {URL} */ url) => url.pathname.endsWith(`/_site/${to}`);
      await page.route(target, (route) => route.fulfill({ status: 204 }));
      await page.goto(`_site/${path}`);
      const { violations } = await axe(page);
      expect(violations, `${path}\n${summarize(violations)}`).toEqual([]);
      await page.unroute(target);
      await page.goto(`_site/${path}`);
      // Live frames load with the page (not lazily), so wait for the document, not every frame.
      await page.waitForURL(`**/_site/${to}`, { waitUntil: "domcontentloaded" });
      await expect(page.locator("h1"), `${path} → ${to}`).toHaveCount(1);
    }
  });

  test("interactive snippets work in their frames on the docs page", async ({ page }) => {
    // Every web component in a snippet is defined in its render page.
    for (const s of site.model.snippets.filter((x) => /<dui-[a-z]/.test(x.code))) {
      await page.goto(`_site/${s.live}`);
      for (const tag of new Set([...s.code.matchAll(/<(dui-[a-z-]+)/g)].map((m) => m[1]))) {
        await expect.poll(() => page.evaluate((t) => Boolean(customElements.get(t)), tag), `${s.live}: ${tag}`).toBe(true);
      }
    }
    await page.goto("_site/patterns/tabs.html");
    const tabsFrame = page.locator('iframe[title="Live example: Automatic activation"]');
    const tabs = tabsFrame.contentFrame();
    await tabs.getByRole("tab", { name: "Security" }).click();
    await expect(tabs.getByRole("tabpanel", { name: "Security" })).toBeVisible();
    // site.js fits the frame to its content.
    await expect
      .poll(() => tabsFrame.evaluate((f) => Math.abs(f.getBoundingClientRect().height - (/** @type {HTMLIFrameElement} */ (f).contentDocument?.documentElement.getBoundingClientRect().height ?? 0)) <= 3))
      .toBe(true);

    await page.goto("_site/patterns/dialog.html");
    const dialog = page.locator('iframe[title="Live example: Modal dialog"]').contentFrame();
    await dialog.getByRole("button", { name: "Delete project…" }).click();
    await expect(dialog.getByRole("dialog", { name: "Delete project?" })).toBeVisible();

    await page.goto("_site/patterns/menu-button.html");
    const menu = page.locator('iframe[title="Live example: Actions menu"]').contentFrame();
    await menu.getByRole("button", { name: "Actions" }).click();
    await expect(menu.getByRole("menu")).toBeVisible();
  });

  test("the skip link is the first focusable element and moves focus to main", async ({ page }) => {
    for (const path of ["index.html", site.pages.find((p) => p.section === "atoms" && p.snippets?.length)?.path ?? "atoms/index.html"]) {
      await page.goto(`_site/${path}`);
      await page.keyboard.press("Tab");
      const skip = page.locator(":focus");
      await expect(skip, path).toHaveClass(/\bskip-link\b/);
      await expect(skip).toHaveAttribute("href", "#main");
      expect((await box(skip)).width, "visible on focus").toBeGreaterThan(1);
      await page.keyboard.press("Enter");
      await expect(page.locator("main"), path).toBeFocused();
    }
  });

  test("the Docs sidebar marks the current page once and opens only its group; the app bar and breadcrumb agree", async ({ page }) => {
    // One navigation per docs page: the budget grows with the site, as for the diagram and redirect walks.
    test.setTimeout(30_000 + site.pages.length * 500);
    for (const p of site.pages) {
      await page.goto(`_site/${p.path}`);
      const nav = page.locator('nav[aria-label="Docs"]');
      await expect(nav, p.path).toHaveCount(1);
      await expect(nav, p.path).toHaveAttribute("data-nav", "vertical");
      const current = nav.locator('a[aria-current="page"]');
      await expect(current, p.path).toHaveCount(1);
      expect(await current.evaluate((a) => /** @type {HTMLAnchorElement} */ (a).href), p.path).toBe(page.url());
      await expect(nav.locator("[aria-current]"), `${p.path}: no other aria-current in the sidebar`).toHaveCount(1);
      // Only the group that holds the current page is open (in the markup: correct without JavaScript).
      const groups = await nav.locator("details").evaluateAll((all) => all.map((d) => ({ open: /** @type {HTMLDetailsElement} */ (d).open, here: !!d.querySelector('[aria-current="page"]') })));
      for (const g of groups) expect(g.open, p.path).toBe(g.here);
      // Its summary is drawn differently (nav.css: bold).
      if (groups.some((g) => g.here)) {
        const [here, other] = await nav.evaluate((n) =>
          [n.querySelector("details:has([aria-current]) > summary"), n.querySelector("details:not(:has([aria-current])) > summary")].map((s) => (s ? getComputedStyle(s).fontWeight : "")),
        );
        expect(here, p.path).not.toBe(other);
      }
      // App bar: one current section.
      await expect(page.locator('nav[aria-label="Sections"] a[aria-current]'), p.path).toHaveCount(1);
      // Breadcrumb: the last item is the page.
      const crumbs = page.locator('nav[aria-label="Breadcrumb"]');
      // None on the home page, or where the top section is the page itself ("Demos / Demos").
      if (p.path === "index.html" || p.path === "demos.html") await expect(crumbs).toHaveCount(0);
      else {
        await expect(crumbs.locator("li").last().locator('a[aria-current="page"]'), p.path).toHaveCount(1);
        await expect(crumbs.locator('a[aria-current="page"]'), p.path).toHaveCount(1);
      }
      await expect(page.locator('[role="menu"], [role="menubar"], [role="menuitem"]'), p.path).toHaveCount(0);
    }
  });

  test("the Docs sidebar lists every entry in order and reaches every page; previous and next follow it", async ({ page }) => {
    // One navigation per docs page: the budget grows with the site, as for the diagram and redirect walks.
    test.setTimeout(30_000 + site.pages.length * 500);
    // About 75 navigations: reduced motion turns the page cross-fade off, so the walk is not 75 transitions long.
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("_site/index.html");
    const top = await page.locator('nav[aria-label="Docs"] > ul > li > a, nav[aria-label="Docs"] > ul > li > details > summary').allTextContents();
    expect(top).toEqual([
      "Getting started",
      "Principles",
      "Tokens",
      "Base",
      "Layout",
      "Atoms",
      "Molecules",
      "Organisms",
      "Web components",
      "Patterns",
      "Guides",
      "Explainers",
      "Demos",
      "Contributing",
      "Changelog",
    ]);
    expect(top).toEqual(NAV.map((n) => n.title));
    const linked = await page.locator('nav[aria-label="Docs"] a').evaluateAll((all) => all.map((a) => new URL(/** @type {HTMLAnchorElement} */ (a).href).pathname.replace(/^\/_site\//, "")));
    for (const p of builtPages) expect(linked, `${p} is in the sidebar`).toContain(p);
    expect(new Set(linked).size, "each page once").toBe(linked.length);
    // No examples section: example pages are redirects and render pages are frames, never sidebar links.
    expect(linked.filter((p) => /^(?:examples|live)[/.]/.test(p)), "no example or render page links").toEqual([]);
    await expect(page.locator('nav[aria-label="Docs"]')).not.toContainText(/example/i);
    // Next links walk the sidebar order from the first page to the last.
    const walked = ["index.html"];
    for (let i = 0; i < linked.length; i++) {
      const next = page.locator('nav[aria-label="Previous and next"] a[rel="next"]');
      if (!(await next.count())) break;
      await expect(next).toHaveText(/^Next: /);
      // Wait for the navigation itself: the click can return before the next page is in place.
      const target = new URL((await next.getAttribute("href")) ?? "", page.url()).href;
      await next.click();
      await page.waitForURL(target);
      await page.waitForLoadState();
      walked.push(new URL(page.url()).pathname.replace(/^\/_site\//, ""));
    }
    expect(walked).toEqual(linked);
    await expect(page.locator('nav[aria-label="Previous and next"] a[rel="prev"]')).toHaveText(/^Previous: /);
  });

  test("the token filter hides rows and groups that do not match and says how many are shown", async ({ page }) => {
    await page.goto("_site/tokens/semantic.html");
    const input = page.getByRole("searchbox", { name: "Filter tokens" });
    await expect(input).toBeVisible();
    const total = await page.locator("tbody tr").count();
    await input.fill("panel-inset");
    await expect(page.getByRole("status")).toHaveText("1 token shown");
    await expect(page.locator("tbody tr:visible")).toHaveCount(1);
    await expect(page.locator("[data-token-group]:visible")).toHaveCount(1);
    // Matches values and descriptions too.
    await input.fill("0.215");
    await expect(page.locator("tbody tr:visible").first()).toContainText("--dui-color-accent");
    await input.fill("");
    await expect(page.getByRole("status")).toHaveText(`${total} tokens shown`);
    await expect(page.locator("tbody tr:visible")).toHaveCount(total);
  });

  test("without JavaScript the Docs sidebar stacks above main with only the current group open, and the token filter is hidden", async ({ browser, baseURL }) => {
    const context = await browser.newContext({ javaScriptEnabled: false, baseURL, viewport: { width: 375, height: 812 } });
    const page = await context.newPage();
    await page.goto("_site/tokens/semantic.html");
    const nav = page.locator('nav[aria-label="Docs"]');
    await expect(page.getByRole("button", { name: "Menu" }), "no button that does nothing").toBeHidden();
    await expect(nav.locator("details[open]")).toHaveCount(1);
    await expect(nav.locator('a[aria-current="page"]')).toBeVisible();
    const navBox = await nav.boundingBox();
    const mainBox = await page.locator("main").boundingBox();
    expect(navBox && mainBox && navBox.y + navBox.height <= mainBox.y, "sidebar above main").toBe(true);
    await expect(page.locator("[data-token-filter]")).toBeHidden();
    await expect(page.locator("tbody tr").first()).toBeVisible();
    await context.close();
  });
});
