'use strict';
// PH-04: small helpers shared by the screens: the state of the app, notices, the bottom sheet, confirmation.
// (esc, icon and avatar come from shared/icons.js, the date and money helpers from shared/format.js - both copied from the desktop app.)

const Sync = DCRMSync, Vault = DCRMVault, Search = DCRMSearch;
const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

// Everything the app knows right now. Readable patient data exists here only while the app is unlocked.
const A = {
  screen: 'boot',          // boot | connect | pin | lock | expired | today | patients | patient | settings
  pairing: null,           // { key, token, deviceId, cloud, lans } - from the vault, in memory only
  keys: null, copy: null,  // the derived keys and the decrypted accessor of the cached copy
  clinic: {}, index: [], agenda: { visits: [], calls: [] },
  meta: null,              // { generated_at, synced_at, valid_days, counts }
  mode: 'auto', q: '', limit: 100, chip: 'all', sort: 'name',
  pid: null, pdata: null, tab: 'chart', ptool: { tooth: '', cat: 'all' },
  sync: { busy: false, error: null, offline: false },
  pendingPin: null, scanning: false, notice: '', brand: null,
};
const setting = (k) => A.clinic[k];
// PH-17: what the account this phone belongs to may do (a copy made before accounts says nothing: the doctor's full copy)
const mayDo = (k) => { const me = A.clinic && A.clinic.me; return !me || !me.perms || me.perms[k] !== false; };

// BRAND-03: the icon the clinic chose on the computer (Settings > App icon): a built-in picture is part of this app, an uploaded one comes inside
// the copy (small). It is remembered on the phone so the connect, PIN and lock screens show it before the copy is opened.
const BRAND_OK = /^(icons\/preset-(classic|plain)\.png|icons\/logo\.png|data:image\/png;base64,[A-Za-z0-9+/=]{20,120000})$/;
const brandOf = (c) => {
  if (c && c.app_icon === 'custom' && /^data:image\/png;base64,/.test(c.app_icon_small || '')) return c.app_icon_small;
  if (c && (c.app_icon === 'classic' || c.app_icon === 'plain')) return `icons/preset-${c.app_icon}.png`;
  return 'icons/logo.png';
};
const brandSrc = () => (A.brand && BRAND_OK.test(A.brand) ? A.brand : 'icons/logo.png');

const DAY = 86400000;
const appName = () => (LANG === 'ar' ? (A.clinic.clinic_name_ar || t('brandName')) : (A.clinic.clinic_name_en || t('brandName')));

function toast(msg, isError) {
  const el = document.createElement('div');
  el.className = `toast${isError ? ' err' : ''}`; el.textContent = msg; el.setAttribute('role', 'status');
  const box = $('#toasts');
  while (box.children.length >= 2) box.firstChild.remove();
  box.appendChild(el);
  setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 300); }, 3200);
}

// a sheet that slides up from the bottom (the tooth details, confirmations)
function openSheet(html, { onClick, cls = '' } = {}) {
  const already = !$('#sheet-root').hidden;
  clearSheet();
  if (!already || !backOpen('sheet')) backPush('sheet');   // PH-23: the phone's Back button closes it
  const root = $('#sheet-root');
  root.innerHTML = `<div class="sheet-back" data-sheet="close"></div><div class="sheet ${cls}" role="dialog" aria-modal="true"><div class="sheet-grip"></div><div class="sheet-body">${html}</div></div>`;
  root.hidden = false; document.body.classList.add('sheet-open');
  if (typeof dragSheet === 'function') dragSheet(root.querySelector('.sheet'), root.querySelector('.sheet-back'));
  root.onclick = (e) => { if (e.target.closest('[data-sheet="close"]')) return closeSheet(); if (onClick) onClick(e); };
}
let sheetCancel = null;   // a question in a sheet (confirmBox) closed by Back counts as "no"
function clearSheet() { if (sheetCancel) { const f = sheetCancel; sheetCancel = null; f(); } if (A.sheetPad) { A.sheetPad = false; padStop(); } const root = $('#sheet-root'); root.hidden = true; root.innerHTML = ''; root.onclick = null; document.body.classList.remove('sheet-open'); }
function closeSheet() { const open = !$('#sheet-root').hidden; clearSheet(); if (open) backDrop('sheet'); }

// ---- PH-23: the phone's Back button (Android's button, the back swipe, the browser's Back) closes what is open on top, one step at a time:
// a photo, a sheet, a chat, a patient (back to the screen it was opened from). Each of those adds a step to the page's history when it opens;
// one closed by its own button takes its step back quietly, so the next Back press never does nothing.
const Back = { stack: [], skip: 0, drop: 0, on: {} };
const backOpen = (kind) => Back.stack[Back.stack.length - 1] === kind;
// the steps taken back are given back to the browser a moment later, all at once: a layer closed and another opened by the same tap (one sheet
// after another) reuses the step instead, because going back and adding a step in the same moment confuses the browser's history
function backFlush() { if (!Back.drop) return; const n = Back.drop; Back.drop = 0; Back.skip++; history.go(-n); }
function backPush(kind) {
  Back.stack.push(kind);
  if (Back.drop) { Back.drop--; history.replaceState({ v: kind, n: Back.stack.length }, ''); return; }
  try { history.pushState({ v: kind, n: Back.stack.length }, ''); } catch { Back.stack.pop(); }
}
function backDrop(kind) {
  const i = Back.stack.lastIndexOf(kind); if (i < 0) return;
  Back.drop += Back.stack.length - i; Back.stack.length = i;
  setTimeout(backFlush, 0);
}
// everything closed at once (a tab of the bottom bar, the lock): the steps are all taken back
function backReset() { if (!Back.stack.length) return; Back.drop += Back.stack.length; Back.stack = []; setTimeout(backFlush, 0); }
window.addEventListener('popstate', () => {
  if (Back.skip) { Back.skip--; return; }
  const kind = Back.stack.pop();
  if (kind && Back.on[kind]) Back.on[kind]();
});
Back.on.sheet = () => clearSheet();

function confirmBox(message, okLabel, danger = true) {
  return new Promise((resolve) => {
    openSheet(`<p class="confirm-text">${esc(message)}</p><div class="sheet-actions"><button class="btn ghost" data-v="0">${t('m_cancel')}</button><button class="btn ${danger ? 'danger' : ''}" data-v="1">${esc(okLabel)}</button></div>`, {
      onClick: (e) => { const b = e.target.closest('[data-v]'); if (b) { sheetCancel = null; closeSheet(); resolve(b.dataset.v === '1'); } },
    });
    sheetCancel = () => resolve(false);
  });
}

function setLang(lang) {
  LANG = LANGS.includes(lang) ? lang : 'en';
  document.documentElement.lang = LANG; document.documentElement.dir = LANG === 'ar' ? 'rtl' : 'ltr';
  try { localStorage.setItem('lang', LANG); } catch { /* none */ }
  document.title = t('m_appTitle');
}

// numbers the way the desktop shows them
const money = (n) => fmtMoney(n);
const pill = (cls, text) => `<span class="pill ${cls}">${esc(text)}</span>`;
const dayLabel = (iso) => {
  const diff = Math.round((parseISO(iso) - parseISO(isoToday())) / DAY);
  return diff === 0 ? t('today') : diff === 1 ? t('tomorrow') : fmtDate(iso);
};
const errText = (e) => { const code = (e && e.code) || ''; return STR['m_err_' + code] ? t('m_err_' + code, e.detail) : t('errorGeneric'); };
