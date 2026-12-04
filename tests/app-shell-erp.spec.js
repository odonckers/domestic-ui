import { test, expect } from "@playwright/test";
import { withoutMotion } from "./helpers.js";
import { ERP, WIDE, NARROW, menu, details } from "./support/app-shell.js";

/*
 * App shell, the ERP page: the sidebar navigation (the nav molecule as a sidebar), a row
 * selection or an order link updating the auxiliary sidebar, the combobox, the filter bar and
 * sorting, targets of at least 24px in compact density, and the 0s motion under data-motion="none".
 * The layout, landmarks, drawers and no-JavaScript checks are in app-shell.spec.js.
 */

test.describe("sidebar navigation", () => {
  test.use({ viewport: WIDE });

  test("the current link is marked and its group is open", async ({ page }) => {
    await page.goto(ERP);
    const nav = page.getByRole("navigation", { name: "Main", exact: true });
    const current = nav.locator("a[aria-current='page']");
    await expect(current).toHaveCount(1);
    await expect(current).toBeVisible();
    await expect(nav.locator("details:has(a[aria-current='page'])")).toHaveAttribute("open", "");
    const [selected, other] = await Promise.all([current, nav.locator("details a:not([aria-current])").first()].map((l) =>
      l.evaluate((a) => {
        const s = getComputedStyle(a);
        return { fill: s.backgroundColor, weight: s.fontWeight };
      }),
    ));
    expect(selected.fill).not.toBe(other.fill);
    expect(selected.weight).not.toBe(other.weight);
  });

  test("groups open and close with Enter; links follow in Tab order", async ({ page }) => {
    await page.goto(ERP);
    const group = page.locator("#app-nav details").filter({ hasText: "Inventory" });
    const summary = group.locator("summary");
    await expect(group).not.toHaveAttribute("open", "");
    await summary.focus();
    await page.keyboard.press("Enter");
    await expect(group).toHaveAttribute("open", "");
    await page.keyboard.press("Tab");
    await expect(group.getByRole("link", { name: "Products" })).toBeFocused();
    await summary.focus();
    await page.keyboard.press("Enter");
    await expect(group).not.toHaveAttribute("open", "");
  });

  test("icons are hidden from assistive technology; link names are their text", async ({ page }) => {
    await page.goto(ERP);
    const hidden = await page.locator("#app-nav svg").evaluateAll((svgs) => svgs.every((s) => s.getAttribute("aria-hidden") === "true"));
    expect(hidden).toBe(true);
    await expect(page.getByRole("link", { name: "Home", exact: true })).toBeVisible();
  });
});

