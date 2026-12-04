/*
 * Markdown shared by the pages and by README.md and llms*.txt
 * (./outputs.mjs): install and convention text, pattern status lines,
 * and the one-line summaries of components and patterns.
 */
import { commentMd, rewriteRepoLinks, withoutUrls } from "./prose.mjs";
import { archiveUrl, byString, firstSentence, releaseUrl, REPO_URL } from "./util.mjs";

/**
 * @typedef {import("./discovery/index.mjs").Model} Model
 * @typedef {import("./discovery/index.mjs").Component} Component
 * @typedef {import("./discovery/index.mjs").Pattern} Pattern
 */

/** Where the component API convention is documented: the Getting started page. */
export const CONVENTION_LINK = "index.html#component-api";

/** Roadmap milestones that patterns are planned in. */
const MILESTONES = /** @type {Record<string, string>} */ ({
  M3: "Molecules and navigation patterns",
  M3b: "App shell, complex layouts and organisms",
});

/** Brad Frost's Atomic Design, which the component levels follow. */
export const ATOMIC_DESIGN_URL = "https://atomicdesign.bradfrost.com/";

/** Site link to a principle by slug, or the principles index. @param {Model} model @param {string} slug */
export const principleLink = (model, slug) =>
  model.principles.sections.find((s) => s.slug === slug)?.sitePath ?? "principles/index.html";

/** The principles as a numbered list of links. @param {Model} model */
export const principleListMd = (model) => model.principles.sections.map((s, i) => `${i + 1}. [${s.title}](site:${s.sitePath})`).join("\n");

/** @param {Model} model */
export const installMd = (model) => {
  const get = model.version
    ? `The current release is **${model.version}** ([release notes](${releaseUrl(model.version)}), [changelog](site:changelog.html)). Download the [v${model.version} source archive](${archiveUrl(model.version)}), copy its \`css/\` folder into your project and link the entry point:`
    : `Copy \`css/\` from the [repository](${REPO_URL}) into your project and link the entry point:`;
  return `Plain CSS, no build step. ${get}

\`\`\`html
<link rel="stylesheet" href="css/domestic.css">
\`\`\`

Imports are relative, so it works from any path. Paths under \`css/\` are public API ([Agent-friendly by design](site:${principleLink(model, "agent-friendly-by-design")})), versioned with [Semantic Versioning](https://semver.org/spec/v2.0.0.html).`;
};

/** @param {Model} model */
export const layersMd = (model) => `\`css/domestic.css\` declares the [cascade layers](site:${principleLink(model, "cascade-layers")}), lowest priority first. Your unlayered CSS beats all of them.

\`\`\`css
@layer ${model.layers.join(", ")};
\`\`\``;

/** @param {Model} model */
export const themingMd = (model) => `Override semantic \`--dui-*\` tokens on \`:root\`, or on an element with \`data-theme\` ([Theming](site:${principleLink(model, "theming")}), with a live example). Force a scheme with \`data-color-scheme="light"\` or \`"dark"\`.`;

const ATTRIBUTE_SELECTORS_URL = "https://developer.mozilla.org/en-US/docs/Web/CSS/Attribute_selectors";

const REL_URL = "https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Attributes/rel";

/**
 * The layout primitive and utility APIs, as code: `.cluster`, `.grid`, …;
 * an attribute where the API block names one instead of a class (`data-scroll`).
 * @param {Model} model
 */
const classApis = (model) =>
  [...model.layouts, ...model.utilities]
    .map((c) => {
      const attr = !/class="/.test(c.api ?? "") && (c.api ?? "").match(/\b(data-[a-z][\w-]*)/)?.[1];
      return `\`${attr || `.${c.name}`}\``;
    })
    .join(", ");

/**
 * The one-line why of the component API convention: the group README's
 * Our choices bullet about `data-<…>`, after its first sentence.
 * @param {Model} model
 */
function conventionWhy(model) {
  const bullet = Object.values(model.readmes).find((r) => r?.convention)?.convention ?? "";
  const text = bullet.replace(/^\*\*Our choice:\*\*\s*/, "");
  return text.slice(firstSentence(text).length).trim();
}

