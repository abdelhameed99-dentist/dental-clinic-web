'use strict';

// --- details: personal and medical information (follow-up lives in its own tab, after the patient exists)
function detailsForm() {
  const p = P.p, isNew = !S.pid;
  const f = (id, label, val = '', type = 'text', hint = '') => `<label class="field">${label}<input id="${id}" type="${type}" value="${esc(val)}" placeholder="${esc(hint)}"></label>`;
  // DR-10: which sections and fields are shown, and their order, is the doctor's choice (Settings > Customize). The name is always there.
  const field = {
    phone: () => f('f-phone', t('fPhone'), p.phone, 'tel'),
    email: () => f('f-email', t('fEmail'), p.email, 'email'),
    gender: () => `<div class="field"><span>${t('fGender')}</span>${choiceHtml('f-gender', [['male', t('male')], ['female', t('female')]], p.gender, { clearable: true })}</div>`,
    birthday: () => dateParts('f-birthday', p.birthday, t('fBirthday')) + `<label class="field age-field">${t('fAge')}<input id="f-age" type="number" inputmode="numeric" min="0" max="130" step="1" value="${p.birthday ? '' : esc(ageShown(p) ?? '')}" ${p.birthday ? 'disabled' : ''}></label>`,
    address: () => `<div class="wide">${f('f-address', t('fAddress'), p.address)}</div>`,
    language: () => `<div class="field"><span>${t('fLanguage')}</span>${choiceHtml('f-language', [['ar', 'العربية'], ['en', 'English']], p.language, { clearable: true })}</div>`,
    // PAT-10
    nationalId: () => f('f-national', t('fNationalId'), p.national_id),
    status: () => `<div class="field"><span>${t('fStatus')}</span>${choiceHtml('f-status', [['active', t('pst_active')], ['inactive', t('pst_inactive')], ['archived', t('pst_archived')]], p.status || 'active')}</div>`,
    warning: () => `<div class="wide">${f('f-warning', t('fWarning'), p.warning, 'text', t('fWarningHint'))}</div>`,
  };
  const section = {
    personal: () => `<div class="sec-title">${t('secPersonal')}</div>
    ${isNew ? '' : `<div class="pic-row">${P.picture ? `<span class="avatar xl pic"><img src="${esc(P.picture)}" alt=""></span>` : avatar(p.name, 'xl')}
      <label class="btn ghost small upload">${icon('image')}${t('pictureChange')}<input type="file" accept="image/*" hidden data-chg="patientPicture"></label>
      ${P.picture ? `<button type="button" class="btn ghost small" data-act="patientPictureRemove">${icon('trash')}${t('pictureRemove')}</button>` : ''}
      ${p.created_at ? `<span class="muted">${t('registeredOn', esc(fmtDate(p.created_at)))}</span>` : ''}</div>`}
    <div class="form-grid">
      <div class="wide">${f('f-name', t('fName'), p.name)}</div>
      ${layoutShown('fields').map((k) => field[k]()).join('')}
    </div>`,
    medical: () => `<div class="sec-title">${t('secMedical')}</div>
    ${medicalPicker()}`,
    emergency: () => `<div class="sec-title">${t('secEmergency')}</div>
    <div class="form-grid">${f('f-em-name', t('fEmName'), p.emergency_name)}${f('f-em-phone', t('fEmPhone'), p.emergency_phone, 'tel')}${f('f-em-rel', t('fEmRelation'), p.emergency_relation, 'text', t('fEmRelationHint'))}</div>`,
    notes: () => `<div class="sec-title">${t('secNotes')}</div>
    <label class="field"><textarea id="f-notes">${esc(p.notes)}</textarea></label>`,
  };
  // DR-11: an existing patient is saved by itself as things are chosen or typed; only a new patient needs the Create button
  return `
    <div class="draft-note" id="draft-note" hidden>${icon('undo')}<span>${t('draftRestored')}</span><button type="button" class="btn ghost" data-act="discardDraft">${t('draftDiscard')}</button></div>
    <div id="details-form">${layoutShown('sections').map((k) => section[k]()).join('')}</div>
    ${isNew ? `<div class="form-actions"><button class="btn green" data-act="savePatient">${icon('check')}${t('createPatient')}</button></div>`
    : `<div class="save-state" id="save-state" aria-live="polite">${t('autoSaveOn')}</div>`}`;
}

