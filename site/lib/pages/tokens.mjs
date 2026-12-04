/*
 * Token pages: the tokens index, one page per token file with resolved
 * light and dark values and previews, and the Themes page.
 */
import { codeMd } from "../api-table.mjs";
import { findUrls, specName } from "../css-comments.mjs";
import { THEMES_PAGE } from "../discovery/index.mjs";
import { principleLink } from "../fragments.mjs";
import { inline, tokenize } from "../markdown.mjs";
import { commentMd, repoTarget, rewriteRepoLinks, withoutUrls } from "../prose.mjs";
import { sectionPath } from "../taxonomy.mjs";
import { previewKind } from "../tokens.mjs";
import { BLOB_URL, capitalize, escapeHtml, escapeMdCell, mdCode, REPO_URL, THEMES } from "../util.mjs";
import { edit, md } from "./page.mjs";
import { liveExampleBlocks } from "./reference.mjs";

/**
 * @typedef {import("../discovery/index.mjs").Model} Model
 * @typedef {import("./page.mjs").HtmlContext} HtmlContext
 * @typedef {import("./page.mjs").Block} Block
 * @typedef {import("./page.mjs").Page} Page
 */

/** Token pages with their counts and groups. @param {Model} model */
const tokenListMd = (model) =>
  model.tokenFiles
    .map((f) => {
      const n = f.groups.reduce((sum, g) => sum + g.tokens.length, 0);
      return `- [${f.title}](site:${f.sitePath}): ${n} token${n === 1 ? "" : "s"}${f.tier ? `, ${f.tier}` : ""}.`;
    })
    .join("\n");

/**
 * The tier table from PRINCIPLES.md ("| Tier | File | … |"), as written,
 * or "" when it has none.
 * @param {Model} model
 */
function tierTableMd(model) {
  for (const s of model.principles.sections) {
    const table = tokenize(s.body).find((b) => b.type === "table" && /^tier$/i.test(b.rows[0][0]));
    if (table) return `From [${s.title}](site:${s.sitePath}):\n\n${rewriteRepoLinks(table.raw, model)}`;
  }
  return "";
}

/** How a token table's values are shown. @param {Model} model @param {boolean} fallbacks some descriptions come from PRINCIPLES.md */
const resolvedMd = (model, fallbacks) =>
  `**Light** and **Dark** resolve every \`var()\` and take one side of [\`light-dark()\`](https://developer.mozilla.org/en-US/docs/Web/CSS/color_value/light-dark). Previews are decorative.${fallbacks ? ` † marks a description taken from the semantic token table in [Theming](site:${principleLink(model, "theming")}).` : ""}`;

/** @param {Model} model @returns {Page} */
export function tokensIndex(model) {
  const all = model.tokenFiles.flatMap((f) => f.groups.flatMap((g) => g.tokens));
  return {
    path: sectionPath("tokens"),
    inFull: false,
    section: "tokens",
    title: "Tokens",
    heading: "Tokens",
    description: `The two tiers of domestic-ui design tokens: ${all.length} custom properties with their light and dark values.`,
    source: { href: `${REPO_URL}/tree/main/css/tokens`, label: "Browse css/tokens/ on GitHub" },
    blocks: [
      md(`[CSS custom properties](https://developer.mozilla.org/en-US/docs/Web/CSS/--*) on \`:root\`, prefixed \`--dui-\`, in two tiers. Semantic tokens are the public API, and the only ones base, layout and component CSS use (\`npm run lint:tokens\` checks). To theme, override them ([Theming](site:${principleLink(model, "theming")})).`),
      md(`## Token files\n\n${tokenListMd(model)}`),
      ...(tierTableMd(model) ? [md(`## Tiers\n\n${tierTableMd(model)}`)] : []),
    ],
  };
}

/**
 * A paragraph of a token file's header comment as Markdown: code spans for
 * code, repository paths and "PRINCIPLES.md, "Theming"" as links, and its
 * URL as the link of the term it explains ("Label: URL" becomes a link).
 * @param {Model} model
 * @param {string} para
 */
