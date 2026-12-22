'use strict';

// ---------- SCH-10: the free times for a visit ----------
// Under the date and the length of a visit, the times that are really free: inside the working hours (Settings › Schedule), outside the
// break, and not on top of another visit. Tap one and it fills in the time box. The time box stays for any other time.
const slotsBox = (id) => `<div class="slots" id="${id}" aria-live="polite"></div>`;

// ids: { date, dur, time, box } are element ids inside `root`; `exclude` is the visit being moved (its own time is free)
function wireSlots(root, { date, dur, time, box, exclude, dentist, room }) {
  const el = (id) => $('#' + id, root), dateEl = el(date), durEl = dur ? el(dur) : null, timeEl = el(time), boxEl = el(box);
  const denEl = dentist ? el(dentist) : null, roomEl = room ? el(room) : null;   // SCH-01b
  const emEl = el(`${String(date).split('-')[0]}-emergency`);   // SCH-05: an emergency is offered the slots kept free for emergencies
  const staff = () => ({ dentist_id: denEl ? Number(denEl.value) || null : null, room_id: roomEl ? Number(roomEl.value) || null : null, ...(emEl && emEl.checked ? { emergency: true } : {}) });
  if (!dateEl || !timeEl || !boxEl) return;
  const paint = async () => {
    if (!dateEl.value) { boxEl.innerHTML = ''; return; }
    let r;
    try { r = await api.availableSlots({ date: dateEl.value, duration: Number(durEl && durEl.value) || 30, exclude_id: exclude, ...staff() }); } catch { boxEl.innerHTML = ''; return; }
    const chosen = timeEl.value;
    boxEl.innerHTML = !r.open ? `<p class="slots-note">${t(r.dentistOff ? 'slotsDentistOff' : 'slotsClosed')} <button type="button" class="link" data-next="1">${t('slotsNextDay')}</button></p>`
      : !r.slots.length ? `<p class="slots-note">${t('slotsFull')} <button type="button" class="link" data-next="1">${t('slotsNextDay')}</button></p>`
      : `<div class="slots-head">${t('slotsFree', r.from, r.to)}</div><div class="slot-chips">${r.slots.map((s) => `<button type="button" class="chip-btn ${s === chosen ? 'on' : ''}" data-slot="${s}">${s}</button>`).join('')}</div>`;
  };
  boxEl.addEventListener('click', async (e) => {
    const s = e.target.closest('[data-slot]');
    if (s) { timeEl.value = s.dataset.slot; timeEl.dispatchEvent(new Event('input', { bubbles: true })); boxEl.querySelectorAll('[data-slot]').forEach((b) => b.classList.toggle('on', b === s)); return; }
    if (e.target.closest('[data-next]')) {
      const n = await api.nextAvailableDay({ date: dateEl.value || isoToday(), duration: Number(durEl && durEl.value) || 30, ...staff() });
      if (!n) return toast(t('slotsNone'), true);
      dateEl.value = n.date; await paint(); timeEl.value = n.first; boxEl.querySelectorAll('[data-slot]').forEach((b) => b.classList.toggle('on', b.dataset.slot === n.first));
    }
  });
  dateEl.addEventListener('change', paint);
  for (const x of [denEl, roomEl, emEl]) if (x) x.addEventListener('change', paint);
  if (durEl) { durEl.addEventListener('change', paint); durEl.addEventListener('input', () => { clearTimeout(wireSlots._t); wireSlots._t = setTimeout(paint, 250); }); }
  timeEl.addEventListener('input', () => boxEl.querySelectorAll('[data-slot]').forEach((b) => b.classList.toggle('on', b.dataset.slot === timeEl.value)));
  paint();
}
