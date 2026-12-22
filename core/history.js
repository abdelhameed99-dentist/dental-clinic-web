'use strict';
// DR-02: Back / Forward through the pages visited, and no lost typing.
// An entry remembers where the doctor was: page, patient, tab, search text, settings tab, schedule day/week and the scroll.
// Going back repaints that place (no entrance animation) and puts the scroll back. Everything here lives in memory only:
// what is typed in a half-filled form can be patient data, so it is never written to disk.

const HIST = { stack: [], i: -1, busy: false, replaceNext: false, last: 0 };
const HIST_MAX = 50;
const DRAFTS = new Map(); // form scope -> { field id: value }

const histHere = () => ({ page: S.page, stat: S.stat, statRange: S.statRange, pid: S.pid, tab: S.tab, search: S.search, settingsTab: S.settingsTab, sched: { ...S.sched }, chat: S.chat || null });
const histScroll = () => { const m = document.getElementById('main'); return m ? m.scrollTop : 0; };

// Call BEFORE the app state changes: the entry we are leaving keeps its tab, search, schedule day and scroll.
function histLeave() {
  if (typeof autoFlush === 'function') autoFlush(); // DR-11: anything typed but not yet saved is saved first
  const cur = HIST.stack[HIST.i];
  if (cur && !HIST.busy) Object.assign(cur, histHere(), { scroll: histScroll() });
}

// Call AFTER the state changed to a new place: it becomes a new entry (forward entries are dropped), or replaces the current one
// when it is the same place again, or when `HIST.replaceNext` was asked for (a new patient that was just saved).
function histArrive() {
  if (HIST.busy) return;
  const e = { ...histHere(), scroll: 0 };
  const cur = HIST.stack[HIST.i];
  if (cur && (HIST.replaceNext || (cur.page === e.page && cur.pid === e.pid && cur.stat === e.stat && cur.chat === e.chat))) HIST.stack[HIST.i] = e;
  else {
    HIST.stack.length = HIST.i + 1;
    HIST.stack.push(e);
    if (HIST.stack.length > HIST_MAX) HIST.stack.shift();
    HIST.i = HIST.stack.length - 1;
  }
  HIST.replaceNext = false;
  paintHistButtons();
}

function paintHistButtons() {
  const back = document.getElementById('hist-back'), fwd = document.getElementById('hist-forward');
  if (!back || !fwd) return;
  back.innerHTML = icon('left', 'flip'); fwd.innerHTML = icon('right', 'flip');
  back.disabled = HIST.i <= 0; fwd.disabled = HIST.i >= HIST.stack.length - 1;
  back.title = back.ariaLabel = t('histBack'); fwd.title = fwd.ariaLabel = t('histForward');
  const fb = document.getElementById('finder-btn'); // PAT-07: the Search button
  if (fb) { fb.innerHTML = icon('search'); fb.title = fb.ariaLabel = t('finderTip', finderKeys()); }
}

// Move `d` entries (-1 back, +1 forward). Entries whose patient no longer exists are skipped.
async function histGo(d) {
  if (typeof autoFlush === 'function') autoFlush();
  const j = HIST.i + d;
  if (HIST.busy || j < 0 || j >= HIST.stack.length) return;
  HIST.busy = true;
  try {
    const e = HIST.stack[j];
    if (e.page === 'patient' && e.pid) {
      let ok = true;
      try { await loadPatient(e.pid); ok = !!(P && P.p); } catch (err) { ok = false; }
      if (!ok) { // deleted since: drop the entry and carry on to the next one
        HIST.stack.splice(j, 1);
        if (j <= HIST.i) HIST.i--;
        toast(t('patientGone'));
        HIST.busy = false;
        return histGo(d);
      }
      S.tool = freshTool(); S.pf = { cat: 'all', tooth: '', sit: '', group: 'none' };
    } else if (e.page === 'patient') P = newPatientState();
    const cur = HIST.stack[HIST.i];
    if (cur) Object.assign(cur, histHere(), { scroll: histScroll() });
    HIST.i = j;
    Object.assign(S, { page: e.page, stat: e.stat, statRange: e.statRange, pid: e.pid, tab: e.tab, search: e.search, settingsTab: e.settingsTab, sched: { ...e.sched }, chat: e.chat || null });
    await render(false);
    const main = document.getElementById('main');
    if (main) main.scrollTop = e.scroll || 0;
  } finally { HIST.busy = false; paintHistButtons(); }
}

// Triggers can arrive twice for one click (mouse button + operating-system command): ignore the second.
function histStep(d) {
  const now = performance.now();
  if (now - HIST.last < 30) return;
  HIST.last = now;
  histGo(d);
}
const histBackOrPatients = () => (HIST.i > 0 ? histGo(-1) : go('patients'));

document.getElementById('hist-back').addEventListener('click', () => histStep(-1));
document.getElementById('hist-forward').addEventListener('click', () => histStep(1));
document.addEventListener('keydown', (e) => {
  if (document.body.classList.contains('overlay-open')) return; // dialogs and the photo viewer own the arrow keys
  const mac = window.api.platform === 'darwin';
  // e.code, not e.key: on an Arabic keyboard layout the bracket keys print other characters
  const back = mac ? e.metaKey && e.code === 'BracketLeft' : e.altKey && e.code === 'ArrowLeft';
  const fwd = mac ? e.metaKey && e.code === 'BracketRight' : e.altKey && e.code === 'ArrowRight';
  if (back || fwd) { e.preventDefault(); histStep(back ? -1 : 1); }
});
window.addEventListener('mouseup', (e) => {
  if (e.button === 3 || e.button === 4) { e.preventDefault(); histStep(e.button === 3 ? -1 : 1); }
});

// ---------- drafts: what was typed in the patient details form survives leaving the page and coming back ----------
const draftScope = () => (S.pid ? `details:${S.pid}` : 'new');
function captureDraft(e) {
  const el = e.target;
  if (S.page !== 'patient' || !el.id || !el.id.startsWith('f-')) return;
  const sc = draftScope();
  DRAFTS.set(sc, { ...(DRAFTS.get(sc) || {}), [el.id]: el.value });
}
// the ticked medical items are kept as a list of item ids
function captureMedDraft() {
  const sc = draftScope();
  DRAFTS.set(sc, { ...(DRAFTS.get(sc) || {}), med: medPicked().join(',') });
}
const draftHas = () => Object.values(DRAFTS.get(draftScope()) || {}).some((v) => String(v).trim() !== '');
const draftClear = () => DRAFTS.delete(draftScope());
// Puts the typed values back into the form that is on screen. Returns true if something was restored.
function draftRestore() {
  if (!draftHas()) return false;
  let any = false;
  for (const [id, v] of Object.entries(DRAFTS.get(draftScope()))) {
    if (id === 'med') {
      const want = new Set(v ? v.split(',') : []);
      document.querySelectorAll('.med-chip').forEach((b) => { const on = want.has(b.dataset.id); if (b.classList.contains('on') !== on) { b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); any = true; } });
      continue;
    }
    const el = document.getElementById(id);
    if (el && el.value !== v) { el.value = v; any = true; }
  }
  syncChoices(view); view.querySelectorAll('[data-dparts]').forEach((b) => syncDateParts(b.dataset.dparts, { quiet: true }));
  const note = document.getElementById('draft-note');
  if (note) note.hidden = !any;
  return any;
}
view.addEventListener('input', captureDraft);
view.addEventListener('change', captureDraft);
