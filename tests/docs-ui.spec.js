import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { ROOT } from "../site/build.mjs";
import { blockExternalRequests, withoutMotion } from "./helpers.js";
import { box, summarize, withInPage, WCAG_TAGS } from "./support/page.js";

/*
 * Docs frame, search, theme switcher and view transitions. Mobile reflow and axe at 320 and 375 CSS pixels: tests/docs-mobile.spec.js.
 */
test.describe("docs frame", () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  test("the home hero has exactly one primary button, Get started, and live renders of a field, cards and a table", async ({ page }) => {
    await page.goto("_site/index.html");
    const primary = page.locator('[data-button~="primary"], button[type="submit"]:not([data-button~="secondary"], [data-button~="quiet"])');
    await expect(primary).toHaveCount(1);
    await expect(primary).toHaveText("Get started");
    await expect(page.locator(".docs-hero-preview iframe")).toHaveCount(3);
  });

  test("the Docs toggle is icon-only, named Menu, with a tooltip that repeats the name", async ({ page }) => {
    await page.goto("_site/index.html");
    const menu = page.getByRole("button", { name: "Menu", exact: true });
    await expect(menu).toHaveAttribute("data-button", /\bicon\b/);
    await expect(menu.locator("svg")).toHaveAttribute("aria-hidden", "true");
    await expect(menu.locator("xpath=../span[@role='tooltip']")).toHaveText("Menu");
    const size = await box(menu);
    expect(size.width >= 24 && size.height >= 24).toBe(true);
  });

  test("main scrolls inside its panel: the app bar and the Docs sidebar never move, and a target lands in view", async ({ page }) => {
    await page.goto("_site/tokens/semantic.html");
    const main = page.locator("dui-app-shell > main");
    const [headerBefore, navBefore] = await Promise.all([page.locator("dui-app-shell > header").boundingBox(), page.locator("#docs-nav").boundingBox()]);
    await main.evaluate((el) => el.scrollBy(0, 2000));
    await expect.poll(() => main.evaluate((el) => el.scrollTop)).toBeGreaterThan(0);
    expect(await page.evaluate(() => window.scrollY)).toBe(0);
    const header = await page.locator("dui-app-shell > header").boundingBox();
    const nav = await page.locator("#docs-nav").boundingBox();
    expect(header && headerBefore && Math.abs(header.y - headerBefore.y) < 1).toBe(true);
    expect(nav && navBefore && Math.abs(nav.y - navBefore.y) < 1).toBe(true);
    expect(header && nav && nav.y >= header.y + header.height - 0.5).toBe(true);
    // A target near the middle of the page scrolls main, not the page, and lands inside the panel below the app bar.
    const id = await page.locator("main h2[id]").nth(2).getAttribute("id");
    await page.goto(`_site/tokens/semantic.html#${id}`);
    await expect
      .poll(async () => {
        const h2 = await page.locator(`[id="${id}"]`).boundingBox();
        const panel = await main.boundingBox();
        return Boolean(h2 && panel && h2.y >= panel.y - 0.5 && h2.y + h2.height <= panel.y + panel.height);
      }, { message: "target inside the panel", intervals: [100] })
      .toBe(true);
  });

  test.describe("forced colors", () => {
    test.use({ forcedColors: "active" });

    test("the app bar is solid and the main panel keeps a visible border", async ({ page }) => {
      await page.goto("_site/index.html");
      const filter = await page.locator("dui-app-shell > header").evaluate((el) => getComputedStyle(el).backdropFilter);
      expect(filter).toBe("none");
      for (const selector of ["dui-app-shell > main"]) {
        const border = await page.locator(selector).evaluate((el) => {
          const cs = getComputedStyle(el);
          return { width: parseFloat(cs.borderTopWidth), color: cs.borderTopColor, bg: cs.backgroundColor };
        });
        expect(border.width, selector).toBeGreaterThanOrEqual(1);
        expect(border.color, selector).not.toBe(border.bg);
      }
    });
  });

  test.describe("reduced transparency", () => {
    test("the app bar is solid", async ({ page, browserName }) => {
      // Playwright has no reducedTransparency option; Chromium takes it through the DevTools Protocol.
      if (browserName === "chromium") {
        const cdp = await page.context().newCDPSession(page);
        await cdp.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-transparency", value: "reduce" }] });
      }
      await page.goto("_site/index.html");
      const supported = await page.evaluate(() => matchMedia("(prefers-reduced-transparency: reduce)").matches);
      test.skip(!supported, "this engine has no prefers-reduced-transparency emulation");
      expect(await page.locator("dui-app-shell > header").evaluate((el) => getComputedStyle(el).backdropFilter)).toBe("none");
    });
  });
});

