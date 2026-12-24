'use strict';

// ---------- helpers ----------

const view = document.getElementById('view');
const $ = (sel, root = document) => root.querySelector(sel);

// WEB-20: photos, X-rays and documents are files kept on the clinic computer; the website has no place for them yet, so it shows them
// as "not on the website" instead of buttons that end in an error
const filesHere = () => !(window.api && window.api.web);
const notOnWebCard = (key = 'webNoFiles') => `<section class="card web-not-here"><p class="muted">${icon('alert')} ${t(key)}</p></section>`;

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const ICONS = {
  home: '<path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/>',
  users: '<path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
  user: '<path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
  calendar: '<rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/>',
  phone: '<path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/>',
  gift: '<polyline points="20 12 20 22 4 22 4 12"/><rect x="2" y="7" width="20" height="5"/><line x1="12" y1="22" x2="12" y2="7"/><path d="M12 7H7.5a2.5 2.5 0 0 1 0-5C11 2 12 7 12 7z"/><path d="M12 7h4.5a2.5 2.5 0 0 0 0-5C13 2 12 7 12 7z"/>',
  dollar: '<line x1="12" y1="1" x2="12" y2="23"/><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/>',
  card: '<rect x="1" y="4" width="22" height="16" rx="2"/><line x1="1" y1="10" x2="23" y2="10"/>',
  check: '<path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/>',
  tick: '<polyline points="20 6 9 17 4 12"/>',
  plus: '<line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>',
  search: '<circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/>',
  back: '<line x1="19" y1="12" x2="5" y2="12"/><polyline points="12 19 5 12 12 5"/>',
  trash: '<polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6M14 11v6"/><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/>',
  edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4z"/>',
  image: '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/>',
  mic: '<rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 10a7 7 0 0 0 14 0"/><line x1="12" y1="17" x2="12" y2="22"/><line x1="8" y1="22" x2="16" y2="22"/>',
  alert: '<path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/>',
  x: '<line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>',
  left: '<polyline points="15 18 9 12 15 6"/>',
  right: '<polyline points="9 18 15 12 9 6"/>',
  zoomin: '<circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/><line x1="11" y1="8" x2="11" y2="14"/><line x1="8" y1="11" x2="14" y2="11"/>',
  zoomout: '<circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/><line x1="8" y1="11" x2="14" y2="11"/>',
  fit: '<path d="M8 3H5a2 2 0 0 0-2 2v3m18 0V5a2 2 0 0 0-2-2h-3m0 18h3a2 2 0 0 0 2-2v-3M3 16v3a2 2 0 0 0 2 2h3"/>',
  activity: '<polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/>',
  play: '<polygon points="7 4 20 12 7 20 7 4"/>',   // CLN-11: start the diagnosis round
  mail: '<path d="M4 4h16a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z"/><polyline points="22,6 12,13 2,6"/>',
  camera: '<path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/>',
  box: '<path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/><polyline points="3.27 6.96 12 12.01 20.73 6.96"/><line x1="12" y1="22.08" x2="12" y2="12"/>',
  tag: '<path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z"/><line x1="7" y1="7" x2="7.01" y2="7"/>',
  sliders: '<line x1="4" y1="21" x2="4" y2="14"/><line x1="4" y1="10" x2="4" y2="3"/><line x1="12" y1="21" x2="12" y2="12"/><line x1="12" y1="8" x2="12" y2="3"/><line x1="20" y1="21" x2="20" y2="16"/><line x1="20" y1="12" x2="20" y2="3"/><line x1="1" y1="14" x2="7" y2="14"/><line x1="9" y1="8" x2="15" y2="8"/><line x1="17" y1="16" x2="23" y2="16"/>',
  fingerprint: '<path d="M12 11.5v2.2c0 1.6.5 3.1 1.4 4.3"/><path d="M8.5 13.8c0-2 1.6-3.6 3.5-3.6s3.5 1.6 3.5 3.6c0 1 .1 2 .5 3"/><path d="M5.5 13.5C5.5 9.9 8.4 7 12 7s6.5 2.9 6.5 6.5c0 1.2-.1 2.3-.5 3.4"/><path d="M8.2 20c-.6-1.6-.9-3.2-.9-5"/><path d="M4 9.5C5.4 6.6 8.4 4.5 12 4.5s6.6 2.1 8 5"/>',
  lock: '<rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
  backspace: '<path d="M21 4H8l-7 8 7 8h13a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2z"/><line x1="18" y1="9" x2="12" y2="15"/><line x1="12" y1="9" x2="18" y2="15"/>',
  clock: '<circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>',
  undo: '<polyline points="1 4 1 10 7 10"/><path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10"/>',
  download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/>',
  refresh: '<polyline points="23 4 23 10 17 10"/><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"/>',
  upload: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/>',
  copy: '<rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
  chat: '<path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/>',
  send: '<line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/>',
  folder: '<path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/>',
};

