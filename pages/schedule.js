'use strict';

// ---------- schedule: a day or week view of every appointment ----------
const SLOT = 30;        // minutes per grid row
const ROW_PX = 36;      // height of one row
let SCHED_HOURS = [];   // SCH-10: the working hours, one entry for each day of the week (Sunday first)
let SCHED_START = 480;  // where the grid starts (minutes), so the page can scroll to the working day
const STATUS_CLASS = APPT_CLASS;

function schedRange() {
  const date = S.sched.date || isoToday();
  if (S.sched.view === 'day') return { from: date, to: date, days: [date] };
  if (S.sched.view === 'month') {   // SCH-14: the weeks that hold the month
    const first = `${date.slice(0, 8)}01`, [y, m] = date.split('-').map(Number);
    const last = toISO(new Date(y, m, 0)), from = weekStartOf(first);
    const days = []; for (let d = from; d <= last || days.length % 7; d = addDays(d, 1)) days.push(d);
    return { from, to: days[days.length - 1], days, month: date.slice(0, 7) };
  }
  const from = weekStartOf(date);
  const days = Array.from({ length: 7 }, (_, i) => addDays(from, i));
  return { from, to: days[6], days };
}

// Appointments of one day, placed side by side when they overlap.
function layoutDay(appts) {
  const timed = appts.filter((a) => a.time).map((a) => ({ a, s: toMinutes(a.time), e: toMinutes(a.time) + (a.duration || 30) })).sort((x, y) => x.s - y.s || y.e - x.e);
  const out = [];
  let cluster = [], end = -1;
  const flush = () => {
    const lanes = [];
    for (const it of cluster) {
      let lane = lanes.findIndex((le) => le <= it.s);
      if (lane < 0) { lane = lanes.length; lanes.push(0); }
      lanes[lane] = it.e; it.lane = lane;
    }
    for (const it of cluster) out.push({ ...it, lanes: lanes.length });
    cluster = []; end = -1;
  };
  for (const it of timed) { if (cluster.length && it.s >= end) flush(); cluster.push(it); end = Math.max(end, it.e); }
  if (cluster.length) flush();
  return out;
}

// the two small controls on an appointment card: the next step of the visit, and the full status menu (first in the card, so that on a
// touch screen, where they are always shown, the name flows around them)
function apptTools(a) {
  const next = APPT_NEXT[a.status];
  const data = `data-id="${a.id}" data-status="${a.status}" data-name="${esc(a.name)}" data-time="${esc(a.time || '')}" data-pid="${a.patient_id}"`;
  return `<span class="appt-tools">${next ? `<span class="appt-next" role="button" tabindex="0" data-act="apptNext" ${data} title="${esc(t('stBtn_' + next))}" aria-label="${esc(t('stBtn_' + next))}">${icon('tick')}</span>` : ''}<span class="appt-menu" role="button" tabindex="0" data-act="apptMenu" ${data} title="${esc(t('apptStatusMenu'))}" aria-label="${esc(t('apptStatusMenu'))}">⋯</span></span>`;
}

// how many visits are in each state, for the days on screen
function statusCountsHtml(appts) {
  const n = Object.fromEntries(APPT_ALL.map((s) => [s, appts.filter((a) => a.status === s).length]));
  return `<span class="sc-label">${S.sched.view === 'month' ? t('countsMonth') : S.sched.view === 'week' ? t('countsWeek') : t('countsDay')}</span>${APPT_ALL.map((s) => `<span class="sc-chip ${APPT_CLASS[s]} ${n[s] ? '' : 'zero'}" data-status="${s}"><b>${n[s]}</b> ${t('st_' + s)}</span>`).join('')}`;
}

