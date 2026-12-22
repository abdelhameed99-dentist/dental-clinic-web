'use strict';
// PH-07: how the app looks on this phone: the display size and the colours (light, dark, or whatever the phone is set to).
// Only these two choices are kept (in the app's settings, nothing about patients). The size is a percentage (70 to 200, like Cmd + and Cmd - on a Mac);
// it is applied as the --z variable on <html>, the theme as an attribute.
const Prefs = (() => {
  const MIN = 70, MAX = 200, STEP = 10, THEMES = ['auto', 'light', 'dark'];
  const OLD_SIZES = { normal: 100, large: 115, xl: 130 };   // the three sizes of the first version of this setting
  const clampScale = (n) => Math.min(MAX, Math.max(MIN, Math.round(n / STEP) * STEP));
  const LIGHT_BAR = '#f2f4f9', DARK_BAR = '#101319';
  let cur = { scale: 100, theme: 'auto', look: 'colourful', palette: 'computer' };
  // UI-06: the theme (palette): the one the person chose on the computer (it comes in the phone copy), or one chosen here
  let computer = null;
  const T = () => (typeof Themes === 'object' ? Themes : null);
  const chosen = () => { const th = T(); if (!th) return null; if (cur.palette === 'computer') return computer ? th.clean(computer) : null; return th.BY_ID[cur.palette] ? th.clean({ theme: cur.palette }) : null; };
  const darkOnly = () => { const p = chosen(); return !!(p && T().BY_ID[p.theme].darkOnly); };
  const lookForced = () => { const p = chosen(); return !!(p && T().BY_ID[p.theme].simple); };   // a quiet theme is always the Simple look
  const dark = () => darkOnly() || cur.theme === 'dark' || (cur.theme === 'auto' && !!window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches);
  // the theme's colours on the phone's own names; nothing at all for the app's own Colourful and Simple looks (they stay exactly as they were)
  function paintPalette(isDark) {
    let el = document.getElementById('palette-vars');
    if (!el) { el = document.createElement('style'); el.id = 'palette-vars'; document.head.appendChild(el); }
    const p = chosen(), th = p && T().BY_ID[p.theme];
    if (!th || ((th.id === 'colourful' || th.id === 'simple') && !p.accent && !p.accent2)) { el.textContent = ''; return th && th.simple ? 'simple' : cur.look; }
    const v = T().vars(p, isDark), m = {};
    for (const k of ['bg', 'surface', 'surface-strong', 'text', 'text2', 'text3', 'line', 'shadow', 'shadow-lift']) if (v[k]) m[k] = v[k];
    if (v.accent) { m.blue = T().forWhite(v.accent); if (isDark) m['blue-ink'] = v.accent; }
    if (v['accent-2']) m.indigo = T().forWhite(v['accent-2']);
    if (v.bg && v.bg[0] === '#') m['top-bg'] = `color-mix(in srgb, ${v.bg} 96%, transparent)`;
    if (v['surface-strong'] && v['surface-strong'][0] === '#') m['nav-bg'] = `color-mix(in srgb, ${v['surface-strong']} 97%, transparent)`;
    el.textContent = `:root:root { ${T().css(m)} } :root:root body { background: var(--bg); }`;
    return th.simple ? 'simple' : cur.look;
  }
  function apply(p = {}) {
    const scale = Number.isFinite(p.scale) ? clampScale(p.scale) : OLD_SIZES[p.textSize] || cur.scale;
    const palette = p.palette === 'computer' || (T() && T().BY_ID[p.palette]) ? p.palette : cur.palette;
    cur = { scale, theme: THEMES.includes(p.theme) ? p.theme : cur.theme, look: p.look === 'simple' || p.look === 'colourful' ? p.look : cur.look, palette };
    const root = document.documentElement;
    // PH-23: data-big = large text: rows put their status under the name
    root.style.setProperty('--z', String(cur.scale / 100)); root.toggleAttribute('data-big', cur.scale >= 120); root.dataset.theme = dark() ? 'dark' : 'light';
    root.dataset.look = paintPalette(dark());
    const meta = document.querySelector('meta[name="theme-color"]'); if (meta) meta.content = dark() ? DARK_BAR : LIGHT_BAR;
    // the Android app: the clock and battery icons must be readable on the colour of the header
    try { const bars = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.SystemBars; if (bars && bars.setStyle) bars.setStyle({ style: dark() ? 'DARK' : 'LIGHT' }); } catch { /* not in the app */ }
    return { ...cur };
  }
  async function load() {
    try { computer = (await Platform.kv.get('computerLook')) || null; } catch { computer = null; }
    try { apply((await Platform.kv.get('prefs')) || {}); } catch { apply({}); }
  }
  // the phone copy brought the person's choice on the computer (or none): kept, so the lock screen looks the same too
  function setComputer(look) {
    const next = look && typeof look === 'object' ? look : null;
    if (JSON.stringify(next) === JSON.stringify(computer)) return false;
    computer = next; Platform.kv.set('computerLook', next).catch(() => {}); apply({}); return true;
  }
  async function save(p) { const v = apply(p); try { await Platform.kv.set('prefs', v); } catch { /* the choice just does not last */ } return v; }
  try { if (window.matchMedia) window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => apply({})); } catch { /* old browser */ }
  return { zoom: () => cur.scale / 100, apply, load, save, setComputer, get: () => ({ ...cur }), isDark: dark, darkOnly, lookForced, MIN, MAX, STEP, THEMES };
})();
