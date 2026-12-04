import { test, expect } from "@playwright/test";
import { withoutMotion } from "./helpers.js";
import { box, settleAnimations, withInPage } from "./support/page.js";

/*
 * Molecule behavior, overlays: disclosure and accordion, the search dialog, dialog and drawer, popover and tooltip. Keyboard interaction is checked against the APG patterns and states through the accessibility APIs Playwright exposes.
 */

/**
 * Delete every CSS rule of a given type (and every rule whose text matches) from
 * the page's style sheets, including imported and layered ones. Used to test the
 * fallback path of a feature in engines that do support it.
 * @param {import("@playwright/test").Page} page
 * @param {string} pattern matched against each rule's cssText
 */
const deleteRules = (page, pattern) =>
  page.evaluate((source) => {
    const re = new RegExp(source);
    let removed = 0;
    /** @param {CSSStyleSheet | CSSGroupingRule | CSSLayerBlockRule} parent */
    const walk = (parent) => {
      const rules = parent.cssRules;
      for (let i = rules.length - 1; i >= 0; i--) {
        const rule = rules[i];
        if (rule instanceof CSSImportRule && rule.styleSheet) walk(rule.styleSheet);
        else if (re.test(rule.cssText.split("{")[0])) {
          parent.deleteRule(i);
          removed++;
        } else if ("cssRules" in rule) walk(/** @type {CSSGroupingRule} */ (rule));
      }
    };
    for (const sheet of document.styleSheets) walk(sheet);
    return removed;
  }, pattern);

/**
 * Chromium only: read a property from the accessibility tree through the
 * Chrome DevTools Protocol (the same approach as the field test in atoms.spec.js).
 * @param {import("@playwright/test").Page} page
 * @param {string} selector
 */
const axNode = async (page, selector) => {
  const cdp = await page.context().newCDPSession(page);
  const { root } = await cdp.send("DOM.getDocument");
  const { nodeId } = await cdp.send("DOM.querySelector", { nodeId: root.nodeId, selector });
  const { nodes } = await cdp.send("Accessibility.getPartialAXTree", { nodeId, fetchRelatives: false });
  return nodes[0];
};

test.describe("disclosure and accordion", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("examples/molecules/disclosure.html");
  });

  test("Enter and Space toggle a section; an exclusive group keeps one open", async ({ page, browserName }) => {
    /** @param {string} name */
    const section = (name) => page.locator("#accordion-title ~ .demo details", { has: page.locator("summary", { hasText: name }) });
    await expect(section("Shipping")).toHaveAttribute("open");
    await page.locator("summary", { hasText: "Returns" }).focus();
    await page.keyboard.press("Enter");
    await expect(section("Returns")).toHaveAttribute("open");
    await expect(section("Shipping")).not.toHaveAttribute("open");
    await expect(section("Warranty")).not.toHaveAttribute("open");
    await page.keyboard.press("Space");
    await expect(section("Returns")).not.toHaveAttribute("open");

    // The summary is exposed with an expanded state (HTML-AAM). Chromium exposes it through CDP.
    if (browserName === "chromium") {
      await page.keyboard.press("Enter");
      const node = await axNode(page, "#accordion-title ~ .demo details:nth-child(2) > summary");
      expect(node.properties?.find((p) => p.name === "expanded")?.value.value).toBe(true);
    }
  });

  test("groups without a name can have several open", async ({ page }) => {
    const summaries = page.locator("#multi-title ~ .demo summary");
    await expect(summaries).not.toHaveCount(0);
    for (const summary of await summaries.all()) {
      await summary.focus();
      await page.keyboard.press("Enter");
    }
    await expect(page.locator("#multi-title ~ .demo details[open]")).toHaveCount(2);
  });
});

