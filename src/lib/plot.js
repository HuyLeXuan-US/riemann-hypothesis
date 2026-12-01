/* ==========================================================================
   lib/plot.js — Lightweight <canvas> plotting utilities
   ========================================================================== */
import { LOCALE, DECIMAL, tx, onLang, bind, labels } from './i18n.js';
import { makeFormat } from './format.js';
const Plot = (function () {
  'use strict';

  /* Canvas palette (ink navy): visualization panels always have a dark background.
     green = Moegi (Ikigai accent) · teal = light Shinbashi · rose = Sakura · amber = Kohaku · violet = Fuji */
  const COLORS = {
    green: '#2BEE44', teal: '#1FB3C2', rose: '#F07A9A', amber: '#F0B54A', violet: '#B39DDB',
    text: '#C9D3E1', muted: '#8E9BB0', faint: '#78859B', line: '#1F2B42',  // faint is still text (axis numbers): ≥ 4.6:1 on the canvas background
    grid: 'rgba(228,234,243,0.06)', axis: 'rgba(228,234,243,0.28)', bg: '#0D1526',
    white: '#F5F7F4',   // selected point, arrowheads, outline of draggable points
    shadow: '#000000'   // drop shadow under text on color maps
  };
  // A COLORS entry with opacity a: alpha(COLORS.rose, 0.5) → 'rgba(240,122,154,0.5)'
  function alpha(hex, a) {
    const n = parseInt(hex.slice(1), 16);
    return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')';
  }
  // Rainbow ramp for arrow chains/spirals: hues in sequence, same saturation
  function rainbow(hue, light, a) {
    return 'hsla(' + hue + ',85%,' + light + '%,' + (a === undefined ? 1 : a) + ')';
  }
  // User has reduced motion enabled in the OS: plots don't auto-play animations
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* Canvas fonts, defined in one place to match the UI type scale in main.css: STIX Two Text for
     everything, as on the page (self-hosted via @fontsource-variable). Each size is 1px larger than with
     the old Inter / JetBrains Mono fonts: the serif needs it, and its narrower glyphs keep labels from
     getting wider. The smallest canvas text is 11px. */
  const FONT = {
    label: '13px "STIX Two Text Variable", "STIX Two Text", serif',          // axis labels, numeric data
    labelSmall: '12px "STIX Two Text Variable", "STIX Two Text", serif',
    tiny: '11px "STIX Two Text Variable", "STIX Two Text", serif',
    tinyStrong: '600 11px "STIX Two Text Variable", "STIX Two Text", serif',
    value: '14px "STIX Two Text Variable", "STIX Two Text", serif',          // highlighted values
    valueStrong: '600 14px "STIX Two Text Variable", "STIX Two Text", serif',
    text: '13px "STIX Two Text Variable", "STIX Two Text", serif',           // text annotations
    textMedium: '14px "STIX Two Text Variable", "STIX Two Text", serif',
    title: '600 15px "STIX Two Text Variable", "STIX Two Text", serif',
    symbol: '18px "STIX Two Text Variable", "STIX Two Text", serif'          // single symbols (★)
  };

  // Number format of the page language: vi "1.234,5" (decimal comma), en "1,234.5".
  // Shared with the build (lib/format.js), which writes computed table rows into the HTML.
  const { fmt, fmtFixed } = makeFormat(() => LOCALE, () => DECIMAL);
  function fmtComplex(z, digits) {
    if (digits === undefined) digits = 4;
    const re = z[0], im = z[1];
    if (!isFinite(re) || !isFinite(im)) return '∞';
    const sign = im < 0 ? ' − ' : ' + ';
    return fmtFixed(re, digits) + sign + fmtFixed(Math.abs(im), digits) + 'i';
  }

  /* On init, canvases only MEASURE their size; size WRITES are batched and run once
     in a microtask. Interleaving reads and writes would make each canvas force a full layout
     (17 canvases = 17 layouts on page load). */
  const pendingWrites = [];
  function flushWrites() { for (const f of pendingWrites.splice(0)) f(); }

  /* Canvas doesn't trigger font loading the way HTML text does, and drawn text doesn't update when fonts arrive.
     So: load the canvas fonts explicitly, then redraw every visible canvas once they're ready. */
  const redraws = [];
  if (document.fonts && document.fonts.load) {
    Promise.all([FONT.label, FONT.valueStrong, FONT.text, FONT.title].map((f) => document.fonts.load(f)))
      .then(() => { for (const r of redraws) r(); }, () => {});
  }

  // After a language change, redraw every canvas: labels and the readouts written by draw functions
  const langRedraws = [];
  onLang(() => { for (const r of langRedraws) r(); });

  /* HiDPI canvas that scales with its width. onResize(state) is called on every resize.
     onLangChange(state) is called after a language switch (default: onResize); pass a cheaper
     function when onResize does expensive work that does not depend on the language. */
  function canvas(el, onResize, onLangChange) {
    const ctx = el.getContext('2d');
    if (!el.dataset.h) el.dataset.h = el.getAttribute('height') || '300';
    const st = { el, ctx, w: 0, h: 0, dpr: 1 };
    function resize(silent) {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = el.clientWidth || el.parentElement.clientWidth || 300;
      const baseH = +el.dataset.h;
      let h = baseH;
      if (el.dataset.fill) h = el.parentElement.clientHeight;
      // Narrow canvas (phones): data-h-narrow sets a dedicated height (e.g. for a layout with more rows),
      // otherwise the height scales with the width
      else if (!el.dataset.fixed && w < 560) h = el.dataset.hNarrow ? +el.dataset.hNarrow : Math.round(Math.min(baseH, Math.max(240, w * 1.05)));
      st.w = w; st.h = h; st.dpr = dpr;
      const apply = () => {
        el.style.height = h + 'px';
        el.width = Math.round(w * dpr);
        el.height = Math.round(h * dpr);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      };
      if (silent === true) {
        // This microtask runs before the first draw (also a microtask, queued after it)
        if (!pendingWrites.length) queueMicrotask(flushWrites);
        pendingWrites.push(apply);
        return;
      }
      apply();
      if (onResize) onResize(st);
    }
    // A data-fill canvas (the hero) takes its parent's height, so it must also follow the parent's height:
    // e.g. the hero grows when the web font arrives and the title takes more lines.
    const fillHeight = () => (el.dataset.fill ? el.parentElement.clientHeight : 0);
    let lastW = -1, lastH = -1;
    const ro = new ResizeObserver(() => {
      const w = el.clientWidth, h = fillHeight();
      if (w && (Math.abs(w - lastW) > 1 || Math.abs(h - lastH) > 1)) { lastW = w; lastH = h; resize(); }
    });
    ro.observe(el);
    if (el.dataset.fill) ro.observe(el.parentElement);
    // Measure now, but defer the first draw until the calling script has finished initializing
    resize(true);
    if (onResize) queueMicrotask(() => onResize(st));
    lastW = el.clientWidth; lastH = fillHeight(); // no extra layout: nothing has been written yet
    st.resize = resize;
    redraws.push(() => { if (el.clientWidth && onResize) onResize(st); });
    const relabel = onLangChange || onResize;
    langRedraws.push(() => { if (el.clientWidth && relabel) relabel(st); });
    return st;
  }

  /* Coordinate frame: maps math (x, y) → pixels */
  function frame(st, xr, yr, pad) {
    pad = Object.assign({ l: 52, r: 16, t: 16, b: 34 }, pad || {});
    const W = st.w - pad.l - pad.r, H = st.h - pad.t - pad.b;
    const f = {
      xr, yr, pad, W, H,
      X: (x) => pad.l + (x - xr[0]) / (xr[1] - xr[0]) * W,
      Y: (y) => pad.t + (1 - (y - yr[0]) / (yr[1] - yr[0])) * H,
      ix: (px) => xr[0] + (px - pad.l) / W * (xr[1] - xr[0]),
      iy: (py) => yr[0] + (1 - (py - pad.t) / H) * (yr[1] - yr[0])
    };
    return f;
  }

  function niceStep(range, count) {
    const raw = range / Math.max(1, count);
    const mag = Math.pow(10, Math.floor(Math.log10(raw)));
    const n = raw / mag;
    const s = n < 1.5 ? 1 : n < 3 ? 2 : n < 7 ? 5 : 10;
    return s * mag;
  }
  function ticks(a, b, count) {
    const step = niceStep(b - a, count || 6);
    const out = [];
    for (let v = Math.ceil(a / step) * step; v <= b + step * 1e-9; v += step) out.push(+v.toPrecision(12));
    return out;
  }

  /* Draw grid + axes + labels */
  // Scientific notation for axis labels: 2×10^5, 10^6, 1,5×10^5 (vi) / 1.5×10^5 (en) (drawn with fillTextSup so the exponent is raised)
  function fmtSci(v) {
    if (v === 0) return '0';
    const sign = v < 0 ? '−' : '', a0 = Math.abs(v);
    let n = Math.floor(Math.log10(a0)), a = +(a0 / Math.pow(10, n)).toFixed(2);
    if (a >= 10) { a /= 10; n += 1; }
    return sign + (a === 1 ? '' : fmt(a, a % 1 ? (a * 10 % 1 ? 2 : 1) : 0) + '×') + '10^' + n;
  }
  const SCI_FROM = 1e5;  // axes whose absolute values reach this use a×10^n notation

  function axes(ctx, f, opts) {
    opts = opts || {};
    const big = (r) => Math.max(Math.abs(r[0]), Math.abs(r[1])) >= SCI_FROM;
    const xf = big(f.xr) ? fmtSci : (opts.xfmt || ((v) => fmt(v, 2)));
    const yf = big(f.yr) ? fmtSci : (opts.yfmt || ((v) => fmt(v, 2)));
    ctx.save();
    // X-axis ticks: thin them out until labels no longer overlap (narrow canvases on phones)
    ctx.font = FONT.label;
    let nx = opts.nx || Math.max(3, Math.round(f.W / 90));
    let xt = opts.xticks || ticks(f.xr[0], f.xr[1], nx);
    if (!opts.xticks) {
      for (let guard = 0; guard < 10 && xt.length > 2; guard++) {
        let gap = Infinity, widest = 0;
        xt.forEach((v, i) => {
          widest = Math.max(widest, supWidth(ctx, xf(v)));
          if (i) gap = Math.min(gap, f.X(v) - f.X(xt[i - 1]));
        });
        if (gap >= widest + 10) break;
        nx = Math.max(2, nx - 1);
        const fewer = ticks(f.xr[0], f.xr[1], nx);
        if (fewer.length < xt.length) xt = fewer;
        if (nx === 2) break;
      }
    }
    const yt = opts.yticks || ticks(f.yr[0], f.yr[1], opts.ny || Math.max(3, Math.round(f.H / 60)));
    ctx.lineWidth = 1;
    ctx.strokeStyle = COLORS.grid;
    ctx.beginPath();
    for (const v of xt) { const x = Math.round(f.X(v)) + 0.5; ctx.moveTo(x, f.pad.t); ctx.lineTo(x, f.pad.t + f.H); }
    for (const v of yt) { const y = Math.round(f.Y(v)) + 0.5; ctx.moveTo(f.pad.l, y); ctx.lineTo(f.pad.l + f.W, y); }
    ctx.stroke();
    // zero axes
    ctx.strokeStyle = COLORS.axis;
    ctx.beginPath();
    if (f.yr[0] <= 0 && f.yr[1] >= 0) { const y = Math.round(f.Y(0)) + 0.5; ctx.moveTo(f.pad.l, y); ctx.lineTo(f.pad.l + f.W, y); }
    if (f.xr[0] <= 0 && f.xr[1] >= 0 && !opts.noYAxis) { const x = Math.round(f.X(0)) + 0.5; ctx.moveTo(x, f.pad.t); ctx.lineTo(x, f.pad.t + f.H); }
    ctx.stroke();
    // labels
    ctx.fillStyle = COLORS.faint;
    ctx.font = FONT.label;
    ctx.textAlign = 'center'; ctx.textBaseline = 'top';
    const right = f.pad.l + f.W + f.pad.r;  // right edge of the canvas: labels near the edge are shifted inward instead of clipped
    for (const v of xt) {
      const s = xf(v), half = supWidth(ctx, s) / 2;
      const x = Math.max(half + 2, Math.min(right - half - 2, f.X(v)));
      fillTextSup(ctx, s, x, f.pad.t + f.H + 8);
    }
    ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
    for (const v of yt) fillTextSup(ctx, yf(v), f.pad.l - 8, f.Y(v));
    if (opts.xlabel) {
      ctx.textAlign = 'right'; ctx.textBaseline = 'bottom'; ctx.fillStyle = COLORS.muted;
      ctx.fillText(opts.xlabel, f.pad.l + f.W, f.pad.t + f.H - 4);
    }
    if (opts.ylabel) {
      ctx.textAlign = 'left'; ctx.textBaseline = 'top'; ctx.fillStyle = COLORS.muted;
      ctx.fillText(opts.ylabel, f.pad.l + 6, f.pad.t + 4);
    }
    ctx.restore();
  }

  /* Draw the curve y = fn(x) */
  function curve(ctx, f, fn, opts) {
    opts = opts || {};
    const x0 = opts.from !== undefined ? opts.from : f.xr[0];
    const x1 = opts.to !== undefined ? opts.to : f.xr[1];
    const n = opts.samples || Math.max(200, Math.round(f.W));
    ctx.save();
    ctx.strokeStyle = opts.color || COLORS.teal;
    ctx.lineWidth = opts.width || 2;
    if (opts.dash) ctx.setLineDash(opts.dash);
    ctx.beginPath();
    let pen = false;
    const yLim = (f.yr[1] - f.yr[0]) * 4;
    for (let i = 0; i <= n; i++) {
      const x = x0 + (x1 - x0) * i / n;
      const y = fn(x);
      if (!isFinite(y) || y > f.yr[1] + yLim || y < f.yr[0] - yLim) { pen = false; continue; }
      const px = f.X(x), py = f.Y(y);
      if (!pen) { ctx.moveTo(px, py); pen = true; } else ctx.lineTo(px, py);
    }
    ctx.stroke();
    ctx.restore();
  }

  function clipFrame(ctx, f) {
    ctx.beginPath();
    ctx.rect(f.pad.l, f.pad.t, f.W, f.H);
    ctx.clip();
  }

  function arrow(ctx, x0, y0, x1, y1, color, width, head) {
    const dx = x1 - x0, dy = y1 - y0, len = Math.hypot(dx, dy);
    if (len < 0.5) return;
    head = Math.min(head || 8, len * 0.45);
    const ux = dx / len, uy = dy / len;
    ctx.strokeStyle = color; ctx.fillStyle = color; ctx.lineWidth = width || 2;
    ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1 - ux * head * 0.8, y1 - uy * head * 0.8); ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x1 - ux * head - uy * head * 0.5, y1 - uy * head + ux * head * 0.5);
    ctx.lineTo(x1 - ux * head + uy * head * 0.5, y1 - uy * head - ux * head * 0.5);
    ctx.closePath(); ctx.fill();
  }

  /* Call cb(true/false) when the element enters/leaves the viewport */
  function onVisible(el, cb, margin) {
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) cb(e.isIntersecting);
    }, { rootMargin: margin || '100px' });
    io.observe(el);
  }

  /* Animation loop that only runs while the element is on screen */
  function animator(el, step) {
    let visible = false, running = false, raf = 0, last = 0;
    function frameFn(ts) {
      if (!running || !visible) { raf = 0; return; }
      const dt = last ? Math.min(0.05, (ts - last) / 1000) : 0;
      last = ts;
      const keep = step(dt);
      if (keep === false) { running = false; raf = 0; return; }
      raf = requestAnimationFrame(frameFn);
    }
    function kick() { if (running && visible && !raf) { last = 0; raf = requestAnimationFrame(frameFn); } }
    onVisible(el, (v) => { visible = v; kick(); });
    return {
      start() { running = true; kick(); },
      stop() { running = false; },
      get running() { return running; }
    };
  }

  /* Draw text with superscripts on canvas. Write exponents with ^: 'π^2/6', '10^{12}'.
     Don't use Unicode superscript characters (⁴⁵⁶…): their size and position differ from drawn superscripts, and not every font has them.
     Respects the current ctx.textAlign; superscripts are 72% of the font size and raised. */
  /* Draw text with simple math notation, preserving ctx.textAlign:
     - exponents: 'π^2/6', 'x^{1/2}'
     - radicals with an overbar: '√{x}·ln x' (never draw a bare √ on canvas) */
  function parseSup(text) {
    const parts = [];  // [string, kind]: kind is 'base' | 'sup' | 'sqrt'
    const re = /\^(\{[^}]*\}|−?\d+)|√\{([^}]*)\}/g;
    let last = 0, m;
    while ((m = re.exec(text))) {
      if (m.index > last) parts.push([text.slice(last, m.index), 'base']);
      if (m[1] !== undefined) parts.push([m[1].replace(/[{}]/g, ''), 'sup']);
      else { parts.push(['√', 'base']); parts.push([m[2], 'sqrt']); }
      last = re.lastIndex;
    }
    if (last < text.length) parts.push([text.slice(last), 'base']);
    return parts;
  }
  function supFonts(ctx) {
    const base = ctx.font;
    const size = parseFloat((base.match(/([\d.]+)px/) || [0, 12])[1]);
    return { base, size, small: base.replace(/([\d.]+)px/, (size * 0.72).toFixed(1) + 'px') };
  }
  // String width when drawn with fillTextSup (superscripts are smaller than normal text)
  function supWidth(ctx, text) {
    const { base, small } = supFonts(ctx);
    let w = 0;
    for (const [t, kind] of parseSup(text)) { ctx.font = kind === 'sup' ? small : base; w += ctx.measureText(t).width; }
    ctx.font = base;
    return w;
  }
  function fillTextSup(ctx, text, x, y) {
    const parts = parseSup(text);
    const { base, size, small } = supFonts(ctx);
    const widths = parts.map(([t, kind]) => { ctx.font = kind === 'sup' ? small : base; return ctx.measureText(t).width; });
    const total = widths.reduce((a, b) => a + b, 0);
    const align = ctx.textAlign;
    let cx = align === 'center' ? x - total / 2 : (align === 'right' || align === 'end') ? x - total : x;
    ctx.textAlign = 'left';
    parts.forEach(([t, kind], i) => {
      ctx.font = kind === 'sup' ? small : base;
      ctx.fillText(t, cx, kind === 'sup' ? y - size * 0.38 : y);
      if (kind === 'sqrt') {
        // Overbar from the top of the √ (the preceding part) across the whole radicand
        const top = y - ctx.measureText('√').actualBoundingBoxAscent;
        ctx.save();
        ctx.strokeStyle = ctx.fillStyle; ctx.lineWidth = Math.max(1, size * 0.075);
        ctx.beginPath(); ctx.moveTo(cx - widths[i - 1] * 0.25, top + 0.5); ctx.lineTo(cx + widths[i] + 1, top + 0.5); ctx.stroke();
        ctx.restore();
      }
      cx += widths[i];
    });
    ctx.font = base; ctx.textAlign = align;
  }

  function $(id) { return document.getElementById(id); }

  return { tx, onLang, bind, labels, COLORS, FONT, alpha, rainbow, reducedMotion, fmt, fmtFixed, fmtComplex, fmtSci, canvas, frame, ticks, axes, curve, clipFrame, arrow, onVisible, animator, fillTextSup, $ };
})();

export default Plot;
