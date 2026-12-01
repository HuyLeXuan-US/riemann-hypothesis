/* ==========================================================================
   plugins/locale-pages.js — One HTML page per language, built from src/locales/

   Source layout (adding a language = adding one folder + one entry in languages.json):
     src/template.html             shared shell: <head>, theme script, entry script; {{fields}}
     src/locales/languages.json    registry: code, URL path, number locale, decimal mark, switch label
     src/locales/<lang>/page.html  the page body in that language (same tags as every other language)
     src/locales/<lang>/meta.json  <title>, description, share-preview texts, label of a link to it
     src/locales/<lang>/ui.json    strings written by JS (read at runtime by src/lib/i18n.js)

   Output: the default language at the site root (index.html), every other language at
   <path>index.html (e.g. en/index.html). There are no HTML files at the project root: in dev the pages
   are served by a middleware, in build they are virtual Rollup entries.

   SITE_URL=https://example.com makes the share and hreflang URLs absolute and adds og:url + canonical.
   ========================================================================== */
import { readFileSync } from 'node:fs';
import { resolve, relative } from 'node:path';
import { makeFormat } from '../src/lib/format.js';
import { TABLE_ROWS } from '../src/lib/tables.js';

const LOCALES = 'src/locales';

export function readLanguages(root) {
  return JSON.parse(readFileSync(resolve(root, LOCALES, 'languages.json'), 'utf8'));
}

// Relative URL from the page at path `from` (e.g. "en/") to the site path `to` (e.g. "" or "og-image.png")
function rel(from, to) {
  const up = from.split('/').filter(Boolean).length;
  return (up ? '../'.repeat(up) : './') + to;
}
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

export function renderPage(root, code) {
  const { languages } = readLanguages(root);
  const lang = languages.find((l) => l.code === code);
  const read = (f) => readFileSync(resolve(root, f), 'utf8');
  const meta = (c) => JSON.parse(read(`${LOCALES}/${c}/meta.json`));
  const m = meta(code);
  const site = (process.env.SITE_URL || '').replace(/\/+$/, '');
  const url = (path) => (site ? `${site}/${path}` : rel(lang.path, path));

  // hreflang alternates (vite-ignore: Vite must not try to bundle "./" as a file)
  const alternates = languages.map((l) =>
    `  <link vite-ignore rel="alternate" hreflang="${l.code}" href="${url(l.path)}">\n`).join('') +
    (site ? `  <link rel="canonical" href="${site}/${lang.path}">\n` : '');
  // Language switch: one link per other language. With two languages the single link shows the language
  // being read (VI on the Vietnamese page) and switches to the other one; its aria-label and title, written
  // in the target language ("Read in English"), say what a click does. With more languages each link
  // shows its own label, so the links stay distinguishable.
  const others = languages.filter((l) => l.code !== code);
  const switches = others.map((l) => {
    const label = esc(meta(l.code).switchLabel);
    const text = others.length === 1 ? lang.label : l.label;
    return `<a class="lang-switch" data-lang-link href="${url(l.path)}" hreflang="${l.code}" lang="${l.code}" aria-label="${label}" title="${label}">${text}</a>`;
  }).join('\n    ');

  const fields = {
    lang: code,
    title: esc(m.title),
    description: esc(m.description),
    ogLocale: lang.ogLocale,
    ogImage: url('og-image.png'),
    ogImageAlt: esc(m.ogImageAlt),
    ogUrl: site ? `\n  <meta property="og:url" content="${site}/${lang.path}">` : '',
    alternates,
    // Preload the text font's files for the scripts this language uses (the CSS loads the rest on demand)
    fontPreload: (lang.fontSubsets || ['latin']).map((sub) =>
      `  <link rel="preload" href="/node_modules/@fontsource-variable/stix-two-text/files/stix-two-text-${sub}-wght-normal.woff2" as="font" type="font/woff2" crossorigin>\n`).join('') +
      // The math font every formula uses (STIX Two Math, regular): MathJax hides a formula until its font is in.
      // Same URL as in the inlined MathJax stylesheet (plugins/math-prerender.js); vite-ignore: emitted by that plugin.
      ['mjx-stx-zero', 'mjx-stx-n'].map((f) =>
        `  <link vite-ignore rel="preload" href="${rel(lang.path, `assets/mathjax/${f}.woff2`)}" as="font" type="font/woff2" crossorigin>\n`).join(''),
  };
  // Computed data tables (lib/tables.js): their empty <tbody> gets its rows in this language's number
  // format, so the table has its full height before any script runs.
  const numbers = makeFormat(() => lang.locale, () => lang.decimal);
  const page = read(`${LOCALES}/${code}/page.html`)
    .replace(/<!-- @lang-switch[^>]*-->/, () => switches)
    .replace(/(<table\b[^>]*\sid="([\w-]+)"[^>]*>[\s\S]*?<tbody>)(<\/tbody>)/g,
      (all, head, id, tail) => (TABLE_ROWS[id] ? head + TABLE_ROWS[id](numbers) + tail : all));
  // Footer index of the twelve chapters, from each <section id="cN" data-nav="N. Name">: written here rather
  // than by page.js, so the footer has its full height before any script runs and works without JS.
  const chapterLinks = Array.from(page.matchAll(/<section\b[^>]*\sid="c(\d+)"[^>]*\sdata-nav="\d+\.\s*([^"]*)"/g),
    ([, n, name]) => `<li><a href="#c${n}"><span class="n">${n.padStart(2, '0')}</span>${name}</a></li>`).join('');
  const body = page.replace(/(<ol id="footer-chapters">)(<\/ol>)/, (all, open, close) => open + chapterLinks + close);
  return read('src/template.html')
    .replace(/^<!--[\s\S]*?-->\s*/, '')                              // the template's own header comment
    .replace(/\{\{(\w+)\}\}/g, (all, k) => (k === 'content' ? body : (k in fields ? fields[k] : all)));
}

