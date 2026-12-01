/* ==========================================================================
   viz/primes.js — Chapters 1 & 2: factorization, sieve of Eratosthenes, π(x)
   ========================================================================== */
import Plot from '../lib/plot.js';
import RH from '../lib/math.js';
(function () {
  'use strict';
  const { $, tx, bind, onLang, fmt, COLORS } = Plot;

  // a fixed rule since the fonts did not all have every superscript digit; <sup> also keeps one consistent style.
  // the JetBrains Mono numeral font only has ¹²³, so other superscripts fall back to another font and look off.
  const sup = (k) => '<sup>' + k + '</sup>';
  function factorString(n) {
    const f = RH.factorize(n);
    return f.map(([p, k]) => p + (k > 1 ? sup(k) : '')).join(' · ');
  }

  /* ---------- 1.1 Factorization machine ---------- */
  (function factorBox() {
    const inp = $('factor-input'), out = $('factor-out');
    function run() {
      // keep digits only; the caret stays where it was (minus the characters removed before it)
      const digits = inp.value.replace(/\D/g, '');
      if (digits !== inp.value) {
        const caret = inp.value.slice(0, inp.selectionStart || 0).replace(/\D/g, '').length;
        inp.value = digits;
        inp.setSelectionRange(caret, caret);
      }
      const n = Math.floor(Number(digits));
      if (!isFinite(n) || n < 2) { out.innerHTML = '<span class="text-soft">' + tx('factor.enter') + '</span>'; return; }
      if (n > 999999999999999) { out.innerHTML = '<span class="text-soft">' + tx('factor.tooBig') + '</span>'; return; }
      const f = RH.factorize(n);
      if (f.length === 1 && f[0][1] === 1) {
        out.innerHTML = '<span class="tone-green">' + tx('factor.isPrime', { n }) + '</span>';
      } else {
        out.innerHTML = n + ' = <span class="tone-green">' + factorString(n) + '</span>';
      }
    }
    inp.addEventListener('input', run);
    onLang(run);
    run();
  })();

  /* ---------- 1.2 Sieve of Eratosthenes ---------- */
  (function sieveViz() {
    const N = 200;
    const grid = $('sieve-grid'), info = $('sieve-info');
    const playBtn = $('sieve-play'), resetBtn = $('sieve-reset'), speed = $('sieve-speed');
    Plot.labels(playBtn, ['common.play', 'common.pause', 'common.resume', 'common.playAgain']);
    const cells = [];
    for (let n = 1; n <= N; n++) {
      const c = document.createElement('div');
      c.className = 'cell' + (n === 1 ? ' one' : '');
      c.textContent = n;
      c.dataset.n = n;
      grid.appendChild(c);
      cells[n] = c;
    }

    // Build the list of animation steps
    function buildActions() {
      const acts = [];
      const crossed = new Uint8Array(N + 1);
      for (let p = 2; p * p <= N; p++) {
        if (crossed[p]) continue;
        acts.push({ t: 'cur', n: p, msg: () => tx('sieve.current', { p, m2: 2 * p, m3: 3 * p, m4: 4 * p }) });
        for (let m = 2 * p; m <= N; m += p) {
          if (!crossed[m]) { crossed[m] = 1; acts.push({ t: 'cross', n: m }); }
        }
        acts.push({ t: 'prime', n: p });
      }
      acts.push({ t: 'msg', msg: () => tx('sieve.stop') });
      for (let n = 2; n <= N; n++) if (!crossed[n] && n * n > N) acts.push({ t: 'prime', n, fast: true });
      acts.push({ t: 'done' });
      return acts;
    }

    let acts = [], idx = 0, timer = 0, playing = false, primeCount = 0;
    function reset() {
      stop();
      acts = buildActions(); idx = 0; primeCount = 0;
      cells.forEach((c, n) => { if (c) c.className = 'cell' + (n === 1 ? ' one' : ''); });
      bind(info, () => tx('sieve.start'));
      bind(playBtn, () => tx('common.play'));
    }
    function stop() { playing = false; clearTimeout(timer); bind(playBtn, () => tx('common.resume')); }
    function delay(a) {
      const s = +speed.value; // 1..10
      const base = 900 / Math.pow(1.55, s);
      if (a.t === 'cur') return base * 6 + 300;
      if (a.t === 'msg') return 2600;
      if (a.fast) return base * 0.6;
      return base;
    }
    function step() {
      if (idx >= acts.length) { playing = false; bind(playBtn, () => tx('common.play')); return; }
      const a = acts[idx++];
      const c = cells[a.n];
      if (a.t === 'cur') {
        // keep the current number highlighted pink while its multiples are crossed out
        grid.querySelectorAll('.cell.current').forEach((e) => e.classList.remove('current'));
        c.classList.add('current'); bind(info, a.msg);
      } else if (a.t === 'cross') {
        c.classList.add('crossed', 'hit');
        setTimeout(() => c.classList.remove('hit'), 220);
      } else if (a.t === 'prime') { c.classList.remove('current'); c.classList.add('prime'); primeCount++; }
      else if (a.t === 'msg') bind(info, a.msg);
      else if (a.t === 'done') {
        const pc = primeCount;
        bind(info, () => tx('sieve.done', { n: pc }));
        playing = false; bind(playBtn, () => tx('common.playAgain'));
        idx = acts.length;
        return;
      }
      if (playing) timer = setTimeout(step, delay(a));
    }
    playBtn.addEventListener('click', () => {
      if (playing) { stop(); return; }
      if (idx >= acts.length) reset();
      playing = true; bind(playBtn, () => tx('common.pause'));
      step();
    });
    resetBtn.addEventListener('click', reset);
    // Closing the dialog mid-run pauses it; on reopen the user presses "Tiếp tục" to resume
    $('sieve-dialog').addEventListener('close', () => { if (playing) stop(); });
    grid.addEventListener('click', (e) => {
      const c = e.target.closest('.cell');
      if (!c || playing) return;
      const n = +c.dataset.n;
      grid.querySelectorAll('.cell.sel').forEach((x) => x.classList.remove('sel'));
      c.classList.add('sel');
      if (n === 1) bind(info, () => tx('sieve.one'));
      else {
        const f = RH.factorize(n);
        if (f.length === 1 && f[0][1] === 1) bind(info, () => tx('sieve.prime', { n }));
        else bind(info, () => tx('sieve.composite', { n, factors: factorString(n), p: f[0][0] }));
      }
    });
    reset();
  })();

  /* ---------- Chapter 2: shared π(n) table and Li(x) ---------- */
  const PMAX = 1000000;
  const PI = RH.primePiTable(PMAX);
  const LI2 = RH.li(2);
  const Li = (x) => (x <= 2 ? 0 : RH.li(x) - LI2);
  RH.PI_TABLE = PI;

  /* ---------- 2.2 Step 1 (Gauss) and 2.3 (π(x)): computed data tables ----------
     Their rows are written into the HTML at build time from lib/tables.js (so the page does not grow
     while loading); the in-place language switch rewrites their numbers like any other text. */

  /* ---------- 2.2 Plot of π(x), Li(x), x/ln x ---------- */
  (function primeCountViz() {
    const slider = $('pc-x'), valEl = $('pc-x-val'), readout = $('pc-readout');
    const st = Plot.canvas($('pc-canvas'), draw);
    function X() {
      const v = +slider.value / 1000;
      const x = 30 * Math.pow(PMAX / 30, v);
      return x < 1000 ? Math.round(x) : Math.round(x / 100) * 100;
    }
    function draw() {
      const ctx = st.ctx, Xm = X();
      ctx.clearRect(0, 0, st.w, st.h);
      const ymax = Math.max(PI[Xm], Li(Xm)) * 1.1 + 1;
      const f = Plot.frame(st, [0, Xm], [0, ymax], { l: 64 });
      Plot.axes(ctx, f, { xfmt: (v) => fmt(v, 0), yfmt: (v) => fmt(v, 0), xlabel: 'x' });
      ctx.save(); Plot.clipFrame(ctx, f);
      Plot.curve(ctx, f, (x) => (x >= 2 ? x / Math.log(x) : NaN), { color: COLORS.rose, width: 2, dash: [6, 5], from: 2 });
      Plot.curve(ctx, f, Li, { color: COLORS.teal, width: 2.2, from: 2 });
      // π(x) staircase
      ctx.strokeStyle = COLORS.green; ctx.lineWidth = 2.4;
      ctx.beginPath();
      if (Xm <= 3000) {
        ctx.moveTo(f.X(0), f.Y(0));
        let prev = 0;
        for (let n = 1; n <= Xm; n++) {
          if (PI[n] !== prev) { ctx.lineTo(f.X(n), f.Y(prev)); ctx.lineTo(f.X(n), f.Y(PI[n])); prev = PI[n]; }
        }
        ctx.lineTo(f.X(Xm), f.Y(prev));
        // a dot at each prime when x is small
        ctx.stroke();
        if (Xm <= 200) {
          ctx.shadowBlur = 0; ctx.fillStyle = COLORS.green;
          for (let n = 2; n <= Xm; n++) if (PI[n] !== PI[n - 1]) { ctx.beginPath(); ctx.arc(f.X(n), f.Y(PI[n]), 2.6, 0, 6.283); ctx.fill(); }
        }
      } else {
        const cols = Math.round(f.W);
        for (let i = 0; i <= cols; i++) {
          const x = Math.round(Xm * i / cols);
          i ? ctx.lineTo(f.X(x), f.Y(PI[x])) : ctx.moveTo(f.X(x), f.Y(PI[x]));
        }
        ctx.stroke();
      }
      ctx.restore();
      valEl.textContent = fmt(Xm, 0);
      const p = PI[Xm], L = Li(Xm), g = Xm / Math.log(Xm);
      readout.innerHTML =
        tx('primeCount.readout', {
          x: fmt(Xm, 0), p: fmt(p, 0),
          li: fmt(L, 1), liErr: fmt(L - p, 1), liPct: fmt(Math.abs(L - p) / p * 100, 3),
          g: fmt(g, 1), gErr: fmt(g - p, 1), gPct: fmt(Math.abs(g - p) / p * 100, 2),
        });
    }
    slider.addEventListener('input', draw);
  })();
})();
