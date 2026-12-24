'use strict';

// ---------- AI-08 + REC-03: who to call back. Two lists that only read what is already saved. ----------
//   "Accepted, not booked": the patient said yes to treatment and has no visit ahead.
//   "Not seen for a while": the last visit is older than the months chosen, nothing is booked and no recall call is waiting.
// Shown on their own page (side menu) and as two dashboard panels. Call, WhatsApp and Book do the rest; nothing is sent by itself.
const FU = { months: 6, search: '', accepted: [], lapsed: [], req: 0 };
const FU_MONTHS = [3, 6, 12, 24];
// WEB-37: Arabic counts 3 to 10 and 11 upwards differently (3 أشهر, 12 شهرًا)
const fuMonthsLabel = (m) => t(m <= 10 ? 'fuMonthsN' : 'fuMonthsMany', m);
let fuTimer;

const fuWork = (p) => p.items.map((x) => `${trName(x)}${x.tooth ? ' · ' + TN(x.tooth) : ''}`).join(LANG === 'ar' ? '، ' : ', ');
const fuBtn = (cls, ic, act, label, data) => `<button class="act ${cls}" data-act="${act}" ${data} title="${esc(label)}" aria-label="${esc(label)}">${icon(ic)}</button>`;
// Call is the phone number button (statRow); WhatsApp opens the saved messages (a lapsed patient gets the check-up one); Book a visit
const fuTools = (kind, p) => (p.phone ? fuBtn('wa', 'send', 'fuMessage', t('msgButtonTip'), `data-pid="${p.id}" data-sc="${kind === 'lapsed' ? 'recall' : ''}"`) : '')
  + fuBtn('ok', 'calendar', 'fuBook', t('btnSchedule'), `data-kind="${kind}" data-pid="${p.id}"`);

// `compact` (the narrow dashboard panel): the date goes on the second line, so the name keeps its room
function fuAcceptedRow(p, compact = false) {
  const since = p.since ? t('fuAcceptedOn', fmtDate(p.since)) : '';
  const right = `${p.value ? `<b class="stat-amount">${fmtMoney(p.value)}</b>` : ''}${since && !compact ? `<span class="pill info">${esc(since)}</span>` : ''}`;
  return statRow(p.id, p.name, compact && since ? `${since} · ${fuWork(p)}` : fuWork(p), right, 'plan', fuTools('accepted', p), p.phone, p.alerts);
}
function fuLapsedRow(p, compact = false) {
  const last = t('fuLastVisit', fmtDate(p.last_visit));
  const why = (LANG === 'ar' && p.last_reason_ar) || p.last_reason;   // WEB-40
  const right = `${compact ? '' : `<span class="pill late">${esc(last)}</span>`}${p.remaining > 0 ? `<span class="pill owe">${t('owes', fmtMoney(p.remaining))}</span>` : ''}`;
  return statRow(p.id, p.name, compact ? [last, why].filter(Boolean).join(' · ') : why || p.phone || '', right, 'followup', fuTools('lapsed', p), p.phone, p.alerts);
}

// the dashboard panels: the first few, and a button to the page
function fuPanelRows(kind, list) {
  const rows = list.slice(0, 5).map((p) => (kind === 'accepted' ? fuAcceptedRow : fuLapsedRow)(p, true));
  if (list.length) rows.push(`<div class="stat-more"><button class="btn ghost small" data-act="nav" data-page="followup">${t('fuSeeAll', list.length)}</button></div>`);
  return rows;
}

const fuCard = (id, title, sub, rows, empty) => `<section class="card list-card" id="${id}"><div class="board-head"><b>${title}</b><span class="gh-count">${rows.length}</span><small class="muted">${sub}</small></div>
  ${rows.length ? rows.join('') : `<p class="empty">${FU.search ? t('noPatients') : empty}</p>`}</section>`;
const fuCards = () => {
  const total = FU.accepted.reduce((s, p) => s + (p.value || 0), 0);
  return fuCard('fu-accepted', t('fuAcceptedTitle'), can('money.view') && total ? t('fuAcceptedValue', fmtMoney(total)) : t('fuAcceptedHint'), FU.accepted.map((p) => fuAcceptedRow(p)), t('fuAcceptedEmpty'))
    + fuCard('fu-lapsed', t('fuNotSeenTitle', fuMonthsLabel(FU.months)), t('fuNotSeenHint'), FU.lapsed.map((p) => fuLapsedRow(p)), t('fuNotSeenEmpty'));
};

// Loads both lists. `quiet` while typing in the search box: one audit line for opening the page, not one per letter.
// Only the newest request is drawn: an older answer that arrives late (fast typing) is dropped.
async function fuLoad(quiet = false) {
  const req = ++FU.req;
  const q = { search: FU.search, quiet };
  const [accepted, lapsed] = await Promise.all([api.acceptedNotBooked(q), api.notSeenFor({ months: FU.months, ...q })]);
  if (req !== FU.req) return false;
  Object.assign(FU, { accepted, lapsed });
  return true;
}

async function renderFollowUp(animate) {
  if (!await fuLoad() || S.page !== 'followup') return;
  const chips = FU_MONTHS.map((m) => `<button type="button" class="choice-btn ${FU.months === m ? 'on' : ''}" data-act="fuMonths" data-v="${m}" aria-pressed="${FU.months === m}">${fuMonthsLabel(m)}</button>`).join('');
  setView(`<header class="page-head"><div><h1>${t('fuTitle')}</h1><p class="sub">${t('fuSub')}</p></div></header>
    <div class="toolbar"><label class="search"><span class="ico">${icon('search')}</span>
      <input id="fu-search" data-digits data-inp="fuSearch" value="${esc(FU.search)}" placeholder="${esc(t('searchPlaceholder'))}" autocomplete="off"></label>
      <div class="choice">${chips}</div></div>
    <div id="fu-cards">${fuCards()}</div>`, animate);
}

// after a booking the patient leaves the list: the page or the dashboard is drawn again
const fuRedraw = () => (S.page === 'followup' ? renderFollowUp(false) : S.page === 'dashboard' ? renderDashboard(false) : null);

register({
  fuMonths: (el) => { FU.months = Number(el.dataset.v); renderFollowUp(false); },
  fuMessage: (el) => run(() => openMessage({ pid: Number(el.dataset.pid), shortcut: el.dataset.sc || '' })),
  fuBook: (el) => run(async () => {
    const kind = el.dataset.kind, pid = Number(el.dataset.pid);
    const p = FU[kind].find((x) => x.id === pid);
    if (!p) return;
    // several accepted treatments: the plan, where each one is booked on its own visit
    if (kind === 'accepted' && p.items.length > 1) return openPatient(pid, 'plan');
    const x = kind === 'accepted' ? p.items[0] : null;
    const save = (r) => (x ? api.scheduleTreatment(x.id, r) : api.addAppointment({ patient_id: pid, ...r, reason: t('fuCheckup') }));
    if (!await askVisit(x ? t('scheduleVisitTitle', `${trName(x)}${x.tooth ? ' · ' + TN(x.tooth) : ''}`) : t('fuBookTitle', p.name), { okLabel: t('btnSchedule'), save })) return;
    toast(t('visitBooked'));
    await fuRedraw();
  }),
}, {}, {
  // only the two lists are drawn again, so the search box keeps its place and focus
  fuSearch: (input) => {
    FU.search = input.value;
    clearTimeout(fuTimer);
    fuTimer = setTimeout(async () => {
      if (!await fuLoad(true) || S.page !== 'followup' || !$('#fu-cards')) return;
      $('#fu-cards').innerHTML = fuCards();
    }, 150);
  },
});
