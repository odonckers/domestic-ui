/*
 * <dui-menu>: APG Menu Button keyboard behavior for a popover of actions.
 *
 * Why script: a button with popovertarget already opens, closes and light
 * dismisses the list natively, but HTML has no menu widget. The APG Menu
 * Button pattern expects arrow keys between items (one Tab stop), opening
 * with Down or Up Arrow on a chosen item, Home/End and typeahead, which
 * need script. https://www.w3.org/WAI/ARIA/apg/patterns/menu-button/
 *
 * Progressive enhancement: with JavaScript off the button still toggles the
 * popover and every action is a plain button in the tab order. The ARIA
 * menu roles are added only by this script, so assistive technology is never
 * told "menu" without the keyboard behavior a menu promises.
 * Light DOM, no dependencies, no build.
 *
 * Successor: The Open UI menu elements proposal.
 * https://open-ui.org/components/menu.explainer/
 * Retire when: A native menu element is Baseline newly available.
 *
 * API
 *   <dui-menu>                       wraps the button and the popover
 *   <button popovertarget="id">      the menu button (first one inside)
 *   <div id="id" popover data-popover>  the menu; its child <button> and
 *                                    <a href> elements (or those in <li>) are
 *                                    the items, <hr> a separator
 *   element.open({ focus: "first" | "last" }) / element.close()
 *
 * What the upgrade does
 *   button: aria-haspopup="menu", aria-expanded, aria-controls
 *   popover: role="menu", aria-labelledby the button
 *   items: role="menuitem", tabindex="-1"; list wrappers role="none".
 *     Items added later get the same each time the menu opens.
 *
 * Events
 *   None of its own: listen for "click" on the items, and for the native
 *   "toggle" event on the popover.
 *
 * Keyboard
 *   Enter / Space / Down Arrow: on the button, opens and focuses the first item
 *   Up Arrow: on the button, opens and focuses the last item
 *   Down Arrow / Up Arrow: next or previous item, wrapping. Items with the
 *     disabled attribute are skipped; items with aria-disabled="true" are
 *     not. Our choice: browsers cannot focus a disabled button, so it is
 *     skipped; mark an item aria-disabled="true" to keep it reachable, as
 *     the APG recommends for menu items.
 *     https://www.w3.org/WAI/ARIA/apg/practices/keyboard-interface/#focusabilityofdisabledcontrols
 *   Home / End: first or last item
 *   A printable character: next item whose label starts with it
 *   Enter / Space: activates the item (a click), then closes the menu
 *   Esc: closes the menu and returns focus to the button
 *   Tab / Shift+Tab: closes the menu and moves focus on
 */

let uid = 0;

const ITEMS = ":scope > :is(button, a[href]), :scope > :is(ul, ol) > li > :is(button, a[href])";

class DuiMenu extends HTMLElement {
  /** @type {HTMLButtonElement | null} */
  #button = null;
  /** @type {HTMLElement | null} */
  #menu = null;
  /** @type {"first" | "last"} */
  #focusOnOpen = "first";

