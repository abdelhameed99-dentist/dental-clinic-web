'use strict';

// ---------- TSK-01: the Tasks page: everything to do today, in one place ----------
// What is shown for a day: the calls to make, the lab work to follow up, and the tasks people wrote (for a person, or for anyone).
// Each can be ticked as done or put off; a task can also be edited by whoever made it, and by the doctor.
const TK = { filter: 'mine', people: [], open: [], done: [], dash: null };
const taskMine = (x) => x.assigned_to === null || x.assigned_to === undefined || (ME && x.assigned_to === ME.id);
const taskShown = (x) => (TK.filter === 'all' ? true : TK.filter === 'mine' ? taskMine(x) : x.assigned_to === Number(TK.filter));
const taskDayLabel = (d) => { const n = Math.round((parseISO(d) - parseISO(isoToday())) / 86400000); return n === 0 ? t('today') : n === 1 ? t('tomorrow') : fmtDate(d); };

// a short name for a chip or a greeting: the first name, kept with its title ("Dr. Abdelhameed", never only "Dr.")
function shortName(full) {
  const w = String(full || '').trim().split(/\s+/);
  let n = /^((dr|mr|mrs|ms|prof|eng)\.?|د\.?|أ\.|م\.|دكتور|دكتورة|الدكتور|الدكتورة)$/i.test(w[0]) ? 2 : 1;
  if (/^(abd|abdel|abdul|abu|عبد|أبو|ابو)$/i.test(w[n - 1] || '')) n++;   // two-word names (Abd El..., عبد الحميد)
  return w.slice(0, n).join(' ');
}

// who a task is for: their picture and first name, or "Anyone"
const taskWho = (x) => (x.assigned_to ? `<span class="t-who" title="${esc(x.assignee_name || '')}">${userAvatar({ name: x.assignee_name || '?', avatar: x.assignee_avatar })}<small>${esc(shortName(x.assignee_name))}</small></span>` : `<span class="t-who anyone"><small>${t('taskAnyone')}</small></span>`);

// WEB-31: an "Order ..." task the program wrote (db/material-usage.js) keeps the supply's unit as its stored word ("باقي 2 g فقط"); shown with the unit's own name
const taskNote = (x) => String(x.note || '').replace(/(باقي [\d.]+ )(piece|g|ml|syringe|box|pack|tube|capsule)( فقط)/, (m, a, unit, b) => a + t('unit_' + unit) + b);

function taskRow(x, { noPatient = false } = {}) {
  const done = x.status === 'done', late = !done && x.due_date < isoToday();
  const sub = [x.patient_name && !noPatient ? esc(x.patient_name) : '', x.note ? esc(taskNote(x)) : ''].filter(Boolean).join(' · ');
  return `<div class="trow ${done ? 'done' : ''}">
    <button class="tick ${done ? 'on' : ''}" data-act="taskToggle" data-id="${x.id}" aria-label="${esc(t(done ? 'taskReopen' : 'taskDone'))}" title="${esc(t(done ? 'taskReopen' : 'taskDone'))}">${icon('tick')}</button>
    <div class="t-main"><b>${esc(x.title)}</b>${sub ? `<small>${sub}</small>` : ''}${x.reschedule_count ? `<small class="muted">${t('taskPutOff', x.reschedule_count)}${x.last_reason ? ' · ' + esc(x.last_reason) : ''}</small>` : ''}</div>
    <div class="t-meta">${late ? `<span class="pill late">${t('overdue')} · ${esc(fmtDayMonth(x.due_date))}</span>` : x.due_date !== isoToday() && !done ? `<span class="muted">${esc(taskDayLabel(x.due_date))}</span>` : ''}${x.due_time ? `<span class="muted">${esc(x.due_time)}</span>` : ''}${taskWho(x)}</div>
    <div class="t-acts">${x.patient_id && !noPatient ? `<button class="act" data-act="openPatient" data-id="${x.patient_id}" title="${esc(x.patient_name || '')}" aria-label="${esc(x.patient_name || '')}">${icon('user')}</button>` : ''}
      ${done ? '' : `<button class="act" data-act="taskPutOff" data-id="${x.id}" title="${esc(t('taskPutOffBtn'))}" aria-label="${esc(t('taskPutOffBtn'))}">${icon('clock')}</button>`}
      <button class="act" data-act="taskEdit" data-id="${x.id}" title="${esc(t('usersEdit'))}" aria-label="${esc(t('usersEdit'))}">${icon('sliders')}</button></div></div>`;
}

