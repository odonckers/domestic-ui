/*
 * <dui-toolbar>: roving tabindex and arrow keys for an APG Toolbar.
 *
 * Why script: role="toolbar" groups controls under one Tab stop, with
 * arrow keys moving between them (APG Toolbar pattern, roving tabindex).
 * HTML has no toolbar element and no way to manage that focus without
 * script. https://www.w3.org/WAI/ARIA/apg/patterns/toolbar/
 * https://www.w3.org/WAI/ARIA/apg/practices/keyboard-interface/#kbd_roving_tabindex
 *
 * Progressive enhancement: with JavaScript off the toolbar is a labelled
 * group of ordinary controls and each one is a Tab stop. Light DOM, no
 * dependencies, no build.
 *
 * Successor: focusgroup, which gives a group roving focus declaratively.
 * https://open-ui.org/components/focusgroup.explainer/
 * Retire when: focusgroup is Baseline newly available.
 *
 * API
 *   <dui-toolbar role="toolbar" aria-label="…">   (role is added if missing)
 *   aria-orientation="vertical"   Up and Down move instead of Left and Right
 *   Items: the buttons, links, selects and inputs inside, in DOM order,
 *   except disabled and hidden ones. Text inputs keep their own arrow keys.
 *   Controls that are added, removed, hidden, shown, enabled or disabled
 *   later (a bulk-action bar) are picked up, and the toolbar keeps one Tab
 *   stop: the control that had it, while it can still take focus.
 *
 * Events
 *   None. Controls fire their native events.
 *
 * Keyboard
 *   Tab: enters the toolbar on the last focused control (the first, at first)
 *   Right Arrow / Left Arrow: next or previous control, wrapping; swapped in
 *     right-to-left
 *   Down Arrow / Up Arrow: next or previous control when vertical
 *   Home / End: first or last control
 */

const ITEMS = "button, a[href], input, select, textarea, [tabindex]";
const TEXT_ENTRY = "input:not([type='button'], [type='checkbox'], [type='radio'], [type='reset'], [type='submit'], [type='image'], [type='color'], [type='file']), textarea, select";

/**
 * The index a navigation key moves to, before wrapping; null for any other key.
 * @param {string} key
 * @param {number} index the focused item
 * @param {number} last the last index
 * @param {{ vertical: boolean, rtl: boolean }} flow
 * @returns {number | null}
 */
function arrowTarget(key, index, last, { vertical, rtl }) {
  switch (key) {
    case vertical ? "ArrowDown" : "ArrowRight":
      return !vertical && rtl ? index - 1 : index + 1;
    case vertical ? "ArrowUp" : "ArrowLeft":
      return !vertical && rtl ? index + 1 : index - 1;
    case "Home":
      return 0;
    case "End":
      return last;
    default:
      return null;
  }
}

class DuiToolbar extends HTMLElement {
  #ready = false;

  connectedCallback() {
    if (this.#ready) return;
    this.#ready = true;
    if (!this.hasAttribute("role")) this.setAttribute("role", "toolbar");
    this.#resetTabStop();
    // Controls added, removed, hidden or disabled later (a bulk-action bar) keep one Tab stop.
    new MutationObserver(() => this.#resetTabStop()).observe(this, { childList: true, subtree: true, attributeFilter: ["disabled", "hidden"] });

    this.addEventListener("focusin", (event) => {
      const target = /** @type {HTMLElement} */ (event.target);
      if (!this.#items.includes(target)) return;
      for (const item of this.#items) item.tabIndex = item === target ? 0 : -1;
    });
    this.addEventListener("keydown", (event) => this.#onKeydown(event));
  }

  /** One Tab stop: the focused control, else the one the markup or the last focus gave tabindex="0", else the first. */
  #resetTabStop() {
    const items = this.#items;
    const start = items.find((item) => item === document.activeElement) ?? items.find((item) => item.getAttribute("tabindex") === "0") ?? items[0];
    for (const item of items) item.tabIndex = item === start ? 0 : -1;
  }

  get #items() {
    return /** @type {HTMLElement[]} */ ([...this.querySelectorAll(ITEMS)]).filter(
      (item) => !item.matches(":disabled") && !item.closest("[hidden]"),
    );
  }

  /** @param {KeyboardEvent} event */
  #onKeydown(event) {
    const target = /** @type {HTMLElement} */ (event.target);
    const items = this.#items;
    const index = items.indexOf(target);
    if (index < 0 || event.altKey || event.ctrlKey || event.metaKey) return;
    const vertical = this.getAttribute("aria-orientation") === "vertical";
    const rtl = getComputedStyle(this).direction === "rtl";
    // Text fields need their own arrow, Home and End keys.
    if (target.matches(TEXT_ENTRY) && event.key !== "Tab") return;
    const next = arrowTarget(event.key, index, items.length - 1, { vertical, rtl });
    if (next === null) return;
    event.preventDefault();
    items[(next + items.length) % items.length].focus();
  }
}

if (!customElements.get("dui-toolbar")) customElements.define("dui-toolbar", DuiToolbar);

export { DuiToolbar };
