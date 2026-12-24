'use strict';
// PH-04: starts the app, draws the screen that is current, keeps the copy up to date and locks the phone when it is left alone.

const APP_VERSION = '0.8.0';
const LOCK_AFTER_HIDDEN_MS = 60 * 1000, LOCK_AFTER_IDLE_MS = 5 * 60 * 1000, AUTO_SYNC_MS = 15 * 60 * 1000;
const isWide = () => window.innerWidth / Prefs.zoom() >= 768;   // a tablet (also an iPad held upright): the patient list stays beside the patient

// ---- what is drawn
function render() {
  const root = $('#app'), s = A.screen;
  document.body.dataset.screen = s;
  const starts = { login: screenLogin, connect: screenConnect, pin: screenPin, lock: screenLock, expired: screenExpired };
  if (s === 'boot') { root.innerHTML = '<div class="splash"><span class="spin big"></span></div>'; return; }
  if (s === 'connecting') { root.innerHTML = `<section class="start"><span class="spin big"></span><p class="muted">${t(A.busyText || 'm_firstSync')}</p></section>`; return; }
  if (s === 'lock' && A.bioOffer) { A.bioOffer = false; setTimeout(tryFingerprint, 300); }   // SEC-10: the fingerprint is offered once each time the phone locks
  if (s === 'lock') padStart(unlockWith); else if (s === 'pin') padStart(pinStep); else if (!A.sheetPad) padStop();
  if (starts[s]) { root.innerHTML = starts[s](); const f = $('#paste-code'); if (f && !A.scanning) f.focus({ preventScroll: true }); return; }
  const wide = isWide();
  const content = s === 'today' ? screenToday() : s === 'settings' ? screenSettings()
    : s === 'chats' || s === 'chat' ? (wide ? `<div class="split"><aside class="pane-list">${screenChats()}</aside><section class="pane-detail">${A.chatKey ? screenChat() : `<p class="empty big">${t('chatsPick')}</p>`}</section></div>` : s === 'chat' ? screenChat() : screenChats())
    : wide ? `<div class="split"><aside class="pane-list">${screenPatients()}</aside><section class="pane-detail">${A.pdata ? screenPatient() : `<p class="empty big">${t('m_pickPatient')}</p>`}</section></div>`
      : s === 'patient' ? screenPatient() : screenPatients();
  const nav = (screen, ic, key, badge = 0) => { const on = s === screen || (screen === 'patients' && s === 'patient') || (screen === 'chats' && s === 'chat'); return `<button class="nav-btn ${on ? 'on' : ''}" data-act="nav" data-screen="${screen}">${on && ICONS_FILL[ic] ? iconFill(ic) : icon(ic)}<span>${t(key)}</span>${badge ? `<i class="nav-badge" aria-label="${esc(t('chatsWaitingN', badge))}">${badge > 99 ? '99+' : badge}</i>` : ''}</button>`; };
  const bigTitle = !wide && { today: 'm_navToday', patients: 'm_navPatients', chats: 'm_navChats', settings: 'm_navSettings' }[s];   // UI-02b: the large title that shrinks into the top bar
  root.innerHTML = `<div class="shell ${wide ? 'wide' : ''}"><header class="top"><img class="top-logo" src="${esc(brandSrc())}" alt=""><div class="top-title"><b>${esc(appName())}</b><small id="asof">${asOfText()}</small></div>${bigTitle ? `<b class="top-mini" aria-hidden="true">${t(bigTitle)}</b>` : ''}
      <button class="icon-btn sync ${A.sync.busy ? 'busy' : ''}" data-act="syncNow" aria-label="${esc(t('m_syncNow'))}" title="${esc(t('m_syncNow'))}" ${A.sync.busy ? 'disabled' : ''}>${icon('refresh')}</button></header>
    <div id="banners">${bannersHtml()}</div>
    <main id="main" class="screen-${s}">${bigTitle ? `<h1 class="large-title">${t(bigTitle)}</h1>` : ''}${content}</main>
    ${s === 'settings' || s === 'chat' || s === 'chats' || !mayDo('photo.add') || (A.pairing && A.pairing.sheet) ? '' : `<button class="fab" data-act="quickPhoto" aria-label="${esc(t('m_quickPhoto'))}">${icon('camera')}</button>`}
    <nav class="nav">${nav('today', 'home', 'm_navToday')}${nav('patients', 'users', 'm_navPatients')}${nav('chats', 'chat', 'm_navChats', chatsWaiting())}${nav('settings', 'sliders', 'm_navSettings')}</nav></div>`;
  if (s === 'patient' || (wide && s === 'patients')) loadThumbs();
  if (s === 'chat' || (wide && s === 'chats')) chatAfterRender();   // COM-01b
  watchTitle(); Motion.enter();
  if (A.celebrate && s === 'today') { A.celebrate = false; setTimeout(Motion.confetti, 350); }
}
// WEB-23: the person signed in on this phone, then how fresh the data is ("Nada Hassan · Data as of ...")
const asOfText = () => { const me = A.clinic && A.clinic.me, who = me && me.name ? `${esc(me.name)} · ` : ''; return A.meta && A.meta.generated_at ? who + t('m_dataAsOf', esc(fmtDateTime(A.meta.generated_at))) : who.replace(/ · $/, ''); };
function bannersHtml() {
  const out = [];
  if (A.sync.offline) out.push(banner(t('m_offlineBanner'), 'warn'));
  else if (A.sync.error) out.push(banner(errText({ code: A.sync.error }), 'warn'));
  return out.join('');
}
function renderHeader() {
  const a = $('#asof'); if (a) a.innerHTML = asOfText();
  const b = $('#banners'); if (b) b.innerHTML = bannersHtml();
  const s = $('.icon-btn.sync'); if (s) { s.classList.toggle('busy', A.sync.busy); s.disabled = A.sync.busy; }
  for (const b of $$('[data-act="syncNow"]:not(.icon-btn), [data-act="downloadPhotos"]')) b.disabled = A.sync.busy;
}