export default function localePages() {
  let root = process.cwd();
  // Absolute (posix) path of each page's virtual HTML file → language code
  let entries = {};
  const norm = (p) => p.replace(/\\/g, '/');
  const index = () => {
    const { languages } = readLanguages(root);
    entries = Object.fromEntries(languages.map((l) => [norm(resolve(root, l.path, 'index.html')), l.code]));
    return languages;
  };

  return {
    name: 'locale-pages',
    config(config) {
      root = resolve(config.root || process.cwd());
      const languages = index();
      const input = Object.fromEntries(languages.map((l) => [l.code, resolve(root, l.path, 'index.html')]));
      return { build: { rollupOptions: { input } } };
    },
    resolveId(id) {
      // Entries arrive as absolute paths; also accept root-relative ("/en/index.html")
      for (const p of [norm(id), norm(resolve(root, id.replace(/^\/(?![A-Za-z]:)/, '')))]) if (entries[p]) return p;
      return null;
    },
    load(id) {
      const code = entries[norm(id)];
      return code ? renderPage(root, code) : null;
    },
    configureServer(server) {
      // Serve "/" and "/<path>" (and their index.html) with the generated page, through Vite's HTML pipeline
      server.middlewares.use(async (req, res, next) => {
        try {
          const pathname = decodeURIComponent(new URL(req.url, 'http://x').pathname);
          const { languages } = readLanguages(root);
          const lang = languages.find((l) => pathname === '/' + l.path || pathname === '/' + l.path + 'index.html');
          if (!lang) {
            // "/en" without the trailing slash: relative URLs on the page need the slash
            const bare = languages.find((l) => l.path && pathname === '/' + l.path.replace(/\/$/, ''));
            if (bare) { res.statusCode = 301; res.setHeader('Location', '/' + bare.path); return res.end(); }
            return next();
          }
          const html = await server.transformIndexHtml(req.url, renderPage(root, lang.code), req.originalUrl);
          res.setHeader('Content-Type', 'text/html; charset=utf-8');
          res.setHeader('Cache-Control', 'no-cache');
          res.end(html);
        } catch (err) { next(err); }
      });
    },
    handleHotUpdate({ file, server }) {
      const f = norm(relative(root, file));
      if (f === 'src/template.html' || (f.startsWith(LOCALES + '/') && /\.(html|json)$/.test(f) && !f.endsWith('/ui.json'))) {
        index();
        server.ws.send({ type: 'full-reload' });
        return [];
      }
    },
  };
}
