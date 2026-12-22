'use strict';
// SCH-01b: Settings > Schedule > Dentists and rooms, and the dentist / room choice wherever a visit is booked. With one dentist and one
// room (or none written down) nothing extra is shown anywhere and the schedule works as before.

const staffMany = () => STAFF.dentists.length > 1 || STAFF.rooms.length > 1;
const dentistOf = (id) => STAFF.dentists.find((d) => d.id === id) || STAFF.dentists[0] || null;   // a visit without one counts as the first
const roomOf = (id) => STAFF.rooms.find((r) => r.id === id) || STAFF.rooms[0] || null;
const staffDays = () => wlDays();   // the days of the week, from the clinic's first day

// the dentist and room boxes of a booking form (`prefix-dentist`, `prefix-room`); nothing when there is only one of each
// SCH-05: with emergency slots set, a booking can be marked as an emergency (it may then take a slot kept free for emergencies)
const emergencyBox = (prefix, a = {}) => (String(setting('book_emergency') || '').trim() || a.emergency ? `<label class="check emergency-check"><input type="checkbox" id="${prefix}-emergency" ${a.emergency ? 'checked' : ''}> ${t('apptEmergency')}</label>` : '');
function staffFields(prefix, a = {}) {
  if (!staffMany()) return emergencyBox(prefix, a);
  const dent = STAFF.dentists.length > 1 ? `<label class="field"><span>${t('apptDentist')}</span><select id="${prefix}-dentist">${STAFF.dentists.map((d) => `<option value="${d.id}" ${(a.dentist_id || STAFF.dentists[0].id) === d.id ? 'selected' : ''}>${esc(d.name)}</option>`).join('')}</select></label>` : '';
  const room = STAFF.rooms.length > 1 ? `<label class="field"><span>${t('apptRoom')}</span><select id="${prefix}-room"><option value="">${t('anyRoom')}</option>${STAFF.rooms.map((r) => `<option value="${r.id}" ${a.room_id === r.id ? 'selected' : ''}>${esc(r.name)}</option>`).join('')}</select></label>` : '';
  return `<div class="form-row staff-row">${dent}${room}</div>${emergencyBox(prefix, a)}`;
}
// what a booking form says: { dentist_id, room_id } (left out when the boxes are not there, so a visit keeps what it has)
function staffValues(root, prefix) {
  const d = $(`#${prefix}-dentist`, root), r = $(`#${prefix}-room`, root), em = $(`#${prefix}-emergency`, root);
  return { ...(d ? { dentist_id: Number(d.value) || null } : {}), ...(r ? { room_id: Number(r.value) || null } : {}), ...(em ? { emergency: em.checked } : {}) };
}
// the name of the dentist and room on a visit card (only when there are several)
function staffLabel(a) {
  if (!staffMany()) return '';
  return [STAFF.dentists.length > 1 && dentistOf(a.dentist_id) ? dentistOf(a.dentist_id).name : '', STAFF.rooms.length > 1 && roomOf(a.room_id) ? roomOf(a.room_id).name : ''].filter(Boolean).join(' · ');
}

// ---- the settings card
function staffCard() {
  const all = STAFF_ALL || { dentists: [], rooms: [] };
  const days = (d) => (Array.isArray(d.days) && d.days.length ? d.days.map(wlDayName).join(' · ') : t('dentistAllDays')) + (d.from_time ? ` · ${d.from_time}–${d.to_time}` : '');
  const dRow = (d) => `<div class="staff-item ${d.active ? '' : 'off'}"><i class="staff-dot" style="background:${esc(d.color || '#0a84ff')}"></i><b>${esc(d.name)}</b><small>${esc(days(d))}${d.active ? '' : ' · ' + t('staffInactive')}</small>
    <button class="btn ghost small" data-act="dentistEdit" data-id="${d.id}">${t('editLbl')}</button></div>`;
  const rRow = (r) => `<div class="staff-item ${r.active ? '' : 'off'}"><i class="staff-dot room"></i><b>${esc(r.name)}</b><small>${r.active ? '' : t('staffInactive')}</small>
    <button class="btn ghost small" data-act="roomEdit" data-id="${r.id}">${t('editLbl')}</button></div>`;
  return `<section class="card" id="staff-card"><h3><span class="ico" style="background:linear-gradient(135deg,var(--teal),var(--green))">${icon('users')}</span>${t('staffTitle')}</h3>
    <p class="muted">${t('staffIntro')}</p>
    <div class="grid2 staff-grid"><div><h4>${t('dentistsLbl')}</h4>${all.dentists.map(dRow).join('') || `<p class="muted small-note">${t('staffNoneD')}</p>`}
        <button class="btn ghost small" data-act="dentistEdit">${icon('plus')}${t('addDentist')}</button></div>
      <div><h4>${t('roomsLbl')}</h4>${all.rooms.map(rRow).join('') || `<p class="muted small-note">${t('staffNoneR')}</p>`}
        <button class="btn ghost small" data-act="roomEdit">${icon('plus')}${t('addRoom')}</button></div></div></section>`;
}
let STAFF_ALL = null;
async function loadStaffCard() {
  STAFF_ALL = await api.listStaff({ all: true });
  STAFF = await api.listStaff();
  const c = $('#staff-card'); if (c) c.outerHTML = staffCard();
}

