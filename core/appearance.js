'use strict';
// UI-06: puts the chosen appearance on this window. The last choice is also kept on this computer, so the sign-in page and the first
// paint already look right; after sign-in the account's own choice (kept with the account) replaces it.
const Appearance = (() => {
  const KEY = 'appearance';
  const mq = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;
  let cur = Themes.clean(null);

  // the choice kept on this computer and whose it is (null: from before accounts kept their own, or the old Simple / Colourful switch)
  const meId = () => (typeof ME !== 'undefined' && ME ? ME.id : null);
  function stored() {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) { const o = JSON.parse(raw); return { p: o, owner: Number.isInteger(o && o.owner) ? o.owner : null }; }
      if (localStorage.getItem('look') === 'simple') return { p: { theme: 'simple' }, owner: null };
    } catch { /* storage unavailable */ }
    return { p: null, owner: null };
  }
  function keep(p, owner) { try { localStorage.setItem(KEY, JSON.stringify({ ...p, owner: owner ?? null })); localStorage.setItem('look', Themes.BY_ID[p.theme].simple ? 'simple' : 'colourful'); } catch { /* storage unavailable */ } }

  function apply(p) {
    cur = Themes.clean(p);
    const th = Themes.BY_ID[cur.theme], dark = Themes.isDark(cur, mq && mq.matches);
    const r = document.documentElement;
    Object.assign(r.dataset, { theme: cur.theme, mode: dark ? 'dark' : 'light', sidebar: cur.sidebar, radius: cur.radius, density: cur.density, decor: th.decor ? 'on' : 'off' });
    let el = document.getElementById('theme-vars');
    if (!el) { el = document.createElement('style'); el.id = 'theme-vars'; document.head.appendChild(el); }
    const v = Themes.vars(cur, dark);
    // set on the page and on the body (the Simple look sets its own colours on the body), for the screen only: printing stays black on white
    el.textContent = Object.keys(v).length ? `@media screen { :root:root, :root:root body, :root:root body.simple { ${Themes.css(v)} } }` : '';
    if (document.body) document.body.classList.toggle('simple', !!th.simple);
    try { if (window.api && api.setZoom) api.setZoom(cur.text / 100); } catch { /* zoom unavailable */ }
    return cur;
  }

  // a change made by the person: shown at once, kept on this computer and with the account
  async function choose(change) {
    const next = apply({ ...cur, ...change });
    keep(next, meId());
    try { if (window.api && api.appearanceSet) return apply(await api.appearanceSet(next)); } catch { /* kept on this computer anyway */ }
    return next;
  }
  // after sign-in: the account's own choice, if it has one
  async function loadAccount() {
    let saved = null;
    try { saved = await api.appearanceGet(); } catch { return; }   // (unavailable: this computer's choice stays)
    const here = stored(), me = meId();
    const r = Themes.onSignIn({ saved, local: here.p, owner: here.owner, me });
    keep(apply(r.use), me);
    if (r.save) { try { await api.appearanceSet(r.use); } catch { /* kept on this computer anyway */ } }
  }
  if (mq && mq.addEventListener) mq.addEventListener('change', () => { if (cur.mode === 'auto') apply(cur); });
  return { start: () => apply(stored().p), apply, choose, loadAccount, get: () => ({ ...cur }), reset: () => choose({ ...Themes.DEFAULTS }) };
})();
Appearance.start();   // before anything is drawn: the sign-in page and the opening picture already look right