// ---- the copy
async function loadCopy() {
  A.copy = await Sync.openCopy({ keys: A.keys, cache: Platform.cache });
  if (!A.copy) return;
  [A.clinic, A.index, A.agenda] = await Promise.all([A.copy.clinic(), A.copy.index(), A.copy.agenda()]);
  // PH-14: the computer says where it is on the clinic Wi-Fi right now (its address can change); the phone keeps the newest, so it moves to Wi-Fi by itself
  const lanOk = (u) => typeof u === 'string' && /^https?:\/\/[^\s/]+$/.test(u.replace(/\/+$/, ''));
  const lanUrls = Array.isArray(A.clinic.lan_urls) ? A.clinic.lan_urls.filter(lanOk).map((u) => u.replace(/\/+$/, '')).slice(0, 3) : [];
  if (lanUrls.length && A.pairing && JSON.stringify(lanUrls) !== JSON.stringify(A.pairing.lans || [])) { A.pairing.lans = lanUrls; Platform.kv.set('addr', { lan: lanUrls[0], lans: lanUrls }).catch(() => {}); }
  const brand = brandOf(A.clinic);
  if (brand !== A.brand) { A.brand = brand; Platform.kv.set('brand', brand).catch(() => {}); }
  Prefs.setComputer(A.clinic.me && A.clinic.me.appearance);
  setCurrency(A.clinic.currency);   // SET-04: the computer's currency
  TOOTH_SYSTEM = ['universal', 'palmer'].includes(A.clinic.tooth_numbering) ? A.clinic.tooth_numbering : 'fdi';   // CLN-01b: the computer's numbering   // UI-06: the same theme as on the computer (unless one is chosen on the phone)
  A.byId = null;
}
async function pullAndLoad() {
  const r = await Sync.pullSnapshot({ pairing: A.pairing, keys: A.keys, cache: Platform.cache, http: Platform.http, mode: A.mode });
  A.meta = await Platform.cache.getMeta();
  await loadCopy();
  return r;
}

async function syncNow({ quiet = false } = {}) {
  if (A.sync.busy || !A.pairing) return;
  A.sync.busy = true; renderHeader();
  try {
    const r = await pullAndLoad();
    A.sync.offline = false; A.sync.error = null; A.notice = '';
    if (!quiet) toast(r.stats.downloaded ? `${t('m_syncedNew', r.stats.downloaded)} (${t('m_via_' + r.stats.road)})` : t('m_synced'));
    if (A.pid) { A.pdata = await A.copy.patient(A.pid); if (!A.pdata) { A.pid = null; if (A.screen === 'patient') { backReset(); A.screen = 'patients'; } } }
    A.sync.busy = false;
    flushOutbox(); // photos waiting for the computer go now, and the ones that came back in the copy are crossed off
    if (r.stats.downloaded && document.activeElement && !['q', 'chat-text'].includes(document.activeElement.id)) render(); else renderHeader();
  } catch (e) {
    A.sync.busy = false;
    if (e.code === 'revoked') { await eraseEverything(); A.screen = 'login'; A.notice = t('m_wasDisconnected'); render(); return; }
    A.sync.offline = e.code === 'offline' || e.code === 'no_road'; A.sync.error = A.sync.offline ? null : e.code;
    A.notice = errText(e);
    if (!quiet) toast(errText(e), true);
    if (A.screen === 'expired') render(); else renderHeader();
  }
}
ACT.syncNow = () => syncNow({ quiet: false });

