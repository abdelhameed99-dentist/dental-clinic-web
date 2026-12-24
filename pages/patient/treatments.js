'use strict';

// --- treatment plan tab: what will be / was done, its state, and the money (clinic charge in blue, lab cost in teal)
function planTab() {
  return `<section class="card">
    <div class="card-head"><h3><span class="ico" style="background:linear-gradient(135deg,var(--orange),var(--pink))">${icon('check')}</span>${t('planTitle')}</h3>
      ${can('treatment.add') ? `<button class="btn ghost small" data-act="generalProc">${icon('plus')}${t('generalProcedure')}</button>` : ''}</div>
    <p class="muted">${t('doneHint')}</p><div id="tx" class="table-scroll"></div></section>`;
}

// WEB-30: the diagnosis by its name in the screen's language; a typed one (no list item) stays as it was typed
const txDiagnosis = (x) => (LANG === 'ar' ? x.diagnosis_name_ar : x.diagnosis_name_en) || x.diagnosis_text;
const txDate = (x) => fmtDate(x.status === 'done' ? x.done_date : x.status === 'scheduled' ? x.scheduled_date : x.status === 'agreed' ? x.agreed_date : x.status === 'declined' ? x.declined_date || '' : '');

// DR-07: the plan in order: what is recommended, what the patient accepted (and is booked), what is done
const GROUPS = [
  { key: 'rec', of: ['planned'], title: 'planGroupRec', hint: 'planGroupRecHint', sum: true },
  { key: 'acc', of: ['agreed', 'scheduled'], title: 'planGroupAcc', hint: 'planGroupAccHint', sum: true },
  { key: 'done', of: ['done'], title: 'planGroupDone', hint: 'planGroupDoneHint', sum: true },
  { key: 'no', of: ['declined'], title: 'planGroupNo', hint: 'planGroupNoHint', sum: false },
];

// TRT-01c: the proposed treatments ticked to become options of each other
const TXPICK = new Set();
// until the patient chooses, one option of a set counts in the estimate: the first one still proposed (A, or B once A was declined)
const liveSet = (x) => (x.option_of ? P.treatments.filter((o) => o.option_of === x.option_of && o.status === 'planned') : []);
const counted = (x) => !(x.option_of && x.status === 'planned' && liveSet(x).some((o) => o.option_rank < x.option_rank));
const isOption = (x) => x.status === 'planned' && liveSet(x).length >= 2;   // a set reduced to one is shown as an ordinary treatment
const optLetter = (x) => 'ABCD'[(x.option_rank || 1) - 1];

