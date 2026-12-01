/* ==========================================================================
   lib/i18n.js — Page language, UI strings, and switching language in place without a reload

   Languages live in src/locales/ (see plugins/locale-pages.js):
     languages.json        registry: code, URL path, number locale, decimal mark
     <lang>/page.html      page content in that language → one static HTML page per language
     <lang>/ui.json        strings written by JS, by key, with {placeholders}

   For JS-written text:
     tx('map.ready')                     the string for the current language (falls back to the default language)
     tx('sieve.done', { n: 46 })         with {n} filled in
     bind(el, () => tx('…'))             set el.innerHTML now and again after every language change
     onLang(fn)                          run fn after every language change

   Switching language does not navigate. Instead:
   1. At load, before any other module touches the DOM, record a skeleton of the page: for every
      node, its child nodes as they were in the HTML. JS later adds and replaces nodes freely; the
      skeleton still knows which live node corresponds to which node of the source HTML.
   2. On switch, fetch the current and the target page (static, so cached after the first time) and walk
      them side by side with the skeleton. Where they differ, update the live page: text node contents,
      translatable attributes (aria-label, data-tip, …) and whole formulas (MathJax mjx-container). Canvases, inputs,
      listeners and animation state are untouched. All pages share the same tags (lint:ui checks this).
   3. Update the URL with history.replaceState (a reload stays in the new language), then run the
      bind() renders and onLang() callbacks so JS-written text re-renders.
   ========================================================================== */
import config from '../locales/languages.json';

const dicts = {};
for (const [file, dict] of Object.entries(import.meta.glob('../locales/*/ui.json', { eager: true, import: 'default' }))) {
  dicts[file.split('/').slice(-2)[0]] = dict;
}
const BY_CODE = Object.fromEntries(config.languages.map((l) => [l.code, l]));
export const LANGUAGES = config.languages.map((l) => l.code);

const htmlLang = (document.documentElement.lang || '').toLowerCase();
export let LANG = BY_CODE[htmlLang] ? htmlLang : (LANGUAGES.find((c) => htmlLang.startsWith(c)) || config.default);
export let LOCALE = BY_CODE[LANG].locale;
export let DECIMAL = BY_CODE[LANG].decimal;

export function tx(key, vars) {
  let s = (dicts[LANG] && dicts[LANG][key]) ?? (dicts[config.default] && dicts[config.default][key]);
  if (s === undefined) { console.warn('i18n: missing key', key); return key; }
  if (vars) s = s.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? vars[k] : m));
  return s;
}

const callbacks = [];
export function onLang(fn) { callbacks.push(fn); }

const bound = new Map();
const labelOf = new WeakMap();   // button → its visible label span (see labels())
export function bind(el, render) {
  if (!el) return;
  el = labelOf.get(el) || el;
  bound.set(el, render);
  el.innerHTML = render();
}

/* A button whose label switches between a few strings (Play / Pause / Resume / Play again):
   every possible label is laid out in the same grid cell, all invisible except the current one, so the
   button is always as wide as its longest label in the current language. It never jumps or wraps
   when the label changes. Call once, before the first bind(); later bind(button, …) calls write into
   the visible label. CSS: button.btn-multi in main.css. */
export function labels(el, keys) {
  if (!el || labelOf.has(el)) return;
  const label = document.createElement('span');
  label.className = 'btn-label';
  label.append(...el.childNodes);
  const sizer = document.createElement('span');
  sizer.className = 'btn-sizer';
  sizer.setAttribute('aria-hidden', 'true');
  el.classList.add('btn-multi');
  el.replaceChildren(label, sizer);
  labelOf.set(el, label);
  bind(sizer, () => keys.map((k) => `<span>${tx(k)}</span>`).join(''));
}

