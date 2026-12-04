import { expect } from "@playwright/test";
import { settleAnimations } from "./page.js";

/*
 * The one list of ways a page hides content: modal dialogs, non-modal dialogs,
 * popovers and menus, comboboxes, tabs, tooltips, toasts, app-shell drawers and
 * details. A new component that hides content is added here, and every check
 * that walks states (axe, motion) picks it up.
 */

/** @typedef {import("@playwright/test").Page} Page */
/** @typedef {(state: string) => Promise<void>} Check */

/** @param {Page} page @param {Check} check */
async function revealModalDialogs(page, check) {
  for (const opener of await page.locator('button[command="show-modal"]').all()) {
    await opener.click();
    const dialog = page.locator("dialog[open]");
    await expect(dialog).toBeVisible();
    await settleAnimations(page);
    await check(`dialog from "${(await opener.textContent())?.trim()}"`);
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
    await expect(opener).toBeFocused();
    await settleAnimations(page);
  }
}

/** @param {Page} page @param {Check} check */
async function revealNonModalDialogs(page, check) {
  for (const opener of await page.locator("[data-show-dialog]").all()) {
    await opener.click();
    await settleAnimations(page);
    await check("non-modal dialog");
    await page.keyboard.press("Escape");
    await settleAnimations(page);
  }
}

/** @param {Page} page @param {Check} check */
async function revealPopovers(page, check) {
  for (const opener of await page.locator("button[popovertarget]:not([popovertargetaction='hide'])").all()) {
    const id = await opener.getAttribute("popovertarget");
    const popover = page.locator(`[id="${id}"]`);
    await opener.click();
    await expect(popover).toBeVisible();
    await settleAnimations(page);
    await check(`popover #${id}`);
    await popover.evaluate((el) => {
      if (el instanceof HTMLElement) el.hidePopover();
    });
    await expect(popover).toBeHidden();
    await settleAnimations(page);
  }
}

/** @param {Page} page @param {Check} check */
async function revealComboboxes(page, check) {
  for (const combobox of await page.locator("dui-combobox [role='combobox']").all()) {
    await combobox.focus();
    await page.keyboard.press("Alt+ArrowDown");
    if ((await combobox.getAttribute("aria-expanded")) !== "true") continue; // no options yet (loaded by the page)
    await page.keyboard.press("ArrowDown");
    await settleAnimations(page);
    await check(`combobox #${await combobox.getAttribute("id")}`);
    await page.keyboard.press("Escape");
    await expect(combobox).toHaveAttribute("aria-expanded", "false");
  }
}

/** Select every tab once (the selected panel is the only one shown). @param {Page} page @param {Check} check */
async function revealTabs(page, check) {
  for (const tab of await page.getByRole("tab").all()) {
    await tab.click();
    await expect(tab).toHaveAttribute("aria-selected", "true");
    await settleAnimations(page);
    await check("tab");
  }
}

/** @param {Page} page @param {Check} check */
async function revealTooltips(page, check) {
  const triggers = await page.locator("dui-tooltip [aria-describedby]").all();
  if (!triggers.length) return;
  // A tooltip shows on keyboard focus only (:focus-visible). Earlier states were opened with the
  // mouse, so a Tab press first puts the page back in keyboard modality for the script's focus().
  await page.keyboard.press("Tab");
  for (const trigger of triggers) {
    await trigger.focus();
    await expect(page.locator("[role='tooltip']:popover-open")).toHaveCount(1);
    await settleAnimations(page);
    await check("tooltip");
    await trigger.blur();
  }
}

/** Toasts and live regions: fill them, then check. @param {Page} page @param {Check} check */
async function revealToasts(page, check) {
  const fillers = page.locator("[data-toast], [data-announce]");
  if (!(await fillers.count())) return;
  for (const button of await fillers.all()) await button.click();
  await expect(page.locator("dui-toaster > *")).toHaveCount(await page.locator("[data-toast]").count());
  await settleAnimations(page);
  await check("toasts and live regions");
}

/** App shell drawers: on a narrow screen each sidebar toggle opens a modal drawer. @param {Page} page @param {Check} check */
async function revealDrawers(page, check) {
  const sidebarIds = await page.locator("dui-app-shell > :is(nav, aside)[id]").evaluateAll((all) => all.map((el) => el.id));
  const toggles = page.locator(sidebarIds.map((id) => `dui-app-shell button[aria-controls="${id}"]`).join(", ") || "dui-app-shell > nothing");
  if (!(await toggles.count())) return;
  const size = page.viewportSize();
  await page.setViewportSize({ width: 375, height: 812 });
  for (const toggle of await toggles.all()) {
    await expect(toggle).toHaveAttribute("aria-expanded", "false");
    await toggle.click();
    await expect(page.locator("dialog[open]")).toHaveCount(1);
    await settleAnimations(page);
    await check(`${await toggle.getAttribute("aria-controls")} drawer`);
    await page.keyboard.press("Escape");
    await expect(page.locator("dialog[open]")).toHaveCount(0);
    await expect(toggle).toBeFocused();
  }
  if (size) await page.setViewportSize(size);
  // Back at full width, dui-app-shell docks the sidebars a frame or more later (ResizeObserver);
  // wait for that before settling, or a check sees the columns mid-way over main.
  if (size && size.width >= 1024) for (const toggle of await toggles.all()) await expect(toggle).toHaveAttribute("aria-expanded", "true");
}

/** Every details element open at once. Drop name first, or exclusive groups would close all but one. @param {Page} page @param {Check} check */
async function revealDetails(page, check) {
  await page.locator("details").evaluateAll((all) =>
    all.forEach((d) => {
      d.removeAttribute("name");
      d.setAttribute("open", "");
    }),
  );
  await settleAnimations(page);
  await check("every details open");
}

/**
 * Open each hidden state of the loaded page in turn, run `check` while it is
 * open, then close it. Animations are settled before every check and after
 * every close, so `check` reads final colors and geometry.
 * @param {Page} page
 * @param {Check} check
 */
export async function revealEach(page, check) {
  await revealModalDialogs(page, check);
  await revealNonModalDialogs(page, check);
  await revealPopovers(page, check);
  await revealComboboxes(page, check);
  await revealTabs(page, check);
  await revealToasts(page, check);
  await revealDrawers(page, check);
  await revealTooltips(page, check);
  await revealDetails(page, check);
}