ACT.downloadPhotos = async () => {
  if (A.sync.busy) return;
  const ids = [];
  for (const e of A.index) { const b = await A.copy.patient(e.id); if (b) for (const ph of b.photos) if (ph.thumb) ids.push(ph.id); }
  const out = $('#photo-progress'); let done = 0, failed = 0;
  A.sync.busy = true; renderHeader();
  const queue = ids.slice();
  const worker = async () => { while (queue.length) { const id = queue.shift(); try { await Sync.getThumb({ keys: A.keys, cache: Platform.cache, http: Platform.http, pairing: A.pairing, mode: A.mode, photoId: id }); } catch { failed++; } done++; if (out) out.textContent = t('m_downloadingPhotos', done, ids.length); } };
  await Promise.all([worker(), worker(), worker()]);
  A.sync.busy = false; renderHeader();
  if (out) out.textContent = failed ? t('m_photoFailed') : t('m_photosDone');
};

// A photo the computer has taken shows in its next copy, which takes a few seconds to be made: the phone asks again by itself, quickly at first and then
// less often, until the photo is back (and shows in the grid), so nobody has to refresh by hand.
let watching = false;
async function watchArrival() {
  if (watching) return;
  watching = true;
  try {
    for (const wait of [900, 1200, 1600, 2200, 3000, 4500, 7000, 10000, 15000, 20000, 30000]) {
      await new Promise((r) => setTimeout(r, wait));
      if (!A.pairing || !A.outbox || !(A.outbox.onTheWay || (A.outbox.actsSent || []).length || (A.desk || []).length)) break;
      await syncNow({ quiet: true });
    }
  } finally { watching = false; }
}

// photos waiting for the computer: sent when the clinic can be reached; a phone the computer disconnected is wiped here too
async function flushOutbox() {
  try { const r = await Outbox.flush(); if (r.refused && !(r.actRefused && r.actRefused.length === r.refused)) toast(t('m_photoRefused'), true); await Outbox.confirm(); settleDesk(false); repaintPhotos(); if (r.sent || (A.outbox && (A.outbox.onTheWay || (A.outbox.actsSent || []).length))) watchArrival(); } catch (e) {
    if (e && e.code === 'revoked') { await eraseEverything(); A.screen = 'login'; A.notice = t('m_wasDisconnected'); render(); }
  }
}

// ---- locking
function lockApp() {
  if (A.lockOff) return;   // SEC-11: the PIN is turned off, so there is nothing to lock
  if (typeof dxrForget === 'function') dxrForget();   // CLN-11b: the round closes with the lock (what waits on a tooth stays sealed)
  clearSheet(); if (typeof clearViewer === 'function') clearViewer(); backReset(); releaseBlobs();
  releaseDraft(); A.outbox = null; A.pending = []; A.desk = []; A.answers = {};   // the small copies of photos being sent go with the lock
  smartForget();   // PH-19: the patients opened for a smart search too
  A.pairing = A.keys = A.copy = A.pdata = null; A.index = []; A.agenda = { visits: [], calls: [] }; A.clinic = {}; A.byId = null; A.pid = null; A.q = ''; A.limit = 100; A.notice = '';
  A.bioOffer = true; A.screen = 'lock'; render();
}
let lastActive = Date.now(), hiddenAt = 0;
const touchActivity = () => { lastActive = Date.now(); };
setInterval(() => { if (A.pairing && Date.now() - lastActive > LOCK_AFTER_IDLE_MS) lockApp(); }, 15000);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { hiddenAt = Date.now(); return; }
  if (A.pairing && hiddenAt && Date.now() - hiddenAt > LOCK_AFTER_HIDDEN_MS) lockApp();
  hiddenAt = 0;
});
for (const ev of ['pointerdown', 'keydown', 'scroll', 'touchstart']) document.addEventListener(ev, touchActivity, { capture: true, passive: true });
setInterval(() => { if (A.pairing && !document.hidden && A.copy) syncNow({ quiet: true }); }, AUTO_SYNC_MS);
window.addEventListener('online', () => { if (A.pairing) { if (A.sync.offline) syncNow({ quiet: true }); else flushOutbox(); } });

