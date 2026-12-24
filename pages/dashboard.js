'use strict';

// ---------- dashboard ----------
// BIL-03: what came in today by way of paying, and whether the cash drawer was counted and closed
function cashRows(c) {
  if (!c) return [];
  const line = (k, v) => `<div class="cash-line"><span>${t(k)}</span><b>${fmtMoney(v)}</b></div>`;
  const cl = c.closing;
  return [line('cash', c.expected.cash), line('card', c.expected.card), line('transfer', c.expected.transfer),
    cl ? `<div class="cash-closed ${cl.difference ? 'diff' : ''}">${icon('check')}<span>${esc(t('cashClosedBy', cl.closed_by || '—', fmtDateTime(cl.closed_at)))}<br><small>${esc(t('cashCounted', fmtMoney(cl.counted_cash)))}${cl.difference ? ' · ' + esc(t('cashDiff', fmtMoney(cl.difference))) : ''}${cl.note ? ' · ' + esc(cl.note) : ''}</small></span></div>${c.changed ? `<p class="cash-changed">${icon('alert')}${t('cashChanged')}</p>` : ''}` : '',
    `<div class="form-actions"><button class="btn small green" data-act="cashClose">${icon('check')}${t(cl ? 'cashCloseAgain' : 'cashClose')}</button></div>`];
}
function askCashClose(c, save) {
  return modal(`<p>${esc(t('cashCloseTitle', fmtDate(c.date)))}</p><p class="muted">${esc(t('cashExpected', fmtMoney(c.expected.cash)))}</p>
    <label class="field"><span>${t('cashCountedLbl')}</span><input id="m-counted" type="number" min="0" step="any" inputmode="decimal" value="${c.closing ? c.closing.counted_cash : ''}"></label>
    <label class="field"><span>${t('cashNoteLbl')}</span><input id="m-note" maxlength="300" value="${esc(c.closing ? c.closing.note || '' : '')}"></label>
    <p class="muted small-note" id="m-diff"></p>${modalButtons(t('cashClose'))}`, (e, o, close) => {
    const b = e.target.closest('[data-v]');
    if (!b) return;
    if (b.dataset.v !== '1') return close(null);
    submitModal(o, close, { counted_cash: $('#m-counted', o).value, note: $('#m-note', o).value }, save);
  }, (o) => {
    const show = () => { const v = $('#m-counted', o).value; const diff = v === '' ? null : Math.round((Number(v) - c.expected.cash) * 100) / 100; $('#m-diff', o).textContent = diff ? t('cashDiff', fmtMoney(diff)) : ''; };
    $('#m-counted', o).addEventListener('input', show); show();
  });
}

