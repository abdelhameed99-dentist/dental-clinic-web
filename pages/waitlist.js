'use strict';
// SCH-06: the waiting list. Who wants a visit sooner, and when it suits them; when a time frees up the people who fit are shown first.
// Booking from the list follows every schedule rule and takes the person off it. Nothing is sent to patients by itself.

// the days of the week, starting where the schedule's week starts
const wlDays = () => { const first = parseISO(weekStartOf(isoToday())).getDay(); return Array.from({ length: 7 }, (_, i) => (first + i) % 7); };
const wlDayName = (n) => parseISO(addDays('2099-01-04', n)).toLocaleDateString(loc(), { weekday: 'short' });   // 2099-01-04 is a Sunday
const wlWishes = (w) => [
  w.days && w.days.length ? w.days.map(wlDayName).join(' · ') : t('wlAnyDay'),
  w.from_time || w.to_time ? `${w.from_time || '…'}–${w.to_time || '…'}` : t('wlAnyTime'),
  t('minutesN', w.duration),
].join(' · ');

// what suits the patient: days, a time window, the length of the visit, what it is for
function askWaitWishes(name) {
  const chosen = new Set();
  return modal(
    `<p>${esc(t('wlAddTitle', name))}</p>
     <div class="field"><span>${t('wlDaysLbl')}</span><div class="choice wl-days">${wlDays().map((d) => `<button type="button" class="choice-btn" data-wd="${d}" aria-pressed="false">${esc(wlDayName(d))}</button>`).join('')}</div></div>
     <div class="form-row"><label class="field"><span>${t('wlFrom')}</span><input id="m-from" type="time"></label><label class="field"><span>${t('wlTo')}</span><input id="m-to" type="time"></label>
       <label class="field narrow"><span>${t('apptDuration')}</span><input id="m-dur" type="number" min="5" step="5" value="30"></label></div>
     <label class="field"><span>${t('apptReason')}</span><input id="m-reason" maxlength="120"></label>
     <label class="field"><span>${t('wlNote')}</span><input id="m-note" maxlength="300"></label>${modalButtons(t('wlAddBtn'))}`,
    (e, o, close) => {
      const d = e.target.closest('[data-wd]');
      if (d) { const n = Number(d.dataset.wd); if (chosen.has(n)) chosen.delete(n); else chosen.add(n); d.classList.toggle('on', chosen.has(n)); d.setAttribute('aria-pressed', chosen.has(n)); return; }
      const b = e.target.closest('[data-v]');
      if (b) close(b.dataset.v === '1' ? { days: [...chosen], from_time: $('#m-from', o).value, to_time: $('#m-to', o).value, duration: Number($('#m-dur', o).value) || 30, reason: $('#m-reason', o).value, note: $('#m-note', o).value } : null);
    },
  );
}
async function addToWaitlistFor(patient) {
  const w = await askWaitWishes(patient.name);
  if (!w) return false;
  await api.addToWaitlist({ patient_id: patient.id, ...w });
  toast(t('wlAdded', patient.name));
  return true;
}

// the list; `fits` (after a cancelled visit): only the people who fit that time, each with a button to book it
async function openWaitlist({ fits } = {}) {
  let list = fits || await api.listWaitlist();
  const rows = () => (list.length ? list.map((w) => `<div class="wl-row" data-wid="${w.id}">
      <span class="wl-main"><b>${esc(w.patient_name)}${idTag(w.patient_id)}</b><small>${esc(wlWishes(w))}${w.reason ? ' · ' + esc(w.reason) : ''}</small>
        <small class="muted">${t('wlSince', esc(fmtDate(tlStamp(w.created_at).slice(0, 10))))}${w.note ? ' · ' + esc(w.note) : ''}</small></span>
      <span class="wl-acts">${w.slot ? `<button type="button" class="btn small" data-wl="bookSlot" data-wid="${w.id}">${icon('calendar')}${t('wlBookAt', `${fmtDate(w.slot.date)} ${w.slot.time}`)}</button>`
        : `<button type="button" class="btn small" data-wl="book" data-wid="${w.id}">${icon('calendar')}${t('btnSchedule')}</button>`}
        <button type="button" class="btn ghost small" data-wl="open" data-pid="${w.patient_id}">${t('wlOpenPatient')}</button>
        <button type="button" class="icon-btn" data-wl="remove" data-wid="${w.id}" aria-label="${esc(t('wlRemove'))}" title="${esc(t('wlRemove'))}">${icon('trash')}</button></span></div>`).join('')
    : `<p class="empty">${t('wlEmpty')}</p>`);
  const repaint = (o) => { $('#wl-rows', o).innerHTML = rows(); };
  return modal(
    `<div class="wl-head"><b>${fits ? t('wlFitsTitle') : t('wlTitle')}</b>${fits ? '' : `<button type="button" class="btn ghost small" data-wl="add">${icon('plus')}${t('wlAddSomeone')}</button>`}</div>
     <div class="wl-rows" id="wl-rows">${rows()}</div><div class="modal-actions"><button class="btn ghost" data-v="0">${t('closePanel')}</button></div>`,
    (e, o, close) => {
      const b = e.target.closest('[data-wl]');
      if (!b) { if (e.target.closest('[data-v]')) close(null); return; }
      const w = list.find((x) => x.id === Number(b.dataset.wid));
      run(async () => {
        if (b.dataset.wl === 'open') { close(null); return openPatient(Number(b.dataset.pid), 'followup'); }
        if (b.dataset.wl === 'remove') { await api.removeFromWaitlist(w.id); list = list.filter((x) => x.id !== w.id); repaint(o); return toast(t('wlRemoved')); }
        if (b.dataset.wl === 'add') {
          o.style.visibility = 'hidden';
          try { const p = await askPatient(t('wlAddSomeone')); if (p && await addToWaitlistFor(p.patient)) { list = await api.listWaitlist(); repaint(o); } } finally { o.style.visibility = ''; }
          return;
        }
        if (w.slot) await api.bookFromWaitlist(w.id, w.slot);
        else {
          o.style.visibility = 'hidden';
          let booked;
          try { booked = await askVisit(t('wlBookTitle', w.patient_name), { duration: w.duration, okLabel: t('btnSchedule'), save: (v) => api.bookFromWaitlist(w.id, v) }); } finally { o.style.visibility = ''; }
          if (!booked) return;
        }
        toast(t('wlBooked', w.patient_name));
        close(null);
        if (S.page === 'schedule') await renderSchedule(false); else if (S.page === 'patient') await refresh();
      });
    },
    (o) => o.querySelector('.modal').classList.add('wl-modal'),
  );
}
// after a visit is cancelled (or the patient did not come): who on the list fits that time
async function offerFreedTime(appointmentId) {
  const fits = await api.waitlistForFreedVisit(appointmentId).catch(() => []);
  if (fits.length) toastAction(t('wlFits', fits.length), t('wlShow'), () => openWaitlist({ fits }), 12000);
}

register({
  wlOpen: () => run(() => openWaitlist()),
  wlAddPatient: () => run(async () => { if (await addToWaitlistFor({ id: S.pid, name: P.p.name })) await refresh(); }),
  wlRemovePatient: (el) => run(async () => { await api.removeFromWaitlist(num(el)); toast(t('wlRemoved')); await refresh(); }),
});