/* ---------- 1. Skeleton of the page as written in the HTML ---------- */
// Subtrees that never hold translatable text, or whose content is compared as a whole
const OPAQUE = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEMPLATE', 'CANVAS', 'svg', 'math']);
const isMath = (n) => n.nodeName === 'MJX-CONTAINER';
function snap(node) {
  const s = { node, kids: null };
  if (node.nodeType === 1 && !OPAQUE.has(node.nodeName) && !isMath(node)) {
    s.kids = Array.from(node.childNodes, snap);
  }
  return s;
}
let skeleton = null;
// Built now, not lazily: other modules mutate the DOM right after this one is evaluated.
// Cost: a few milliseconds; MathJax internals (most of the page's nodes) are not descended into.
if (document.body) skeleton = snap(document.body);

/* ---------- 2. URLs and loading of the source pages ---------- */
// Site root = this page's URL minus its language folder ("…/en/" → "…/")
const here = new URL(location.href); here.hash = ''; here.search = '';
let base = here.href.replace(/index\.html$/, '');
const ownPath = BY_CODE[LANG].path;
if (ownPath && base.endsWith(ownPath)) base = base.slice(0, -ownPath.length);
const urlOf = (code) => base + BY_CODE[code].path;

const docs = {};
function loadDoc(code) {
  if (!docs[code]) {
    docs[code] = fetch(urlOf(code), { credentials: 'same-origin' })
      .then((r) => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.text(); })
      .then((html) => new DOMParser().parseFromString(html, 'text/html'));
    docs[code].catch(() => { delete docs[code]; });
  }
  return docs[code];
}

/* ---------- 3. Walk: make the live page match the target page ---------- */
const ATTRS = ['aria-label', 'title', 'alt', 'placeholder', 'data-tip', 'data-nav', 'data-label', 'lang', 'hreflang'];
// Never replace these wholesale: they hold state (canvas pixels, input values, listeners) or JS-built content
const LIVE = 'canvas, input, select, textarea, button, dialog, [id]';
const sameShape = (a, b) => a.length === b.length &&
  a.every((n, i) => n.nodeType === b[i].nodeType && n.nodeName === b[i].nodeName && isMath(n) === isMath(b[i]));

// s: skeleton node (live node + child skeletons), cur: matching node in the current language's page,
// tgt: matching node in the target page. Returns the skeleton node, updated to match tgt.
function sync(s, cur, tgt) {
  const live = s.node;
  if (cur.nodeType === 3) {
    if (cur.data !== tgt.data) live.data = tgt.data;
    return s;
  }
  if (cur.nodeType !== 1) return s;
  for (const name of ATTRS) {
    const a = cur.getAttribute(name), b = tgt.getAttribute(name);
    if (a === b) continue;
    if (b === null) live.removeAttribute(name); else live.setAttribute(name, b);
  }
  if (isMath(cur)) {
    if (cur.outerHTML === tgt.outerHTML) return s;
    const fresh = document.importNode(tgt, true);
    live.replaceWith(fresh);
    return { node: fresh, kids: null };
  }
  if (!s.kids) return s;
  const a = Array.from(cur.childNodes), b = Array.from(tgt.childNodes);
  if (s.kids.length !== a.length) return s;  // skeleton and source disagree: leave this block alone
  if (sameShape(a, b)) {
    s.kids = s.kids.map((k, i) => sync(k, a[i], b[i]));
    return s;
  }
  // Same elements, text placed differently (e.g. bold text moved within the sentence): keep the
  // element children (they may carry listeners, like glossary terms) and rebuild only the text between them.
  const ea = a.filter((n) => n.nodeType === 1), eb = b.filter((n) => n.nodeType === 1);
  const sk = s.kids.filter((k) => k.node.nodeType === 1);
  if (!sameShape(ea, eb) || sk.length !== ea.length) {
    // Different elements (lint:ui prevents this between pages). Replace wholesale only when that
    // cannot destroy live state.
    if (live.querySelector(LIVE)) return s;
    live.innerHTML = tgt.innerHTML;
    return snap(live);
  }
  let e = 0;
  const kids = b.map((n) => {
    if (n.nodeType !== 1) return snap(document.importNode(n, true));
    const k = sync(sk[e], ea[e], n); e++;
    return k;
  });
  // Swap only the text: old source text nodes out, new ones in before the element that follows them.
  // Children added by JS (not in the skeleton) stay where they are.
  for (const k of s.kids) if (k.node.nodeType !== 1 && k.node.parentNode === live) k.node.remove();
  let pending = [], lastEl = null;
  for (const k of kids) {
    if (k.node.nodeType === 1) { for (const t of pending) live.insertBefore(t, k.node); pending = []; lastEl = k.node; }
    else pending.push(k.node);
  }
  if (pending.length) { if (lastEl) lastEl.after(...pending); else live.prepend(...pending); }
  s.kids = kids;
  return s;
}

