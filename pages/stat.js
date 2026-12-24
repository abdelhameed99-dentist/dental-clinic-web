'use strict';

// ---------- DR-08: the page a dashboard card opens ----------
// Five views: collected (who paid, how much, how), outstanding balance, lab outstanding, patients, today's appointments.
// Every row opens the patient (on the tab where the money or the work is).

const STAT_KINDS = ['patients', 'today', 'outstanding', 'collected', 'lab'];
const STAT_RANGES = ['today', 'week', 'month', 'year'];

// first and last day of a period, ending today
function statDates(range) {
  const day = isoToday();
  if (range === 'today') return [day, day];
  if (range === 'week') return [addDays(day, -6), day];
  if (range === 'year') return [`${day.slice(0, 4)}-01-01`, day];
  return [`${day.slice(0, 7)}-01`, day];
}

const statDayLabel = (iso) => (iso === isoToday() ? t('today') : iso === addDays(isoToday(), -1) ? t('yesterday') : fmtDate(iso));

// one line: the whole line opens the patient (on `tab`); `tools` are extra buttons at the end
const statRow = (pid, name, sub, right, tab = '', tools = '', phone = '', alerts = null) => `<div class="item"><button class="item-open" data-act="openPatientTab" data-id="${pid}" ${tab ? `data-tab="${tab}"` : 'data-tab="chart"'}>${avatar(name)}
  <span class="item-main"><b>${esc(name)}${idTag(pid)}${alertBadge(alerts)}</b><small>${esc(sub || '')}</small></span><span class="item-right">${right || ''}</span></button>${phone ? phoneLink(phone, 'compact') : ''}${tools}</div>`;

// the big number at the top of the page
const statSummary = (cls, label, value, note = '') => `<section class="stat-sum ${cls}"><div><div class="stat-sum-label">${label}</div><div class="stat-sum-num">${value}</div></div>${note ? `<div class="stat-sum-note">${note}</div>` : ''}</section>`;

async function renderStat(animate) {
  const kind = STAT_KINDS.includes(S.stat) ? S.stat : 'patients';
  const body = await ({ collected: statCollected, outstanding: statOutstanding, lab: statLab, patients: statPatients, today: statToday }[kind])();
  if (S.page !== 'stat') return; // the doctor already went somewhere else
  setView(`<header class="page-head"><div><button class="btn ghost small stat-back" data-act="goDashboard">${icon('back', 'flip')}${t('navDashboard')}</button>
      <h1>${body.title}</h1><p class="sub">${body.sub}</p></div></header>${body.html}`, animate);
}

// ----- money collected
async function statCollected() {
  if (!STAT_RANGES.includes(S.statRange)) S.statRange = 'month';
  const [from, to] = statDates(S.statRange);
  const rows = await api.listPaymentsRange({ from, to });
  const total = rows.reduce((s, r) => s + r.amount, 0);
  const patients = new Set(rows.map((r) => r.patient_id)).size;
  const byMethod = ['cash', 'card', 'transfer'].map((m) => [m, rows.filter((r) => (r.method || 'cash') === m).reduce((s, r) => s + r.amount, 0)]).filter(([, v]) => v > 0);
  const days = [...new Set(rows.map((r) => r.date))]; // the rows are already newest first
  const chips = STAT_RANGES.map((r) => `<button class="subtab ${S.statRange === r ? 'on' : ''}" data-act="statRange" data-r="${r}">${t('period_' + r)}</button>`).join('');
  const dayBlock = (day) => {
    const list = rows.filter((r) => r.date === day);
    return `<div class="stat-day"><div class="stat-day-head"><span>${esc(statDayLabel(day))}</span><b>${fmtMoney(list.reduce((s, r) => s + r.amount, 0))}</b></div>
      ${list.map((r) => statRow(r.patient_id, r.patient_name, [trName({ name_en: r.treatment_name_en, name_ar: r.treatment_name_ar, description: r.treatment_description }), r.note].filter(Boolean).join(' · '),
    `<span class="pill info">${t(r.method || 'cash')}</span><b class="stat-amount">${fmtMoney(r.amount)}</b>`, 'billing', '', r.patient_phone)).join('')}</div>`;
  };
  return {
    title: t('statCollectedTitle'),
    sub: `${esc(fmtDate(from))}${from === to ? '' : ` – ${esc(fmtDate(to))}`}`,
    html: `<div class="subtabs">${chips}</div>
      ${statSummary('s-green', t('statTotal'), fmtMoney(total), `${rows.length === 1 ? t('statPaymentsOne') : t('statPayments', rows.length)} · ${patients === 1 ? t('statPatientsPaidOne') : t('statPatientsPaid', patients)}${byMethod.length ? ` · ${byMethod.map(([m, v]) => `${t(m)} ${fmtMoney(v)}`).join(' · ')}` : ''}`)}
      <div class="card list-card">${rows.length ? days.map(dayBlock).join('') : `<p class="empty">${t('statNoPayments')}</p>`}</div>`,
  };
}

