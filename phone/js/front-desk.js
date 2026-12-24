'use strict';
// PH-17: the front desk on the phone. From the moment a patient is booked until they leave: book a visit, mark arrived, in the chair,
// finished, collect the money. Each one is a request sealed for the computer (the same inbox as the photos) and done there with the
// rights of the account this phone belongs to, under the same rules as on the computer. Over the clinic Wi-Fi the answer comes at once;
// by the internet it comes back in the next copy. Until then the screen shows what was asked, marked as on its way.

const NEXT_STEP = { scheduled: 'arrived', confirmed: 'arrived', arrived: 'in_chair', in_chair: 'completed' };
const DESK_BUSY = ['scheduled', 'confirmed', 'arrived', 'in_chair', 'completed'];
A.desk = [];       // the requests not answered yet: { uuid, type, args, at }
A.answers = {};    // uuid -> { ok, error }

// the status a visit has on this phone: the newest request about it while that is not answered, else what the computer says
function deskStatus(v) {
  const p = A.desk.filter((x) => x.type === 'visit_status' && x.args.id === v.id).pop();
  return p ? p.args.status : v.status;
}
const deskWaiting = (pred) => A.desk.some(pred);
// WEB-38: how many visits today, counted as the computer's dashboard counts them: a finished one stays in the list but is no longer counted
const todayCount = (visits) => visits.filter((v) => v.date === isoToday() && ['scheduled', 'confirmed', 'arrived', 'in_chair'].includes(deskStatus(v))).length;

async function sendAction(type, args, uuid = crypto.randomUUID()) {   // (CLN-11c: the round names its findings' requests itself)
  const name = `in-${uuid}`;
  const record = { v: 1, uuid, device_id: A.pairing.deviceId, type, args, at: new Date().toISOString() };
  await Outbox.queueSealed({ name, uuid, bytes: await Sync.sealAction(A.keys, record), type });
  A.desk.push({ uuid, type, args, at: Date.now() });
  Motion.tap();
  repaintDesk();
  const r = await Outbox.flush().catch(async (e) => { if (e.code === 'revoked') { await eraseEverything(); A.screen = 'login'; A.notice = t('m_wasDisconnected'); render(); } return null; });
  if (!r) return;
  settleDesk();
  if (r.actRefused && r.actRefused.length) toast(deskWhy(r.actRefused[0]), true);
  else if (!r.done && !r.sent) toast(t('m_deskQueued'));
  if (r.done || r.sent) watchArrival();   // the computer's new copy shows it: ask for it soon
}
const deskWhy = (code) => (code && STR[code] ? t(code) : code === 'notAllowed' ? t('m_deskNotAllowed') : code === 'phoneNoAccount' ? t('m_deskRepair') : t('m_deskRefused'));

// answers that came back (at once over Wi-Fi, or in the copy): an answered request leaves the list; a refused one says why once
function settleDesk(paint = true) {
  for (const a of (A.agenda && A.agenda.answers) || []) if (!A.answers[a.uuid]) A.answers[a.uuid] = { ok: a.ok, error: a.error };
  const left = [];
  for (const x of A.desk) {
    const a = A.answers[x.uuid];
    if (!a) { left.push(x); continue; }
    if (!a.ok && !x.told) toast(deskWhy(a.error), true);
    // an accepted request stays until the copy that shows it has arrived (so the screen never jumps back to the old status)
    if (a.ok && !x.seen) { x.seen = Date.now(); left.push(x); continue; }
    if (a.ok && Date.now() - x.seen < (['chat_reply', 'dx_add', 'cat_add', 'cat_hide'].includes(x.type) ? 120000 : 1500) && !copyShows(x)) left.push(x);   // COM-01b: an answer stays on screen until the copy has it
  }
  A.desk = left;
  if (typeof DxRound !== 'undefined' && DxRound.isOpen) DxRound.repaint();   // CLN-12: the round's list follows what the clinic has done
  if (paint) repaintDesk();
}
const copyShows = (x) => {
  if (x.type === 'visit_status') { const v = A.agenda.visits.find((y) => y.id === x.args.id); return !v || v.status === x.args.status; }
  if (x.type === 'dx_add') return !(A.pid === x.args.patient_id && A.pdata) || A.pdata.diagnoses.some((d) => String(d.tooth) === String(x.args.tooth) && d.catalog_id === x.args.catalog_id);   // CLN-11b
  const cat = (A.agenda && A.agenda.catalog) || [];   // CLN-12: the list of findings
  if (x.type === 'cat_add') return cat.some((c) => c.kind === 'finding' && !c.deleted && (c.name_en === x.args.name_en || c.name_ar === x.args.name_ar));
  if (x.type === 'cat_hide') return !cat.some((c) => c.id === x.args.id && !c.deleted);
  if (x.type === 'chat_reply') { const c = (A.agenda.chats || []).find((y) => y.key === x.args.key); return !c || c.messages.some((m) => m.dir === 'out' && m.text === x.args.text && new Date(m.at).getTime() >= x.at - 60000); }
  return true;
};

