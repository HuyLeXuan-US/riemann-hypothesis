/* ==========================================================================
   viz/music.js — Chapter 10: explicit formula, error “tunnel”, sound
   ========================================================================== */
import Plot from '../lib/plot.js';
import RH from '../lib/math.js';
(function () {
  'use strict';
  const { $, tx, fmt, fmtFixed, COLORS, alpha } = Plot;
  const ZEROS = RH.ZEROS;

  /* ---------- 10.1 Rebuilding ψ(x) from the zeros ---------- */
  (function explicitFormula() {
    const el = $('ex-canvas');
    const nS = $('ex-n'), nV = $('ex-n-val'), xS = $('ex-x'), xV = $('ex-x-val'), readout = $('ex-readout');
    nS.max = ZEROS.length;
    const XMAX = 120;
    // ψ(n) for integer n
    const psiInt = new Float64Array(XMAX + 1);
    const jumps = [];
    for (let n = 2; n <= XMAX; n++) {
      const f = RH.factorize(n);
      const lam = f.length === 1 ? Math.log(f[0][0]) : 0;
      psiInt[n] = psiInt[n - 1] + lam;
      if (lam) jumps.push(n);
    }
    const psi = (x) => psiInt[Math.min(XMAX, Math.floor(x))];
    const LN2PI = Math.log(2 * Math.PI);
    function approx(x, N) {
      const lx = Math.log(x), sx = Math.sqrt(x);
      let s = x - LN2PI - 0.5 * Math.log(1 - 1 / (x * x));
      for (let k = 0; k < N; k++) {
        const g = ZEROS[k];
        s -= 2 * sx * (0.5 * Math.cos(g * lx) + g * Math.sin(g * lx)) / (0.25 + g * g);
      }
      return s;
    }
    const st = Plot.canvas(el, draw);
    function draw() {
      const ctx = st.ctx, N = +nS.value, X = +xS.value;
      ctx.clearRect(0, 0, st.w, st.h);
      const f = Plot.frame(st, [0, X], [-2, X * 1.12], { l: 40 });
      Plot.axes(ctx, f, { xlabel: 'x', ylabel: 'ψ(x)', xfmt: (v) => fmt(v, 0), yfmt: (v) => fmt(v, 0) });
      ctx.save(); Plot.clipFrame(ctx, f);
      // vertical lines at primes & prime powers
      ctx.font = Plot.FONT.tiny; ctx.textAlign = 'center';
      let lastRight = -Infinity;  // right edge of the last drawn number: skip any number that would overlap it (narrow canvas)
      const rightLimit = f.pad.l + f.W - 16;  // leave room for the axis label "x"
      for (const p of jumps) {
        if (p > X) break;
        const isPrime = RH.factorize(p)[0][1] === 1;
        ctx.strokeStyle = isPrime ? alpha(COLORS.green, 0.12) : alpha(COLORS.violet, 0.12);
        ctx.beginPath(); ctx.moveTo(f.X(p), f.pad.t); ctx.lineTo(f.X(p), f.pad.t + f.H); ctx.stroke();
        if (X <= 50) {
          const half = ctx.measureText(String(p)).width / 2, px = f.X(p);
          if (px - half >= lastRight + 3 && px + half <= rightLimit) {
            ctx.fillStyle = isPrime ? alpha(COLORS.green, 0.7) : alpha(COLORS.violet, 0.7);
            ctx.fillText(p, px, f.pad.t + f.H - 6);
            lastRight = px + half;
          }
        }
      }
      // actual staircase
      ctx.strokeStyle = COLORS.green; ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.moveTo(f.X(0), f.Y(0));
      let prev = 0;
      for (let n = 1; n <= X; n++) {
        if (psiInt[n] !== prev) { ctx.lineTo(f.X(n), f.Y(prev)); ctx.lineTo(f.X(n), f.Y(psiInt[n])); prev = psiInt[n]; }
      }
      ctx.lineTo(f.X(X), f.Y(prev)); ctx.stroke();
      // Riemann's formula
      Plot.curve(ctx, f, (x) => approx(x, N), { color: COLORS.teal, width: 2, from: 1.02, samples: Math.round(f.W * 1.5), glow: 6 });
      ctx.restore();
      nV.textContent = N; xV.textContent = X;
      const xs = X - 0.5;
      const err = Math.abs(approx(xs, N) - psi(xs));
      readout.innerHTML =
        (N === 0
          ? tx('music.noZeros')
          : tx('music.zeros', { n: N, from: fmtFixed(ZEROS[0], 2), to: fmtFixed(ZEROS[N - 1], 2) })) +
        '<br>' + tx('music.compare', { x: fmtFixed(xs, 1), psi: fmtFixed(psi(xs), 3), approx: fmtFixed(approx(xs, N), 3), err: fmtFixed(err, 3) }) +
        '<br>' + tx('music.legend');
    }
    nS.addEventListener('input', draw);
    xS.addEventListener('input', draw);
    let timer = 0;
    $('ex-play').addEventListener('click', () => {
      clearInterval(timer);
      nS.value = 0; draw();
      timer = setInterval(() => {
        const v = +nS.value;
        if (v >= ZEROS.length) { clearInterval(timer); return; }
        nS.value = v < 10 ? v + 1 : Math.min(ZEROS.length, v + 3);
        draw();
      }, 140);
    });

    /* Sound: each zero is a note with frequency proportional to γ */
    let actx = null;
    $('ex-sound').addEventListener('click', () => {
      try {
        actx = actx || new (window.AudioContext || window.webkitAudioContext)();
        if (actx.state === 'suspended') actx.resume();
        const now = actx.currentTime + 0.05;
        const master = actx.createGain();
        master.gain.value = 0.18;
        master.connect(actx.destination);
        const K = 12;
        for (let k = 0; k < K; k++) {
          const g = ZEROS[k];
          const osc = actx.createOscillator();
          const gain = actx.createGain();
          osc.type = 'sine';
          osc.frequency.value = g * 16; // γ = 14.13 → ~226 Hz
          const t0 = now + k * 0.28;
          const amp = 14 / g;
          gain.gain.setValueAtTime(0, t0);
          gain.gain.linearRampToValueAtTime(amp, t0 + 0.04);
          gain.gain.setValueAtTime(amp, now + K * 0.28 + 0.2);
          gain.gain.exponentialRampToValueAtTime(0.0001, now + K * 0.28 + 2.6);
          osc.connect(gain); gain.connect(master);
          osc.start(t0); osc.stop(now + K * 0.28 + 2.7);
        }
        readout.innerHTML += '<br>' + tx('music.playing');
      } catch (e) {
        readout.innerHTML += '<br>' + tx('music.noAudio');
      }
    });
  })();

  /* ---------- 10.2 Error “tunnel” ---------- */
  (function errorBand() {
    const el = $('err-canvas');
    const PI = RH.PI_TABLE;           // from viz-primes.js (up to 10^6)
    const XMAX = PI.length - 1;
    const bound = (x) => Math.sqrt(x) * Math.log(x) / (8 * Math.PI);
    // precomputed samples
    const S = 1400, xs = [], errs = [];
    for (let i = 1; i <= S; i++) {
      const x = Math.round(2 + (XMAX - 2) * i / S);
      xs.push(x); errs.push(PI[x] - RH.li(x));
    }
    const st = Plot.canvas(el, draw);
    function draw() {
      const ctx = st.ctx;
      ctx.clearRect(0, 0, st.w, st.h);
      const B = bound(XMAX) * 1.25;  // leave room for the labels of the two bound curves
      const f = Plot.frame(st, [0, XMAX], [-B, B], { l: 52 });
      // band
      ctx.fillStyle = alpha(COLORS.teal, 0.13);
      ctx.beginPath();
      ctx.moveTo(f.X(2), f.Y(0));
      for (let i = 0; i <= 300; i++) { const x = 2 + (XMAX - 2) * i / 300; ctx.lineTo(f.X(x), f.Y(bound(x))); }
      for (let i = 300; i >= 0; i--) { const x = 2 + (XMAX - 2) * i / 300; ctx.lineTo(f.X(x), f.Y(-bound(x))); }
      ctx.closePath(); ctx.fill();
      Plot.axes(ctx, f, { xlabel: 'x', nx: 5, yfmt: (v) => fmt(v, 0) });  // x-axis goes to 10^6: labels are auto-formatted as a×10^n
      ctx.save(); Plot.clipFrame(ctx, f);
      Plot.curve(ctx, f, bound, { color: COLORS.teal, width: 1.6, from: 2 });
      Plot.curve(ctx, f, (x) => -bound(x), { color: COLORS.teal, width: 1.6, from: 2 });
      ctx.strokeStyle = COLORS.green; ctx.lineWidth = 2;
      ctx.beginPath();
      xs.forEach((x, i) => (i ? ctx.lineTo(f.X(x), f.Y(errs[i])) : ctx.moveTo(f.X(x), f.Y(errs[i]))));
      ctx.stroke();
      ctx.restore();
      ctx.font = Plot.FONT.label; ctx.fillStyle = COLORS.teal; ctx.textAlign = 'right';
      Plot.fillTextSup(ctx, '+ √{x}·ln x / (8π)', f.pad.l + f.W - 6, f.Y(bound(XMAX)) - 8);
      // Below the lower bound: the curve rises toward the left, so it doesn't cross the text.
      // Inset 18px from the right edge to avoid the axis label "x" in the bottom-right corner.
      Plot.fillTextSup(ctx, '− √{x}·ln x / (8π)', f.pad.l + f.W - 18, f.Y(-bound(XMAX)) + 16);
      ctx.fillStyle = COLORS.green; ctx.textAlign = 'left';
      ctx.fillText('π(x) − li(x)', f.X(XMAX * 0.55), f.Y(errs[Math.round(S * 0.55)]) + 20);
    }
  })();
})();
