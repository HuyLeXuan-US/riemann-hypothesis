/* ==========================================================================
   main.js — The app's single JS entry point (Vite entry)
   Import order = execution order: page shell → chapter visualizations.
   CSS is loaded via <link> in src/template.html (src/styles/index.css); MathJax formulas
   are prerendered at build time (plugins/math-prerender.js).
   ========================================================================== */
import './ui/page.js';          // navigation, tooltips, light/dark theme, hero background
import './viz/primes.js';       // chapters 1–2
import './viz/series.js';       // chapters 3, 4, 6
import './viz/complex.js';      // chapter 5
import './viz/zeta.js';         // chapters 7–9
import './viz/music.js';        // chapter 10
