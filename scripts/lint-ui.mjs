/* ==========================================================================
   scripts/lint-ui.mjs — UI conventions check (run: npm run lint:ui)

   Catches common mistakes from hand-editing the UI, per .claude/skills/ikigai-ui:
   1. CSS: font sizes, font families and colors may only be written literally inside
      token blocks (:root and the Yoru block). Elsewhere use var(--…), or em/inherit.
   2. CSS: font weights must be 400, 500, 600 or 700.
   3. HTML (src/template.html, src/locales/<lang>/page.html): no hand-written inline styles for type or hard-coded colors; no emoji.
   4. JS: canvas fonts are declared only in Plot.FONT; no emoji.
   5. Every language in src/locales/ matches the default one: same tags, ids and number of formulas in
      page.html (the in-place language switch pairs pages node by node), same keys in ui.json and meta.json.
   6. Every canvas height (and data-h-narrow) in the page has a CSS rule reserving it before the scripts run.
   Exits with code 1 on any issue, so it can be used in CI.
   ========================================================================== */
import { readFileSync, readdirSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(fileURLToPath(import.meta.url), '..', '..');
const problems = [];
const report = (file, line, msg) => problems.push(`${relative(ROOT, file)}:${line}  ${msg}`);
const lineOf = (text, index) => text.slice(0, index).split('\n').length;

// Emoji and decorative symbols (math arrows →, ⟷ and ★ on canvas are allowed)
const EMOJI = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}\u{2B50}\u{25B6}\u{23F8}\u{21BA}]/gu;
const ALLOWED_SYMBOLS = new Set(['★', '✓']);

/* ---------- 1–2. CSS ---------- */
function lintCss(file) {
  const css = readFileSync(file, 'utf8');
  // Token ranges: every block starting at column 0 whose selector is :root or :root[…], including
  // when it also lists dark islands (:root[data-theme="dark"], .yoru, …). Excludes :root[…] .descendant.
  const tokenRanges = [];
  for (const m of css.matchAll(/^:root(\[[^\]]*\])?(\s*,[^{]*)?\s*\{/gm)) {
    tokenRanges.push([m.index, css.indexOf('\n}', m.index)]);
  }
  // Responsive tokens: :root { --… } inside @media
  for (const m of css.matchAll(/:root \{ (?:--[\w-]+: [^;]+; ?)+\}/g)) tokenRanges.push([m.index, m.index + m[0].length]);
  const inToken = (i) => tokenRanges.some(([a, b]) => i >= a && i <= b);
  const noComments = css.replace(/\/\*[\s\S]*?\*\//g, (c) => ' '.repeat(c.length));

  for (const m of noComments.matchAll(/font-size:\s*([^;}]+)/g)) {
    const v = m[1].trim();
    if (inToken(m.index)) continue;
    if (!/^(var\(--(text|ui)-[\w-]+\)|[\d.]+em|inherit)$/.test(v)) report(file, lineOf(css, m.index), `font-size "${v}": use var(--text-*) or var(--ui-*)`);
  }
  for (const m of noComments.matchAll(/font-family:\s*([^;}]+)/g)) {
    if (!inToken(m.index) && !/^var\(--(font-read|font-ui|mono)\)$/.test(m[1].trim())) report(file, lineOf(css, m.index), `font-family "${m[1].trim()}": use var(--font-read|--font-ui|--mono)`);
  }
  for (const m of noComments.matchAll(/font-weight:\s*([^;}]+)/g)) {
    if (!['400', '500', '600', '700'].includes(m[1].trim())) report(file, lineOf(css, m.index), `font-weight "${m[1].trim()}" is outside the 400/500/600/700 scale`);
  }
  for (const m of noComments.matchAll(/#[0-9a-fA-F]{3,8}\b|rgba?\([^)]*\)/g)) {
    if (!inToken(m.index)) report(file, lineOf(css, m.index), `hard-coded color "${m[0]}": add a token in :root and use var(--…)`);
  }
}

/* ---------- 3. HTML ---------- */
function lintHtml(file) {
  const html = readFileSync(file, 'utf8');
  for (const m of html.matchAll(/style="([^"]*)"/g)) {
    if (/font-(size|family|weight)|letter-spacing|text-transform/.test(m[1])) report(file, lineOf(html, m.index), `inline typography style: "${m[1]}" → use a class`);
    if (/#[0-9a-fA-F]{3,8}\b|rgba?\(/.test(m[1])) report(file, lineOf(html, m.index), `hard-coded color in style: "${m[1]}" → use var(--tone-*)`);
  }
  const text = html.replace(/<script[\s\S]*?<\/script>/g, (c) => ' '.repeat(c.length));
  for (const m of text.matchAll(EMOJI)) if (!ALLOWED_SYMBOLS.has(m[0])) report(file, lineOf(html, m.index), `emoji/decorative symbol "${m[0]}"`);
}