// DR-03: tick diseases, allergies and medications; each group ends with a box for anything that is not in the list.
// The ticked state lives in the page (the .on class), so it is read when saving and kept in the draft when the page is left.
function medicalPicker() {
  const m = P.medical || { options: [], other_medication: '', rows: [] };
  const ticked = new Set(m.options);
  const label = (o) => (LANG === 'ar' ? o.name_ar : o.name_en);
  const group = (kind, other) => {
    // the list, plus anything this patient has that was removed from the list since (so it can still be unticked)
    const items = [...MED.filter((o) => o.kind === kind), ...m.rows.filter((r) => r.kind === kind && r.option_id && !MED.some((o) => o.id === r.option_id)).map((r) => ({ id: r.option_id, name_en: r.name_en, name_ar: r.name_ar }))];
    return `<div class="med-group" data-kind="${kind}"><h4>${t(MED_TITLES[kind])}</h4>
      <div class="med-chips">${items.map((o) => `<button type="button" class="med-chip ${ticked.has(o.id) ? 'on' : ''}" data-act="medToggle" data-id="${o.id}" aria-pressed="${ticked.has(o.id)}">${esc(label(o))}</button>`).join('')}</div>
      ${other}</div>`;
  };
  const p = P.p;
  const other = {
    condition: `<label class="field wide">${t('medOtherConditions')}<textarea id="f-medical" placeholder="${esc(t('medOtherHint'))}">${esc(p.medical_history)}</textarea></label>`,
    allergy: `<label class="field wide">${t('medOtherAllergies')}<input id="f-allergies" value="${esc(p.allergies)}" placeholder="${esc(t('medOtherHint'))}"></label>`,
    medication: `<label class="field wide">${t('medOtherMeds')}<input id="f-othermed" value="${esc(m.other_medication)}" placeholder="${esc(t('medOtherHint'))}"></label>`,
  };
  return `<div class="med-groups">${layoutShown('medical').map((k) => group(k, other[k])).join('')}</div>`;
}
const medPicked = () => [...document.querySelectorAll('.med-chip.on')].map((b) => Number(b.dataset.id));

// PAT-03: medical alerts editor (existing patients). The banner on every tab shows what is ticked here.
const ALERT_KINDS = ['allergy', 'anticoagulant', 'pregnancy', 'diabetes', 'heart', 'other'];
function alertsEditor() {
  if (!S.pid) return '';
  const explicit = (P.alerts || []).filter((a) => a.source === 'alert');
  const fromField = (P.alerts || []).find((a) => a.source === 'field');
  return `<section class="card" id="alerts-editor"><h3><span class="ico" style="background:linear-gradient(135deg,#ff453a,#ff9f0a)">${icon('alert')}</span>${t('alertsTitle')}</h3>
    <p class="muted">${t('alertsHint')}</p>${fromField ? `<p class="muted small-note">${t('alertsFromField', esc(fromField.note))}</p>` : ''}
    <div class="alert-rows">${ALERT_KINDS.map((k) => { const a = explicit.find((x) => x.kind === k); return `<div class="alert-row" data-kind="${k}">
      <label class="check"><input type="checkbox" class="alert-on" ${a ? 'checked' : ''}> ${t('alert_' + k)}</label>
      <input class="alert-note" value="${esc(a ? a.note || '' : '')}" placeholder="${esc(t('alertNote'))}" aria-label="${esc(t('alertNote'))}"></div>`; }).join('')}</div>
    <div class="save-state" id="alerts-state" aria-live="polite">${t('autoSaveOn')}</div></section>`;
}

