import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { builtPages } from "./docs-helpers.js";
import { box, summarize, WCAG_TAGS } from "./support/page.js";

/*
 * Docs pages on small screens, in every Playwright project: no horizontal
 * page scroll (WCAG 1.4.10 Reflow), header diagrams no wider than the
 * content column, and no axe violations at 320×640 and 375×812, and the
 * Docs sidebar works as a drawer by keyboard.
 */
const VIEWPORTS = [
  { width: 320, height: 640 },
  { width: 375, height: 812 },
];

/**
 * Null when the page does not scroll sideways; otherwise the widths and the
 * element reaching furthest right. Content inside a [data-scroll="inline"]
 * region scrolls there, so only the region itself counts; a <pre> may
 * scroll only when it is such a region.
 */
function overflow() {
  const root = document.documentElement;
  // A code block scrolls only as its own named region (data-scroll="inline", role="region", tabindex="0").
  const pre = [...document.querySelectorAll("main pre:not([data-scroll~='inline'][role='region'][tabindex='0'][aria-label])")].filter((p) => p.scrollWidth > p.clientWidth);
  if (root.scrollWidth <= root.clientWidth && !pre.length) return null;
  let worst = pre[0] ?? null;
  let right = root.clientWidth;
  for (const el of document.body.querySelectorAll("*")) {
    if (el.parentElement?.closest('[data-scroll="inline"]')) continue;
    const r = el.getBoundingClientRect();
    if (r.width && r.right > right) [worst, right] = [el, r.right];
  }
  /** @param {Element | null} el */
  const describe = (el) => {
    if (!el) return "none found";
    const id = el.id ? `#${el.id}` : "";
    const classes = el.classList.length ? `.${[...el.classList].join(".")}` : "";
    return `<${el.localName}${id}${classes}> "${(el.textContent ?? "").trim().slice(0, 60)}"`;
  };
  const sideways = pre.length ? `, ${pre.length} <pre> scroll sideways` : "";
  return `scrollWidth ${root.scrollWidth} > clientWidth ${root.clientWidth}${sideways}; widest: ${describe(worst)}, right edge at ${Math.round(right)}px`;
}

for (const path of builtPages) {
  test(`${path} reflows and has no axe violations at 320 and 375 CSS pixels`, async ({ page }) => {
    for (const viewport of VIEWPORTS) {
      await page.setViewportSize(viewport);
      await page.goto(`_site/${path}`);
      const result = await page.evaluate(overflow);
      expect(result, `${path} at ${viewport.width}px: ${result}`).toBeNull();
      // The header diagram (element and pattern pages) scales down to the content column.
      const diagram = await page.evaluate(() => {
        const svg = document.querySelector("figure.docs-diagram > svg");
        const column = document.querySelector("main .docs-content");
        return svg && column ? { svg: svg.getBoundingClientRect().width, column: column.clientWidth } : null;
      });
      if (diagram) expect(diagram.svg, `${path} at ${viewport.width}px: diagram wider than the content column`).toBeLessThanOrEqual(diagram.column);
      // Framed render pages (live/) hold examples/ markup, checked by tests/a11y.spec.js and axe-checked on their own in tests/docs-pages.spec.js; the frame itself is checked here.
      const { violations } = await new AxeBuilder({ page }).withTags(WCAG_TAGS).exclude("iframe").analyze();
      expect(violations, `${path} at ${viewport.width}px\n${summarize(violations)}`).toEqual([]);
    }
  });
}

test("at 375px the Menu button opens the Docs sidebar as a modal drawer by keyboard, Esc closes it and focus returns", async ({ page, browserName }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("_site/tokens/semantic.html");
  const menu = page.getByRole("button", { name: "Menu" });
  const nav = page.locator('nav[aria-label="Docs"]');
  const current = nav.locator('a[aria-current="page"]');

  // dui-app-shell shows the toggle and keeps the sidebar out of the page while it does not fit beside main.
  await expect(menu).toBeVisible();
  await expect(menu).toHaveAttribute("aria-controls", "docs-nav");
  await expect(menu).toHaveAttribute("aria-expanded", "false");
  await expect(nav).toBeHidden();
  // The 36px control size on a fine pointer (44px on a coarse one), less sub-pixel rounding.
  expect((await box(menu)).height, "button target size").toBeGreaterThanOrEqual(35.9);

  await menu.focus();
  await page.keyboard.press("Enter");
  const drawer = page.getByRole("dialog", { name: "Menu" });
  await expect(drawer).toBeVisible();
  await expect(drawer).toHaveAttribute("data-dialog", "drawer start");
  expect(await drawer.evaluate((d) => d.matches(":modal")), "a modal dialog").toBe(true);
  await expect(menu).toHaveAttribute("aria-expanded", "true");
  await expect(drawer.locator('nav[aria-label="Docs"]')).toBeVisible();
  await expect(current).toHaveCount(1);
  await expect(current).toHaveAttribute("href", "semantic.html");

  // Tab reaches the current page link inside the drawer. WebKit skips links on Tab unless Option is held.
  const tab = browserName === "webkit" ? "Alt+Tab" : "Tab";
  for (let i = 0; i < 100 && !(await current.evaluate((a) => a === document.activeElement)); i++) await page.keyboard.press(tab);
  await expect(current).toBeFocused();
  await expect(current).toBeInViewport();
  // The 32px row size on a fine pointer (44px on a coarse one), less sub-pixel rounding.
  expect((await box(current)).height, "link target size").toBeGreaterThanOrEqual(31.9);

  await page.keyboard.press("Escape");
  await expect(drawer).toBeHidden();
  await expect(menu).toBeFocused();
  await expect(menu).toHaveAttribute("aria-expanded", "false");
  await expect(nav).toBeHidden();
});

