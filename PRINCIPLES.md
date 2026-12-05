# Principles

domestic-ui packages existing web standards and well-known patterns. Nothing here is
original. The rules below come from the [WHATWG HTML Living Standard](https://html.spec.whatwg.org/multipage/),
the [W3C CSS specifications](https://www.w3.org/Style/CSS/specs.en.html),
[WCAG 2.2](https://www.w3.org/TR/WCAG22/), the
[ARIA Authoring Practices Guide (APG)](https://www.w3.org/WAI/ARIA/apg/) and
[MDN Web Docs](https://developer.mozilla.org/). Where we had to pick between valid
options, the pick is labeled **Our choice:** with one line saying why.

## 1. Native element first

- Use the HTML element that already has the semantics and behavior you need:
  `<button>`, `<a href>`, `<dialog>`, `<details>`, `<label>`, `<fieldset>`, `<table>`.
  This is the [first rule of ARIA use](https://www.w3.org/TR/using-aria/#rule1) in W3C *Using ARIA*.
- Add ARIA only when native HTML cannot express something, and only in the ways
  [ARIA in HTML](https://www.w3.org/TR/html-aria/) allows. Never add a role an element
  already has (see the [document conformance rules](https://www.w3.org/TR/html-aria/#docconformance)).
- When an interactive widget has no native element, follow its
  [APG pattern](https://www.w3.org/WAI/ARIA/apg/patterns/) exactly.
- Native behavior beats script: open a `<dialog>` with
  [`showModal()`](https://developer.mozilla.org/en-US/docs/Web/API/HTMLDialogElement/showModal)
  or [invoker commands](https://developer.mozilla.org/en-US/docs/Web/API/Invoker_Commands_API)
  so the browser handles focus, <kbd>Esc</kbd> and inertness.

## 2. Agent-friendly by design

Humans and coding agents should be able to write a whole view from this document alone.

- **Predictable markup.** Plain semantic HTML gets the full look. No wrapper `div`s or
  classes are needed for base elements.
- **One API per thing.** Each layout primitive, utility or component has one documented
  class or attribute, tuned with custom properties, never with modifier classes.
  The API is written in a comment at the top of its CSS file.
- **Paths are API.** `css/domestic.css` and every file under `css/` keep their paths.
  Renaming or moving a file is a breaking change (see [Versioning](CONTRIBUTING.md#versioning)).
- **No hidden JS behavior.** CSS never depends on script. Any script an example uses is
  inline, short, and commented, or one of the documented [web components](web-components/README.md).
- **Our choice:** class and attribute APIs over custom elements, because they work with
  any templating language and need no JavaScript. Custom elements are used only for behavior
  HTML cannot do, and enhance markup that already works without them.

## 3. Accessibility baseline: WCAG 2.2 AA

Every example must pass, and every token pair is tested against, these criteria:

| Topic | Rule | Source |
| --- | --- | --- |
| Text contrast | 4.5:1 for body text, in light **and** dark | [1.4.3 Contrast (Minimum)](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html) |
| Non-text contrast | 3:1 for the boundaries of fields, selects, checkboxes, radios and switches, and for the focus indicator. A button with a visible text label is identified by its label, so its border is not required to reach 3:1 | [1.4.11 Non-text Contrast](https://www.w3.org/WAI/WCAG22/Understanding/non-text-contrast.html) |
| Links | Links keep their underline; color is never the only cue | [1.4.1 Use of Color](https://www.w3.org/WAI/WCAG22/Understanding/use-of-color.html) |
| Focus visible | Every focusable element shows a `:focus-visible` outline | [2.4.7 Focus Visible](https://www.w3.org/WAI/WCAG22/Understanding/focus-visible.html) |
| Focus not obscured | `scroll-padding` keeps focused elements clear of sticky edges | [2.4.11 Focus Not Obscured (Minimum)](https://www.w3.org/WAI/WCAG22/Understanding/focus-not-obscured-minimum.html) |
| Focus appearance (AAA, optional) | The default 3px solid ring at 3:1, hugging the edge, aims to meet it | [2.4.13 Focus Appearance](https://www.w3.org/WAI/WCAG22/Understanding/focus-appearance.html) |
| Target size | Controls are at least 36px tall and rows 32px (32px and 28px with `data-density="compact"`, see [Density](explainers/density.md); 44px under a coarse pointer), above the 24px minimum | [2.5.8 Target Size (Minimum)](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html) |
| Reduced motion | Under `prefers-reduced-motion: reduce` movement stops and fades stay; `data-motion="none"` turns transitions off (see [Motion](PRINCIPLES.md#6-motion)) | [MDN `prefers-reduced-motion`](https://developer.mozilla.org/en-US/docs/Web/CSS/@media/prefers-reduced-motion), [2.3.3 Animation from Interactions](https://www.w3.org/WAI/WCAG22/Understanding/animation-from-interactions.html) |
| Color scheme | `color-scheme: light dark` plus [`light-dark()`](https://developer.mozilla.org/en-US/docs/Web/CSS/color_value/light-dark) in every semantic color | [MDN `color-scheme`](https://developer.mozilla.org/en-US/docs/Web/CSS/color-scheme) |
| Forced colors | Borders and outlines switch to system colors | [MDN `forced-colors`](https://developer.mozilla.org/en-US/docs/Web/CSS/@media/forced-colors) |

- Never remove an outline without a visible replacement.
- Forms: every control has a `<label>`. Groups use `<fieldset>` and `<legend>`
  ([W3C forms tutorial](https://www.w3.org/WAI/tutorials/forms/)).
- Tables: a `<caption>` and `th` with `scope` ([W3C tables tutorial](https://www.w3.org/WAI/tutorials/tables/)).
- Images: meaningful `alt` text ([W3C images tutorial](https://www.w3.org/WAI/tutorials/images/)).
- Force a scheme on the page or any subtree with `data-color-scheme="light"` or `"dark"`, or flip a band to the other scheme from the page around it with `data-surface="inverse"`. Use these, not hand-set color tokens, for a dark band on a light page. Tokens derived from the text color (muted text, hairlines, links) follow the scheme, not a hand-set `--dui-color-text`.

## 4. Cascade layers

`css/domestic.css` declares the order once, before anything else
([`@layer` on MDN](https://developer.mozilla.org/en-US/docs/Web/CSS/@layer),
[CSS Cascade 5](https://www.w3.org/TR/css-cascade-5/#layering)):

```css
@layer reset, tokens, base, layout, components, utilities;
```

Later layers win over earlier ones regardless of selector specificity, and **your own
unlayered CSS beats all of them**, so overriding never needs `!important` or specificity tricks.

| Layer | Contents |
| --- | --- |
| `reset` | A modest reset: `box-sizing`, zero margins, block media, inherited form fonts |
| `tokens` | Primitive and semantic custom properties |
| `base` | Native elements: typography, lists, tables, forms, buttons, dialog, details, focus |
| `layout` | `.stack`, `.cluster`, `.grid`, `[data-scroll]` and the page layouts (list-detail, split, dashboard, action bar, app shell) |
| `components` | Atoms in `css/components/atoms/` (M2), molecules in `css/components/molecules/` (M3a) and organisms in `css/components/organisms/` (M3b). See the [atoms index](css/components/atoms/README.md), the [molecules index](css/components/molecules/README.md) and the [organisms index](css/components/organisms/README.md) |
| `utilities` | Single-purpose helpers such as `.visually-hidden`; last so they always apply |

**Our choice:** this order, because each layer only refines the ones before it, and a
utility should beat a component the way an inline override would.

## 5. Theming

### Two tiers of tokens

All tokens are [custom properties](https://www.w3.org/TR/css-variables-1/) on `:root`
with the `--dui-` prefix.

| Tier | File | Named by | Example | Public? |
| --- | --- | --- | --- | --- |
| Primitive | `css/tokens/primitives.css` | What it is | `--dui-color-indigo-9: oklch(53% 0.215 272);` `--dui-space-5: 1rem;` | No. Internal, may change in any release. |
| Semantic | `css/tokens/semantic.css` | What it is for | `--dui-color-accent: light-dark(var(--dui-color-neutral-12), var(--dui-color-neutral-dark-12));` | **Yes.** The stable theming API. |

**Base, layout, utility and component CSS reference only semantic tokens.** They never use
primitives and never hard-code colors or sizes (`0`, `1px` hairlines, percentages, `fr`,
`currentcolor`, `inherit`, `transparent` and system colors are fine). `npm test` enforces
this with `scripts/check-tokens.mjs` (`npm run lint:tokens`), which also rejects literal
colors in `semantic.css`.

**Our choice:** the `--dui-` prefix, so tokens never collide with your own custom properties.

### Color

Color primitives are [`oklch()`](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Values/color_value/oklch) in [OKLCH](https://www.w3.org/TR/css-color-4/#ok-lab) (CSS Color 4), inside the sRGB gamut. Neutral and indigo each have 12 steps in light and in dark. The step number is the role:

| Step | Role |
| --- | --- |
| 1 | Page |
| 2 | Raised |
| 3 | Sunken or element |
| 4 | Hover |
| 5 | Active or selected |
| 6 | Subtle border |
| 7 | Border |
| 8 | Control border |
| 9 | Solid |
| 10 | Solid hover |
| 11 | Muted or accent text |
| 12 | Text |

On a Display P3 screen ([`@media (color-gamut: p3)`](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/At-rules/@media/color-gamut)) the accent solids (indigo 9 and 10) and the status solids (step 9) take more chroma at the same lightness and hue: the sRGB chroma times how much further P3 reaches there, so they are as saturated relative to P3 as they are to sRGB, and stay inside it ([gamut mapping](https://www.w3.org/TR/css-color-4/#gamut-mapping)). Contrast pairs keep their ratios, and `npm test` checks them with P3 emulated. Text steps (11 and 12) and neutrals do not change. [Geist](https://vercel.com/geist/colors) also uses P3 where supported, for comparison.

Red, green, amber and blue have steps 3, 9 and 11. [Radix Colors](https://www.radix-ui.com/colors/docs/palette-composition/understanding-the-scale) numbers a scale the same way. [Tailwind v4](https://tailwindcss.com/docs/colors) and [Geist](https://vercel.com/geist/colors) also ship OKLCH ramps. Those are other systems, for comparison.

**Our choice:** the default is warm paper. Neutrals are ivory on the pale steps and brown ink on step 12 (hue 85 toward 45, chroma 0.035 at most), and step 2 (raised) is lighter than step 1 (the page), so cards and panels sit on the page like brighter paper. `--dui-color-primary` is neutral step 12, the ink (brown on a light page, ivory on a dark one), and `--dui-color-primary-contrast` is the paper on that fill. `--dui-color-primary-hover` is a [relative color](https://www.w3.org/TR/css-color-5/#relative-colors) of the primary ([MDN](https://developer.mozilla.org/en-US/docs/Web/CSS/Guides/Colors/Using_relative_colors)), so it keeps the primary's hue. Primary buttons and `type="submit"` read these three. The accent is clay, `oklch(57% 0.17 42)`, the same in both schemes: links (as the accent text), focus, checks, switches and selection. Titles (h1 to h3) use the transitional serif stack (`--dui-font-display`), and a dotted grid (`--dui-pattern-image`) sits on the page and an app shell's frame. The earlier achromatic look, closer to [shadcn/ui's neutral theme](https://ui.shadcn.com/docs/theming), is the opt-in `neutral` theme. `--dui-color-accent-indigo` keeps an indigo solid for themes such as calm.

`--dui-color-accent-text` is a relative color of `--dui-color-accent`: the same hue, with lightness and chroma set for [1.4.3 Contrast (Minimum)](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html). `--dui-color-link` points at it. `--dui-color-focus` is the accent solid in light and the accent text in dark, so the ring meets [1.4.11 Non-text Contrast](https://www.w3.org/WAI/WCAG22/Understanding/non-text-contrast.html) on a dark page. **Our choice:** an achromatic accent (chroma 0, fading in up to 0.02) instead gives the text color for `--dui-color-accent-text` and a mid gray at 3:1 for the focus ring, so the neutral default looks like shadcn/ui's while a hued accent behaves as before. The ring is 3px and hugs the edge, like shadcn/ui's, but opaque rather than a translucent halo, so it keeps 3:1. `--dui-color-accent-hover` and `--dui-color-accent-surface` are derived from the accent too, so a theme that sets only `--dui-color-accent` still gets a matching link, hover and tint. `--dui-color-accent-contrast` is white, except on the neutral dark accent, where it is the dark page color.

`--dui-color-border` is the ink at about 14% alpha, a warm hairline. `--dui-color-border-control` stays an opaque step at 3:1 for fields, selects, checkboxes, radios and switches, whose boundary is what shows where to click or type. **Our choice:** the secondary button's border, `--dui-color-border-button`, is a softer step, because its visible text label identifies it and [1.4.11](https://www.w3.org/WAI/WCAG22/Understanding/non-text-contrast.html) asks for 3:1 only for the visual information needed to identify a component. `--dui-color-shadow` is a warm brown at low alpha.

Light and dark values use [`light-dark()`](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Values/color_value/light-dark) ([CSS Color 5](https://www.w3.org/TR/css-color-5/)). `tests/contrast.js` checks the pairs below, and the status and code colors, against these thresholds. It takes a theme scope, so another theme can reuse it.

### A theme is a semantic-token override

No build step. Override semantic tokens on `:root` for the whole page, or on any element
with a `data-theme` attribute or a `theme-*` class to scope it:

```css
[data-theme="forest"] {
  --dui-color-surface: light-dark(#f7f5ef, #141a16);
  --dui-color-text: light-dark(#1d2a22, #e4ebe3);
  --dui-color-accent: light-dark(#2f6b3f, #7fcf95);
  --dui-color-accent-contrast: light-dark(#fff, #0f1a13);
  --dui-color-primary: light-dark(#173528, #d7f5e3);
  --dui-color-primary-contrast: light-dark(#fff, #0f1a13);
}
```

```html
<section data-theme="forest">…</section>
```

[`examples/theming.html`](examples/theming.html) shows a full scoped theme next to the default.

A theme has three inputs: the neutrals (surface and text), the accent, and contrast. Linear builds its themes from
the same trio ([how they redesigned the UI](https://linear.app/blog/how-we-redesigned-the-linear-ui)), for comparison.
`--dui-contrast` (default `1`) is the contrast input. Above `1`, `--dui-color-text-muted` moves toward
`--dui-color-text` with [`color-mix()`](https://developer.mozilla.org/en-US/docs/Web/CSS/color_value/color-mix)
(halfway at `1.5`), the alpha of `--dui-color-border` scales through a
[relative color](https://www.w3.org/TR/css-color-5/#relative-colors), and `--dui-tint-amount` and
`--dui-border-tint-amount` scale, so tinted surfaces and borders stand out more.
[`prefers-contrast: more`](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/At-rules/@media/prefers-contrast)
sets it to `1.5`, and so does `data-contrast="more"` on any element for its subtree. An empty `data-contrast`
scopes your own value. Forced colors are handled separately. Our choice: below `1` only hairlines and tints
soften and muted text never moves, and there is no "less" value, so text stays at 4.5:1
([1.4.3](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html)) and control boundaries at 3:1
([1.4.11](https://www.w3.org/WAI/WCAG22/Understanding/non-text-contrast.html)) at every setting. `npm test`
checks the pairs at 0.8, 1 and 1.5. A theme that sets `--dui-color-text-muted` or `--dui-color-border` itself
(the soft theme does) takes those values as they are.
Shape has one knob: `--dui-radius-scale` multiplies `--dui-radius-control` (8px) and
`--dui-radius-surface` (12px). `0` gives square corners and `1.5` rounder ones, while pills stay round.
Radix Themes has the same idea ([`--radius-factor`](https://www.radix-ui.com/themes/docs/theme/radius)), for comparison.

Nested corners are concentric: an item inside a rounded container takes the container's radius less the
padding between them, never below 0, so the two curves share a centre. `--dui-radius-nested` is
`max(0px, calc(--dui-radius-surface - --dui-space-gap-tight))`, used by menu items, listbox options and the
links in a horizontal nav dropdown ([`border-radius`](https://developer.mozilla.org/en-US/docs/Web/CSS/border-radius),
[`calc()`](https://developer.mozilla.org/en-US/docs/Web/CSS/calc), [`max()`](https://developer.mozilla.org/en-US/docs/Web/CSS/max)).
It follows `--dui-radius-scale` and density, and at scale `0` it is square. Apple's
[2025 design language](https://www.apple.com/newsroom/2025/06/apple-introduces-a-delightful-and-elegant-new-software-design/)
and Vercel's [Web Interface Guidelines](https://vercel.com/design/guidelines) ask for the same, for comparison.
Our choice: nav rows in a sidebar, code blocks in cards and the floating panels keep their own radii, because
their padding is as large as the outer radius or larger, so the concentric value would be square.
Type has one opt-in: link `css/fonts/inter.css` and set `--dui-font-body: Inter, system-ui, sans-serif` to use the
self-hosted Inter instead of the system stack (see "Opinions we hold"). Nothing else changes.
Check your theme's contrast in both schemes. `tests/tokens.spec.js` shows how.

### Prebuilt themes

Four opt-in themes ship in `css/themes/`. `css/domestic.css` imports none of them, so the default ships no
extra bytes. Link one after `css/domestic.css` and put its name in `data-theme` on `:root` or any element
([`examples/themes.html`](examples/themes.html)). Each file sets semantic tokens only (`npm run lint:tokens`
checks it), with light and dark values, so scopes nest, and forced colors keep the base behavior.

| Theme | `data-theme` | Tokens it changes |
| --- | --- | --- |
| Calm | `calm` | `--dui-color-accent` is `--dui-color-accent-indigo`, and `--dui-color-primary`, `-primary-hover` and `-primary-contrast` follow it (white text), so links and focus are indigo too; `--dui-color-shadow` tinted with the accent hue. Radius and density stay the default. |
| Soft | `soft` | Warm neutrals (hue 70, chroma 0.02 at most) for every surface, text and border token; `--dui-color-accent` terracotta `oklch(55% 0.15 40)` as the primary with white text; `--dui-radius-scale` 1.5 (12 / 18px); `--dui-density-scale` 1.25 (roomier padding); `--dui-elevation-strength` 80% and a warm `--dui-color-shadow`. |
| Compact | `compact` | `--dui-color-accent` blue `oklch(53% 0.15 250)`; `--dui-radius-scale` 0.25 (2 / 3px); `--dui-density-scale` 0 (32px controls, 44px under a coarse pointer); `--dui-elevation-strength` 35%, so hairlines carry the edges. |
| Neutral | `neutral` | The achromatic look that was the default before ivory: white page (chroma 0) and near-black text for every surface, text and border token; `--dui-color-accent` and `--dui-color-primary` are the text color, so links read as underlined text; `--dui-color-surface-frame` raised; cards and the content panel on the page color; sans titles (`--dui-font-display` is `--dui-font-heading`); no page pattern (`--dui-pattern-image: none`). Muted text and hairlines still follow `--dui-contrast`. |

To write your own, copy one of these files: keep the `@layer` statement and the `@layer tokens` block,
set only semantic tokens, give each color a light and a dark value, and add your scope to
`registerContrastTests` in `tests/tokens.spec.js`. **Our choice:** each file repeats the layer order and
puts its overrides in the tokens layer, so it works linked before or after `css/domestic.css` and your
unlayered CSS still wins. Themes never change type sizes. Density changes spacing and targets only.
Radix Themes, shadcn/ui and Carbon ship themes the same way, as token sets, for comparison.

A few semantic tokens are defined in terms of others (`--dui-color-accent-text`,
`--dui-color-link`, `--dui-color-focus`, `--dui-color-accent-hover` and
`--dui-color-accent-surface` follow `--dui-color-accent`; `--dui-color-primary-hover`
follows `--dui-color-primary`; the badge tints `--dui-color-*-surface` mix a tone into
`--dui-color-surface`). A custom property's `var()` is
resolved on the element that declares it ([CSS Variables, "Resolving dependency cycles"](https://www.w3.org/TR/css-variables-1/#cycles)),
so these, plus `color`, `background-color` and `font-family`, are re-applied on every
`[data-theme]`, `.theme-*` and `[data-color-scheme]` element.
**Our choice:** `data-theme` (or a `theme-*` class) as the single scoping API, so one attribute
makes an element a theme root. An override on any other selector (say `.sidebar`) still
reaches properties that read the token directly on an element (borders, buttons, links,
headings, controls), but not inherited text color, background or derived tokens. Add
`data-theme` to that element to get the full effect.

### Semantic tokens (public API)

Renaming or removing a semantic token is a **breaking change** (see [Versioning](CONTRIBUTING.md#versioning)). Primitives are internal and
may change. Fluid `--dui-step-*` values are `clamp()` expressions. See `primitives.css`.

| Token | Purpose | Default (primitive, light / dark) |
| --- | --- | --- |
| `--dui-color-surface` | Page and control background: ivory paper (neutral step 1) | light: `neutral-1` (`oklch(96.6% 0.012 85)`)<br>dark: `neutral-dark-1` (`oklch(18.5% 0.012 55)`) |
| `--dui-color-surface-raised` | Brighter paper on the page: cards, panels, table row hover (step 2) | light: `neutral-2` (`oklch(98.8% 0.006 85)`)<br>dark: `neutral-dark-2` (`oklch(21.5% 0.014 55)`) |
| `--dui-color-surface-sunken` | Recessed areas: code, button hover (step 3) | light: `neutral-3` (`oklch(93.8% 0.014 82)`)<br>dark: `neutral-dark-3` (`oklch(22% 0.015 55)`) |
| `--dui-color-surface-hover` | Hover fill of quiet buttons, nav, menu and listbox rows (step 4) | light: `neutral-4` (`oklch(92.4% 0.016 80)`)<br>dark: `neutral-dark-4` (`oklch(27% 0.016 55)`) |
| `--dui-color-surface-active` | Pressed fill of quiet buttons (step 5) | light: `neutral-5` (`oklch(89.8% 0.018 78)`)<br>dark: `neutral-dark-5` (`oklch(31% 0.018 55)`) |
| `--dui-color-surface-frame` | Background of an app shell's frame: the app bar and sidebars sit on it, around the main content panel | `--dui-color-surface` |
| `--dui-color-text` | Body text: the ink (step 12) | light: `neutral-12` (`oklch(28% 0.035 45)`)<br>dark: `neutral-dark-12` (`oklch(95% 0.012 85)`) |
| `--dui-color-text-muted` | Secondary text, captions, list markers (step 11, still 4.5:1). Above `--dui-contrast` 1 it moves toward `--dui-color-text` | light: `neutral-11` (`oklch(49% 0.03 55)`)<br>dark: `neutral-dark-11` (`oklch(75% 0.02 70)`) |
| `--dui-color-border` | Decorative hairline: the ink at about 14% alpha, times `--dui-contrast` | light: `neutral-12` at 14% (`oklch(28% 0.035 45 / 14%)`)<br>dark: `neutral-dark-12` at 12% (`oklch(95% 0.012 85 / 12%)`) |
| `--dui-color-border-control` | Boundaries of fields, selects, checkboxes, radios and switches (step 8, 3:1) | light: `neutral-8` (`oklch(57% 0.03 60)`)<br>dark: `neutral-dark-8` (`oklch(57% 0.025 60)`) |
| `--dui-color-border-control-hover` | Field border on hover (step 9) | light: `neutral-9` (`oklch(50% 0.03 55)`)<br>dark: `neutral-dark-9` (`oklch(66% 0.022 65)`) |
| `--dui-color-border-button` | Secondary button border (step 6): softer, because the visible label identifies the button | light: `neutral-6` (`oklch(86% 0.02 75)`)<br>dark: `neutral-dark-6` (`oklch(35% 0.02 55)`) |
| `--dui-color-primary` | Primary action fill: the ink (neutral step 12) | light: `neutral-12` (`oklch(28% 0.035 45)`)<br>dark: `neutral-dark-12` (`oklch(95% 0.012 85)`) |
| `--dui-color-primary-contrast` | Text on the primary fill: paper on ink | light: `neutral-2` (`oklch(98.8% 0.006 85)`)<br>dark: `neutral-dark-1` (`oklch(18.5% 0.012 55)`) |
| `--dui-color-accent` | Accent solid for selection, checks, switches and focus, and the hue of links: clay | `clay-9` (`oklch(57% 0.17 42)`) |
| `--dui-color-accent-indigo` | An indigo accent solid, more vivid on a Display P3 screen; the calm theme's accent | light: `indigo-9` (`oklch(53% 0.215 272)`)<br>dark: `indigo-dark-9` (`oklch(53% 0.215 272)`) |
| `--dui-color-accent-contrast` | Text on the accent fill, white in both schemes | `white` (`oklch(100% 0 0)`) |
| `--dui-color-link-visited` | Visited links | light: `purple-11` (`oklch(46.2% 0.195 299)`)<br>dark: `purple-dark-11` (`oklch(80.1% 0.127 306)`) |
| `--dui-color-danger` | Errors, :user-invalid borders (red step 11) | light: `red-11` (`oklch(48% 0.16 27)`)<br>dark: `red-dark-11` (`oklch(80% 0.114 27)`) |
| `--dui-color-success` | Success messages (green step 11) | light: `green-11` (`oklch(47% 0.128 150)`)<br>dark: `green-dark-11` (`oklch(80% 0.12 150)`) |
| `--dui-color-warning` | Warning badges and messages (amber step 11) | light: `amber-11` (`oklch(47% 0.098 75)`)<br>dark: `amber-dark-11` (`oklch(80% 0.12 75)`) |
| `--dui-color-info` | Informational alerts and toasts (blue step 11, separate from the accent, so a brand color never reads as a status) | light: `blue-11` (`oklch(48% 0.12 245)`)<br>dark: `blue-dark-11` (`oklch(80% 0.108 245)`) |
| `--dui-color-mark` | mark and ::selection background | light: `yellow-3` (`oklch(95.3% 0.093 99)`)<br>dark: `yellow-dark-9` (`oklch(83.4% 0.141 97)`) |
| `--dui-color-mark-text` | Text on mark | `neutral-12` (`oklch(28% 0.035 45)`) |
| `--dui-color-backdrop` | dialog::backdrop | light: `black-a40` (`oklch(0% 0 0 / 40%)`)<br>dark: `black-a60` (`oklch(0% 0 0 / 60%)`) |
| `--dui-color-shadow` | Shadow color: warm brown at low alpha | light: `neutral-shadow` (`oklch(30% 0.04 45 / 10%)`)<br>dark: `neutral-dark-shadow` (`oklch(10% 0.02 45 / 50%)`) |
| `--dui-color-code-keyword` | JS keywords and CSS at-rules in highlighted code (4.5:1 on surface-sunken) | light: `purple-11` (`oklch(46.2% 0.195 299)`)<br>dark: `purple-dark-11` (`oklch(80.1% 0.127 306)`) |
| `--dui-color-code-string` | Strings and HTML attribute values in highlighted code (4.5:1 on surface-sunken) | light: `green-11` (`oklch(47% 0.128 150)`)<br>dark: `green-dark-11` (`oklch(80% 0.12 150)`) |
| `--dui-color-code-comment` | Comments in highlighted code (4.5:1 on surface-sunken) | light: `neutral-11` (`oklch(49% 0.03 55)`)<br>dark: `neutral-dark-11` (`oklch(75% 0.02 70)`) |
| `--dui-color-code-tag` | HTML tag names and CSS selectors in highlighted code (4.5:1 on surface-sunken) | light: `blue-11` (`oklch(48% 0.12 245)`)<br>dark: `blue-dark-11` (`oklch(80% 0.108 245)`) |
| `--dui-color-code-attribute` | HTML attribute names in highlighted code (4.5:1 on surface-sunken) | light: `amber-11` (`oklch(47% 0.098 75)`)<br>dark: `amber-dark-11` (`oklch(80% 0.12 75)`) |
| `--dui-color-code-property` | CSS and JS properties in highlighted code (4.5:1 on surface-sunken) | light: `teal-11` (`oklch(49.1% 0.081 203)`)<br>dark: `teal-dark-11` (`oklch(77.3% 0.099 203)`) |
| `--dui-color-code-number` | Numbers and units in highlighted code (4.5:1 on surface-sunken) | light: `red-11` (`oklch(48% 0.16 27)`)<br>dark: `red-dark-11` (`oklch(80% 0.114 27)`) |
| `--dui-color-code-punctuation` | Brackets, braces and separators in highlighted code (4.5:1 on surface-sunken) | light: `neutral-punctuation` (`oklch(37% 0.03 45)`)<br>dark: `neutral-dark-punctuation` (`oklch(84% 0.015 75)`) |
| `--dui-font-body` | Body font stack | `--dui-font-stack-system-ui` (`system-ui`, `-apple-system`, `"Segoe UI Variable Text"`, `"Segoe UI"`, Roboto, `"Noto Sans"`, `"Helvetica Neue"`, Arial, `sans-serif`) |
| `--dui-font-mono` | Code font stack | `--dui-font-stack-monospace` (`ui-monospace`, …, `monospace`) |
| `--dui-font-weight-body` | Body weight | `font-weight-400` (400) |
| `--dui-font-weight-strong` | strong, legends, th | `font-weight-600` (600) |
| `--dui-font-weight-ui` | Interface labels: buttons, nav rows and field labels | `font-weight-500` (500) |
| `--dui-font-weight-heading` | h1–h6 | `font-weight-600` (600) |
| `--dui-step--1` | small, captions, and the UI text size | `font-size-0-875` (0.875rem, 14px) |
| `--dui-step-0` | Body text, h6 | `font-size-1` (1rem) |
| `--dui-step-1` | h5 | `font-size-1-125` (1.125rem) |
| `--dui-step-2` | h4 | `font-size-1-375` (1.375rem) |
| `--dui-step-3` | h3, page titles | `font-size-fluid-3` (`clamp()`, 1.5rem to 1.875rem) |
| `--dui-step-4` | h2 | `font-size-fluid-4` (`clamp()`, 1.75rem to 2.375rem) |
| `--dui-step-5` | h1, docs and marketing heroes | `font-size-fluid-5` (`clamp()`, 2rem to 3rem) |
| `--dui-font-size-ui` | Interface text: buttons, fields, selects, nav, menu and listbox items, tabs, tooltips, table cells | `--dui-step--1` (14px) |
| `--dui-font-size-field` | Text in fields, selects and text areas: the UI size, at least 16px under a coarse pointer | `--dui-font-size-ui`; `max(--dui-font-size-ui, --dui-step-0)` under `pointer: coarse` |
| `--dui-font-size-badge` | Badge text, as shadcn/ui sets its badge | `font-size-0-75` (0.75rem, 12px) |
| `--dui-font-size-page-title` | The `h1` of a page header or an app shell | `--dui-step-4` (2.375rem at most, one step above h2) |
| `--dui-font-size-code` | code, kbd, samp, pre (relative) | `font-size-relative-90` (0.9em) |
| `--dui-line-height-body` | Body text | `leading-150` (1.5) |
| `--dui-line-height-heading` | Headings, buttons, pre | `leading-120` (1.2) |
| `--dui-line-height-display` | h1 | `leading-110` (1.1) |
| `--dui-letter-spacing-heading` | h2, h3 | `tracking-tight` (-0.02em) |
| `--dui-letter-spacing-display` | h1 | `tracking-tighter` (-0.03em) |
| `--dui-measure` | Max line length for prose | `size-60ch` (60ch) |
| `--dui-space-3xs` | Space scale | `space-1` (0.125rem) |
| `--dui-space-2xs` | Space scale | `space-2` (0.25rem) |
| `--dui-space-xs` | Space scale | `space-3` (0.5rem) |
| `--dui-space-s` | Space scale | `space-4` (0.75rem) |
| `--dui-space-m` | Space scale; default flow rhythm and .stack gap | `space-5` (1rem) |
| `--dui-space-l` | Space scale; default .grid gap | `space-6` (1.5rem) |
| `--dui-space-xl` | Space scale; space above h1–h3 | `space-7` (2rem) |
| `--dui-space-2xl` | Space scale | `space-8` (3rem) |
| `--dui-space-3xl` | Space scale | `space-9` (4rem) |
| `--dui-size-target` | Comfortable control height (WCAG 2.5.8 needs 24px; this gives 36px) | `size-2-25` (2.25rem); `size-2-75` (2.75rem) under `pointer: coarse` |
| `--dui-size-target-compact` | Compact control height | `size-2` (2rem); `size-2-75` under `pointer: coarse` |
| `--dui-size-target-small` | Small buttons (32px, 44px under a coarse pointer) | `size-2` (2rem) |
| `--dui-size-target-large` | Large buttons | `size-2-5` (2.5rem); `size-3-25` (3.25rem) under `pointer: coarse` |
| `--dui-size-target-row` | Comfortable row height of nav, menu, listbox and list items | `size-2` (2rem); `size-2-75` under `pointer: coarse` |
| `--dui-size-target-row-compact` | Compact row height | `size-1-75` (1.75rem); `size-2-75` under `pointer: coarse` |
| `--dui-size-check` | Checkbox and radio size | `size-1-25` (1.25rem) |
| `--dui-size-column-min` | Default .grid min column width | `size-16` (16rem) |
| `--dui-size-menu-min` | Min width of menus and nav dropdowns | `size-12` (12rem) |
| `--dui-size-drawer` | Drawer width (all of the viewport when narrower) | `size-24` (24rem) |
| `--dui-size-page` | Max inline size of a page's content column (the examples' header, main and footer) | `size-72` (72rem) |
| `--dui-size-icon` | Decorative icons beside a label: nav links and group summaries | `size-1-25` (1.25rem) |
| `--dui-size-icon-inline` | Icons inside buttons, menu items, options and toolbars | `size-1` (1rem) |
| `--dui-icon-stroke-width` | Stroke width of `[data-icon]` SVGs, set with the CSS `stroke-width` property | `stroke-1-75` (1.75) |
| `--dui-size-sidebar` | Inline size of an app shell's primary sidebar beside main | `size-16` (16rem) |
| `--dui-size-sidebar-aux` | Inline size of an app shell's auxiliary (inline-end) sidebar beside main | `size-20` (20rem) |
| `--dui-size-pane` | Max block size of a pane that scrolls on its own beside others (the detail of a list-detail when side by side) | `size-100svh` (100svh, the small viewport height) |
| `--dui-radius-scale` | Radius knob: multiplies the control and surface radii; `0` gives square corners | `factor-1` (1) |
| `--dui-radius-control` | Controls, buttons, inline code | `radius-2` (0.5rem, 8px) × `--dui-radius-scale` |
| `--dui-radius-surface` | Panels, cards, pre, dialog, details, media | `radius-3` (0.75rem, 12px) × `--dui-radius-scale` |
| `--dui-radius-nested` | Items inside a surface padded by `--dui-space-gap-tight` (menu, listbox, nav dropdown): concentric corners | `--dui-radius-surface` − `--dui-space-gap-tight`, at least 0 (8px at scale 1) |
| `--dui-radius-pill` | Fully rounded ends (not scaled) | `radius-round` (999rem) |
| `--dui-space-panel-inset` | Gap between a floating panel and the viewport or frame edge | `--dui-space-xs` (0.5rem) |
| `--dui-border-width` | Hairline width | `border-1` (1px) |
| `--dui-border-width-emphasis` | blockquote rule, alert start rule, invalid field | `border-4` (0.25rem) |
| `--dui-border-width-indicator` | The selected tab's and the current nav item's bar in forced colors only | `border-3` (3px) |
| `--dui-underline-offset` | Link underline offset | `underline-offset-015em` (0.15em) |
| `--dui-underline-thickness` | Link underline | `underline-1` (0.0625em) |
| `--dui-underline-thickness-hover` | Link underline on hover | `underline-2` (0.125em) |
| `--dui-focus-width` | Focus ring width | `border-3` (3px) |
| `--dui-focus-offset` | Focus ring offset: the ring hugs the edge | `border-0` (0) |
| `--dui-motion-scale` | Multiplies every motion duration | `factor-1` (1) |
| `--dui-motion-movement` | Lets things slide, lift and zoom (1) or not (0); `0` with reduced motion | `factor-1` (1) |
| `--dui-motion-enabled` | `0` with `data-motion="none"`: every duration is `0s`, whatever scale is set inside | `factor-1` (1) |
| `--dui-motion-easing-standard` | State changes that stay on screen: hover, press, switch | `easing-ease-out` (`cubic-bezier(0.2, 0, 0, 1)`) |
| `--dui-motion-easing-enter` | Things arriving: dialogs, drawers, popovers, toasts | `easing-decelerate` (`cubic-bezier(0, 0, 0, 1)`) |
| `--dui-motion-easing-exit` | Things leaving | `easing-accelerate` (`cubic-bezier(0.3, 0, 1, 1)`) |
| `--dui-motion-easing-spring` | Popover, menu and drawer entrances | `easing-spring` (a [`linear()`](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Values/easing-function/linear) spring with no overshoot); `--dui-motion-easing-enter`'s curve where `linear()` is unsupported |
| `--dui-elevation-strength` | How much of `--dui-color-shadow` each shadow uses (0% to 100%) | `mix-100` (100%) |
| `--dui-elevation-surface-step` | Dark scheme: text color mixed into the surface per level | `mix-3` (3%) |
| `--dui-density-scale` | Density knob: `1` comfortable, `0` compact (`data-density`); in between interpolates, never below `0` | `factor-1` (1) |
| `--dui-opacity-disabled` | Disabled controls, `disabled` and `aria-disabled="true"` | `opacity-60` (0.6) |
| `--dui-contrast` | Contrast knob: `1` default, `1.5` under `prefers-contrast: more` or `data-contrast="more"`; below `1` softens hairlines and tints only | `factor-1` (1) |
| `--dui-tint-amount` | How much of a tone goes into a tinted surface | `mix-8` (8%) × `--dui-contrast` |
| `--dui-border-tint-amount` | How much of the text color goes into a tinted border (badges) | `mix-35` (35%) × `--dui-contrast` |
| `--dui-color-accent-text` | Accent as text (links, quiet buttons, accent badges). Relative color of `--dui-color-accent` | light: `oklch(47% 0.19 272)`<br>dark: `oklch(78% 0.11 272)` |
| `--dui-color-link` | Links | `--dui-color-accent-text` |
| `--dui-color-focus` | Focus ring (3:1 against surfaces) | light: `--dui-color-accent`<br>dark: `--dui-color-accent-text` |
| `--dui-color-accent-hover` | Accent solid hover | `oklch(from --dui-color-accent)` with lightness 0.02 lower |
| `--dui-color-primary-hover` | Primary fill hover | light: `oklch(26% 0.002 0)`<br>dark: `oklch(90% 0.004 0)`, hue from `--dui-color-primary` |
| `--dui-font-heading` | Heading font stack | `--dui-font-body` |
| `--dui-color-accent-surface` | Accent badge background | `color-mix()` of `--dui-tint-amount` `--dui-color-accent` into `--dui-color-surface` |
| `--dui-color-success-surface` | Success badge background | same, with `--dui-color-success` |
| `--dui-color-warning-surface` | Warning badge background | same, with `--dui-color-warning` |
| `--dui-color-danger-surface` | Danger badge and alert background | same, with `--dui-color-danger` |
| `--dui-color-info-surface` | Info alert background | same, with `--dui-color-info` |
| `--dui-color-surface-inverse` | Tooltip background | `--dui-color-text` |
| `--dui-color-text-inverse` | Tooltip text | `--dui-color-surface` |
| `--dui-motion-duration-fast` | Hover, press, switch, popovers and menus | `duration-120` (120ms) × `--dui-motion-scale` × `--dui-motion-enabled` |
| `--dui-motion-duration-normal` | Dialogs and toasts | `duration-200` (200ms) × `--dui-motion-scale` × `--dui-motion-enabled` |
| `--dui-motion-duration-slow` | The drawer | `duration-300` (300ms) × `--dui-motion-scale` × `--dui-motion-enabled` |
| `--dui-motion-distance` | How far a dialog or toast lifts as it fades in | `space-4` (0.75rem) × `--dui-motion-movement` |
| `--dui-motion-zoom` | Scale a popover or menu grows from | 0.95, or 1 when `--dui-motion-movement` is 0 |
| `--dui-motion-press-scale` | Scale of a pressed (`:active`) button | 0.98, or 1 when `--dui-motion-movement` is 0 |
| `--dui-elevation-shadow-color` | Shadow color after strength | `color-mix()` of `--dui-color-shadow` at `--dui-elevation-strength` |
| `--dui-elevation-ring` | The 1px ring in the hairline color that every elevated level includes | `0 0 0 1px` `--dui-color-border` |
| `--dui-elevation-highlight` | Dark scheme only: a 1px top inset highlight on levels 2 to 4 | `inset 0 1px 0 0`, transparent in light, the dark text color at 6% in dark |
| `--dui-size-control` | Min block size of controls, buttons and check labels | `--dui-size-target` (36px), `--dui-size-target-compact` (32px) when compact; 44px under `pointer: coarse` |
| `--dui-size-row` | Min block size of nav, menu, listbox, combobox option and list-detail items | `--dui-size-target-row` (32px), `--dui-size-target-row-compact` (28px) when compact; 44px under `pointer: coarse` |
| `--dui-space-control-block` | Block padding of controls, buttons and items | `space-3` (0.5rem), `space-2` (0.25rem) when compact |
| `--dui-space-control-inline` | Inline padding of text fields and items | `space-4` (0.75rem), `space-3` (0.5rem) when compact |
| `--dui-space-button-inline` | Inline padding of buttons and tabs | `space-5` (1rem), `space-4` (0.75rem) when compact |
| `--dui-space-gap` | Gap between the parts of a control (icon and label, check and label) | `space-3` (0.5rem), `space-2` (0.25rem) when compact |
| `--dui-space-gap-tight` | Gap and padding in groups of controls: field, toolbar, pagination, menu | `space-2` (0.25rem), `space-1` (0.125rem) when compact |
| `--dui-space-cell` | Table cell padding | `space-3` (0.5rem), `space-2` (0.25rem) when compact |
| `--dui-elevation-control` | A 1px shadow under secondary buttons, without the ring (they have a border) | `0 1px 2px -1px` `--dui-elevation-shadow-color` |
| `--dui-elevation-0` … `--dui-elevation-4` | Shadow per level | `none`; level 1 is the ring and `0 1px 2px -1px`; levels 2 to 4 add the dark highlight, the ring and two layers with a negative spread |
| `--dui-elevation-0-surface` … `--dui-elevation-4-surface` | Surface per level | light: `--dui-color-surface`<br>dark: `--dui-color-surface` with N × `--dui-elevation-surface-step` of `--dui-color-text` |
| `--dui-elevation-flat`, `-raised`, `-overlay`, `-popover`, `-dialog` | Shadow by role | levels 0, 1, 2, 3, 4 |
| `--dui-elevation-flat-surface`, `-raised-surface`, `-overlay-surface`, `-popover-surface`, `-dialog-surface` | Surface by role | level 0 to 4 surfaces |
| `--dui-elevation-panel` | Shadow of floating panels: the app shell's main content panel | `--dui-elevation-1` |
| `--dui-elevation-panel-surface` | Surface of floating panels | `--dui-color-surface` |
| `--dui-shadow-raised` | **Deprecated**, removed in the next release: use `--dui-elevation-raised` | `--dui-elevation-1` |
| `--dui-duration-fast` | **Deprecated**, removed in the next release | `--dui-motion-duration-fast` |
| `--dui-duration-normal` | **Deprecated**, removed in the next release | `--dui-motion-duration-normal` |
| `--dui-easing-standard` | **Deprecated**, removed in the next release | `--dui-motion-easing-standard` |

Derived (re-resolved on each theme scope and on every `[data-motion]`, `[data-density]` and `[data-contrast]` element): `--dui-color-text-muted`, `--dui-color-border`, `--dui-tint-amount`, `--dui-border-tint-amount`, `--dui-color-accent-text`, `--dui-color-link`,
`--dui-color-focus`, `--dui-color-accent-hover`, `--dui-color-primary-hover`, `--dui-font-heading`, `--dui-font-size-ui`, `--dui-font-size-field`, `--dui-font-size-page-title`, `--dui-color-accent-surface`,
`--dui-color-success-surface`, `--dui-color-warning-surface`, `--dui-color-danger-surface`,
`--dui-color-info-surface`, `--dui-color-surface-inverse`, `--dui-color-text-inverse`, `--dui-radius-control`, `--dui-radius-surface`, `--dui-radius-nested`, every
`--dui-motion-duration-*`, `--dui-motion-distance`, `--dui-motion-zoom`, `--dui-motion-press-scale`, every `--dui-elevation-*`
except the two knobs, the eight density tokens (`--dui-size-control`, `--dui-size-row` and the `--dui-space-control-*`,
`-button-inline`, `-gap*` and `-cell` spaces), and the deprecated aliases.

### Density

`data-density="compact"` on any element tightens every component inside it. `data-density="comfortable"`
is the default and restores it inside a compact area. Density changes space only: control heights
(36px to 32px), row heights (32px to 28px), padding, gaps and table cells. Text size never changes, and every target stays at least
24 by 24 CSS pixels ([2.5.8 Target Size (Minimum)](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html)).

- The attribute sets one knob, `--dui-density-scale` (`1` comfortable, `0` compact). Components read the
  density tokens above, each derived from the knob between its comfortable and compact value, and
  re-declared on every `[data-density]` element like the theme tokens, so nesting works both ways.
- Comfortable values point at other semantic tokens (`--dui-size-target`, the space scale), so a theme
  that changes those moves density with it. `small` and `large` buttons keep their sizes at every density.
- **Our choice:** an attribute on any ancestor, not a media query, because density follows the task (a data
  table, a toolbar), not the device, and one page often mixes both.
- **Our choice:** no [`zoom`](https://developer.mozilla.org/en-US/docs/Web/CSS/zoom) or font-size scaling,
  because both shrink text against the user's text size and scale targets below 24px.

[`examples/patterns/density.html`](examples/patterns/density.html) shows the same form, table and toolbar at
both densities side by side. [`explainers/density.md`](explainers/density.md) has the full contract.

## 6. Motion

Motion is CSS-first, token-driven and close to platform behavior: short fades, a drawer that
slides from its edge, popovers and menus that grow a little as they appear, and color changes on
buttons, links and the switch. Nothing waits on a transition to work.

- **Transitions only, no keyframe animations.** Every component uses
  [`transition`](https://developer.mozilla.org/en-US/docs/Web/CSS/transition). Dialogs, drawers and
  popovers animate in and out of the top layer with
  [`@starting-style`](https://developer.mozilla.org/en-US/docs/Web/CSS/@starting-style) and
  [`transition-behavior: allow-discrete`](https://developer.mozilla.org/en-US/docs/Web/CSS/transition-behavior)
  ([CSS Transitions 2](https://drafts.csswg.org/css-transitions-2/#transition-behavior-property)).
  An engine without them opens and closes the element with no transition.
- **Tokens drive every duration and easing.** `--dui-motion-duration-fast`, `-normal` and `-slow`
  are primitives times `--dui-motion-scale` (default `1`), so one value on `:root` makes all motion
  slower (`2`) or off (`0`). Easings: `--dui-motion-easing-standard` for state changes,
  `--dui-motion-easing-enter` for things arriving, `--dui-motion-easing-exit` for things leaving, and
  `--dui-motion-easing-spring` for popover, menu and drawer entrances: a critically damped spring written with
  [`linear()`](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Values/easing-function/linear), set only
  inside `@supports`, so an engine without `linear()` keeps the enter curve.
- **Movement is a separate knob.** `--dui-motion-movement` is `1` by default. Distances
  (`--dui-motion-distance`, `--dui-motion-zoom`, `--dui-motion-press-scale`, the drawer's off-screen offset) and the duration of
  every [`translate`](https://developer.mozilla.org/en-US/docs/Web/CSS/translate) or
  [`scale`](https://developer.mozilla.org/en-US/docs/Web/CSS/scale) transition are multiplied by it.
- **Reduced motion keeps fades and drops movement.** Under
  [`prefers-reduced-motion: reduce`](https://developer.mozilla.org/en-US/docs/Web/CSS/@media/prefers-reduced-motion)
  ([Media Queries 5](https://www.w3.org/TR/mediaqueries-5/#prefers-reduced-motion)) movement becomes `0`:
  the drawer fades in place, popovers fade without growing, the switch thumb jumps while its color
  still fades. This is what [2.3.3 Animation from Interactions](https://www.w3.org/WAI/WCAG22/Understanding/animation-from-interactions.html)
  asks for. It says that motion animation triggered by interaction can be disabled. **Our choice:** keep opacity
  and color transitions under reduced motion, because a fade is not motion animation and it still
  shows where a change came from.
- **`data-motion` on any element.** `data-motion="reduced"` behaves exactly like the media query for
  everything inside. `data-motion="none"` sets `--dui-motion-enabled` to `0`, so every duration is `0s`
  even where a `--dui-motion-scale` is set inside it. An empty `data-motion` is a scope
  for your own `--dui-motion-*` overrides: motion tokens are re-declared on it, as theme tokens are on
  `[data-theme]` ([CSS Variables](https://www.w3.org/TR/css-variables-1/#cycles)).
  **Our choice:** no `data-motion="full"`, so a page can never override a user's reduced-motion setting.
- **Essential feedback never animates.** Focus indicators, validation errors and `aria-invalid`,
  alert and live-region text, and loading state (`aria-busy`) change at once. **Our choice:** text
  fields do not animate their border at all, because the same border shows the invalid state.
- **View transitions are progressive enhancement only.** domestic-ui starts none and nothing depends on
  one. When your script calls `document.startViewTransition()`
  ([View Transition API](https://developer.mozilla.org/en-US/docs/Web/API/View_Transition_API),
  [CSS View Transitions](https://drafts.csswg.org/css-view-transitions-1/)), the base layer gives its
  pseudo-elements the motion tokens inside `@supports`, so they follow the scale and reduced motion too.

| Transition | Components | Duration | Moves |
| --- | --- | --- | --- |
| Fade and lift | Dialog, toast | `--dui-motion-duration-normal` | `translate` by `--dui-motion-distance` |
| Slide and fade | Drawer | `--dui-motion-duration-slow`, spring | `translate` by 100% of its width |
| Scale and fade | Popover, menu | `--dui-motion-duration-fast`, spring | `scale` from `--dui-motion-zoom` |
| Color | Buttons, links, switch track | `--dui-motion-duration-fast` | No |
| Press | Buttons (`:active`) | `--dui-motion-duration-fast` | `scale` to `--dui-motion-press-scale` (0.98) |
| Thumb slide | Switch | `--dui-motion-duration-fast` | `translate` |

**Our choice:** 120, 200 and 300ms, longer for larger surfaces, with a decelerating (or spring) enter and an
accelerating exit, because short transitions keep the UI responsive and the curves match how things
arrive and leave. [`examples/motion.html`](examples/motion.html) shows each transition, the scale, and reduced
and no-motion scopes side by side.

### Page transitions (opt-in)

`css/domestic.css` does not turn on page transitions. A site that wants them adds the
"Page transitions CSS" snippet below to its own stylesheet:
[`@view-transition { navigation: auto }`](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/At-rules/@view-transition)
makes same-origin navigations cross-fade ([CSS View Transitions Level 2](https://www.w3.org/TR/css-view-transitions-2/)),
a unique `view-transition-name` keeps persistent chrome such as the header in place, and the motion tokens set the
duration and easing, so `data-motion="none"` on the root element makes it instant. Under
`prefers-reduced-motion: reduce` it is off ([2.3.3 Animation from Interactions](https://www.w3.org/WAI/WCAG22/Understanding/animation-from-interactions.html)).
Browsers without support navigate as before, with no script. These docs use it: the app bar and the Docs
sidebar stay while main cross-fades. Smashing Magazine lists it among
[front-end features for designers](https://smashingmagazine.com/2024/12/new-front-end-features-for-designers-in-2025), for comparison.

## 7. Elevation

Elevation says which layer is on top. Five levels, each a
[`box-shadow`](https://developer.mozilla.org/en-US/docs/Web/CSS/box-shadow) paired with a surface color:

| Level | Role token | Used by |
| --- | --- | --- |
| `--dui-elevation-0` | `--dui-elevation-flat` | The page and content on it |
| `--dui-elevation-1` | `--dui-elevation-raised` | Cards |
| `--dui-elevation-2` | `--dui-elevation-overlay` | Toasts |
| `--dui-elevation-3` | `--dui-elevation-popover` | Popovers, menus, tooltips, nav dropdowns |
| `--dui-elevation-4` | `--dui-elevation-dialog` | Dialogs and drawers |
| `--dui-elevation-1` | `--dui-elevation-panel` | The app shell's main content panel on the frame, on `--dui-elevation-panel-surface` (the page surface) |

Each has a `-surface` twin (`--dui-elevation-2-surface`, `--dui-elevation-overlay-surface`).
**Components use the role tokens only**, never the numbers, so a theme can move a role to another level.

- **A ring plus soft layers.** Every level from 1 up is a 1px ring in the hairline color
  (`--dui-elevation-ring`) plus one or two layers with a negative spread, at 12% alpha or less in
  light: level 1 is `0 1px 2px -1px`; level 2 `0 2px 4px -2px` and `0 4px 12px -4px`; level 3
  `0 4px 8px -4px` and `0 12px 24px -8px`; level 4 `0 8px 16px -8px` and `0 24px 48px -12px`. The ring is
  part of the role, so **an elevated component draws no border of its own**. It keeps a transparent
  border for forced colors (below). Radix Themes builds its shadows the same way
  ([shadows](https://www.radix-ui.com/themes/docs/theme/shadows)), for comparison.
- **Light scheme: the shadow does the work.** Every level keeps `--dui-color-surface`. Shadows grow
  with the level.
- **Dark scheme: lighter surfaces.** Shadows barely show on a dark page, so each level mixes
  `--dui-elevation-surface-step` more of the text color into the surface with
  [`color-mix()`](https://developer.mozilla.org/en-US/docs/Web/CSS/color_value/color-mix)
  ([CSS Color 5](https://www.w3.org/TR/css-color-5/#color-mix)), picked per scheme by
  [`light-dark()`](https://developer.mozilla.org/en-US/docs/Web/CSS/color_value/light-dark).
  Levels 2 to 4 add a 1px top inset highlight (`--dui-elevation-highlight`) in dark only, and the ring
  reads slightly brighter because the dark hairline is the light text color at low alpha.
  Text, muted text, links, control borders and the focus ring meet
  [4.5:1](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html) and
  [3:1](https://www.w3.org/WAI/WCAG22/Understanding/non-text-contrast.html) on every level, in light and
  dark, in the default and forest themes. `tests/tokens.spec.js` checks it.
- **Theme knobs.** `--dui-color-shadow` (shadow color), `--dui-elevation-strength` (0% to 100% of it) and
  `--dui-elevation-surface-step` (dark-scheme step per level). The levels are re-derived on every theme
  scope, like the other dependent tokens.
- **Forced colors: borders, not shadows.** In [forced colors mode](https://developer.mozilla.org/en-US/docs/Web/CSS/@media/forced-colors)
  `box-shadow` computes to `none` ([CSS Color Adjustment](https://www.w3.org/TR/css-color-adjust-1/#forced-colors-properties)),
  so every elevated component keeps a transparent border, which forced colors paints in a system
  color (`CanvasText`) there.
- **Floating panels.** `--dui-elevation-panel` and `--dui-elevation-panel-surface`, with
  `--dui-radius-surface` corners and `--dui-space-panel-inset` from the frame edge, are for the app
  shell's main content panel. The app bar and the sidebars sit flat on `--dui-color-surface-frame`
  around it, with no hairlines. **Our choice:** one inset content panel on a quiet frame, as
  [Linear](https://linear.app/blog/how-we-redesigned-the-linear-ui) draws its app, because a single
  edge separates the chrome from the content with less noise than floating every sidebar.
- **Our choice:** toasts sit at the overlay level, below popovers and dialogs, because they are
  non-modal and must not cover an open menu or dialog.
- **Our choice:** the dark-scheme step mixes in the text color rather than white, so a theme's tint
  carries into its raised surfaces.

`--dui-shadow-raised` is deprecated: it now points at `--dui-elevation-1` and is removed in the next
release. [`examples/elevation.html`](examples/elevation.html) shows every level in light and dark side by side.

## 8. Opinions we hold

Each of these is a choice between valid options, not a standard.

- **Our choice:** [logical properties](https://developer.mozilla.org/en-US/docs/Web/CSS/CSS_logical_properties_and_values)
  (`margin-block`, `inline-size`), so right-to-left and vertical writing modes work unchanged.
- **Our choice:** keep link underlines, because color alone is not enough to spot a link (WCAG 1.4.1).
- **Our choice:** system font stacks from [Modern Font Stacks](https://modernfontstacks.com/),
  because they cost no network requests and match the platform. `css/domestic.css` makes no font request.
  For a consistent face across platforms (and pinned screenshots), the optional `css/fonts/inter.css` declares a
  self-hosted [Inter](https://rsms.me/inter/) 4 variable font (Latin and Latin Extended subsets split by
  [`unicode-range`](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/At-rules/@font-face/unicode-range),
  [`font-display: swap`](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/At-rules/@font-face/font-display),
  an optical size axis that [`font-optical-sizing`](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/font-optical-sizing)
  uses automatically, [SIL OFL 1.1](https://openfontlicense.org/)). Opt in by linking it and setting
  `--dui-font-body: Inter, system-ui, sans-serif`. The docs site does.
- **Our choice:** a productive and an expressive type scale (as [Carbon](https://carbondesignsystem.com/elements/typography/overview/)
  splits them, for comparison): steps up to `--dui-step-2` are fixed, and `--dui-step-3` to `-5` are fluid with
  [`clamp()`](https://developer.mozilla.org/en-US/docs/Web/CSS/clamp) in `rem`, so display text grows with the viewport
  and everything respects the user's font size ([1.4.4 Resize Text](https://www.w3.org/WAI/WCAG22/Understanding/resize-text.html)).
- **Our choice:** interface text (buttons, fields, nav, menus, tabs, badges, tooltips, table cells) is 14px
  (`--dui-font-size-ui`), as in Primer, Fluent 2, Radix Themes and shadcn/ui, for comparison. Prose stays 16px.
  An app page title (`--dui-font-size-page-title`) is step 4, 38px at most, one step above h2. Step 5 is for docs and marketing heroes.
- **Our choice:** text fields, selects and text areas use `--dui-font-size-field`: the UI size on a fine pointer and at
  least 16px under a coarse one ([`pointer`](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/At-rules/@media/pointer),
  [`max()`](https://developer.mozilla.org/en-US/docs/Web/CSS/max)), because iOS Safari zooms the page into a focused
  field with smaller text. The 44px coarse-pointer field height already fits it. The viewport meta never limits zoom
  ([1.4.4 Resize Text](https://www.w3.org/WAI/WCAG22/Understanding/resize-text.html)).
- **Our choice:** a 60ch measure for prose, near the commonly cited 45 to 75 characters per line
  ([WCAG 1.4.8 Visual Presentation](https://www.w3.org/WAI/WCAG22/Understanding/visual-presentation.html) asks for 80 or fewer).
- **Our choice:** rhythm from the "lobotomized owl" selector (`* + *`) inside flow containers
  ([Heydon Pickering](https://alistapart.com/article/axiomatic-css-and-lobotomized-owls/)), wrapped in
  `:where()` so it has zero specificity.
- **Our choice:** `type="submit"` buttons get the primary fill and other buttons stay neutral,
  so the primary action is marked by its native type, with no class.
- **Our choice:** checkboxes, radios and range keep native rendering tinted with
  [`accent-color`](https://developer.mozilla.org/en-US/docs/Web/CSS/accent-color), because
  native controls keep their platform accessibility.
- **Our choice:** each atom has one `data-<atom>` attribute whose value is a space-separated
  list (`data-button="primary small"`), matched with `~=`, instead of modifier classes. The
  other atom choices (button variants, focus rings, switch, field errors, badge tints) are
  listed with their reasons in the [atoms index](css/components/atoms/README.md#our-choices).
- **Our choice:** molecules follow the same rule (`data-card="link"`, `data-dialog="drawer end"`),
  or use the native element or ARIA role when that already says everything (`<search>`,
  `role="toolbar"`). The molecule choices are listed with their reasons in the
  [molecules index](css/components/molecules/README.md#our-choices). The main ones:
  - **Our choice:** tabs select on focus (automatic activation), as the
    [APG recommends](https://www.w3.org/WAI/ARIA/apg/patterns/tabs/#deciding-when-to-make-selection-automatically-follow-focus)
    when panels show at once. `activation="manual"` is available.
  - **Our choice:** the drawer is a `<dialog>` variant, so the browser handles modality, focus and
    <kbd>Esc</kbd> ([explainer](explainers/drawer.md)).
  - **Our choice:** a clickable card links its heading and stretches that link over the card, so the
    accessible name stays the heading ([explainer](explainers/card.md)).
  - **Our choice:** toasts never dismiss themselves and never take focus ([explainer](explainers/toast.md)).
  - **Our choice:** the typeahead (`<dui-combobox>`) upgrades a native `<input list>` + `<datalist>`, not a
    `<select>`, because the value is free text and the upgrade reuses the same input and options. It
    follows the [APG Combobox](https://www.w3.org/WAI/ARIA/apg/patterns/combobox/) list autocomplete
    variant, filters by "contains" like the native
    [`<datalist>`](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/datalist) popups
    in Chromium and Firefox, and positions its listbox under the input rather than in the top layer, so
    it is never wider than the field ([explainer](explainers/combobox.md)).
- **Our choice:** organisms (page header, filter bar, form sections, data table) follow the same one-attribute rule
  (`data-page-header`, `data-filter-bar`, `data-form-sections`, `data-table`) and take the rest of their layout from their
  children's native elements. Their choices are listed in the
  [organisms index](css/components/organisms/README.md#our-choices). The main ones:
  - **Our choice:** the filter bar is a `<form method="get">` in `<search>` with an Apply button and a
    `role="status"` result count present from page load, so filters live in the URL, work without
    JavaScript and are announced ([4.1.3 Status Messages](https://www.w3.org/WAI/WCAG22/Understanding/status-messages.html)).
  - **Our choice:** form sections are headed `<section>` elements with a `<header>` and one body of fields,
    not fieldsets, because a `<legend>` cannot be placed in a grid column. Related controls still go in a
    `<fieldset>` inside the body.
  - **Our choice:** the data table (`data-table` on a native `<table>`) has sortable headers that are plain
    text in the markup. `<dui-table>` turns them into buttons and follows the
    [APG Sortable Table](https://www.w3.org/WAI/ARIA/apg/patterns/table/examples/sortable-table/) example
    (`aria-sort` on the sorted header only, a visually hidden caption hint, nothing else announced), so with
    JavaScript off there are no buttons that do nothing. A selected row shows a checked checkbox, a bar on its
    leading edge and a tint, never color alone. The count is a `role="status"` element present from load.
  - **Our choice:** a sticky table header sticks to the nearest scroll container, so a sticky table goes in
    `data-scroll="block inline"` (at most `--dui-size-pane` tall) or in none. Numeric columns are marked per
    cell with the same attribute (`data-table-cell="number"`), because words on the table cannot target a column.
- **Our choice:** layout primitives come from [Every Layout](https://every-layout.dev/)'s
  Stack, Cluster and Grid. Their custom properties are registered with
  [`@property`](https://developer.mozilla.org/en-US/docs/Web/CSS/@property) as non-inheriting,
  so a nested primitive keeps its own default.

### Links: visited state

[`:visited`](https://developer.mozilla.org/en-US/docs/Web/CSS/:visited) tells a reader which
destinations they have already seen. WCAG does not require it.
[Understanding 1.4.1](https://www.w3.org/WAI/WCAG22/Understanding/use-of-color.html) says conveying a
link's visited status "is not an author responsibility". The visited color still meets 4.5:1.

- **Our choice:** only content links take `--dui-color-link-visited`. Navigational links keep their
  unvisited color, because a reader picks a destination again on every page and "seen before" is noise
  there. Navigational means: inside a [`<nav>`](https://html.spec.whatwg.org/multipage/sections.html#the-nav-element)
  or `role="navigation"`, `menu`, `menubar`, `tablist` or `toolbar`; a `role="tab"` or `menuitem*` link;
  a link with `data-button`; or a same-page `#fragment` link (skip links, tables of contents).
- The base rule does this with `a:visited:not(:where(…))`, so it stays at the specificity of `a:visited`
  and needs no per-component resets. In forced colors, navigational links show `LinkText` and content
  links show `VisitedText`.
- **Either way:** mark a navigational link outside a `<nav>` with `data-link="nav"` (combines with
  `quiet`) to drop the visited color. For the rare content link inside a `<nav>`, set
  `color: var(--dui-color-link-visited)` on its `:visited` state in your own CSS, which beats the layers.

### Icons

- **Our choice:** [Lucide](https://lucide.dev) is the icon set, because its SVGs already use our 24px grid and a round
  `currentColor` stroke and need no build. We draw the stroke at `--dui-icon-stroke-width` (1.75 units), not Lucide's 2. Credit: Lucide is under the [ISC license](https://lucide.dev/license). The
  icons it took from [Feather](https://github.com/feathericons/feather) are under the
  [MIT license](https://github.com/feathericons/feather/blob/main/LICENSE). [Tabler](https://tabler.io/icons) and
  [Heroicons](https://heroicons.com) were the alternatives considered.
- **Our choice:** icons are inline SVG, copied from the official set into the markup. The repository ships no icon
  files, sprite, font or package. The recipe: copy the icon from lucide.dev, replace its `class` with
  [`data-icon`](css/components/atoms/icon.css), add `aria-hidden="true" focusable="false"`, keep everything else
  (`viewBox`, `fill="none"`, `stroke="currentColor"`, `width` and `height`) as Lucide ships it, and note the icon's name
  in a comment. `data-icon` sizes it to `--dui-size-icon` and keeps it from shrinking. The stroke follows the text color
  through [`currentColor`](https://developer.mozilla.org/en-US/docs/Web/CSS/color_value#currentcolor), so it follows
  themes and [forced colors](https://developer.mozilla.org/en-US/docs/Web/CSS/@media/forced-colors) with no extra CSS.

  [`examples/atoms/icon.html`](examples/atoms/icon.html) shows the recipe in every context.

- **Decorative or meaningful.** An icon beside a visible label is decoration: `aria-hidden="true"`, so the label is the
  name and is not announced twice ([1.1.1 Non-text Content](https://www.w3.org/WAI/WCAG22/Understanding/non-text-content.html)).
  A standalone icon that carries meaning, outside a control, is `role="img"` with a `<title>` (and `aria-labelledby`
  pointing at it). In a control, the name goes on the control, never on the SVG
  ([4.1.2 Name, Role, Value](https://www.w3.org/WAI/WCAG22/Understanding/name-role-value.html),
  [APG: names and descriptions](https://www.w3.org/WAI/ARIA/apg/practices/names-and-descriptions/)).
- **Contrast.** An icon that is the only sign of a control or a state meets 3:1
  ([1.4.11 Non-text Contrast](https://www.w3.org/WAI/WCAG22/Understanding/non-text-contrast.html)). A selected state
  changes the drawing (filled or outlined), not only its color.
- **Our choice:** icon plus a visible label is the default. Label only is always fine, and better when no icon comes to
  mind at once. If the label is visible, the accessible name contains it
  ([2.5.3 Label in Name](https://www.w3.org/WAI/WCAG22/Understanding/label-in-name.html)).
- **Our choice:** icon only (`data-button="icon"`) is allowed only for these widely recognized actions: search, close,
  open or close navigation (menu), show or hide a sidebar or panel, play, pause, stop, skip, expand and collapse, back, forward, edit, more (overflow),
  settings in an app bar, and add item in a dense toolbar. A product-specific metaphor is never icon only. The button
  - is named for the action ("Search", "Close"), never the picture ("Magnifying glass", "X"), with visually hidden text
    inside it;
  - shows a visible tooltip with the same words on hover **and** keyboard focus, which <kbd>Esc</kbd> hides and the
    pointer can move onto ([1.4.13 Content on Hover or Focus](https://www.w3.org/WAI/WCAG22/Understanding/content-on-hover-or-focus.html)).
    The tooltip is `<dui-tooltip>` with a `popover="hint"`. No browser can show a popover on hover and focus without
    script except Chromium, through [`interestfor`](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/button#interestfor),
    which Firefox and Safari do not support yet;
  - is a square of `--dui-size-control` (36px comfortable, 32px compact, 44px under a coarse pointer), never smaller than 24 by 24 pixels
    ([2.5.8 Target Size (Minimum)](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html)).
- **Our choice:** no icon-only destructive actions. Delete, remove, empty and reset always show their word. A trash icon
  may sit beside it. For that reason delete is not on the list above, even in a toolbar.
- **Our choice:** navigation keeps visible text. Icons in nav links and app bar buttons are decoration.
- **Our choice:** in right-to-left text, flip only icons whose meaning has a direction, with `data-icon="mirror"`
  (flipped under [`:dir(rtl)`](https://developer.mozilla.org/en-US/docs/Web/CSS/:dir), which follows the nearest `dir`
  attribute): arrows, chevrons, back and forward, undo and redo, indent and outdent, text alignment to the start or end.
  Never flip search, close, play, check, clocks or logos.
- **Icon fonts are rejected.** A ligature or private-use glyph is text. User text spacing
  ([1.4.12 Text Spacing](https://www.w3.org/WAI/WCAG22/Understanding/text-spacing.html)) can break the ligature into
  words, a font that fails to load shows letters or empty boxes, and screen readers may read the ligature name.

## 9. Layout primitives

| Class | What it does | Custom properties |
| --- | --- | --- |
| `.stack` | Vertical flow with a gap | `--stack-gap` |
| `.cluster` | Wrapping inline group | `--cluster-gap`, `--cluster-justify`, `--cluster-align` |
| `.grid` | Auto-fit responsive grid, no media queries | `--grid-min`, `--grid-gap` |
| `[data-scroll="inline"]` | Scroll container for content wider than the screen, such as a data table | None |
| `[data-scroll="block inline"]` | Also scrolls vertically, at most `--dui-size-pane` (the viewport) tall, so a sticky table header stays in view | None |

```html
<div class="grid" style="--grid-min: 12rem">…</div>
```

On a `ul` or `ol`, the primitive also removes list markers and padding.

### Page layouts

Larger layouts for application screens, each one attribute on a wrapper, live in `css/layout/` too and
are shown in [`examples/layouts/`](examples/layouts/index.html):

| Attribute | What it does |
| --- | --- |
| `data-list-detail` | A list of links (`aria-current` on the selected one) beside a labelled detail; the detail scrolls on its own when side by side |
| `data-split="[1:1 \| 1:2 \| 2:1]"` | Two regions side by side at a ratio |
| `data-dashboard`, `data-dashboard-tile="wide \| full"` on a tile | Headed tiles on raised surfaces that reflow without media queries |
| `data-action-bar` | A form's buttons in a bar that sticks to the bottom of the scroll area and never hides the focused field |
| `data-app-shell`, `data-app-shell="contained"` | The frame of an application: `<header>`, a primary sidebar (`<nav>`), `<main>`, an optional auxiliary `<aside>` and `<footer>` in named grid areas; `<dui-app-shell>` makes the sidebars collapsible and drawers when narrow |

Each one is side by side when its wrapper is wide and stacked when it is narrow, from 320px up, and keeps
source order (the reading and Tab order) in both. A settings page needs no API of its own. It is a
`data-list-detail` of in-page links beside `data-form-sections` with a `data-action-bar`
([example](examples/layouts/settings.html)).

- **Our choice:** layouts and [organisms](css/components/organisms/README.md) switch with a
  [container query](https://developer.mozilla.org/en-US/docs/Web/CSS/Guides/Containment/Container_queries)
  on their own wrapper, not a media query, because they sit in regions of any width: a page, a split, the
  main area of an app shell. Media queries are kept for decisions about the whole viewport. A container
  query condition cannot read a custom property, so each breakpoint is a length written in the file header.
- **Our choice:** list-detail items are links to the item's own URL, not buttons that swap content, so
  history, bookmarks and the no-JavaScript case work.
- **Our choice:** the sticky action bar reserves its height as `scroll-padding-block-end` on every ancestor
  of its form, so whichever one scrolls keeps the focused field clear of the bar
  ([2.4.11 Focus Not Obscured (Minimum)](https://www.w3.org/WAI/WCAG22/Understanding/focus-not-obscured-minimum.html),
  technique [C43](https://www.w3.org/WAI/WCAG22/Techniques/css/C43)).
- **Our choice:** the app shell is the landmarks HTML already has, in source order, placed with
  `grid-template-areas`. Parts are recognized by element and position, so none needs an attribute
  ([APG Landmark Regions](https://www.w3.org/WAI/ARIA/apg/practices/landmark-regions/),
  [explainer](explainers/app-shell.md)). Without JavaScript both sidebars are always shown (stacked when narrow)
  and the toggles stay `hidden`, so no button does nothing.
- **Our choice:** one copy of each sidebar. Beside main it is a plain landmark that its toggle hides with
  `hidden`. On a narrow shell `<dui-app-shell>` moves the same element into a modal drawer `<dialog>` while the
  drawer is open, so screen readers hear "dialog" only while it is one and the navigation is never duplicated.
- **Our choice:** the shell switches on its own width (container queries at 48rem for the primary sidebar
  and 64rem for the auxiliary one, and a `ResizeObserver` in the element), and `<main>` and each sidebar are
  named size containers, so a contained shell works anywhere and the layouts inside main follow main's width.
- **Our choice:** the sidebar navigation is the nav molecule (`data-nav="vertical"`) with optional decorative
  icons, not a tree view. An [APG Tree View](https://www.w3.org/WAI/ARIA/apg/patterns/treeview/) is for
  hierarchies users navigate as data (file trees) with roving focus and arrow keys. Site navigation is links,
  so disclosure groups and links ([APG Disclosure Navigation](https://www.w3.org/WAI/ARIA/apg/patterns/disclosure/examples/disclosure-navigation/))
  are the right semantics.
- **Our choice:** the selected item of a list-detail is marked like a selected table row: a
  `--dui-border-width-emphasis` bar on its leading edge, a tint and bold text, with the bar drawn in
  `Highlight` in forced colors mode ([1.4.1](https://www.w3.org/WAI/WCAG22/Understanding/use-of-color.html),
  [1.4.11](https://www.w3.org/WAI/WCAG22/Understanding/non-text-contrast.html)).
- **Our choice:** splits have a fixed ratio and no draggable divider. A resizable one would follow the
  [APG Window Splitter](https://www.w3.org/WAI/ARIA/apg/patterns/windowsplitter/) pattern
  ([explainer](explainers/split-view.md)).

Wrap any table that may not fit a 320px screen in `data-scroll="inline"`, named by its caption:

```html
<section data-scroll="inline" aria-labelledby="orders-caption" tabindex="0">
  <table>
    <caption id="orders-caption">Recent orders</caption>
    …
  </table>
</section>
```

`tabindex="0"` makes it scrollable from the keyboard
([2.1.1 Keyboard](https://www.w3.org/WAI/WCAG22/Understanding/keyboard.html), axe
[`scrollable-region-focusable`](https://dequeuniversity.com/rules/axe/4.10/scrollable-region-focusable)),
and a named `<section>` is a [region landmark](https://www.w3.org/TR/html-aam-1.0/#el-section), so
screen reader users hear what that focus stop is. **Our choice:** `<section>` rather than
`<div role="region">`, because the native element already has the role. Data tables
may scroll sideways under [1.4.10 Reflow](https://www.w3.org/WAI/WCAG22/Understanding/reflow.html);
the page itself must not. Never set `display: block` on the `<table>` instead. It can drop table
semantics in some browsers ([Adrian Roselli](https://adrianroselli.com/2018/02/tables-css-display-properties-and-aria.html)).
A `<pre>` already scrolls (`overflow-x: auto`). Authors MUST give every `<pre>` (and any
`data-scroll="inline"` container) `tabindex="0"` so it can be scrolled from the keyboard.

## 10. Web components

HTML still has no element for tabs, menus, roving focus in a toolbar, hover tooltips or a toast
stack. For those, and only those, [`web-components/`](web-components/README.md) has one small
custom element each: `<dui-tabs>`, `<dui-menu>`, `<dui-combobox>`, `<dui-toolbar>`, `<dui-tooltip>`,
`<dui-toaster>`, `<dui-table>` (sorting rows and selecting them, which a `<table>` cannot do) and `<dui-app-shell>`
(collapsing sidebars and turning them into modal drawers on a narrow shell, which a button cannot do by itself). HTML does have `<datalist>`, but its popup cannot be styled and differs between engines,
so `<dui-combobox>` upgrades it to a listbox the page owns.

- **Light DOM.** No shadow root. The molecule CSS and your CSS style the markup directly.
- **Progressive enhancement.** The markup works before the script runs and with JavaScript off:
  tabs are a `<nav>` of in-page links and headed sections, toolbar buttons are Tab stops, a menu's
  popover still opens, a tooltip is still the button's description, a data table keeps the server's order
  with plain-text headers and ordinary checkboxes, an app shell shows both sidebars and no toggles.
- **ARIA with behavior, or not at all.** An element adds roles such as `menu` or `tab` only together
  with the keyboard support those roles promise ([APG](https://www.w3.org/WAI/ARIA/apg/)).
- **Why each exists** is written at the top of its file, and the
  [web components index](web-components/README.md) lists them. Each one is a plain ES module with no
  dependencies and no build: `<script type="module" src="web-components/dui-tabs.js"></script>`.

## 11. Explainers

A pattern with no native element and no APG pattern is written up like a platform proposal in
[`explainers/`](explainers/README.md): problem, use cases, goals and non-goals, markup and API,
keyboard, accessibility mappings, alternatives, prior art and open questions, with normative
text in [RFC 2119](https://www.rfc-editor.org/rfc/rfc2119) keywords. The card, pagination, drawer
and toast molecules have one, and so do density, the combobox, the split view, the app shell,
its auxiliary sidebar, the search dialog and code highlighting, which record the choices their
standards leave open. Names follow HTML and ARIA conventions, so a pattern could map onto
a future native element or attribute.

## 12. Tooling

`npm test` runs, in order, and fails if any step fails:

| Script | Tool | Checks |
| --- | --- | --- |
| `lint:html` | [html-validate](https://html-validate.org/) | `examples/**/*.html` against `html-validate:recommended` |
| `lint:css` | [Stylelint](https://stylelint.io/) | `css/**/*.css` against `stylelint-config-standard` |
| `lint:tokens` | `scripts/check-tokens.mjs` | Semantic-only tokens and no literal colors or sizes outside `css/tokens/` |
| `lint:markup` | `scripts/check-markup.mjs` | Pages use only the vocabulary the CSS API comments document: `examples/pages/` and `demos/vanilla/` have no `<style>`, no inline style but documented custom properties and semantic tokens, and no undocumented class, attribute or word; every example uses documented words and loads the module of each `dui-*` element; every word a CSS selector matches is documented |
| `test:a11y` | [Playwright](https://playwright.dev/) + [axe-core](https://github.com/dequelabs/axe-core) | Every `examples/**/*.html` (atoms and molecules included) in light and dark, in Chromium, Firefox and WebKit, with tags `wcag2a`, `wcag2aa`, `wcag21a`, `wcag21aa`, `wcag22aa`, including open dialogs and drawers, open popovers and menus, shown tooltips and toasts, every tab selected and every details expanded; no horizontal page overflow and no axe violations at 320×640 and 375×812; no external requests; token contrast pairs (atoms and molecules included) in the default and forest themes; rendered focus-ring and indicator contrast; atom and molecule states through accessibility APIs; molecule keyboard behavior against the APG; no-JavaScript fallbacks; fallbacks for engine-specific features; scoped theming of atoms and molecules; layouts and organisms side by side when wide and stacked when narrow, the sticky action bar never covering the focused field, data table sorting, selection, sticky header and loading state (with and without JavaScript), and 24px targets in compact density; the app shell's landmarks and grid areas, collapse when wide, modal drawers with focus return when narrow, one copy of each sidebar, no-JavaScript fallbacks and axe with the drawers open |

Preview locally with `npm run serve` (a zero-dependency static server) and open
<http://127.0.0.1:4173/examples/base.html>. To run tests from two checkouts at once, give each its own port, for example `PORT=4273 npm test`.

Rule relaxations, each with its reason:

- **Stylelint `custom-property-pattern`** is replaced, not disabled. The standard kebab-case
  pattern rejects `--dui-step--1` (the double hyphen marks a negative step, a common naming for
  type scales below zero). The replacement still requires kebab-case and only allows names
  starting with `--dui-`, the documented layout properties (`--stack-*`, `--cluster-*`, `--grid-*`),
  or a private `--_*` property. **Our choice:** a private property names a value computed inside
  one component (a tone, a direction sign, the app bar height) so it is written once. The token
  check fails when one is read in a second file or set in markup.
- **Engine-specific test**: the field test also reads the `invalid` state from the accessibility
  tree through the Chrome DevTools Protocol, which only Chromium offers. Firefox and WebKit run the
  rest of that test (attribute and accessible description). The molecule tests do the same for the
  expanded state of `<summary>` and of a `popovertarget` button, which browsers expose natively but
  Playwright's role engine does not compute. The other engines check the `open` attribute and the
  popover's visibility instead. No browser is skipped.
- **Feature fallbacks**: where every engine in the test run supports a feature (anchor positioning,
  `@starting-style`, `closedby`, `popover="hint"`), the molecule tests also exercise the fallback path
  by removing the feature in the page: deleting the `@supports` or `@starting-style` rules from the
  CSSOM, removing the `closedby` attribute, or setting `popover="manual"` (what `hint` falls back to).
- **Settling transitions**: axe and geometry checks wait for running CSS transitions to finish, so they
  measure final colors and positions rather than a frame mid-fade.
- **External-request check**: same-origin `blob:` URLs are allowed, because WebKit routes these
  in-memory objects through the request handler. Any other origin still fails the test.
- **html-validate**: none. `html-validate:recommended` is used as-is. Inline `style` attributes
  that set only custom properties are already allowed by its
  [`no-inline-style`](https://html-validate.org/rules/no-inline-style.html) default
  (`allowVariables: true`), which is how the layout primitives are configured.

## 13. Edges and alignment

**Our choice:** every container has a few named vertical lines, written in tokens, and every item sits on one of them
or has a written reason, because edges picked by eye drift by a few pixels per panel and nobody can say which was meant.
No web standard covers this. The method is prior art, not a spec: Karri Saarinen's redraw of the Linear sidebar
([How we redesigned the Linear UI](https://linear.app/now/how-we-redesigned-the-linear-ui)) and the
[Apple Human Interface Guidelines: Layout](https://developer.apple.com/design/human-interface-guidelines/layout),
as packaged by the [gridlines](https://github.com/pritamux/gridlines) skill. Standards win any conflict:
[2.5.8 Target Size (Minimum)](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html), focus outlines
and forced-colors borders are never reduced to close a gap. The gap is left and written down.

- **Box line and text line.** Boxed rows and controls (nav links, menu items, list rows, tabs, table rows, buttons)
  put their box on the container's content edge and their label one control padding in. **Our choice:** the box never
  hangs outside its container (the skill's "pull the strip in" for tabs), because a hit area or focus ring past the
  edge is clipped by scroll containers and goes off screen in a container with no padding.
- **Icons on one column, labels on one line.** In a list, every row's icon starts on the same column and every
  label on the same line, whatever sits before them (an indicator bar, a disclosure marker).
- **Bars centre on one line.** Items in a toolbar, app bar, dialog header or page header title row are centred on one
  horizontal line (`align-items: center`). The first item starts on the box line, the last ends on the trailing line.
- Lines use `--dui-space-*` and the other semantic tokens with logical properties (`padding-inline-start`), never px.
  A line that needs a value off the scale means the container's padding is wrong.

The lines, measured from each container's inline-start edge (the trailing line mirrors the leading one unless noted):

| Container | Box line | Text line | Other lines |
| --- | --- | --- | --- |
| App shell frame: `<header>`, sidebars, `<footer>` | `--dui-space-m` | box line + the control's `--dui-space-button-inline` (app bar), or the nav's lines below | Trailing: `--dui-space-m`. Each frame region measures from its own edge |
| App shell `<main>` | `--dui-space-l` beside a sidebar, `--dui-space-m` stacked | same as box line | |
| Nav list (`data-nav="vertical"`) | the list's edge; a group's links `--dui-space-m` in, or on the group's label line when its summary has an icon | `--dui-border-width-indicator` + `--dui-space-control-inline` for links and group summaries alike | Icon column: starts on the text line, `--dui-size-icon` wide, then `--dui-space-gap` to the label. Trailing: a group's chevron ends `--dui-space-2xs` inside the row |
| Toolbar (`role="toolbar"`) | `--dui-border-width` + `--dui-space-gap-tight` | box line + `--dui-space-button-inline` | One centre line |
| Menus and popovers | menu items: `--dui-border-width` + `--dui-space-gap-tight` | `--dui-border-width` + `--dui-space-m` (a menu: `--dui-space-gap-tight` + `--dui-space-control-inline`, equal at comfortable density) | A horizontal nav's dropdown adds its `--dui-border-width-indicator` |
| Tabs | the tab list's edge | box line + `--dui-space-button-inline` | Panel text on the tab list's edge |
| Dialogs and drawers | `--dui-border-width` + `--dui-space-l` | same as box line | Header title and close button share a centre line; footer actions end on the trailing line |
| List-detail | list rows on the list's edge | rows: `--dui-border-width-emphasis` + `--dui-space-control-inline`; detail: `--dui-focus-width` + `--dui-focus-offset` side by side (room for focus rings), its edge when stacked | |
| Data table | rows on the table's edge; the caption on it too | `--dui-space-cell` | Checkbox column: one centre line; body rows' `--dui-border-width-emphasis` bar is matched by the header cell's padding. Number columns end on `--dui-space-cell` |
| Page header (`data-page-header`) | the region's edge | same as box line | Actions end on the trailing line (the edge); title and actions share a centre line |

These were read from the CSS in an alignment pass on 21 November 2026 (Owen Donckers, with Claude), taking the line
most rows already used. [`CONTRIBUTING.md`](CONTRIBUTING.md#alignment-passes) explains how to run a pass.

## 14. Design principles

Sections 1 to 13 cover engineering choices. This one names the design principles behind the look and the behavior,
and where each is applied. The principles are borrowed and linked. Only the "how we apply it" lines are ours.

### Composition

- **Hierarchy and scale.** One page title, then a small, fixed type scale, so size alone tells you what matters.
  Applied by the heading and UI text tokens (`--dui-font-size-page-title`, `--dui-font-size-ui`) in
  [Semantic tokens](PRINCIPLES.md#semantic-tokens-public-api).
- **Contrast.** Text, controls and focus rings meet the WCAG contrast minimums in light, dark and forced colors;
  the primary fill is the strongest mark on a page. See [§ 3](PRINCIPLES.md#3-accessibility-baseline-wcag-22-aa)
  and [Color](PRINCIPLES.md#color).
- **Proximity and negative space.** Related things sit closer than unrelated ones, using the `--dui-space-*` scale
  and the [layout primitives](PRINCIPLES.md#9-layout-primitives) (stack, cluster, grid), never one-off margins.
- **Alignment.** Every item sits on one of a container's named lines. See
  [§ 13 Edges and alignment](PRINCIPLES.md#13-edges-and-alignment).
- **Repetition and consistency.** One element, one look, everywhere: a `<button>` is styled once in
  [button](css/components/atoms/button.css) and reused, and the same control keeps the same name across pages
  ([WCAG 3.2.4](https://www.w3.org/WAI/WCAG22/Understanding/consistent-identification.html)).
- **Balance.** Surfaces are quiet and neutral so content and the one primary action carry the weight. Elevation
  separates layers rather than decorating them. See [§ 7 Elevation](PRINCIPLES.md#7-elevation).

### Dieter Rams' principles for good design

Named from [Vitsœ's page on Dieter Rams' ten principles](https://www.vitsoe.com/us/about/good-design). How
domestic-ui applies nine of them:

- **Useful:** every component exists because a real view needs it. Nothing ships as a showcase.
- **Aesthetic:** the default theme looks finished with zero CSS written by the consumer ([§ 5](PRINCIPLES.md#5-theming)).
- **Understandable:** the markup is the API. A native element looks and behaves like itself
  ([§ 1](PRINCIPLES.md#1-native-element-first)).
- **Unobtrusive:** paper surfaces, brown ink and one accent leave room for the product's own content.
- **Honest:** a control never looks like something it is not. Links stay underlined, buttons look pressable
  ([§ 8](PRINCIPLES.md#8-opinions-we-hold)).
- **Long-lasting:** we build on web standards, so the system ages with the platform rather than a framework.
- **Thorough down to the last detail:** focus, forced colors, reduced motion, right-to-left and 320px widths are
  part of every component, not follow-ups ([§ 3](PRINCIPLES.md#3-accessibility-baseline-wcag-22-aa)).
- **Environmentally friendly.** **Our choice:** read as lightweight pages: system fonts by default, zero-build CSS and no
  runtime dependencies, so a page costs few bytes and no extra requests.
- **As little design as possible:** a few semantic tokens and no per-component knobs.

We leave out **Innovative**, because domestic-ui packages the platform and claims no originality.

### Laws of UX

From [Laws of UX](https://lawsofux.com/):

- [Jakob's Law](https://lawsofux.com/jakobs-law/): people expect a site to work like the ones they already know.
  Native elements keep the platform's own behavior ([§ 1](PRINCIPLES.md#1-native-element-first)).
- [Hick's Law](https://lawsofux.com/hicks-law/): more choices take longer to decide. One primary action per view;
  everything else is secondary or quiet ([button](css/components/atoms/button.css)).
- [Fitts's Law](https://lawsofux.com/fittss-law/): bigger, closer targets are faster to hit. Controls are 36px,
  44px under a coarse pointer, above [WCAG 2.5.8](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html)'s
  24px minimum (`--dui-size-target`).
- [Miller's Law](https://lawsofux.com/millers-law/): people hold only a few items in mind at once. Long forms are
  grouped into fieldsets and sections ([large forms](css/components/organisms/large-forms.css)), and navigation into
  groups ([nav](css/components/molecules/nav.css)).
- [Aesthetic-Usability Effect](https://lawsofux.com/aesthetic-usability-effect/): people find good-looking interfaces
  easier to use. We polish the default look, but never at the cost of an accessibility requirement
  ([§ 3](PRINCIPLES.md#3-accessibility-baseline-wcag-22-aa)).

### Rules of thumb

- **Reduce cognitive load.** Show one task at a time. Progressive disclosure with `<details>` and dialogs keeps
  secondary options out of the way ([disclosure](css/components/molecules/disclosure.css)).
- **One primary action per view.** `type="submit"` gets the primary fill. A second primary on the same view points to a problem.
- **Intentional spacing.** Every gap comes from `--dui-space-*`. A value off the scale means the layout is wrong
  ([§ 13](PRINCIPLES.md#13-edges-and-alignment)).
- **Compose before you create.** Most of what a design system calls a component is native elements put together
  well. Before adding a component class or a web component, try a canonical example: a snippet in `examples/` that
  combines existing elements (a card of a heading, text and actions; a settings form of fieldsets) and looks finished
  as written. Add a new component only when composition can't express it. The
  [decision ladder](docs/ARCHITECTURE.md#3-the-decision-ladder) says what comes next.
- **Familiarity over novelty.** Use the pattern people already know, the native element or the
  [APG pattern](https://www.w3.org/WAI/ARIA/apg/patterns/), before inventing one.
