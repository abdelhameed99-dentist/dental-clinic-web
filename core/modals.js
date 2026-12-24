'use strict';
// The small dialogs used from several pages. Each returns a promise that resolves with the answer, or null when cancelled.

const modalButtons = (okLabel, okClass = '') => `<div class="modal-actions"><button class="btn ghost" data-v="0">${t('cancel')}</button><button class="btn ${okClass}" data-v="1">${esc(okLabel)}</button></div>`;

// Pick a date (with quick chips) and an optional time, e.g. to book the next visit.
// `save` (optional, WEB-37): see submitModal.
function askVisit(title, { date, time, duration, okLabel, save } = {}) {
  return modal(
    `<p>${esc(title)}</p>
     <div class="form-row"><label class="field"><span>${t('date')}</span><input id="m-date" type="date" value="${esc(date || dateAfter('7d'))}"></label>
       <label class="field"><span>${t('apptTime')}</span><input id="m-time" type="time" value="${esc(time || '')}"></label>
       <label class="field narrow"><span>${t('apptDuration')}</span><input id="m-dur" type="number" min="5" step="5" value="${duration || 30}"></label></div>
     ${staffFields('m')}${quickChips('m-date')}${slotsBox('m-slots')}${modalButtons(okLabel || t('confirmBtn'))}`,
    (e, o, close) => {
      const q = e.target.closest('[data-act="quick"]'); if (q) { $('#m-date', o).value = dateAfter(q.dataset.add); $('#m-date', o).dispatchEvent(new Event('change')); return; }
      const b = e.target.closest('[data-v]');
      if (!b) return;
      if (b.dataset.v !== '1') return close(null);
      submitModal(o, close, { date: $('#m-date', o).value, time: $('#m-time', o).value, duration: Number($('#m-dur', o).value) || 30, ...staffValues(o, 'm') }, save);
    },
    (o) => wireSlots(o, { date: 'm-date', dur: 'm-dur', time: 'm-time', box: 'm-slots', dentist: 'm-dentist', room: 'm-room' }),
  );
}

// WEB-40: the reasons the buttons below save, always as these English words; `callWhy` shows a saved one in the screen's language (typed words stay)
const CALL_REASONS = [['rsNoAnswer', 'No answer'], ['rsRemind', 'Remind again'], ['rsBusy', 'Busy / call later']];
const callWhy = (saved) => { const hit = CALL_REASONS.find((r) => r[1] === saved); return hit ? t(hit[0]) : saved || ''; };
// Reschedule a call: new date, optional time, and a reason (a chip, or "Other" with free text).
function askReschedule(call) {
  const reasons = [...CALL_REASONS, ['rsOther', '']];
  const note = call && call.reschedule_count ? `<p class="muted small-note">${t('rescheduledNote', call.reschedule_count)}${call.last_reason ? ' · ' + esc(callWhy(call.last_reason)) : ''}</p>` : '';
  return modal(
    `<p>${t('rescheduleTitle')}</p>${note}
     <div class="form-row"><label class="field"><span>${t('date')}</span><input id="m-date" type="date" value="${dateAfter('7d')}"></label>
       <label class="field"><span>${t('callTimeLbl')}</span><input id="m-time" type="time" value="${esc((call && call.time) || '')}"></label></div>
     ${quickChips('m-date')}
     <div class="quick"><small>${t('reasonLbl')}</small>${reasons.map(([k]) => `<button type="button" class="chip-btn rs" data-rs="${k}">${t(k)}</button>`).join('')}</div>
     <label class="field" id="m-other-wrap" hidden><input id="m-other" placeholder="${esc(t('rsOtherHint'))}"></label>
     <p class="error-line" id="m-err" hidden>${t('needReason')}</p>${modalButtons(t('confirmBtn'))}`,
    (e, o, close) => {
      const q = e.target.closest('[data-act="quick"]'); if (q) { $('#m-date', o).value = dateAfter(q.dataset.add); return; }
      const rs = e.target.closest('[data-rs]');
      if (rs) {
        o.querySelectorAll('.rs').forEach((b) => b.classList.toggle('on', b === rs));
        o.dataset.reasonKey = rs.dataset.rs;
        const other = rs.dataset.rs === 'rsOther';
        $('#m-other-wrap', o).hidden = !other;
        if (other) $('#m-other', o).focus();
        $('#m-err', o).hidden = true;
        return;
      }
      const b = e.target.closest('[data-v]');
      if (!b) return;
      if (b.dataset.v !== '1') return close(null);
      const key = o.dataset.reasonKey;
      const reason = key === 'rsOther' ? $('#m-other', o).value.trim() : key ? (reasons.find((r) => r[0] === key)[1]) : '';
      if (!$('#m-date', o).value || !reason) { $('#m-err', o).hidden = false; return; }
      close({ date: $('#m-date', o).value, time: $('#m-time', o).value, reason });
    },
  );
}