// ----- patients who still owe
async function statOutstanding() {
  const owing = (await api.listPatients('')).filter((p) => p.remaining > 0).sort((a, b) => b.remaining - a.remaining || a.id - b.id);
  const total = owing.reduce((s, p) => s + p.remaining, 0);
  return {
    title: t('statOutstanding'),
    sub: owing.length === 1 ? t('statOwingOne') : t('statOwing', owing.length),
    html: `${statSummary('s-orange', t('statOutstanding'), fmtMoney(total))}
      <div class="card list-card">${owing.length ? owing.map((p) => statRow(p.id, p.name, `${t('mNet')} ${fmtMoney(p.net)} · ${t('mPaid')} ${fmtMoney(p.paid)}`,
    `<span class="pill owe">${t('owes', fmtMoney(p.remaining))}</span>`, 'billing', '', p.phone, p.alerts)).join('') : `<p class="empty">${t('statNoOwing')}</p>`}</div>`,
  };
}

// ----- what the clinic still owes the labs
async function statLab() {
  // WEB-30: to the piastre, so a lab paid in parts is not listed as owed 0
  const orders = (await api.listAllLabOrders()).map((o) => ({ ...o, lab_remaining: Math.round(o.lab_remaining * 100) / 100 + 0 }));
  const owed = orders.filter((o) => o.lab_remaining > 0).sort((a, b) => b.lab_remaining - a.lab_remaining || a.id - b.id);
  const total = orders.reduce((s, o) => s + o.lab_remaining, 0); // the same sum as the dashboard card
  return {
    title: t('statLabOutstanding'),
    sub: owed.length === 1 ? t('statLabOwedOne') : t('statLabOwed', owed.length),
    html: `${statSummary('s-teal', t('statLabOutstanding'), fmtMoney(total))}
      <div class="card list-card">${owed.length ? owed.map((o) => statRow(o.patient_id, o.patient_name,
    [labTitle(o), o.lab_name, o.expected_date ? fmtDate(o.expected_date) : ''].filter(Boolean).join(' · '),
    `<span class="pill ${o.late ? 'late' : 'gray'}">${t((LAB_STEPS.find(([k]) => k === o.status) || ['', 'labStepToSend'])[1])}</span><span class="pill owe">${t('owes', fmtMoney(o.lab_remaining))}</span>`, 'lab', '', o.patient_phone)).join('') : `<p class="empty">${t('statLabNone')}</p>`}</div>`,
  };
}

// ----- all patients, newest first
async function statPatients() {
  const list = (await api.listPatients('')).sort((a, b) => b.id - a.id);
  const month = `${isoToday().slice(0, 7)}-01`;
  const fresh = list.filter((p) => (p.created_at || '').slice(0, 10) >= month).length;
  const chip = (p) => (p.total === 0 ? `<span class="pill gray">${t('noCharges')}</span>` : p.remaining > 0 ? `<span class="pill owe">${t('owes', fmtMoney(p.remaining))}</span>` : `<span class="pill ok">${t('paidInFull')}</span>`);
  return {
    title: t('statPatients'),
    sub: list.length === 1 ? t('patientCountOne') : t('patientCount', list.length),
    html: `${statSummary('s-blue', t('statPatients'), fmtNum(list.length), t('statNewMonth', fresh))}
      <div class="card list-card">${list.length ? list.map((p) => statRow(p.id, p.name, `${p.phone || ''}${p.birthday ? ` · ${fmtDate(p.birthday)}` : ''}`, chip(p), 'chart', '', p.phone, p.alerts)).join('')
    : `<p class="empty">${t('noPatientsYet')}</p>`}
        <div class="stat-more"><button class="btn ghost small" data-act="nav" data-page="patients">${icon('search')}${t('statOpenPatients')}</button></div></div>`,
  };
}

// ----- the reception board: today's visits in every state (finished ones stay), who owes, the recall that is waiting, and who to call
const BOARD = [
  { key: 'waiting', of: ['scheduled', 'confirmed'], title: 'boardWaiting', hint: 'boardWaitingHint' },
  { key: 'arrived', of: ['arrived'], title: 'boardArrived', hint: 'boardArrivedHint' },
  { key: 'chair', of: ['in_chair'], title: 'boardInChair', hint: 'boardInChairHint' },
  { key: 'done', of: ['completed'], title: 'boardDone', hint: 'boardDoneHint' },
  { key: 'missed', of: ['no_show', 'cancelled'], title: 'boardMissed', hint: 'boardMissedHint' },
];

