'use strict';

// --- follow-up: call reminders and the next appointment (only after the patient exists)
let DASH = { calls: [] }; // the calls shown on the dashboard, so Reschedule can show their history from there too
const findCall = (id) => (P && P.calls.find((c) => c.id === id)) || DASH.calls.find((c) => c.id === id);

// One call's buttons: Done (or Reopen once done) and Reschedule, whatever state it is in.
function callButtons(c, size = 'small') {
  const first = c.status === 'done'
    ? `<button class="btn ghost ${size}" data-act="reopenCall" data-id="${c.id}">${icon('undo')}${t('reopen')}</button>`
    : `<button class="btn green ${size}" data-act="callDone" data-id="${c.id}">${icon('tick')}${t('markCallDone')}</button>`;
  return `${first}<button class="btn ghost ${size}" data-act="callReschedule" data-id="${c.id}">${icon('clock')}${t('reschedule')}</button>`;
}

function followUpTab() {
  const opts = APPT_ALL;
  const callRow = (c) => {
    const late = c.status === 'pending' && c.date < isoToday();
    return `<tr><td>${esc(fmtDate(c.date))}${c.time ? ` <span class="muted">${esc(c.time)}</span>` : ''} ${late ? `<span class="pill late">${t('overdue')}</span>` : ''}</td>
      <td>${c.source === 'recall' ? `<span class="pill info">${t('recallPill')}</span> ` : ''}${esc(c.source === 'recall' ? callReason(c).replace(`${t('recallPill')}: `, '') : (c.reason || ''))}${c.reschedule_count ? `<br><small class="muted">${t('rescheduledNote', c.reschedule_count)}${c.last_reason ? ' · ' + esc(callWhy(c.last_reason)) : ''}</small>` : ''}</td>
      <td>${c.status === 'done' ? `<span class="pill ok">✓ ${t('callDoneLabel')}</span> ` : ''}</td>
      <td class="acts">${callButtons(c)}<button class="icon-btn" aria-label="${esc(t('remove'))}" data-act="delCall" data-id="${c.id}">${icon('trash')}</button></td></tr>`;
  };
  const w = (P.waiting || [])[0];   // SCH-06
  return `
    <p class="muted hint-line">${t('followUpHint')}</p>
    <div class="wl-patient">${w ? `<span>${icon('users')}<b>${t('wlOnList')}</b> ${esc(wlWishes(w))}${w.reason ? ' · ' + esc(w.reason) : ''}</span><button class="btn ghost small" data-act="wlRemovePatient" data-id="${w.id}">${t('wlRemove')}</button>`
      : `<button class="btn ghost small" data-act="wlAddPatient">${icon('users')}${t('wlAddPatient')}</button>`}</div>
    <section class="card tcard"><div class="card-head"><h3><span class="ico">${icon('check')}</span>${t('taskPatientTitle')}</h3><button class="btn small" data-act="taskAddHere">${icon('plus')}${t('taskAdd')}</button></div>
      ${(P.tasks || []).length ? `<div class="tlist">${P.tasks.map((x) => taskRow(x, { noPatient: true })).join('')}</div>` : `<p class="empty">${t('taskPatientNone')}</p>`}</section>
    <section class="card">
      <h3><span class="ico" style="background:linear-gradient(135deg,var(--orange),var(--red))">${icon('phone')}</span>${t('callTitle')}</h3>
      <p class="muted">${t('callIntro')}</p>
      <div class="form-row">
        <label class="field">${t('callDate')}<input id="call-date" type="date" value="${dateAfter('7d')}"></label>
        <label class="field narrow">${t('callTimeLbl')}<input id="call-time" type="time"></label>
        <label class="field grow2">${t('callReason')}<input id="call-reason" placeholder="${esc(t('callReasonHint'))}"></label>
        <button class="btn orange" data-act="addCall">${icon('plus')}${t('addCall')}</button>
      </div>
      ${quickChips('call-date')}
      ${P.calls.length ? `<table class="table"><tbody>${P.calls.map(callRow).join('')}</tbody></table>` : `<p class="empty">${t('noCallsPatient')}</p>`}
    </section>
    <section class="card">
      <h3><span class="ico" style="background:linear-gradient(135deg,var(--blue),var(--indigo))">${icon('calendar')}</span>${t('apptTitle')}</h3>
      <div class="form-row">
        <label class="field">${t('date')}<input id="ap-date" type="date" value="${dateAfter('7d')}"></label>
        <label class="field">${t('apptTime')}<input id="ap-time" type="time"></label>
        <label class="field narrow">${t('apptDuration')}<input id="ap-dur" type="number" min="5" step="5" value="30"></label>
        <label class="field grow2">${t('apptReason')}<input id="ap-reason"></label>
        <button class="btn" data-act="addAppt">${icon('plus')}${t('apptAdd')}</button>
      </div>
      ${staffFields('ap')}${quickChips('ap-date')}${slotsBox('ap-slots')}
      ${P.appts.length ? `<table class="table"><thead><tr><th>${t('date')}</th><th>${t('apptTime')}</th><th>${t('apptReason')}</th><th>${t('status')}</th><th></th></tr></thead><tbody>
        ${P.appts.map((a) => `<tr><td>${esc(fmtDate(a.date))}</td><td class="num">${esc(a.time || '—')}${a.time && a.duration ? ` <small class="muted">${t('minutesShort', a.duration)}</small>` : ''}</td><td>${esc(visitReason(a))}</td>
          <td><select class="sel-pill ${a.status}" data-chg="astatus" data-id="${a.id}">${opts.map((o) => `<option value="${o}" ${o === a.status ? 'selected' : ''}>${t('st_' + o)}</option>`).join('')}</select></td>
          <td class="acts"><button class="btn ghost small" data-act="apptEdit" data-id="${a.id}">${t('editLbl')}</button><button class="icon-btn" aria-label="${esc(t('remove'))}" data-act="delAppt" data-id="${a.id}">${icon('trash')}</button></td></tr>`).join('')}</tbody></table>`
      : `<p class="empty">${t('apptNone')}</p>`}
    </section>${consultationsCard()}`;
}