/** The component API convention, for the Getting started page and README.md. @param {Model} model */
export function conventionMd(model) {
  const why = conventionWhy(model);
  return `Each component exposes one \`data-<component>\` attribute. Its value is space-separated words matched with the [\`~=\` selector](${ATTRIBUTE_SELECTORS_URL}), like [\`rel\`](${REL_URL}): \`data-button="primary small"\`. State uses native attributes and ARIA: \`disabled\`, \`aria-disabled\`, \`aria-busy\`, \`aria-invalid\`.

${why ? `${ourChoiceMd(why)}\n\n` : ""}Layout primitives and utilities: ${classApis(model)}. Base elements need no API.`;
}

/** The convention in one paragraph, for llms.txt. @param {Model} model */
export const conventionShortMd = (model) =>
  `Components: one \`data-<component>\` attribute of space-separated words matched with \`~=\` (\`data-button="primary small"\`), no classes; state via native attributes and ARIA. Layout primitives and utilities: ${classApis(model)}.`;

/** One-line API summary: first word of each API line, then the inline ones. @param {{ api: string | null, apiInline: string[] }} doc a component or a pattern's header doc */
export function apiSummary(doc) {
  const lines = doc.api ? doc.api.split("\n").map((l) => l.trim().split(/\s{2,}/)[0]).filter(Boolean) : [];
  return [...lines, ...doc.apiInline];
}

/**
 * The "Our choice" line, for things no native element or APG pattern covers.
 * @param {string} why Markdown
 */
export const ourChoiceMd = (why) => `**Our choice:** ${why}`;

/** A spec as a Markdown link; its label may contain inline Markdown. @param {{ label: string, url: string }} s */
export const specLink = (s) => `[${s.label}](${s.url})`;

/** Specifications as a list of labelled links. @param {{ label: string, url: string }[]} specs */
export const specListMd = (specs) => specs.map((s) => `- ${specLink(s)}`).join("\n");

/** "Available" or "Coming in M3". @param {Pattern} p */
export const patternStatus = (p) => (p.available ? "Available" : `Coming in ${p.milestone}`);

/** The "Coming in M3" note shown after a planned pattern's sidebar link. @param {Pattern} p */
export const patternNavNote = (p) => (p.available ? "" : `coming in ${p.milestone}`);

/** Patterns in docs order: by milestone, then by title. @param {Model} model */
export const sortedPatterns = (model) => {
  const byTitle = [...model.patterns].sort((a, b) => byString(a.title, b.title));
  return Object.keys(MILESTONES)
    .flatMap((m) => byTitle.filter((p) => p.milestone === m))
    .concat(byTitle.filter((p) => !(p.milestone in MILESTONES)));
};

/** What a pattern follows: its standards, or its Our choice line. @param {Pattern} p */
export const followsMd = (p) => (p.standards.length ? p.standards.map(specLink).join(", ") : ourChoiceMd(p.ourChoice));

/** @param {Pattern} p */
export const patternLine = (p) => `- [${p.title}](site:${p.sitePath}): ${p.summary}${p.available ? "" : ` ${patternStatus(p)}.`}`;

/** A component's one-line summary, without URLs (they are listed under Specifications). @param {Component} c */
export const summaryMd = (c) => commentMd(withoutUrls(c.summary));

/** @param {Component} c */
export const componentLine = (c) => `- [${c.title}](site:${c.sitePath}): ${summaryMd(c)}`;

/** Demo apps on GitHub: name, link, and the first sentence of the README. @param {Model} model */
export const demoListMd = (model) =>
  model.demos.length
    ? model.demos.map((d) => `- **${d.title}** ([\`${d.path}\`](${REPO_URL}/tree/main/${d.path.replace(/\/$/, "")})): ${rewriteRepoLinks(d.description.replace(/\s*\n\s*/g, " "), model)}`).join("\n")
    : "Coming in M5.";
