/* ==========================================================================
   plugins/math-prerender.js — Prerender the $...$ math in the generated pages with MathJax 4

   Formulas are typeset at build time (and on every request under `npm run dev`) into MathJax
   CHTML, so readers never see raw "$\zeta(s)$" and the browser runs no math engine.
   The math font is STIX Two Math (MathJax's "mathjax-stix2"), drawn by the same design as the
   page's text font STIX Two Text, so letters and digits in formulas match the surrounding text.

   - Delimiters: $$...$$ is display math, $...$ is inline. Only text between tags is processed;
     <script>, <style>, <pre>, <code>, <textarea> and comments are skipped.
   - Each formula also carries hidden MathML (<mjx-assistive-mml>) for screen readers.
   - The MathJax stylesheet depends on the characters used, so before the first page is served
     every formula of every language is typeset once; all pages then get the same stylesheet.
     It is inlined in <head> before the site's own stylesheet, so main.css can override it.
   - Math font files are served from /assets/mathjax/ (dev: middleware; build: emitted as-is).
   ========================================================================== */
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { readLanguages, renderPage } from './locale-pages.js';

const require = createRequire(import.meta.url);
const FONT = 'mathjax-stix2';
const FONT_DIR = join(dirname(require.resolve('@mathjax/mathjax-stix2-font/package.json')), 'chtml', 'woff2');
const FONT_PATH = 'assets/mathjax';           // site-relative folder of the math font files
const FONT_URL_MARK = '%%MATH_FONT_URL%%';    // replaced per page by a URL relative to that page