test.describe("search dialog", () => {
  test.beforeEach(async ({ page }) => {
    await withoutMotion(page);
    await page.goto("examples/molecules/search-dialog.html");
  });

  test("the Search button opens a named modal dialog with focus in the field; Enter on a result closes it", async ({ page }) => {
    const opener = page.getByRole("button", { name: "Search", exact: true });
    await expect(opener).toBeVisible();
    await expect(opener).toHaveAttribute("aria-keyshortcuts", "Control+K Meta+K");
    await opener.click();
    const dialog = page.getByRole("dialog", { name: "Search" });
    expect(await dialog.evaluate((el) => el.matches(":modal"))).toBe(true);
    const input = dialog.getByRole("combobox", { name: "Search the docs" });
    await expect(input).toBeFocused();
    await input.pressSequentially("modal");
    await expect(dialog.getByRole("option")).toHaveCount(1);
    await input.press("ArrowDown");
    await input.press("Enter");
    await expect(dialog).toBeHidden();
    await expect(page.locator("#site-search-result")).toHaveText("Would open: Dialog and drawer › Modal dialog.");
  });

  test("Ctrl-K or Meta-K opens it from the page, not from a text field; Esc returns focus", async ({ page, browserName }) => {
    const dialog = page.getByRole("dialog", { name: "Search" });
    const link = page.locator("main a").first();
    await link.focus();
    await page.keyboard.press(browserName === "webkit" ? "Meta+k" : "Control+k");
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole("combobox")).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(link).toBeFocused();
  });
});

