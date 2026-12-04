import { test, expect } from "@playwright/test";
import { withoutMotion } from "./helpers.js";
import { axe, box, withInPage } from "./support/page.js";

/*
 * Molecule behavior, content and feedback: card, alerts and toasts, and the no-JavaScript fallbacks. Axe runs on every page and revealed state in a11y.spec.js.
 */

test.describe("card", () => {
  test.beforeEach(async ({ page }) => {
    await withInPage(page);
    await page.goto("examples/molecules/card.html");
  });

  test("the whole card follows its heading link, whose name is only the heading", async ({ page }) => {
    const card = page.locator("article", { has: page.getByRole("heading", { name: "Theming guide" }) });
    await card.scrollIntoViewIfNeeded();
    await expect(card.getByRole("link", { name: "Theming guide" })).toHaveAccessibleName("Theming guide");
    // A click on the card body, away from the heading, hits the link's overlay.
    const body = await box(card.locator(":scope > p"));
    const hit = await page.evaluate(({ x, y }) => document.elementFromPoint(x, y)?.closest("a")?.textContent, {
      x: body.x + 10,
      y: body.y + 5,
    });
    expect(hit).toBe("Theming guide");
  });

  test("secondary actions stay clickable and focusable above the overlay", async ({ page }) => {
    const action = page.getByRole("link", { name: "View tokens" });
    await action.scrollIntoViewIfNeeded();
    const target = await box(action);
    const hit = await page.evaluate(({ x, y }) => document.elementFromPoint(x, y)?.closest("a")?.textContent, {
      x: target.x + target.width / 2,
      y: target.y + target.height / 2,
    });
    expect(hit).toBe("View tokens");
    await page.getByRole("link", { name: "Theming guide" }).focus();
    await page.keyboard.press("Tab");
    await expect(action).toBeFocused();
  });

  test("the focus ring moves to the whole card", async ({ page }) => {
    const link = page.getByRole("link", { name: "Theming guide" });
    await page.getByRole("link", { name: "Choose Starter" }).focus();
    await page.keyboard.press("Tab");
    await expect(link).toBeFocused();
    const ring = await link.evaluate((el) => {
      const after = getComputedStyle(el, "::after");
      const card = dui.closest(el, "article").getBoundingClientRect();
      return { style: after.outlineStyle, width: Number.parseFloat(after.outlineWidth), position: after.position, cardWidth: card.width };
    });
    expect(ring.style).toBe("solid");
    expect(ring.width).toBeGreaterThanOrEqual(2);
    expect(ring.position).toBe("absolute");
  });
});

test.describe("alerts and toasts", () => {
  test.beforeEach(async ({ page }) => {
    await withoutMotion(page);
    await page.goto("examples/molecules/alerts.html");
  });

  test("tone is written as a word and drawn as an icon, not color alone", async ({ page }) => {
    for (const [tone, word] of [["info", "Info:"], ["success", "Success:"], ["warning", "Warning:"], ["danger", "Error:"]]) {
      const alert = page.locator(`main [data-alert="${tone}"]`);
      await expect(alert.locator("strong").first()).toHaveText(word);
      const icon = await alert.evaluate((el) => getComputedStyle(el, "::before").content);
      expect(icon).not.toBe("none");
    }
  });

  test("live regions exist before their text changes", async ({ page }) => {
    await expect(page.locator("#live-status")).toHaveAttribute("role", "status");
    await expect(page.locator("#live-status")).toBeEmpty();
    await expect(page.locator("#live-alert")).toBeEmpty();
    await expect(page.locator("dui-toaster")).toHaveAttribute("role", "status");
    await expect(page.locator("dui-toaster")).toBeEmpty();
    await page.getByRole("button", { name: "Save settings" }).click();
    await expect(page.locator("#live-status")).toHaveText("Settings saved.");
    await page.getByRole("button", { name: "Send without a subject" }).click();
    await expect(page.getByRole("alert")).toHaveText("Error: add a subject before sending.");
  });

  test("toasts appear in the status region, never take focus, and do not dismiss themselves", async ({ page }) => {
    await page.clock.install();
    const copy = page.getByRole("button", { name: "Copy link" });
    await copy.click();
    const toaster = page.locator("dui-toaster");
    await expect(toaster.locator("[data-alert='success']")).toHaveText(/Success: Link copied\./);
    await expect(copy).toBeFocused();
    await expect(toaster.getByRole("button", { name: "Dismiss" })).toHaveAccessibleDescription("Success: Link copied.");
    await page.clock.runFor(10_000);
    await expect(toaster.locator("> *")).toHaveCount(1);
  });

  test("Dismiss removes a toast and moves focus to the next one, then back", async ({ page }) => {
    const toaster = page.locator("dui-toaster");
    for (const name of ["Copy link", "Start export", "Sync now"]) await page.getByRole("button", { name }).click();
    await expect(toaster.locator("> *")).toHaveCount(3);
    const dismiss = toaster.getByRole("button", { name: "Dismiss" });
    await dismiss.first().focus();
    await page.keyboard.press("Enter");
    await expect(toaster.locator("> *")).toHaveCount(2);
    await expect(dismiss.first()).toBeFocused();
    await page.keyboard.press("Enter");
    await page.keyboard.press("Enter");
    await expect(toaster.locator("> *")).toHaveCount(0);
    // Focus goes back to where it was before entering the toast region.
    await expect(page.getByRole("button", { name: "Sync now" })).toBeFocused();
  });

  test("server-rendered toasts get a Dismiss button when the component loads", async ({ page }) => {
    await page.evaluate(async () => {
      const region = document.createElement("dui-toaster");
      region.dataset.alert = "toasts";
      region.innerHTML = '<div data-alert="info"><p><strong>Info:</strong> Welcome back.</p></div>';
      document.body.append(region);
    });
    const region = page.locator("dui-toaster").last();
    await expect(region.getByRole("button", { name: "Dismiss" })).toHaveAccessibleDescription("Info: Welcome back.");
    await expect(region).toHaveAttribute("role", "status");
  });
});