  connectedCallback() {
    if (this.#menu) return;
    const button = /** @type {HTMLButtonElement | null} */ (this.querySelector("button[popovertarget]"));
    const menu = button && document.getElementById(button.getAttribute("popovertarget") ?? "");
    if (!button || !menu || !this.contains(menu)) return;
    this.#button = button;
    this.#menu = menu;

    if (!button.id) button.id = `dui-menu-button-${++uid}`;
    button.setAttribute("aria-haspopup", "menu");
    button.setAttribute("aria-expanded", "false");
    button.setAttribute("aria-controls", menu.id);
    menu.setAttribute("role", "menu");
    menu.setAttribute("aria-labelledby", button.id);
    this.#decorate();

    button.addEventListener("keydown", (event) => {
      if (event.key === "Tab" && menu.matches(":popover-open")) {
        menu.hidePopover();
        return;
      }
      if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
      event.preventDefault();
      this.open({ focus: event.key === "ArrowUp" ? "last" : "first" });
    });
    // A pointer or Enter/Space click toggles natively; focus the first item when it opens.
    button.addEventListener("click", () => {
      this.#focusOnOpen = "first";
    });

    // Items rendered after the upgrade get their role before the menu shows.
    menu.addEventListener("beforetoggle", (event) => {
      if (/** @type {ToggleEvent} */ (event).newState === "open") this.#decorate();
    });
    menu.addEventListener("toggle", (event) => {
      const open = /** @type {ToggleEvent} */ (event).newState === "open";
      button.setAttribute("aria-expanded", String(open));
      // Opened natively (click, Enter, Space): move focus in, unless open() already did.
      if (open && !menu.contains(document.activeElement)) this.#focusItem(this.#focusOnOpen === "last" ? this.#items.length - 1 : 0);
    });
    menu.addEventListener("keydown", (event) => this.#onKeydown(event));
    menu.addEventListener("click", (event) => {
      const item = /** @type {HTMLElement} */ (event.target).closest("[role='menuitem']");
      if (item && !item.matches(":disabled, [aria-disabled='true']")) this.close();
    });
    // Tab moves focus out; close the menu once focus has left it.
    menu.addEventListener("focusout", (event) => {
      const to = /** @type {Node | null} */ (event.relatedTarget);
      if (to && !menu.contains(to) && menu.matches(":popover-open")) menu.hidePopover();
    });
  }

  /** @param {{ focus?: "first" | "last" }} [options] */
  open({ focus = "first" } = {}) {
    if (!this.#menu || !this.#button) return;
    this.#focusOnOpen = focus;
    if (this.#menu.matches(":popover-open")) {
      this.#focusItem(focus === "last" ? this.#items.length - 1 : 0);
      return;
    }
    this.#menu.showPopover({ source: this.#button });
    // showPopover() is synchronous, so focus can move now rather than on the queued toggle event.
    this.#focusItem(focus === "last" ? this.#items.length - 1 : 0);
  }

  /** Closes the menu and returns focus to the button. */
  close() {
    if (!this.#menu?.matches(":popover-open")) return;
    this.#menu.hidePopover();
    this.#button?.focus();
  }

  /** Roles and tabindex for the list wrappers and every item; safe to repeat. */
  #decorate() {
    if (!this.#menu) return;
    for (const wrapper of this.#menu.querySelectorAll("ul, ol, li")) wrapper.setAttribute("role", "none");
    for (const item of this.#menu.querySelectorAll(ITEMS)) {
      item.setAttribute("role", "menuitem");
      /** @type {HTMLElement} */ (item).tabIndex = -1;
    }
  }

  /** The items arrow keys move between: shown, and focusable (not disabled). */
  get #items() {
    if (!this.#menu) return [];
    return /** @type {HTMLElement[]} */ ([...this.#menu.querySelectorAll(ITEMS)]).filter((item) => !item.hidden && !item.matches(":disabled"));
  }

  /** @param {number} index */
  #focusItem(index) {
    const items = this.#items;
    if (!items.length) return;
    const wrapped = (index + items.length) % items.length;
    items[wrapped].focus();
  }

  /** @param {KeyboardEvent} event */
  #onKeydown(event) {
    const items = this.#items;
    const index = items.indexOf(/** @type {HTMLElement} */ (document.activeElement));
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    switch (event.key) {
      case "ArrowDown":
        this.#focusItem(index + 1);
        break;
      case "ArrowUp":
        this.#focusItem(index < 0 ? items.length - 1 : index - 1);
        break;
      case "Home":
        this.#focusItem(0);
        break;
      case "End":
        this.#focusItem(items.length - 1);
        break;
      case "Escape":
        this.close();
        break;
      case "Tab":
        // No preventDefault: focus moves on and the focusout handler closes the menu.
        return;
      default:
        if (!this.#onCharacterKey(event.key, items, index)) return;
        break;
    }
    event.preventDefault();
  }

  /**
   * Space clicks a focused link, since buttons activate on Space natively and
   * links do not. Any other character focuses the next item whose text starts
   * with it.
   * @param {string} key
   * @param {HTMLElement[]} items
   * @param {number} index the focused item, -1 for none
   * @returns {boolean} whether the key was handled
   */
  #onCharacterKey(key, items, index) {
    if (key === " ") {
      if (!(document.activeElement instanceof HTMLAnchorElement)) return false;
      document.activeElement.click();
      return true;
    }
    if (key.length !== 1) return false;
    const char = key.toLocaleLowerCase();
    const order = [...items.slice(index + 1), ...items.slice(0, index + 1)];
    order.find((item) => item.textContent?.trim().toLocaleLowerCase().startsWith(char))?.focus();
    return true;
  }
}

if (!customElements.get("dui-menu")) customElements.define("dui-menu", DuiMenu);

export { DuiMenu };
