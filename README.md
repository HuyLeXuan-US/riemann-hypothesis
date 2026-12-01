# Riemann Hypothesis: an interactive website

An interactive website that explains the Riemann Hypothesis in 12 chapters, with charts, simulations and formulas. The reader-facing content is in Vietnamese (site root) and English (`/en/`); each language lives in its own folder under `src/locales/`. Each section has a code `x.y` (for example `6.2`); a chapter with a single section has no code. Every value of $\zeta(s)$ is computed live in the browser.

The project uses **Vite** with **plain JavaScript (ES modules)** and no framework.

## Getting started

Requires **Node.js 20.19+ or 22.12+** (what Vite 8 needs), for development and building only; the built site is plain static files.

```bash
npm install        # install Vite, MathJax and the fonts (first time)
npm run dev        # development server with hot reload: / (Vietnamese), /en/ (English)
npm run build      # static build into dist/
npm run preview    # preview the build at http://localhost:4173
npm run lint:ui    # check the UI standard and the language files (the build runs this step too)
```

`dist/` contains only static HTML, CSS, JS and fonts: `dist/index.html` (Vietnamese), `dist/en/index.html` (English) and the shared assets. It can be deployed to any static host (GitHub Pages, Netlify, Vercel…), including a subdirectory, because `base: './'`.

> Do not open `dist/index.html` directly via `file://`: browsers block ES modules over `file://`. Use `npm run preview` or a static server.

### What goes into git

Commit the sources only: `src/`, `public/`, `.github/` (the deploy workflow), `plugins/`, `scripts/`, `brand/`, `.claude/skills/` (the UI standard), `package.json`, `package-lock.json`, `vite.config.js`, `README.md`, `.gitignore`, `.gitattributes` (LF line endings). `node_modules/` and `dist/` are rebuilt with `npm ci` and `npm run build`, local backups (`.backup/`), editor folders and `.env` files are ignored (see `.gitignore`). A static host or CI job only needs:

```bash
npm ci && npm run build      # output: dist/
```

Formulas are **pre-rendered into the HTML** with MathJax 4 (in both `npm run dev` and `npm run build`) by `plugins/math-prerender.js`, including hidden MathML for screen readers. The page therefore never flashes raw LaTeX while loading, and the browser runs no math engine. The whole site uses one type family: STIX Two Text for text (**self-hosted** through `@fontsource-variable/stix-two-text`, not Google Fonts) and its companion STIX Two Math for formulas (the MathJax font files are copied to `dist/assets/mathjax/`), so the page also works offline.

### Deploying to GitHub Pages

`.github/workflows/deploy.yml` builds the site and publishes `dist/` on every push to `main` (it can also be run by hand from the Actions tab). It sets `SITE_URL` to the Pages address automatically, so the share-preview image and canonical links are absolute.

One-time setup: in the repository, **Settings → Pages → Build and deployment → Source: GitHub Actions**. The site is then served at `https://<user>.github.io/<repo>/` (Vietnamese) and `…/<repo>/en/` (English). GitHub Pages on a free account needs a public repository.

### Link preview image

The `og:image` tag needs an absolute URL that includes the domain. Once the domain is known, build with:

```bash
SITE_URL=https://your-domain npm run build
```

`plugins/locale-pages.js` then writes absolute URLs for `og:image` and the `hreflang` links, and adds `og:url` and `<link rel="canonical">` to each language's page. Without `SITE_URL`, the URLs stay relative and those two tags are omitted.

## Languages

Everything that depends on the language lives in `src/locales/`, one folder per language:

```
src/
├── template.html               Shared page shell: <head>, theme script, entry script, {{fields}}
└── locales/
    ├── languages.json          Registry: default language; per language its URL path, number locale, decimal mark, switch label, font subsets to preload
    ├── vi/                     Vietnamese (default, served at /)
    │   ├── page.html           The page body: top bar, hero, 12 chapters, footer
    │   ├── meta.json           <title>, description, share-preview texts, label of a link leading to this language
    │   └── ui.json             Strings written by JS (readouts, button labels, canvas labels), by key
    └── en/                     English (served at /en/), same three files
```