test.describe("without JavaScript", () => {
  test.use({ javaScriptEnabled: false });

  test("tabs fall back to headed sections and working in-page links", async ({ page }) => {
    await page.goto("examples/molecules/tabs.html");
    await expect(page.getByRole("tab")).toHaveCount(0);
    for (const name of ["Profile", "Security", "Notifications"]) {
      await expect(page.getByRole("heading", { name, level: 3 })).toBeVisible();
    }
    const contents = page.getByRole("navigation", { name: "Account settings" });
    await expect(contents.getByRole("link")).toHaveCount(3);
    await contents.getByRole("link", { name: "Notifications" }).click();
    await expect(page).toHaveURL(/#tab-notifications$/);
    await expect(page.locator("#tab-notifications")).toBeInViewport();
  });

  test("tabs fallback marks the initial tab with aria-current, not aria-selected", async ({ page }) => {
    await page.goto("examples/molecules/tabs.html");
    const period = page.getByRole("navigation", { name: "Report period" });
    await expect(period.getByRole("link", { name: "Month" })).toHaveAttribute("aria-current", "true");
    await expect(page.locator("dui-tabs [aria-selected]")).toHaveCount(0);
  });

  test("toolbar buttons are each reachable with Tab", async ({ page }) => {
    await page.goto("examples/molecules/toolbar.html");
    const toolbar = page.getByRole("toolbar", { name: "Text formatting" });
    const buttons = toolbar.getByRole("button");
    await buttons.first().focus();
    for (let i = 1; i < (await buttons.count()); i++) {
      await page.keyboard.press("Tab");
      await expect(buttons.nth(i)).toBeFocused();
    }
  });

  test("menu button still opens its popover of plain buttons", async ({ page }) => {
    await page.goto("examples/molecules/menu-button.html");
    await page.getByRole("button", { name: "Actions" }).click();
    await expect(page.locator("#row-actions")).toBeVisible();
    await expect(page.getByRole("menu")).toHaveCount(0);
    await page.keyboard.press("Tab");
    await expect(page.getByRole("button", { name: "Edit" })).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(page.getByRole("button", { name: "Duplicate" })).toBeFocused();
  });

  test("tooltip text is still the trigger's description", async ({ page }) => {
    await page.goto("examples/molecules/popover.html");
    await expect(page.getByRole("button", { name: "Save", exact: true })).toHaveAccessibleDescription("Shortcut: Ctrl+S");
  });
});

test("tabs markup before the upgrade has no axe violations", async ({ page }) => {
  // Block the module so <dui-tabs> is never defined; axe still needs page script, so JavaScript stays on.
  await page.route("**/web-components/dui-tabs.js", (route) => route.abort());
  await page.goto("examples/molecules/tabs.html");
  await expect(page.getByRole("tab")).toHaveCount(0);
  expect(await page.evaluate(() => customElements.get("dui-tabs"))).toBeUndefined();
  const { violations } = await axe(page);
  expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`)).toEqual([]);
});