test.describe("dialog and drawer", () => {
  test.beforeEach(async ({ page }) => {
    await withoutMotion(page);
    await withInPage(page);
    await page.goto("examples/molecules/dialog.html");
  });

  test("modal dialog: focus moves in, Esc closes, focus returns to the invoker", async ({ page }) => {
    const opener = page.getByRole("button", { name: "Delete project…" });
    await opener.focus();
    await page.keyboard.press("Enter");
    const dialog = page.getByRole("dialog", { name: "Delete project?" });
    await expect(dialog).toBeVisible();
    expect(await dialog.evaluate((el) => el.matches(":modal"))).toBe(true);
    await expect(dialog.getByRole("button", { name: "Cancel" })).toBeFocused(); // autofocus
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(opener).toBeFocused();
  });

  test("submit buttons in a method=dialog form close it with a return value", async ({ page }) => {
    await page.getByRole("button", { name: "Delete project…" }).click();
    await page.getByRole("button", { name: "Delete project", exact: true }).click();
    await expect(page.getByRole("dialog")).toBeHidden();
    expect(await page.locator("#confirm-dialog").evaluate((el) => (el instanceof HTMLDialogElement ? el.returnValue : null))).toBe("delete");
  });

  for (const [name, edge] of [["Filters", "end"], ["Menu", "start"]]) {
    test(`drawer (${edge}) sits at the inline ${edge} edge, full height, and closes with Esc`, async ({ page }) => {
      const opener = page.getByRole("button", { name, exact: true });
      await opener.click();
      const drawer = page.getByRole("dialog", { name });
      await expect(drawer).toBeVisible();
      await settleAnimations(page);
      await expect(drawer.getByRole("button", { name: "Close" })).toBeFocused();
      const geometry = await drawer.evaluate((el) => {
        const r = el.getBoundingClientRect();
        return { left: r.left, right: r.right, top: r.top, height: r.height, vw: document.documentElement.clientWidth, vh: innerHeight };
      });
      expect(geometry.top).toBeCloseTo(0, 0);
      expect(geometry.height).toBeCloseTo(geometry.vh, 0);
      if (edge === "end") expect(geometry.right).toBeGreaterThanOrEqual(geometry.vw - 1);
      else expect(geometry.left).toBeCloseTo(0, 0);
      await page.keyboard.press("Escape");
      await expect(drawer).toBeHidden();
      await expect(opener).toBeFocused();
    });
  }

  test("drawer header: title and Close share a middle line; the header stays at the top edge when the drawer scrolls", async ({ page }) => {
    await page.getByRole("button", { name: "Menu", exact: true }).click();
    const drawer = page.getByRole("dialog", { name: "Menu" });
    await settleAnimations(page);
    const centers = await drawer.evaluate((el) => {
      const mid = (/** @type {Element} */ e) => {
        const r = e.getBoundingClientRect();
        return r.top + r.height / 2;
      };
      return { title: mid(dui.query("header > h2", el)), close: mid(dui.query("header > button", el)) };
    });
    expect(Math.abs(centers.title - centers.close)).toBeLessThan(1);
    // Scrolled: no strip of content shows above the sticky header (it sits at the drawer's top edge).
    const tops = await drawer.evaluate((el) => {
      const filler = document.createElement("div");
      filler.style.blockSize = "300vh";
      el.append(filler);
      el.scrollTop = 200;
      return { drawer: el.getBoundingClientRect().top, header: dui.query("header", el).getBoundingClientRect().top, scrolled: el.scrollTop };
    });
    expect(tops.scrolled).toBeGreaterThan(0);
    expect(Math.abs(tops.header - tops.drawer)).toBeLessThan(1);
  });

  // The ::highlight(dui-code-*) rules are scoped to <code>: WebKit painted an unscoped one on the
  // title of a modal dialog that no range covered.
  test("code highlights never paint a modal drawer's title", async ({ page, browserName }) => {
    test.skip(!(await page.evaluate(() => "highlights" in CSS)), `CSS Custom Highlight API is not supported in this ${browserName} build`);
    const target = await page.evaluate(() => {
      const code = dui.query("main code");
      const range = new Range();
      range.selectNodeContents(code);
      CSS.highlights.set("dui-code-string", new Highlight(range));
      const probe = document.createElement("span");
      probe.style.color = "var(--dui-color-code-string)";
      document.body.append(probe);
      const rgb = dui.rgba(getComputedStyle(probe).color).slice(0, 3);
      probe.remove();
      return rgb;
    });
    await page.getByRole("button", { name: "Menu", exact: true }).click();
    const title = page.getByRole("dialog", { name: "Menu" }).locator("header > h2");
    await settleAnimations(page);
    const png = (await title.screenshot()).toString("base64");
    const near = await page.evaluate(
      async ([data, rgb]) => {
        const img = new Image();
        img.src = `data:image/png;base64,${data}`;
        await img.decode();
        const canvas = document.createElement("canvas");
        canvas.width = img.width;
        canvas.height = img.height;
        const ctx = canvas.getContext("2d");
        if (!ctx) throw new Error("no 2d canvas");
        ctx.drawImage(img, 0, 0);
        const px = ctx.getImageData(0, 0, img.width, img.height).data;
        let count = 0;
        for (let i = 0; i < px.length; i += 4) if (Math.abs(px[i] - rgb[0]) + Math.abs(px[i + 1] - rgb[1]) + Math.abs(px[i + 2] - rgb[2]) < 60) count++;
        return count;
      },
      /** @type {[string, number[]]} */ ([png, target]),
    );
    expect(near, "title pixels in the string highlight color").toBe(0);
  });

  test("drawer edges follow the writing direction (right-to-left)", async ({ page }) => {
    await page.evaluate(() => document.documentElement.setAttribute("dir", "rtl"));
    await page.getByRole("button", { name: "Filters" }).click();
    const drawer = page.getByRole("dialog", { name: "Filters" });
    await settleAnimations(page);
    expect(await drawer.evaluate((el) => el.getBoundingClientRect().left)).toBeCloseTo(0, 0);
  });

  test("closedby=any closes on a backdrop click; without closedby, Esc and Close still work", async ({ page }) => {
    const opener = page.getByRole("button", { name: "Filters" });
    const drawer = page.getByRole("dialog", { name: "Filters" });
    await opener.click();
    await settleAnimations(page);
    await page.mouse.click(10, 300); // the backdrop, away from the end-edge drawer
    await expect(drawer).toBeHidden();

    // Fallback path: an engine without closedby treats the dialog as a plain modal.
    await page.locator("#filters-drawer").evaluate((el) => el.removeAttribute("closedby"));
    await opener.click();
    await expect(drawer).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(drawer).toBeHidden();
    await opener.click();
    await drawer.getByRole("button", { name: "Close" }).click();
    await expect(drawer).toBeHidden();
  });

  test("open transition: runs with motion, and the fallback without @starting-style still opens and closes", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await page.reload();
    await page.evaluate(() => document.documentElement.removeAttribute("data-motion"));
    const drawer = page.locator("#filters-drawer");
    expect(await drawer.evaluate((el) => getComputedStyle(el).transitionDuration)).not.toMatch(/^0s(, 0s)*$/);

    expect(await deleteRules(page, "^@starting-style")).toBeGreaterThan(0);
    await page.getByRole("button", { name: "Filters" }).click();
    await expect(drawer).toBeVisible();
    await settleAnimations(page);
    expect(await drawer.evaluate((el) => getComputedStyle(el).translate)).toMatch(/^(none|0px( 0px)?)$/);
    await page.keyboard.press("Escape");
    await expect(drawer).toBeHidden();
  });

  test("reduced motion: the drawer fades in place, it does not slide", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.reload();
    await page.evaluate(() => document.documentElement.removeAttribute("data-motion"));
    const timing = await page.locator("#filters-drawer").evaluate((el) => {
      const style = getComputedStyle(el);
      const durations = style.transitionDuration.split(",").map((d) => Number.parseFloat(d));
      return Object.fromEntries(style.transitionProperty.split(",").map((p, i) => [p.trim(), durations[i % durations.length]]));
    });
    expect(timing.translate).toBe(0);
    expect(timing.opacity).toBeGreaterThan(0);
  });

  test("data-motion=none: no transition time", async ({ page }) => {
    const durations = await page.locator("#filters-drawer").evaluate((el) => getComputedStyle(el).transitionDuration);
    expect(durations.split(",").every((d) => Number.parseFloat(d) === 0)).toBe(true);
  });

  test("non-modal dialog leaves the page usable and closes on Esc", async ({ page }) => {
    const opener = page.getByRole("button", { name: "Show a note" });
    await opener.click();
    const note = page.getByRole("dialog", { name: "Autosave is on" });
    await expect(note).toBeVisible();
    expect(await note.evaluate((el) => el.matches(":modal"))).toBe(false);
    await page.getByRole("button", { name: "Delete project…" }).focus(); // outside the dialog: not inert
    await expect(page.getByRole("button", { name: "Delete project…" })).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(note).toBeHidden();
  });
});