async function afterCallChange() {
  if (S.page === 'dashboard') await renderDashboard(false); else if (S.page === 'stat') await renderStat(false); else if (S.page === 'tasks') await renderTasks(false); else await refresh();
}

register({
  quick: (el) => { const f = $('#' + el.dataset.for); f.value = dateAfter(el.dataset.add); f.dispatchEvent(new Event('change', { bubbles: true })); },
  addCall: () => run(async () => {
    await api.addCall({ patient_id: S.pid, date: val('call-date'), time: val('call-time'), reason: val('call-reason') });
    toast(t('callAdded')); await refresh();
  }),
  addAppt: () => run(async () => {
    await api.addAppointment({ patient_id: S.pid, date: val('ap-date'), time: val('ap-time'), reason: val('ap-reason'), duration: val('ap-dur'), ...staffValues(document, 'ap') });
    toast(t('apptAdded')); await refresh();
  }),
  delCall: (el) => run(async () => { await api.deleteCall(num(el)); await refresh(); await offerUndo(); }),
  delAppt: (el) => run(async () => { await api.deleteAppointment(num(el)); await refresh(); await offerUndo(); }),
  reopenCall: (el) => run(async () => { await api.reopenCall(num(el)); await afterCallChange(); }),
  // The same buttons work on the dashboard and on the patient's card, in every state a call can be in.
  callDone: (el) => run(async () => { await api.completeCall(num(el)); toast(t('callCompleted')); await afterCallChange(); }),
  callReschedule: (el) => run(async () => {
    const r = await askReschedule(findCall(num(el)));
    if (!r) return;
    await api.rescheduleCall(num(el), r); toast(t('callRescheduled')); await afterCallChange();
  }),
  apptDone: (el) => run(async () => { await api.setAppointmentStatus(num(el), 'completed'); toast(t('apptCompleted')); await (S.page === 'stat' ? renderStat(false) : renderDashboard(false)); }),
  apptEdit: (el) => run(async () => {
    const a = P.appts.find((x) => x.id === num(el));
    if (!await askAppointment(a, { save: (v) => api.updateAppointment(a.id, v.extra) })) return;
    toast(t('apptSaved')); await refresh();
  }),
}, {
  astatus: (el) => run(async () => { await api.setAppointmentStatus(num(el), el.value); await refresh(); }),
});
