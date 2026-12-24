'use strict';

// ---------- language ----------

function applyStatic() {
  document.documentElement.lang = LANG;
  document.documentElement.dir = LANG === 'ar' ? 'rtl' : 'ltr';
  document.querySelectorAll('[data-i18n]').forEach((el) => { el.textContent = t(el.dataset.i18n); });
  document.querySelectorAll('[data-icon]').forEach((el) => { el.innerHTML = icon(el.dataset.icon); });
  for (const l of LANGS) $('#lang-' + l).classList.toggle('on', LANG === l);
  document.title = `${t('brandName')} — ${t('brandSub')}`;
  $('#signature').innerHTML = t('signatureText', `<span class="sig-name">${esc(t('signatureName'))}</span>`);
  paintMe();
}

function setLang(l) {
  LANG = LANGS.includes(l) ? l : 'en';
  l = LANG;
  try { localStorage.setItem('lang', l); } catch (e) { /* storage unavailable */ }
  api.setSetting('lang', l).catch(() => {});
  applyStatic();
  closeAuditEdge();   // (its words are in the old language)
  if (!$('#lightbox').hidden) closeLightbox();
  render(false);
}

// ---------- navigation ----------

function markNav() {
  const p = S.page === 'patient' ? 'patients' : S.page === 'stat' ? 'dashboard' : S.page;
  for (const k of ['dashboard', 'tasks', 'chats', 'followup', 'schedule', 'patients', 'finance', 'settings']) $('#nav-' + k).classList.toggle('active', p === k);
}

// WEB-36: a page that fails to draw says so, with a way out, instead of staying empty
function pageFailed(e) {
  console.error(e);
  errorText(e);   // (a session that ended starts over at the sign-in screen)
  setView(`<section class="card" role="alert"><p class="empty">${esc(t('errorGeneric'))}</p><p class="center"><button type="button" class="btn" data-act="reloadPage">${esc(t('reloadPage'))}</button></p></section>`, true);
}

let DRAWN = 0;   // counts the draws: one that fails late never covers a newer page
async function render(animate = true) {
  const n = ++DRAWN;
  try { return await drawPage(animate); } catch (e) { if (n === DRAWN) pageFailed(e); }
}

function drawPage(animate) {
  if (typeof closeToothPop === 'function') closeToothPop();
  closeAllUndo(); // leaving the page ends the chance to undo a delete
  markNav();
  document.body.classList.toggle('on-settings', S.page === 'settings');   // SET-02: Settings has the whole window to itself
  document.body.classList.toggle('on-chats', S.page === 'chats');         // COM-01: the chats fill the window, like a messenger
  document.body.classList.toggle('on-schedule', S.page === 'schedule');   // WEB-18: the schedule uses the whole width
  paintHistButtons();
  if (S.page === 'dashboard') return renderDashboard(animate);
  if (S.page === 'stat') return renderStat(animate);
  if (S.page === 'patients') return renderPatients(animate);
  if (S.page === 'schedule') return renderSchedule(animate);
  if (S.page === 'settings') return renderSettings(animate);
  if (S.page === 'finance') return renderFinance(animate);
  if (S.page === 'tasks') return renderTasks(animate);
  if (S.page === 'followup') return renderFollowUp(animate);
  if (S.page === 'chats') return renderChats(animate);
  return renderPatient(animate);
}

function go(page) {
  try {
    closeAuditEdge(); histLeave();
    if (page === 'settings' && S.page !== 'settings') S.fromPage = S.page;
    S.page = page; histArrive();
  } catch (e) { return pageFailed(e); }
  render(true);
}

// Pages register their click / change / input handlers here instead of editing one giant object.
const ACT = {}; // data-act="name"
const CHG = {}; // data-chg="name"
const INP = {}; // data-inp="name"
function register(acts = {}, chgs = {}, inps = {}) {
  Object.assign(ACT, acts); Object.assign(CHG, chgs); Object.assign(INP, inps);
}

register({
  nav: (el) => go(el.dataset.page),
  settingsBack: () => go(['dashboard', 'tasks', 'chats', 'followup', 'schedule', 'patients', 'finance'].includes(S.fromPage) ? S.fromPage : 'dashboard'),
  goPatients: () => histBackOrPatients(),
  reloadPage: () => location.reload(),
});

// WEB-36: called by main.js when the app has started. This file loads long before the pages: a listener added here on its own would let an
// early click reach code that is not loaded yet.
function startNav() {
  $('#finder-btn').disabled = false;   // (off in index.html until now, for the same reason)

  // the "New patient" button that stays on screen on every page (it sits outside #view)
  $('#new-patient-fab').addEventListener('click', (e) => ACT.newPatient(e.currentTarget));

  // PAT-07: while a button's action is still running, a second click on the same button is ignored (a double click on
  // "Add payment" must not add two payments). Different buttons, and the same button after the action ended, work as usual.
  const BUSY = new Set();
  view.addEventListener('click', (e) => {
    const el = e.target.closest('[data-act]');
    if (!el || !ACT[el.dataset.act]) return;
    const key = `${el.dataset.act}|${JSON.stringify(el.dataset)}`;
    if (BUSY.has(key)) return;
    const r = ACT[el.dataset.act](el, e);
    if (r && typeof r.then === 'function') { BUSY.add(key); r.finally(() => BUSY.delete(key)); }
  });
  view.addEventListener('change', (e) => {
    const el = e.target.closest('[data-chg]');
    if (el && CHG[el.dataset.chg]) CHG[el.dataset.chg](el);
  });
  view.addEventListener('input', (e) => {
    const k = e.target.dataset.inp;
    if (k && INP[k]) INP[k](e.target);
  });
  document.querySelector('.sidebar').addEventListener('click', (e) => {
    if (e.target.closest('#audit-edge')) return openAuditEdge();   // SET-06: the activity log, in an edge card
    if (e.target.closest('#nav-ask')) return openAssistant();      // AI-09b: ask the assistant, in a window over the page
    const nav = e.target.closest('[data-act="nav"]');
    if (nav) return go(nav.dataset.page);
    const lang = e.target.closest('[data-lang]');
    if (lang) setLang(lang.dataset.lang);
  });
}