test.describe("docs search", () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  /** Open the dialog from the app bar's Search button. @param {import("@playwright/test").Page} page */
  const openSearch = async (page) => {
    await page.locator("[data-docs-search] button").click();
    const dialog = page.getByRole("dialog", { name: "Search" });
    await expect(dialog).toBeVisible();
    const input = dialog.getByRole("combobox", { name: "Search the docs" });
    await expect(input).toBeFocused();
    // Options exist once the index has loaded.
    await expect.poll(() => page.locator("#docs-search-options option").count()).toBeGreaterThan(100);
    return { dialog, input };
  };

  test("the Search button opens a named modal dialog; typing lists pages and headings, Enter on a heading lands on its id", async ({ page, baseURL }) => {
    const external = await blockExternalRequests(page, baseURL ?? "");
    await page.goto("_site/index.html");
    const button = page.locator("[data-docs-search] button");
    await expect(button).toBeVisible();
    await expect(button).toHaveAccessibleName("Search");
    const { dialog, input } = await openSearch(page);
    expect(await dialog.evaluate((d) => d.matches(":modal"))).toBe(true);

    await input.pressSequentially("dialog");
    const options = dialog.getByRole("option");
    await expect(options.first()).toHaveText(/^Dialog and drawer\b/);
    await expect(dialog.getByRole("option", { name: /^Dialog and drawer › Modal dialog/ })).toBeVisible();
    const count = await options.count();
    await expect(dialog.getByRole("status").filter({ hasText: /results?$/ })).toHaveText(`${count} results`);

    // Down Arrow moves through the options with aria-activedescendant, Up Arrow back; focus stays in the input.
    await input.press("ArrowDown");
    await expect(input).toHaveAttribute("aria-activedescendant", /-0$/);
    await input.press("ArrowDown");
    await input.press("ArrowUp");
    await expect(input).toHaveAttribute("aria-activedescendant", /-0$/);
    await expect(input).toBeFocused();

    await input.fill("");
    await input.pressSequentially("dialog and drawer › modal dialog");
    await expect(options).toHaveCount(1);
    await input.press("ArrowDown");
    await input.press("Enter");
    await page.waitForURL("**/_site/patterns/dialog.html#modal-dialog");
    await expect(page.locator("#modal-dialog")).toBeVisible();
    expect(external).toEqual([]);
  });

  test("no match shows the empty state; Esc closes the dialog and focus returns to the Search button", async ({ page }) => {
    await page.goto("_site/index.html");
    const { dialog, input } = await openSearch(page);
    await input.pressSequentially("zzzz");
    await expect(dialog.getByRole("option")).toHaveCount(0);
    await expect(dialog.locator("[data-search-empty]")).toHaveText("No results for “zzzz”");
    await expect(dialog.getByRole("status").filter({ hasText: "No results" })).toHaveText("No results");
    // The first Esc clears the text (the combobox), the next closes the dialog.
    await input.press("Escape");
    await expect(input).toHaveValue("");
    await input.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(page.locator("[data-docs-search] button")).toBeFocused();
  });

  for (const path of ["explainers/drawer.html", "principles/motion.html"]) {
    test(`works from a nested page (${path})`, async ({ page }) => {
      await page.goto(`_site/${path}`);
      const { input } = await openSearch(page);
      await input.pressSequentially("Getting started");
      await input.press("ArrowDown");
      await input.press("Enter");
      await page.waitForURL("**/_site/index.html");
    });
  }

  test("Ctrl-K and Meta-K open search with focus in the field; Esc returns focus to what had it", async ({ page, browserName }) => {
    await page.goto("_site/patterns/dialog.html");
    const button = page.locator("[data-docs-search] button");
    await expect(button).toHaveAttribute("aria-keyshortcuts", "Control+K Meta+K");
    await expect(button.locator("kbd")).toBeVisible();
    const input = page.getByRole("combobox", { name: "Search the docs" });
    const dialog = page.getByRole("dialog", { name: "Search" });
    const link = page.locator("main a").first();
    for (const key of browserName === "webkit" ? ["Meta+k"] : ["Control+k", "Meta+k"]) {
      await link.focus();
      await page.keyboard.press(key);
      await expect(dialog).toBeVisible();
      await expect(input).toBeFocused();
      // Pressed again while open: focus stays in the field.
      await page.keyboard.press(key);
      await expect(input).toBeFocused();
      await page.keyboard.press("Escape");
      await expect(dialog).toBeHidden();
      await expect(link).toBeFocused();
    }
  });

  test("the shortcut does nothing in a text field outside the dialog", async ({ page }) => {
    await page.goto("_site/tokens/semantic.html");
    const filter = page.getByLabel("Filter tokens");
    await filter.focus();
    const prevented = await page.evaluate(() => {
      const event = new KeyboardEvent("keydown", { key: "k", ctrlKey: true, bubbles: true, cancelable: true });
      document.activeElement?.dispatchEvent(event);
      return event.defaultPrevented;
    });
    expect(prevented).toBe(false);
    await expect(page.getByRole("dialog", { name: "Search" })).toBeHidden();
    await expect(filter).toBeFocused();
  });

  test("a failed index load says so in the dialog", async ({ page }) => {
    await page.route("**/search-index.json", (route) => route.fulfill({ status: 500, body: "" }));
    await page.goto("_site/index.html");
    await page.locator("[data-docs-search] button").click();
    await expect(page.locator("[data-search-load]")).toHaveText(/not available/);
  });

  test("without JavaScript the Search button stays hidden", async ({ browser }) => {
    const context = await browser.newContext({ javaScriptEnabled: false });
    const page = await context.newPage();
    await page.goto("_site/index.html");
    await expect(page.locator("[data-docs-search]")).toBeHidden();
    await context.close();
  });

  for (const scheme of /** @type {const} */ (["light", "dark"])) {
    test(`axe is clean with the dialog open (${scheme})`, async ({ page }) => {
      await withoutMotion(page); // axe reads final colors, not a fade
      await page.emulateMedia({ colorScheme: scheme });
      await page.goto("_site/index.html");
      const { input } = await openSearch(page);
      await input.pressSequentially("tab");
      await input.press("ArrowDown");
      const { violations } = await new AxeBuilder({ page }).withTags(WCAG_TAGS).include("#docs-search-dialog").analyze();
      expect(violations, summarize(violations)).toEqual([]);
    });
  }

  test.describe("forced colors", () => {
    test.use({ forcedColors: "active" });

    test("axe is clean with the dialog open", async ({ page }) => {
      await withoutMotion(page);
      await page.goto("_site/index.html");
      const { input } = await openSearch(page);
      await input.pressSequentially("tab");
      const { violations } = await new AxeBuilder({ page }).withTags(WCAG_TAGS).include("#docs-search-dialog").analyze();
      expect(violations, summarize(violations)).toEqual([]);
    });
  });
});