// BAK-01b: on the website the backup is the copy in the clinic's Google account; its state is asked from Google at most every few minutes
let CLOUD_BACKUP = { at: 0, info: null };
async function cloudBackupState() {
  if (!window.api.web || !can('admin.backup')) return null;
  if (Date.now() - CLOUD_BACKUP.at < 3 * 60 * 1000) return CLOUD_BACKUP.info;
  const st = await api.replicaStatus().catch(() => null);
  const info = st && st.on ? await api.cloudBackupInfo().catch(() => null) : null;
  CLOUD_BACKUP = { at: Date.now(), info };
  return info;
}
async function renderDashboard(animate) {
  const [d, openTasks, cashDay, tgChats, , instDue] = await Promise.all([api.dashboard(), api.listTasks({ status: 'open', to: isoToday() }), can('cash.close') ? api.cashDay(isoToday()).catch(() => null) : null, api.tgChats().catch(() => []), loadWaDue(), api.instalmentsDue().catch(() => [])]);
  const waAnswers = await api.waReplies({ open: true }).catch(() => []);   // COM-11b
  // AI-08 + REC-03 (followup.js): who accepted treatment and has not booked, and who has not been seen for six months (only when the panel is shown)
  const fuShown = layoutShown('panels');
  const [fuAccepted, fuLapsed] = await Promise.all([fuShown.includes('accepted') ? api.acceptedNotBooked({ quiet: true }).catch(() => []) : [], fuShown.includes('lapsed') ? api.notSeenFor({ quiet: true }).catch(() => []) : []]);
  FU.accepted = fuAccepted; FU.lapsed = fuLapsed;
  TK.open = openTasks; // TSK-01
  DASH = { calls: [...d.callsDue, ...d.callsUpcoming, ...d.callsDoneToday], tomorrow: d.tomorrowAppointments };
  const hr = new Date().getHours();
  const greet = t(hr < 12 ? 'goodMorning' : hr < 18 ? 'goodAfternoon' : 'goodEvening');
  const todayLong = new Date().toLocaleDateString(loc(), { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  const dayLabel = (iso) => {
    const diff = Math.round((parseISO(iso) - parseISO(isoToday())) / 86400000);
    return diff === 0 ? t('today') : diff === 1 ? t('tomorrow') : fmtDate(iso);
  };

  // one row: a button that opens the patient, plus the phone and action buttons on the side (kept together, so on a narrow list they move under the name as one group)
  const row = (pid, name, sub, right, actions = '', phone = '', openTab = '', alerts = null) => `<div class="item"><button class="item-open" data-act="${openTab ? 'openPatientTab' : 'openPatient'}" data-id="${pid}" ${openTab ? `data-tab="${openTab}"` : ''}>${avatar(name)}
    <span class="item-main"><b>${esc(name)}${idTag(pid)}${alertBadge(alerts)}</b><small>${esc(sub || '')}</small></span><span class="item-right">${right || ''}</span></button>${phone || actions ? `<span class="item-acts">${phone ? phoneLink(phone, 'compact') : ''}${actions}</span>` : ''}</div>`;
  // A panel is { html, weight }: weight is about how tall it is (its rows), so the two columns can be balanced (see masonry)
  // (`wrap` puts the rows in a box of their own, as the full-width today panel needs for its two columns)
  const panel = (cls, ic, title, rows, empty, id = '', wrap = '') => ({ weight: 1.2 + Math.max(rows.length, 0.8) * 1.1,
    html: `<section class="panel ${cls}" ${id ? `data-panel="${id}"` : ''}><h3><span class="ico">${icon(ic)}</span>${title}</h3>${rows.length ? (wrap ? `<div class="${wrap}">${rows.join('')}</div>` : rows.join('')) : `<p class="empty">${empty}</p>`}</section>` });
  // Two columns, each next panel goes under the shorter one: no empty gaps between panels, and the first two stay at the top.
  const masonry = (panels) => {
    const cols = [[], []], height = [0, 0];
    for (const p of panels) { const c = height[0] <= height[1] ? 0 : 1; cols[c].push(p.html); height[c] += p.weight; }
    return `<section class="masonry stagger">${cols.map((c) => `<div class="mcol">${c.join('')}</div>`).join('')}</section>`;
  };
  const stat = (cls, ic, val, label, money, kind) => `<button type="button" class="stat ${cls}" data-act="openStat" data-kind="${kind}" title="${esc(t('statOpen'))}"><div class="stat-icon">${icon(ic)}</div>
    <div class="stat-num" data-count="${val}" ${money ? 'data-money="1"' : ''}>${money ? fmtMoney(val) : fmtNum(val)}</div><div class="stat-label">${label}</div></button>`;
  const act = (cls, ic, a, id, label) => `<button class="act ${cls}" data-act="${a}" data-id="${id}" title="${esc(label)}" aria-label="${esc(label)}">${icon(ic)}</button>`;

  // SCH-03: today's visits show their state and the next step (confirm, arrived, in chair, done)
  const stateActions = (a) => {
    const next = APPT_NEXT[a.status];
    return `${next && next !== 'completed' ? `<button class="act" data-act="apptNext" data-id="${a.id}" data-status="${a.status}" title="${esc(t('stBtn_' + next))}" aria-label="${esc(t('stBtn_' + next))}">${icon('right', 'flip')}</button>` : ''}${act('ok', 'tick', 'apptDone', a.id, t('markApptDone'))}`;
  };
  const apptRow = (a, withDone) => row(a.patient_id, a.name, `${a.time || ''} ${a.reason ? '· ' + visitReason(a) : ''}`.trim() || a.phone,
    withDone ? `<span class="pill st-${a.status}">${t('st_' + a.status)}</span>` : esc(dayLabel(a.date)),
    withDone ? stateActions(a) : '', a.phone, '', a.alerts);
  // every call row, in whatever state: Done (or Reopen) and Reschedule
  const callRow = (c) => {
    const done = c.status === 'done';
    const right = done ? `<span class="pill ok">✓ ${t('callDonePill')}</span>`
      : c.date < isoToday() ? `<span class="pill late">${t('overdue')} · ${esc(fmtDayMonth(c.date))}</span>` : esc(`${dayLabel(c.date)}${c.time ? ' ' + c.time : ''}`);
    const sub = `${callReason(c)}${c.reschedule_count ? ` · ${t('rescheduledNote', c.reschedule_count)}${c.last_reason ? ' · ' + callWhy(c.last_reason) : ''}` : ''}`;
    return row(c.patient_id, c.name, sub, right,
      (done ? act('', 'undo', 'reopenCall', c.id, t('reopen')) : act('ok', 'tick', 'callDone', c.id, t('markCallDone'))) + act('', 'clock', 'callReschedule', c.id, t('reschedule'))
        + (c.phone ? `<button class="act wa" data-act="callMessage" data-id="${c.id}" data-pid="${c.patient_id}" data-src="${c.source || ''}" title="${esc(t('msgButtonTip'))}" aria-label="${esc(t('msgButtonTip'))}">${icon('send')}</button>` : ''), c.phone);
  };
  const reminderRow = (a) => row(a.patient_id, a.name, `${a.time || ''} ${a.reason ? '· ' + visitReason(a) : ''}`.trim() || a.phone, (waPill(a.id) + (a.reminded_at ? `<span class="pill ok">${t('reminded')}</span>` : '')),
    (a.phone ? `<button class="act wa" data-act="remWhatsApp" data-id="${a.id}" title="${esc(t('sendWhatsApp'))}" aria-label="${esc(t('sendWhatsApp'))}">${icon('send')}</button>` : '')
      + (a.reminded_at ? '' : act('ok', 'tick', 'remMark', a.id, t('markReminded'))), a.phone, '', a.alerts);
  const labRows = [
    ...d.labWork.late.map((o) => [o, 'late', t('labLateGroup')]),
    ...d.labWork.toSend.filter((o) => !o.late).map((o) => [o, 'owe', t('labToSendGroup')]),
    ...d.labWork.ready.map((o) => [o, 'ok', t('labReadyGroup')]),
  ].map(([o, cls, label]) => row(o.patient_id, o.patient_name, `${labTitle(o)}${o.expected_date ? ' · ' + fmtDate(o.expected_date) : ''}`, `<span class="pill ${cls}">${label}</span>`, '', o.patient_phone, 'lab'));

  // DR-10: which cards and panels are shown, and in what order, is the doctor's choice (Settings > Customize)
  const statCards = {
    patients: () => stat('s-blue', 'users', d.stats.patients, t('statPatients'), false, 'patients'),
    today: () => stat('s-purple', 'calendar', d.stats.todayCount, t('statToday'), false, 'today'),
    outstanding: () => stat('s-orange', 'dollar', d.stats.outstanding, t('statOutstanding'), true, 'outstanding'),
    collected: () => stat('s-green', 'check', d.stats.collectedThisMonth, t('statCollected'), true, 'collected'),
    lab: () => stat('s-teal', 'tag', d.stats.labOutstanding, t('statLabOutstanding'), true, 'lab'),
  };
  const panelDefs = {
    // TSK-01: the tasks people wrote that are due today or late
    tasks: () => panel('c-blue', 'check', t('tasksPanel'), openTasks.filter(taskMine).slice(0, 8).map((x) => taskRow(x)), t('tasksPanelEmpty'), 'tasks'),
    calls: () => panel('c-orange', 'phone', t('callsDue'), [...d.callsDue, ...d.callsDoneToday].map(callRow), t('noCalls'), 'calls'),
    tomorrow: () => panel('c-green', 'send', t('tomorrowTitle') + waSendAllBtn(), d.tomorrowAppointments.map(reminderRow), t('noTomorrow'), 'tomorrow'),
    lab: () => panel('c-lab', 'tag', t('labPanel'), labRows, t('noLabWork'), 'lab'),
    // INV-01: what is running out, so it can be ordered before it is needed
    materials: () => panel('c-orange', 'box', t('matPanel'), (d.materialsLow || []).map((m) => `<div class="item"><button class="item-open" ${settingsAllowed('materials') ? 'data-act="openSettings" data-tab="materials"' : 'type="button"'}><span class="avatar" style="background:${m.status === 'out' ? 'var(--red)' : 'var(--orange)'}">${icon('box')}</span>
      <span class="item-main"><b>${esc(m.name)}</b><small>${esc(t('matPanelLeft', matQty(Math.max(m.stock, 0)), unitName(m.unit), matQty(m.refill_level)))}${m.days_left !== null ? ' · ' + esc(t('matDaysLeft', fmtNum(m.days_left))) : ''}</small></span>
      <span class="item-right"><span class="pill ${m.status === 'out' ? 'late' : 'owe'}">${t(m.status === 'out' ? 'matStOut' : 'matStLow')}</span></span></button></div>`)
      // INV-03: supplies that expired or expire soon (and are not already in the list above)
      .concat((d.materialsExpiring || []).filter((m) => !(d.materialsLow || []).some((x) => x.id === m.id)).map((m) => `<div class="item"><button class="item-open" ${settingsAllowed('materials') ? 'data-act="openSettings" data-tab="materials"' : 'type="button"'}><span class="avatar" style="background:${m.expiry === 'expired' ? 'var(--red)' : 'var(--orange)'}">${icon('box')}</span>
      <span class="item-main"><b>${esc(m.name)}</b><small>${esc(t(m.expiry === 'expired' ? 'matPanelExpired' : 'matPanelSoon', fmtDate(m.expires_on)))}</small></span>
      <span class="item-right"><span class="pill ${m.expiry === 'expired' ? 'late' : 'owe'}">${t(m.expiry === 'expired' ? 'matStExpired' : 'matStSoon')}</span></span></button></div>`)), t('matPanelEmpty'), 'materials'),
    birthdays: () => panel('c-pink', 'gift', t('birthdays'), d.birthdays.map((b) => row(b.id, b.name, fmtDayMonth(b.birthday),
      b.in_days === 0 ? `<span class="pill pink">🎂 ${t('today')}</span>` : esc(b.in_days === 1 ? t('tomorrow') : t('inDays', b.in_days)), '', b.phone)), t('noBirthdays'), 'birthdays'),
    upcoming: () => panel('c-blue', 'calendar', t('upcomingAppts'), d.upcomingAppointments.map((a) => apptRow(a, false)), t('noUpcomingAppts'), 'upcoming'),
    upcomingCalls: () => panel('c-teal', 'phone', t('upcomingCalls'), d.callsUpcoming.map(callRow), t('noUpcomingCalls'), 'upcomingCalls'),
    // BIL-03: the day's takings by way of paying, and the closing of the cash drawer
    cash: () => panel('c-green', 'dollar', t('cashTitle'), cashRows(cashDay), '', 'cash'),
    // COM-10: what came by Telegram (only once the clinic's bot has chats)
    telegram: () => panel('c-blue', 'send', t('tgPanel'), tgRows(tgChats), t('tgPanelEmpty'), 'telegram'),
    // COM-11b: the patients' WhatsApp answers nobody has dealt with yet (only once there are some)
    waReplies: () => panel('c-green', 'send', t('waRepliesPanel'), waReplyRows(waAnswers), t('waRepliesEmpty'), 'waReplies'),
    // BIL-05: instalments that are late or due in the coming days
    instalments: () => panel('c-purple', 'calendar', t('instPanel'), instDue.slice(0, 10).map((i) => row(i.patient_id, i.name, `${i.kind === 'down' ? t('instDown') : t('instN', i.n)} · ${fmtMoney(i.left)}`,
      `<span class="pill ${i.late ? 'late' : 'owe'}">${i.late ? t('overdue') + ' · ' : ''}${esc(fmtDayMonth(i.due_date))}</span>`, '', i.phone)), t('instPanelEmpty'), 'instalments'),
    // AI-08 + REC-03 (followup.js)
    accepted: () => panel('c-orange', 'check', t('fuAcceptedTitle'), fuPanelRows('accepted', fuAccepted), t('fuAcceptedEmpty'), 'accepted'),
    lapsed: () => panel('c-blue', 'clock', t('fuLapsedTitle'), fuPanelRows('lapsed', fuLapsed), t('fuNotSeenEmpty'), 'lapsed'),
  };
  // SEC-01: the clinic's money totals are for the people the doctor allows (the main process sends nothing for the others)
  const cardAllowed = (k) => (k === 'outstanding' || k === 'collected' ? can('money.view') : k === 'lab' ? can('money.view') && can('lab.money') : true);
  const cards = layoutShown('cards').filter(cardAllowed);
  paintTaskBadge(openTasks.filter(taskMine).length + d.callsDue.length + d.labWork.late.length + d.labWork.toSend.filter((o) => !o.late).length + d.labWork.ready.length);
  // DR-14: the "morning huddle". Today's visits come first, across the whole width (in two columns of rows on a wide window),
  // with how many are still expected and how many are already in the clinic. Hidden in Settings > Customize means hidden here too.
  const shownPanels = layoutShown('panels');
  const todayCount = (...states) => d.todayAppointments.filter((a) => states.includes(a.status)).length;
  const huddleChip = (cls, v, label) => `<span class="huddle-chip ${cls}"><b>${fmtNum(v)}</b> ${esc(label)}</span>`;
  const huddleChips = d.todayAppointments.length ? `<span class="huddle-sum">${huddleChip('wait', todayCount('scheduled', 'confirmed'), t('huddleExpected'))}${huddleChip('here', todayCount('arrived', 'in_chair'), t('huddleHere'))}</span>` : '';
  const todayPanel = shownPanels.includes('today')
    ? panel('c-purple dash-today', 'calendar', t('todayAppts') + huddleChips, d.todayAppointments.map((a) => apptRow(a, true)), t('noTodayAppts'), 'today', 'today-rows').html : '';
  const panelList = shownPanels.filter((k) => k !== 'today' && (k !== 'cash' || cashDay) && (k !== 'telegram' || tgChats.length) && (k !== 'instalments' || instDue.length) && (k !== 'waReplies' || waAnswers.length)).map((k) => panelDefs[k]());
  const stale = !window.api.web && (d.backup.days === null || d.backup.days > 7);   // WEB-10: the website keeps no backups (the computer does)
  // BAK-01b: the website's Google backup: stopped by a safeguard, never made, or not made for more than 2 days
  const cb = await cloudBackupState(), cbDays = cb && cb.at ? Math.floor((Date.now() - Date.parse(cb.at)) / 86400000) : null;
  const cbText = !cb ? '' : cb.warning ? t('cbShrank', cb.warning.total, cb.warning.before) : !cb.at ? t('backupNever') : cbDays > 2 ? t('backupOld', cbDays) : '';
  const html = `
    <header class="page-head"><div><h1>${greet}${LANG === 'ar' ? '،' : ','} ${ME && ME.role === 'assistant' && ME.name ? esc(shortName(ME.name)) : t('drShort')} 👋</h1><p class="sub">${esc(todayLong)}</p></div></header>
    ${stale ? `<div class="banner"><span>${icon('alert')}${d.backup.days === null ? t('backupNever') : t('backupOld', d.backup.days)}</span>
      <button class="btn small orange" data-act="openSettings" data-tab="backup">${icon('download')}${t('backupBtn')}</button></div>` : ''}
    ${cbText ? `<div class="banner"><span>${icon('alert')}${esc(cbText)}</span>
      <button class="btn small orange" data-act="openSettings" data-tab="backup">${icon('download')}${t('openBackupSettings')}</button></div>` : ''}
    ${d.backup.test && !d.backup.test.ok ? `<div class="banner"><span>${icon('alert')}${t('restoreTestFailed', esc(d.backup.test.error || ''))}</span>
      <button class="btn small orange" data-act="openSettings" data-tab="backup">${icon('download')}${t('openBackupSettings')}</button></div>` : ''}
    ${todayPanel}
    ${cards.length ? `<section class="stats dash-stats stagger">${cards.map((k) => statCards[k]()).join('')}</section>` : ''}
    ${panelList.length ? masonry(panelList) : ''}`;
  if (S.page === 'dashboard') setView(html, animate);
}

register({
  cashClose: () => run(async () => {
    const c = await api.cashDay(isoToday());
    if (!await askCashClose(c, (r) => api.closeCashDay({ date: c.date, ...r }))) return;
    toast(t('cashClosedToast')); await renderDashboard(false);
  }),
  openPatientTab: (el) => openPatient(num(el), el.dataset.tab),
  // the saved message window for the patient of a call (a recall opens the "check-up" message)
  callMessage: (el) => run(() => openMessage({ pid: Number(el.dataset.pid), shortcut: el.dataset.src === 'recall' ? 'recall' : '' })),
  openSettings: (el) => { S.settingsTab = el.dataset.tab || 'prices'; go('settings'); },
  remWhatsApp: (el) => run(async () => {
    const a = DASH.tomorrow.find((x) => x.id === num(el));
    await sendReminder(a);
    // opening the chat is the reminder: record it so it is not offered again
    await api.markReminded(a.id); await renderDashboard(false);
  }),
  remMark: (el) => run(async () => { await api.markReminded(num(el)); await renderDashboard(false); }),
});
