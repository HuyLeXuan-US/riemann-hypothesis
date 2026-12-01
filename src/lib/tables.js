/* ==========================================================================
   lib/tables.js — Rows of the computed data tables: 2.2 (Gauss), 2.3 (π(x)), 8.3 (zeros)

   plugins/locale-pages.js writes these rows into each language's HTML (build and dev), so the tables
   have their full height while the page loads (nothing below them shifts, #links land right) and can
   be read without JavaScript and in print. The in-place language switch rewrites their numbers like
   any other text, so the browser never builds them.
   Each function takes the language's { fmt, fmtFixed } from lib/format.js (the same formatting as
   Plot.fmt / Plot.fmtFixed). Runs in Node; no DOM access.
   ========================================================================== */
import RH from './math.js';

const sup = (k) => '<sup>' + k + '</sup>';
const PMAX = 1000000;
let PI = null;
// π(n) for n ≤ 10^6, computed once per build
const piTable = () => (PI = PI || RH.primePiTable(PMAX));
const LI2 = RH.li(2);
const Li = (x) => (x <= 2 ? 0 : RH.li(x) - LI2);

// 2.2 Step 1: primes in the last tenth of 10^3 … 10^6, average gap, ln x
function gaussRows({ fmt, fmtFixed }) {
  const P = piTable();
  let h = '';
  for (const b of [1000, 10000, 100000, 1000000]) {
    const a = b * 0.9, c = P[b] - P[a];
    h += '<tr><td>' + fmt(a, 0) + ' → ' + fmt(b, 0) + '</td><td>' + fmt(c, 0) +
      '</td><td class="tone-green">' + fmtFixed((b - a) / c, 2) +
      '</td><td class="tone-teal">' + fmtFixed(Math.log(b), 2) + '</td></tr>';
  }
  return h;
}

// 2.3 π(10^k) and its two approximations, k = 1 … 10
const PIK = [4, 25, 168, 1229, 9592, 78498, 664579, 5761455, 50847534, 455052511];
function pcRows({ fmt }) {
  let h = '';
  PIK.forEach((p, i) => {
    const k = i + 1, x = Math.pow(10, k);
    const L = Li(x), g = x / Math.log(x);
    h += '<tr><td>10' + sup(k) + '</td><td class="tone-green">' + fmt(p, 0) + '</td><td>' + fmt(Math.round(g), 0) +
      '</td><td>' + fmt(Math.round(L), 0) + '</td><td class="tone-teal">' + fmt(Math.round(L - p), 0) + '</td></tr>';
  });
  return h;
}

// 8.3 The first ten zeros, in two column pairs
function zerosRows({ fmtFixed }) {
  const Z = RH.ZEROS;
  let h = '';
  for (let i = 0; i < 5; i++) {
    h += '<tr><td>ρ' + (i + 1) + '</td><td class="tone-rose">' + fmtFixed(Z[i], 6) + '…</td>' +
      '<td>ρ' + (i + 6) + '</td><td class="tone-rose">' + fmtFixed(Z[i + 5], 6) + '…</td></tr>';
  }
  return h;
}

// By table id: locale-pages.js fills the empty <tbody> of <table id="…"> with these rows
export const TABLE_ROWS = { 'gauss-table': gaussRows, 'pc-table': pcRows, 'zeros-table': zerosRows };