/* ---------- MathJax (one instance, loaded on first use) ---------- */
let mathjax = null;
function loadMathJax() {
  mathjax ??= (async () => {
    const MathJax = require('mathjax/node-main.cjs');
    await MathJax.init({
      loader: {
        load: ['input/tex', 'output/chtml', 'a11y/assistive-mml'],
        // The default loader passes Windows paths ("d:/…") to import(), which only accepts URLs.
        require: (file) => import(pathToFileURL(/^[a-zA-Z]:|^\//.test(file) ? file : require.resolve(file)).href),
      },
      output: { font: FONT, fontURL: FONT_URL_MARK },
    });
    return MathJax;
  })();
  return mathjax;
}

// MathJax is not safe to call concurrently: typeset one formula at a time.
let queue = Promise.resolve();
const cache = new Map();   // "d|tex" or "i|tex" → HTML
function typeset(tex, display) {
  const key = (display ? 'd|' : 'i|') + tex;
  if (cache.has(key)) return Promise.resolve(cache.get(key));
  queue = queue.then(async () => {
    if (cache.has(key)) return;
    const MathJax = await loadMathJax();
    const node = await MathJax.tex2chtmlPromise(tex, { display });
    const html = MathJax.startup.adaptor.outerHTML(node)
      .replace(/ data-latex="[^"]*"/g, '');   // TeX source on every node: ~20% of the output, unused
    if (html.includes('<mjx-merror')) console.warn(`[math-prerender] TeX error in: ${tex}`);
    cache.set(key, html);
  });
  return queue.then(() => cache.get(key));
}

/* ---------- Finding formulas in the HTML ---------- */
// Group 1: skipped block / comment / tag (kept as is). Group 3: a run of text (math is rendered).
const TOKEN = /(<(script|style|pre|code|textarea)\b[\s\S]*?<\/\2\s*>|<!--[\s\S]*?-->|<[a-zA-Z!/][^>]*>)|([^<]+|<)/gi;

const decode = (s) => s
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"')
  .replace(/&#39;/g, "'").replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&');

// Find the closing delimiter, skipping the character after "\" and content inside {...}
function findEnd(delim, text, from) {
  let braces = 0;
  for (let i = from; i < text.length; i++) {
    if (braces <= 0 && text.startsWith(delim, i)) return i;
    const c = text[i];
    if (c === '\\') i++;
    else if (c === '{') braces++;
    else if (c === '}') braces--;
  }
  return -1;
}

// Calls fn(tex, display) for every formula and puts its return value in place of the formula
function eachFormula(html, fn) {
  const inText = (text) => {
    let out = '';
    let i = 0;
    while (i < text.length) {
      const j = text.indexOf('$', i);
      if (j < 0) { out += text.slice(i); break; }
      out += text.slice(i, j);
      const display = text.startsWith('$$', j);
      const delim = display ? '$$' : '$';
      const end = findEnd(delim, text, j + delim.length);
      if (end < 0) { out += text.slice(j); break; }
      out += fn(decode(text.slice(j + delim.length, end)), display);
      i = end + delim.length;
    }
    return out;
  };
  return html.replace(TOKEN, (m, tag, _name, text) =>
    tag !== undefined ? tag : (text.includes('$') ? inText(text) : text));
}

export async function prerenderMath(html) {
  const found = [];
  eachFormula(html, (tex, display) => { found.push(typeset(tex, display)); return ''; });
  await Promise.all(found);
  let count = 0;
  const out = eachFormula(html, (tex, display) => { count++; return cache.get((display ? 'd|' : 'i|') + tex); });
  return { html: out, count };
}

/* ---------- Stylesheet ---------- */
let warmed = null;
// Typeset every language's formulas once, so the stylesheet covers all characters on every page.
function warmUp(root) {
  warmed ??= Promise.all(readLanguages(root).languages.map((l) => prerenderMath(renderPage(root, l.code))));
  return warmed;
}

async function stylesheet() {
  const MathJax = await loadMathJax();
  return MathJax.startup.adaptor.textContent(MathJax.chtmlStylesheet());
}

// "./" for a page at the site root, "../" for /en/, …
function prefixFor(path) {
  const depth = (path || '/').split('?')[0].replace(/[^/]*$/, '').split('/').filter(Boolean).length;
  return depth ? '../'.repeat(depth) : './';
}

/* ---------- Vite plugin ---------- */
export default function mathPrerender() {
  let root = process.cwd();
  return [
    {
      name: 'math-prerender',
      configResolved(config) { root = config.root; },
      transformIndexHtml: {
        order: 'pre',
        async handler(html) {
          await warmUp(root);
          return (await prerenderMath(html)).html;
        },
      },
      configureServer(server) {
        server.middlewares.use((req, res, next) => {
          const m = /^\/assets\/mathjax\/([\w.-]+\.woff2)$/.exec(req.url.split('?')[0]);
          if (!m) return next();
          try {
            const data = readFileSync(join(FONT_DIR, m[1]));
            res.setHeader('Content-Type', 'font/woff2');
            res.end(data);
          } catch { next(); }
        });
      },
      // Emit only the font files the stylesheet declares (39 of the package's 68 today): no MathJax runs in
      // the browser, so a file no @font-face names can never be requested.
      async generateBundle() {
        await warmUp(root);
        const used = new Set((await stylesheet()).match(/[\w-]+\.woff2/g));
        for (const file of readdirSync(FONT_DIR)) {
          if (used.has(file)) {
            this.emitFile({ type: 'asset', fileName: `${FONT_PATH}/${file}`, source: readFileSync(resolve(FONT_DIR, file)) });
          }
        }
      },
    },
    {
      // After Vite's own HTML processing, so it leaves the inline stylesheet's url()s alone
      name: 'math-prerender:styles',
      transformIndexHtml: {
        order: 'post',
        async handler(html, ctx) {
          const css = (await stylesheet()).split(FONT_URL_MARK).join(prefixFor(ctx.path) + FONT_PATH);
          const tag = `<style id="mathjax-styles">\n${css}\n</style>\n`;
          const at = html.search(/<link\b[^>]*rel="stylesheet"/);
          return at >= 0 ? html.slice(0, at) + tag + '  ' + html.slice(at) : html.replace('</head>', tag + '</head>');
        },
      },
    },
  ];
}
