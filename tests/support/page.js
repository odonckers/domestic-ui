import AxeBuilder from "@axe-core/playwright";
import { fileURLToPath } from "node:url";

/** axe-core tags every accessibility test runs with: the WCAG 2.2 AA target. */
export const WCAG_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

/** Readable summary of axe violations for the failure message. @param {import("axe-core").Result[]} violations */
export const summarize = (violations) =>
  violations.map((v) => `${v.id} (${v.impact}): ${v.help}\n    ${v.nodes.map((n) => n.target.join(" ")).join("\n    ")}`).join("\n");

/** Run axe with the WCAG 2.2 AA tags. @param {import("@playwright/test").Page} page */
export const axe = (page) => new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();

/**
 * Wait for running CSS transitions and animations (dialog fades, drawer slides)
 * to finish, so axe and geometry read final colors, not a frame mid-fade.
 * @param {import("@playwright/test").Page} page
 */
export const settleAnimations = (page) =>
  page.evaluate(async () => {
    // Two frames first: under CI load WebKit can report no animations before an
    // @starting-style transition has started, and a read then sees mid-fade colors.
    for (let i = 0; i < 2; i++) await new Promise((r) => requestAnimationFrame(r));
    // Only time-based animations: scroll-driven ones (css/layout/scroll.css edge fades) never finish.
    // An animation canceled while we wait rejects `finished`; that is settled too.
    const timed = document.getAnimations().filter((a) => a.timeline === document.timeline);
    await Promise.all(timed.map((a) => a.finished.then(noop, noop)));
    function noop() {}
  });

/**
 * The bounding box of a locator. Throws if it is not rendered, so a missing
 * element fails the test instead of reading as zero.
 * @param {import("@playwright/test").Locator} locator
 */
export const box = async (locator) => {
  const b = await locator.boundingBox();
  if (!b) throw new Error(`not rendered: ${locator}`);
  return b;
};

/**
 * Make the helpers in ./in-page.js available as `dui` on every page the test loads.
 * @param {import("@playwright/test").Page} page
 */
export const withInPage = (page) => page.addInitScript({ path: fileURLToPath(new URL("./in-page.js", import.meta.url)) });

/**
 * Visible buttons that would do nothing without JavaScript: type="button" with no popovertarget or commandfor.
 * @param {import("@playwright/test").Page} page
 */
export const deadButtons = (page) =>
  page.locator("button[type='button']:not([popovertarget], [commandfor])").evaluateAll((all) =>
    all.filter((b) => b.checkVisibility()).map((b) => (b.textContent ?? "").trim().replace(/\s+/g, " ")),
  );

/**
 * The bulk-action buttons: submit buttons of a form that holds every row checkbox.
 * @param {import("@playwright/test").Page} page
 * @param {string} toolbar
 * @param {string} table
 */
export const bulkActionsSubmit = (page, toolbar, table) =>
  page.evaluate(
    ([toolbarSelector, tableSelector]) => {
      const buttons = /** @type {HTMLButtonElement[]} */ ([...document.querySelectorAll(`${toolbarSelector} button`)]);
      const boxes = /** @type {HTMLInputElement[]} */ ([...document.querySelectorAll(`${tableSelector} tbody input[type='checkbox']`)]);
      return {
        buttons: buttons.length,
        boxes: boxes.length,
        submit: buttons.every((b) => b.type === "submit" && b.form !== null && b.name === "action" && Boolean(b.value)),
        sameForm: buttons.every((b) => boxes.every((c) => c.form === b.form && c.name !== "")),
        method: buttons[0]?.form?.method ?? "",
      };
    },
    [toolbar, table],
  );