// a call to make (the same buttons as on the dashboard)
function taskCallRow(c) {
  const late = c.date < isoToday(), done = c.status === 'done';
  return `<div class="trow ${done ? 'done' : ''}">
    <button class="tick ${done ? 'on' : ''}" data-act="${done ? 'reopenCall' : 'callDone'}" data-id="${c.id}" aria-label="${esc(t(done ? 'reopen' : 'markCallDone'))}" title="${esc(t(done ? 'reopen' : 'markCallDone'))}">${icon('tick')}</button>
    <div class="t-main"><b>${esc(c.name)}${idTag(c.patient_id)}</b><small>${esc(callReason(c))}</small>${c.reschedule_count ? `<small class="muted">${t('rescheduledNote', c.reschedule_count)}${c.last_reason ? ' · ' + esc(callWhy(c.last_reason)) : ''}</small>` : ''}</div>
    <div class="t-meta"><span class="t-tag call">${t('taskTagCall')}</span>${late ? `<span class="pill late">${t('overdue')} · ${esc(fmtDayMonth(c.date))}</span>` : ''}${c.time ? `<span class="muted">${esc(c.time)}</span>` : ''}${c.phone ? phoneLink(c.phone, 'compact') : ''}</div>
    <div class="t-acts"><button class="act" data-act="openPatient" data-id="${c.patient_id}" aria-label="${esc(c.name)}" title="${esc(c.name)}">${icon('user')}</button>${done ? '' : `<button class="act" data-act="callReschedule" data-id="${c.id}" title="${esc(t('reschedule'))}" aria-label="${esc(t('reschedule'))}">${icon('clock')}</button>`}
      ${c.phone ? `<button class="act wa" data-act="callMessage" data-id="${c.id}" data-pid="${c.patient_id}" data-src="${c.source || ''}" title="${esc(t('msgButtonTip'))}" aria-label="${esc(t('msgButtonTip'))}">${icon('send')}</button>` : ''}</div></div>`;
}

// lab work to follow up: sending it, getting it back, fitting it; the button moves it to the next step
const LAB_NEXT = { to_send: 'sent', sent: 'received', received: 'fitted' };
function taskLabRow(o, why) {
  const next = LAB_NEXT[o.status], key = { to_send: 'labStepSent', sent: 'labStepReceived', received: 'labStepFitted' }[o.status];
  return `<div class="trow">
    <button class="tick" data-act="taskLabNext" data-id="${o.id}" data-s="${next}" aria-label="${esc(t(key))}" title="${esc(t(key))}" ${can('lab.manage') ? '' : 'disabled'}>${icon('tick')}</button>
    <div class="t-main"><b>${esc(o.patient_name)}${idTag(o.patient_id)}</b><small>${esc(labTitle(o))}${o.expected_date ? ' · ' + esc(fmtDate(o.expected_date)) : ''}</small></div>
    <div class="t-meta"><span class="t-tag lab">${t('taskTagLab')}</span><span class="pill ${why === 'late' ? 'late' : why === 'ready' ? 'ok' : 'owe'}">${t(why === 'late' ? 'labLateGroup' : why === 'ready' ? 'labReadyGroup' : 'labToSendGroup')}</span></div>
    <div class="t-acts"><button class="act" data-act="openPatientTab" data-id="${o.patient_id}" data-tab="lab" aria-label="${esc(o.patient_name)}" title="${esc(o.patient_name)}">${icon('user')}</button></div></div>`;
}