// ---- the keyboard: on an iPhone it does not shrink the page, it covers the bottom of it, so a sheet is lifted above it and kept short enough;
// on Android the page itself shrinks. A field that gets the focus inside a sheet is scrolled into view.
if (window.visualViewport) {
  const keyboard = () => {
    const vv = window.visualViewport, root = document.documentElement.style;
    root.setProperty('--kb', `${Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop))}px`); root.setProperty('--vvh', `${Math.round(vv.height)}px`);
  };
  window.visualViewport.addEventListener('resize', keyboard); window.visualViewport.addEventListener('scroll', keyboard);
}
// typing in a box outside a sheet (the search box): the bottom bar and the camera button step aside while the keyboard is open
// PH-15: while typing, the patients screen is held to the part of the screen above the keyboard (the list scrolls inside it), so the page
// itself never slides up under the finger; the bars come back a moment after the box is left, so a tap on a result lands where it was aimed
let typingOff = 0;
document.addEventListener('focusin', (e) => {
  if (!(e.target.matches && e.target.matches('input, textarea, select')) || e.target.closest('.sheet')) return;
  clearTimeout(typingOff); document.body.classList.add('typing');
  if (A.screen === 'patients') window.scrollTo(0, 0);
});
document.addEventListener('focusout', () => {
  clearTimeout(typingOff);
  typingOff = setTimeout(() => { const a = document.activeElement; if (!(a && a.matches && a.matches('input, textarea, select'))) document.body.classList.remove('typing'); }, 350);
});
document.addEventListener('focusin', (e) => { if (e.target.closest && e.target.closest('.sheet') && e.target.matches('input, textarea, select')) setTimeout(() => { try { e.target.scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch { /* none */ } }, 320); });

// ---- events
document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-act]');
  if (!el || !ACT[el.dataset.act]) return;
  Promise.resolve().then(() => ACT[el.dataset.act](el)).catch((err) => { console.error(err); toast(errText(err), true); });
});
// SYNC-01: the sign-in form (Enter in a field sends it too; the browser's password manager only works with a real form)
document.addEventListener('submit', (e) => {
  if (!e.target || e.target.id !== 'login-form') return;
  e.preventDefault();
  Promise.resolve().then(() => ACT.loginSubmit()).catch((err) => { console.error(err); toast(errText(err), true); });
});
// a different server address: the list of names is asked from that one
document.addEventListener('change', (e) => { if (e.target && e.target.id === 'login-server') { A.loginServer = e.target.value.trim(); loadLoginNames(); } });
document.addEventListener('input', (e) => {
  if (e.target.id === 'q') { A.q = e.target.value; A.limit = 100; $('#plist').innerHTML = listRowsHtml(); smartSoon(); }
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') { if (!$('#viewer').hidden) ACT.closeViewer(); else closeSheet(); }
});
ACT.nav = (el) => {
  clearSheet(); backReset();   // PH-23: a tab of the bottom bar is a fresh start: nothing left for Back to close
  A.screen = el.dataset.screen; A.enter = true; A.from = null;
  if (A.screen === 'patients' && !isWide()) { A.pdata = null; A.pid = null; }
  if (A.screen !== 'chat') A.chatKey = null;
  render(); window.scrollTo(0, 0);   // PH-23: a new tab opens at its top, not where the last one was scrolled to
};
// PH-15: the keyboard opening or closing resizes the page many times; the screen is drawn again only when the layout really changes
// (a tablet turned between one and two columns), never while typing a search
let lastWide = isWide();
window.addEventListener('resize', () => {
  const wide = isWide(); if (wide === lastWide) return; lastWide = wide;
  if (A.pairing && ['patients', 'patient'].includes(A.screen)) { const q = $('#q'); const keep = q && document.activeElement === q; render(); if (keep) $('#q').focus({ preventScroll: true }); }
});

async function boot() {
  let lang = 'en';
  try { lang = localStorage.getItem('lang') || ((navigator.language || '').match(/^ar/i) || ['en'])[0].toLowerCase(); } catch { /* none */ }
  setLang(lang); Prefs.apply({}); render();
  if (!(await Platform.storageWorks())) { A.screen = 'login'; A.notice = t('m_err_storage'); render(); Splash.hide(); return; }
  await Prefs.load();
  A.brand = await Platform.kv.get('brand').catch(() => null);
  // SEC-11: the PIN is turned off on this phone: the app opens straight into the copy
  if ((await Platform.kv.get('lockmode')) === 'open') {
    const secret = await readOpenSecret();
    if (secret) {
      A.lockOff = true; Splash.hide();
      const key = unb64(secret.key);
      await startSession({ ...secret, key }, await DCRMCrypto.deriveKeys(key));
      Platform.startWebApp(() => toast(t('m_newVersion')));
      return;
    }
    await Platform.kv.del('lockmode'); A.notice = t('m_openLost');
  }
  A.bioOn = !!(await Platform.kv.get('bio')) && await Biometric.available();
  A.bioOffer = true;
  A.screen = (await Platform.kv.get('vault')) ? 'lock' : 'login'; render();
  Splash.hide();
  Platform.startWebApp(() => toast(t('m_newVersion')));   // the web app: its own files are kept for offline use
}
window.addEventListener('DOMContentLoaded', boot);