// SCH-14: the month: each day with its number of visits and the first ones; a click opens the day
function monthHtml(appts) {
  const { days, month } = schedRange();
  const today = isoToday();
  const hoursOf = (day) => SCHED_HOURS[parseISO(day).getDay()] || { on: true };
  const live = (a) => a.status !== 'cancelled' && a.status !== 'no_show';
  const heads = days.slice(0, 7).map((d) => `<div class="mh">${esc(parseISO(d).toLocaleDateString(loc(), { weekday: 'short' }))}</div>`).join('');
  const cells = days.map((d) => {
    const list = appts.filter((a) => a.date === d && live(a)), more = list.length - 3;
    return `<button type="button" class="m-day ${d.slice(0, 7) !== month ? 'other' : ''} ${d === today ? 'today' : ''} ${hoursOf(d).on ? '' : 'closed'}" data-act="schedDay" data-date="${d}">
      <span class="m-num">${Number(d.slice(8))}</span>${list.length ? `<span class="m-count">${list.length}</span>` : ''}
      ${list.slice(0, 3).map((a) => `<span class="m-appt m-${a.status}">${a.time ? `<b>${esc(a.time)}</b> ` : ''}${esc(a.name)}</span>`).join('')}${more > 0 ? `<span class="m-more">${t('monthMore', more)}</span>` : ''}</button>`;
  }).join('');
  return `<div class="month-grid">${heads}${cells}</div>`;
}

