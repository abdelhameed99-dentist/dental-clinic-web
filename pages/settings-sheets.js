'use strict';

// ---------- settings > Google Sheet: the clinic's shared copy (SHEETS-02b, on the readable hub since SHEETS-02c) ----------
// This computer keeps its own full copy of the clinic's records and exchanges changes with the doctor's own Google Sheet (one tab per kind of record,
// readable by anyone who can open it). The doctor makes the Sheet, pastes a script (made here, with the fingerprint of this computer's secret word in it),
// deploys it as a web app, pastes the address Google gives back, and turns it on. Another computer pastes the connection code instead of doing all that.
// The address and the secret word never come back to this page: the main process keeps them (see main/replica/index.js).
function sheetsPanel() {
  return `<section class="card c-green wide-card" id="sheets-card"><h3><span class="ico" style="background:linear-gradient(135deg,var(--green),var(--teal))">${icon('upload')}</span>${t('sheetsTitle')}</h3>
    <p class="muted">${t('sheetsIntro')}</p>
    <div class="phone-road"><b>${t('sheetsPrivacy')}</b></div>
    <div id="sheets-body"><p class="muted">…</p></div></section>`;
}

const SHEETS_WHY = { 'delete-kept-local-edit': 'sheetsWhyKept', 'delete-blocked-by-newer-records': 'sheetsWhyBlocked', 'too-big': 'sheetsWhyTooBig', too_big: 'sheetsWhyTooBig', 'bad-field': 'sheetsWhyBadField', bad_field: 'sheetsWhyBadField' };
// the failures after which the doctor may need the script again (it is replaced in the Sheet and deployed as a new version)
const SHEETS_SCRIPT_CODES = ['auth', 'old_script', 'not_set_up', 'script'];
// WEB-34: never the database's own words: a name or date that is taken, else who could not take it (this device's Sheet, or this device)
const sheetsReason = ({ why, mine }) => (SHEETS_WHY[why] ? t(SHEETS_WHY[why]) : /UNIQUE constraint/i.test(why) ? t('sheetsWhyTaken') : STR[why] ? t('sheetsWhyOther', esc(errorText(why))) : t(mine ? 'sheetsWhyNotTaken' : 'sheetsWhyNotAdded'));
// WEB-31: a set-aside change names its kind of record in plain words; a table with no name of its own keeps its raw one
const sheetsTableName = (table) => (STR['tbl_' + table] ? t('tbl_' + table) : esc(table));
// WEB-34: one set-aside change: its kind of record, whose it is when that is known, why, and when
const sheetsAsideList = (list) => `<ul class="phone-devices">${list.map((c) => `<li><span><b>${sheetsTableName(c.table)}${c.patient ? ` · <bdi>${esc(c.patient)}</bdi>` : ''}</b><small class="muted">${sheetsReason(c)}</small><small class="muted">${esc(fmtDateTime(c.at))}</small></span></li>`).join('')}</ul>`;
// what went wrong, in plain words (the code comes from the connection to the Sheet)
const sheetsErrText = (e) => (e && STR['sheetsErr_' + e.code] ? t('sheetsErr_' + e.code) : e && e.message ? esc(errorText(e)) : '');

// what the doctor typed: the address of the main computer's Sheet, or (on a computer that joins) the connection code from the main computer
const sheetsRole = () => (($('#sheets-role') || {}).value) || 'main';
const sheetsInput = () => (sheetsRole() === 'join' ? { code: ($('#sheets-code').value || '').trim() } : { url: ($('#sheets-url').value || '').trim() });
function sheetsShowRole() {
  const join = sheetsRole() === 'join';
  const m = $('#sheets-main-block'), j = $('#sheets-join-block'), out = $('#sheets-test-result'), on = $('#sheets-on-step');
  if (m) m.style.display = join ? 'none' : '';
  if (j) j.style.display = join ? '' : 'none';
  if (on) on.setAttribute('start', join ? '2' : '5');
  if (out) out.textContent = '';
}
document.addEventListener('change', (e) => { if (e.target && e.target.id === 'sheets-role') sheetsShowRole(); });