// ---- the visit card on Today: who, when, where they are, and the next step in one tap
function deskVisit(v, kinds) {
  const st = deskStatus(v), waiting = v.asked || deskWaiting((x) => x.type === 'visit_status' && x.args.id === v.id);
  const next = NEXT_STEP[st], isToday = v.date === isoToday();
  const e = indexById().get(v.patient_id) || {};
  const owes = e.remaining > 0 ? pill('owe', t('m_balance', money(e.remaining))) : '';
  return `<div class="desk-card st-${st}" data-visit="${v.id}">
    <button class="item" data-act="openPatient" data-id="${v.patient_id}">${avatar(v.name)}
      <span class="item-main"><b><span class="nm">${esc(v.name)}</span>${kinds && kinds.length ? alertDot(kinds) : ''}</b><small>${esc([v.time, v.reason].filter(Boolean).join(' · '))}</small></span>
      <span class="item-right">${pill('st-' + st, t('st_' + st))}${waiting ? `<span class="desk-wait" title="${esc(t('m_deskOnItsWay'))}">${icon('clock')}</span>` : ''}${owes}</span></button>
    ${isToday && !v.asked ? `<div class="desk-acts">
      ${next ? `<button class="btn small desk-next" data-act="deskStep" data-id="${v.id}" data-st="${next}">${icon(next === 'completed' ? 'check' : 'tick')}${t('m_desk_' + next)}</button>` : ''}
      ${mayDo('payment.add') ? `<button class="btn small ghost" data-act="deskPay" data-pid="${v.patient_id}">${icon('dollar')}${t('m_deskCollect')}</button>` : ''}
      <button class="icon-btn" data-act="deskMore" data-id="${v.id}" aria-label="${esc(t('m_deskMore'))}">${icon('more')}</button></div>` : ''}
  </div>`;
}
function repaintDesk() {
  if (A.screen === 'chat') { const ta = document.getElementById('chat-text'); if (!(ta && document.activeElement === ta)) render(); return; }   // COM-01b
  if (A.screen === 'today') { const y = window.scrollY; render(); window.scrollTo(0, y); }
}

ACT.deskStep = (el) => sendAction('visit_status', { id: Number(el.dataset.id), status: el.dataset.st });
ACT.deskMore = (el) => {
  const id = Number(el.dataset.id), v = A.agenda.visits.find((x) => x.id === id); if (!v) return;
  const st = deskStatus(v);
  const opts = ['scheduled', 'confirmed', 'arrived', 'in_chair', 'completed', 'no_show', 'cancelled'].filter((s) => s !== st);
  openSheet(`<h3>${esc(v.name)} · ${esc(v.time || '')}</h3><p class="muted">${t('m_deskNow', t('st_' + st))}</p>
    <div class="group">${opts.map((s) => `<button class="g-row" data-st="${s}"><span class="g-txt">${t('stBtn_' + s)}</span>${icon('right', 'flip g-chev')}</button>`).join('')}
      <button class="g-row" data-move="1"><span class="g-ic">${icon('calendar')}</span><span class="g-txt">${t('m_deskMove')}</span>${icon('right', 'flip g-chev')}</button></div>
    <div class="sheet-actions"><button class="btn ghost" data-sheet="close">${t('m_cancel')}</button></div>`, {
    onClick: (e) => {
      const b = e.target.closest('[data-st]');
      if (b) { closeSheet(); return sendAction('visit_status', { id, status: b.dataset.st }); }
      if (e.target.closest('[data-move]')) { closeSheet(); return openBooking({ pid: v.patient_id, name: v.name, moveId: id, duration: v.duration || 30 }); }
    },
  });
};

