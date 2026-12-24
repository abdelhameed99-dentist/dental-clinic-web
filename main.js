'use strict';

// ---------- start ----------
if (window.api.platform === 'darwin') document.body.classList.add('mac');
try { const l = localStorage.getItem('lang'); LANG = LANGS.includes(l) ? l : 'en'; } catch (e) { /* storage unavailable */ }
applyLook();
applyStatic();
// The main process can ask us to open a screen, for example when a reminder notification is clicked: the patient (and tab)
// where the action is needed, or the schedule on a day. A request that arrives before the first page is ready waits for it.
let APP_READY = false, pendingNav = null;
function handleNav(page, arg) {
  if (!APP_READY) { pendingNav = [page, arg]; return; }
  const target = arg && typeof arg === 'object' ? arg : { date: arg };
  if (page === 'patient' && target.id) return openPatient(Number(target.id), TABS.includes(target.tab) ? target.tab : 'chart');
  if (page === 'schedule') { histLeave(); S.sched = { view: 'day', date: target.date || isoToday() }; return go('schedule'); }
  if (page === 'settings') { histLeave(); S.settingsTab = target.tab || 'prices'; return go('settings'); }
  if (page === 'dashboard') return go('dashboard');
}
if (api.onHistory) api.onHistory((dir) => histStep(dir === 'back' ? -1 : 1));
if (api.onNavigate) api.onNavigate(handleNav);
// A photo arrived from a phone: the patient's page, the photo count on the dashboard and the patient list show it without anybody refreshing.
if (api.onDataChanged) api.onDataChanged((c) => {
  if (!APP_READY || !c) return;
  // CLN-12: the list of findings changed (from a phone, or another device): the open round and the chart offer the new list
  if (['cat_add', 'cat_hide', 'replica'].includes(c.entity)) reloadCatalogs().then(() => { if (typeof DxRound !== 'undefined' && DxRound.isOpen) DxRound.repaint(); }).catch(() => {});
  if (c.entity === 'cat_add' || c.entity === 'cat_hide') return;
  if (c.entity === 'replica') {   // SHEETS-02b: records came from another device: the page shows them (not while a window is open or somebody is typing)
    if (document.querySelector('.modal-back') || /^(INPUT|TEXTAREA|SELECT)$/.test((document.activeElement || {}).tagName || '')) return;
    if (S.page === 'patient') return refreshQuiet();
    if (['dashboard', 'schedule', 'stat', 'finance', 'patients', 'tasks'].includes(S.page)) return render(false);
    return;
  }
  // COM-01: a new message (Telegram, a WhatsApp answer): the chats and the number on "Chats" follow
  if (['telegram', 'wa_reply', 'whatsapp', 'message', 'chat_reply', 'chat_sent', 'chat_done'].includes(c.entity) || S.page === 'chats') refreshChats().catch(() => {});
  if (S.page === 'chats') return;
  if (S.page === 'patient' && Number(S.pid) === Number(c.patient_id)) return c.entity === 'photo' ? refreshPhotos() : refreshQuiet();
  // PH-17: a visit or a payment changed from a phone: the pages that show them follow
  if (['dashboard', 'schedule', 'stat', 'finance'].includes(S.page)) return render(false);
});
// SEC-01: nothing is loaded until somebody has signed in
Logo.load();   // BRAND-03: the app icon the doctor chose, also on the sign-in page
Auth.gate().then(() => Promise.all([loadSettings(), reloadMedical(), Appearance.loadAccount()]).catch(() => {})).then(() => {
  // the main process shows reminders in the clinic's language
  api.setSetting('lang', LANG).catch(() => {});
  paintMe();
  startNav();   // WEB-36: the sidebar, the page and "New patient" answer from here on
  histArrive();
  render(true);
  APP_READY = true;
  paintNavChats();   // COM-01: how many messages wait for an answer
  SyncStatus.start();   // WEB-25: on the website, whether the work reached the Google Sheet
  Splash.hide();
  if (pendingNav) { const [p, a] = pendingNav; pendingNav = null; handleNav(p, a); }
});