/* ---------- 4. JS ---------- */
function lintJs(file) {
  const js = readFileSync(file, 'utf8');
  if (!file.endsWith(join('lib', 'plot.js'))) {
    for (const m of js.matchAll(/\.font\s*=\s*['"`]/g)) report(file, lineOf(js, m.index), 'hard-coded canvas font: use Plot.FONT.*');
  }
  for (const m of js.matchAll(EMOJI)) if (!ALLOWED_SYMBOLS.has(m[0])) report(file, lineOf(js, m.index), `emoji/decorative symbol "${m[0]}"`);
}

const walk = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((d) => (d.isDirectory() ? walk(join(dir, d.name)) : [join(dir, d.name)]));
const files = walk(join(ROOT, 'src'));
files.filter((f) => f.endsWith('.css') && !f.endsWith('index.css')).forEach(lintCss);
files.filter((f) => f.endsWith('.js')).forEach(lintJs);
lintHtml(join(ROOT, 'src', 'template.html'));

/* ---------- 5. Languages stay in sync (src/locales/) ----------
   Every language's page.html has the same tag sequence and ids as the default language's (the in-place
   language switch in src/lib/i18n.js pairs pages node by node), and the same number of $ math delimiters
   (a formula added in one language only is a sign the others were forgotten). Every ui.json and
   meta.json has the same keys as the default language's, and each ui.json string the same {placeholders}. */
const LOC = join(ROOT, 'src', 'locales');
const { default: DEF, languages } = JSON.parse(readFileSync(join(LOC, 'languages.json'), 'utf8'));
const page = (code) => join(LOC, code, 'page.html');
const json = (code, name) => JSON.parse(readFileSync(join(LOC, code, name), 'utf8'));
for (const { code } of languages) lintHtml(page(code));

function lintPair(refFile, file) {
  const ref = readFileSync(refFile, 'utf8'), own = readFileSync(file, 'utf8');
  const ids = (h) => Array.from(h.matchAll(/\sid="([^"]+)"/g), (m) => m[1]);
  const a = ids(ref), b = ids(own);
  const i = a.findIndex((id, k) => id !== b[k]);
  if (i >= 0 || a.length !== b.length) {
    const k = i >= 0 ? i : Math.min(a.length, b.length);
    report(file, 1, `ids differ from the default language at #${k + 1}: "${a[k]}" vs "${b[k]}"`);
  }
  const tags = (h) => Array.from(
    h.replace(/<!--[\s\S]*?-->/g, '').replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, '<$1></$1>').matchAll(/<\/?([a-zA-Z][\w-]*)/g),
    (m) => m[0].toLowerCase());
  const ta = tags(ref), tb = tags(own);
  const j = ta.findIndex((t, k) => t !== tb[k]);
  if (j >= 0 || ta.length !== tb.length) {
    const k = j >= 0 ? j : Math.min(ta.length, tb.length);
    const opening = ta.slice(0, k).filter((t) => !t.startsWith('</')).length;
    report(file, 1, `tag structure differs from the default language at tag #${k + 1} (after ${opening} opening tags): "${ta[k]}" vs "${tb[k]}"`);
  }
  const dollars = (h) => (h.match(/\$/g) || []).length;
  if (dollars(ref) !== dollars(own)) report(file, 1, `${dollars(own)} "$" math delimiters vs ${dollars(ref)} in the default language: a formula was added or removed in one language only`);
}
function lintKeys(code, name) {
  const ref = json(DEF, name), own = json(code, name), file = join(LOC, code, name);
  const holes = (v) => (typeof v === 'string' ? (v.match(/\{\w+\}/g) || []).sort().join(' ') : '');
  for (const k of Object.keys(ref)) {
    if (!(k in own)) report(file, 1, `missing key "${k}"`);
    else if (holes(ref[k]) !== holes(own[k])) report(file, 1, `"${k}": placeholders {${holes(own[k])}} differ from the default language's {${holes(ref[k])}}`);
  }
  for (const k of Object.keys(own)) if (!(k in ref)) report(file, 1, `key "${k}" does not exist in the default language`);
}
for (const { code } of languages) {
  if (code === DEF) continue;
  lintPair(page(DEF), page(code));
  lintKeys(code, 'ui.json');
  lintKeys(code, 'meta.json');
}

// 6. Every canvas height used in the page has a CSS rule that reserves it before the scripts run
//    (main.css, "Canvas height before the scripts run"); otherwise the page shifts while loading.
{
  const css = readFileSync(join(ROOT, 'src', 'styles', 'main.css'), 'utf8');
  const html = readFileSync(page(DEF), 'utf8');
  for (const m of html.matchAll(/<canvas\b[^>]*>/g)) {
    const tag = m[0], h = (tag.match(/\sheight="(\d+)"/) || [])[1];
    if (!h || /\sdata-fill\b/.test(tag) || h === '300') continue;   // 300px is the CSS default
    if (!css.includes(`canvas[height="${h}"]`)) {
      report(page(DEF), lineOf(html, m.index), `canvas height="${h}" has no rule .viz:not(dialog) canvas[height="${h}"] { --h: ${h}px; } in main.css: the page would shift while loading`);
    }
    const narrow = (tag.match(/\sdata-h-narrow="(\d+)"/) || [])[1];
    if (narrow && !css.includes(`canvas[data-h-narrow="${narrow}"]`)) {
      report(page(DEF), lineOf(html, m.index), `canvas data-h-narrow="${narrow}" has no matching height rule in main.css`);
    }
  }
}

if (problems.length) {
  console.error(`lint:ui: ${problems.length} issue(s)\n` + problems.map((p) => '  ' + p).join('\n'));
  process.exit(1);
}
console.log('lint:ui: no issues');