// WEB-24: the website's phone app does a request at once and knows the answer, so "saved" is said only when it was (its refusal is already
// on the screen); everywhere else the request is on its way to the computer and is said at once, as before
function sayDone(sent, message) {
  if (A.pairing && A.pairing.sheet) sent.then((r) => { if (r && r.ok) toast(message); });
  else toast(message);
}

// ---- money collected: the amount on a number pad (no keyboard), how it was paid
ACT.deskPay = (el) => {
  const pid = Number(el.dataset.pid), e = indexById().get(pid) || {};
  let amount = '', method = 'cash';
  const show = () => { const a = $('#pay-amt'); if (a) a.textContent = amount ? money(Number(amount)) : money(0); const s = $('#pay-send'); if (s) s.disabled = !(Number(amount) > 0); };
  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', 'del'];
  openSheet(`<h3>${t('m_deskCollectFor', esc(e.name || ''))}</h3>
    ${e.remaining > 0 ? `<p class="muted">${t('m_balance', money(e.remaining))} <button class="link" data-fill="${e.remaining}">${t('m_deskFillAll')}</button></p>` : ''}
    <div class="pay-amt" id="pay-amt">${money(0)}</div>
    <div class="pay-pad" dir="ltr">${keys.map((k) => `<button class="pad-key" data-k="${k}">${k === 'del' ? icon('backspace') : k}</button>`).join('')}</div>
    ${segHtml('paymethod', [['cash', 'cash'], ['card', 'card'], ['transfer', 'transfer']], method, 'payMethod', 'm')}
    <div class="sheet-actions"><button class="btn ghost" data-sheet="close">${t('m_cancel')}</button><button class="btn" id="pay-send" data-send="1" disabled>${icon('check')}${t('m_deskCollect')}</button></div>`, {
    onClick: (ev) => {
      const k = ev.target.closest('[data-k]');
      if (k) {
        Motion.tap();
        if (k.dataset.k === 'del') amount = amount.slice(0, -1);
        else if (k.dataset.k === '.') { if (!amount.includes('.')) amount = (amount || '0') + '.'; }
        else if (amount.replace('.', '').length < 8 && !/\.\d\d$/.test(amount)) amount = (amount === '0' ? '' : amount) + k.dataset.k;
        return show();
      }
      const f = ev.target.closest('[data-fill]'); if (f) { amount = String(f.dataset.fill); return show(); }
      const m = ev.target.closest('[data-act="payMethod"]');
      if (m) { method = m.dataset.m; $$('[data-act="payMethod"]').forEach((b) => b.classList.toggle('on', b === m)); const sg = m.closest('[data-seg]'); if (sg) { sg.dataset.i = String([...sg.children].indexOf(m)); segSettle(); } return; }
      if (ev.target.closest('[data-send]') && Number(amount) > 0) { closeSheet(); sayDone(sendAction('payment', { patient_id: pid, amount: Number(amount), method }), t('m_deskPaySent', money(Number(amount)))); }
    },
  });
};

