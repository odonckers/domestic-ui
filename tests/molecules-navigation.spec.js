import { test, expect } from "@playwright/test";
import { withoutMotion } from "./helpers.js";
import { box, withInPage } from "./support/page.js";

/** @typedef {import("@playwright/test").Page} Page */

/*
 * Molecule behavior, navigation: nav list, breadcrumb, tabs, menu button, toolbar, pagination and search, checked against the APG patterns.
 */

test.describe("nav list", () => {
  test.beforeEach(async ({ page }) => {
    await withInPage(page);
    await page.goto("examples/molecules/nav.html");
  });

  test("a data-button link inside a horizontal or vertical nav keeps the button's look", async ({ page }) => {
    const styles = await page.evaluate(() => {
      /** @param {Element} el */
      const pick = (el) => {
        const cs = getComputedStyle(el);
        return { color: cs.color, background: cs.backgroundColor, padding: cs.paddingInlineStart, decoration: cs.textDecorationLine };
      };
      const make = () => Object.assign(document.createElement("a"), { href: "#", textContent: "Sign up" });
      const outside = make();
      outside.setAttribute("data-button", "primary small");
      dui.query("main").append(outside);
      const vertical = make();
      vertical.setAttribute("data-button", "primary small");
      const li = document.createElement("li");
      li.append(vertical);
      dui.query('nav[aria-label="Sidebar example"] ul').append(li);
      const horizontal = dui.query('nav[aria-label="Top bar example"] a[data-button]');
      return { outside: pick(outside), vertical: pick(vertical), horizontal: pick(horizontal) };
    });
    expect(styles.horizontal).toEqual(styles.outside);
    expect(styles.vertical).toEqual(styles.outside);
  });

  test("aria-current marks the current page; Enter and Space toggle groups", async ({ page }) => {
    const sidebar = page.getByRole("navigation", { name: "Sidebar example" });
    await expect(sidebar.getByRole("link", { name: "Active" })).toHaveAttribute("aria-current", "page");
    await expect(sidebar.locator("[aria-current]")).toHaveCount(1);

    const settings = sidebar.locator("details", { has: page.locator("summary", { hasText: "Settings" }) });
    await expect(settings).not.toHaveAttribute("open");
    await settings.locator("summary").focus();
    await page.keyboard.press("Enter");
    await expect(settings).toHaveAttribute("open");
    await expect(sidebar.getByRole("link", { name: "Billing" })).toBeVisible();
    await page.keyboard.press("Space");
    await expect(settings).not.toHaveAttribute("open");
    await expect(sidebar.getByRole("link", { name: "Billing" })).toBeHidden();
  });

  test("Tab moves through links and summaries, not arrow keys (not a menu)", async ({ page }) => {
    const sidebar = page.getByRole("navigation", { name: "Sidebar example" });
    await sidebar.getByRole("link", { name: "Overview" }).focus();
    await page.keyboard.press("Tab");
    await expect(sidebar.locator("summary", { hasText: "Projects" })).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(sidebar.getByRole("link", { name: "Active" })).toBeFocused();
    await expect(page.getByRole("menu")).toHaveCount(0);
  });

  // https://w3c.github.io/aria/#aria-current: any value but "false" (or empty) means current.
  test("a horizontal top-level link with aria-current=\"true\" (current section) is marked like \"page\"", async ({ page }) => {
    const bar = page.getByRole("navigation", { name: "Top bar example" });
    const styles = await bar.evaluate((nav) => {
      const list = dui.query(":scope > ul", nav, HTMLElement);
      /** @param {string | null} value */
      const add = (value) => {
        const li = document.createElement("li");
        const a = document.createElement("a");
        a.href = "#horizontal-title";
        a.textContent = `Section ${value}`;
        if (value !== null) a.setAttribute("aria-current", value);
        li.append(a);
        list.append(li);
        const cs = getComputedStyle(a);
        return [cs.borderBottomColor, cs.backgroundColor, cs.fontWeight].join(" | ");
      };
      return { page: add("page"), true: add("true"), location: add("location"), false: add("false"), empty: add(""), none: add(null) };
    });
    expect(styles.true).toBe(styles.page);
    expect(styles.location).toBe(styles.page);
    expect(styles.false).toBe(styles.none);
    expect(styles.empty).toBe(styles.none);
    expect(styles.none).not.toBe(styles.page);
  });

  test("horizontal groups open as dropdowns, one at a time", async ({ page }) => {
    const bar = page.getByRole("navigation", { name: "Top bar example" });
    const products = bar.locator("details", { hasText: "Products" });
    const company = bar.locator("details", { hasText: "Company" });
    await products.locator("summary").click();
    await expect(bar.getByRole("link", { name: "Icons" })).toBeVisible();
    const position = await products.locator("ul").evaluate((el) => getComputedStyle(el).position);
    expect(position).toBe("absolute");
    await company.locator("summary").click();
    await expect(company).toHaveAttribute("open");
    await expect(products).not.toHaveAttribute("open");
  });
});

