/* ==========================================================================
   lib/format.js — Number formatting of a language, shared by the browser and the build

   makeFormat(getLocale, getDecimal) returns { fmt, fmtFixed } reading the locale ("vi-VN") and the
   decimal mark (",") through the two getters, so the browser can follow a language switch:
   - plot.js: makeFormat(() => LOCALE, () => DECIMAL) → Plot.fmt, Plot.fmtFixed
   - plugins/locale-pages.js: makeFormat(() => lang.locale, () => lang.decimal) when it writes the
     computed table rows into each language's HTML (see lib/tables.js).
   No DOM access, so it runs in Node as well.
   ========================================================================== */
export function makeFormat(getLocale, getDecimal) {
  const cache = {};
  // Grouped with the language's separators, up to `digits` decimals: vi "1.234,5", en "1,234.5"
  function fmt(x, digits) {
    if (digits === undefined) digits = 2;
    if (!isFinite(x)) return x > 0 ? '∞' : (x < 0 ? '−∞' : '—');
    const locale = getLocale();
    const key = locale + digits;  // the language can change at runtime
    const nf = cache[key] || (cache[key] = new Intl.NumberFormat(locale, {
      maximumFractionDigits: digits, minimumFractionDigits: 0
    }));
    return nf.format(x).replace('-', '−');
  }
  // Exactly `digits` decimals, no grouping: vi "14,134725", en "14.134725"
  function fmtFixed(x, digits) {
    if (!isFinite(x)) return x > 0 ? '∞' : '—';
    return x.toFixed(digits).replace('.', getDecimal()).replace('-', '−');
  }
  return { fmt, fmtFixed };
}