// TRT-01b: the patient said no to a treatment: why (optional). Resolves with the reason ('' for none), or null when cancelled.
function askDeclineReason(name) {
  const reasons = ['dcPrice', 'dcThink', 'dcLater', 'dcOther', 'dcOtherClinic', 'dcFear'];
  return modal(
    `<p>${esc(t('dcTitle', name))}</p>
     <div class="quick">${reasons.map((k) => `<button type="button" class="chip-btn dc" data-dc="${k}">${t(k)}</button>`).join('')}</div>
     <label class="field"><input id="m-dc" maxlength="200" placeholder="${esc(t('dcWrite'))}"></label>${modalButtons(t('btnDecline'))}`,
    (e, o, close) => {
      const c = e.target.closest('[data-dc]');
      if (c) { o.querySelectorAll('.dc').forEach((b) => b.classList.toggle('on', b === c)); $('#m-dc', o).value = t(c.dataset.dc); return; }
      const b = e.target.closest('[data-v]');
      if (b) close(b.dataset.v === '1' ? $('#m-dc', o).value.trim() : null);
    },
  );
}

// Find a patient by name or phone and pick one. Resolves with the patient row.
function askPatient(title, extraHtml = '', onOpenExtra = null, { allowNew = false, save } = {}) {
  let chosen = null;
  return modal(
    `<p>${esc(title)}</p>
     <label class="field"><input id="m-search" data-digits placeholder="${esc(t('findPatient'))}" autocomplete="off"></label>
     <div class="pick-list" id="m-results"></div>
     ${allowNew ? `<button type="button" class="btn ghost small" id="m-new-btn" data-act="mNewPatient">${icon('plus')}${t('newPatientHere')}</button>
       <div class="form-row" id="m-new" hidden><label class="field"><span>${t('fName')}</span><input id="m-new-name"></label><label class="field"><span>${t('fPhone')}</span><input id="m-new-phone" type="tel" data-digits></label></div>` : ''}<p class="muted small-note" id="m-chosen"></p><div id="m-alerts"></div>${extraHtml}
     <p class="error-line" id="m-err" hidden>${t('needPatient')}</p>${modalButtons(t('confirmBtn'))}`,
    (e, o, close) => {
      // SCH-14: booking somebody who is not a patient yet: name and phone here, the patient is made with the visit
      if (e.target.closest('[data-act="mNewPatient"]')) {
        chosen = { new: true }; $('#m-new', o).hidden = false; $('#m-new-btn', o).hidden = true; $('#m-chosen', o).textContent = '';
        o.querySelectorAll('[data-pid]').forEach((b) => b.classList.remove('on')); $('#m-new-name', o).value = $('#m-search', o).value; $('#m-new-name', o).focus(); $('#m-err', o).hidden = true; return;
      }
      const item = e.target.closest('[data-pid]');
      if (item) { if ($('#m-new', o)) { $('#m-new', o).hidden = true; $('#m-new-btn', o).hidden = false; } chosen = { id: Number(item.dataset.pid), name: item.dataset.name }; $('#m-chosen', o).textContent = t('chosenPatient', chosen.name); $('#m-err', o).hidden = true;
        // PAT-03: booking a patient with an alert shows it
        const pid = chosen.id; $('#m-alerts', o).innerHTML = ''; api.listAlerts(pid).then((al) => { if (chosen && chosen.id === pid) $('#m-alerts', o).innerHTML = alertBanner(al); }); o.querySelectorAll('[data-pid]').forEach((b) => b.classList.toggle('on', b === item)); return; }
      const b = e.target.closest('[data-v]');
      if (!b) return;
      if (b.dataset.v !== '1') return close(null);
      if (chosen && chosen.new) { const nm = $('#m-new-name', o).value.trim(); if (!nm) { $('#m-err', o).hidden = false; return; } chosen = { new: true, name: nm, phone: $('#m-new-phone', o).value.trim() }; }
      if (!chosen) { $('#m-err', o).hidden = false; return; }
      submitModal(o, close, { patient: chosen, every: $('#m-every', o) ? $('#m-every', o).value : 'none', count: $('#m-count', o) ? Number($('#m-count', o).value) : 1, extra: { date: $('#m-date', o) && $('#m-date', o).value, time: $('#m-time', o) && $('#m-time', o).value, duration: $('#m-dur', o) && Number($('#m-dur', o).value), reason: $('#m-reason', o) && $('#m-reason', o).value, ...staffValues(o, 'm') } }, save);
    },
    (o) => {
      let timer;
      const input = $('#m-search', o);
      const load = async () => {
        const rows = (await api.listPatients(input.value)).slice(0, 8);
        $('#m-results', o).innerHTML = rows.map((p) => `<button type="button" class="pick-item" data-pid="${p.id}" data-name="${esc(p.name)}">${avatar(p.name)}<span><b>${esc(p.name)}${idTag(p.id)}${alertBadge(p.alerts)}</b><small>${esc(p.phone || '')}${p.birthday ? ` · ${esc(fmtDate(p.birthday))}` : ''}</small></span></button>`).join('') || `<p class="empty">${t('noPatients')}</p>`;
      };
      input.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(load, 120); });
      load();
      if (onOpenExtra) onOpenExtra(o);
    },
  );
}