test.describe("theme switcher and themes page", () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  test("the app bar's theme select is labelled, applies data-theme without moving focus, and survives reload and navigation", async ({ page, baseURL }) => {
    const external = await blockExternalRequests(page, baseURL ?? "");
    await page.goto("_site/index.html");
    const select = page.getByLabel("Theme", { exact: true });
    await expect(select).toBeVisible();
    await expect(select).toHaveValue("");
    await select.focus();
    await select.selectOption("soft");
    await expect(select).toBeFocused();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "soft");
    const radius = await page.locator(".docs-hero-actions a").first().evaluate((el) => getComputedStyle(el).borderTopLeftRadius);
    expect(radius).toBe("12px");
    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "soft");
    await page.goto("_site/principles/index.html");
    await expect(page.locator("html")).toHaveAttribute("data-theme", "soft");
    await expect(page.getByLabel("Theme", { exact: true })).toHaveValue("soft");
    await page.getByLabel("Theme", { exact: true }).selectOption("");
    await expect(page.locator("html")).not.toHaveAttribute("data-theme");
    await page.evaluate(() => localStorage.clear());
    await page.reload();
    await expect(page.locator("html")).not.toHaveAttribute("data-theme");
    expect(external).toEqual([]);
  });

  test("an unknown stored theme is ignored", async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem("dui-docs-theme", "nope"));
    await page.goto("_site/index.html");
    await expect(page.locator("html")).not.toHaveAttribute("data-theme");
  });

  test("without JavaScript the theme select and the preview radios are hidden", async ({ browser, baseURL }) => {
    const context = await browser.newContext({ javaScriptEnabled: false, baseURL });
    const page = await context.newPage();
    await page.goto("_site/principles/themes.html");
    await expect(page.locator("[data-docs-theme]")).toBeHidden();
    await expect(page.locator("[data-theme-picker]")).toBeHidden();
    await context.close();
  });

  test("the themes page radio group themes the preview frame only, and lists every token each theme file sets", async ({ page }) => {
    await page.goto("_site/principles/themes.html");
    const group = page.getByRole("group", { name: "Preview theme" });
    await expect(group).toBeVisible();
    await group.getByLabel("Compact").check();
    await expect(group.getByLabel("Compact")).toBeFocused();
    const frame = page.frameLocator('iframe[title="Live example: Theme preview"]');
    await expect(frame.locator("html")).toHaveAttribute("data-theme", "compact");
    await expect(page.locator("html")).not.toHaveAttribute("data-theme");
    for (const theme of ["calm", "soft", "compact", "neutral"]) {
      const css = readFileSync(join(ROOT, `css/themes/${theme}.css`), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
      const names = [...css.matchAll(/(--dui-[\w-]+)\s*:/g)].map((m) => m[1]);
      expect(names.length).toBeGreaterThan(0);
      const table = page.locator("table").filter({ has: page.locator(`th:has-text("${theme[0].toUpperCase()}${theme.slice(1)}")`) });
      for (const name of names) await expect(table.locator("th[scope=row] code", { hasText: new RegExp(`^${name}$`) })).toHaveCount(1);
    }
  });
});

