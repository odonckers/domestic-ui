import { test, expect } from "@playwright/test";
import { withoutMotion } from "./helpers.js";

/*
 * Behavior contracts of the web components that the example pages do not
 * exercise: disabled and dynamic items, elements moved in the DOM, script
 * that changes a control's value, and calls made before the first layout.
 * Each fixture is a small page with one element and its module.
 */

/**
 * Load `body` as a page with the stylesheet and the given web components.
 * base.html loads no web component, so each module defines its element once.
 * @param {import("@playwright/test").Page} page
 * @param {string} body
 * @param {string[]} elements tag names, which are also the module names
 */
async function mount(page, body, elements) {
  await withoutMotion(page);
  await page.goto("examples/base.html");
  const scripts = elements.map((tag) => `<script type="module" src="/web-components/${tag}.js"></script>`).join("");
  await page.setContent(
    `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>Fixture</title><link rel="stylesheet" href="/css/domestic.css">${scripts}</head><body><main>${body}</main></body></html>`,
  );
  await page.evaluate((tags) => Promise.all(tags.map((tag) => customElements.whenDefined(tag))), elements);
}

test.describe("dui-menu", () => {
  const MENU = `
    <dui-menu>
      <button type="button" popovertarget="actions">Actions</button>
      <div id="actions" popover data-popover>
        <button type="button">Edit</button>
        <button type="button" disabled>Copy</button>
        <button type="button" aria-disabled="true">Paste</button>
        <a href="#archive">Archive</a>
      </div>
    </dui-menu>
    <p id="archive">Archive</p>`;

  test.beforeEach(async ({ page }) => {
    await mount(page, MENU, ["dui-menu"]);
  });

  test("arrow keys skip a disabled item and keep an aria-disabled one", async ({ page }) => {
    await page.getByRole("button", { name: "Actions" }).focus();
    await page.keyboard.press("ArrowDown");
    await expect(page.getByRole("menuitem", { name: "Edit" })).toBeFocused();
    await page.keyboard.press("ArrowDown");
    await expect(page.getByRole("menuitem", { name: "Paste" })).toBeFocused();
    await page.keyboard.press("ArrowDown");
    await expect(page.getByRole("menuitem", { name: "Archive" })).toBeFocused();
    await page.keyboard.press("ArrowDown");
    await expect(page.getByRole("menuitem", { name: "Edit" })).toBeFocused();
    await page.keyboard.press("ArrowUp");
    await expect(page.getByRole("menuitem", { name: "Archive" })).toBeFocused();
  });

  test("Space activates a link item", async ({ page }) => {
    await page.getByRole("button", { name: "Actions" }).focus();
    await page.keyboard.press("ArrowUp");
    await expect(page.getByRole("menuitem", { name: "Archive" })).toBeFocused();
    await page.keyboard.press("Space");
    await expect(page).toHaveURL(/#archive$/);
    await expect(page.locator("#actions")).toBeHidden();
  });

  test("an item added after the upgrade is a menu item outside the Tab order", async ({ page }) => {
    await page.evaluate(() => {
      const item = document.createElement("button");
      item.type = "button";
      item.textContent = "Delete";
      document.getElementById("actions")?.append(item);
    });
    await page.getByRole("button", { name: "Actions" }).click();
    await expect(page.getByRole("menuitem", { name: "Edit" })).toBeFocused();
    const item = page.getByRole("menuitem", { name: "Delete" });
    await expect(item).toHaveAttribute("tabindex", "-1");
    await page.keyboard.press("End");
    await expect(item).toBeFocused();
  });
});

test.describe("dui-combobox", () => {
  const COMBOBOX = `
    <form>
      <dui-combobox>
        <label for="city">City</label>
        <input id="city" name="city" list="city-options">
        <datalist id="city-options"><option value="Amsterdam"></option><option value="Athens"></option></datalist>
      </dui-combobox>
    </form>
    <section id="elsewhere" aria-label="Elsewhere"></section>`;

  test.beforeEach(async ({ page }) => {
    await mount(page, COMBOBOX, ["dui-combobox"]);
    await page.evaluate(() => {
      const input = document.getElementById("city");
      if (!(input instanceof HTMLInputElement)) throw new Error("no #city input");
      /** @type {string[]} */
      const log = [];
      Object.assign(window, { log });
      for (const type of ["input", "change"]) input.addEventListener(type, () => log.push(`${type}:${input.value}`));
    });
  });

  /** @param {import("@playwright/test").Page} page */
  const log = (page) => page.evaluate(() => window.log);

  test("keeps following the datalist after it is moved", async ({ page }) => {
    await page.evaluate(() => {
      const combobox = document.querySelector("dui-combobox");
      const datalist = document.getElementById("city-options");
      if (!combobox || !(datalist instanceof HTMLDataListElement)) throw new Error("the fixture is missing its combobox or datalist");
      combobox.remove();
      datalist.append(new Option("Berlin"));
      document.getElementById("elsewhere")?.append(combobox);
      datalist.append(new Option("Cairo"));
    });
    await page.getByRole("combobox", { name: "City" }).focus();
    await page.keyboard.press("ArrowDown");
    await expect(page.getByRole("option")).toHaveText(["Amsterdam", "Athens", "Berlin", "Cairo"]);
  });

  test("accepting an option fires input, then change, and closes the list", async ({ page }) => {
    const input = page.getByRole("combobox", { name: "City" });
    await input.focus();
    await page.keyboard.type("Ams");
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("Enter");
    await expect(input).toHaveValue("Amsterdam");
    await expect(input).toHaveAttribute("aria-expanded", "false");
    expect(await log(page)).toEqual(["input:A", "input:Am", "input:Ams", "input:Amsterdam", "change:Amsterdam"]);
  });

  test("Escape on a closed list clears the input and fires input, then change", async ({ page }) => {
    const input = page.getByRole("combobox", { name: "City" });
    await input.focus();
    await page.keyboard.type("At");
    await expect(input).toHaveAttribute("aria-expanded", "true");
    await page.keyboard.press("Escape");
    await expect(input).toHaveAttribute("aria-expanded", "false");
    await page.keyboard.press("Escape");
    await expect(input).toHaveValue("");
    await expect(input).toHaveAttribute("aria-expanded", "false");
    expect(await log(page)).toEqual(["input:A", "input:At", "input:", "change:"]);
  });
});

test.describe("dui-toolbar", () => {
  const TOOLBAR = `
    <button type="button">Before</button>
    <dui-toolbar aria-label="Format">
      <button type="button">Bold</button>
      <button type="button">Italic</button>
      <button type="button">Underline</button>
    </dui-toolbar>
    <button type="button">After</button>`;

  test.beforeEach(async ({ page }) => {
    await mount(page, TOOLBAR, ["dui-toolbar"]);
  });

  test("hiding the control that holds the Tab stop moves the stop", async ({ page }) => {
    await page.getByRole("button", { name: "Bold" }).evaluate((button) => {
      if (!(button instanceof HTMLElement)) throw new Error("not an HTML element");
      button.hidden = true;
    });
    await page.getByRole("button", { name: "Before" }).focus();
    await page.keyboard.press("Tab");
    await expect(page.getByRole("button", { name: "Italic" })).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(page.getByRole("button", { name: "After" })).toBeFocused();
  });

  test("a control added later joins the arrow keys, not the Tab order", async ({ page }) => {
    await page.evaluate(() => {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = "Strike";
      document.querySelector("dui-toolbar")?.append(button);
    });
    await page.getByRole("button", { name: "After" }).focus();
    await page.keyboard.press("Shift+Tab");
    await expect(page.getByRole("button", { name: "Bold" })).toBeFocused();
    await page.keyboard.press("End");
    await expect(page.getByRole("button", { name: "Strike" })).toBeFocused();
  });
});

test.describe("dui-table", () => {
  const TABLE = `
    <dui-table>
      <div role="toolbar" aria-label="Bulk actions">
        <button type="button">Ship</button>
        <button type="button" disabled>Export</button>
      </div>
      <p role="status"></p>
      <table data-table>
        <caption>Orders</caption>
        <thead><tr><td></td><th scope="col">Order</th></tr></thead>
        <tbody>
          <tr><td><input type="checkbox" aria-label="Select order 1"></td><th scope="row">1</th></tr>
          <tr><td><input type="checkbox" aria-label="Select order 2"></td><th scope="row">2</th></tr>
        </tbody>
      </table>
    </dui-table>`;

  test.beforeEach(async ({ page }) => {
    await mount(page, TABLE, ["dui-table"]);
  });

  test("a bulk action the page disabled stays disabled when rows are selected", async ({ page }) => {
    const ship = page.getByRole("button", { name: "Ship" });
    const exportButton = page.getByRole("button", { name: "Export" });
    await expect(ship).toBeDisabled();
    await page.getByRole("checkbox", { name: "Select order 1" }).check();
    await expect(ship).toBeEnabled();
    await expect(exportButton).toBeDisabled();
    await page.getByRole("checkbox", { name: "Select order 1" }).uncheck();
    await page.getByRole("checkbox", { name: "Select order 2" }).check();
    await expect(exportButton).toBeDisabled();
  });

  test("focus moves to select all when a bulk action clears the selection", async ({ page }) => {
    await page.getByRole("button", { name: "Ship" }).evaluate((ship) => {
      ship.addEventListener("click", () => {
        for (const box of document.querySelectorAll("tbody input:checked")) /** @type {HTMLInputElement} */ (box).click();
      });
    });
    await page.getByRole("checkbox", { name: "Select order 1" }).check();
    await page.getByRole("button", { name: "Ship" }).focus();
    await page.keyboard.press("Enter");
    await expect(page.getByRole("button", { name: "Ship" })).toBeDisabled();
    await expect(page.getByRole("checkbox", { name: "Select all rows" })).toBeFocused();
  });

  test("select all fires input and change on each row it changes", async ({ page }) => {
    await page.getByRole("checkbox", { name: "Select order 2" }).check();
    await page.evaluate(() => {
      /** @type {string[]} */
      const log = [];
      Object.assign(window, { log });
      for (const box of document.querySelectorAll("tbody input")) {
        if (!(box instanceof HTMLInputElement)) continue;
        const input = box;
        for (const type of ["input", "change"]) input.addEventListener(type, () => log.push(`${type}:${input.getAttribute("aria-label")}:${input.checked}`));
      }
    });
    await page.getByRole("checkbox", { name: "Select all rows" }).check();
    await expect(page.getByRole("checkbox", { name: "Select order 1" })).toBeChecked();
    expect(await page.evaluate(() => window.log)).toEqual(["input:Select order 1:true", "change:Select order 1:true"]);
    await page.getByRole("checkbox", { name: "Select all rows" }).uncheck();
    expect(await page.evaluate(() => window.log)).toEqual([
      "input:Select order 1:true",
      "change:Select order 1:true",
      "input:Select order 1:false",
      "change:Select order 1:false",
      "input:Select order 2:false",
      "change:Select order 2:false",
    ]);
  });
});

test.describe("dui-app-shell", () => {
  const SHELL = `
    <div id="host" hidden>
      <dui-app-shell data-app-shell>
        <header><button type="button" aria-controls="side" aria-expanded="true" hidden>Menu</button></header>
        <nav id="side" aria-label="Sections"><a href="#one">One</a></nav>
        <main><h1>Page</h1></main>
      </dui-app-shell>
    </div>`;

  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await mount(page, SHELL, ["dui-app-shell"]);
  });

  /**
   * Call the method while the shell has no box yet, then show the shell.
   * @param {import("@playwright/test").Page} page @param {"show" | "hide"} method
   * @returns {Promise<boolean>} whether a drawer was open right after the call
   */
  const callBeforeLayout = (page, method) =>
    page.evaluate((name) => {
      const shell = document.querySelector("dui-app-shell");
      const host = document.getElementById("host");
      if (!shell || !host) throw new Error("the fixture is missing its shell or host");
      shell[name]("start");
      const drawerOpen = Boolean(document.querySelector("dialog[open]"));
      host.hidden = false;
      return drawerOpen;
    }, method);

  test("show() before the first layout opens no drawer on a wide shell", async ({ page }) => {
    expect(await callBeforeLayout(page, "show")).toBe(false);
    await expect(page.getByRole("navigation", { name: "Sections" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Menu" })).toHaveAttribute("aria-expanded", "true");
    await expect(page.getByRole("dialog")).toHaveCount(0);
    expect(await page.evaluate(() => document.querySelector("dui-app-shell")?.isDrawer("start"))).toBe(false);
  });

  test("hide() before the first layout collapses the sidebar once it is measured", async ({ page }) => {
    expect(await callBeforeLayout(page, "hide")).toBe(false);
    await expect(page.getByRole("button", { name: "Menu" })).toHaveAttribute("aria-expanded", "false");
    await expect(page.locator("#side")).toBeHidden();
    await expect(page.getByRole("dialog")).toHaveCount(0);
  });
});

test.describe("dui-toaster", () => {
  test("a moved toaster dismisses a toast with one event", async ({ page }) => {
    await mount(page, `<dui-toaster></dui-toaster><section id="elsewhere" aria-label="Elsewhere"></section>`, ["dui-toaster"]);
    await page.evaluate(() => {
      const toaster = document.querySelector("dui-toaster");
      if (!toaster) throw new Error("no dui-toaster");
      document.getElementById("elsewhere")?.append(toaster);
      toaster.show("Saved");
      let count = 0;
      Object.assign(window, { dismissals: () => count });
      toaster.addEventListener("dui-toaster-dismiss", (/** @type {Event} */ event) => {
        count += 1;
        event.preventDefault();
      });
    });
    await page.getByRole("button", { name: "Dismiss" }).click();
    expect(await page.evaluate(() => window.dismissals())).toBe(1);
  });

  test("dismiss-label names the button, and a toast's own last button is its dismiss button", async ({ page }) => {
    const own = `<div data-alert="info"><p id="own">Welcome back.</p><button type="button" aria-describedby="own">Close</button></div>`;
    await mount(page, `<dui-toaster dismiss-label="Fermer">${own}</dui-toaster>`, ["dui-toaster"]);
    const toaster = page.locator("dui-toaster");
    await expect(toaster.getByRole("button")).toHaveCount(1);
    await page.evaluate(() => document.querySelector("dui-toaster")?.show("Saved"));
    await expect(toaster.getByRole("button", { name: "Fermer" })).toHaveCount(1);
    await toaster.getByRole("button", { name: "Close" }).click();
    await expect(toaster.locator("> *")).toHaveCount(1);
  });
});

test.describe("dui-tooltip", () => {
  const TOOLTIP = `
    <button type="button" id="before">Before</button>
    <dui-tooltip>
      <button type="button" aria-describedby="tip">Details</button>
      <span id="tip" popover="hint" role="tooltip">More details</span>
    </dui-tooltip>`;

  test("keyboard focus and mouse hover show the tip", async ({ page }) => {
    await mount(page, TOOLTIP, ["dui-tooltip"]);
    const tip = page.locator("#tip");
    await page.locator("#before").focus();
    await page.keyboard.press("Tab");
    await expect(tip).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(tip).toBeHidden();
    await page.locator("#before").focus();
    await page.getByRole("button", { name: "Details" }).hover();
    await expect(tip).toBeVisible();
  });

  test.describe("on a touch screen", () => {
    test.use({ hasTouch: true });

    test("a tap shows nothing", async ({ page }) => {
      await mount(page, TOOLTIP, ["dui-tooltip"]);
      const trigger = page.getByRole("button", { name: "Details" });
      await trigger.tap();
      await expect(trigger).toBeFocused();
      expect(await page.locator("#tip").evaluate((tip) => tip.matches(":popover-open"))).toBe(false);
    });
  });
});