// PAT-04: this phone number already belongs to other patients. Resolves { open: id } (go to that patient), { save: true } (save anyway) or null (stop).
function askDuplicate(phone, matches) {
  return modal(
    `<h3 class="dup-title">${icon('alert')}${t('dupTitle')}</h3><p>${t('dupBody', `<b class="num-ltr">${esc(phone)}</b>`)}</p>
     <div class="pick-list">${matches.map((m) => `<button type="button" class="pick-item" data-open="${m.id}"><span class="pid pid-big">${esc(t('idLabel', m.id))}</span>
       <span><b>${esc(m.name)}</b><small>${esc([m.phone, m.birthday ? fmtDate(m.birthday) : ''].filter(Boolean).join(' · '))}</small></span></button>`).join('')}</div>
     <p class="muted small-note">${t('dupHint')}</p>
     <div class="modal-actions"><button class="btn ghost" data-v="0">${t('dupStop')}</button><button class="btn orange" data-v="1">${t('dupSave')}</button></div>`,
    (e, o, close) => {
      const open = e.target.closest('[data-open]');
      if (open) return close({ open: Number(open.dataset.open) });
      const b = e.target.closest('[data-v]');
      if (b) close(b.dataset.v === '1' ? { save: true } : null);
    },
  );
}

// Appointment form (new or edit). `appt` is an existing appointment, or { date, time } for a new one.
function askAppointment(appt, { withPatient, save } = {}) {
  const editing = !!(appt && appt.id);
  const shown = visitReason(appt);   // WEB-40: maybe the Arabic name of a saved English one
  const fields = `<div class="form-row"><label class="field"><span>${t('date')}</span><input id="m-date" type="date" value="${esc(appt.date || dateAfter('0d'))}"></label>
      <label class="field"><span>${t('apptTime')}</span><input id="m-time" type="time" value="${esc(appt.time || '')}"></label>
      <label class="field narrow"><span>${t('apptDuration')}</span><input id="m-dur" type="number" min="5" step="5" value="${appt.duration || 30}"></label></div>
     ${staffFields('m', appt)}${slotsBox('m-slots')}<label class="field"><span>${t('apptReason')}</span><input id="m-reason" value="${esc(shown)}"></label>
     ${editing ? '' : `<div class="form-row repeat-row"><div class="field"><span>${t('repeatLbl')}</span>${choiceHtml('m-every', [['none', t('rep_none')], ['week', t('rep_week')], ['2weeks', t('rep_2weeks')], ['4weeks', t('rep_4weeks')], ['month', t('rep_month')]], 'none')}</div>
       <label class="field narrow" id="m-count-wrap" hidden><span>${t('repeatTimes')}</span><input id="m-count" type="number" min="2" max="12" step="1" value="4"></label></div>`}`;
  const wire = (o) => {
    wireSlots(o, { date: 'm-date', dur: 'm-dur', time: 'm-time', box: 'm-slots', exclude: editing ? appt.id : undefined, dentist: 'm-dentist', room: 'm-room' });
    const ev = $('#m-every', o);
    if (ev) {
      ev.addEventListener('change', () => { $('#m-count-wrap', o).hidden = ev.value === 'none'; });
      // (a dialog keeps its clicks to itself, so the repeat buttons are chosen here)
      o.addEventListener('click', (e) => { const b = e.target.closest('[data-choice="m-every"] [data-cv]'); if (b) setChoice(b.closest('.choice'), b.dataset.cv); });
    }
  };
  if (withPatient) return askPatient(t('newAppt'), fields, wire, { allowNew: true, save });
  return modal(`<p>${editing ? t('editAppt') : t('newAppt')}</p>${fields}${modalButtons(t('save'))}`, (e, o, close) => {
    const b = e.target.closest('[data-v]');
    if (!b) return;
    if (b.dataset.v !== '1') return close(null);
    const typed = $('#m-reason', o).value;   // WEB-40: left as it was shown: the saved reason is not rewritten
    submitModal(o, close, { extra: { date: $('#m-date', o).value, time: $('#m-time', o).value, duration: Number($('#m-dur', o).value) || 30, reason: typed === shown ? appt.reason || '' : typed, ...staffValues(o, 'm') } }, save);
  }, wire);
}