function scheduleHtml(appts) {
  if (S.sched.view === 'month') return monthHtml(appts);
  const { days } = schedRange();
  // SCH-10: the grid covers the working hours of the days on screen (and any visit outside them, so nothing is hidden)
  const hoursOf = (day) => SCHED_HOURS[parseISO(day).getDay()] || { on: true, from: '08:00', to: '22:00' };
  let startMin = Infinity, endMin = -Infinity;
  for (const day of days) { const h = hoursOf(day); if (h.on) { startMin = Math.min(startMin, toMinutes(h.from)); endMin = Math.max(endMin, toMinutes(h.to)); } }
  for (const a of appts) if (a.time) { startMin = Math.min(startMin, toMinutes(a.time)); endMin = Math.max(endMin, toMinutes(a.time) + (a.duration || 30)); }
  if (!Number.isFinite(startMin)) { startMin = 8 * 60; endMin = 18 * 60; }
  startMin = Math.floor(startMin / 60) * 60; endMin = Math.max(startMin + 120, Math.ceil(endMin / 60) * 60);
  SCHED_START = startMin;
  const rows = Math.ceil((endMin - startMin) / SLOT);
  const today = isoToday();
  const nowMin = new Date().getHours() * 60 + new Date().getMinutes();
  const px = (min) => ((min - startMin) / SLOT) * ROW_PX;
  const gutter = Array.from({ length: rows }, (_, i) => { const m = startMin + i * SLOT; return `<div class="g-time" style="height:${ROW_PX}px">${m % 60 === 0 ? fromMinutes(m) : ''}</div>`; }).join('');

  const cols = days.map((day) => {
    const dayAppts = appts.filter((a) => a.date === day);
    const anytime = dayAppts.filter((a) => !a.time);
    const h = hoursOf(day);
    const slots = Array.from({ length: rows }, (_, i) => {
      const m = startMin + i * SLOT;
      const free = h.on && m >= toMinutes(h.from) && m + SLOT <= toMinutes(h.to) && !(h.bFrom && m >= toMinutes(h.bFrom) && m < toMinutes(h.bTo));
      return free ? `<div class="slot" style="height:${ROW_PX}px" data-act="schedSlot" data-date="${day}" data-time="${fromMinutes(m)}"></div>` : `<div class="slot off" style="height:${ROW_PX}px"></div>`; // outside the working hours: shaded, nothing to book
    }).join('');
    const blocks = layoutDay(dayAppts).filter((x) => x.e > startMin && x.s < endMin).map(({ a, s, e, lane, lanes }) => {
      const top = Math.max(0, px(s)), height = Math.max(34, px(Math.min(e, endMin)) - top - 2);
      const who = staffLabel(a), dc = STAFF.dentists.length > 1 && dentistOf(a.dentist_id) ? dentistOf(a.dentist_id).color : '';   // SCH-01b
      return `<div class="appt ${STATUS_CLASS[a.status]} ${dc ? 'has-dc' : ''}" role="button" tabindex="0" data-act="schedOpen" data-id="${a.patient_id}" data-aid="${a.id}" data-dur="${a.duration || 30}" data-date="${a.date}" data-t0="${esc(a.time || '')}" style="top:${top}px;height:${height}px;--h:${height}px;left:calc(${(lane / lanes) * 100}% + 2px);width:calc(${100 / lanes}% - 4px)${dc ? `;--dc:${esc(dc)}` : ''}"
        title="${esc(a.name)} (${esc(t('idLabel', a.patient_id))}) · ${esc(a.time)} · ${esc(t('st_' + a.status))} · ${esc(visitReason(a))}${a.has_alert ? ' · ⚠ ' + esc(a.alerts.map(alertText).join(' · ')) : ''}">${apptTools(a)}<b>${esc(a.time)}</b> ${esc(a.name)}${idTag(a.patient_id)}${alertBadge(a.alerts)}${who ? `<small class="appt-staff">${esc(who)}</small>` : ''}${height > 44 && a.reason ? `<small>${esc(visitReason(a))}</small>` : ''}</div>`;
    }).join('');
    const nowLine = day === today && nowMin >= startMin && nowMin <= endMin ? `<div class="now-line" style="top:${px(nowMin)}px"><i></i></div>` : '';
    return `<div class="day-col ${day === today ? 'today' : ''} ${h.on ? '' : 'closed'}" data-day="${day}">
      <div class="day-head">${!h.on ? `<span class="closed-tag">${t('schedClosed')}</span>` : ''}${days.length > 1 ? `<b>${esc(weekdayName(day))}</b><span>${esc(parseISO(day).toLocaleDateString(loc(), { day: 'numeric', month: 'short' }))}</span>` : `<b>${esc(weekdayName(day, 'long'))}</b>`}</div>
      <div class="any-strip">${anytime.map((a) => `<div class="appt any ${STATUS_CLASS[a.status]}" role="button" tabindex="0" data-act="schedOpen" data-id="${a.patient_id}"><small>${t('schedAnyTime')}</small> ${esc(a.name)}${idTag(a.patient_id)}${alertBadge(a.alerts)}${apptTools(a)}</div>`).join('')}</div>
      <div class="day-body" style="height:${rows * ROW_PX}px">${slots}${blocks}${nowLine}</div></div>`;
  }).join('');
  return `<div class="sched ${days.length > 1 ? 'week' : 'day'}"><div class="gutter"><div class="day-head"></div><div class="any-strip"></div><div class="gutter-body">${gutter}</div></div>${cols}</div>`;
}

