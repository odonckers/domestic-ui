// @ts-check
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
