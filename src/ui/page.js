/* ==========================================================================
   ui/page.js — Navigation, scroll effects, tooltips, light/dark theme, hero background
   ========================================================================== */
import Plot from '../lib/plot.js';
import RH from '../lib/math.js';
(function () {
  'use strict';
  const { $, tx, bind, onLang } = Plot;

  /* ---------- Chapter numbers 1–12 in the top bar ---------- */
  const chapters = Array.from(document.querySelectorAll('section[data-nav]'));
  const stepsNav = $('chapter-steps');
  const footChapters = $('footer-chapters');
  const steps = [];  // [{ index into chapters, link, section, footer label }]
  chapters.forEach((sec, i) => {
    if (!/^c\d+$/.test(sec.id)) return;
    const n = sec.id.slice(1);
    const a = document.createElement('a');
    a.href = '#' + sec.id;
    a.textContent = n;
    stepsNav.appendChild(a);
    const step = { i, a, sec, n, foot: null };
    steps.push(step);
    // Same chapter in the footer index (written into the HTML by plugins/locale-pages.js): its last text node
    // is the short name from data-nav ("2. Đếm số nguyên tố" → "Đếm số nguyên tố"), renamed on a language switch
    const fa = footChapters && footChapters.querySelector('a[href="#' + sec.id + '"]');
    if (fa && fa.lastChild && fa.lastChild.nodeType === 3) step.foot = fa.lastChild;
  });
  // Names come from the page (h2, data-nav), which the language switch rewrites
  function labelChapters() {
    for (const { a, sec, n, foot } of steps) {
      const title = sec.querySelector('h2').textContent;
      a.dataset.label = title;
      a.setAttribute('aria-label', tx('nav.chapter', { n, title }));
      if (foot) foot.data = sec.dataset.nav.replace(/^\d+\.\s*/, '');
    }
  }
  labelChapters();
  onLang(() => { labelChapters(); update(); });

  const topbar = $('topbar');
  const where = $('where');
  const hero = $('top');
  const sbar = $('scrollbar');
  const sbarThumb = $('scrollbar-thumb');
  let sbarMax = 0;  // how far the thumb can travel (px)
  function update() {
    ticking = false;
    // Read all positions first, then write: avoids forcing repeated layouts
    const doc = document.documentElement;
    const p = doc.scrollTop / Math.max(1, doc.scrollHeight - doc.clientHeight);
    let idx = -1;
    const mid = window.innerHeight * 0.35;
    chapters.forEach((s, i) => { if (s.getBoundingClientRect().top < mid) idx = i; });
    // During a smooth scroll started by an in-page link, show the destination chapter right away
    if (navLock !== -1) idx = navLock >= 0 ? navLock : -1;
    // The top bar is transparent (and hides the chapter numbers) while still in the intro.
    // It switches exactly when the hero's bottom edge meets the top bar's edge (jumping to #tom-tat lands right there too).
    // 0.5px absorbs rounding error when the page is zoomed in/out.
    const onHero = hero.getBoundingClientRect().bottom > topbar.offsetHeight + 0.5;
    // Custom scrollbar: thumb length is proportional to the visible portion
    const trackH = sbar.clientHeight;
    const ratio = doc.clientHeight / Math.max(1, doc.scrollHeight);
    const thumbH = Math.max(40, Math.round(trackH * ratio));
    sbarMax = trackH - thumbH;

    $('progress').style.width = (p * 100).toFixed(2) + '%';
    sbar.classList.toggle('hidden', ratio >= 1);
    sbarThumb.style.height = thumbH + 'px';
    sbarThumb.style.transform = 'translateY(' + (p * sbarMax).toFixed(1) + 'px)';
    topbar.classList.toggle('on-hero', onHero);
    // Chapters already read: .done; current chapter: .current (aria-current="step")
    for (const { i, a } of steps) {
      a.classList.toggle('done', i < idx);
      const cur = i === idx;
      a.classList.toggle('current', cur);
      if (cur) a.setAttribute('aria-current', 'step'); else a.removeAttribute('aria-current');
    }
    const label = idx >= 0 ? chapters[idx].dataset.nav : '';
    if (where.textContent !== label) where.textContent = label;
  }
  // Coalesce scroll events: at most one update per frame
  let ticking = false;
  // While an in-page link's smooth scroll runs: the destination chapter's index, or -2 for a target
  // outside the chapters (the hero, via the logo); -1 when no such scroll is running. See "In-page links".
  let navLock = -1;
  function onScroll() {
    if (!ticking) { ticking = true; requestAnimationFrame(update); }
  }
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', onScroll);
  // Page load: updates run without transitions (.booting, set in the template's head script) until the page
  // has loaded, which is also when the browser restores the scroll position of a reload. Then allow them.
  const unboot = () => requestAnimationFrame(() => { update(); requestAnimationFrame(() => document.documentElement.classList.remove('booting')); });
  if (document.readyState === 'complete') unboot(); else window.addEventListener('load', unboot, { once: true });
  // The page grows as fonts, images and canvases load: recompute the thumb size
  new ResizeObserver(onScroll).observe(document.body);
  onScroll();

  /* ---------- Custom scrollbar: thumb dragging, track clicks ---------- */
  function scrollToRatio(r) {
    const doc = document.documentElement;
    const top = Math.min(1, Math.max(0, r)) * (doc.scrollHeight - doc.clientHeight);
    window.scrollTo({ top, behavior: 'instant' });
  }
  let drag = null;  // { y0, p0 }
  sbarThumb.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    e.preventDefault(); e.stopPropagation();
    const doc = document.documentElement;
    drag = { y0: e.clientY, p0: doc.scrollTop / Math.max(1, doc.scrollHeight - doc.clientHeight) };
    sbarThumb.setPointerCapture(e.pointerId);
    sbar.classList.add('dragging');
    doc.classList.add('scroll-dragging');
  });
  sbarThumb.addEventListener('pointermove', (e) => {
    if (!drag || sbarMax <= 0) return;
    scrollToRatio(drag.p0 + (e.clientY - drag.y0) / sbarMax);
  });
  function endDrag() {
    if (!drag) return;
    drag = null;
    sbar.classList.remove('dragging');
    document.documentElement.classList.remove('scroll-dragging');
  }
  sbarThumb.addEventListener('pointerup', endDrag);
  sbarThumb.addEventListener('pointercancel', endDrag);
  // Track click: jump so the thumb is centered on the click point
  sbar.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || e.target !== sbar || sbarMax <= 0) return;
    const half = sbarThumb.offsetHeight / 2;
    const doc = document.documentElement;
    const top = (e.clientY - half) / sbarMax * (doc.scrollHeight - doc.clientHeight);
    window.scrollTo({ top, behavior: 'smooth' });
  });

  /* ---------- Light / dark theme (paper / ink navy) ---------- */
  const root = document.documentElement;
  const darkMq = window.matchMedia('(prefers-color-scheme: dark)');
  const savedTheme = () => { try { return localStorage.getItem('ikigai-theme'); } catch (e) { return null; } };
  function applyTheme(t) {
    root.setAttribute('data-theme', t);
    const meta = document.querySelectorAll('meta[name="theme-color"]');
    meta.forEach((m) => m.setAttribute('content', t === 'dark' ? '#0B1221' : '#FBFBF9'));
  }
  applyTheme(root.getAttribute('data-theme') === 'dark' ? 'dark' : 'light');
  $('theme-toggle').addEventListener('click', () => {
    const t = root.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
    // Cross-fade the whole page at once (View Transitions). Without it, the body color eases over 200ms
    // while panels, text and borders switch instantly, so for a moment they don't match.
    // .theme-changing turns off those few color transitions so the new snapshot is already final.
    if (document.startViewTransition && !Plot.reducedMotion) {
      root.classList.add('theme-changing');
      const vt = document.startViewTransition(() => applyTheme(t));
      vt.finished.finally(() => root.classList.remove('theme-changing'));
    } else {
      applyTheme(t);
    }
    try { localStorage.setItem('ikigai-theme', t); } catch (e) { /* storage blocked by the browser: the change applies to this visit only */ }
  });
  // Follow the OS until the user picks a theme manually
  darkMq.addEventListener('change', (e) => { if (!savedTheme()) applyTheme(e.matches ? 'dark' : 'light'); });
  // Printing always uses the light theme (paper, ink text); the current theme is restored afterwards.
  // .viz panels stay dark islands thanks to print-color-adjust in main.css.
  let themeBeforePrint = null;
  window.addEventListener('beforeprint', () => {
    themeBeforePrint = root.getAttribute('data-theme');
    if (themeBeforePrint !== 'light') root.setAttribute('data-theme', 'light');
  });
  window.addEventListener('afterprint', () => {
    if (themeBeforePrint) root.setAttribute('data-theme', themeBeforePrint);
    themeBeforePrint = null;
  });

  /* ---------- Reveal on scroll ---------- */
  // Only hide blocks that are entirely below the viewport. Visible blocks (even when reloading mid-page)
  // stay as they are, so the first paint has no blank areas. Read all positions first, then write.
  const io = new IntersectionObserver((entries) => {
    for (const e of entries) if (e.isIntersecting) { e.target.classList.remove('pending'); io.unobserve(e.target); }
  }, { threshold: 0.08 });
  const reveals = Array.from(document.querySelectorAll('.reveal'));
  const below = reveals.map((el) => el.getBoundingClientRect().top > window.innerHeight);
  reveals.forEach((el, i) => { if (below[i]) { el.classList.add('pending'); io.observe(el); } });

  /* ---------- In-page links: chapter numbers, footer index, "Bắt đầu", skip link ----------
     1. The blocks the reader lands on are shown at once. A fade-and-rise starting after arrival would
        move the very heading they jumped to (24px).
     2. While the smooth scroll runs, the top bar already shows the destination chapter instead of
        lighting up every chapter on the way. The lock ends when scrolling ends. */
  function showNow(target) {
    const top = target.getBoundingClientRect().top;
    for (const el of reveals) {
      if (!el.classList.contains('pending')) continue;
      const r = el.getBoundingClientRect();
      if (r.bottom > top - 24 && r.top < top + window.innerHeight) {
        el.classList.add('reveal-instant');
        el.classList.remove('pending');
        io.unobserve(el);
        requestAnimationFrame(() => requestAnimationFrame(() => el.classList.remove('reveal-instant')));
      }
    }
  }
  let navTimer = 0;
  function endNavLock() { if (navLock === -1) return; navLock = -1; clearTimeout(navTimer); onScroll(); }
  document.addEventListener('click', (e) => {
    const a = e.target.closest('a[href^="#"]');
    if (!a || e.defaultPrevented || e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey) return;
    const id = decodeURIComponent(a.getAttribute('href').slice(1));
    const target = id && document.getElementById(id);
    if (!target) return;
    showNow(target);
    const ch = chapters.indexOf(target.closest('section[data-nav]'));
    navLock = ch >= 0 ? ch : -2;
    clearTimeout(navTimer);
    navTimer = setTimeout(endNavLock, 3000);  // fallback: no scrollend when already there, or in browsers without it
    onScroll();
  });
  window.addEventListener('scrollend', endNavLock);
  // The reader takes over (wheel, touch, keys): follow the real position again
  ['wheel', 'touchstart', 'keydown'].forEach((ev) => window.addEventListener(ev, endNavLock, { passive: true }));

  /* ---------- Glossary tooltips ---------- */
  const tip = $('tooltip');
  // Tooltip text is plain text; only √{…} is rendered as a radical with an overbar
  function setTipText(text) {
    tip.textContent = '';
    const re = /√\{([^}]*)\}/g;
    let last = 0, m;
    while ((m = re.exec(text))) {
      tip.append(text.slice(last, m.index) + '√');
      const r = document.createElement('span');
      r.className = 'radicand'; r.textContent = m[1];
      tip.append(r);
      last = re.lastIndex;
    }
    tip.append(text.slice(last));
  }
  // pt: pointer position ({ x, y }) when shown by mouse or touch, so a term broken over two lines gets
  // the tooltip on the line that was pointed at rather than between the two lines.
  function showTip(el, pt) {
    // An open dialog sits in the top layer and covers everything else: move the tooltip into the dialog containing the term
    const host = el.closest('dialog[open]') || document.body;
    if (tip.parentNode !== host) host.appendChild(tip);
    setTipText(el.dataset.tip);
    const vw = window.innerWidth, vh = window.innerHeight;
    tip.style.maxWidth = Math.min(320, vw - 24) + 'px';
    // Measure at the left edge: a fixed box shrinks to the room left of the viewport's right edge, so
    // measuring at the previous position (maybe near the right edge) would wrap the text too narrow.
    tip.style.left = '0px'; tip.style.top = '0px';
    const tw = tip.offsetWidth, th = tip.offsetHeight;
    const rects = Array.from(el.getClientRects());
    const r = (pt && rects.find((q) => pt.y >= q.top && pt.y <= q.bottom)) || rects[0] || el.getBoundingClientRect();
    // Centered on the term (its real width, not the maximum), kept 12px inside the viewport
    const left = Math.max(12, Math.min(r.left + r.width / 2 - tw / 2, vw - tw - 12));
    // Above the term; below it if there is no room above; never past the bottom edge
    let top = r.top - th - 10, below = false;
    if (top < 8) { top = Math.min(r.bottom + 10, vh - th - 8); below = true; }
    tip.style.left = left + 'px';
    tip.style.top = top + 'px';
    tip.classList.toggle('below', below);
    tip.classList.add('show');
  }
  function hideTip() { tip.classList.remove('show'); }
  document.querySelectorAll('dfn[data-tip]').forEach((el) => {
    el.tabIndex = 0;
    el.addEventListener('mouseenter', (e) => showTip(el, { x: e.clientX, y: e.clientY }));
    el.addEventListener('mouseleave', hideTip);
    el.addEventListener('focus', () => { if (!tip.classList.contains('show')) showTip(el); });
    el.addEventListener('blur', hideTip);
    el.addEventListener('click', (e) => { e.stopPropagation(); showTip(el, { x: e.clientX, y: e.clientY }); });
  });
  document.addEventListener('click', hideTip);
  onLang(hideTip);
  // capture: also catch scrolling inside dialogs, not just page scrolling
  document.addEventListener('scroll', hideTip, { passive: true, capture: true });
  window.addEventListener('resize', hideTip);

  /* ---------- Dialog: a [data-dialog="id"] button opens <dialog id> ---------- */
  // Native <dialog> handles focus containment, the Esc key, and returning focus to the button on close.
  document.querySelectorAll('[data-dialog]').forEach((btn) => {
    const dlg = $(btn.dataset.dialog);
    if (!dlg) return;
    btn.setAttribute('aria-haspopup', 'dialog');
    btn.addEventListener('click', (e) => {
      // Always open at the top: a dialog keeps its scroll position between openings otherwise
      dlg.scrollTop = 0;
      dlg.showModal();
      // [autofocus] in the sticky footer (e.g. the sieve's Play) is always visible, but focusing it can
      // still scroll the dialog toward the footer's place in the flow: undo that, so it opens at the top.
      if (document.activeElement && document.activeElement.closest('.dialog-foot')) dlg.scrollTop = 0;
      // If there is a text input, put the cursor in it; if there is [autofocus], let <dialog> handle it;
      // a multi-step dialog opened via keyboard (e.detail === 0) focuses the selected step.
      // Not when opened by mouse/touch, so the step circles don't show a stray focus ring.
      const field = dlg.querySelector('input[type=text]');
      if (field) { field.focus(); field.select(); }
      else if (e.detail === 0 && !dlg.querySelector('[autofocus]')) {
        const tab = dlg.querySelector('[role="tab"][aria-selected="true"]');
        if (tab) tab.focus();
      }
    });
  });

  /* ---------- Multi-step dialog: [data-steps] contains a tablist + tabpanels ---------- */
  // Click a step, use arrow/Home/End keys in the step list, or the "Bước trước"/"Bước sau" buttons.
  document.querySelectorAll('[data-steps]').forEach((root) => {
    const scope = root.closest('dialog') || root.parentElement;
    const tablist = root.querySelector('[role="tablist"]');
    const tabs = Array.from(tablist.querySelectorAll('[role="tab"]'));
    const panels = tabs.map((t) => $(t.getAttribute('aria-controls')));
    const scroller = root.querySelector('.steps-panels');
    const prev = scope.querySelector('[data-step-prev]');
    const next = scope.querySelector('[data-step-next]');
    Plot.labels(next, ['steps.next', 'steps.done']);
    const count = scope.querySelector('[data-step-count]');
    const last = tabs.length - 1;
    let cur = 0;
    function select(i, focus) {
      i = Math.max(0, Math.min(last, i));
      tabs.forEach((t, k) => {
        const on = k === i;
        t.setAttribute('aria-selected', on ? 'true' : 'false');
        t.tabIndex = on ? 0 : -1;
        t.classList.toggle('done', k < i);
        panels[k].hidden = !on;
      });
      cur = i;
      if (scroller) scroller.scrollTop = 0;
      if (count) bind(count, () => tx('steps.counter', { n: i + 1, total: tabs.length }));
      if (prev) prev.disabled = i === 0;
      if (next) bind(next, () => tx(i === last ? 'steps.done' : 'steps.next'));
      if (focus) tabs[i].focus();
    }
    tabs.forEach((t, k) => t.addEventListener('click', () => select(k)));
    tablist.addEventListener('keydown', (e) => {
      const map = { ArrowDown: cur + 1, ArrowRight: cur + 1, ArrowUp: cur - 1, ArrowLeft: cur - 1, Home: 0, End: last };
      if (!(e.key in map)) return;
      e.preventDefault();
      select(map[e.key], true);
    });
    if (prev) prev.addEventListener('click', () => select(cur - 1));
    if (next) next.addEventListener('click', () => {
      if (cur === last && scope.tagName === 'DIALOG') scope.close(); else select(cur + 1);
    });
    select(0);
  });
  document.querySelectorAll('dialog.dialog').forEach((dlg) => {
    dlg.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', () => dlg.close()));
    // Clicking the backdrop closes the dialog (only if both press and release happen outside the box)
    let downOutside = false;
    const outside = (e) => {
      const r = dlg.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };
    dlg.addEventListener('pointerdown', (e) => { downOutside = e.target === dlg && outside(e); });
    dlg.addEventListener('click', (e) => { if (downOutside && e.target === dlg && outside(e)) dlg.close(); downOutside = false; });
  });

  /* ---------- Click a section code to copy it ---------- */
  const tagTitles = () => document.querySelectorAll('h3 .tag').forEach((tag) => { tag.title = tx('tag.copyTitle'); });
  tagTitles();
  onLang(tagTitles);
  document.querySelectorAll('h3 .tag').forEach((tag) => {
    tag.addEventListener('click', () => {
      const text = tx('tag.copyText', { code: tag.textContent.trim() });
      // Feedback in a small bubble above the code (.tag.copied::after): the code keeps its text and
      // width, so the heading does not shift while "copied" shows.
      const done = () => {
        tag.dataset.copied = tx('tag.copied');
        tag.classList.add('copied');
        clearTimeout(tag._copiedTimer);
        tag._copiedTimer = setTimeout(() => tag.classList.remove('copied'), 1100);
      };
      if (navigator.clipboard) navigator.clipboard.writeText(text).then(done, done); else done();
    });
  });

  /* Math: formulas are prerendered into the HTML at build time (plugins/math-prerender.js). */

  /* ---------- Hero background: the ζ(1/2 + it) spiral ---------- */
  (function hero() {
    const el = $('hero-canvas');
    const pts = [];
    const T = 80, dt = 0.025;
    for (let t = 0; t <= T; t += dt) pts.push(RH.zeta(0.5, t));
    const zeroIdx = (RH.ZEROS || []).filter((g) => g < T).map((g) => Math.round(g / dt));
    const stars = Array.from({ length: 140 }, () => ({ x: Math.random(), y: Math.random(), r: Math.random() * 1.3 + 0.2, p: Math.random() * 6.28 }));
    let st, head = 0, time = 0;
    const flashes = [];
    // Colors come from the --hero-* tokens in main.css (they differ between light and dark themes)
    let pal;
    function readPalette() {
      const cs = getComputedStyle(document.documentElement);
      const v = (name) => cs.getPropertyValue(name).trim();
      pal = { star: v('--hero-star'), line: v('--hero-line-rgb'), zero: v('--hero-zero-rgb'), head: v('--hero-head'), glow: v('--hero-glow') };
    }
    readPalette();
    // Redraw whenever the theme changes, whether via the button, the OS, or any other way
    new MutationObserver(() => { readPalette(); draw(); }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    st = Plot.canvas(el, draw);
    // Fade in after the first frame (Plot.canvas draws in a microtask; the frame after that has it on screen)
    requestAnimationFrame(() => el.classList.add('drawn'));
    function map(z) {
      const s = Math.min(st.w, st.h) / 7.2;
      const cx = st.w * (st.w > 900 ? 0.5 : 0.5), cy = st.h * 0.5;
      return [cx + (z[0] - 0.6) * s, cy - z[1] * s];
    }
    function draw() {
      const ctx = st.ctx;
      ctx.clearRect(0, 0, st.w, st.h);
      for (const s of stars) {
        ctx.globalAlpha = 0.25 + 0.35 * Math.sin(time * 1.2 + s.p) ** 2;
        ctx.fillStyle = pal.star;
        ctx.beginPath(); ctx.arc(s.x * st.w, s.y * st.h, s.r, 0, 6.283); ctx.fill();
      }
      ctx.globalAlpha = 1;
      // whole path, faint
      ctx.strokeStyle = 'rgba(' + pal.line + ',0.10)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      pts.forEach((z, i) => { const p = map(z); i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]); });
      ctx.stroke();
      // comet tail
      const tail = 420;
      const h = Math.floor(head);
      for (let i = Math.max(1, h - tail); i <= h && i < pts.length; i++) {
        const a = 1 - (h - i) / tail;
        const p0 = map(pts[i - 1]), p1 = map(pts[i]);
        ctx.strokeStyle = 'rgba(' + pal.line + ',' + (a * 0.75).toFixed(3) + ')';
        ctx.lineWidth = 1 + a * 2;
        ctx.beginPath(); ctx.moveTo(p0[0], p0[1]); ctx.lineTo(p1[0], p1[1]); ctx.stroke();
      }
      if (h < pts.length) {
        const p = map(pts[h]);
        ctx.fillStyle = pal.head;
        ctx.shadowColor = pal.glow; ctx.shadowBlur = 18;
        ctx.beginPath(); ctx.arc(p[0], p[1], 3.5, 0, 6.283); ctx.fill();
        ctx.shadowBlur = 0;
      }
      // origin & flashes each time the path passes through 0
      const o = map([0, 0]);
      ctx.fillStyle = 'rgba(' + pal.zero + ',0.9)';
      ctx.beginPath(); ctx.arc(o[0], o[1], 3, 0, 6.283); ctx.fill();
      for (const f of flashes) {
        ctx.strokeStyle = 'rgba(' + pal.zero + ',' + Math.max(0, 1 - f.age).toFixed(3) + ')';
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(o[0], o[1], 4 + f.age * 50, 0, 6.283); ctx.stroke();
      }
    }
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduce) { head = pts.length - 1; draw(); return; }
    const anim = Plot.animator(el, (dt) => {
      time += dt;
      const prev = head;
      head += dt * 60;
      for (const zi of zeroIdx) if (prev < zi && head >= zi) flashes.push({ age: 0 });
      for (const f of flashes) f.age += dt * 0.9;
      while (flashes.length && flashes[0].age > 1) flashes.shift();
      if (head > pts.length + 420) head = 0;
      draw();
    });
    anim.start();
  })();

  /* ---------- Footer: band of zeros on the critical line ---------- */
  (function footerZeros() {
    const strip = $('fz-strip');
    const box = $('fz-ticks');
    const readout = $('fz-readout');
    const zeros = RH.ZEROS || [];
    if (!strip || !zeros.length) return;
    const T_MAX = 300;
    const pos = (t) => (t / T_MAX) * 100;

    const frag = document.createDocumentFragment();
    const ticks = zeros.map((t, i) => {
      const s = document.createElement('span');
      s.className = 'fz-tick';
      s.style.left = pos(t).toFixed(3) + '%';
      s.style.setProperty('--i', i);
      frag.appendChild(s);
      return s;
    });
    const halo = document.createElement('span');
    halo.className = 'fz-halo';
    frag.appendChild(halo);
    box.appendChild(frag);

    // Ticks rise one after another the first time the footer scrolls into view
    if (!Plot.reducedMotion && strip.getBoundingClientRect().top > window.innerHeight) {
      box.classList.add('pending');
      const obs = new IntersectionObserver((entries) => {
        if (!entries.some((e) => e.isIntersecting)) return;
        obs.disconnect();
        box.classList.add('rising');
        box.classList.remove('pending');
        // Drop the stagger once every tick is up, so hover feedback is immediate
        setTimeout(() => box.classList.remove('rising'), zeros.length * 6 + 700);
      }, { threshold: 0.5 });
      obs.observe(strip);
    }

    const fmt = (x) => Plot.fmtFixed(x, 4);
    let cur = -1;
    function select(i) {
      if (i === cur) return;
      if (cur >= 0) ticks[cur].classList.remove('on');
      cur = i;
      if (i < 0) { halo.classList.remove('on'); bind(readout, () => tx('footerZeros.hint')); return; }
      ticks[i].classList.add('on');
      halo.style.left = ticks[i].style.left;
      halo.classList.add('on');
      bind(readout, () => tx('footerZeros.zero', { n: i + 1, t: fmt(zeros[i]) }));
    }
    // Nearest zero to a pointer x position (zeros are sorted, so a binary search would do; 138 items is cheap enough)
    function nearest(clientX) {
      const r = strip.getBoundingClientRect();
      const t = ((clientX - r.left) / r.width) * T_MAX;
      let best = 0;
      for (let i = 1; i < zeros.length; i++) if (Math.abs(zeros[i] - t) < Math.abs(zeros[best] - t)) best = i;
      return best;
    }
    strip.addEventListener('pointermove', (e) => select(nearest(e.clientX)));
    strip.addEventListener('pointerdown', (e) => select(nearest(e.clientX)));
    strip.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse' && document.activeElement !== strip) select(-1); });
    strip.addEventListener('blur', () => select(-1));
    strip.addEventListener('keydown', (e) => {
      const last = zeros.length - 1;
      const next = { ArrowRight: cur + 1, ArrowUp: cur + 1, ArrowLeft: cur - 1, ArrowDown: cur - 1, Home: 0, End: last }[e.key];
      if (next === undefined) return;
      e.preventDefault();
      select(Math.max(0, Math.min(last, cur < 0 ? 0 : next)));
    });
  })();

  /* ---------- Readouts never shrink while you interact ----------
     A readout's text changes with hover, drag, sliders and animations, and its number of lines can change
     with it (an optional note, a longer sentence). Each readout keeps the tallest height it has had at
     the current width (min-height), so the panel below it never jumps up and down. The memory resets
     when the readout's width changes (resize, rotation, a dialog opening) and when the language changes.
     The CSS classes .lines-N reserve the usual height up front, so even the first change does not jump. */
  (function steadyReadouts() {
    if (!('ResizeObserver' in window)) return;
    const state = new Map();   // readout → { width, max }
    const ro = new ResizeObserver((entries) => {
      for (const e of entries) {
        const el = e.target, box = e.borderBoxSize && e.borderBoxSize[0];
        const width = box ? box.inlineSize : el.offsetWidth;
        const height = box ? box.blockSize : el.offsetHeight;
        if (!width) continue;  // hidden (closed dialog)
        const s = state.get(el);
        if (Math.abs(width - s.width) > 0.5) {
          // New width: forget the old maximum; the next callback measures the natural height again
          s.width = width; s.max = 0;
          if (el.style.minHeight) { el.style.minHeight = ''; continue; }
        }
        if (height > s.max + 0.5) { s.max = height; el.style.minHeight = height + 'px'; }
      }
    });
    document.querySelectorAll('.readout, .fz-readout, .num-result').forEach((el) => {
      state.set(el, { width: 0, max: 0 });
      ro.observe(el);
    });
    onLang(() => state.forEach((s, el) => { s.width = 0; s.max = 0; el.style.minHeight = ''; }));
  })();
})();