function tokenIntroMd(model, para) {
  const flat = para.replace(/\s+/g, " ").trim();
  const label = flat.match(/^([A-Z][\w ]{0,40}):\s*(https?:\/\/\S+?)\.?$/);
  if (label) return `[${label[1]}](${label[2]}).`;
  const urls = findUrls(flat);
  // Token file comments write code in backticks, so keep those as code spans.
  let out = withoutUrls(flat)
    .split(/(`[^`]+`)/)
    .map((part, i) => (i % 2 ? part : codeMd(part, commentMd)))
    .join("");
  out = out.replace(/`((?:css|examples|web-components)\/[\w./-]+)`/g, (m, path) => `[${m}](${repoTarget(path, model)})`);
  out = out.replace(/`PRINCIPLES\.md`, "([^"]+)"/g, (m, title) => {
    const s = model.principles.sections.find((x) => x.title === title);
    return s ? `[${title}](site:${s.sitePath})` : m;
  });
  if (urls.length === 1) {
    const term = out.match(/`[a-z][\w-]*\(\)`/)?.[0];
    out = term ? out.replace(term, `[${term}](${urls[0]})`) : `${out} ([${specName(urls[0])}](${urls[0]}))`;
  } else for (const url of urls) out += ` [${specName(url)}](${url})`;
  return out;
}

/** @typedef {Model["tokenFiles"][number]} TokenFile @typedef {TokenFile["groups"][number]["tokens"][number]} Token */

/** A token's description: its comment, else its purpose in PRINCIPLES.md, else "". @param {Token} t */
const tokenDescription = (t) => {
  if (t.description) return { text: t.description, from: "comment" };
  return t.purpose ? { text: t.purpose, from: "PRINCIPLES.md" } : { text: "", from: "" };
};

/** The ", resolves to …" tail of a condition line, "" when it resolves to the declared value. @param {Token["conditions"][number]} c @param {(s: string) => string} code */
const resolvesTo = (c, code) => {
  if (c.light !== c.dark) return `, resolves to ${code(c.light)} (light), ${code(c.dark)} (dark)`;
  return c.light === c.value ? "" : `, resolves to ${code(c.light)}`;
};

/** Conditional overrides, as one line each. @param {Token} t @param {boolean} html */
const conditionLines = (t, html) =>
  t.conditions.map((c) => {
    const code = (/** @type {string} */ s) => (html ? `<code>${escapeHtml(s)}</code>` : mdCode(s));
    const resolved = resolvesTo(c, code);
    return `With ${code(c.condition)}: ${code(c.value)}${resolved}.`;
  });

/** A quoted family name made of plain words is the same unquoted ("Cascadia Code" → Cascadia Code). @param {string} value */
const unquoteFamilies = (value) => value.replace(/"([A-Za-z][\w -]*)"/g, "$1");

/**
 * A decorative preview of one value. Values are literal (resolved), never
 * var(), so the dark preview shows the dark value whatever the page scheme.
 * @param {string} kind from previewKind()
 * @param {string} value
 */
function previewHtml(kind, value) {
  const css = kind === "font-family" ? unquoteFamilies(value) : value;
  // A value that would need HTML escaping in the style attribute gets no preview (see previewable()).
  if (kind === "text" || !previewable(css)) return "";
  const style = `--preview: ${css}`;
  if (kind === "color") return `<span class="token-chip" style="${style}"></span>`;
  const text = /^font|line-height|letter-spacing/.test(kind) ? "Aa" : "";
  return `<span class="token-preview" data-preview="${kind}" style="${style}">${text}</span>`;
}

/**
 * A value as code that wraps only at spaces: words with a hyphen
 * (var(--dui-space-3)) are kept whole, so a narrow table scrolls in its
 * region instead of breaking names apart.
 * @param {string} value
 */
const valueCode = (value) =>
  `<code>${value
    .split(" ")
    .map((w) => (w.includes("-") ? `<span class="token-word">${escapeHtml(w)}</span>` : escapeHtml(w)))
    .join(" ")}</code>`;

/**
 * True when a value can go into style="--preview: …" as-is: no character
 * that needs an HTML entity, and no ";" (html-validate's no-inline-style
 * splits declarations on ";", entities included).
 * @param {string} value
 */
const previewable = (value) => !/[&<>"';]/.test(value);

/**
 * The preview cell: one sample, or light then dark when they differ (and
 * always both for colors). Decorative: the Light and Dark cells of the
 * same row hold the values as text.
 * @param {Token} t
 */
function previewCell(t) {
  const shown = previewKind(t);
  const kind = previewable(shown === "font-family" ? unquoteFamilies(t.light) : t.light) ? shown : "text";
  if (kind === "text") return '<span class="token-text-only" data-text="muted">None</span>';
  const one = (/** @type {"light" | "dark"} */ scheme) => `<span class="token-sample" data-color-scheme="${scheme}"><span aria-hidden="true">${previewHtml(kind, t[scheme])}</span></span>`;
  return t.light === t.dark && kind !== "color" ? one("light") : `${one("light")}${one("dark")}`;
}

/**
 * The page of one token file: intro, filter, then one table per group.
 * @param {Model} model
 * @param {TokenFile} f
 * @returns {Page}
 */
export function tokenFilePage(model, f) {
  const count = f.groups.reduce((n, g) => n + g.tokens.length, 0);
  const fileLink = `[\`${f.path}\`](${BLOB_URL}${f.path})`;
  const intro = [f.tier ? `**${capitalize(f.tier)}.** ` : "", f.intro.split("\n\n").map((p) => tokenIntroMd(model, p)).join("\n\n")].join("");
  const short = f.title.toLowerCase();

  /** @type {Block} */
  const filter = {
    md: "",
    html: () => `<search class="token-filter" data-token-filter hidden>
<label for="token-filter">Filter tokens</label>
<input type="search" id="token-filter" autocomplete="off" spellcheck="false" aria-describedby="token-filter-hint">
<p id="token-filter-hint" data-text="small">Matches names, values and descriptions.</p>
</search>
<p class="token-filter-status" role="status" data-token-filter-status></p>`,
  };

  const groupBlock = (/** @type {TokenFile["groups"][number]} */ g) => {
    const note = g.note ? `${commentMd(capitalize(g.note)).replace(/([^.])$/, "$1.")}` : "";
    const descMd = (/** @type {Token} */ t) => {
      const d = tokenDescription(t);
      return [d.text ? `${d.text}${d.from === "PRINCIPLES.md" ? " †" : ""}` : "No description yet.", ...conditionLines(t, false)].join(" ");
    };
    const tableMd = [
      "| Token | Light | Dark | Description |",
      "| --- | --- | --- | --- |",
      ...g.tokens.map((t) => `| ${[mdCode(t.name), mdCode(t.light), mdCode(t.dark), descMd(t)].map(escapeMdCell).join(" | ")} |`),
    ].join("\n");
    return {
      md: `## ${g.name}\n\n${note ? `${note}\n\n` : ""}${tableMd}`,
      html: (/** @type {HtmlContext} */ ctx) => {
        const rows = g.tokens.map((t) => {
          const d = tokenDescription(t);
          const text = d.text
            ? `${d.from === "comment" ? inline(commentMd(d.text)) : inline(d.text)}${d.from === "PRINCIPLES.md" ? ' <span data-text="muted">†</span>' : ""}`
            : '<span class="token-missing">No description yet</span>';
          const conditions = conditionLines(t, true).map((l) => `<br>${l}`).join("");
          // How the file writes it, when that is not already the light or dark value.
          const written = t.value !== t.light || t.value !== t.dark ? `<br><span data-text="small muted">Written as <code>${escapeHtml(t.value)}</code></span>` : "";
          return `<tr><th scope="row"><code>${escapeHtml(t.name)}</code></th><td>${previewCell(t)}</td><td>${valueCode(t.light)}</td><td>${valueCode(t.dark)}</td><td>${text}${conditions}${written}</td></tr>`;
        });
        const head = ["Token", "Preview", "Light", "Dark", "Description"].map((h) => `<th scope="col">${h}</th>`).join("");
        const heading = ctx.heading(2, g.name);
        const id = heading.match(/ id="([^"]+)"/)?.[1] ?? "";
        return `<div class="token-group" data-token-group>
${heading}
${note ? `<p>${inline(note)}</p>\n` : ""}<div data-scroll="inline" tabindex="0" role="region" aria-labelledby="${id}">
<table class="token-table" aria-labelledby="${id}">
<thead>
<tr>${head}</tr>
</thead>
<tbody>
${rows.join("\n")}
</tbody>
</table>
</div>
</div>`;
      },
    };
  };

  return {
    path: f.sitePath,
    section: "tokens",
    wide: true,
    title: f.title,
    heading: f.title,
    description: `All ${count} ${short} in ${f.path}${f.tier ? ` (${f.tier})` : ""}, with resolved light and dark values.`,
    source: edit(f.path),
    blocks: [
      md(`${intro}\n\n${count} tokens in ${fileLink}. ${resolvedMd(model, f.groups.some((g) => g.tokens.some((t) => tokenDescription(t).from === "PRINCIPLES.md")))}`),
      filter,
      ...f.groups.map(groupBlock),
    ],
  };
}

/**
 * The Themes page: how to load a theme, a radio group for the preview,
 * the themes side by side (snippets from examples/themes.html), and one
 * generated table per theme of the tokens it changes.
 * @param {Model} model
 * @returns {Page}
 */
export function themesPage(model) {
  const snippets = model.principleSnippets[THEMES_PAGE] ?? [];
  const tables = model.themes.map(
    (d) => `### ${d.title}

[\`${d.file}\`](${BLOB_URL}${d.file}), \`data-theme="${d.id}"\`.

| Token | Default | ${d.title} |
| --- | --- | --- |
${d.tokens.map((t) => `| \`${t.name}\` | ${t.default ? mdCode(t.default) : "none"} | ${mdCode(t.value)} |`).join("\n")}`,
  );
  const picker = `<fieldset class="docs-theme-picker" data-theme-picker hidden>
<legend>Preview theme</legend>
${[{ id: "", title: "Default" }, ...THEMES].map((t) => `<label><input type="radio" name="preview-theme" value="${t.id}"${t.id ? "" : " checked"}> ${t.title}</label>`).join("\n")}
</fieldset>`;
  return {
    path: THEMES_PAGE,
    section: "principles",
    title: "Prebuilt themes",
    heading: "Prebuilt themes",
    navLabel: "Themes",
    description: "Four opt-in themes, calm, soft, compact and neutral, each one CSS file of semantic token overrides, and the tokens each one changes.",
    source: edit("css/themes/README.md"),
    blocks: [
      md(`Four opt-in themes ship in \`css/themes/\`. \`css/domestic.css\` imports none of them. Link one after \`css/domestic.css\` and set \`data-theme\` to its name on \`:root\` or any element; scopes nest. Each file sets semantic tokens only, with light and dark values. How themes work and how to write your own: [Theming](site:${principleLink(model, "theming")}).

\`\`\`html
<html lang="en" data-theme="soft">
  <head>
    <link rel="stylesheet" href="css/domestic.css">
    <link rel="stylesheet" href="css/themes/soft.css">
  </head>
\`\`\`

The theme menu in the app bar of these docs applies a theme to every page and remembers it in this browser.`),
      { md: "", html: () => picker },
      ...liveExampleBlocks(model, snippets),
      md(`## Tokens each theme changes\n\nGenerated from the theme files and \`css/tokens/semantic.css\`.\n\n${tables.join("\n\n")}`),
    ],
    snippets,
  };
}
