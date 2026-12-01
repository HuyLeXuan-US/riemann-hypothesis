/* ==========================================================================
   viz/series.js — Chapter 3: the Basel problem
   ========================================================================== */
import Plot from '../lib/plot.js';
(function () {
  'use strict';
  const { $, tx, fmt, fmtFixed, COLORS, alpha } = Plot;

  /* ---------- 3.3 Squeeze theorem for the Basel problem (step 6 in #basel-dialog) ---------- */
  (function baselViz() {
    const slider = $('basel-m'), val = $('basel-m-val'), readout = $('basel-readout');
    const MMAX = +slider.max, TARGET = Math.PI ** 2 / 6;
    const lower = (m) => (Math.PI ** 2 / 3) * m * (2 * m - 1) / ((2 * m + 1) ** 2);
    const upper = (m) => (Math.PI ** 2 / 3) * m * (2 * m + 2) / ((2 * m + 1) ** 2);
    const S = [0];
    for (let m = 1; m <= MMAX; m++) S.push(S[m - 1] + 1 / (m * m));
    const st = Plot.canvas($('basel-canvas'), draw);
    function draw() {
      const ctx = st.ctx, M = +slider.value;
      ctx.clearRect(0, 0, st.w, st.h);
      const f = Plot.frame(st, [0, MMAX + 1], [0.3, 1.8], { l: 46 });
      Plot.axes(ctx, f, { xlabel: 'm', xfmt: (v) => fmt(v, 0), yfmt: (v) => fmt(v, 1) });
      // π^2/6
      ctx.save();
      ctx.setLineDash([6, 5]); ctx.strokeStyle = COLORS.amber; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(f.pad.l, f.Y(TARGET)); ctx.lineTo(f.pad.l + f.W, f.Y(TARGET)); ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = COLORS.amber; ctx.font = Plot.FONT.value; ctx.textAlign = 'right';
      Plot.fillTextSup(ctx, 'π^2/6 ≈ ' + fmtFixed(1.6449, 4), f.pad.l + f.W - 4, f.Y(TARGET) - 8);
      // squeeze region
      ctx.fillStyle = alpha(COLORS.violet, 0.10);
      ctx.beginPath();
      for (let m = 1; m <= M; m++) m === 1 ? ctx.moveTo(f.X(m), f.Y(upper(m))) : ctx.lineTo(f.X(m), f.Y(upper(m)));
      for (let m = M; m >= 1; m--) ctx.lineTo(f.X(m), f.Y(lower(m)));
      ctx.closePath(); ctx.fill();
      const dot = (m, y, c, r) => { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(f.X(m), f.Y(y), r, 0, 6.283); ctx.fill(); };
      for (let m = 1; m <= M; m++) {
        const big = m === M ? 5 : 3;
        dot(m, upper(m), COLORS.teal, big);
        dot(m, lower(m), COLORS.rose, big);
        dot(m, S[m], COLORS.green, big);
      }
      ctx.restore();
      val.textContent = M;
      // numerically verify identity (2)
      const N = 2 * M + 1;
      let cot2 = 0;
      for (let k = 1; k <= M; k++) { const c = 1 / Math.tan(k * Math.PI / N); cot2 += c * c; }
      readout.innerHTML =
        'm = ' + M + ', N = 2m + 1 = ' + N + '<br>' +
        tx('basel.check', { cot: fmtFixed(cot2, 6), rhs: fmtFixed(M * (2 * M - 1) / 3, 6) }) + '<br>' +
        '<span class="p">' + fmtFixed(lower(M), 5) + '</span> &lt; <b>S<sub>' + M + '</sub> = ' + fmtFixed(S[M], 5) + '</b> &lt; <span class="c">' + fmtFixed(upper(M), 5) + '</span><br>' +
        tx('basel.gap', { gap: fmtFixed(upper(M) - lower(M), 5) });
    }
    slider.addEventListener('input', draw);
    let timer = 0;
    $('basel-play').addEventListener('click', () => {
      clearInterval(timer);
      slider.value = slider.min; draw();
      timer = setInterval(() => {
        if (+slider.value >= MMAX) { clearInterval(timer); return; }
        slider.value = +slider.value + 1; draw();
      }, 110);
    });
    $('basel-dialog').addEventListener('close', () => clearInterval(timer));
  })();
})();
