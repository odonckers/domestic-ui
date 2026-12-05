// @ts-check
import { test, expect } from "@playwright/test";
import { examples, blockExternalRequests, withoutMotion } from "./helpers.js";

/*
 * A keyboard sweep of every example page, in every browser project: press Tab
 * from the top until focus comes back around, and check each stop.
 *
 * - Every stop can be reached, and Tab does not get stuck (no keyboard trap).
 *   https://www.w3.org/WAI/WCAG22/Understanding/no-keyboard-trap.html
 * - Every stop shows a focus indicator: an outline or a box-shadow on the
 *   element or its ::before or ::after (a clickable card's ring), or on a
 *   nearby ancestor that styles :has(:focus-visible).
 *   https://www.w3.org/WAI/WCAG22/Understanding/focus-visible.html
 * - Every stop is on screen after the browser scrolls to it, and not covered
 *   by something else (a sticky header, for example).
 *   https://www.w3.org/WAI/WCAG22/Understanding/focus-not-obscured-minimum.html
 * - Shift+Tab walks the same stops in reverse.
 *   https://www.w3.org/WAI/WCAG22/Understanding/focus-order.html
 *
 * Component specs check each widget's own keys (arrows, Escape, Home and End).
 * This sweep only checks what every page owes a keyboard user.
 */

/** Our choice: a stop is "indicated" when one of these differs from the unfocused state. */
const RING_PROPS = ["outline-style", "outline-width", "outline-color", "box-shadow", "border-color", "background-color", "text-decoration-line"];

/** Focusable things on a page, to bound the sweep. */
const FOCUSABLE = "a[href], area[href], button, input, select, textarea, summary, iframe, audio[controls], video[controls], [tabindex], [contenteditable]";

test.use({ locale: "en-US", timezoneId: "UTC" });
test.describe.configure({ timeout: 90_000 });

/**
 * Computed ring styles of the current stop's ::before and ::after, then the
 * element and its three nearest ancestors (a wrapper's :has(:focus-visible) ring).
 * Passed to page.evaluate, so it runs in the page.
 * @param {string[]} props
 */
function ringChain(props) {
  const el = document.querySelector("[data-kb-current]");
  if (!el) return [];
  const style = (/** @type {Element} */ node, /** @type {string | undefined} */ pseudo = undefined) => {
    const cs = getComputedStyle(node, pseudo);
    return Object.fromEntries(props.map((p) => [p, cs.getPropertyValue(p)]));
  };
  const chain = [style(el, "::before"), style(el, "::after")];
  for (let node = /** @type {Element | null} */ (el), i = 0; node && i < 4; node = node.parentElement, i++) chain.push(style(node));
  return chain;
}

/**
 * Marks the focused element with a stop number (a radio group shares one) and
 * as the current stop, so it can be found again after focus moves. Returns
 * false when focus is on the body or outside the document. Passed to
 * page.evaluate, so it runs in the page.
 */
function markStop() {
  const el = document.activeElement;
  if (!(el instanceof HTMLElement || el instanceof SVGElement) || el === document.body) return false;
  if (!el.dataset.kbStop) {
    // A radio group is one stop: Tab lands on one radio, Shift+Tab may land on another.
    const isRadio = el instanceof HTMLInputElement && el.type === "radio" && el.name !== "";
    const group = isRadio ? [...document.querySelectorAll(`input[type="radio"][name="${CSS.escape(el.name)}"]`)].filter((r) => r instanceof HTMLInputElement && r.form === el.form) : [el];
    const stop = String(new Set([...document.querySelectorAll("[data-kb-stop]")].map((n) => n instanceof HTMLElement && n.dataset.kbStop)).size);
    for (const member of group) if (member instanceof HTMLElement || member instanceof SVGElement) member.dataset.kbStop = stop;
  }
  document.querySelector("[data-kb-current]")?.removeAttribute("data-kb-current");
  el.dataset.kbCurrent = "";
  return true;
}

/** What to call the current stop in a failure message. Passed to page.evaluate, so it runs in the page. */
function labelStop() {
  const el = /** @type {HTMLElement} */ (document.querySelector("[data-kb-current]"));
  const id = el.id ? `#${el.id}` : "";
  const aria = el.hasAttribute("aria-label") ? `[aria-label="${el.getAttribute("aria-label")}"]` : "";
  const text = (el.textContent ?? "").trim().replace(/\s+/g, " ").slice(0, 40);
  return { stop: el.dataset.kbStop ?? "", label: `${el.localName}${id}${aria} "${text}"` };
}

/** Where the current stop sits: its size, whether it is on screen and whether something covers it. Passed to page.evaluate, so it runs in the page. */
function placeStop() {
  const el = /** @type {HTMLElement} */ (document.querySelector("[data-kb-current]"));
  const rect = el.getBoundingClientRect();
  const cx = Math.min(Math.max(rect.left + rect.width / 2, 0), innerWidth - 1);
  const cy = Math.min(Math.max(rect.top + rect.height / 2, 0), innerHeight - 1);
  const hit = document.elementFromPoint(cx, cy);
  return {
    size: rect.width > 0 && rect.height > 0,
    onScreen: rect.bottom > 0 && rect.right > 0 && rect.top < innerHeight && rect.left < innerWidth,
    covered: hit !== null && hit !== el && !el.contains(hit) && !hit.contains(el) && !(el instanceof HTMLLabelElement),
  };
}