test.describe("breadcrumb", () => {
  test("ordered list in a named landmark; separators are not read; last item is current", async ({ page }) => {
    await page.goto("examples/molecules/breadcrumb.html");
    const trail = page.getByRole("navigation", { name: "Breadcrumb", exact: true });
    await expect(trail).toMatchAriaSnapshot(`
      - navigation "Breadcrumb":
        - list:
          - listitem:
            - link "Home"
          - listitem:
            - link "Molecules"
          - listitem:
            - link "Breadcrumb"
    `);
    expect(await trail.evaluate((el) => el.querySelector("ol") !== null)).toBe(true);
    await expect(trail.getByRole("link").last()).toHaveAttribute("aria-current", "page");
    // The separator is drawn, but has empty alternative text.
    const separator = await trail.locator("li").nth(1).evaluate((el) => getComputedStyle(el, "::before").content);
    expect(separator).toContain("/");
  });
});

test.describe("tabs", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("examples/molecules/tabs.html");
  });

  /** @param {Page} page */
  const settings = (page) => page.getByRole("tablist", { name: "Account settings" });

  test("roles, states and relationships follow the APG", async ({ page }) => {
    const list = settings(page);
    await expect(list.getByRole("tab")).toHaveCount(3);
    const profile = list.getByRole("tab", { name: "Profile", selected: true });
    await expect(profile).toBeVisible();
    await expect(list.getByRole("tab", { selected: false })).toHaveCount(2);
    const panelId = await profile.getAttribute("aria-controls");
    const panel = page.locator(`[id="${panelId}"]`);
    await expect(panel).toHaveAttribute("role", "tabpanel");
    await expect(panel).toHaveAccessibleName("Profile");
    await expect(panel).toBeVisible();
    await expect(page.locator("#tab-security")).toBeHidden();
    await expect(page.locator("#tab-notifications")).toBeHidden();
  });

  test("only the selected tab is in the tab order; Tab moves on to the panel", async ({ page }) => {
    const list = settings(page);
    await expect(list.locator('[role="tab"][tabindex="0"]')).toHaveCount(1);
    await page.getByRole("link", { name: "APG Tabs", exact: true }).focus();
    await page.keyboard.press("Tab");
    await expect(list.getByRole("tab", { name: "Profile" })).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(page.locator("#tab-profile")).toBeFocused(); // no focusable content: the panel itself
  });

  test("arrow keys move focus and selection, wrapping; Home and End", async ({ page }) => {
    const list = settings(page);
    /** @param {string} name */
    const tab = (name) => list.getByRole("tab", { name });
    await tab("Profile").focus();
    await page.keyboard.press("ArrowRight");
    await expect(tab("Security")).toBeFocused();
    await expect(tab("Security")).toHaveAttribute("aria-selected", "true");
    await expect(page.locator("#tab-security")).toBeVisible();
    await expect(page.locator("#tab-profile")).toBeHidden();
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("ArrowRight");
    await expect(tab("Profile")).toBeFocused(); // wrapped
    await page.keyboard.press("ArrowLeft");
    await expect(tab("Notifications")).toBeFocused(); // wrapped back
    await expect(tab("Notifications")).toHaveAttribute("aria-selected", "true");
    await page.keyboard.press("Home");
    await expect(tab("Profile")).toBeFocused();
    await page.keyboard.press("End");
    await expect(tab("Notifications")).toBeFocused();
    await expect(list.locator('[role="tab"][tabindex="0"]')).toHaveCount(1);
    await expect(list.getByRole("tab", { selected: true })).toHaveCount(1);
  });

  test("a panel with focusable content is reached through that content", async ({ page }) => {
    const list = settings(page);
    await list.getByRole("tab", { name: "Security" }).click();
    await expect(list.getByRole("tab", { name: "Security" })).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(page.getByRole("textbox", { name: "Recovery code" })).toBeFocused();
    await expect(page.locator("#tab-security")).not.toHaveAttribute("tabindex");
  });

  test("clicking a tab selects it without changing the URL", async ({ page }) => {
    const url = page.url();
    await settings(page).getByRole("tab", { name: "Notifications" }).click();
    await expect(settings(page).getByRole("tab", { name: "Notifications", selected: true })).toBeVisible();
    expect(page.url()).toBe(url);
  });

  test("manual activation: arrows move focus only; Enter and Space select", async ({ page }) => {
    const list = page.getByRole("tablist", { name: "Report period" });
    /** @param {string} name */
    const tab = (name) => list.getByRole("tab", { name });
    await expect(tab("Month")).toHaveAttribute("aria-selected", "true"); // from aria-current="true" in the markup
    await expect(tab("Month")).not.toHaveAttribute("aria-current");
    await tab("Month").focus();
    await page.keyboard.press("ArrowRight");
    await expect(tab("Year")).toBeFocused();
    await expect(tab("Year")).toHaveAttribute("aria-selected", "false");
    await expect(page.locator("#tab-month")).toBeVisible();
    await page.keyboard.press("Enter");
    await expect(tab("Year")).toHaveAttribute("aria-selected", "true");
    await expect(page.locator("#tab-year")).toBeVisible();
    await page.keyboard.press("Home");
    await page.keyboard.press("Space");
    await expect(tab("Week")).toHaveAttribute("aria-selected", "true");
  });

  test("right-to-left: Left Arrow moves to the next tab", async ({ page }) => {
    const list = page.getByRole("tablist", { name: "الإعدادات" });
    const tabs = list.getByRole("tab");
    await tabs.first().focus();
    await page.keyboard.press("ArrowLeft");
    await expect(tabs.nth(1)).toBeFocused();
    await expect(tabs.nth(1)).toHaveAttribute("aria-selected", "true");
    await page.keyboard.press("ArrowRight");
    await expect(tabs.first()).toBeFocused();
  });

  test("the URL fragment selects a tab on load and on hashchange", async ({ page }) => {
    await page.goto("examples/molecules/tabs.html#tab-notifications");
    await expect(settings(page).getByRole("tab", { name: "Notifications", selected: true })).toBeVisible();
    await page.evaluate(() => (location.hash = "#tab-security"));
    await expect(settings(page).getByRole("tab", { name: "Security", selected: true })).toBeVisible();
  });

  test("dui-tabs-change fires with the tab and panel", async ({ page }) => {
    const detail = page.evaluate(
      () =>
        new Promise((resolve) =>
          document.addEventListener("dui-tabs-change", (e) => {
            if (e instanceof CustomEvent) resolve({ tab: e.detail.tab.textContent, panel: e.detail.panel.id });
          }, { once: true }),
        ),
    );
    await settings(page).getByRole("tab", { name: "Security" }).click();
    expect(await detail).toEqual({ tab: "Security", panel: "tab-security" });
  });
});