/* ---------- 4. Switch ---------- */
// Keep the reader's place: remember an element near the top of the viewport and its offset,
// then scroll so it sits at the same offset after the text has reflowed.
function captureAnchor() {
  const top = (parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0) + 4;
  const hit = document.elementFromPoint(window.innerWidth / 2, top);
  const chain = [];
  for (let n = hit; n && n !== document.body; n = n.parentElement) chain.push([n, n.getBoundingClientRect().top]);
  return chain;
}
function restoreAnchor(chain) {
  const found = chain.find(([n]) => n.isConnected);
  if (!found) return;
  const delta = found[0].getBoundingClientRect().top - found[1];
  if (Math.abs(delta) > 0.5) window.scrollTo({ top: window.scrollY + delta, behavior: 'instant' });
}

// Links to the other languages (generated by plugins/locale-pages.js), each with hreflang = its language
const links = () => Array.from(document.querySelectorAll('[data-lang-link]'));

let busy = false;
export async function switchLang(target) {
  if (target === LANG || busy || !BY_CODE[target] || !skeleton) return;
  busy = true;
  links().forEach((a) => a.setAttribute('aria-busy', 'true'));
  try {
    const [cur, tgt] = await Promise.all([loadDoc(LANG), loadDoc(target)]);
    const anchor = captureAnchor();
    skeleton = sync(skeleton, cur.body, tgt.body);

    LANG = target;
    LOCALE = BY_CODE[target].locale;
    DECIMAL = BY_CODE[target].decimal;
    document.documentElement.lang = target;
    document.title = tgt.title;
    const desc = tgt.querySelector('meta[name="description"]');
    const liveDesc = document.querySelector('meta[name="description"]');
    if (desc && liveDesc) liveDesc.setAttribute('content', desc.getAttribute('content'));

    // Each language has its own folder: pin relative resource URLs before the document URL changes
    document.querySelectorAll('img[src]').forEach((img) => { if (img.getAttribute('src') !== img.src) img.setAttribute('src', img.src); });
    document.querySelectorAll('link[href]:not([rel="stylesheet"])').forEach((l) => { if (l.getAttribute('href') !== l.href) l.setAttribute('href', l.href); });
    history.replaceState(history.state, '', urlOf(target) + location.hash);
    links().forEach((a) => a.setAttribute('href', urlOf(a.getAttribute('hreflang'))));

    for (const [el, render] of bound) if (el.isConnected) el.innerHTML = render();
    for (const fn of callbacks) fn(LANG);
    document.dispatchEvent(new CustomEvent('langchange', { detail: { lang: LANG } }));
    restoreAnchor(anchor);
  } catch (err) {
    // Fetching or parsing failed (offline, file://): fall back to a normal page load
    console.error('Language switch failed, loading the page instead:', err);
    location.href = urlOf(target) + location.hash;
  } finally {
    busy = false;
    links().forEach((a) => a.removeAttribute('aria-busy'));
  }
}

links().forEach((a) => {
  a.addEventListener('click', (e) => {
    if (e.ctrlKey || e.metaKey || e.shiftKey || e.button !== 0) return;  // new tab / window: let the link work
    e.preventDefault();
    switchLang(a.getAttribute('hreflang'));
  });
  // Start fetching as soon as the reader shows intent, so the switch feels instant
  const prefetch = () => { loadDoc(LANG); loadDoc(a.getAttribute('hreflang')); };
  ['pointerenter', 'focus', 'touchstart'].forEach((ev) => a.addEventListener(ev, prefetch, { passive: true }));
});