function paintTx() {
  const el = $('#tx');
  if (!el) return;
  // TRT-01c: in phases first (urgent, restorative, cosmetic, then the rest), then by tooth; options stay together
  const rows = [...P.treatments].sort((a, b) => (a.phase || 9) - (b.phase || 9) || (a.tooth ? Number(a.tooth) : 999) - (b.tooth ? Number(b.tooth) : 999) || (a.option_of || a.id) - (b.option_of || b.id) || (a.option_rank || 0) - (b.option_rank || 0) || a.id - b.id);
  for (const id of [...TXPICK]) if (!rows.some((x) => x.id === id && x.status === 'planned' && !isOption(x))) TXPICK.delete(id);
  const live = rows.filter((x) => x.status !== 'declined');
  const billed = live.filter((x) => x.accepted), proposed = live.filter((x) => !x.accepted && counted(x));
  const hasOptions = live.some(isOption);
  const sumOf = (list, k) => list.reduce((s, x) => s + x[k], 0);
  // WEB-26: the patient's discount, under a price: what this treatment (or the bill) is reduced by, so that price − discount − paid = remaining
  const offHtml = (n) => (n > 0 ? `<br><small class="muted">${t('txDiscount', fmtMoney(n))}</small>` : '');
  // PAT-09: in a narrow window the plan leaves out the date, then the paid and case-total columns (they are on the Billing tab), so it never
  // scrolls sideways; decided when the plan is drawn, so every row (and the totals below) has the same columns
  const w = el.clientWidth || 1000, noDate = w < 820, noPaid = w < 820, noTotal = w < 700;
  const span = 10 - [noDate, noPaid, noTotal].filter(Boolean).length, labelSpan = noDate ? 3 : 4;
  const row = (x) => {
    const next = {
      planned: isOption(x) ? `<button class="btn small" data-act="txChoose" data-id="${x.id}">${icon('tick')}${t('txChoose')}</button>` : `<button class="btn small" data-act="txAgree" data-id="${x.id}">${icon('tick')}${t('btnAgree')}</button>`,
      agreed: `<button class="btn small" data-act="txSchedule" data-id="${x.id}">${icon('calendar')}${t('btnSchedule')}</button>`,
      scheduled: can('treatment.done') ? `<button class="btn green small" data-act="txDone" data-id="${x.id}">${icon('tick')}${t('markDone')}</button>` : '',
      done: '',
      declined: `<button class="btn ghost small" data-act="txReopen" data-id="${x.id}">${t('reopenTx')}</button>`,
    }[x.status];
    const links = [
      (x.status === 'planned' || x.status === 'agreed') && can('treatment.done') ? `<button class="link" data-act="txDone" data-id="${x.id}">${t('markDone')}</button>` : '',
      (x.status === 'planned' || x.status === 'agreed' || x.status === 'scheduled') ? `<button class="link" data-act="txDecline" data-id="${x.id}">${t('btnDecline')}</button>` : '',
      (x.status === 'agreed' || x.status === 'scheduled' || (x.status === 'done' && can('treatment.done'))) ? `<button class="link" data-act="txUndo" data-id="${x.id}">${t('undoDone')}</button>` : '',
    ].join('');
    const pill = { planned: 'owe', agreed: 'info', scheduled: 'pink', done: 'ok', declined: 'gray' }[x.status];
    const arch = x.group_key === 'denture' && x.notes && ARCH_KEYS[x.notes] ? ` · ${t(ARCH_KEYS[x.notes])}` : '';
    // TRT-01c: the phase and the option letter; for a proposed treatment, its phase and "make options" tick
    const tags = `${x.phase ? ` <span class="pill phase-${x.phase}">${t('phase_' + x.phase)}</span>` : ''}${isOption(x) ? ` <span class="pill opt">${t('optionN', optLetter(x))}</span>` : ''}`;
    const planCtl = x.status === 'planned' && can('treatment.add') ? `<br><span class="plan-ctl"><select data-chg="txPhase" data-id="${x.id}" aria-label="${esc(t('phaseLbl'))}"><option value="">${t('phaseLbl')}</option>${[1, 2, 3].map((n) => `<option value="${n}" ${x.phase === n ? 'selected' : ''}>${t('phase_' + n)}</option>`).join('')}</select>
      ${isOption(x) ? `<button class="link" data-act="txUnoption" data-id="${x.id}">${t('txUnoption')}</button>` : `<label class="check small"><input type="checkbox" data-chg="txPick" data-id="${x.id}" ${TXPICK.has(x.id) ? 'checked' : ''}> ${t('txPickOption')}</label>`}</span>` : '';
    return `<tr class="${x.status === 'declined' ? 'dim' : ''} ${x.status === 'planned' ? 'estimate' : ''}"><td>${x.tooth ? `<span class="tooth-badge">${esc(TN(x.tooth))}</span>${x.surfaces ? `<small class="surf-txt">${esc(surfLabel(x.tooth, x.surfaces))}</small>` : ''}${x.bridge_id ? `<small class="surf-txt bridge" title="${esc(t('bridgeLbl'))}">${t(x.pontic ? 'ponticShort' : 'bridgeShort')}</small>` : ''}` : `<span class="muted">${t('general')}</span>`}</td>
      <td><i class="dot" style="background:${x.color || '#98989d'}"></i>${esc(trName(x))}${arch}${tags}${x.diagnosis_text ? `<br><small class="muted">${t('colDiagnosis')}: ${esc(txDiagnosis(x))}</small>` : ''}${x.status === 'declined' && x.declined_reason ? `<br><small class="muted">${t('dcWhy', esc(x.declined_reason === 'Another option was chosen' ? t('otherOptionChosen') : x.declined_reason))}</small>` : ''}${x.agreed_date && ['agreed', 'scheduled', 'done'].includes(x.status) && x.status !== 'agreed' ? `<br><small class="muted">${t('acceptedOn', esc(fmtDate(x.agreed_date)))}</small>` : ''}${txDentistHtml(x)}${planCtl}</td>
      <td><span class="pill ${pill}">${t(txStatusKey(x.status))}</span></td>${noDate ? '' : `<td class="muted">${esc(txDate(x))}</td>`}
      <td class="num c-clinic">${can('treatment.price') ? `<input class="cost-in" type="number" min="0" step="any" value="${x.cost}" data-chg="tcost" data-id="${x.id}" aria-label="${esc(t('colClinic'))}">` : fmtMoney(x.cost)}${offHtml(x.discount_share)}</td>
      <td class="num c-lab">${x.lab_cost ? fmtMoney(x.lab_cost) : '<span class="muted">—</span>'}</td>
      ${noTotal ? '' : `<td class="num">${fmtMoney(x.total)}</td>`}
      ${noPaid ? '' : `<td class="num">${paidOn(x) ? fmtMoney(paidOn(x)) : '<span class="muted">—</span>'}</td>`}
      <td class="num ${x.remaining > 0 ? 'owed' : ''}">${x.status === 'declined' || x.status === 'planned' ? '<span class="muted">—</span>' : fmtMoney(x.remaining)}</td>
      <td class="acts">${next}${links}${can('treatment.remove') ? `<button class="icon-btn" title="${esc(t('remove'))}" aria-label="${esc(t('remove'))}" data-act="delTx" data-id="${x.id}">${icon('trash')}</button>` : ''}</td></tr>`;
  };
  el.innerHTML = rows.length ? `<table class="table plan-table"><thead><tr><th>${t('tooth')}</th><th>${t('colProcedure')}</th><th>${t('status')}</th>${noDate ? '' : `<th>${t('date')}</th>`}
      <th class="h-clinic">${t('colClinic')}</th><th class="h-lab">${t('colLab')}</th>${noTotal ? '' : `<th>${t('colTotal')}</th>`}${noPaid ? '' : `<th>${t('colPaid')}</th>`}<th>${t('colRemaining')}</th><th></th></tr></thead>
    ${GROUPS.map((g) => { const list = rows.filter((x) => g.of.includes(x.status)); return list.length ? `<tbody class="tx-group g-${g.key}">
      <tr class="group-head"><td colspan="${span}"><div class="gh-in"><span class="gh-dot"></span><b>${t(g.title)}</b><span class="gh-count">${list.length}</span><small class="muted">${t(g.hint)}</small>${g.sum ? `<span class="gh-sum">${fmtMoney(sumOf(list.filter(counted), 'clinic_charge'))}</span>` : ''}${g.key === 'rec' && TXPICK.size >= 2 ? `<button class="btn small" data-act="txMakeOptions">${t('txMakeOptions', TXPICK.size)}</button>` : ''}</div>${g.key === 'rec' && hasOptions ? `<small class="muted opt-note">${t('optionsNote')}</small>` : ''}</td></tr>
      ${list.map(row).join('')}</tbody>` : ''; }).join('')}
    <tfoot>
      ${proposed.length ? `<tr class="foot-estimate"><td colspan="${labelSpan}">${t('estimateRow')}<br><small class="muted">${t('estimateHint')}</small></td><td class="num c-clinic">${fmtMoney(sumOf(proposed, 'clinic_charge'))}</td><td class="num c-lab">${fmtMoney(sumOf(proposed, 'lab_cost'))}</td>${noTotal ? '' : `<td class="num">${fmtMoney(sumOf(proposed, 'total'))}</td>`}${noPaid ? '' : '<td></td>'}<td></td><td></td></tr>` : ''}
      <tr><td colspan="${labelSpan}">${t('billedRow')}</td><td class="num c-clinic">${fmtMoney(sumOf(billed, 'clinic_charge'))}${offHtml(sumOf(billed, 'discount_share'))}</td><td class="num c-lab">${fmtMoney(sumOf(billed, 'lab_cost'))}</td>${noTotal ? '' : `<td class="num">${fmtMoney(sumOf(billed, 'total'))}</td>`}
      ${noPaid ? '' : `<td class="num">${fmtMoney(billed.reduce((n, x) => n + paidOn(x), 0))}</td>`}<td class="num">${fmtMoney(sumOf(billed, 'remaining'))}</td><td></td></tr></tfoot></table>`
    : `<p class="empty">${t('noTreatments')}</p>`;
}