test.describe("popover and tooltip", () => {
  test.beforeEach(async ({ page }) => {
    await withoutMotion(page);
    await page.goto("examples/molecules/popover.html");
  });

  test("auto popover: opens from its button, anchored below it; Esc closes and returns focus", async ({ page, browserName }) => {
    const button = page.getByRole("button", { name: "Share" });
    const popover = page.locator("#share-popover");
    await button.evaluate((el) => el.scrollIntoView({ block: "start" }));
    await button.focus();
    await page.keyboard.press("Enter");
    await expect(popover).toBeVisible();
    // popovertarget maps to the expanded state natively (HTML-AAM); Playwright's role engine does not
    // compute it, so read it from Chromium's accessibility tree.
    if (browserName === "chromium") {
      const node = await axNode(page, 'button[popovertarget="share-popover"]');
      expect(node.properties?.find((p) => p.name === "expanded")?.value.value).toBe(true);
    }
    const [b, p] = await Promise.all([box(button), box(popover)]);
    const buttonBottom = b.y + b.height;
    expect(p.y).toBeGreaterThanOrEqual(buttonBottom - 1);
    expect(p.y).toBeLessThan(buttonBottom + 24);
    expect(p.x).toBeCloseTo(b.x, -1); // aligned to the button's start edge
    await page.keyboard.press("Escape");
    await expect(popover).toBeHidden();
    await expect(button).toBeFocused();
  });

  test("near the bottom of the viewport the popover flips above its button", async ({ page }) => {
    const button = page.getByRole("button", { name: "Share" });
    const popover = page.locator("#share-popover");
    // Shrink the viewport so the button sits just above its bottom edge. Where the
    // button lands depends on font metrics, so scrolling alone left room below it
    // on CI and the popover had no reason to flip.
    await page.evaluate(() => window.scrollTo(0, 0));
    const before = await box(button);
    const width = page.viewportSize()?.width;
    if (!width) throw new Error("no viewport");
    const height = Math.ceil(before.y + before.height + 8);
    await page.setViewportSize({ width, height });
    await page.waitForFunction((h) => window.innerHeight === h, height);
    // Open from the keyboard: click() scrolls the button toward the middle first.
    await button.evaluate((el) => el.focus({ preventScroll: true }));
    await page.keyboard.press("Enter");
    await expect(popover).toBeVisible();
    const [b, p] = await Promise.all([box(button), box(popover)]);
    expect(p.y + p.height).toBeLessThanOrEqual(b.y + 1);
  });

  test("auto popover light-dismisses on a click outside", async ({ page }) => {
    await page.getByRole("button", { name: "Share" }).click();
    await expect(page.locator("#share-popover")).toBeVisible();
    await page.locator("h1").click();
    await expect(page.locator("#share-popover")).toBeHidden();
  });

  test("manual popover stays open until its close button", async ({ page }) => {
    await page.getByRole("button", { name: "Help" }).click();
    const help = page.locator("#help-popover");
    await expect(help).toBeVisible();
    await page.locator("#above-title").click(); // outside the popover, near enough to keep its anchor in view
    await expect(help).toBeVisible();
    await help.getByRole("button", { name: "Close" }).click();
    await expect(help).toBeHidden();
  });

  test("without anchor positioning the popover falls back to the bottom of the viewport", async ({ page }) => {
    expect(await deleteRules(page, "^@supports \\(position-area")).toBeGreaterThan(0);
    await page.getByRole("button", { name: "Share" }).click();
    const popover = await box(page.locator("#share-popover"));
    const viewport = page.viewportSize();
    if (!viewport) throw new Error("no viewport");
    expect(popover.y + popover.height).toBeLessThanOrEqual(viewport.height);
    expect(popover.y + popover.height).toBeGreaterThan(viewport.height - 64);
    expect(popover.x).toBeGreaterThan(0);
    expect(Math.abs(popover.x + popover.width / 2 - viewport.width / 2)).toBeLessThan(2);
  });

  test("tooltip supplements the name, shows on focus, hides on Esc without moving focus", async ({ page }) => {
    const save = page.getByRole("button", { name: "Save", exact: true });
    const tip = page.locator("#save-tip");
    await expect(save).toHaveAccessibleDescription("Shortcut: Ctrl+S");
    await expect(page.getByRole("button", { name: "Copy link" })).toHaveAccessibleDescription("Copies the page address");
    await expect(tip).toBeHidden();
    await page.getByRole("link", { name: "interestfor", exact: true }).focus();
    await page.keyboard.press("Tab");
    await expect(save).toBeFocused();
    await expect(tip).toBeVisible();
    await expect(page.getByRole("tooltip")).toHaveText("Shortcut: Ctrl+S");
    await page.keyboard.press("Escape");
    await expect(tip).toBeHidden();
    await expect(save).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(page.locator("#copy-tip")).toBeVisible();
    await expect(tip).toBeHidden();
  });

  test("tooltip shows on hover and stays while the pointer moves onto it (WCAG 1.4.13)", async ({ page }) => {
    await page.clock.install();
    const tip = page.locator("#save-tip");
    await page.getByRole("button", { name: "Save", exact: true }).hover();
    await expect(tip).toBeVisible();
    const target = await box(tip);
    await page.mouse.move(target.x + target.width / 2, target.y + target.height / 2, { steps: 4 });
    // Run past the tooltip's hide delay: it must still be open, because the pointer is on it.
    await page.clock.runFor(1000);
    await expect(tip).toBeVisible();
    await page.mouse.move(5, 5);
    await expect(tip).toBeHidden();
  });

  test("where popover=hint is unsupported it falls back to manual; the component still shows and hides it", async ({ page }) => {
    await page.locator("#save-tip").evaluate((el) => el.setAttribute("popover", "manual"));
    const save = page.getByRole("button", { name: "Save", exact: true });
    await save.focus();
    await expect(page.locator("#save-tip")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.locator("#save-tip")).toBeHidden();
    await expect(save).toBeFocused();
  });
});
