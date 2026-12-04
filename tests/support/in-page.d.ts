/** Globals defined by ./in-page.js, available inside page.evaluate callbacks after withInPage(page). */
declare const dui: {
  rgba(color: string): number[];
  luminance(color: string): number;
  contrast(a: string, b: string): number;
  query<T extends Element = Element>(selector: string, root?: ParentNode, type?: new () => T): T;
  closest(el: Element, selector: string): Element;
  surfaceOf(el: Element): string;
  durationOf(el: Element, property: string): number;
};