async function renderTasks(animate) {
  const today = isoToday(), week = addDays(today, 7);
  const [d, open, done, st] = await Promise.all([api.dashboard(), api.listTasks({ status: 'open' }), api.listTasks({ status: 'done', limit: 60 }), api.authState()]);
  TK.people = st.users; TK.open = open; TK.dash = d;
  TK.done = done.filter((x) => x.done_at && new Date(x.done_at).toDateString() === new Date().toDateString());
  DASH = { calls: [...d.callsDue, ...d.callsUpcoming, ...d.callsDoneToday], tomorrow: d.tomorrowAppointments };
  if (S.page !== 'tasks') return;
  const mine = open.filter(taskShown);
  const dueNow = mine.filter((x) => x.due_date <= today);
  const later = mine.filter((x) => x.due_date > today && x.due_date <= week);
  const labRows = [...d.labWork.late.map((o) => [o, 'late']), ...d.labWork.toSend.filter((o) => !o.late).map((o) => [o, 'send']), ...d.labWork.ready.map((o) => [o, 'ready'])];
  const callsNow = [...d.callsDue, ...d.callsDoneToday], callsLater = d.callsUpcoming.filter((c) => c.date <= week);
  const doneMine = TK.done.filter(taskShown);
  const count = dueNow.length + d.callsDue.length + labRows.length;
  const chip = (k, label) => `<button class="choice-btn ${TK.filter === String(k) ? 'on' : ''}" data-act="taskFilter" data-f="${k}">${label}</button>`;
  const section = (title, rows, empty, extra = '') => `<section class="card tcard"><h3>${title}${extra}</h3>${rows.length ? `<div class="tlist">${rows.join('')}</div>` : `<p class="empty">${empty}</p>`}</section>`;
  const todayLong = new Date().toLocaleDateString(loc(), { weekday: 'long', day: 'numeric', month: 'long' });
  setView(`<header class="page-head"><div><h1>${t('tasksTitle')}</h1><p class="sub">${esc(todayLong)} · ${t('tasksCount', count)}</p></div>
      <div class="t-tools"><div class="choice">${chip('mine', t('tasksMine'))}${chip('all', t('tasksAll'))}${TK.people.filter((u) => !ME || u.id !== ME.id).map((u) => chip(u.id, esc(shortName(u.name)))).join('')}</div>
        <button class="btn small" data-act="taskAdd">${icon('plus')}${t('taskAdd')}</button></div></header>
    <form class="t-quick" id="t-quick"><input id="t-quick-in" aria-label="${esc(t('taskQuickHint'))}" placeholder="${esc(t('taskQuickHint'))}" maxlength="200" autocomplete="off"><button class="btn small" type="submit" aria-label="${esc(t('taskAdd'))}" title="${esc(t('taskAdd'))}">${icon('plus')}</button></form>
    ${section(t('tasksToday'), [...dueNow.map(taskRow), ...callsNow.map(taskCallRow)], t('tasksNothing'), dueNow.length + d.callsDue.length ? `<span class="count-pill">${dueNow.length + d.callsDue.length}</span>` : '')}
    ${labRows.length ? section(t('tasksLab'), labRows.map(([o, why]) => taskLabRow(o, why)), '', `<span class="count-pill">${labRows.length}</span>`) : ''}
    ${section(t('tasksUpcoming'), [...later.map(taskRow), ...callsLater.map(taskCallRow)], t('tasksUpcomingNone'))}
    ${doneMine.length ? section(t('tasksDoneToday'), doneMine.map(taskRow), '') : ''}`, animate);
  paintTaskBadge(count);
  const form = $('#t-quick');
  form.addEventListener('submit', (e) => { e.preventDefault(); ACT.taskQuick(); });
}

// the number beside "Tasks" in the side bar
function paintTaskBadge(n) {
  const b = $('#nav-tasks');
  if (!b) return;
  let el = b.querySelector('.nav-count');
  if (!n) { if (el) el.remove(); return; }
  if (!el) { el = document.createElement('span'); el.className = 'nav-count'; b.appendChild(el); }
  el.textContent = n;
}

const taskAfter = async () => { if (S.page === 'tasks') await renderTasks(false); else if (S.page === 'dashboard') await renderDashboard(false); else if (S.page === 'patient') await refresh(); };