const icon = (name, cls = '') => `<svg viewBox="0 0 24 24" class="i ${cls}">${ICONS[name]}</svg>`;

const AVATAR_COLORS = ['#0a84ff', '#5e5ce6', '#bf5af2', '#ff375f', '#ff9f0a', '#30b94d', '#2bb5d1'];

const colorOf = (s) => AVATAR_COLORS[[...String(s)].reduce((a, c) => a + c.charCodeAt(0), 0) % AVATAR_COLORS.length];

const initials = (n) => String(n).trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase();

const avatar = (name, cls = '') => `<span class="avatar ${cls}" style="background:${colorOf(name)}">${esc(initials(name))}</span>`;

function toast(msg, isError) {
  const el = document.createElement('div');
  el.className = `toast${isError ? ' err' : ''}`;
  el.textContent = msg;
  const box = $('#toasts');
  while (box.children.length >= 3) box.firstChild.remove(); // never pile up more than three
  box.appendChild(el);
  setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 300); }, 2600);
}

// A notice with one button (for example "Undo" after a visit is moved). Stays a little longer than a plain notice.
function toastAction(msg, label, onClick, ms = 7000) {
  const el = document.createElement('div');
  el.className = 'toast with-btn'; // not "undo": the Undo notices of deleted things are found by that class
  el.innerHTML = `<span>${esc(msg)}</span><button type="button" class="toast-btn">${esc(label)}</button>`;
  const box = $('#toasts');
  while (box.children.length >= 3) box.firstChild.remove();
  box.appendChild(el);
  const gone = () => { el.classList.add('out'); setTimeout(() => el.remove(), 300); };
  const timer = setTimeout(gone, ms);
  el.querySelector('button').addEventListener('click', () => { clearTimeout(timer); gone(); onClick(); });
}

// Server errors arrive as "Error invoking remote method ...: Error: <message>". Show a friendly translation.
function errorText(e) {
  const raw = String(e && e.message || e).replace(/^Error invoking remote method '[^']*': (Error: )?/, '');
  if (raw === 'notSignedIn' && typeof Auth !== 'undefined') setTimeout(() => Auth.signOut(), 0); // SEC-01: the session ended, so the page starts over at the sign-in screen
  const withNumber = /^(\w+):(\d{1,5})$/.exec(raw);   // a message with one number in it, e.g. aiOnlineWait:30
  if (withNumber && STR[withNumber[1]]) return t(withNumber[1], withNumber[2]);
  if (STR[raw]) return t(raw);
  // WEB-31: an Arabic screen shows no English sentence: one with no translation is said in general words, and kept in the console
  if (raw && LANG === 'ar' && !/[\u0600-\u06FF]/.test(raw)) { console.warn(raw); return t('errorGeneric'); }
  return raw || t('errorGeneric');
}

function modal(inner, onClick, onOpen) {
  return new Promise((resolve) => {
    const o = document.createElement('div');
    o.className = 'modal-back';
    o.innerHTML = `<div class="modal" role="dialog">${inner}</div>`;
    const close = (v) => { o.remove(); if (!document.querySelector('.modal-back') && $('#lightbox').hidden) document.body.classList.remove('overlay-open'); resolve(v); };
    // WEB-37: once something was typed, a stray tap beside the window keeps it open (Cancel closes it; Escape still works)
    let typed = false;
    o.addEventListener('input', () => { typed = true; });
    o.addEventListener('click', (e) => {
      if (e.target !== o) return onClick(e, o, close);
      if (!(typed && e.isTrusted && $('[data-v="0"]', o) && !o.classList.contains('ask-side'))) close(null);   // (the assistant's side panel still closes)
    });
    document.body.appendChild(o);
    document.body.classList.add('overlay-open');
    if (onOpen) onOpen(o);
    const first = $('input, .btn.danger, .btn', o); if (first) first.focus();
  });
}