test.describe("menu button", () => {
  test.beforeEach(async ({ page }) => {
    await withoutMotion(page);
    await page.goto("examples/molecules/menu-button.html");
  });

  /** @param {Page} page */
  const parts = (page) => ({
    button: page.getByRole("button", { name: "Actions" }),
    menu: page.getByRole("menu", { name: "Actions" }),
    item: (/** @type {string} */ name) => page.getByRole("menuitem", { name }),
  });

  test("button and menu expose the APG roles and states", async ({ page }) => {
    const { button, menu } = parts(page);
    await expect(button).toHaveAttribute("aria-haspopup", "menu");
    await expect(page.getByRole("button", { name: "Actions", expanded: false })).toBeVisible();
    await button.click();
    await expect(menu).toBeVisible();
    await expect(page.getByRole("button", { name: "Actions", expanded: true })).toBeVisible();
    await expect(menu.getByRole("menuitem")).toHaveCount(4);
    await expect(menu.getByRole("separator")).toHaveCount(1);
  });

  for (const key of ["Enter", "Space", "ArrowDown"]) {
    test(`${key} on the button opens the menu and focuses the first item`, async ({ page }) => {
      const { button, menu, item } = parts(page);
      await button.focus();
      await page.keyboard.press(key);
      await expect(menu).toBeVisible();
      await expect(item("Edit")).toBeFocused();
    });
  }

  test("Up Arrow on the button opens the menu and focuses the last item", async ({ page }) => {
    const { button, item } = parts(page);
    await button.focus();
    await page.keyboard.press("ArrowUp");
    await expect(item("Delete")).toBeFocused();
  });

  test("arrows wrap, Home and End jump, a letter jumps to the next match", async ({ page }) => {
    const { button, item } = parts(page);
    await button.focus();
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("ArrowDown");
    await expect(item("Duplicate")).toBeFocused();
    await page.keyboard.press("ArrowUp");
    await page.keyboard.press("ArrowUp");
    await expect(item("Delete")).toBeFocused(); // wrapped
    await page.keyboard.press("ArrowDown");
    await expect(item("Edit")).toBeFocused(); // wrapped
    await page.keyboard.press("End");
    await expect(item("Delete")).toBeFocused();
    await page.keyboard.press("Home");
    await expect(item("Edit")).toBeFocused();
    await page.keyboard.press("d");
    await expect(item("Duplicate")).toBeFocused();
    await page.keyboard.press("d");
    await expect(item("Delete")).toBeFocused();
    // Items are not Tab stops.
    await expect(page.locator('[role="menuitem"][tabindex="-1"]')).toHaveCount(4);
  });

  test("Esc closes the menu and returns focus to the button", async ({ page }) => {
    const { button, menu } = parts(page);
    await button.focus();
    await page.keyboard.press("Enter");
    await expect(menu).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(menu).toBeHidden();
    await expect(button).toBeFocused();
    await expect(button).toHaveAttribute("aria-expanded", "false");
  });

  test("Tab closes the menu and moves focus on", async ({ page }) => {
    const { button, menu } = parts(page);
    await button.focus();
    await page.keyboard.press("Enter");
    await expect(page.getByRole("menuitem", { name: "Edit" })).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(menu).toBeHidden();
    expect(await page.evaluate(() => document.activeElement?.closest("[role='menu']") ?? null)).toBeNull();
    await expect(button).toHaveAttribute("aria-expanded", "false");
  });

  test("activating an item runs it, closes the menu and returns focus", async ({ page }) => {
    const { button, menu } = parts(page);
    await button.focus();
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("Enter");
    await expect(menu).toBeHidden();
    await expect(button).toBeFocused();
    await expect(page.getByRole("status")).toHaveText("Duplicate chosen.");
  });

  test("a popover of links has no menu roles", async ({ page }) => {
    await page.getByRole("button", { name: "Account" }).click();
    await expect(page.getByRole("link", { name: "Billing" })).toBeVisible();
    await expect(page.locator("#account-links")).not.toHaveAttribute("role");
    await expect(page.getByRole("menuitem")).toHaveCount(0);
  });
});