async function loadSheets() {
  const el = $('#sheets-body');
  if (!el) return;
  const s = await api.replicaStatus();
  if (!s.on) {
    el.innerHTML = `${s.notice === 'restore' ? `<p class="error-line">${t('sheetsRestoreNotice')}</p>` : ''}
      <h4>${t('sheetsStepsTitle')}</h4>
      <p>${t('sheetsPick')}</p>
      ${choiceHtml('sheets-role', [['main', t('sheetsRoleMain')], ['join', t('sheetsRoleJoin')]], 'main')}
      <p class="muted small-note">${t('sheetsRoleMainHint')}<br>${t('sheetsRoleJoinHint')}</p>
      <div id="sheets-main-block">
        <ol class="cloud-steps"><li>${t('sheetsStep1')}</li><li>${t('sheetsStep2')}</li></ol>
        <div class="form-actions wrap"><button class="btn ghost small" data-act="sheetsCopyScript">${t('sheetsCopyScript')}</button></div>
        <ol class="cloud-steps" start="3"><li>${t('sheetsStep3')}</li><li>${t('sheetsStep4')}</li></ol>
        <label class="field"><span>${t('sheetsUrl')}</span><input id="sheets-url" dir="ltr" class="mono" placeholder="https://script.google.com/macros/s/…/exec" autocomplete="off"></label>
      </div>
      <div id="sheets-join-block" style="display:none">
        <ol class="cloud-steps"><li>${t('sheetsJoinStep')}</li></ol>
        <label class="field"><span>${t('sheetsCode')}</span><input id="sheets-code" dir="ltr" class="mono" placeholder="DCS2.…" autocomplete="off" spellcheck="false"></label>
      </div>
      <div class="form-actions wrap"><button class="btn ghost small" data-act="sheetsTest">${icon('check')}${t('sheetsTest')}</button></div>
      <p class="muted small-note" id="sheets-test-result" aria-live="polite"></p>
      <ol class="cloud-steps" id="sheets-on-step" start="5"><li>${t('sheetsStep6')}</li></ol>
      <div class="form-actions wrap"><button class="btn" data-act="sheetsOn">${t('sheetsTurnOn')}</button></div>
      ${s.sealed ? '' : `<p class="muted small-note">${t('sheetsNotSealed')}</p>`}`;
    return;
  }
  const conflicts = await api.replicaConflicts().catch(() => []);
  const aside = conflicts.filter((c) => !c.seen), earlier = conflicts.filter((c) => c.seen);   // WEB-34: nothing is deleted; the seen ones are folded away
  el.innerHTML = `<p><b>${t('sheetsOn')}</b> · ${t(s.role === 'join' ? 'sheetsRoleIsJoin' : 'sheetsRoleIsMain')}<br>
      <span class="muted">${s.last ? t('sheetsLast', esc(fmtDateTime(s.last))) : t('sheetsNever')}</span><br>
      <span class="muted">${s.pending ? t('sheetsPending', fmtNum(s.pending)) : t('sheetsAllSent')}</span>${s.waiting ? `<br><span class="muted">${t('sheetsWaiting', fmtNum(s.waiting))}</span>` : ''}</p>
    ${s.error ? `<p class="error-line">${sheetsErrText(s.error)}${s.nextTry ? `<br>${t('sheetsRetry', esc(fmtDateTime(s.nextTry)))}` : ''}</p>${SHEETS_SCRIPT_CODES.includes(s.error.code) ? `<div class="form-actions wrap"><button class="btn ghost small" data-act="sheetsCopyScript">${t('sheetsCopyScript')}</button></div>` : ''}` : ''}
    ${aside.length ? `<div class="phone-road"><h4>${t('sheetsConflicts', fmtNum(aside.length))}</h4><p class="muted small-note">${t('sheetsConflictsHint')}</p>
      ${sheetsAsideList(aside)}<div class="form-actions wrap"><button class="btn ghost small" data-act="sheetsConflictsSeen" data-upto="${aside[aside.length - 1].n}">${icon('check')}${t('sheetsConflictsSeen')}</button></div></div>` : ''}
    ${earlier.length ? `<details class="phone-road"><summary>${t('sheetsConflictsEarlier', fmtNum(earlier.length))}</summary>${sheetsAsideList(earlier)}</details>` : ''}
    ${s.sealed ? '' : `<p class="muted small-note">${t('sheetsNotSealed')}</p>`}
    ${s.role === 'join' ? '' : `<p class="muted small-note">${t('sheetsCodeHint')}</p><div class="form-actions wrap"><button class="btn ghost small" data-act="sheetsCopyCode">${t('sheetsCopyCode')}</button></div>`}
    ${can('admin.phone') && api.replicaDevices ? `<div class="phone-road" id="sheets-devices"><h4>${t('sheetsDevicesTitle')}</h4><p class="muted small-note">${t('sheetsDevicesHint')}</p><div id="sheets-devices-list"><p class="muted">…</p></div></div>` : ''}
    <div class="form-actions wrap"><button class="btn small" data-act="sheetsSyncNow">${icon('upload')}${t('sheetsSyncNow')}</button>
      <button class="btn ghost small" data-act="sheetsOff">${icon('x')}${t('sheetsTurnOff')}</button></div>`;
  if ($('#sheets-devices-list')) loadSheetDevices();
}