// ---- a visit booked (or moved): a day that is open, then a time that is free for the length chosen
const DURS = [15, 30, 45, 60];
function workDay(date) {
  let w = []; try { w = JSON.parse(A.clinic.work_hours || '[]'); } catch { w = []; }
  const [y, m, d] = date.split('-').map(Number);
  return w[new Date(y, m - 1, d).getDay()] || { on: true, from: '08:00', to: '22:00' };
}
const mins = (s) => { const [h, m] = s.split(':').map(Number); return h * 60 + m; };
const hhmm = (n) => `${String(Math.floor(n / 60)).padStart(2, '0')}:${String(n % 60).padStart(2, '0')}`;
// WEB-31 (SCH-05): the clinic's booking rules as they came in the copy, read as db/booking-rules.js reads them (a copy made before has none
// of them, so nothing is left out). Whatever books the visit checks them again.
function bookingRules() {
  const c = A.clinic || {}, time = /^([01]?\d|2[0-3]):[0-5]\d$/;
  const int = (v, lo, hi, d) => { const n = Math.round(Number(v)); return Number.isFinite(n) && n >= lo && n <= hi ? n : d; };
  const len = int(c.book_emergency_len, 10, 120, 30), until = String(c.book_emergency_until || '').trim();
  return { buffer: int(c.book_buffer, 0, 120, 0), maxNew: int(c.book_max_new, 0, 100, 0), until: time.test(until) ? mins(until) : null,
    emergency: String(c.book_emergency || '').split(/[\s,;]+/).filter((x) => time.test(x)).map((x) => [mins(x), mins(x) + len]) };
}
const stillOn = (status) => status !== 'cancelled' && status !== 'no_show';
// the daily limit of new patients needs the visits of this patient and of everyone booked on those days: {patient id -> their visits}
async function visitHistory(pid, days, skipId) {
  const out = new Map();
  if (!bookingRules().maxNew || !pid) return out;
  const ids = new Set([pid]);
  for (const v of A.agenda.visits) if (days.includes(v.date) && v.id !== skipId) ids.add(v.patient_id);
  for (const x of A.desk) if (x.type === 'book' && days.includes(x.args.date)) ids.add(x.args.patient_id);
  for (const id of ids) { const b = A.copy && (await A.copy.patient(id).catch(() => null)); out.set(id, (b && b.appts) || []); }
  return out;
}
// true: `pid` would be one new patient too many on `date` (a new patient: no visit on an earlier day)
function newPatientsFull(date, pid, history, skipId) {
  const { maxNew } = bookingRules();
  if (!maxNew || !history || !history.has(pid)) return false;
  const booked = A.desk.filter((x) => x.type === 'book');
  const isNew = (p) => !(history.get(p) || []).some((a) => a.date < date && a.id !== skipId && stillOn(deskStatus(a))) && !booked.some((x) => x.args.patient_id === p && x.args.date < date);
  if (!isNew(pid)) return false;
  const others = new Set([...A.agenda.visits.filter((v) => v.date === date && v.id !== skipId && stillOn(deskStatus(v))).map((v) => v.patient_id),
    ...booked.filter((x) => x.args.date === date).map((x) => x.args.patient_id)]);
  others.delete(pid);
  return [...others].filter(isNew).length >= maxNew;
}
// WEB-39: the days and hours of the dentist a phone's visit is held to, as db/staff.js checkDentistTime reads them: null on a day they do not
// work, else the times they narrow the clinic's day `w` to (a copy made before has none of them: the clinic's day)
function dentistDay(date, w) {
  const d = (A.clinic || {}).booking_dentist, day = { from: mins(w.from), to: mins(w.to) };
  if (!d) return day;
  const [y, m, n] = date.split('-').map(Number);
  if (d.days && !d.days.includes(new Date(y, m - 1, n).getDay())) return null;
  return d.from && d.to ? { from: Math.max(day.from, mins(d.from)), to: Math.min(day.to, mins(d.to)) } : day;
}
function freeTimes(date, dur, skipId, pid, history) {
  const w = workDay(date); if (!w.on || newPatientsFull(date, pid, history, skipId)) return [];
  const dent = dentistDay(date, w); if (!dent) return [];
  const rules = bookingRules();
  const visits = A.agenda.visits.filter((v) => v.date === date && v.time && v.id !== skipId && DESK_BUSY.includes(deskStatus(v))).map((v) => [mins(v.time), mins(v.time) + (v.duration || 30)]);
  for (const x of A.desk) if (x.type === 'book' && x.args.date === date) visits.push([mins(x.args.time), mins(x.args.time) + (x.args.duration || 30)]);
  const busy = visits.map(([a, b]) => [a - rules.buffer, b + rules.buffer]);   // the gap between visits (not around the break)
  if (w.bFrom && w.bTo) busy.push([mins(w.bFrom), mins(w.bTo)]);
  const now = new Date(), today = isoToday(), clock = now.getHours() * 60 + now.getMinutes(), nowMin = date === today ? clock : -1;
  // the emergency slots are kept until the time set, on that day (all day with none set)
  if (rules.until === null || date > today || (date === today && clock < rules.until)) busy.push(...rules.emergency);
  const out = [];
  for (let s = mins(w.from); s + dur <= dent.to; s += 15) if (s >= dent.from && s >= nowMin && !busy.some(([a, b]) => s < b && s + dur > a)) out.push(hhmm(s));
  return out;
}
function openBooking({ pid, name, moveId = null, duration = 30 }) {
  const days = []; for (let i = 0, d = isoToday(); days.length < 7 && i < 30; i++, d = addDays(d, 1)) if (workDay(d).on) days.push(d);
  let day = days[0], dur = duration, time = '', history = null;
  const paint = () => {
    if (!history) return;   // (the times come once the visits the rules look at are read)
    const times = day ? freeTimes(day, dur, moveId, pid, history) : [];
    if (!times.includes(time)) time = '';
    $('#bk-days').innerHTML = days.map((d) => `<button class="chip-day ${d === day ? 'on' : ''}" data-day="${d}">${esc(dayLabel(d))}</button>`).join('');
    $('#bk-times').innerHTML = times.length ? times.map((x) => `<button class="tg ${x === time ? 'on' : ''}" data-time="${x}">${x}</button>`).join('') : `<p class="empty" style="grid-column:1/-1">${day && newPatientsFull(day, pid, history, moveId) ? t('No more new patients that day') : t('m_deskNoTimes')}</p>`;
    $('#bk-send').disabled = !time;
  };
  openSheet(`<h3>${t(moveId ? 'm_deskMoveFor' : 'm_deskBookFor', esc(name))}</h3>
    <div class="field"><span>${t('m_deskDay')}</span><div class="chip-days" id="bk-days"></div></div>
    ${moveId ? '' : `<div class="field"><span>${t('m_deskLength')}</span>${segHtml('bkdur', DURS.map((n) => [n, 'm_min' + n]), dur, 'bkDur', 'n')}</div>`}
    <div class="field"><span>${t('m_deskTime')}</span><div class="bk-times" id="bk-times"></div></div>
    ${moveId ? '' : `<label class="field"><span>${t('m_deskReason')}</span><input id="bk-reason" maxlength="120" autocomplete="off"></label>`}
    <div class="sheet-actions"><button class="btn ghost" data-sheet="close">${t('m_cancel')}</button><button class="btn" id="bk-send" data-send="1" disabled>${icon('calendar')}${t(moveId ? 'm_deskMove' : 'm_deskBook')}</button></div>`, {
    cls: 'tall',
    onClick: (e) => {
      const d = e.target.closest('[data-day]'); if (d) { day = d.dataset.day; return paint(); }
      const tm = e.target.closest('[data-time]'); if (tm) { time = tm.dataset.time; Motion.tap(); return paint(); }
      const du = e.target.closest('[data-act="bkDur"]'); if (du) { dur = Number(du.dataset.n); $$('[data-act="bkDur"]').forEach((b) => b.classList.toggle('on', b === du)); const sg = du.closest('[data-seg]'); if (sg) { sg.dataset.i = String([...sg.children].indexOf(du)); segSettle(); } return paint(); }
      if (e.target.closest('[data-send]') && day && time) {
        const reason = ($('#bk-reason') || {}).value || '';
        closeSheet();
        const sent = moveId ? sendAction('move', { id: moveId, date: day, time }) : sendAction('book', { patient_id: pid, date: day, time, duration: dur, reason });
        sayDone(sent, t('m_deskBookSent', dayLabel(day), time));
      }
    },
  });
  visitHistory(pid, days, moveId).catch(() => new Map()).then((h) => { history = h; if ($('#bk-times')) paint(); });
}
ACT.deskBook = (el) => {
  const pid = Number(el.dataset.pid || 0);
  if (pid) { const e = indexById().get(pid) || {}; return openBooking({ pid, name: e.name || '' }); }
  // from Today: first the patient
  openSheet(`<h3>${t('m_deskBook')}</h3><label class="field"><input id="bk-q" type="search" placeholder="${esc(t('m_photoFindPatient'))}" autocomplete="off"></label><div class="pick-list" id="bk-list">${deskPickHtml('')}</div>`, {
    cls: 'tall',
    onClick: (e) => { const b = e.target.closest('[data-pick]'); if (b) { closeSheet(); openBooking({ pid: Number(b.dataset.pick), name: b.dataset.name }); } },
  });
  const q = $('#bk-q'); let timer;
  q.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(() => { const l = $('#bk-list'); if (l) l.innerHTML = deskPickHtml(q.value); }, 100); });
};
function deskPickHtml(qs) {
  const rows = (String(qs || '').trim() ? Search.find(A.index, qs) : A.index.slice().sort((a, b) => a.name.localeCompare(b.name))).slice(0, 30);
  return rows.map((e) => `<button type="button" class="item" data-pick="${e.id}" data-name="${esc(e.name)}">${avatar(e.name)}<span class="item-main"><b><span class="nm">${esc(e.name)}</span></b><small>${esc(e.phone || '')}</small></span></button>`).join('') || `<p class="empty">${t('m_noMatches')}</p>`;
}