// What the form holds, read from the page. Fields the doctor hid are not on the page, so what is stored for them is kept (DR-10).
function readPatientForm() {
  let birthdayBad = false;
  if (document.getElementById('f-birthday')) { const bd = readDateParts('f-birthday'); birthdayBad = bd.state === 'incomplete' || bd.state === 'invalid'; }
  const fv = (id, cur) => (document.getElementById(id) ? val(id) : cur);
  const m = P.medical || { options: [], other_medication: '', rows: [] };
  const shownKinds = [...document.querySelectorAll('.med-group[data-kind]')].map((g) => g.dataset.kind);
  const kindOf = (id) => ((MED.find((o) => o.id === id) || (m.rows || []).find((r) => r.option_id === id) || {}).kind);
  const rec = {
    ...P.p, id: S.pid, name: val('f-name'), phone: fv('f-phone', P.p.phone), email: fv('f-email', P.p.email), gender: fv('f-gender', P.p.gender),
    national_id: fv('f-national', P.p.national_id), status: fv('f-status', P.p.status), warning: fv('f-warning', P.p.warning),
    emergency_name: fv('f-em-name', P.p.emergency_name), emergency_phone: fv('f-em-phone', P.p.emergency_phone), emergency_relation: fv('f-em-rel', P.p.emergency_relation),
    birthday: fv('f-birthday', P.p.birthday), age: document.getElementById('f-age') ? val('f-age') : (P.p.birthday ? '' : ageShown(P.p)), address: fv('f-address', P.p.address), language: fv('f-language', P.p.language), allergies: fv('f-allergies', P.p.allergies), medical_history: fv('f-medical', P.p.medical_history), notes: fv('f-notes', P.p.notes),
    medical: { options: [...medPicked(), ...(m.options || []).filter((id) => !shownKinds.includes(kindOf(id)))], other_medication: fv('f-othermed', m.other_medication) },
  };
  return { rec, birthdayBad, nameMissing: !rec.name.trim() };
}
const formSig = () => JSON.stringify([...['f-name', 'f-phone', 'f-email', 'f-gender', 'f-language', 'f-birthday', 'f-age', 'f-address', 'f-notes', 'f-medical', 'f-allergies', 'f-othermed', 'f-national', 'f-status', 'f-warning', 'f-em-name', 'f-em-phone', 'f-em-rel'].map((id) => { const e = document.getElementById(id); return e ? e.value : null; }), medPicked()]);

// ---- DR-11: an existing patient is saved by itself. A choice or a finished edit saves at once; typing saves after a short pause.
const AUTO = { timer: 0, last: '', saving: false, again: false, stateTimer: 0 };
function setSaveState(kind, extra = '') {
  const el = document.getElementById('save-state');
  if (!el) return;
  clearTimeout(AUTO.stateTimer);
  el.className = `save-state ${kind}`;
  el.textContent = { idle: t('autoSaveOn'), saving: t('autoSaving'), saved: `✓ ${t('saved')}`, name: t('autoNeedName'), birthday: t('badBirthday'), failed: t('autoFailed', extra) }[kind];
  if (kind === 'saved') AUTO.stateTimer = setTimeout(() => setSaveState('idle'), 2200);
}
const autoField = (el) => !!(S.pid && S.tab === 'details' && el && el.closest && el.closest('#details-form'));
function autoSaveSoon(ms = 1500) { clearTimeout(AUTO.timer); AUTO.timer = setTimeout(autoSaveNow, ms); }
async function autoSaveNow() {
  clearTimeout(AUTO.timer); AUTO.timer = 0;
  const pid = S.pid;
  if (!pid || S.page !== 'patient' || !document.getElementById('f-name')) return;
  if (AUTO.saving) { AUTO.again = true; return; }
  const sig = formSig();
  if (sig === AUTO.last) return; // nothing changed since the last save
  const { rec, birthdayBad, nameMissing } = readPatientForm();
  if (nameMissing) return setSaveState('name');
  if (birthdayBad) return setSaveState('birthday');
  AUTO.saving = true;
  try {
    // PAT-04: a phone number another patient already has still needs the doctor's answer; the same-name note only when the name changed
    const digits = (x) => toEnglishDigits(x || '').replace(/\D/g, '');
    const phoneChanged = digits(rec.phone) !== digits(P.p.phone), nameChanged = rec.name.trim() !== (P.p.name || '').trim();
    const dup = phoneChanged || nameChanged ? await api.findDuplicates({ phone: rec.phone, name: rec.name, excludeId: pid }) : { phone: [], name: [] };
    if (phoneChanged && dup.phone.length) {
      const ans = await askDuplicate(toEnglishDigits(rec.phone), dup.phone);
      if (!ans || ans.open) { // Stop: the old number stays
        if (!ans) { const f = document.getElementById('f-phone'); if (f) f.value = P.p.phone || ''; AUTO.last = formSig(); toast(t('autoPhoneKept')); setSaveState('idle'); } else openPatient(ans.open);
        return;
      }
      rec.confirmDuplicate = true;
    }
    setSaveState('saving');
    await api.savePatient(rec);
    AUTO.last = sig;
    draftClear();
    if (S.pid === pid) { await refreshQuiet(); setSaveState('saved'); }
    if (nameChanged && dup.name.length) toast(t('sameNameNote', dup.name.map((m) => t('idLabel', m.id)).join(', ')));
  } catch (e) { setSaveState('failed', errorText(e)); toast(errorText(e), true); } finally {
    AUTO.saving = false;
    if (AUTO.again) { AUTO.again = false; autoSaveNow(); }
  }
}
// leaving the page, or another patient: what is typed is saved first
const autoFlush = () => { if (AUTO.timer) autoSaveNow(); if (ALERTS.timer) saveAlertsNow(); toolFlush(); };

