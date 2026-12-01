/* ==========================================================================
   viz/complex.js — Chapter 5: n^(-it) clocks and the 1/n^s arrow chain
   ========================================================================== */
import Plot from '../lib/plot.js';
import RH from '../lib/math.js';
(function () {
  'use strict';
  const { $, tx, bind, fmtFixed, fmtComplex, COLORS, alpha, rainbow } = Plot;

  /* ---------- 5.3 The clocks ---------- */
  (function clocks() {
    const el = $('clock-canvas');
    const sig = $('clock-sigma'), sigVal = $('clock-sigma-val'), tEl = $('clock-t'), play = $('clock-play');
    Plot.labels(play, ['common.play', 'common.pause']);
    const K = 8;
    let t = 0;
    const st = Plot.canvas(el, draw);
    function draw() {
      const ctx = st.ctx, sigma = +sig.value / 100;
      ctx.clearRect(0, 0, st.w, st.h);
      // Phones: 2 columns × 4 rows (canvas is taller via data-h-narrow) so the clock faces stay large enough
      const cols = st.w > 1100 ? 8 : st.w < 520 ? 2 : 4, rows = Math.ceil(K / cols);
      const cw = st.w / cols, ch = st.h / rows;
      const R = Math.max(18, Math.min(cw, ch) / 2 - 26);
      for (let i = 0; i < K; i++) {
        const n = i + 1;
        const cx = cw * (i % cols + 0.5), cy = ch * (Math.floor(i / cols) + 0.5) - 8;
        // clock face
        ctx.strokeStyle = COLORS.line; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.arc(cx, cy, R, 0, 6.283); ctx.stroke();
        ctx.fillStyle = alpha(COLORS.white, 0.15);
        for (let k = 0; k < 12; k++) {
          const a = k * Math.PI / 6;
          ctx.beginPath(); ctx.arc(cx + Math.cos(a) * (R - 5), cy + Math.sin(a) * (R - 5), 1.4, 0, 6.283); ctx.fill();
        }
        // real axis
        ctx.strokeStyle = alpha(COLORS.white, 0.08);
        ctx.beginPath(); ctx.moveTo(cx - R, cy); ctx.lineTo(cx + R, cy); ctx.stroke();
        // hand
        const L = R * Math.pow(n, -sigma);
        const ang = -t * Math.log(n);
        const hue = (i * 45) % 360;
        const color = rainbow(hue, 65);
        ctx.save();
        Plot.arrow(ctx, cx, cy, cx + L * Math.cos(ang), cy - L * Math.sin(ang), color, 2.6, 9);
        ctx.restore();
        ctx.fillStyle = COLORS.white; ctx.beginPath(); ctx.arc(cx, cy, 2.5, 0, 6.283); ctx.fill();
        // label
        ctx.fillStyle = COLORS.text; ctx.font = Plot.FONT.title; ctx.textAlign = 'center';
        ctx.fillText('n = ' + n, cx, cy + R + 18);
        ctx.fillStyle = COLORS.faint; ctx.font = Plot.FONT.labelSmall;
        // Narrow columns (phones): show only the number so labels of neighboring clocks don't collide
        ctx.fillText((cw < 96 ? fmtFixed(Math.log(n), 2) : tx('clocks.speed', { v: fmtFixed(Math.log(n), 2) })), cx, cy + R + 32);
      }
      sigVal.textContent = fmtFixed(sigma, 2);
      tEl.textContent = 't = ' + fmtFixed(t, 2);
    }
    const anim = Plot.animator(el, (dt) => { t += dt * 0.9; draw(); });
    // Reduced motion: don't autoplay; start at t = 2.5 so the hands are already spread apart
    if (Plot.reducedMotion) { t = 2.5; bind(play, () => tx('common.play')); } else anim.start();
    play.addEventListener('click', () => {
      if (anim.running) { anim.stop(); bind(play, () => tx('common.play')); }
      else { anim.start(); bind(play, () => tx('common.pause')); }
    });
    sig.addEventListener('input', draw);
  })();

  /* ---------- 5.4 Arrow chain (in #arrow-dialog) ---------- */
  (function arrows() {
    const el = $('arrow-canvas');
    const sigS = $('arrow-sigma'), tS = $('arrow-t'), sigV = $('arrow-sigma-val'), tV = $('arrow-t-val');
    const readout = $('arrow-readout'), dialog = $('arrow-dialog');
    const NMAX = 400;
    let sigma = 1.5, t = 6, shown = NMAX, raf = 0;
    let path = [], target = null;
    const st = Plot.canvas(el, draw);

    function compute() {
      path = [[0, 0]];
      let re = 0, im = 0;
      for (let n = 1; n <= NMAX; n++) {
        const l = Math.log(n), m = Math.exp(-sigma * l);
        re += m * Math.cos(-t * l); im += m * Math.sin(-t * l);
        path.push([re, im]);
      }
      target = sigma > 1 ? RH.zeta(sigma, t) : null;
    }

    function draw() {
      const ctx = st.ctx;
      ctx.clearRect(0, 0, st.w, st.h);
      // auto-fitting viewport
      let x0 = 0, x1 = 1, y0 = -0.15, y1 = 0.15;
      for (const p of path) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); }
      if (target) { x0 = Math.min(x0, target[0]); x1 = Math.max(x1, target[0]); y0 = Math.min(y0, target[1]); y1 = Math.max(y1, target[1]); }
      const mx = (x1 - x0) * 0.08, my = (y1 - y0) * 0.08;
      x0 -= mx; x1 += mx; y0 -= my; y1 += my;
      const pad = 24;
      const sc = Math.min((st.w - 2 * pad) / (x1 - x0), (st.h - 2 * pad) / (y1 - y0));
      const cx = st.w / 2 - (x0 + x1) / 2 * sc, cy = st.h / 2 + (y0 + y1) / 2 * sc;
      const P = (z) => [cx + z[0] * sc, cy - z[1] * sc];
      // axes
      ctx.strokeStyle = alpha(COLORS.white, 0.22); ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(0, cy); ctx.lineTo(st.w, cy); ctx.moveTo(cx, 0); ctx.lineTo(cx, st.h); ctx.stroke();
      ctx.fillStyle = COLORS.faint; ctx.font = Plot.FONT.label;
      ctx.textAlign = 'left'; ctx.fillText('0', cx + 5, cy + 14);
      ctx.fillText('Re', st.w - 26, cy - 6); ctx.fillText('Im', cx + 6, 14);
      // tick at 1 on the real axis
      const one = P([1, 0]);
      ctx.beginPath(); ctx.moveTo(one[0], cy - 4); ctx.lineTo(one[0], cy + 4); ctx.stroke();
      ctx.fillText('1', one[0] - 3, cy + 16);

      // `shown` may be fractional while replaying: k whole arrows, then arrow k+1 growing from its tail
      const f = Math.min(shown, NMAX), k = Math.floor(f), part = f - k;
      let tip = path[k];
      const seg = (n, z1) => {
        const a = P(path[n - 1]), b = P(z1);
        const c = rainbow((n * 9) % 360, (n < 30 ? 65 : 60));
        // the first arrows get arrowheads
        if (n <= 40) Plot.arrow(ctx, a[0], a[1], b[0], b[1], c, n < 8 ? 2.6 : 1.8, n < 8 ? 10 : 7);
        else { ctx.strokeStyle = c; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke(); }
      };
      for (let n = 1; n <= k; n++) seg(n, path[n]);
      if (part > 0 && k < NMAX) {
        const z0 = path[k], z1 = path[k + 1];
        tip = [z0[0] + (z1[0] - z0[0]) * part, z0[1] + (z1[1] - z0[1]) * part];
        seg(k + 1, tip);
      }
      // target point
      if (target) {
        const p = P(target);
        ctx.save();
        ctx.strokeStyle = COLORS.amber; ctx.lineWidth = 2.5;
        ctx.beginPath(); ctx.arc(p[0], p[1], 8, 0, 6.283); ctx.stroke();
        ctx.restore();
        ctx.fillStyle = COLORS.amber; ctx.font = Plot.FONT.value;
        ctx.fillText('ζ(s)', p[0] + 12, p[1] - 10);
      }
      // current point
      const h = P(tip);
      ctx.fillStyle = COLORS.white; ctx.beginPath(); ctx.arc(h[0], h[1], 3.5, 0, 6.283); ctx.fill();
      updateReadout(k);
    }

    let lastK = -1;
    function updateReadout(k) {
      if (k === lastK) return;  // during a replay most frames only grow the current arrow
      lastK = k;
      const s = fmtFixed(sigma, 2) + (t >= 0 ? ' + ' : ' − ') + fmtFixed(Math.abs(t), 2) + 'i';
      let h = 's = <b>' + s + '</b> &nbsp;·&nbsp; ' + tx('arrows.count', { k }) + '<br>';
      h += tx('arrows.endpoint', { k, z: fmtComplex(path[k], 4) }) + '<br>';
      if (target) h += tx('arrows.converges', { z: fmtComplex(target, 4) });
      else h += tx('arrows.diverges');
      readout.innerHTML = h;
    }

    /* Replay the chain in order: the first SLOW arrows grow one at a time (STEP ms each), so each term
       visibly adds on to the last; then the remaining short ones speed up smoothly (no pause between the two
       phases: the second starts at the same rate, 1 arrow per STEP ms) and finish in REST ms. */
    const SLOW = 12, STEP = 240, REST = 2000;
    const A = REST / (STEP * (NMAX - SLOW));  // linear share of phase 2 that matches the phase-1 rate
    const countAt = (ms) => {
      if (ms < SLOW * STEP) return ms / STEP;
      const v = Math.min(1, (ms - SLOW * STEP) / REST);
      return SLOW + (NMAX - SLOW) * (A * v + (1 - A) * v * v);
    };
    function replay(user) {
      cancelAnimationFrame(raf);
      // Reduced motion: opening the dialog shows the finished picture; the button still plays (the user asked for it)
      if (Plot.reducedMotion && !user) { shown = NMAX; draw(); return; }
      let t0 = 0;
      const tick = (ts) => {
        if (!t0) t0 = ts;
        shown = Math.min(NMAX, countAt(ts - t0));
        draw();
        if (shown < NMAX) raf = requestAnimationFrame(tick);
      };
      shown = 0; draw();
      raf = requestAnimationFrame(tick);
    }
    function sync() {
      sigS.value = Math.round(sigma * 100); tS.value = Math.round(t * 100);
      sigV.textContent = fmtFixed(sigma, 2); tV.textContent = fmtFixed(t, 2);
    }
    function update(anim) {
      compute(); sync(); lastK = -1;
      if (anim) replay(); else { cancelAnimationFrame(raf); shown = NMAX; draw(); }
    }
    sigS.addEventListener('input', () => { sigma = +sigS.value / 100; update(false); });
    Plot.onLang(sync);
    tS.addEventListener('input', () => { t = +tS.value / 100; update(false); });
    $('arrow-replay').addEventListener('click', () => replay(true));
    update(false);
    // Lives in #arrow-dialog: replay the animation on each open, stop on close
    document.querySelector('[data-dialog="arrow-dialog"]').addEventListener('click', () => replay());
    dialog.addEventListener('close', () => { cancelAnimationFrame(raf); shown = NMAX; });
  })();
})();