// ---- the dialogs
// the days a task is usually put on: today, tomorrow, next week
const taskDays = (target) => `<div class="quick">${[['today', '0d'], ['tomorrow', '1d'], ['q1w', '7d']].map(([k, a]) => `<button type="button" class="chip-btn" data-act="quick" data-for="${target}" data-add="${a}">${t(k)}</button>`).join('')}</div>`;
// add or change a task. `fixedPatient` ({id, name}) is set when it is made from a patient's page (the patient is filled in by itself).
async function askTask(x, fixedPatient) {
  if (!TK.people.length) { try { TK.people = (await api.authState()).users; } catch { /* the list stays empty */ } }
  const isNew = !x;
  let patient = x && x.patient_id ? { id: x.patient_id, name: x.patient_name } : fixedPatient || null;
  const people = (TK.people && TK.people.length ? TK.people : []);
  const forWho = x ? (x.assigned_to === null ? '' : String(x.assigned_to)) : '';
  return modal(
    `<div class="wide-modal-inner"><h3>${t(isNew ? 'taskNew' : 'taskEdit')}</h3>
      <label class="field"><span>${t('taskWhat')}</span><input id="tk-title" maxlength="200" value="${esc(x ? x.title : '')}" autocomplete="off"></label>
      <label class="field"><span>${t('taskNote')}</span><input id="tk-note" maxlength="500" value="${esc(x ? x.note || '' : '')}"></label>
      ${fixedPatient ? `<p class="muted"><b>${t('taskPatient')}:</b> ${esc(fixedPatient.name)}</p>` : `<div class="field"><span>${t('taskPatient')}</span><div class="t-patient"><span id="tk-patient">${patient ? esc(patient.name) : `<span class="muted">${t('taskNoPatient')}</span>`}</span>
        <button type="button" class="btn ghost small" data-pick="1">${t('taskChoosePatient')}</button>${patient ? `<button type="button" class="link" data-clear="1">${t('taskNoPatientBtn')}</button>` : ''}</div></div>`}
      <div class="field"><span>${t('taskFor')}</span>${choiceHtml('tk-for', [['', t('taskAnyone')], ...people.map((u) => [String(u.id), shortName(u.name)])], forWho)}</div>
      <div class="form-row"><label class="field"><span>${t('taskDay')}</span><input id="tk-date" type="date" value="${esc(x ? x.due_date : isoToday())}"></label>
        <label class="field narrow"><span>${t('taskTime')}</span><input id="tk-time" type="time" value="${esc(x ? x.due_time || '' : '')}"></label></div>
      ${taskDays('tk-date')}
      <p class="error-line" id="tk-err" hidden></p>
      <div class="modal-actions">${isNew || !(can('admin.tasks') || (ME && x.created_by === ME.id)) ? '' : `<button class="btn danger-ghost" data-del="1" style="margin-inline-end:auto">${t('taskDelete')}</button>`}<button class="btn ghost" data-v="0">${t('cancel')}</button><button class="btn" data-v="1">${t('save')}</button></div></div>`,
    async (e, o, close) => {
      const ch = e.target.closest('.choice-btn'); if (ch) return setChoice(ch.closest('.choice'), ch.dataset.cv);
      const q = e.target.closest('[data-act="quick"]'); if (q) { $('#tk-date', o).value = dateAfter(q.dataset.add); return; }
      const err = (z) => { const el = $('#tk-err', o); el.textContent = errorText(z); el.hidden = false; };
      if (e.target.closest('[data-pick]')) { const r = await askPatient(t('taskChoosePatient')); if (r) { patient = r.patient; $('#tk-patient', o).textContent = patient.name; } return; }
      if (e.target.closest('[data-clear]')) { patient = null; $('#tk-patient', o).innerHTML = `<span class="muted">${t('taskNoPatient')}</span>`; return; }
      if (e.target.closest('[data-del]')) { try { await api.deleteTask(x.id); close('deleted'); } catch (z) { err(z); } return; }
      const b = e.target.closest('[data-v]'); if (!b) return;
      if (b.dataset.v !== '1') return close(null);
      try {
        const f = { title: val('tk-title'), note: val('tk-note'), assigned_to: val('tk-for') === '' ? null : Number(val('tk-for')), due_date: val('tk-date'), due_time: val('tk-time') };
        if (isNew) await api.addTask({ ...f, patient_id: patient ? patient.id : null }); else await api.updateTask(x.id, f);
        close('saved');
      } catch (z) { err(z); }
    },
    (o) => $('#tk-title', o).focus(),
  );
}