// ---- WEB-23: a new patient, added on the phone with the same small form as the computer (name, phone, birth date or age, address).
// A phone number another patient already has is shown first, and a second press saves anyway (as the computer asks).
const lastDigits = (s) => Search.toEnglishDigits(s).replace(/\D/g, '').slice(-9);
ACT.newPatient = () => {
  let confirmed = false;
  const sameAs = (phone) => { const d = lastDigits(phone); return d.length >= 7 ? A.index.filter((e) => e.ph && lastDigits(e.ph) === d) : []; };
  openSheet(`<h3>${icon('plus')}${t('m_newPatient')}</h3>
    <label class="field"><span>${t('m_npName')}</span><input id="np-name" maxlength="120" autocomplete="off" dir="auto"></label>
    <p class="error-line" id="np-err" hidden>${t('m_npNeedName')}</p>
    <label class="field"><span>${t('m_npPhone')}</span><input id="np-phone" type="tel" inputmode="tel" maxlength="40" autocomplete="off" dir="ltr"></label>
    <div class="np-row"><label class="field"><span>${t('m_npBirthday')}</span><input id="np-birthday" type="date" max="${isoToday()}"></label>
      <label class="field"><span>${t('m_npAge')}</span><input id="np-age" type="number" inputmode="numeric" min="0" max="120" step="1"></label></div>
    <label class="field"><span>${t('m_npAddress')}</span><input id="np-address" maxlength="200" autocomplete="off" dir="auto"></label>
    <p class="warn-line" id="np-same" hidden></p>
    <div class="sheet-actions"><button class="btn ghost" data-sheet="close">${t('m_cancel')}</button><button class="btn" id="np-send" data-send="1">${icon('check')}${t('m_npSave')}</button></div>`, {
    cls: 'tall',
    onClick: async (ev) => {
      if (!ev.target.closest('[data-send]')) return;
      const val = (id) => ($(id) || {}).value || '';
      const name = val('#np-name').trim();
      if (!name) { $('#np-err').textContent = t('m_npNeedName'); $('#np-err').hidden = false; $('#np-name').focus(); return; }
      const phone = val('#np-phone').trim(), same = confirmed ? [] : sameAs(phone);
      if (same.length) {
        confirmed = true;
        const w = $('#np-same'); w.hidden = false; w.textContent = t('m_npSamePhone', same.map((e) => e.name).join(', '));
        $('#np-send').innerHTML = `${icon('check')}${esc(t('m_npSaveAnyway'))}`;
        return;
      }
      const birthday = val('#np-birthday');
      const age = birthday ? '' : val('#np-age');
      if (Number(age) < 0 || Number(age) > 120) { const e = $('#np-err'); e.textContent = t('Age must be from 0 to 120'); e.hidden = false; $('#np-age').focus(); return; }   // WEB-31: said before the form closes, so nothing typed is lost
      const args = { name, phone, birthday, age, address: val('#np-address').trim(), confirmDuplicate: confirmed };
      closeSheet();
      const before = new Set(A.index.map((e) => e.id));
      const r = await sendAction('patient_add', args);
      // done at once (the website's phone app): open the new patient; otherwise it comes with the next copy from the computer
      const added = A.index.filter((e) => !before.has(e.id) && e.name === name).sort((a, b) => b.id - a.id)[0];
      if (added) { toast(t('m_npAdded', name)); openPatient(added.id); } else if (!(A.pairing && A.pairing.sheet) || (r && r.ok)) toast(t('m_npSent', name));
    },
  });
  setTimeout(() => { const n = $('#np-name'); if (n) n.focus(); }, 50);
};