/** Describes the focused element with its ring styles, or null when focus is on the body or outside the document. */
async function snapshot(/** @type {import("@playwright/test").Page} */ page) {
  if (!(await page.evaluate(markStop))) return null;
  return { ...(await page.evaluate(labelStop)), ...(await page.evaluate(placeStop)), chain: await page.evaluate(ringChain, RING_PROPS) };
}

/** Ring styles of the current stop with focus moved away. */
async function unfocused(/** @type {import("@playwright/test").Page} */ page) {
  await page.locator("[data-kb-current]").blur();
  return page.evaluate(ringChain, RING_PROPS);
}

/** @param {Record<string, string>} styles @param {string | undefined} before @param {string} prop */
function propShowsRing(styles, before, prop) {
  if (styles[prop] === before) return false;
  if (prop === "outline-style" || prop === "box-shadow") return styles[prop] !== "none";
  if (prop === "outline-width") return styles["outline-style"] !== "none" && parseFloat(styles[prop]) > 0;
  return true;
}

/** @param {Record<string, string>[]} focused @param {Record<string, string>[]} blurred */
const ringDiffers = (focused, blurred) => focused.some((styles, i) => RING_PROPS.some((prop) => propShowsRing(styles, blurred[i]?.[prop], prop)));

/** @typedef {NonNullable<Awaited<ReturnType<typeof snapshot>>>} Stop */

/** Problems with one stop: size, position, cover and focus ring. */
async function checkStop(/** @type {import("@playwright/test").Page} */ page, /** @type {Stop} */ now) {
  const problems = [];
  if (!now.size) problems.push(`${now.label}: focused but has no size`);
  else if (!now.onScreen) problems.push(`${now.label}: focused but off screen`);
  else if (now.covered) problems.push(`${now.label}: focused but covered by another element`);
  if (!ringDiffers(now.chain, await unfocused(page))) problems.push(`${now.label}: no visible focus indicator`);
  // Put focus back where it was, so the next Tab continues from here.
  await page.locator("[data-kb-current]").focus();
  return problems;
}

/**
 * What one Tab press means for the sweep.
 * @param {Stop | null} now @param {{ stop: string }[]} stops
 * @returns {"wrapped" | "skip" | "loop" | "new"}
 */
function classify(now, stops) {
  // No focus in the document (it went to the browser chrome or the body): wrapped, unless the sweep hasn't started.
  if (!now) return stops.length ? "wrapped" : "skip";
  if (stops.length && now.stop === stops[0].stop) return "wrapped";
  // Date fields and media controls take several Tab presses inside one element.
  if (now.stop === stops.at(-1)?.stop) return "skip";
  return stops.some((s) => s.stop === now.stop) ? "loop" : "new";
}

/** Tabs from the top until focus comes back around; returns the stops in order and any problems. */
async function sweep(/** @type {import("@playwright/test").Page} */ page) {
  // An upper bound on presses (date fields and media controls take several): a sweep that runs past it has not come back around.
  const limit = (await page.locator(FOCUSABLE).count()) * 4 + 10;
  /** @type {{ stop: string, label: string }[]} */
  const stops = [];
  /** @type {string[]} */
  const problems = [];
  for (let i = 0; i < limit; i++) {
    await page.keyboard.press("Tab");
    // WebKit scrolls a newly focused element into view a frame later.
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
    const now = await snapshot(page);
    const step = classify(now, stops);
    if (step === "wrapped") return { stops, problems };
    if (step === "loop") return { stops, problems: [...problems, `focus came back to ${now?.label} before the page wrapped (a loop or trap)`] };
    if (step === "skip" || !now) continue;
    stops.push({ stop: now.stop, label: now.label });
    problems.push(...(await checkStop(page, now)));
  }
  return { stops, problems: [...problems, `Tab did not come back around after ${limit} presses (a keyboard trap?)`] };
}

/** Focuses the last of the sampled stops and presses Shift+Tab; returns the stops it visits. */
async function walkBack(/** @type {import("@playwright/test").Page} */ page, /** @type {string[]} */ sample) {
  const last = sample.at(-1);
  await page.locator(`[data-kb-stop="${last}"]`).first().focus();
  /** @type {(string | undefined)[]} */
  const back = [];
  for (let i = 0; back.length < sample.length - 1 && i < sample.length * 4; i++) {
    await page.keyboard.press("Shift+Tab");
    const stop = await page.evaluate(() => (document.activeElement instanceof HTMLElement ? document.activeElement.dataset.kbStop : undefined));
    // Several presses inside one date field or media element count once.
    if (stop !== back.at(-1) && stop !== last) back.push(stop);
  }
  return back;
}

for (const path of examples) {
  test(`${path}: Tab reaches every stop with a visible focus indicator`, async ({ page, baseURL }) => {
    const external = await blockExternalRequests(page, baseURL ?? "");
    await withoutMotion(page);
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto(path, { waitUntil: "networkidle" });

    const { stops, problems } = await sweep(page);
    expect(problems, problems.join("\n")).toEqual([]);

    // Shift+Tab from the last stop walks the same stops backwards.
    const sample = stops.slice(-8).map((s) => s.stop);
    if (sample.length > 1) expect(await walkBack(page, sample), "Shift+Tab order").toEqual(sample.slice(0, -1).reverse());
    expect(external, "pages must not leave the local server").toEqual([]);
  });
}
