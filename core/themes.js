'use strict';
// UI-06: the themes of the app (computer and phone), and the person's own choices: light or dark, the colours, the menu bar, the corners,
// the spacing and the text size. A theme only sets named colours (see renderer/styles/base.css); "Colourful" in light is the app's own
// look and sets nothing. Shared: the phone app gets this file too (mobile/build.js), and the computer's main process checks choices with it.
(function (root) {
  // the colours a theme changes in dark mode (the same for every theme unless the theme gives its own)
  const DARK = {
    bg: '#101319', surface: 'rgba(28, 31, 38, .9)', 'surface-strong': '#1b1f27', text: '#f1f2f6', text2: '#b9bcc6', text3: '#a3a7b2',
    line: 'rgba(255, 255, 255, .12)', ink: '255 255 255', ink3: '235 235 245', paper: '30 34 42',
    shadow: '0 1px 2px rgba(0, 0, 0, .4), 0 8px 24px rgba(0, 0, 0, .3)', 'shadow-lift': '0 2px 4px rgba(0, 0, 0, .5), 0 16px 36px rgba(0, 0, 0, .5)',
    'text-strong': '#f5f6f8', 'text-mid': '#d9dbe1', 'text-soft': '#b9bcc6',
    'ink-green': '#4cd97b', 'ink-green-deep': '#4cd97b', 'ink-green-2': '#4cd97b', 'ink-green-3': '#4cd97b', 'ink-whatsapp': '#3ddc84',
    'ink-blue': '#86bbff', 'ink-blue-2': '#86bbff', 'ink-teal': '#62d3e8', 'ink-teal-2': '#62d3e8', 'ink-indigo': '#a9a7ff',
    'ink-purple': '#d79dff', 'ink-purple-2': '#d79dff', 'ink-pink': '#ff7f9f',
    'ink-red': '#ff8077', 'ink-red-2': '#ff8077', 'ink-red-3': '#ff8077', 'ink-red-4': '#ff8077', 'ink-red-deep': '#ff8077',
    'ink-orange': '#ffb75e', 'ink-orange-2': '#ffb75e', 'ink-orange-3': '#ffb75e', 'ink-orange-4': '#ffb75e', 'ink-orange-5': '#ffb75e',
    'ink-orange-6': '#ffb75e', 'ink-orange-7': '#ffb75e', 'ink-orange-deep': '#ffb75e',
  };
  // id (its name is th_<id> in renderer/i18n.js), the two main colours, decorations (the soft colour blobs behind the pages), dark only, light and dark colours
  const THEMES = [
    { id: 'colourful', accent: '#0a84ff', accent2: '#5e5ce6', decor: true, light: {}, dark: {} },
    { id: 'simple', accent: '#0a84ff', accent2: '#5e5ce6', decor: false, simple: true, light: {}, dark: { bg: '#121418', surface: '#1a1d22', 'surface-strong': '#1d2026', shadow: '0 1px 2px rgba(0, 0, 0, .4)' } },
    { id: 'premium-light', accent: '#24427a', accent2: '#3b5a96', decor: false, simple: true,
      light: { bg: '#f6f5f1', surface: 'rgba(255, 255, 255, .92)', 'surface-strong': '#ffffff', text: '#1b1c1f', text2: '#62646b', text3: '#6b6d74', line: 'rgba(40, 36, 28, .10)', shadow: '0 1px 2px rgba(30, 26, 20, .05), 0 10px 30px rgba(30, 26, 20, .06)' },
      dark: { accent: '#7d9bd8', accent2: '#9db3e3', bg: '#121315', 'surface-strong': '#1c1d21', surface: 'rgba(30, 31, 35, .92)' } },
    { id: 'premium-dark', accent: '#7a62e0', accent2: '#5b47c9', decor: false, darkOnly: true, simple: true,
      light: {}, dark: { bg: '#0f1012', surface: 'rgba(25, 26, 30, .92)', 'surface-strong': '#191a1e', line: 'rgba(255, 255, 255, .09)', paper: '25 26 30' } },
    { id: 'midnight', accent: '#4f7dff', accent2: '#8b5cf6', decor: true, darkOnly: true,
      light: {}, dark: { bg: '#0a1020', surface: 'rgba(17, 25, 45, .9)', 'surface-strong': '#121a2e', line: 'rgba(160, 180, 255, .12)', paper: '18 26 46', text2: '#aeb8d0', text3: '#8f9ab5' } },
    { id: 'modern-blue', accent: '#2563eb', accent2: '#0284c7', decor: true,
      light: { bg: '#f1f6ff', line: 'rgba(30, 64, 175, .10)' }, dark: { accent: '#4f8bff', bg: '#0c1322', 'surface-strong': '#141d30', surface: 'rgba(20, 29, 48, .9)', paper: '20 29 48' } },
    { id: 'minimal-white', accent: '#111827', accent2: '#4b5563', decor: false, simple: true,
      light: { bg: '#ffffff', surface: '#ffffff', 'surface-strong': '#ffffff', line: 'rgba(17, 24, 39, .10)', shadow: '0 0 0 1px rgba(17, 24, 39, .06)', 'shadow-lift': '0 4px 14px rgba(17, 24, 39, .08)' },
      dark: { accent: '#e5e7eb', accent2: '#9ca3af', bg: '#0b0b0c', surface: '#141416', 'surface-strong': '#161618', shadow: '0 0 0 1px rgba(255, 255, 255, .06)' } },
    { id: 'soft-neutral', accent: '#8a6a48', accent2: '#a07a54', decor: false, simple: true,
      light: { bg: '#f4efe7', surface: 'rgba(255, 252, 247, .92)', 'surface-strong': '#fffcf7', text: '#2a2621', text2: '#6b6359', text3: '#6e655b', line: 'rgba(60, 45, 30, .11)', shadow: '0 1px 2px rgba(60, 45, 30, .05), 0 8px 24px rgba(60, 45, 30, .06)' },
      dark: { accent: '#c9a27a', accent2: '#a88660', bg: '#15130f', surface: 'rgba(31, 28, 23, .92)', 'surface-strong': '#1f1c17', paper: '31 28 23' } },
    { id: 'clinical-green', accent: '#0b8a68', accent2: '#0f9fae', decor: true,
      light: { bg: '#eff7f4', line: 'rgba(11, 90, 70, .10)' }, dark: { accent: '#2fc495', accent2: '#2bb8c7', bg: '#0c1513', surface: 'rgba(19, 32, 29, .9)', 'surface-strong': '#13201d', paper: '19 32 29' } },
    { id: 'ocean', accent: '#0e7490', accent2: '#2563eb', decor: true,
      light: { bg: '#eef7fa' }, dark: { accent: '#38b2d0', bg: '#0b1518', 'surface-strong': '#122027', surface: 'rgba(18, 32, 39, .9)', paper: '18 32 39' } },
    { id: 'lavender', accent: '#7c3aed', accent2: '#db2777', decor: true,
      light: { bg: '#f6f3fd' }, dark: { accent: '#a78bfa', accent2: '#f472b6', bg: '#120f1a', 'surface-strong': '#1c1727', surface: 'rgba(28, 23, 39, .9)', paper: '28 23 39' } },
  ];
  const BY_ID = Object.fromEntries(THEMES.map((th) => [th.id, th]));
  const CHOICES = {
    mode: ['light', 'dark', 'auto'], sidebar: ['glass', 'tint', 'dark', 'accent'], radius: ['small', 'normal', 'large'],
    density: ['compact', 'normal', 'roomy'], text: [90, 100, 110, 125],
  };
  const DEFAULTS = { theme: 'colourful', mode: 'light', accent: null, accent2: null, sidebar: 'glass', radius: 'normal', density: 'normal', text: 100 };
  // the colours people may pick quickly (plus any colour from the colour picker)
  const SWATCHES = ['#0a84ff', '#2563eb', '#5e5ce6', '#7c3aed', '#db2777', '#e11d48', '#ea580c', '#ca8a04', '#0b8a68', '#0e7490', '#111827'];
  const HEX = /^#[0-9a-f]{6}$/;

  // any value, cleaned: unknown keys dropped, unknown values replaced by the default (used by the computer before saving, and on the phone)
  function clean(p) {
    const o = p && typeof p === 'object' ? p : {};
    const pick = (k) => (CHOICES[k].includes(o[k]) ? o[k] : DEFAULTS[k]);
    const colour = (v) => (typeof v === 'string' && HEX.test(v.toLowerCase()) ? v.toLowerCase() : null);
    return { theme: BY_ID[o.theme] ? o.theme : DEFAULTS.theme, mode: pick('mode'), accent: colour(o.accent), accent2: colour(o.accent2),
      sidebar: pick('sidebar'), radius: pick('radius'), density: pick('density'), text: pick('text') };
  }
  const isDark = (p, systemDark) => !!(BY_ID[p.theme] && BY_ID[p.theme].darkOnly) || p.mode === 'dark' || (p.mode === 'auto' && !!systemDark);
  // contrast of a colour with white (WCAG): text on a button of that colour is white when it reads, dark otherwise
  const lum = (h) => { const c = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
  const whiteContrast = (h) => 1.05 / (lum(h) + 0.05);
  // the named colours for a choice: { name: value } (empty for the app's own Colourful look in light)
  function vars(p, dark) {
    const th = BY_ID[p.theme] || BY_ID.colourful;
    const own = dark ? { ...DARK, ...th.dark } : { ...th.light };
    const out = {};
    for (const [k, v] of Object.entries(own)) if (k !== 'accent' && k !== 'accent2') out[k] = v;
    const a = p.accent || own.accent || (th.id === 'colourful' || th.id === 'simple' ? null : th.accent);
    const a2 = p.accent2 || own.accent2 || (th.id === 'colourful' || th.id === 'simple' ? null : th.accent2);
    if (a) out.accent = a;
    if (a2) out['accent-2'] = a2;
    const worst = Math.min(whiteContrast(a || th.accent), whiteContrast(a2 || th.accent2));
    if (worst < 3) out['on-accent'] = '#111318';
    return out;
  }
  // the same colour, darker until white text on it reads (the phone app writes white on its main colour)
  function forWhite(h) {
    let [r, g, b] = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
    const hex = () => '#' + [r, g, b].map((x) => Math.round(x).toString(16).padStart(2, '0')).join('');
    for (let i = 0; i < 20 && whiteContrast(hex()) < 3; i++) { r *= 0.9; g *= 0.9; b *= 0.9; }
    return hex();
  }
  // at sign-in: the account's own choice; if it has none, the choice kept on this computer only when it was this person's (or nobody's:
  // the old Simple/Colourful switch), and then it becomes theirs; otherwise the original look (one person's theme never moves to the next)
  function onSignIn({ saved, local, owner, me }) {
    if (saved) return { use: clean(saved), save: false };
    if (local && (owner == null || owner === me)) return { use: clean(local), save: true };
    return { use: clean(null), save: false };
  }
  const css = (map) => Object.entries(map).map(([k, v]) => `--${k}: ${v};`).join(' ');
  const api = { THEMES, BY_ID, CHOICES, DEFAULTS, SWATCHES, DARK, clean, isDark, vars, css, whiteContrast, forWhite, onSignIn };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.Themes = api;
})(typeof window !== 'undefined' ? window : globalThis);