// WEB-15: the devices the doctor connected with his login (phones, tablets, browsers); the doctor removes one that is lost or not used any more
let SHEET_DEVICES = [];
async function loadSheetDevices() {
  const el = $('#sheets-devices-list');
  if (!el) return;
  let list;
  try { list = await api.replicaDevices(); } catch { el.innerHTML = `<p class="muted small-note">${t('sheetsDevicesNone')}</p>`; return; }
  SHEET_DEVICES = Array.isArray(list) ? list : [];
  el.innerHTML = SHEET_DEVICES.length
    ? `<ul class="phone-devices">${SHEET_DEVICES.map((d) => `<li><span><b>${esc(d.name || '?')}</b>${d.me ? ` <small class="muted">${t('sheetsDeviceMe')}</small>` : ''}<small class="muted">${t('sheetsDeviceAdded', esc(fmtDateTime(d.at)), esc(d.by || ''))}</small></span>
        <button class="btn ghost small" data-act="sheetsForgetDevice" data-id="${esc(d.id)}">${icon('x')}${t('sheetsDeviceRemove')}</button></li>`).join('')}</ul>`
    : `<p class="muted small-note">${t('sheetsDevicesEmpty')}</p>`;
}

register({
  sheetsCopyScript: () => run(async () => {
    const text = await api.replicaScript();
    try { await navigator.clipboard.writeText(text); } catch { /* the page still says it was made */ }
    toast(t('sheetsScriptCopied'));
  }),
  sheetsCopyCode: () => run(async () => {
    const text = await api.replicaCode();
    try { await navigator.clipboard.writeText(text); } catch { /* the page still says it was made */ }
    toast(t('sheetsCodeCopied'));
  }),
  sheetsTest: () => run(async () => {
    const out = $('#sheets-test-result');
    out.textContent = t('sheetsTesting');
    try {
      const r = await api.replicaTest(sheetsInput());
      const join = sheetsRole() === 'join';
      out.textContent = t(r.blank ? (join ? 'sheetsTestBlankJoin' : 'sheetsTestBlank') : (join ? 'sheetsTestOk' : 'sheetsTestHasMain'));
    } catch (e) { out.textContent = errorText(e); }
  }),
  sheetsOn: () => run(async () => {
    const role = sheetsRole();
    toast(t('sheetsTurningOn'));
    try { await api.replicaEnable({ ...sheetsInput(), role }); } catch (e) { toast(errorText(e), true); return; }
    toast(t('sheetsOnDone')); await loadSheets();
  }),
  sheetsSyncNow: () => run(async () => { toast(t('sheetsSyncing')); await api.replicaSyncNow(); toast(t('sheetsSynced')); await loadSheets(); }),
  sheetsConflictsSeen: (el) => run(async () => { await api.replicaConflictsSeen(Number(el.dataset.upto)); await loadSheets(); }),
  sheetsForgetDevice: (el) => run(async () => {
    const id = el && el.dataset ? el.dataset.id : '';
    const d = SHEET_DEVICES.find((x) => x.id === id);
    if (!id || !(await confirmDialog(t(d && d.me ? 'sheetsDeviceRemoveMe' : 'sheetsDeviceRemoveConfirm'), t('sheetsDeviceRemove')))) return;
    try { await api.replicaForgetDevice(id); } catch (e) { toast(errorText(e), true); return; }
    toast(t('sheetsDeviceRemoved')); await loadSheetDevices();
  }),
  sheetsOff: () => run(async () => {
    if (!(await confirmDialog(t('sheetsOffConfirm'), t('sheetsTurnOff')))) return;
    await api.replicaDisable(); toast(t('sheetsOffDone')); await loadSheets();
  }),
});