test.describe("toolbar", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("examples/molecules/toolbar.html");
  });

  test("one Tab stop, roving tabindex, arrows wrap, Home and End", async ({ page }) => {
    const toolbar = page.getByRole("toolbar", { name: "Text formatting" });
    /** @param {string} name */
    const button = (name) => toolbar.getByRole("button", { name });
    await expect(toolbar.locator('[tabindex="0"]')).toHaveCount(1);
    await page.getByRole("link", { name: "APG Toolbar", exact: true }).focus();
    await page.keyboard.press("Tab");
    await expect(button("Bold")).toBeFocused();
    await page.keyboard.press("ArrowRight");
    await expect(button("Italic")).toBeFocused();
    await page.keyboard.press("End");
    await expect(button("Clear formatting")).toBeFocused();
    await page.keyboard.press("ArrowRight");
    await expect(button("Bold")).toBeFocused(); // wrapped
    await page.keyboard.press("ArrowLeft");
    await expect(button("Clear formatting")).toBeFocused(); // wrapped
    await page.keyboard.press("Home");
    await expect(button("Bold")).toBeFocused();
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("ArrowRight");
    await expect(button("Underline")).toBeFocused();
    // Tab leaves the toolbar (for the next toolbar's one tab stop); Shift+Tab comes back to the last focused control.
    await page.keyboard.press("Tab");
    await expect(page.getByRole("toolbar", { name: "Drawing tools" }).locator('[tabindex="0"]')).toBeFocused();
    await page.keyboard.press("Shift+Tab");
    await expect(button("Underline")).toBeFocused();
    await expect(toolbar.locator('[tabindex="0"]')).toHaveCount(1);
  });

  test("vertical toolbars use Up and Down", async ({ page }) => {
    const toolbar = page.getByRole("toolbar", { name: "Drawing tools" });
    await expect(toolbar).toHaveAttribute("aria-orientation", "vertical");
    await toolbar.getByRole("button", { name: "Select" }).focus();
    await page.keyboard.press("ArrowDown");
    await expect(toolbar.getByRole("button", { name: "Pen" })).toBeFocused();
    await page.keyboard.press("ArrowRight");
    await expect(toolbar.getByRole("button", { name: "Pen" })).toBeFocused();
    await page.keyboard.press("ArrowUp");
    await page.keyboard.press("ArrowUp");
    await expect(toolbar.getByRole("button", { name: "Eraser" })).toBeFocused();
  });

  test("toggle buttons expose aria-pressed", async ({ page }) => {
    const toolbar = page.getByRole("toolbar", { name: "Text formatting" });
    await expect(toolbar.getByRole("button", { name: "Bold", pressed: true })).toBeVisible();
    await toolbar.getByRole("button", { name: "Italic" }).focus();
    await page.keyboard.press("Space");
    await expect(toolbar.getByRole("button", { name: "Italic", pressed: true })).toBeVisible();
    // Pressed differs from not pressed by more than color: a doubled border.
    /** @param {string} name */
    const shadow = (name) => toolbar.getByRole("button", { name }).evaluate((el) => getComputedStyle(el).boxShadow);
    expect(await shadow("Bold")).not.toBe(await shadow("Underline"));
  });
});

