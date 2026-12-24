'use strict';

// ---------- WEB-25: did everything reach the clinic's Google Sheet? ----------
// The website keeps its own copy of the records and sends each change to the Sheet a few seconds after it is saved. A small chip under the
// person's name says where that stands, for the doctor and the assistant alike, without opening Settings:
//   "Saved to Google · 2 min ago" / "3 changes waiting" / "No internet: changes wait on this computer" / "Google Sheet problem".
// Website only (window.api.web), and only while the Sheet is on. It reads what replica:status gives everybody: no address, no key.
const SyncStatus = (() => {
  const IDLE_MS = 30000;              // the usual look
  const WAITING_MS = 3000;            // while something is on its way up
  const AFTER_ACTION = [600, 5000];   // a look soon after somebody does something (that is when changes are saved)
  let box = null, st = null, timer = null, asking = false, again = false, leaving = false, reloadUntil = 0;
  const after = new Map();

  // what the chip says: null = no chip
  function view() {
    if (!st || !st.on) return null;
    const code = st.error && st.error.code;
    // a busy or over-asked Sheet is tried again by itself: it is a problem only when it goes on
    const passing = (code === 'busy' || code === 'quota') && st.failures < 3;
    const waiting = st.pending === 1 ? t('syncWaitingOne') : st.pending > 1 ? t('syncWaiting', fmtNum(st.pending)) : '';
    if (!navigator.onLine || code === 'offline') return { state: 'offline', text: t('syncOffline'), note: waiting };
    if (code && !passing) return { state: 'problem', text: t('syncProblem'), note: can('admin.phone') ? waiting : t('syncTellDoctor') };
    if (waiting) return { state: 'waiting', text: waiting, note: '' };
    // changes the Sheet could not take are kept aside (Settings > Google Sheet): "saved" alone would not be the whole truth
    const aside = st.conflicts ? t('syncAside', fmtNum(st.conflicts)) : '';
    if (!st.last) return { state: 'checking', text: t('syncChecking'), note: aside };
    return { state: aside ? 'aside' : 'saved', text: savedText(st.last), note: aside };
  }
  function savedText(last) {
    const min = Math.floor((Date.now() - Date.parse(last)) / 60000);
    if (!(min >= 1)) return t('syncSavedNow');
    if (min < 60) return t('syncSavedMin', fmtNum(min));
    if (min < 24 * 60) return t('syncSavedHour', fmtNum(Math.floor(min / 60)));
    return t('syncSavedAt', fmtDateTime(last));
  }

  function paint() {
    if (!box) return;
    const v = view();
    box.hidden = !v;
    if (!v) return;
    const html = `<span class="sync-dot" aria-hidden="true"></span><span class="sync-text"><span>${esc(v.text)}</span>${v.note ? `<small>${esc(v.note)}</small>` : ''}</span>`;
    box.dataset.state = v.state;
    box.title = st.error && can('admin.phone') ? sheetsErrText(st.error) : '';
    if (box.innerHTML !== html) box.innerHTML = html;
  }

  async function refresh() {
    if (asking) { again = true; return; }
    asking = true;
    // (a session that just ended answers "notSignedIn": the page's own idle watch signs out, the chip says nothing about it)
    try { st = await api.replicaStatus(); } catch { /* the last answer stays */ }
    asking = false;
    paint();
    clearTimeout(timer);
    timer = setTimeout(refresh, st && st.on && st.pending && !st.error && navigator.onLine ? WAITING_MS : IDLE_MS);
    if (again) { again = false; refresh(); }
  }
  const soon = () => AFTER_ACTION.forEach((ms) => { if (!after.has(ms)) after.set(ms, setTimeout(() => { after.delete(ms); refresh(); }, ms)); });

  // the chip is pressed while something is wrong: the doctor goes to Settings > Google Sheet; who may not open it is told to tell the doctor
  function press() {
    const v = view();
    if (!v || !['offline', 'problem', 'aside'].includes(v.state)) return refresh();
    if (can('admin.phone')) { S.settingsTab = 'sheets'; return go('settings'); }
    toast(t(v.state === 'offline' ? 'sheetsErr_offline' : 'syncTellDoctorWhy'), v.state !== 'offline');
  }

  // called once, after somebody signed in
  function start() {
    if (box || !window.api.web || !api.replicaStatus) return;
    box = document.createElement('button');
    box.type = 'button'; box.id = 'sync-chip'; box.className = 'sync-chip'; box.hidden = true;
    $('#me-chip').after(box);
    box.addEventListener('click', press);
    for (const ev of ['click', 'change', 'focusout', 'drop']) document.addEventListener(ev, soon, { capture: true, passive: true });
    document.addEventListener('keyup', (e) => { if (e.key === 'Enter') soon(); }, { capture: true, passive: true });
    document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });
    window.addEventListener('online', () => { paint(); soon(); });
    window.addEventListener('offline', () => { paint(); soon(); });
    if (api.onDataChanged) api.onDataChanged(refresh);
    new MutationObserver(paint).observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });   // the language was changed

    // closing the page while changes still wait: the browser asks first (they are kept here, but only an open page sends them).
    // Not when the program reloads by itself: signing out (also when idle), or taking a new version of the website (web/update.js).
    const signOut = api.authSignOut;
    api.authSignOut = (...a) => { leaving = true; return signOut(...a); };
    document.addEventListener('click', (e) => { if (e.target.closest && e.target.closest('#dcrmUpdate [data-go]')) reloadUntil = Date.now() + 1500; }, { capture: true });
    window.addEventListener('beforeunload', (e) => {
      if (leaving || Date.now() < reloadUntil || !st || !st.on || !(st.pending > 0)) return;
      if (document.hidden && window.DCRM_UPDATE && window.DCRM_UPDATE.state().ready) return;
      e.preventDefault();
      e.returnValue = '';
    });
    refresh();
  }

  return { start };
})();
