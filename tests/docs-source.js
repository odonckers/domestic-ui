import { HtmlValidate } from "html-validate";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { ROOT, generate } from "../site/build.mjs";
import { unescapeHtml } from "../site/lib/util.mjs";

export const site = generate();
export const read = (/** @type {string} */ path) => readFileSync(path, "utf8");
export const htmlValidate = new HtmlValidate(JSON.parse(read(join(ROOT, ".htmlvalidate.json"))));

/** Element and pattern pages: each has a header diagram (site/lib/diagrams.mjs). */
export const diagramPages = site.pages.filter((p) => p.diagram);

/**
 * A minimal valid header diagram, for fixture pages.
 * @param {string} name the page's slug
 * @param {string} title "Where … is used"
 */
export const fixtureDiagram = (name, title) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 180" role="img" aria-labelledby="diagram-${name}-title" aria-describedby="diagram-${name}-desc">
  <title id="diagram-${name}-title">${title}</title>
  <desc id="diagram-${name}-desc">A fixture element in the content area.</desc>
  <rect x="92" y="40" width="100" height="20" rx="3" fill="var(--dui-color-accent-surface)" stroke="var(--dui-color-accent)" stroke-width="2"/>
</svg>
`;

/** The markup inside every <pre data-snippet><code>, unescaped. @param {string} html */
export const snippetBlocks = (html) => [...html.matchAll(/<pre data-snippet="[^"]*"[^>]*><code>([\s\S]*?)<\/code><\/pre>/g)].map((m) => unescapeHtml(m[1]));

/** The html code fences of a Markdown file, each closed by a fence of the same length. @param {string} md */
export const htmlFences = (md) => [...md.matchAll(/^(`{3,})html\n([\s\S]*?)\n\1$/gm)].map((m) => m[2]);

/**
 * True when `snippet` is consecutive lines of `source` with one common
 * prefix width removed (the documented dedent). Every removed prefix must
 * match `decoration`: whitespace for HTML, whitespace and "*" for CSS comments.
 * @param {string} source
 * @param {string} snippet
 * @param {RegExp} decoration
 */
export function isDedentedSlice(source, snippet, decoration) {
  const src = source.split("\n");
  const lines = snippet.split("\n");
  outer: for (let start = 0; start + lines.length <= src.length; start++) {
    let width = -1;
    for (let k = 0; k < lines.length; k++) {
      const s = src[start + k];
      const l = lines[k];
      if (!l) {
        if (!decoration.test(s)) continue outer;
        continue;
      }
      if (!s.endsWith(l)) continue outer;
      const prefix = s.slice(0, s.length - l.length);
      if (!decoration.test(prefix) || (width >= 0 && prefix.length !== width)) continue outer;
      width = prefix.length;
    }
    return true;
  }
  return false;
}
