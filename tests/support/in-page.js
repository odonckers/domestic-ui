/*
 * Browser-side helpers, injected before every page script by withInPage() in
 * ./page.js. Specs call them as `dui.contrast(...)` inside page.evaluate. This
 * is the one home for color math: scripts/check-tests.mjs fails if the sRGB
 * constants or the one-pixel canvas read appear anywhere else under tests/.
 */
(() => {
  const ctx = /** @type {CanvasRenderingContext2D} */ (document.createElement("canvas").getContext("2d", { willReadFrequently: true }));

  /** Any CSS color, normalized by a canvas to sRGBA bytes (invalid input reads as black). @param {string} color */
  const rgba = (color) => {
    ctx.clearRect(0, 0, 1, 1);
    ctx.fillStyle = "#000";
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, 1, 1);
    return [...ctx.getImageData(0, 0, 1, 1).data];
  };

  /** WCAG 2.2 relative luminance. @param {string} color */
  const luminance = (color) => {
    const [r, g, b] = rgba(color)
      .slice(0, 3)
      .map((v) => {
        const c = v / 255;
        return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
      });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };

  Object.assign(globalThis, {
    dui: {
      rgba,
      luminance,
      /** WCAG contrast ratio of two CSS colors, rounded to two places. @param {string} a @param {string} b */
      contrast(a, b) {
        const [la, lb] = [luminance(a), luminance(b)];
        return Math.round(((Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05)) * 100) / 100;
      },
      /**
       * The first match under root, as an instance of type. Throws when there is none or it is
       * another kind of element, so a missing element fails the test instead of a later line.
       * @template {Element} [T=Element]
       * @param {string} selector
       * @param {ParentNode} [root]
       * @param {new () => T} [type]
       * @returns {T}
       */
      query(selector, root = document, type = /** @type {new () => T} */ (Element)) {
        const el = root.querySelector(selector);
        if (!(el instanceof type)) throw new Error(`no ${type.name} matches ${selector}`);
        return el;
      },
      /** The nearest ancestor of el (or el itself) that matches selector. Throws when there is none. @param {Element} el @param {string} selector */
      closest(el, selector) {
        const found = el.closest(selector);
        if (!found) throw new Error(`${el.localName} has no ancestor matching ${selector}`);
        return found;
      },
      /** Background color of the nearest ancestor with an opaque one. @param {Element} el */
      surfaceOf(el) {
        /** @type {Element | null} */
        let node = el.parentElement;
        while (node && rgba(getComputedStyle(node).backgroundColor)[3] !== 255) node = node.parentElement;
        return getComputedStyle(node ?? document.documentElement).backgroundColor;
      },
      /** Duration in seconds of one property's transition on an element (0 if it does not transition). @param {Element} el @param {string} property */
      durationOf(el, property) {
        const style = getComputedStyle(el);
        const properties = style.transitionProperty.split(",").map((p) => p.trim());
        const durations = style.transitionDuration.split(",").map((d) => Number.parseFloat(d));
        const i = properties.indexOf(property);
        return i < 0 ? 0 : durations[i % durations.length];
      },
    },
  });
})();