// the medical alerts (red banner) are saved the same way
const ALERTS = { timer: 0, last: '' };
const alertsList = () => [...document.querySelectorAll('#alerts-editor .alert-row')].filter((r) => $('.alert-on', r).checked).map((r) => ({ kind: r.dataset.kind, note: $('.alert-note', r).value }));
async function saveAlertsNow() {
  clearTimeout(ALERTS.timer); ALERTS.timer = 0;
  const pid = S.pid;
  if (!pid || !document.getElementById('alerts-editor')) return;
  const list = alertsList(), sig = JSON.stringify(list);
  if (sig === ALERTS.last) return;
  const flag = document.getElementById('alerts-state');
  await run(async () => {
    await api.saveAlerts(pid, list); ALERTS.last = sig;
    await refreshQuiet();
    if (flag) { flag.textContent = `✓ ${t('saved')}`; flag.className = 'save-state saved'; clearTimeout(flag._t); flag._t = setTimeout(() => { flag.textContent = t('autoSaveOn'); flag.className = 'save-state'; }, 2200); }
  });
}

// the Details tab was just painted: remember what is saved, and save a draft that was restored (it was never saved)
function detailsOpened() {
  AUTO.last = S.pid ? formSig() : '';
  ALERTS.last = S.pid ? JSON.stringify(alertsList()) : '';
  if (draftRestore() && S.pid) autoSaveSoon(400);
}

view.addEventListener('input', (e) => {
  if (autoField(e.target)) autoSaveSoon();
  else if (S.pid && e.target.closest && e.target.closest('#alerts-editor')) { clearTimeout(ALERTS.timer); ALERTS.timer = setTimeout(saveAlertsNow, 1500); }
});
view.addEventListener('change', (e) => {
  if (autoField(e.target)) autoSaveNow();
  else if (S.pid && e.target.closest && e.target.closest('#alerts-editor')) saveAlertsNow();
});

register({
  savePatient: () => run(async () => {
    if (S.pid) return autoSaveNow();
    const { rec, birthdayBad } = readPatientForm();
    if (birthdayBad) { syncDateParts('f-birthday', { quiet: true }); return toast(t('badBirthday'), true); }
    // PAT-04: another patient with this phone number? show who, and let the doctor stop or save anyway
    const dup = rec.name.trim() ? await api.findDuplicates({ phone: rec.phone, name: rec.name, excludeId: S.pid }) : { phone: [], name: [] };
    if (dup.phone.length && (!S.pid || toEnglishDigits(rec.phone).replace(/\D/g, '') !== toEnglishDigits(P.p.phone || '').replace(/\D/g, ''))) {
      const ans = await askDuplicate(toEnglishDigits(rec.phone), dup.phone);
      if (!ans) return;
      if (ans.open) return openPatient(ans.open);
      rec.confirmDuplicate = true;
    }
    const id = await api.savePatient(rec);
    draftClear();
    toast(t('saved'));
    if (dup.name.length) toast(t('sameNameNote', dup.name.map((m) => t('idLabel', m.id)).join(', ')));
    if (S.pid) await refresh(); else { HIST.replaceNext = true; openPatient(Number(id)); } // Back must not return to the empty form
  }),
  medToggle: (el) => { el.classList.toggle('on'); el.setAttribute('aria-pressed', el.classList.contains('on')); captureMedDraft(); if (S.pid) autoSaveSoon(500); },
  discardDraft: () => { draftClear(); if (S.pid) { paintBody(false); } else { P = newPatientState(); render(false); } },
  patientPictureRemove: () => run(async () => { await api.setPatientPicture(S.pid, null); P.picture = null; paintHero(); paintBody(false); }),
}, {
  // PAT-10: the patient's picture: a centred square, 256 px, as a JPEG (smaller if it is still too big)
  patientPicture: (el) => run(async () => {
    const f = el.files && el.files[0]; el.value = '';
    if (!f) return;
    let img; try { img = await loadPicture(f); } catch { throw new Error('pictureBad'); }
    const side = Math.min(img.width, img.height);
    let data = null;
    for (const [size, q] of [[256, 0.86], [256, 0.7], [192, 0.7]]) {
      const c = document.createElement('canvas'); c.width = c.height = size;
      c.getContext('2d').drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, size, size);
      data = c.toDataURL('image/jpeg', q);
      if (data.length <= 150000) break;
    }
    P.picture = await api.setPatientPicture(S.pid, data);
    paintHero(); paintBody(false); toast(t('saved'));
  }),
});