test.describe("ERP page", () => {
  test.use({ viewport: WIDE });
  test.beforeEach(async ({ page }) => withoutMotion(page));

  test("selecting a row shows that order in the aux sidebar", async ({ page }) => {
    await page.goto(ERP);
    await expect(page.locator("#aux-title")).toHaveText("Order 1042");
    await page.getByRole("checkbox", { name: "Select order 1040" }).check();
    await expect(page.locator("#aux-title")).toHaveText("Order 1040");
    await expect(page.locator("#aux-customer")).toHaveText("Cobol Systems BV");
    await expect(page.locator("#aux-announce")).toHaveText("Order 1040 shown in Order details.");
  });

  test("activating an order link shows it without leaving the page", async ({ page }) => {
    await page.goto(ERP);
    const url = page.url();
    await page.getByRole("link", { name: "1045", exact: true }).focus();
    await page.keyboard.press("Enter");
    await expect(page.locator("#aux-title")).toHaveText("Order 1045");
    await expect(page.locator("#aux-status")).toHaveText("On hold");
    expect(page.url()).toBe(url);
  });

  test("when narrow, an order link opens the details drawer", async ({ page }) => {
    await page.setViewportSize(NARROW);
    await page.goto(ERP);
    await page.getByRole("link", { name: "1041", exact: true }).click();
    await expect(page.locator("dialog[open] #app-aux")).toBeVisible();
    await expect(page.locator("#aux-title")).toHaveText("Order 1041");
    await expect(details(page)).toHaveAttribute("aria-expanded", "true");
    await page.keyboard.press("Escape");
    await expect(page.getByRole("link", { name: "1041", exact: true })).toBeFocused();
  });

  test("the filter bar's customer combobox filters the table and updates the count", async ({ page }) => {
    await page.goto(ERP);
    const customer = page.getByRole("combobox", { name: "Customer", exact: true });
    await customer.fill("cobol");
    await expect(customer).toHaveAttribute("aria-expanded", "true");
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("Enter");
    await expect(customer).toHaveValue("Cobol Systems BV");
    await page.getByRole("button", { name: "Apply" }).click();
    await expect(page.locator("#order-count")).toHaveText("1 order");
    await expect(page.locator("#orders-table tbody tr:not([hidden])")).toHaveCount(1);
    await page.getByRole("button", { name: "Reset" }).click();
    await expect(page.locator("#order-count")).toHaveText("8 orders");
  });

  test("the app bar search opens an order in the aux sidebar", async ({ page }) => {
    await page.goto(ERP);
    const search = page.getByRole("combobox", { name: "Search customers and orders" });
    await search.fill("1039");
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("Enter");
    await expect(search).toHaveValue("Order 1039");
    await page.keyboard.press("Enter");
    await expect(page.locator("#aux-title")).toHaveText("Order 1039");
  });

  test("the table sorts by a column", async ({ page }) => {
    await page.goto(ERP);
    const total = page.getByRole("columnheader", { name: /Total/ });
    await total.getByRole("button").click();
    await expect(total).toHaveAttribute("aria-sort", "ascending");
    await expect(page.locator("#orders-table tbody tr").first().locator("td").last()).toHaveText("€48.50");
    await total.getByRole("button").click();
    await expect(total).toHaveAttribute("aria-sort", "descending");
    await expect(page.locator("#orders-table tbody tr").first().locator("td").last()).toHaveText("€5,210.75");
  });

  test("every target in the shell is at least 24 by 24 CSS pixels in compact density", async ({ page }) => {
    await page.goto(ERP);
    await page.evaluate(() => (document.documentElement.dataset.density = "compact"));
    const small = await page.evaluate(() =>
      [...document.querySelectorAll("dui-app-shell :is(a[href], button, input, select, summary, [tabindex]:not([tabindex='-1']))")]
        .filter((el) => !(el.localName === "a" && getComputedStyle(el).display === "inline"))
        .filter((el) => el.getClientRects().length > 0)
        .map((el) => (el.matches("input[type='checkbox']") ? el.closest("label") ?? el : el))
        .map((el) => ({ el, r: el.getBoundingClientRect() }))
        .filter(({ r }) => r.width < 24 || r.height < 24)
        .map(({ el, r }) => `${el.localName} "${(el.textContent ?? "").trim().slice(0, 30)}": ${r.width}×${r.height}`),
    );
    expect(small).toEqual([]);
  });
});

test.describe("motion", () => {
  test("drawer and collapse transitions are 0s under data-motion=\"none\"", async ({ page }) => {
    await withoutMotion(page);
    await page.setViewportSize(NARROW);
    await page.goto(ERP);
    await menu(page).click();
    const durations = await page.locator("dialog[open]").evaluate((d) => [getComputedStyle(d).transitionDuration, getComputedStyle(d, "::backdrop").transitionDuration]);
    for (const value of durations) expect(value.split(",").every((v) => parseFloat(v) === 0), value).toBe(true);
    await page.keyboard.press("Escape");
    await page.setViewportSize(WIDE);
    const shell = await page.locator("dui-app-shell").evaluate((s) => getComputedStyle(s).transitionDuration);
    expect(shell.split(",").every((v) => parseFloat(v) === 0), shell).toBe(true);
    const sidebar = await page.locator("#app-nav").evaluate((s) => getComputedStyle(s).transitionDuration);
    expect(sidebar.split(",").every((v) => parseFloat(v) === 0), sidebar).toBe(true);
  });

  test("by default the collapse animates the columns; reduced motion makes it instant", async ({ page }) => {
    await page.setViewportSize(WIDE);
    await page.goto(ERP);
    const duration = () => page.locator("dui-app-shell").evaluate((s) => parseFloat(getComputedStyle(s).transitionDuration));
    expect(await duration()).toBeGreaterThan(0);
    await page.emulateMedia({ reducedMotion: "reduce" });
    expect(await duration()).toBe(0);
  });
});