// PAT-09: the plan's columns follow the window: drawn again when the window is made narrower or wider than where a column comes or goes
let txWide = null;
window.addEventListener('resize', () => {
  const el = document.getElementById('tx'); if (!el || S.page !== 'patient' || S.tab !== 'plan') return;
  const k = el.clientWidth < 700 ? 0 : el.clientWidth < 820 ? 1 : 2;
  if (k !== txWide) { txWide = k; paintTx(); }
});

// BIL-08: the responsible dentist (with several dentists); who may change prices may change it (it decides a commission)
function txDentistHtml(x) {
  if (STAFF.dentists.length < 2 || x.status === 'declined') return '';
  const cur = x.dentist_id || 0;
  if (!can('treatment.price')) return cur ? `<br><small class="muted">${t('apptDentist')}: ${esc((dentistOf(cur) || {}).name || '')}</small>` : '';
  return `<br><select class="tx-dentist" data-chg="txDentist" data-id="${x.id}" aria-label="${esc(t('txDentist'))}"><option value="">${t('txDentistAuto')}</option>${STAFF.dentists.map((d) => `<option value="${d.id}" ${cur === d.id ? 'selected' : ''}>${esc(d.name)}</option>`).join('')}</select>`;
}

register({
  txAgree: (el) => run(async () => { await api.setTreatmentStatus(num(el), 'agreed'); await refresh(); }),
  txDone: (el) => run(async () => { await api.setTreatmentStatus(num(el), 'done'); await refresh(); }),
  txDecline: (el) => run(async () => {
    const x = P.treatments.find((r) => r.id === num(el));
    const reason = await askDeclineReason(x ? trName(x) : '');
    if (reason === null) return;
    await api.declineTreatment(num(el), reason); await refresh();
  }),
  txReopen: (el) => run(async () => { await api.setTreatmentStatus(num(el), 'planned'); await refresh(); }),
  txUndo: (el) => run(async () => { await api.undoTreatmentStatus(num(el)); await refresh(); }),
  txSchedule: (el) => run(async () => {
    const x = P.treatments.find((r) => r.id === num(el));
    const r = await askVisit(t('scheduleVisitTitle', `${trName(x)}${x.tooth ? ' · ' + TN(x.tooth) : ''}`), { okLabel: t('btnSchedule') });
    if (!r) return;
    await api.scheduleTreatment(x.id, r);
    toast(t('visitBooked')); await refresh();
  }),
  delTx: (el) => run(async () => { await api.deleteTreatment(num(el)); await refresh(); await offerUndo(); }),
  // TRT-01c
  txChoose: (el) => run(async () => { await api.chooseTreatmentOption(num(el)); toast(t('optChosenToast')); await refresh(); }),
  txMakeOptions: () => run(async () => { await api.makeTreatmentOptions([...TXPICK]); TXPICK.clear(); toast(t('optMadeToast')); await refresh(); }),
  txUnoption: (el) => run(async () => { await api.unlinkTreatmentOption(num(el)); await refresh(); }),
}, {
  txPhase: (el) => run(async () => { await api.setTreatmentPhase(num(el), el.value || null); await refresh(); }),
  txPick: (el) => { if (el.checked) TXPICK.add(num(el)); else TXPICK.delete(num(el)); paintTx(); },
  txDentist: (el) => run(async () => { await api.setTreatmentDentist(num(el), Number(el.value) || null); await refresh(); toast(t('saved')); }),
  tcost: (el) => run(async () => {
    const x = P.treatments.find((r) => r.id === num(el));
    if (el.value.trim() === '') { el.value = x ? x.cost : 0; return toast(t('Cost must be a number'), true); } // an empty box is not 0: the price stays
    await api.setTreatmentCost(num(el), el.value); await refresh();
  }),
});