// WEB-37: a window that saves. `save(values)` runs while the window is still open: when it is refused (a taken time, a missing reason,
// a closed day) the reason is said inside the window, and what was typed stays. Without `save` the window just closes with the values.
async function submitModal(o, close, values, save) {
  if (!save) return close(values);
  if (o.dataset.saving) return;   // a second press while the first is still being saved
  o.dataset.saving = '1';
  try { await save(values); close(values); } catch (x) {
    let el = $('.modal-save-err', o);
    if (!el) { el = document.createElement('p'); el.className = 'error-line modal-save-err'; el.setAttribute('role', 'alert'); $('.modal-actions', o).prepend(el); }
    el.textContent = errorText(x);
  } finally { delete o.dataset.saving; }
}

const confirmDialog = (message, okLabel) => modal(
  `<p>${esc(message)}</p><div class="modal-actions"><button class="btn ghost" data-v="0">${t('cancel')}</button><button class="btn danger" data-v="1">${esc(okLabel || t('delete'))}</button></div>`,
  (e, o, close) => { const b = e.target.closest('[data-v]'); if (b) close(b.dataset.v === '1'); },
).then((v) => v === true);

const QUICK = [['q1w', '7d'], ['q2w', '14d'], ['q1m', '1m'], ['q3m', '3m'], ['q6m', '6m']];

const quickChips = (target) => `<div class="quick"><small>${t('quickLabel')}</small>${QUICK.map(([k, a]) => `<button type="button" class="chip-btn" data-act="quick" data-for="${target}" data-add="${a}">${t(k)}</button>`).join('')}</div>`;

// Replace the page. Entrance animation only when moving to a new page; in-place updates never animate.
function setView(html, animate) {
  const scroller = $('#main');
  const top = scroller.scrollTop;
  view.innerHTML = html;
  view.className = animate ? 'enter' : '';
  scroller.scrollTop = animate ? 0 : top;
  if (animate) runCounters();
  requestAnimationFrame(() => view.querySelectorAll('.progress i[data-w]').forEach((i) => { i.style.width = i.dataset.w + '%'; }));
}

function runCounters() {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  view.querySelectorAll('[data-count]').forEach((el) => {
    const to = Number(el.dataset.count), money = el.dataset.money === '1';
    const fmt = (v) => (money ? fmtMoney(v) : fmtNum(Math.round(v)));
    el.textContent = fmt(to);
    if (reduce || !to) return;
    el.textContent = fmt(0);
    const t0 = performance.now();
    const step = (now) => {
      const k = Math.min((now - t0) / 700, 1);
      el.textContent = fmt(to * (1 - Math.pow(1 - k, 3)));
      if (k < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  });
}

async function run(fn) { try { await fn(); } catch (e) { toast(errorText(e), true); } }

const val = (id) => $('#' + id).value;

const num = (el) => Number(el.dataset.id);

// WEB-16: a touch screen (an iPad with the website) has no mouse to point with. fingerUsed() tells the screens that the last press was a
// finger (for example: no pop-up that opens by pointing); and a tap on a small sign whose meaning is only in its tooltip (a red alert dot, a birthday, a delivery tick) shows that
// text as a notice. Taps on buttons and links are left alone: they do their own job.
let lastPointerTouch = false;   // the last press was a finger (a touch PC also has a mouse)
document.addEventListener('pointerdown', (e) => { lastPointerTouch = e.pointerType === 'touch'; }, { capture: true, passive: true });
document.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse') lastPointerTouch = false; }, { capture: true, passive: true });
const fingerUsed = () => lastPointerTouch;
document.addEventListener('click', (e) => {
  if (!lastPointerTouch) return;
  const el = e.target.closest && e.target.closest('[title]');
  if (!el || !el.title || el.closest('button, a, input, select, textarea, label, [data-act], [role="button"]')) return;
  toast(el.title);
});