function schedTitle() {
  const { days, month } = schedRange();
  const f = (d, o) => parseISO(d).toLocaleDateString(loc(), o);
  if (month) return f(`${month}-01`, { month: 'long', year: 'numeric' });
  return days.length === 1 ? f(days[0], { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
    : `${f(days[0], { day: 'numeric', month: 'short' })} – ${f(days[6], { day: 'numeric', month: 'short', year: 'numeric' })}`;
}

async function renderSchedule(animate) {
  if (!S.sched.date) S.sched.date = isoToday();
  const { from, to } = schedRange();
  const [all, hours, waiting, staff] = await Promise.all([api.listAppointmentsRange(from, to), api.workingHours(), api.listWaitlist().catch(() => []), api.listStaff().catch(() => STAFF)]);
  STAFF = staff;
  // SCH-01b: one dentist's visits only, when chosen (a visit without a dentist is the first dentist's)
  if (S.sched.dentist && !STAFF.dentists.some((d) => d.id === S.sched.dentist)) S.sched.dentist = 0;
  const appts = S.sched.dentist ? all.filter((a) => (dentistOf(a.dentist_id) || {}).id === S.sched.dentist) : all;
  const wlCount = waiting.length;   // SCH-06
  SCHED_HOURS = hours;
  const html = `
    <header class="page-head sched-head"><div><h1>${t('schedTitle')}</h1><p class="sub" id="sched-title">${esc(schedTitle())}</p></div>
      <div class="sched-tools">
        <div class="seg three">${['day', 'week', 'month'].map((v) => `<button class="${S.sched.view === v ? 'on' : ''}" data-act="schedView" data-v="${v}">${t({ day: 'schedDay', week: 'schedWeek', month: 'schedMonth' }[v])}</button>`).join('')}</div>
        <button class="btn ghost small" data-act="schedNav" data-d="-1" aria-label="${esc(t('schedPrev'))}">${icon('left', 'flip')}</button>
        <button class="btn ghost small" data-act="schedNav" data-d="0">${t('today')}</button>
        <button class="btn ghost small" data-act="schedNav" data-d="1" aria-label="${esc(t('schedNext'))}">${icon('right', 'flip')}</button>
        <input type="date" class="sched-jump" data-chg="schedJump" value="${esc(S.sched.date)}" aria-label="${esc(t('schedGoTo'))}" title="${esc(t('schedGoTo'))}">
        ${STAFF.dentists.length > 1 ? `<select class="sched-dentist" data-chg="schedDentist" aria-label="${esc(t('apptDentist'))}"><option value="">${t('allDentists')}</option>${STAFF.dentists.map((d) => `<option value="${d.id}" ${S.sched.dentist === d.id ? 'selected' : ''}>${esc(d.name)}</option>`).join('')}</select>` : ''}
        <button class="btn ghost small" data-act="wlOpen">${icon('users')}${t('wlTitle')}${wlCount ? ` <span class="nav-count">${wlCount}</span>` : ''}</button>
        <button class="btn small" data-act="schedNew">${icon('plus')}${t('newAppt')}</button>
      </div></header>
    <div class="status-counts" id="sched-counts">${statusCountsHtml(appts)}</div>
    <div class="card sched-card" id="sched-card" tabindex="0" aria-label="${esc(t('navSchedule'))}">${scheduleHtml(appts)}</div>`;
  if (S.page === 'schedule') {
    setView(html, animate);
    wireApptDrag($('#sched-card'));
    // scroll the grid so the working day (or the current time) is in view
    const card = $('#sched-card');
    const target = schedRange().days.includes(isoToday()) ? Math.max(0, (new Date().getHours() * 60 - SCHED_START - 60) / SLOT * ROW_PX) : 0;
    if (animate && S.sched.view !== 'month') card.scrollTop = target;
  }
}

// SCH-14: one visit or a repeated one, for a patient or for somebody new (made with the visit); the dates that did not fit are said.
// WEB-37: the booking is made while the window is open, so a refused time keeps the patient, time and reason that were typed
async function saveBooking(r) {
  const visit = { ...r.extra, every: r.every || 'none', count: r.every && r.every !== 'none' ? r.count : 1 };
  let res;
  if (r.patient.new) {
    res = await api.bookNewPatient({ name: r.patient.name, phone: r.patient.phone, ...visit });   // (a phone that belongs to another patient is refused: pick them from the list)
  } else res = await api.addAppointmentSeries({ patient_id: r.patient.id, ...visit });
  if (!res.booked.length) throw new Error(res.refused[0].error);
  return res;
}
// a new appointment, for a patient chosen in the window (the schedule's button, an empty slot)
async function bookVisit(appt) {
  let res = null;
  await askAppointment(appt, { withPatient: true, save: async (r) => { res = await saveBooking(r); } });
  if (!res) return;
  toast(res.booked.length === 1 ? t('apptAdded') : t('seriesBooked', res.booked.length));
  if (res.refused.length) toast(t('seriesRefused', res.refused.map((x) => `${fmtDate(x.date)} (${errorText(new Error(x.error))})`).join(' · ')), true);
  await renderSchedule(false);
}

// moves the date by a day or a week, or back to today
function schedMove(d) {
  if (d === 0) S.sched.date = isoToday();
  else if (S.sched.view === 'month') { const [y, m] = (S.sched.date || isoToday()).split('-').map(Number); S.sched.date = toISO(new Date(y, m - 1 + d, 1)); }
  else S.sched.date = addDays(S.sched.date || isoToday(), d * (S.sched.view === 'week' ? 7 : 1));
  renderSchedule(false);
}

// Moves a visit to another state, then redraws the page that is open (schedule, dashboard or the patient's follow-up).
async function setApptStatus(id, status) {
  await api.setAppointmentStatus(id, status);
  toast(t('apptStatusDone', t('st_' + status)));
  if (status === 'cancelled' || status === 'no_show') offerFreedTime(id);   // SCH-06: who on the waiting list fits the freed time
  if (S.page === 'schedule') await renderSchedule(false);
  else if (S.page === 'dashboard') await renderDashboard(false);
  else if (S.page === 'stat') await renderStat(false);
  else if (S.page === 'patient') await refresh();
}

// all states of one visit as buttons; the current one is marked
function askApptStatus(el) {
  const cur = el.dataset.status;
  return modal(`<p><b>${esc(el.dataset.name)}</b>${el.dataset.time ? ` · ${esc(el.dataset.time)}` : ''}</p>
    <div class="status-opts">${APPT_ALL.map((s) => `<button type="button" class="opt ${s === cur ? 'on' : ''}" data-st="${s}" style="--c:var(--blue)"><span>${t('stBtn_' + s)}</span></button>`).join('')}</div>
    <div class="modal-actions"><button class="btn ghost" data-v="open">${t('openPatient')}</button><button class="btn ghost" data-v="0">${t('cancel')}</button></div>`,
  (e, o, close) => {
    const st = e.target.closest('[data-st]'); if (st) return close({ status: st.dataset.st });
    const b = e.target.closest('[data-v]'); if (b) close(b.dataset.v === 'open' ? { open: true } : null);
  });
}

// SCH-12: drag a visit to another time or day. It snaps to 15 minutes; the database decides (a closed day or a missing time is refused and the
// visit goes back where it was). A short press without moving still opens the patient.
// WEB-16: with a finger the visit is lifted by holding it for a moment first, so a quick swipe over the visits still scrolls the schedule.
const SNAP = 15, HOLD_MS = 450;
function wireApptDrag(card) {
  if (!card) return;
  let drag = null;
  const drop = () => { if (drag) { clearTimeout(drag.timer); drag.el.classList.remove('held'); } drag = null; };
  card.addEventListener('pointerdown', (e) => {
    const el = e.target.closest('.appt[data-aid]');
    if (!el || e.button !== 0 || e.target.closest('.appt-tools')) return;
    const r = el.getBoundingClientRect();
    drag = { el, aid: Number(el.dataset.aid), x0: e.clientX, y0: e.clientY, dy: e.clientY - r.top, moved: false, pid: e.pointerId, touch: e.pointerType === 'touch' || e.pointerType === 'pen', held: false };
    if (drag.touch) { const d = drag; d.timer = setTimeout(() => { if (drag === d) { d.held = true; el.classList.add('held'); } }, HOLD_MS); }
  });
  // once held, the finger moves the visit and not the page
  card.addEventListener('touchmove', (e) => { if (drag && drag.held && e.cancelable) e.preventDefault(); }, { passive: false });
  card.addEventListener('contextmenu', (e) => { if (drag && drag.touch) e.preventDefault(); });
  card.addEventListener('pointermove', (e) => {
    if (!drag) return;
    if (drag.touch && !drag.held) { if (Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0) >= 10) drop(); return; }   // a swipe: the page scrolls
    if (!drag.moved && Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0) < 6) return;
    if (!drag.moved) { drag.moved = true; drag.el.classList.add('dragging'); card.classList.add('drag-on'); try { card.setPointerCapture(drag.pid); } catch { /* none */ } }
    const col = document.elementsFromPoint(e.clientX, e.clientY).map((x) => x.closest && x.closest('.day-col')).find(Boolean);
    card.querySelectorAll('.day-col.drop').forEach((c) => c.classList.toggle('drop', c === col));
    if (col) col.classList.add('drop');
    const target = col && dropTime(col, e.clientY - drag.dy);
    drag.target = target ? { date: col.dataset.day, time: target } : null;
    drag.el.style.transform = `translate(${e.clientX - drag.x0}px, ${e.clientY - drag.y0}px)`;
    drag.el.dataset.drop = target || '';
  });
  const end = async (e) => {
    if (!drag) return;
    const d = drag; drop();
    card.classList.remove('drag-on'); card.querySelectorAll('.day-col.drop').forEach((c) => c.classList.remove('drop'));
    if (!d.moved) return;
    if (e && e.type === 'pointercancel') { renderSchedule(false); return; }   // the browser took the gesture over: the visit stays where it was
    d.el.addEventListener('click', (ev) => ev.stopPropagation(), { capture: true, once: true });   // the drop is not also a click that opens the patient
    if (!d.target) { renderSchedule(false); return; }
    const from = { date: d.el.dataset.date, time: d.el.dataset.t0 };
    try {
      await api.updateAppointment(d.aid, d.target);
      // an accidental drag is put back with one click
      toastAction(t('apptMoved', fmtDate(d.target.date), d.target.time), t('undoBtn'), () => run(async () => { await api.updateAppointment(d.aid, from); await renderSchedule(false); }));
    } catch (x) { toast(errorText(x), true); }
    renderSchedule(false);
  };
  card.addEventListener('pointerup', end); card.addEventListener('pointercancel', end);
}
// the time under a point of a day column, snapped to 15 minutes, inside the grid
function dropTime(col, clientTop) {
  const body = col.querySelector('.day-body'); if (!body) return null;
  const r = body.getBoundingClientRect(), y = clientTop - r.top;
  if (y < -ROW_PX / 2 || y > r.height) return null;
  const min = SCHED_START + Math.max(0, Math.round((y / ROW_PX) * SLOT / SNAP) * SNAP);
  return fromMinutes(min);
}