function askDentist(d) {
  const chosen = new Set(d && Array.isArray(d.days) ? d.days : []);
  const times = ['', ...Array.from({ length: 48 }, (_, i) => `${String(Math.floor(i / 2)).padStart(2, '0')}:${i % 2 ? '30' : '00'}`)];
  const sel = (id, v) => `<select id="${id}">${times.map((x) => `<option value="${x}" ${x === (v || '') ? 'selected' : ''}>${x || '—'}</option>`).join('')}</select>`;
  let colorTouched = !!d;   // a new dentist gets the next colour of the list unless one is picked
  return modal(`<p>${d ? t('editDentist') : t('addDentist')}</p>
    <div class="form-row"><label class="field grow2"><span>${t('dentistName')}</span><input id="m-dname" maxlength="80" value="${esc(d ? d.name : '')}"></label>
      <label class="field narrow"><span>${t('dentistColor')}</span><input id="m-dcolor" type="color" value="${esc(d && d.color ? d.color : ['#0a84ff', '#34c759', '#ff9f0a', '#af52de', '#ff375f', '#5ac8fa', '#a2845e', '#30b0c7'][(STAFF_ALL ? STAFF_ALL.dentists.length : 0) % 8])}"></label></div>
    <div class="field"><span>${t('dentistDays')}</span><div class="choice wl-days">${staffDays().map((n) => `<button type="button" class="choice-btn ${chosen.has(n) ? 'on' : ''}" data-wd="${n}" aria-pressed="${chosen.has(n)}">${esc(wlDayName(n))}</button>`).join('')}</div>
      <small class="muted">${t('dentistDaysHint')}</small></div>
    <div class="form-row"><label class="field"><span>${t('dentistFrom')}</span>${sel('m-dfrom', d && d.from_time)}</label><label class="field"><span>${t('dentistTo')}</span>${sel('m-dto', d && d.to_time)}</label>
      <label class="field narrow"><span>${t('dentistPct')}</span><input id="m-dpct" type="number" min="0" max="100" step="any" value="${d && d.commission_pct !== null && d.commission_pct !== undefined ? esc(d.commission_pct) : ''}"></label></div>
    <small class="muted">${t('dentistPctHint')}</small>
    ${d ? `<label class="check"><input type="checkbox" id="m-dactive" ${d.active ? 'checked' : ''}> ${t('staffActive')}</label>` : ''}
    <p class="error-line" id="m-derr" hidden></p>${modalButtons(t('save'))}`,
  async (e, o, close) => {
    const w = e.target.closest('[data-wd]');
    if (w) { const n = Number(w.dataset.wd); if (chosen.has(n)) chosen.delete(n); else chosen.add(n); w.classList.toggle('on', chosen.has(n)); w.setAttribute('aria-pressed', chosen.has(n)); return; }
    const b = e.target.closest('[data-v]');
    if (!b) return;
    if (b.dataset.v !== '1') return close(null);
    try {
      await api.saveDentist({ id: d ? d.id : undefined, name: $('#m-dname', o).value, color: colorTouched ? $('#m-dcolor', o).value : undefined, days: [...chosen], from_time: $('#m-dfrom', o).value, to_time: $('#m-dto', o).value,
        commission_pct: $('#m-dpct', o).value, active: d ? $('#m-dactive', o).checked : true });
      close(true);
    } catch (x) { const el = $('#m-derr', o); el.textContent = errorText(x); el.hidden = false; }
  }, (o) => $('#m-dcolor', o).addEventListener('input', () => { colorTouched = true; }));
}
function askRoom(r) {
  return modal(`<p>${r ? t('editRoom') : t('addRoom')}</p><label class="field"><span>${t('roomName')}</span><input id="m-rname" maxlength="60" value="${esc(r ? r.name : '')}" placeholder="${esc(t('roomHint'))}"></label>
    ${r ? `<label class="check"><input type="checkbox" id="m-ractive" ${r.active ? 'checked' : ''}> ${t('staffActive')}</label>` : ''}<p class="error-line" id="m-rerr" hidden></p>${modalButtons(t('save'))}`,
  async (e, o, close) => {
    const b = e.target.closest('[data-v]');
    if (!b) return;
    if (b.dataset.v !== '1') return close(null);
    try { await api.saveRoom({ id: r ? r.id : undefined, name: $('#m-rname', o).value, active: r ? $('#m-ractive', o).checked : true }); close(true); }
    catch (x) { const el = $('#m-rerr', o); el.textContent = errorText(x); el.hidden = false; }
  });
}

register({
  dentistEdit: (el) => run(async () => { const d = el.dataset.id ? STAFF_ALL.dentists.find((x) => x.id === Number(el.dataset.id)) : null; if (await askDentist(d)) { await loadStaffCard(); toast(t('saved')); } }),
  roomEdit: (el) => run(async () => { const r = el.dataset.id ? STAFF_ALL.rooms.find((x) => x.id === Number(el.dataset.id)) : null; if (await askRoom(r)) { await loadStaffCard(); toast(t('saved')); } }),
});