test.describe("pagination", () => {
  test("named links, current page, and a disabled end that is not a link", async ({ page }) => {
    await page.goto("examples/molecules/pagination.html");
    const middle = page.getByRole("navigation", { name: "Pagination", exact: true });
    await expect(middle.getByRole("link", { name: "Page 5" })).toHaveAttribute("aria-current", "page");
    await expect(middle.getByRole("link", { name: "Previous page" })).toHaveAttribute("rel", "prev");
    await expect(middle.getByRole("link", { name: "Next page" })).toHaveAttribute("rel", "next");
    await expect(middle.getByRole("link")).toHaveCount(7);

    const first = page.getByRole("navigation", { name: "Pagination, search results" });
    await expect(first.getByRole("link", { name: "Previous page" })).toHaveCount(0);
    await expect(first.getByText("Previous")).toBeVisible();
    await first.locator("a:not([href])").focus();
    await expect(first.locator("a:not([href])")).not.toBeFocused();
    await expect(first.getByRole("link", { name: "Page 1" })).toHaveAttribute("aria-current", "page");
  });

  test("every page link is at least the 36px control size", async ({ page }) => {
    await page.goto("examples/molecules/pagination.html");
    await expect(page.locator("[data-pagination] a")).not.toHaveCount(0);
    for (const link of await page.locator("[data-pagination] a").all()) {
      const size = await box(link);
      expect(size.width).toBeGreaterThanOrEqual(36);
      expect(size.height).toBeGreaterThanOrEqual(36);
    }
  });
});

test.describe("search", () => {
  test("search landmark with a labelled searchbox that submits on Enter", async ({ page }) => {
    await page.goto("examples/molecules/search.html");
    const guides = page.getByRole("search", { name: "Guides" });
    const searchbox = guides.getByRole("searchbox", { name: "Search the guides" });
    await expect(searchbox).toHaveAccessibleDescription('Try "tokens" or "dialog".');
    await expect(page.getByRole("search", { name: "Site" }).getByRole("searchbox", { name: "Search this site" })).toBeVisible();
    // Field and button share a row.
    const [field, button] = await Promise.all([box(searchbox), box(guides.getByRole("button", { name: "Search" }))]);
    expect(Math.abs(field.y + field.height - (button.y + button.height))).toBeLessThan(2);
    await searchbox.fill("tokens");
    await searchbox.press("Enter");
    await expect(page).toHaveURL(/search\.html\?q=tokens$/);
  });
});