test.describe("page transitions (cross-document view transitions)", () => {
  // Records, on each new page, whether a view transition revealed it.
  const RECORD = `addEventListener("pagereveal", (e) => { window.__dvt = { supported: true, transition: Boolean(e.viewTransition) }; });`;

  test("the app bar and the Docs sidebar have their own view-transition-name", async ({ page }) => {
    await withInPage(page);
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto("_site/tokens/semantic.html");
    const names = await page.evaluate(() => ({
      header: getComputedStyle(dui.query(".docs-shell > header")).getPropertyValue("view-transition-name"),
      nav: getComputedStyle(dui.query("#docs-nav")).getPropertyValue("view-transition-name"),
    }));
    test.skip(!names.header, "this browser has no view-transition-name");
    expect(names).toEqual({ header: "docs-header", nav: "docs-nav" });
  });

  for (const reduce of [false, true]) {
    test(`a docs link ${reduce ? "does not run" : "runs"} a view transition${reduce ? " under prefers-reduced-motion" : ""}, with no errors, and focus and scroll start fresh`, async ({ page }) => {
      /** @type {string[]} */
      const errors = [];
      page.on("pageerror", (e) => errors.push(e.message));
      await page.addInitScript(RECORD);
      if (reduce) await page.emulateMedia({ reducedMotion: "reduce" });
      await page.setViewportSize({ width: 1280, height: 800 });
      await page.goto("_site/tokens/semantic.html");
      const supported = await page.evaluate(() => "onpagereveal" in window);
      await page.locator('nav[aria-label="Docs"] a[href="primitives.html"]').click();
      await page.waitForURL(/primitives\.html$/);
      const header = page.locator(".docs-shell > header");
      await expect(header).toBeVisible();
      const state = await page.evaluate(() => window.__dvt ?? null);
      if (supported) expect(state?.transition, "view transition").toBe(!reduce && (await page.evaluate(() => CSS.supports("view-transition-name: a"))));
      // Normal navigation: the new page starts at the top, with focus on the document.
      await page.waitForFunction(() => !document.documentElement.matches(":active-view-transition"), null, { timeout: 2000 });
      expect(await page.evaluate(() => scrollY)).toBe(0);
      expect(await page.evaluate(() => document.activeElement === document.body)).toBe(true);
      expect(errors).toEqual([]);
    });
  }
});