test("at 1280px the Docs sidebar sits beside main, only the current group is open, and it is not an ARIA menu", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("_site/tokens/semantic.html");
  const nav = page.locator('nav[aria-label="Docs"]');
  await expect(nav).toBeVisible();
  await expect(page.getByRole("button", { name: "Menu" })).toHaveAttribute("aria-expanded", "true");
  const navBox = await nav.boundingBox();
  const mainBox = await page.locator("main").boundingBox();
  expect(navBox && mainBox && navBox.x + navBox.width <= mainBox.x, "sidebar is beside main").toBe(true);
  const open = nav.locator("details[open]");
  await expect(open).toHaveCount(1);
  await expect(open.locator("> summary")).toHaveText("Tokens");
  await expect(open.locator('a[aria-current="page"]')).toBeVisible();
  await expect(open.locator('a[aria-current="page"]')).toBeInViewport();
  await expect(page.locator('[role="menu"], [role="menubar"], [role="menuitem"]')).toHaveCount(0);
  // The page itself did not scroll to show the link.
  expect(await page.evaluate(() => scrollY)).toBe(0);

  // A page low in the sidebar, on a short window so the sidebar overflows: site.js scrolls the sidebar (not the page) so its link is on screen.
  await page.setViewportSize({ width: 1280, height: 600 });
  await page.goto("_site/patterns/typeahead.html");
  await expect(nav.locator('a[aria-current="page"]')).toBeInViewport({ ratio: 1 });
  expect(await nav.evaluate((n) => n.scrollTop), "the sidebar scrolled").toBeGreaterThan(0);
  expect(await page.evaluate(() => scrollY)).toBe(0);
});

// Owen's rule: an accent edge on the leading side is straight (nav.css, blockquotes and anything site.css draws).
test("coloured leading edges are straight: no start-side radius on a thick start border, no exceptions", async ({ page }) => {
  for (const path of ["index.html", "components/atoms/button.html", "patterns/alerts.html", "tokens/semantic.html"]) {
    await page.goto(`_site/${path}`);
    const curved = await page.evaluate(() =>
      [...document.querySelectorAll("body *")].flatMap((el) => {
        const s = getComputedStyle(el);
        if (!(parseFloat(s.borderInlineStartWidth) > 1) || s.borderInlineStartStyle === "none") return [];
        if (s.borderInlineStartColor === "transparent" || /rgba\(.*,\s*0\)$/.test(s.borderInlineStartColor)) return [];
        if (s.borderStartStartRadius === "0px" && s.borderEndStartRadius === "0px") return [];
        return [`<${el.localName}${el.className ? `.${String(el.className).trim().split(/\s+/).join(".")}` : ""}> radii ${s.borderStartStartRadius} / ${s.borderEndStartRadius}`];
      }),
    );
    expect(curved, path).toEqual([]);
  }
});

test("the search dialog does not scroll sideways at 320 and 375 CSS pixels", async ({ page }) => {
  for (const viewport of VIEWPORTS) {
    await page.setViewportSize(viewport);
    await page.goto("_site/index.html");
    await expect(page.locator(".docs-search-kbd"), `no shortcut hint at ${viewport.width}px`).toBeHidden();
    await page.locator("[data-docs-search] button").click();
    const input = page.getByRole("combobox", { name: "Search the docs" });
    await expect(input).toBeFocused();
    await expect.poll(() => page.locator("#docs-search-options option").count()).toBeGreaterThan(100);
    await input.pressSequentially("a");
    await expect(page.locator("#docs-search-dialog [role=option]").first()).toBeVisible();
    const result = await page.evaluate(overflow);
    expect(result, `at ${viewport.width}px: ${result}`).toBeNull();
    const dialog = await box(page.locator("#docs-search-dialog"));
    expect(dialog.x >= 0 && dialog.x + dialog.width <= viewport.width, `dialog inside the viewport at ${viewport.width}px`).toBe(true);
  }
});
