import { defineConfig } from 'vite';
import mathPrerender from './plugins/math-prerender.js';
import localePages from './plugins/locale-pages.js';

/* Pages come from src/template.html + src/locales/<lang>/ (see plugins/locale-pages.js): one HTML page per
   language, the default at the site root and the others in their own folder (en/). They share all CSS
   and JS; src/lib/i18n.js switches between them in place. */
export default defineConfig({
  // Relative base: the build works both at a domain root and in a subdirectory (e.g. GitHub Pages).
  base: './',
  // localePages generates the HTML; mathPrerender then typesets its $...$ formulas (MathJax) so raw LaTeX never shows.
  plugins: [localePages(), mathPrerender()],
  server: { open: true },
  build: { outDir: 'dist', assetsDir: 'assets' },
});
