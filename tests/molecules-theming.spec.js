import { test, expect } from "@playwright/test";
import { schemes, withoutMotion } from "./helpers.js";
import { withInPage } from "./support/page.js";

/*
 * Molecule rendering: indicator contrast (WCAG 1.4.11), scoped theming and forced colors. Token contrast pairs live in tokens.spec.js.
 */

/*
 * Rendered indicator contrast (WCAG 1.4.11): the selected tab border, the current
 * nav bar and the current pagination box against what surrounds them, and the
 * focus ring on new surfaces, in light and dark.
 */
for (const colorScheme of schemes) {
  test(`indicators and focus rings on molecules reach 3:1 (${colorScheme})`, async ({ page }) => {
    await page.emulateMedia({ colorScheme });
    await withoutMotion(page);
    await withInPage(page);
    // Each pick runs in the page and returns the contrast ratio of two computed colors.
    const measure = (/** @type {import("@playwright/test").Locator} */ locator, /** @type {(el: HTMLElement) => number} */ pick) => locator.evaluate(pick);

    // Tabs, in both theming panels: the selected segment border against the track.
    await page.goto("examples/theming.html");
    await expect(page.getByRole("tab", { selected: true })).not.toHaveCount(0);
    for (const tab of await page.getByRole("tab", { selected: true }).all()) {
      expect(await measure(tab, (el) => dui.contrast(getComputedStyle(el).borderBlockEndColor, dui.surfaceOf(el)))).toBeGreaterThanOrEqual(3);
      await tab.focus();
      expect(await measure(tab, (el) => dui.contrast(getComputedStyle(el).outlineColor, dui.surfaceOf(el)))).toBeGreaterThanOrEqual(3);
    }
    // Card overlay focus ring against the panel.
    await expect(page.locator("[data-card~='link'] h3 a")).not.toHaveCount(0);
    for (const link of await page.locator("[data-card~='link'] h3 a").all()) {
      await link.focus();
      expect(await measure(link, (el) => dui.contrast(getComputedStyle(el, "::after").outlineColor, dui.surfaceOf(dui.closest(el, "article"))))).toBeGreaterThanOrEqual(3);
    }

    // Nav: the current link's text on its pill fill; the focus ring on the fill.
    await page.goto("examples/molecules/nav.html");
    const current = page.locator("[data-nav] a[aria-current='page']").first();
    expect(await measure(current, (el) => dui.contrast(getComputedStyle(el).color, getComputedStyle(el).backgroundColor))).toBeGreaterThanOrEqual(4.5);
    await current.focus();
    expect(await measure(current, (el) => dui.contrast(getComputedStyle(el).outlineColor, getComputedStyle(el).backgroundColor))).toBeGreaterThanOrEqual(3);

    // Pagination: the current box against the surface; its inner focus ring against its fill.
    await page.goto("examples/molecules/pagination.html");
    const currentPage = page.locator("[data-pagination] a[aria-current='page']").first();
    expect(await measure(currentPage, (el) => dui.contrast(getComputedStyle(el).backgroundColor, dui.surfaceOf(el)))).toBeGreaterThanOrEqual(3);
    await currentPage.focus();
    expect(await measure(currentPage, (el) => dui.contrast(getComputedStyle(el).color, getComputedStyle(el).backgroundColor))).toBeGreaterThanOrEqual(3);
    expect(await currentPage.evaluate((el) => getComputedStyle(el).boxShadow)).toContain("inset");

    // Toolbar: the focus ring on a pressed toggle's tint.
    await page.goto("examples/molecules/toolbar.html");
    const pressed = page.getByRole("button", { name: "Bold", pressed: true });
    await pressed.focus();
    expect(await measure(pressed, (el) => dui.contrast(getComputedStyle(el).outlineColor, getComputedStyle(el).backgroundColor))).toBeGreaterThanOrEqual(3);
  });
}

test("molecules in the forest panel re-theme from the token overrides alone", async ({ page }) => {
  await withoutMotion(page);
  await withInPage(page);
  await page.goto("examples/theming.html");
  /** @returns {Promise<Record<string, string>[]>} */
  const sample = () =>
    page.locator(".panel").evaluateAll((panels) =>
      panels.map((panel) => {
        /** @param {string} selector @param {"backgroundColor" | "color" | "borderTopLeftRadius"} property */
        const style = (selector, property) => getComputedStyle(dui.query(selector, panel))[property];
        return {
          breadcrumbCurrent: style("[data-breadcrumb] a[aria-current]", "color"),
          alert: style("[data-alert~='warning']", "backgroundColor"),
          selectedTab: style("[role='tab'][aria-selected='true']", "backgroundColor"),
          card: style("[data-card]", "backgroundColor"),
          cardLink: style("[data-card] h3 a", "color"),
          cardRadius: style("[data-card]", "borderTopLeftRadius"),
        };
      }),
    );
  const [defaultPanel, forestPanel] = await sample();
  for (const key of Object.keys(defaultPanel)) {
    expect(forestPanel[key], key).not.toBe(defaultPanel[key]);
  }
  await page.evaluate(() => {
    const { sheet } = dui.query("#forest-theme", document, HTMLStyleElement);
    if (sheet) sheet.disabled = true;
  });
  const [plainDefault, plainForest] = await sample();
  expect(plainForest).toEqual(plainDefault);
});

// Forced colors replace every border color, transparent included
// (https://www.w3.org/TR/css-color-adjust-1/#forced-colors-properties): an
// empty indicator bar must take the background color, or every item looks current.
test("in forced colors only the current nav link and the selected tab show an indicator bar", { tag: "@chromium" }, async ({ page }) => {
  await page.emulateMedia({ forcedColors: "active" });
  const system = (/** @type {string} */ name) =>
    page.evaluate((n) => {
      const p = document.createElement("p");
      p.style.color = n;
      document.body.append(p);
      const color = getComputedStyle(p).color;
      p.remove();
      return color;
    }, name);

  await page.goto("examples/molecules/nav.html");
  const canvas = await system("Canvas");
  const highlight = await system("Highlight");
  const sidebar = page.getByRole("navigation", { name: "Sidebar example" });
  const bars = await sidebar.locator("a").evaluateAll((links) => links.map((a) => ({ current: a.getAttribute("aria-current") === "page", color: getComputedStyle(a).borderInlineStartColor })));
  for (const bar of bars) expect(bar.color).toBe(bar.current ? highlight : canvas);
  const top = page.getByRole("navigation", { name: "Top bar example" });
  const tops = await top.locator(":scope > ul > li > a:not([data-button])").evaluateAll((links) => links.map((a) => ({ current: !!a.getAttribute("aria-current"), color: getComputedStyle(a).borderBottomColor })));
  for (const bar of tops) expect(bar.color).toBe(bar.current ? highlight : canvas);

  await page.goto("examples/molecules/tabs.html");
  const canvasText = await system("CanvasText");
  const tabs = await page.locator('[role="tab"]').evaluateAll((all) => all.map((t) => ({ selected: t.getAttribute("aria-selected") === "true", color: getComputedStyle(t).borderBottomColor, width: getComputedStyle(t).borderBottomWidth })));
  expect(tabs.length).toBeGreaterThan(1);
  for (const t of tabs) expect(t.color).toBe(t.selected ? highlight : canvasText);
  expect(new Set(tabs.filter((t) => !t.selected).map((t) => t.width)).size).toBe(1);
  expect(tabs.find((t) => t.selected)?.width).not.toBe(tabs.find((t) => !t.selected)?.width);
});