`plugins/locale-pages.js` builds one complete static HTML page per language from `template.html` + `<lang>/page.html` + `<lang>/meta.json`: the default language at the site root, every other language in its own folder (`en/index.html`). There are no HTML files at the project root; the dev server serves the generated pages directly. Each page declares the others with `<link rel="alternate" hreflang>`, so search engines and readers without JavaScript get the full text in every language.

### Switching language without a reload

The language links in the top bar (generated: one per other language) switch **in place** (`src/lib/i18n.js`):

1. At load, before any other module touches the DOM, `i18n.js` records a skeleton of the page (each node's original children).
2. On click it fetches the current and the target page (static HTML, cached after the first time), walks them side by side with the skeleton, and rewrites only what differs: text nodes, translatable attributes (`aria-label`, `data-tip`, `data-nav`, …) and whole formulas. Canvases, sliders, running animations, open dialogs and event listeners are left alone, and the scroll position stays on the paragraph being read.
3. The URL changes with `history.replaceState` (`/` ↔ `/en/`), so a reload stays in the chosen language. Then JS-written text re-renders: canvases redraw, readouts and tables are rebuilt with the new wording and decimal mark.

If fetching fails (offline, `file://`), the link falls back to a normal page load. Ctrl/Cmd-click still opens the other page in a new tab.

### Rules when editing content

- **A change to the page goes into every `<lang>/page.html`, with the same tags in the same order.** The in-place switch pairs the pages node by node, so `npm run lint:ui` checks that every language has the same tag sequence, the same ids and the same number of `$` math delimiters as the default language.
- **Text written by JS** never contains literal sentences: it uses `Plot.tx('key', { name: value })`, with the strings in every `<lang>/ui.json` (`"sieve.done": "Xong. Từ 1 đến 200 có <b>{n}</b> số nguyên tố…"`). A missing key falls back to the default language. `npm run lint:ui` checks that every `ui.json` and `meta.json` has the same keys as the default language and each string the same `{placeholders}`.
- JS text must also **re-render after a switch**: text written by a canvas draw function is redrawn automatically; a label that depends on state (Play/Pause) uses `Plot.bind(el, () => Plot.tx('common.play'))`; anything else registers `Plot.onLang(fn)`.
- **Numbers** go through `Plot.fmt` / `Plot.fmtFixed` / `Plot.fmtComplex`, which use the current language's locale and decimal mark from `languages.json` ("1,5" in Vietnamese, "1.5" in English). Never write a decimal number by hand in a string.
- In English prose, write money as "1,000,000 US dollars": a literal dollar sign would be read as a math delimiter by the math prerender.

### Adding a language

1. Add an entry to `src/locales/languages.json`, e.g. `{ "code": "ja", "path": "ja/", "locale": "ja-JP", "ogLocale": "ja_JP", "decimal": ".", "label": "JA", "fontSubsets": ["latin"] }`. `fontSubsets` names the STIX Two Text files the page preloads (`@fontsource-variable/stix-two-text/files/stix-two-text-<subset>-wght-normal.woff2`): list only the scripts the page really uses, or the browser warns about an unused preload. A script STIX Two Text lacks (Japanese, for example) also needs its own font.
2. Copy `src/locales/en/` to `src/locales/ja/` and translate the three files. In `page.html`, keep every tag, id, class and formula; translate text, the attributes `aria-label`, `title`, `alt`, `data-tip`, `data-nav`, and `\text{…}` inside formulas, and adapt decimal marks.
3. Run `npm run lint:ui` until it reports no issues, then `npm run build`. The new page appears at `/ja/`, with a JA link in the top bar of every other language.

## Project structure

```
├── src/
│   ├── template.html       Shared page shell (see "Languages")
│   ├── locales/            One folder per language: page.html, meta.json, ui.json; languages.json
│   ├── main.js             JS entry point: page shell, then the chapters
│   ├── styles/
│   │   ├── index.css       CSS entry point (loaded via <link> in the template): fonts, main.css
│   │   └── main.css        Light (paper) / dark (ink navy) tokens, components, print styles
│   ├── lib/                Core code
│   │   ├── math.js         ζ(s) for every complex s (Borwein + functional equation), complex Γ, Z(t), sieve, li(x)
│   │   ├── zeros-data.js   First 138 zeros (t < 300), precomputed with math.js
│   │   ├── format.js       Number format of a language (vi "1.234,5", en "1,234.5"), shared by plot.js and the build
│   │   ├── tables.js       Rows of the computed data tables (2.2, 2.3, 8.3), written into the HTML at build time
│   │   ├── plot.js         Canvas toolkit: palette, fonts, axes, number formats, text with superscripts and square roots
│   │   └── i18n.js         Current language, tx/bind/onLang, and the in-place language switch
│   ├── ui/
│   │   └── page.js         Chapter navigation, scrollbar, light/dark theme, tooltips, dialogs, hero background, printing
│   ├── viz/                Each file holds the visualizations for one group of chapters
│   │   ├── primes.js       Chapters 1–2: factorization, sieve of Eratosthenes, Gauss's table, π(x)
│   │   ├── series.js       Chapter 3: the two bounds squeezing the Basel sum
│   │   ├── complex.js      Chapter 5: 1/nˢ clocks, chain of arrows
│   │   ├── zeta.js         Chapters 7–9: domain-coloring map, spiral, table of zeros, hypothetical zero
│   │   └── music.js        Chapter 10: rebuilding ψ(x) from the zeros, the error "tunnel", sound
│   └── assets/brand/       SVG logos used in the UI (lockup, on light and on dark)
├── public/                 Copied as-is to the web root: favicons, site.webmanifest, og-image.png
├── brand/                  Brand assets not used by the web build
│   ├── svg/                Vector symbol (light, dark, white): source for other sizes
│   ├── webp/               Raster logos with transparent background (email, share images, documents)
│   └── app-icon/           1024 icon for iOS/stores, adaptive foreground for Android
├── scripts/
│   └── lint-ui.mjs         UI standard and language-file checker (npm run lint:ui)
├── .claude/skills/ikigai-ui/  UI standard (single source of truth): type, spacing, components, dialogs, canvas, motion
├── plugins/
│   ├── locale-pages.js     Vite plugin: one HTML page per language from src/template.html + src/locales/
│   └── math-prerender.js   Vite plugin: typesets $...$ formulas with MathJax (STIX Two Math) in the generated pages
├── .gitignore
├── package.json
└── vite.config.js          Vite config: the two plugins, relative base
```

Modules use `import`/`export`; there are no globals:

```js
import RH from '../lib/math.js';      // RH.zeta(σ, t), RH.ZEROS, RH.factorize(n)…
import Plot from '../lib/plot.js';    // Plot.$, Plot.COLORS, Plot.axes(...), Plot.tx('key')…
```

## Adding content

Page text lives in `src/locales/<lang>/page.html` (write the Vietnamese first, then the same change in every other language). In those files:

- Glossary terms with a tooltip: `<dfn data-tip="short definition">term</dfn>`. Inside `data-tip`, write square roots as `√{a² + b²}` to get a bar over the radicand.
- Note box: `<div class="box">` with a `<div class="box-title">` heading. The classes `idea`, `analogy` and `warn` are semantic labels only and look the same. Summary box with a grey background: `<div class="box recap">`.
- Formulas: `$...$` (inline) or `$$...$$` (display). Use `\lt` and `\gt` instead of `<` and `>`. Write formulas only in `page.html`: text inserted later by JS is not rendered.
- In Vietnamese, lists of numbers that include decimals are separated with semicolons (the decimal mark is a comma): `$1{,}5;\ 2;\ 3$`. In English: `$1.5,\ 2,\ 3$`.
- CSS is always loaded via `<link>` (through `src/styles/index.css`), never `import`ed in JS, so the page is styled on first paint.

**Secondary proofs and simulations live in dialogs**, opened by a text button inside `<div class="action-row">`:

```html
<div class="action-row"><button type="button" data-dialog="example-dialog">Chứng minh …</button></div>
<dialog class="dialog dialog-wide dialog-read" id="example-dialog" aria-labelledby="example-dialog-title">
  <div class="dialog-head">
    <div class="dialog-title" id="example-dialog-title">Chứng minh …</div>
    <button type="button" class="dialog-close" data-close>Đóng</button>
  </div>
  <p>…</p>
</dialog>
```

The button label is a noun phrase naming the content, identical or close to the dialog title. There are three kinds: `dialog-read` (a single page of text), `dialog-steps` (a multi-step sequence, see the Gauss dialog in section 2.2) and `viz dialog` (a visualization panel, see the sieve of Eratosthenes dialog in section 1.2). Opening, closing, the Esc key and step navigation are handled in `page.js`; no extra JS is needed.

To add a new visualization: create a file in `src/viz/`, import `Plot`/`RH` as needed, then add `import './viz/your-file.js';` to `src/main.js`. Every `<canvas>` needs `role="img"` and an `aria-label` describing it in plain text. If the canvas needs a taller layout on phones, set `data-h-narrow="…"` (the height used when the canvas is narrower than 560px).

## Typography

- **One family for text and math.** Everything (headings, body text, buttons, visualization panels, tables, canvas labels) uses STIX Two Text, and formulas use STIX Two Math, drawn by the same design. The role tokens `--font-read`, `--font-ui` and `--mono` all point to it, so a role can get its own family again by changing one line. Numbers in readouts and tables use `font-variant-numeric: tabular-nums`.
- Font sizes come only from tokens in `src/styles/main.css`: the reading scale `--text-*` and the interface scale `--ui-*`. Canvas fonts come from `Plot.FONT`.
- Shared spacings are tokens too: `--space-section` (above every section heading and below every chapter head) and `--underline-gap` (baseline to every underline; underlines are `text-decoration`, never `border-bottom`, because STIX Two's deep descent would leave a gap).
- Never write `style="font-…"` or color codes in HTML; add a role-named class instead.
- `npm run lint:ui` checks these rules; `npm run build` stops if it fails. The full standard lives in `.claude/skills/ikigai-ui/SKILL.md`.

## Color

- The site has two themes: light (paper) and dark (ink navy). The hero follows the theme. The default follows the operating system; the button in the top-right corner switches manually and remembers the choice.
- Visualization panels (`.viz`), the large statement card and the footer always use a dark background, because the bright colors only have enough contrast on dark surfaces.
- On canvas, use only `Plot.COLORS` (`green`, `teal`, `rose`, `amber`, `violet`, `white`, plus `text`/`muted`/`faint`/`grid`/`axis`), `Plot.alpha(color, opacity)` and `Plot.rainbow(hue, lightness)`; never write `'#…'` or `'rgba(…)'` in `src/viz/`. Draw text with superscripts or square roots with `Plot.fillTextSup(ctx, 'π^2/6 and √{x}', x, y)`.
- In HTML, color text to match a chart with the classes `.tone-green`, `.tone-teal`, `.tone-rose`, `.tone-amber`, `.tone-violet`. These adapt automatically to light and dark backgrounds.
- If you change the color of a line on a chart, also update the color name in the hint text (for example "đường xanh lá", the green line).
- Small text needs a contrast of at least 4.5:1: use `--text-soft` (not `--text-muted`, which is only enough for decorative strokes).

## Accessibility, printing, no JavaScript

- Readouts that change in response to user input have `aria-live="polite"`; draggable canvases have `tabindex="0"` and respond to the arrow keys.
- Auto-playing animations check `Plot.reducedMotion` (the operating system's reduced-motion setting) and do not start by themselves; a button the reader presses ("Chạy", "Vẽ lại") always plays.
- Nothing on the page moves by itself while loading or while you interact: canvases, tables, readouts and buttons reserve their final size before any script runs. The rules for keeping it that way are in the UI standard.
- When printing, the page switches to the light theme, hides the controls and prints dialog proofs inline (`@media print` at the end of `main.css`).
- With JavaScript disabled, the `<noscript>` block in `<head>` hides buttons and charts, shows the proofs inline, and displays a short notice.