register({
  apptNext: (el) => run(async () => { await setApptStatus(num(el), APPT_NEXT[el.dataset.status]); }),
  apptMenu: (el) => run(async () => {
    const r = await askApptStatus(el);
    if (!r) return;
    if (r.open) return openPatient(Number(el.dataset.pid), 'followup');
    if (r.status !== el.dataset.status) await setApptStatus(num(el), r.status);
  }),
  schedView: (el) => { S.sched.view = el.dataset.v; renderSchedule(false); },
  schedNav: (el) => schedMove(Number(el.dataset.d)),
  schedDay: (el) => { S.sched = { view: 'day', date: el.dataset.date }; renderSchedule(false); },   // SCH-14: a day of the month
  schedOpen: (el) => openPatient(num(el), 'followup'),
  schedNew: () => run(() => bookVisit({ date: S.sched.date || isoToday() })),
  // an empty slot: new appointment with that day and time filled in
  schedSlot: (el) => run(() => bookVisit({ date: el.dataset.date, time: el.dataset.time })),
}, {
  schedJump: (el) => { if (/^\d{4}-\d{2}-\d{2}$/.test(el.value)) { S.sched.date = el.value; renderSchedule(false); } },
  schedDentist: (el) => { S.sched.dentist = Number(el.value) || 0; renderSchedule(false); },
});
