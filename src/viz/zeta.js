/* ==========================================================================
   viz/zeta.js — Chapters 7, 8, 9: domain-coloring map, spiral, symmetry of zeros
   ========================================================================== */
import Plot from '../lib/plot.js';
import RH from '../lib/math.js';
(function () {
  'use strict';
  const { $, tx, bind, onLang, fmt, fmtFixed, fmtComplex, COLORS, alpha, rainbow } = Plot;
  const ZEROS = RH.ZEROS;

  /* ---------- Color for a complex number (re, im) → [r, g, b] ---------- */
  function hsl2rgb(h, s, l) {
    const a = s * Math.min(l, 1 - l);
    const f = (n) => {
      const k = (n + h * 12) % 12;
      return l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
    };
    return [f(0) * 255, f(8) * 255, f(4) * 255];
  }
  function colorOf(re, im) {
    if (!isFinite(re) || !isFinite(im)) return [255, 255, 255];
    const m = Math.hypot(re, im);
    let h = Math.atan2(im, re) / (2 * Math.PI);
    if (h < 0) h += 1;
    let l = 1 - 1 / (1 + Math.pow(m, 0.5));
    const lg = Math.log2(m + 1e-300);
    const ring = 0.86 + 0.14 * (lg - Math.floor(lg));
    l = Math.max(0, Math.min(1, l * ring));
    return hsl2rgb(h, 0.9, l);
  }

  /* ---------- 7.2 Domain-coloring map ---------- */
  (function domainColoring() {
    const el = $('dc-canvas');
    el.dataset.fixed = '1';
    const readout = $('dc-readout');
    const bGuides = $('dc-guides'), bZeros = $('dc-zeros');
    const XR = [-5, 5], YR = [-3, 42];
    let showGuides = true, showZeros = false, hover = null;
    let off = null, offCtx = null, img = null, cols = 0, rows = 0;
    let job = 0, rowDone = 0, pass = 0, started = false;

    const st = Plot.canvas(el, () => { if (started) restart(); else paint(); }, () => paint());
    const toS = (px, py) => [XR[0] + px / st.w * (XR[1] - XR[0]), YR[1] - py / st.h * (YR[1] - YR[0])];
    const toPx = (sr, si) => [(sr - XR[0]) / (XR[1] - XR[0]) * st.w, (YR[1] - si) / (YR[1] - YR[0]) * st.h];

    // Compute ζ for a whole row (fixed t) — optimized by sharing cos/sin across the row
    function zetaRow(t, sigmas, out) {
      const n = RH.termsFor(t), e = RH.borweinCoefs(n), L = RH.LOGS;
      const ca = new Float64Array(n), sa = new Float64Array(n);
      for (let k = 0; k < n; k++) { const a = -t * L[k + 1]; ca[k] = Math.cos(a); sa[k] = Math.sin(a); }
      const LN2 = Math.LN2;
      for (let i = 0; i < sigmas.length; i++) {
        const s = sigmas[i];
        const right = s >= 0.5;
        const sr = right ? s : 1 - s;        // evaluate η at sr ± it
        const sgn = right ? 1 : -1;          // ζ(1-s) uses imaginary part -t
        let re = 0, im = 0;
        for (let k = 0; k < n; k++) {
          const m = e[k] * Math.exp(-sr * L[k + 1]);
          re += m * ca[k]; im += sgn * m * sa[k];
        }
        // divide by 1 - 2^(1-s')
        const ti = sgn * t;
        const mm = Math.exp((1 - sr) * LN2), a = -ti * LN2;
        const dr = 1 - mm * Math.cos(a), di = -mm * Math.sin(a);
        const dd = dr * dr + di * di;
        let zr = (re * dr + im * di) / dd, zi = (im * dr - re * di) / dd;
        if (!right) {
          const c = RH.chi(s, t);
          const r2 = c[0] * zr - c[1] * zi; zi = c[0] * zi + c[1] * zr; zr = r2;
        }
        out[2 * i] = zr; out[2 * i + 1] = zi;
      }
    }

    function restart() {
      job++;
      const myJob = job;
      pass = 0; rowDone = 0;
      setupPass(4);
      const step = () => {
        if (myJob !== job) return;
        const t0 = performance.now();
        while (performance.now() - t0 < 14 && rowDone < rows) { renderRow(rowDone); rowDone++; }
        offCtx.putImageData(img, 0, 0);
        paint();
        if (rowDone < rows) requestAnimationFrame(step);
        else if (pass === 0) { pass = 1; setupPass(1); rowDone = 0; requestAnimationFrame(step); }
        else if (!hover) bind(readout, () => tx('map.ready'));
      };
      requestAnimationFrame(step);
    }
    let blockPx = 4, sigmas = null, buf = null, prevImg = null;
    function setupPass(block) {
      blockPx = block;
      cols = Math.ceil(st.w / block); rows = Math.ceil(st.h / block);
      prevImg = off && pass === 1 ? off : null;
      const c = document.createElement('canvas');
      c.width = cols; c.height = rows;
      if (prevImg) c.getContext('2d').drawImage(prevImg, 0, 0, cols, rows);
      off = c; offCtx = c.getContext('2d');
      img = prevImg ? offCtx.getImageData(0, 0, cols, rows) : offCtx.createImageData(cols, rows);
      sigmas = new Float64Array(cols);
      for (let i = 0; i < cols; i++) sigmas[i] = XR[0] + (i + 0.5) / cols * (XR[1] - XR[0]);
      buf = new Float64Array(cols * 2);
    }
    function renderRow(j) {
      const t = YR[1] - (j + 0.5) / rows * (YR[1] - YR[0]);
      zetaRow(t, sigmas, buf);
      const d = img.data;
      for (let i = 0; i < cols; i++) {
        const c = colorOf(buf[2 * i], buf[2 * i + 1]);
        const o = 4 * (j * cols + i);
        d[o] = c[0]; d[o + 1] = c[1]; d[o + 2] = c[2]; d[o + 3] = 255;
      }
    }

    function paint() {
      const ctx = st.ctx;
      ctx.clearRect(0, 0, st.w, st.h);
      if (off) {
        ctx.imageSmoothingEnabled = true;
        ctx.drawImage(off, 0, 0, st.w, st.h);
      }
      if (showGuides) drawGuides(ctx);
      if (showZeros) drawZeros(ctx);
      if (hover) {
        const p = toPx(hover[0], hover[1]);
        ctx.strokeStyle = COLORS.white; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(p[0], p[1], 7, 0, 6.283); ctx.stroke();
      }
    }
    function drawGuides(ctx) {
      ctx.save();
      ctx.font = Plot.FONT.label;
      // axes
      ctx.strokeStyle = alpha(COLORS.white, 0.55); ctx.lineWidth = 1;
      const o = toPx(0, 0);
      ctx.beginPath(); ctx.moveTo(0, o[1]); ctx.lineTo(st.w, o[1]); ctx.moveTo(o[0], 0); ctx.lineTo(o[0], st.h); ctx.stroke();
      // σ tick marks
      ctx.fillStyle = alpha(COLORS.white, 0.85); ctx.textAlign = 'center';
      ctx.shadowColor = COLORS.shadow; ctx.shadowBlur = 4;
      for (let s = -4; s <= 4; s += 2) {
        if (s === 0) continue;
        const p = toPx(s, 0);
        ctx.beginPath(); ctx.moveTo(p[0], p[1] - 4); ctx.lineTo(p[0], p[1] + 4); ctx.stroke();
        ctx.fillText(fmt(s, 0), p[0], p[1] + 17);
      }
      ctx.textAlign = 'left';
      for (let t = 10; t <= 40; t += 10) {
        const p = toPx(0, t);
        ctx.beginPath(); ctx.moveTo(p[0] - 4, p[1]); ctx.lineTo(p[0] + 4, p[1]); ctx.stroke();
        ctx.fillText(t + 'i', p[0] - 34, p[1] + 4);
      }
      // critical strip
      const a = toPx(0, YR[1]), b = toPx(1, YR[0]);
      ctx.shadowBlur = 0;
      ctx.strokeStyle = alpha(COLORS.green, 0.9); ctx.setLineDash([3, 4]); ctx.lineWidth = 1.2;
      ctx.strokeRect(a[0], a[1], b[0] - a[0], b[1] - a[1]);
      // critical line
      const c = toPx(0.5, 0);
      ctx.strokeStyle = alpha(COLORS.rose, 0.95); ctx.setLineDash([7, 5]); ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.moveTo(c[0], 0); ctx.lineTo(c[0], st.h); ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = COLORS.rose; ctx.textAlign = 'left'; ctx.shadowBlur = 4;
      ctx.fillText('σ = ½', c[0] + 6, 16);
      ctx.fillStyle = COLORS.green;
      ctx.fillText(tx('map.strip'), b[0] + 6, 34);
      const one = toPx(1, 0);
      ctx.fillStyle = COLORS.white;
      ctx.fillText('s = 1', one[0] + 8, one[1] - 8);
      ctx.restore();
    }
    function drawZeros(ctx) {
      ctx.save();
      ctx.lineWidth = 2;
      const mark = (s, t, col) => {
        const p = toPx(s, t);
        ctx.strokeStyle = col; ctx.shadowColor = col; ctx.shadowBlur = 8;
        ctx.beginPath(); ctx.arc(p[0], p[1], 9, 0, 6.283); ctx.stroke();
      };
      for (const g of ZEROS) if (g < YR[1]) mark(0.5, g, COLORS.rose);
      mark(-2, 0, COLORS.teal); mark(-4, 0, COLORS.teal);
      ctx.restore();
    }

    function onMove(e) {
      const r = el.getBoundingClientRect();
      hover = toS(e.clientX - r.left, e.clientY - r.top);
      const z = RH.zeta(hover[0], hover[1]);
      const m = Math.hypot(z[0], z[1]);
      // Always a 4th line (empty when there is no note), so the readout keeps one height while hovering
      let note = '<br>&nbsp;';
      if (m < 0.05) note = '<br><b class="p">' + tx('map.nearZero') + '</b>';
      else if (m > 20) note = '<br>' + tx('map.large');
      readout.innerHTML =
        's = <b>' + fmtFixed(hover[0], 3) + (hover[1] < 0 ? ' − ' : ' + ') + fmtFixed(Math.abs(hover[1]), 3) + 'i</b><br>' +
        'ζ(s) = <span class="c">' + fmtComplex(z, 4) + '</span><br>' +
        '|ζ(s)| = <b>' + fmtFixed(m, 4) + '</b>' + note;
      paint();
    }
    el.addEventListener('pointermove', onMove);
    el.addEventListener('pointerdown', onMove);
    el.addEventListener('pointerleave', () => { hover = null; paint(); });
    bGuides.addEventListener('click', () => { showGuides = !showGuides; bGuides.classList.toggle('on', showGuides); paint(); });
    bZeros.addEventListener('click', () => { showZeros = !showZeros; bZeros.classList.toggle('on', showZeros); paint(); });

    // only start computing once the reader scrolls nearby
    Plot.onVisible(el, (v) => { if (v && !started) { started = true; restart(); } }, '400px');

    // color-wheel legend
    (function wheel() {
      const w = $('dc-wheel');
      w.dataset.fixed = '1';
      const ws = Plot.canvas(w, () => {
        const ctx = ws.ctx, R = Math.min(ws.w, ws.h) / 2 - 22, cx = ws.w / 2, cy = ws.h / 2;
        const size = Math.ceil(2 * R);
        const im = ctx.createImageData(Math.ceil(size * ws.dpr), Math.ceil(size * ws.dpr));
        const S = size * ws.dpr;
        for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
          const u = (x / S) * 2 - 1, v = 1 - (y / S) * 2;
          const o = 4 * (y * S + x);
          if (u * u + v * v > 1) { im.data[o + 3] = 0; continue; }
          const c = colorOf(u * 3, v * 3);
          im.data[o] = c[0]; im.data[o + 1] = c[1]; im.data[o + 2] = c[2]; im.data[o + 3] = 255;
        }
        ctx.clearRect(0, 0, ws.w, ws.h);
        ctx.putImageData(im, Math.round((cx - R) * ws.dpr), Math.round((cy - R) * ws.dpr));
        ctx.fillStyle = COLORS.muted; ctx.font = Plot.FONT.label; ctx.textAlign = 'center';
        ctx.fillText('+', cx + R + 10, cy + 4); ctx.fillText('−', cx - R - 10, cy + 4);
        ctx.fillText('i', cx, cy - R - 6); ctx.fillText('−i', cx, cy + R + 15);
      });
    })();
  })();

  /* ---------- 8.1 Spiral ζ(σ + it) ---------- */
  (function spiral() {
    const elS = $('spiral-canvas'), elA = $('abs-canvas');
    const sig = $('spiral-sigma'), sigVal = $('spiral-sigma-val'), speed = $('spiral-speed');
    const playB = $('spiral-play'), readout = $('spiral-readout'), list = $('zero-list');
    Plot.labels(playB, ['common.play', 'common.pause', 'common.resume', 'common.playAgain']);
    const TMAX = 60, DT = 0.01;
    let sigma = 0.5, pts = [], absv = [], T = 0, view = null, absMax = 4;
    let found = [], flashes = [], minInfo = null;
    const stS = Plot.canvas(elS, draw), stA = Plot.canvas(elA, draw);

    function compute() {
      pts = []; absv = [];
      for (let i = 0; i * DT <= TMAX + 1e-9; i++) {
        const z = RH.zeta(sigma, i * DT);
        pts.push(z); absv.push(Math.hypot(z[0], z[1]));
      }
      let x0 = -1, x1 = 1, y0 = -1, y1 = 1;
      for (const z of pts) {
        if (!isFinite(z[0])) continue;
        x0 = Math.min(x0, z[0]); x1 = Math.max(x1, z[0]); y0 = Math.min(y0, z[1]); y1 = Math.max(y1, z[1]);
      }
      x0 = Math.max(x0, -4); x1 = Math.min(x1, 7); y0 = Math.max(y0, -5.5); y1 = Math.min(y1, 5.5);
      view = [x0 - 0.3, x1 + 0.3, y0 - 0.3, y1 + 0.3];
      absMax = Math.min(8, Math.max(...absv.filter(isFinite)) * 1.05);
    }
    function isHalf() { return Math.abs(sigma - 0.5) < 1e-9; }

    function draw() {
      if (!view) return;
      drawPlane(); drawAbs();
    }
    function drawPlane() {
      const ctx = stS.ctx, w = stS.w, h = stS.h;
      ctx.clearRect(0, 0, w, h);
      const pad = 18;
      const sc = Math.min((w - 2 * pad) / (view[1] - view[0]), (h - 2 * pad) / (view[3] - view[2]));
      const cx = w / 2 - (view[0] + view[1]) / 2 * sc, cy = h / 2 + (view[2] + view[3]) / 2 * sc;
      const P = (z) => [cx + z[0] * sc, cy - z[1] * sc];
      // grid
      ctx.strokeStyle = alpha(COLORS.white, 0.05); ctx.lineWidth = 1;
      ctx.beginPath();
      for (let x = Math.ceil(view[0]); x <= view[1]; x++) { const p = P([x, 0]); ctx.moveTo(p[0], 0); ctx.lineTo(p[0], h); }
      for (let y = Math.ceil(view[2]); y <= view[3]; y++) { const p = P([0, y]); ctx.moveTo(0, p[1]); ctx.lineTo(w, p[1]); }
      ctx.stroke();
      ctx.strokeStyle = alpha(COLORS.white, 0.25);
      ctx.beginPath(); ctx.moveTo(0, cy); ctx.lineTo(w, cy); ctx.moveTo(cx, 0); ctx.lineTo(cx, h); ctx.stroke();
      ctx.fillStyle = COLORS.faint; ctx.font = Plot.FONT.label;
      ctx.fillText('Re', w - 24, cy - 6); ctx.fillText('Im', cx + 6, 14);
      // curve
      const n = Math.min(pts.length - 1, Math.floor(T / DT));
      ctx.lineWidth = 2;
      let prev = null;
      for (let i = 1; i <= n; i++) {
        if (!isFinite(pts[i][0]) || !isFinite(pts[i - 1][0])) continue;
        const a = P(pts[i - 1]), b = P(pts[i]);
        const age = (n - i) / 600;
        const fade = Math.max(0.18, 1 - age);
        const hue = 40 + (i * DT / TMAX) * 300;
        ctx.strokeStyle = rainbow(hue, 62, fade.toFixed(3));
        ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
        prev = b;
      }
      // origin
      ctx.save();
      ctx.strokeStyle = COLORS.rose; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(cx, cy, 6, 0, 6.283); ctx.stroke();
      for (const f of flashes) {
        ctx.strokeStyle = alpha(COLORS.rose, Math.max(0, 1 - f.age).toFixed(3));
        ctx.beginPath(); ctx.arc(cx, cy, 6 + f.age * 60, 0, 6.283); ctx.stroke();
      }
      ctx.restore();
      if (prev && n > 0 && isFinite(pts[n][0])) {
        const p = P(pts[n]);
        ctx.save(); ctx.fillStyle = COLORS.white; ctx.shadowColor = COLORS.green; ctx.shadowBlur = 14;
        ctx.beginPath(); ctx.arc(p[0], p[1], 5, 0, 6.283); ctx.fill(); ctx.restore();
      }
      ctx.fillStyle = COLORS.muted; ctx.font = Plot.FONT.textMedium; ctx.textAlign = 'left';
      ctx.fillText(tx('spiral.plane', { s: fmtFixed(sigma, 2) }), 10, h - 10);
    }
    function drawAbs() {
      const ctx = stA.ctx;
      ctx.clearRect(0, 0, stA.w, stA.h);
      const f = Plot.frame(stA, [0, TMAX], [0, absMax], { l: 38, b: 30 });
      Plot.axes(ctx, f, { xlabel: 't', ylabel: '|ζ(σ + it)|', xfmt: (v) => fmt(v, 0), yfmt: (v) => fmt(v, 1) });
      ctx.save(); Plot.clipFrame(ctx, f);
      // faint full curve
      ctx.strokeStyle = alpha(COLORS.teal, 0.15); ctx.lineWidth = 1.5;
      ctx.beginPath();
      absv.forEach((v, i) => { const x = f.X(i * DT), y = f.Y(Math.min(v, absMax * 2)); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); });
      ctx.stroke();
      // portion already traversed
      const n = Math.min(absv.length - 1, Math.floor(T / DT));
      ctx.strokeStyle = COLORS.teal; ctx.lineWidth = 2.2;
      ctx.beginPath();
      for (let i = 0; i <= n; i++) { const x = f.X(i * DT), y = f.Y(Math.min(absv[i], absMax * 2)); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }
      ctx.stroke(); ctx.shadowBlur = 0;
      // cursor
      ctx.strokeStyle = alpha(COLORS.white, 0.4); ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(f.X(T), f.pad.t); ctx.lineTo(f.X(T), f.pad.t + f.H); ctx.stroke();
      // zeros found so far
      ctx.fillStyle = COLORS.rose;
      for (const g of found) { ctx.beginPath(); ctx.arc(f.X(g), f.Y(0), 4.5, 0, 6.283); ctx.fill(); }
      ctx.restore();
    }

    function updateReadout() {
      const i = Math.min(pts.length - 1, Math.floor(T / DT));
      const z = pts[i];
      let h = 't = <b>' + fmtFixed(T, 2) + '</b> &nbsp;·&nbsp; ζ(' + fmtFixed(sigma, 2) + ' + ' + fmtFixed(T, 2) + 'i) = <span class="c">' + fmtComplex(z, 3) + '</span> &nbsp;·&nbsp; |ζ| = <b>' + fmtFixed(absv[i], 3) + '</b>';
      if (isHalf()) h += '<br>' + tx('spiral.found', { n: found.length });
      else if (minInfo && T > 10) h += '<br>' + tx('spiral.miss', { v: fmtFixed(minInfo.v, 3), t: fmtFixed(minInfo.t, 2) });
      else h += '<br>&nbsp;';  // keep the second line, so the readout does not jump when it fills in
      readout.innerHTML = h;
    }

    // One chip per zero the run can reach (t <= TMAX), created up front and hidden until its zero is
    // met: the list keeps its final height from the start, so nothing below it moves during the run.
    const chips = ZEROS.map((g, k) => {
      if (g > TMAX) return null;
      const chip = document.createElement('span');
      chip.className = 'zero-chip';
      chip.dataset.k = k;
      chip.textContent = 'ρ' + (k + 1) + ': t ≈ ' + fmtFixed(g, 4);
      list.appendChild(chip);
      return chip;
    });
    function resetRun() {
      T = 0; found = []; flashes = []; minInfo = null;
      chips.forEach((c) => c && c.classList.remove('found'));
      updateReadout(); draw();
    }
    function advance(dt) {
      const v = 0.6 * Math.pow(1.45, +speed.value - 1);
      const prev = T;
      T = Math.min(TMAX, T + dt * v);
      if (isHalf()) {
        for (let k = 0; k < ZEROS.length; k++) {
          const g = ZEROS[k];
          if (g > prev && g <= T) {
            found.push(g); flashes.push({ age: 0 });
            if (chips[k]) chips[k].classList.add('found');
          }
        }
      } else {
        // track the closest approach to 0 (local minimum after t > 10)
        for (let i = Math.floor(prev / DT); i <= Math.floor(T / DT) && i < absv.length; i++) {
          if (i * DT > 10 && (!minInfo || absv[i] < minInfo.v)) minInfo = { v: absv[i], t: i * DT };
        }
      }
      for (const f of flashes) f.age += dt * 1.1;
      while (flashes.length && flashes[0].age > 1) flashes.shift();
      updateReadout(); draw();
      if (T >= TMAX && !flashes.length) { bind(playB, () => tx('common.playAgain')); return false; }
    }
    const anim = Plot.animator(elS, advance);
    playB.addEventListener('click', () => {
      if (anim.running) { anim.stop(); bind(playB, () => tx('common.resume')); return; }
      if (T >= TMAX) resetRun();
      anim.start(); bind(playB, () => tx('common.pause'));
    });
    $('spiral-reset').addEventListener('click', () => { resetRun(); });
    onLang(() => list.querySelectorAll('.zero-chip').forEach((c) => { const k = +c.dataset.k; c.textContent = 'ρ' + (k + 1) + ': t ≈ ' + fmtFixed(ZEROS[k], 4); }));
    function setSigma(v) {
      sigma = v; sigVal.textContent = fmtFixed(sigma, 2);
      compute(); resetRun();
      if (!anim.running) { anim.start(); bind(playB, () => tx('common.pause')); }
    }
    sig.addEventListener('input', () => setSigma(+sig.value / 100));
    onLang(() => { sigVal.textContent = fmtFixed(sigma, 2); updateReadout(); });
    $('spiral-half').addEventListener('click', () => { sig.value = 50; setSigma(0.5); });
    compute(); resetRun();
    let seen = false;
    // Reduced motion: don't autoplay; wait for the reader to press "Chạy"
    if (!Plot.reducedMotion) Plot.onVisible(elS, (v) => { if (v && !seen) { seen = true; anim.start(); bind(playB, () => tx('common.pause')); } }, '-120px');
  })();

  /* ---------- 8.3 Table of zeros: a computed data table ----------
     Their rows are written into the HTML at build time from lib/tables.js (so the page does not grow
     while loading); the in-place language switch rewrites their numbers like any other text. */

  /* ---------- 9.2 Hypothetical zero and its symmetric points (in #mirror-dialog) ---------- */
  (function mirror() {
    const el = $('mirror-canvas'), readout = $('mirror-readout');
    const XR = [-0.5, 1.5], YR = [-45, 45];
    let rogue = [0.78, 22], drag = false;
    const st = Plot.canvas(el, draw);
    const toPx = (s, t) => [(s - XR[0]) / (XR[1] - XR[0]) * st.w, (YR[1] - t) / (YR[1] - YR[0]) * st.h];
    const toS = (x, y) => [XR[0] + x / st.w * (XR[1] - XR[0]), YR[1] - y / st.h * (YR[1] - YR[0])];

    function draw() {
      const ctx = st.ctx, w = st.w, h = st.h;
      ctx.clearRect(0, 0, w, h);
      const a = toPx(0, 0), b = toPx(1, 0), c = toPx(0.5, 0);
      // critical strip
      ctx.fillStyle = alpha(COLORS.green, 0.07);
      ctx.fillRect(a[0], 0, b[0] - a[0], h);
      ctx.strokeStyle = alpha(COLORS.green, 0.4); ctx.setLineDash([3, 4]); ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(a[0], 0); ctx.lineTo(a[0], h); ctx.moveTo(b[0], 0); ctx.lineTo(b[0], h); ctx.stroke();
      // real axis
      ctx.setLineDash([]); ctx.strokeStyle = alpha(COLORS.white, 0.3);
      ctx.beginPath(); ctx.moveTo(0, a[1]); ctx.lineTo(w, a[1]); ctx.stroke();
      // critical line
      ctx.strokeStyle = COLORS.rose; ctx.setLineDash([7, 5]); ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.moveTo(c[0], 0); ctx.lineTo(c[0], h); ctx.stroke(); ctx.setLineDash([]);
      ctx.font = Plot.FONT.label; ctx.fillStyle = COLORS.faint; ctx.textAlign = 'center';
      ctx.fillText('σ = 0', a[0], h - 8); ctx.fillText('σ = 1', b[0], h - 8);
      ctx.fillStyle = COLORS.rose; ctx.textAlign = 'left'; ctx.fillText('σ = ½', c[0] + 10, 14);
      ctx.fillStyle = COLORS.faint; ctx.textAlign = 'left';
      ctx.fillText(tx('mirror.realAxis'), 8, a[1] - 6);
      // actual zeros
      for (const g of ZEROS) {
        if (g > YR[1]) break;
        for (const t of [g, -g]) {
          const p = toPx(0.5, t);
          ctx.fillStyle = COLORS.green; ctx.beginPath(); ctx.arc(p[0], p[1], 4, 0, 6.283); ctx.fill();
        }
      }
      // the three symmetric points: 1 − ρ, ρ̄, 1 − ρ̄
      const [s, t] = rogue;
      const mirrors = [[1 - s, t], [s, -t], [1 - s, -t]];
      const pr = toPx(s, t);
      ctx.strokeStyle = alpha(COLORS.violet, 0.55); ctx.setLineDash([4, 4]); ctx.lineWidth = 1.2;
      for (const m of mirrors) { const p = toPx(m[0], m[1]); ctx.beginPath(); ctx.moveTo(pr[0], pr[1]); ctx.lineTo(p[0], p[1]); ctx.stroke(); }
      ctx.setLineDash([]);
      for (const m of mirrors) {
        const p = toPx(m[0], m[1]);
        ctx.save(); ctx.fillStyle = COLORS.violet; ctx.shadowColor = COLORS.violet; ctx.shadowBlur = 12;
        ctx.beginPath(); ctx.arc(p[0], p[1], 8, 0, 6.283); ctx.fill(); ctx.restore();
      }
      ctx.save(); ctx.fillStyle = COLORS.rose; ctx.shadowColor = COLORS.rose; ctx.shadowBlur = 16;
      ctx.beginPath(); ctx.arc(pr[0], pr[1], 10, 0, 6.283); ctx.fill(); ctx.restore();
      ctx.strokeStyle = COLORS.white; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(pr[0], pr[1], 10, 0, 6.283); ctx.stroke();

      const on = Math.abs(s - 0.5) < 1e-9;
      const big = Math.max(s, 1 - s);
      readout.innerHTML = on
        ? tx('mirror.on', { t: fmtFixed(t, 2) })
        : tx('mirror.off', { s: fmtFixed(s, 2), s1: fmtFixed(1 - s, 2), t: fmtFixed(t, 2), big: fmtFixed(big, 2) });
    }
    function pick(e) {
      const r = el.getBoundingClientRect();
      let [s, t] = toS(e.clientX - r.left, e.clientY - r.top);
      s = Math.max(0.03, Math.min(0.97, s));
      t = Math.max(1, Math.min(YR[1] - 2, Math.abs(t)));
      if (Math.abs(s - 0.5) < 0.025) s = 0.5;
      rogue = [s, t];
      draw();
    }
    el.addEventListener('pointerdown', (e) => { drag = true; el.setPointerCapture(e.pointerId); pick(e); });
    el.addEventListener('pointermove', (e) => { if (drag) pick(e); });
    el.addEventListener('pointerup', () => { drag = false; });
    el.style.cursor = 'grab';
    // Keyboard: ← → change σ, ↑ ↓ change t, Home snaps to the line σ = ½ (canvas has tabindex="0")
    el.addEventListener('keydown', (e) => {
      let [s, t] = rogue;
      const big = e.shiftKey ? 5 : 1;
      if (e.key === 'ArrowLeft') s -= 0.02 * big;
      else if (e.key === 'ArrowRight') s += 0.02 * big;
      else if (e.key === 'ArrowUp') t += 1 * big;
      else if (e.key === 'ArrowDown') t -= 1 * big;
      else if (e.key === 'Home') s = 0.5;
      else return;
      e.preventDefault();
      s = Math.max(0.03, Math.min(0.97, s));
      t = Math.max(1, Math.min(YR[1] - 2, t));
      if (Math.abs(s - 0.5) < 0.01) s = 0.5;
      rogue = [s, t];
      draw();
    });
  })();
})();
