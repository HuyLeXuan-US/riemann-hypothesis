/* ==========================================================================
   lib/math.js — Math core for the Riemann Hypothesis website
   - Zeta function ζ(s) for any complex s (Borwein algorithm + functional equation)
   - Complex log-Gamma (Lanczos approximation)
   - Hardy's Z(t) and the Riemann–Siegel θ(t)
   - Prime sieve, li(x)
   ES module: works in both the browser and Node (import RH from './math.js').
   ========================================================================== */
import { ZEROS } from './zeros-data.js';

const RH = (function () {
  'use strict';

  const LN2 = Math.LN2;
  const LNPI = Math.log(Math.PI);
  const HALF_LN_2PI = 0.5 * Math.log(2 * Math.PI);
  const MAX_TERMS = 420;

  // ln(k) for k = 0..MAX_TERMS (LOGS[k] = ln k)
  const LOGS = new Float64Array(MAX_TERMS + 2);
  for (let k = 1; k < LOGS.length; k++) LOGS[k] = Math.log(k);

  /* ---------- Borwein algorithm for the eta function: η(s) = 1 - 1/2^s + 1/3^s - ... ---------- */
  const coefCache = new Map();
  function borweinCoefs(n) {
    let e = coefCache.get(n);
    if (e) return e;
    const d = new Float64Array(n + 1);
    let term = 1, sum = 1;
    d[0] = 1;
    for (let i = 1; i <= n; i++) {
      term *= (4 * (n + i - 1) * (n - i + 1)) / ((2 * i) * (2 * i - 1));
      sum += term;
      d[i] = sum;
    }
    const dn = d[n];
    e = new Float64Array(n);
    for (let k = 0; k < n; k++) e[k] = ((k & 1) ? -1 : 1) * (dn - d[k]) / dn;
    coefCache.set(n, e);
    return e;
  }

  // Number of terms needed for ~1e-12 error at imaginary part t
  function termsFor(t) {
    const a = Math.abs(t);
    const n = Math.ceil((Math.PI * a / 2 + Math.log(1 + 2 * a) + 30) / 1.7627);
    return Math.min(MAX_TERMS, Math.max(20, n));
  }

  // η(σ + it), returns [re, im]
  function eta(sr, si) {
    const n = termsFor(si);
    const e = borweinCoefs(n);
    let re = 0, im = 0;
    for (let k = 0; k < n; k++) {
      const l = LOGS[k + 1];
      const mag = e[k] * Math.exp(-sr * l);
      const ang = -si * l;
      re += mag * Math.cos(ang);
      im += mag * Math.sin(ang);
    }
    return [re, im];
  }

  /* ---------- Minimal complex arithmetic ([re, im] arrays) ---------- */
  function cmul(a, b) { return [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]]; }
  function cdiv(a, b) {
    const d = b[0] * b[0] + b[1] * b[1];
    return [(a[0] * b[0] + a[1] * b[1]) / d, (a[1] * b[0] - a[0] * b[1]) / d];
  }
  function cexp(a) { const m = Math.exp(a[0]); return [m * Math.cos(a[1]), m * Math.sin(a[1])]; }
  function clog(re, im) { return [0.5 * Math.log(re * re + im * im), Math.atan2(im, re)]; }
  function cabs(a) { return Math.hypot(a[0], a[1]); }

  /* ---------- Complex log Γ(z), Lanczos approximation (g = 7) ---------- */
  const LZ = [0.99999999999980993, 676.5203681218851, -1259.1392167224028,
    771.32342877765313, -176.61502916214059, 12.507343278686905,
    -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7];

  function lnGamma(zr, zi) {
    if (zr < 0.5) {
      // ln Γ(z) = ln Γ(z+1) - ln z  (keeps the branch continuous)
      const a = lnGamma(zr + 1, zi);
      const l = clog(zr, zi);
      return [a[0] - l[0], a[1] - l[1]];
    }
    zr -= 1;
    let xr = LZ[0], xi = 0;
    for (let i = 1; i < 9; i++) {
      const dr = zr + i, den = dr * dr + zi * zi;
      xr += LZ[i] * dr / den;
      xi -= LZ[i] * zi / den;
    }
    const tr = zr + 7.5, ti = zi;
    const lt = clog(tr, ti), lx = clog(xr, xi);
    const ar = zr + 0.5, ai = zi;
    return [
      ar * lt[0] - ai * lt[1] - tr + lx[0] + HALF_LN_2PI,
      ar * lt[1] + ai * lt[0] - ti + lx[1]
    ];
  }

  /* ---------- χ(s) in the functional equation ζ(s) = χ(s) ζ(1-s) ---------- */
  // χ(s) = 2^s π^(s-1) sin(πs/2) Γ(1-s)
  function chi(sr, si) {
    const lg = lnGamma(1 - sr, -si);
    const logRe = sr * LN2 + (sr - 1) * LNPI + lg[0];
    const logIm = si * LN2 + si * LNPI + lg[1];
    const x = Math.PI * sr / 2, y = Math.PI * si / 2;
    const sinz = [Math.sin(x) * Math.cosh(y), Math.cos(x) * Math.sinh(y)];
    return cmul(cexp([logRe, logIm]), sinz);
  }

  /* ---------- ζ(s) for all s ≠ 1 ---------- */
  function zeta(sr, si) {
    if (si === undefined) si = 0;
    if (si === 0 && sr === 0) return [-0.5, 0];
    if (si === 0 && sr === 1) return [Infinity, 0];
    if (sr >= 0.5) {
      const h = eta(sr, si);
      // ζ = η / (1 - 2^(1-s))
      const m = Math.exp((1 - sr) * LN2), a = -si * LN2;
      const den = [1 - m * Math.cos(a), -m * Math.sin(a)];
      return cdiv(h, den);
    }
    // Functional equation
    const z1 = zeta(1 - sr, -si);
    return cmul(chi(sr, si), z1);
  }

  /* ---------- Riemann–Siegel θ(t) and Hardy's Z(t) ---------- */
  function theta(t) {
    return lnGamma(0.25, t / 2)[1] - (t / 2) * LNPI;
  }
  // Z(t) is real, |Z(t)| = |ζ(1/2 + it)|, and changes sign at each zero
  function hardyZ(t) {
    const th = theta(t);
    const z = zeta(0.5, t);
    return Math.cos(th) * z[0] - Math.sin(th) * z[1];
  }

  /* ---------- Primes ---------- */
  // Returns a Uint8Array isComposite (0 = prime, for n ≥ 2)
  function sieve(N) {
    const comp = new Uint8Array(N + 1);
    comp[0] = comp[1] = 1;
    for (let i = 2; i * i <= N; i++) {
      if (!comp[i]) for (let j = i * i; j <= N; j += i) comp[j] = 1;
    }
    return comp;
  }
  function primesUpTo(N) {
    const comp = sieve(N), out = [];
    for (let i = 2; i <= N; i++) if (!comp[i]) out.push(i);
    return out;
  }
  // Prime-counting table π(n) for n = 0..N
  function primePiTable(N) {
    const comp = sieve(N);
    const pi = new Uint32Array(N + 1);
    let c = 0;
    for (let i = 0; i <= N; i++) { if (i >= 2 && !comp[i]) c++; pi[i] = c; }
    return pi;
  }
  function factorize(n) {
    const f = [];
    for (let p = 2; p * p <= n; p++) {
      let k = 0;
      while (n % p === 0) { n /= p; k++; }
      if (k) f.push([p, k]);
    }
    if (n > 1) f.push([n, 1]);
    return f;
  }

  /* ---------- Logarithmic integral li(x) ---------- */
  const EULER_GAMMA = 0.5772156649015329;
  function li(x) {
    if (x === 1) return -Infinity;
    const L = Math.log(x);
    let sum = 0, term = 1;
    for (let k = 1; k < 400; k++) {
      term *= L / k;           // L^k / k!
      const add = term / k;
      sum += add;
      if (Math.abs(add) < 1e-17 * Math.abs(sum)) break;
    }
    return EULER_GAMMA + Math.log(Math.abs(L)) + sum;
  }

  const API = {
    zeta, eta, chi, lnGamma, theta, hardyZ, termsFor, borweinCoefs, LOGS,
    cmul, cdiv, cexp, clog, cabs,
    sieve, primesUpTo, primePiTable, factorize, li
  };
  return Object.assign(API, { ZEROS });
})();

export default RH;