// put a task off to another day, with a reason if you like
function askTaskPutOff(x) {
  const reasons = [['rsBusy', 'Busy / call later'], ['rsWaiting', ''], ['rsOther', '']];
  return modal(
    `<h3>${esc(t('taskPutOffTitle', x.title))}</h3>
     <div class="form-row"><label class="field"><span>${t('taskDay')}</span><input id="po-date" type="date" value="${dateAfter('1d')}"></label>
       <label class="field narrow"><span>${t('taskTime')}</span><input id="po-time" type="time" value="${esc(x.due_time || '')}"></label></div>
     ${taskDays('po-date')}
     <label class="field"><span>${t('taskReason')}</span><input id="po-reason" maxlength="200" placeholder="${esc(t('taskReasonHint'))}"></label>
     <div class="quick">${['rsBusy', 'rsWaiting'].map((k) => `<button type="button" class="chip-btn" data-reason="${k}">${t(k)}</button>`).join('')}</div>
     <p class="error-line" id="po-err" hidden></p>${modalButtons(t('taskPutOffBtn'))}`,
    (e, o, close) => {
      const q = e.target.closest('[data-act="quick"]'); if (q) { $('#po-date', o).value = dateAfter(q.dataset.add); return; }
      const r = e.target.closest('[data-reason]'); if (r) { $('#po-reason', o).value = t(r.dataset.reason); return; }
      const b = e.target.closest('[data-v]'); if (!b) return;
      if (b.dataset.v !== '1') return close(null);
      if (!$('#po-date', o).value) { const el = $('#po-err', o); el.textContent = t('Date is required'); el.hidden = false; return; }
      close({ date: $('#po-date', o).value, time: $('#po-time', o).value, reason: $('#po-reason', o).value });
    },
  );
}

register({
  taskFilter: (el) => { TK.filter = el.dataset.f; renderTasks(false); },
  taskAdd: () => run(async () => { if (await askTask(null)) { toast(t('taskSaved')); await renderTasks(false); } }),
  taskQuick: () => run(async () => {
    const inp = $('#t-quick-in'); const title = inp.value.trim();
    if (!title) return;
    await api.addTask({ title, due_date: isoToday() }); inp.value = ''; toast(t('taskSaved')); await renderTasks(false);
  }),
  taskToggle: (el) => run(async () => {
    const x = [...TK.open, ...TK.done, ...(PT_TASKS || [])].find((r) => r.id === num(el));
    if (x && x.status === 'done') await api.reopenTask(x.id); else await api.completeTask(num(el));
    await taskAfter();
  }),
  taskPutOff: (el) => run(async () => {
    const x = [...TK.open, ...(PT_TASKS || [])].find((r) => r.id === num(el));
    const r = await askTaskPutOff(x);
    if (!r) return;
    await api.rescheduleTask(x.id, r); toast(t('taskPutOffDone')); await taskAfter();
  }),
  taskEdit: (el) => run(async () => {
    const x = [...TK.open, ...TK.done, ...(PT_TASKS || [])].find((r) => r.id === num(el));
    const r = await askTask(x, null);
    if (!r) return;
    if (r === 'deleted') { await taskAfter(); await offerUndo(() => taskAfter()); } else { toast(t('taskSaved')); await taskAfter(); }
  }),
  // a task about this patient, made from the patient's own page: the patient is filled in by itself
  taskAddHere: () => run(async () => { if (await askTask(null, { id: S.pid, name: P.p.name })) { toast(t('taskSaved')); await refresh(); } }),
  taskLabNext: (el) => run(async () => { await api.setLabStatus(num(el), el.dataset.s); toast(t('saved')); await renderTasks(false); }),
});
let PT_TASKS = [];   // the tasks of the open patient (Follow-up tab)