async function statToday() {
  const board = await api.todayBoard(isoToday());
  DASH = { ...(typeof DASH === 'object' && DASH ? DASH : {}), calls: board.recallsDue };
  const list = board.visits;
  const active = list.filter((a) => ['scheduled', 'confirmed', 'arrived', 'in_chair'].includes(a.status));
  const n = (keys) => list.filter((a) => keys.includes(a.status)).length;
  const tools = (a) => {
    const next = APPT_NEXT[a.status];
    const btn = (cls, ic, act, label, extra = '') => `<button class="act ${cls}" data-act="${act}" data-id="${a.id}" ${extra} title="${esc(label)}" aria-label="${esc(label)}">${icon(ic)}</button>`;
    if (!next) return btn('', 'undo', 'apptMenu', t('stBtn_scheduled'), `data-status="${a.status}" data-name="${esc(a.name)}" data-time="${esc(a.time || '')}" data-pid="${a.patient_id}"`);
    return `${next !== 'completed' ? btn('', 'right', 'apptNext', t('stBtn_' + next), `data-status="${a.status}"`) : ''}${btn('ok', 'tick', 'apptDone', t('markApptDone'))}`;
  };
  const visitRow = (a) => {
    const pills = `<span class="pill st-${a.status}">${t('st_' + a.status)}</span>${a.remaining > 0 ? `<span class="pill owe">${t('owes', fmtMoney(a.remaining))}</span>` : ''}${a.recall_date ? `<span class="pill info" title="${esc(t('nextRecall', fmtDate(a.recall_date)))}">${t('nextRecall', fmtDate(a.recall_date))}</span>` : ''}`;
    // a visit that is finished and still owes opens the Billing tab (to collect); the others open the Follow-up tab
    return statRow(a.patient_id, a.name, `${a.time || ''} ${a.reason ? '· ' + visitReason(a) : ''}`.trim() || a.phone || '', pills, a.status === 'completed' && a.remaining > 0 ? 'billing' : 'followup', tools(a), a.phone, a.alerts);
  };
  const section = (g) => {
    const rows = list.filter((a) => g.of.includes(a.status));
    return rows.length ? `<div class="card list-card board-sec b-${g.key}"><div class="board-head"><b>${t(g.title)}</b><span class="gh-count">${rows.length}</span><small class="muted">${t(g.hint)}</small></div>${rows.map(visitRow).join('')}</div>` : '';
  };
  const recallRow = (c) => statRow(c.patient_id, c.name, callReason({ ...c, source: 'recall' }),
    `<span class="pill ${c.date < isoToday() ? 'late' : 'info'}">${t('boardRecallDue', fmtDate(c.date))}</span>`, 'followup',
    `<button class="act ok" data-act="callDone" data-id="${c.id}" title="${esc(t('markCallDone'))}" aria-label="${esc(t('markCallDone'))}">${icon('tick')}</button>`
    + `<button class="act" data-act="callReschedule" data-id="${c.id}" title="${esc(t('reschedule'))}" aria-label="${esc(t('reschedule'))}">${icon('clock')}</button>`
    + (c.phone ? `<button class="act wa" data-act="callMessage" data-id="${c.id}" data-pid="${c.patient_id}" data-src="recall" title="${esc(t('msgButtonTip'))}" aria-label="${esc(t('msgButtonTip'))}">${icon('send')}</button>` : ''), c.phone);
  return {
    title: t('statToday'),
    sub: `${esc(new Date().toLocaleDateString(loc(), { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }))} · ${t('boardCounts', list.length, n(['scheduled', 'confirmed']), n(['arrived', 'in_chair']), n(['completed']))}`,
    html: `${statSummary('s-purple', t('statToday'), fmtNum(active.length), `${t('statVisitsToday', list.length, list.length - active.length)}${board.toCollect > 0 ? ` · ${t('boardToCollect')}: <b>${fmtMoney(board.toCollect)}</b>` : ''}`)}
      ${list.length ? BOARD.map(section).join('') : `<div class="card list-card"><p class="empty">${t('noTodayAppts')}</p></div>`}
      <div class="card list-card board-sec b-recall"><div class="board-head"><b>${t('boardRecallsTitle')}</b><span class="gh-count">${board.recallsDue.length}</span><small class="muted">${t('boardRecallsHint')}</small></div>
        ${board.recallsDue.length ? board.recallsDue.map(recallRow).join('') : `<p class="empty">${t('boardNoRecalls')}</p>`}</div>`,
  };
}

register({
  // a dashboard card: opens its page (a new step in the history, so Back returns to the dashboard)
  openStat: (el) => { histLeave(); S.stat = el.dataset.kind; S.page = 'stat'; histArrive(); render(true); },
  goDashboard: () => go('dashboard'),
  statRange: (el) => { S.statRange = el.dataset.r; renderStat(false); },
});
