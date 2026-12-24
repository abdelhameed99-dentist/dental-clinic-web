'use strict';

// ---------- the clinic's money (FIN-01): what came in, what went out, what is left. The doctor's page only. ----------
const FIN_CATEGORIES = ['rent', 'salaries', 'utilities', 'supplies', 'equipment', 'marketing', 'other'];
const FIN = { month: '', data: null, expenses: [], open: '', detail: null };
const finToday = () => isoToday().slice(0, 7);
const finShift = (m, by) => { const [y, mo] = m.split('-').map(Number); const d = new Date(y, mo - 1 + by, 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; };
const finLabel = (m, short) => { const [y, mo] = m.split('-').map(Number); const n = monthLabel(mo); return short ? (LANG === 'ar' ? n : n.slice(0, 3)) : `${n} ${y}`; };
// a minus sign stays in front of its number, also in Arabic (the number and its sign are kept together as one left-to-right piece)
const signed = (n) => (n < 0 ? `\u2066−${fmtNum(Math.abs(n))}\u2069 ${cur()}` : fmtMoney(n));

// twelve months, two bars each (in / out) and the profit under them
function finChart(trend) {
  const W = 720, H = 190, top = 14, base = 150, colW = W / trend.length;
  const max = Math.max(1, ...trend.flatMap((x) => [x.money_in, x.money_out]));
  const h = (v) => Math.round((v / max) * (base - top));
  const bars = trend.map((x, i) => {
    const cx = i * colW + colW / 2, bw = Math.min(16, colW / 3);
    return `<g>${x.money_in ? `<rect x="${cx - bw - 1}" y="${base - h(x.money_in)}" width="${bw}" height="${h(x.money_in)}" rx="3" fill="var(--green)"><title>${esc(t('finIn'))}: ${esc(fmtMoney(x.money_in))}</title></rect>` : ''}
      ${x.money_out ? `<rect x="${cx + 1}" y="${base - h(x.money_out)}" width="${bw}" height="${h(x.money_out)}" rx="3" fill="var(--orange)"><title>${esc(t('finOut'))}: ${esc(fmtMoney(x.money_out))}</title></rect>` : ''}
      <text x="${cx}" y="${base + 16}" text-anchor="middle" font-size="11" fill="var(--text2)">${esc(finLabel(x.month, true))}</text>
      <text x="${cx}" y="${base + 32}" text-anchor="middle" font-size="10.5" font-weight="600" fill="${x.profit < 0 ? 'var(--red)' : 'var(--green)'}">${x.money_in || x.money_out ? esc(signed(x.profit).replace(` ${cur()}`, '')) : ''}</text></g>`;
  }).join('');
  return `<svg class="fin-chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(t('finTrend'))}"><line x1="0" y1="${base}" x2="${W}" y2="${base}" stroke="var(--line)"/>${bars}</svg>
    <div class="fin-legend"><span><i style="background:var(--green)"></i>${t('finIn')}</span><span><i style="background:var(--orange)"></i>${t('finOut')}</span><span class="muted">${t('finProfitUnder')}</span></div>`;
}

// WEB-40: the treatment of a payment or of used material, in the screen's language
const finTxName = (r) => trName({ ...r, description: r.treatment });
// FIN-02: where a figure comes from (the card that was clicked)
const who = (pid, name) => (pid ? `<button type="button" class="link" data-act="openPatient" data-id="${pid}">${esc(name)}</button>` : '<span class="muted">—</span>');
function finDetailHtml(x) {
  const num = (v) => `<td class="num">${fmtMoney(v)}</td>`;
  const total = (label, v, cols) => `<tr class="fin-total"><td colspan="${cols}"><b>${label}</b></td><td class="num"><b>${fmtMoney(v)}</b></td></tr>`;
  const head = (title, ic, grad) => `<h3><span class="ico" style="background:linear-gradient(135deg,${grad})">${icon(ic)}</span>${title}</h3>`;
  const none = `<p class="empty">${t('finDetailNone')}</p>`;
  let body = '';
  if (x.kind === 'in') {
    body = `<section class="card fin-detail">${head(t('finInFrom'), 'check', 'var(--green),var(--teal)')}${x.payments.length ? `<table class="table"><thead><tr><th>${t('date')}</th><th>${t('rcPatient')}</th><th>${t('forTreatment')}</th><th>${t('method')}</th><th>${t('amount')}</th></tr></thead><tbody>
      ${x.payments.map((r) => `<tr><td class="nowrap">${esc(fmtDate(r.date))}</td><td>${who(r.patient_id, r.patient)}</td><td>${r.treatment ? `${esc(finTxName(r))}${r.tooth ? ` · ${esc(r.tooth)}` : ''}` : '<span class="muted">—</span>'}</td><td><span class="pill info">${t(r.method || 'cash')}</span></td>${num(r.amount)}</tr>`).join('')}
      ${total(t('finIn'), x.totals.money_in, 4)}</tbody></table>` : none}</section>`;
  } else if (x.kind === 'out') {
    const sec = (title, ic, grad, rows, cols, rowHtml, sum) => `<section class="card fin-detail">${head(title, ic, grad)}${rows.length ? `<table class="table"><thead><tr>${cols.map((c) => `<th>${c}</th>`).join('')}</tr></thead><tbody>${rows.map(rowHtml).join('')}${total(title, sum, cols.length - 1)}</tbody></table>` : none}</section>`;
    body = sec(t('finLab'), 'tag', 'var(--teal),var(--blue)', x.lab, [t('date'), t('finLabName'), t('rcPatient'), t('amount')],
      (r) => `<tr><td class="nowrap">${esc(fmtDate(r.date))}</td><td>${esc(r.lab_name || '—')}<br><small class="muted">${esc(labTitle(r) || '')}</small></td><td>${who(r.patient_id, r.patient)}</td>${num(r.amount)}</tr>`, x.totals.lab)
      + sec(t('finMaterials'), 'box', 'var(--orange),var(--pink)', x.materials, [t('date'), t('matName'), t('rcPatient'), t('amount')],
        (r) => `<tr><td class="nowrap">${esc(fmtDate(r.date))}</td><td>${esc(r.material)}<br><small class="muted">${esc(fmtNum(r.qty))} ${esc(r.unit)} × ${fmtMoney(r.unit_cost)}</small></td><td>${who(r.patient_id, r.patient)}${r.treatment ? `<br><small class="muted">${esc(finTxName(r))}${r.tooth ? ` · ${esc(r.tooth)}` : ''}</small>` : ''}</td>${num(r.amount)}</tr>`, x.totals.materials)
      + sec(t('finExpenses'), 'tag', 'var(--purple),var(--pink)', x.expenses, [t('date'), t('expCategory'), t('expNote'), t('amount')],
        (r) => `<tr><td class="nowrap">${esc(fmtDate(r.date))}</td><td><span class="pill info">${t('cat_' + r.category)}</span></td><td class="muted">${esc(r.note || '')}</td>${num(r.amount)}</tr>`, x.totals.expenses);
  } else {
    body = `<section class="card fin-detail">${head(t('finProfitFrom'), 'activity', 'var(--blue),var(--indigo)')}
      <table class="table"><thead><tr><th>${t('rcPatient')}</th><th>${t('finIn')}</th><th>${t('finLab')}</th><th>${t('finMaterials')}</th><th>${t('finProfit')}</th></tr></thead><tbody>
      ${x.patients.map((r) => `<tr><td>${who(r.patient_id, r.patient)}</td>${num(r.paid)}${num(-r.lab)}${num(-r.materials)}<td class="num ${r.profit < 0 ? 'owed' : ''}"><b>${signed(r.profit)}</b></td></tr>`).join('')}
      ${x.other.materials ? `<tr><td class="muted">${t('finMaterials')} · ${t('finNotPatient')}</td><td></td><td></td>${num(-x.other.materials)}<td class="num">${signed(-x.other.materials)}</td></tr>` : ''}
      ${x.other.expenses ? `<tr><td class="muted">${t('finExpenses')} · ${t('finNotPatient')}</td><td></td><td></td><td></td><td class="num">${signed(-x.other.expenses)}</td></tr>` : ''}
      <tr class="fin-total"><td colspan="4"><b>${t('finProfit')}</b></td><td class="num"><b>${signed(x.totals.profit)}</b></td></tr></tbody></table></section>`;
  }
  return body;
}

async function renderFinance(animate) {
  if (!can('admin.finance')) { S.page = 'dashboard'; return render(false); }
  if (!FIN.month) FIN.month = finToday();
  [FIN.data, FIN.expenses, FIN.detail, FIN.closings, FIN.dentists] = await Promise.all([api.financeSummary(FIN.month), api.listExpenses({ month: FIN.month }), FIN.open ? api.financeDetail(FIN.month, FIN.open) : null,
    api.listCashClosings({ from: `${FIN.month}-01`, to: `${FIN.month}-31` }), api.dentistStatement(FIN.month).catch(() => ({ dentists: [] }))]);
  if (S.page !== 'finance') return;
  const d = FIN.data, cur = FIN.month === finToday();
  const line = (label, value, note = '') => `<tr><td>${label}${note ? `<br><small class="muted">${note}</small>` : ''}</td><td class="num">${fmtMoney(value)}</td></tr>`;
  const outRows = [
    d.lab_paid ? line(t('finLab'), d.lab_paid) : '',
    d.materials_used ? line(t('finMaterials'), d.materials_used, d.materials_bought ? t('finBought', fmtMoney(d.materials_bought)) : '') : '',
    ...d.by_category.map((c) => line(t('cat_' + c.category), c.total)),
  ].join('');
  const html = `
    <header class="page-head"><div><h1>${t('financeTitle')}</h1><p class="sub">${t('financeSub')}</p></div>
      <div class="fin-month"><button class="icon-btn" data-act="finPrev" aria-label="${esc(t('finPrev'))}">${icon('left', 'flip')}</button><b>${esc(finLabel(FIN.month))}</b>
        <button class="icon-btn" data-act="finNext" aria-label="${esc(t('finNext'))}" ${cur ? 'disabled' : ''}>${icon('right', 'flip')}</button>${cur ? '' : `<button class="btn ghost small" data-act="finNow">${t('finThisMonth')}</button>`}</div></header>
    <section class="stats stagger fin-stats">
      <button type="button" class="stat s-green ${FIN.open === 'in' ? 'open' : ''}" data-act="finOpen" data-kind="in" title="${esc(t('finClickHint'))}"><div class="stat-icon">${icon('check')}</div><div class="stat-num">${fmtMoney(d.money_in)}</div><div class="stat-label">${t('finIn')} · ${t('finPayments', d.payments)}</div></button>
      <button type="button" class="stat s-orange ${FIN.open === 'out' ? 'open' : ''}" data-act="finOpen" data-kind="out" title="${esc(t('finClickHint'))}"><div class="stat-icon">${icon('dollar')}</div><div class="stat-num">${fmtMoney(d.money_out)}</div><div class="stat-label">${t('finOut')}</div></button>
      <button type="button" class="stat ${d.profit < 0 ? 's-red' : 's-blue'} ${FIN.open === 'profit' ? 'open' : ''}" data-act="finOpen" data-kind="profit" title="${esc(t('finClickHint'))}"><div class="stat-icon">${icon('activity')}</div><div class="stat-num">${signed(d.profit)}</div><div class="stat-label">${t('finProfit')}</div></button>
    </section>
    <p class="muted small-note" style="margin:-8px 4px 14px">${t('finInNote')}</p>
    ${FIN.open && FIN.detail ? finDetailHtml(FIN.detail) : ''}
    <div class="fin-grid">
      <section class="card"><h3><span class="ico" style="background:linear-gradient(135deg,var(--orange),var(--pink))">${icon('dollar')}</span>${t('finWhere')}</h3>
        ${outRows ? `<table class="table fin-table"><tbody>${outRows}<tr class="fin-total"><td><b>${t('finOutTotal')}</b></td><td class="num"><b>${fmtMoney(d.money_out)}</b></td></tr></tbody></table>` : `<p class="empty">${t('finNothingOut')}</p>`}
        <p class="muted small-note">${t('finMaterialsNote')}</p></section>
      <section class="card"><h3><span class="ico" style="background:linear-gradient(135deg,var(--blue),var(--indigo))">${icon('activity')}</span>${t('finTrend')}</h3>${finChart(d.trend)}</section>
    </div>
    <section class="card"><div class="card-head"><h3><span class="ico" style="background:linear-gradient(135deg,var(--purple),var(--pink))">${icon('tag')}</span>${t('finExpenses')}</h3>
        <button class="btn small" data-act="expAdd">${icon('plus')}${t('expAdd')}</button></div>
      <p class="muted">${t('finExpensesHint')}</p>
      ${FIN.expenses.length ? `<table class="table"><thead><tr><th>${t('date')}</th><th>${t('expCategory')}</th><th>${t('expNote')}</th><th>${t('amount')}</th><th></th></tr></thead><tbody>
        ${FIN.expenses.map((x) => `<tr><td class="nowrap">${esc(fmtDate(x.date))}</td><td><span class="pill info">${t('cat_' + x.category)}</span></td><td class="muted">${esc(x.note || '')}</td><td class="num"><b>${fmtMoney(x.amount)}</b></td>
          <td class="acts"><button class="btn ghost small" data-act="expEdit" data-id="${x.id}">${t('usersEdit')}</button><button class="icon-btn" aria-label="${esc(t('remove'))}" data-act="expDel" data-id="${x.id}">${icon('trash')}</button></td></tr>`).join('')}</tbody></table>`
        : `<p class="empty">${t('expNone')}</p>`}</section>
    ${dentistStatementHtml(FIN.dentists)}
    <section class="card"><h3><span class="ico" style="background:linear-gradient(135deg,var(--green),var(--teal))">${icon('check')}</span>${t('cashClosings')}</h3>
      ${FIN.closings.length ? `<table class="table"><thead><tr><th>${t('date')}</th><th>${t('cash')}</th><th>${t('cashCountedCol')}</th><th>${t('cashDiffCol')}</th><th>${t('card')}</th><th>${t('transfer')}</th><th>${t('cashByCol')}</th></tr></thead><tbody>
        ${FIN.closings.map((c) => `<tr><td class="nowrap">${esc(fmtDate(c.date))}</td><td class="num">${fmtMoney(c.expected_cash)}</td><td class="num">${fmtMoney(c.counted_cash)}</td>
          <td class="num ${c.difference ? 'owed' : ''}">${fmtMoney(c.difference)}${c.note ? `<br><small class="muted">${esc(c.note)}</small>` : ''}</td><td class="num">${fmtMoney(c.expected_card)}</td><td class="num">${fmtMoney(c.expected_transfer)}</td><td class="muted">${esc(c.closed_by || '')}</td></tr>`).join('')}</tbody></table>`
        : `<p class="empty">${t('cashNoClosings')}</p>`}</section>`;
  setView(html, animate);
}

// BIL-08: each dentist's work of the month and the commission (only when the clinic has written its dentists down)
function dentistStatementHtml(st) {
  const list = (st && st.dentists) || [];
  if (!list.length) return '';
  const open = FIN.dentOpen;
  const rows = list.map((d) => `<tr class="dent-row" data-act="dentOpen" data-id="${d.id}" role="button" tabindex="0"><td><i class="staff-dot" style="background:${esc(d.color || '#0a84ff')}"></i> <b>${esc(d.name)}</b>${d.active ? '' : ` <small class="muted">${t('staffInactive')}</small>`}</td>
      <td class="num">${d.items.length}</td><td class="num">${fmtMoney(d.charged)}</td><td class="num">${fmtMoney(d.lab)}</td><td class="num">${fmtMoney(d.base)}</td>
      <td class="num">${d.pct === null || d.pct === undefined ? '<span class="muted">—</span>' : `${fmtNum(d.pct)}%`}</td><td class="num"><b>${fmtMoney(d.commission)}</b></td><td class="num muted">${fmtMoney(d.collected)}</td></tr>
    ${open === d.id && d.items.length ? `<tr class="dent-items"><td colspan="8"><table class="table"><tbody>${d.items.map((x) => `<tr><td class="nowrap">${esc(fmtDate(x.done_date))}</td><td>${esc(x.patient)}</td><td>${esc(trName(x))}${x.tooth ? ' · ' + esc(TN(x.tooth)) : ''}</td>
      <td class="num">${fmtMoney(x.cost)}</td><td class="num">${x.lab_cost ? '− ' + fmtMoney(x.lab_cost) : ''}</td><td class="num">${fmtMoney(x.base)}</td><td class="num"><b>${fmtMoney(x.commission)}</b></td></tr>`).join('')}</tbody></table></td></tr>` : ''}`).join('');
  return `<section class="card"><h3><span class="ico" style="background:linear-gradient(135deg,var(--teal),var(--green))">${icon('users')}</span>${t('dentStTitle')}</h3>
    <p class="muted">${t('dentStIntro')}</p>
    <div class="table-wrap"><table class="table dent-table"><thead><tr><th>${t('apptDentist')}</th><th>${t('dentStDone')}</th><th>${t('dentStCharged')}</th><th>${t('dentStLab')}</th><th>${t('dentStBase')}</th><th>${t('dentStPct')}</th><th>${t('dentStCommission')}</th><th>${t('dentStCollected')}</th></tr></thead>
    <tbody>${rows}</tbody></table></div></section>`;
}

// add or change an expense
function askExpense(x) {
  const date = x ? x.date : (FIN.month === finToday() ? isoToday() : `${FIN.month}-01`);
  return modal(
    `<div class="wide-modal-inner"><h3>${t(x ? 'expEdit' : 'expAdd')}</h3>
      <div class="field"><span>${t('expCategory')}</span>${choiceHtml('ex-cat', FIN_CATEGORIES.map((c) => [c, t('cat_' + c)]), x ? x.category : 'rent')}</div>
      <div class="form-row"><label class="field"><span>${t('amount')} (${cur()})</span><input id="ex-amount" type="number" min="0" step="any" value="${x ? esc(x.amount) : ''}"></label>
        <label class="field"><span>${t('date')}</span><input id="ex-date" type="date" value="${esc(date)}"></label></div>
      <label class="field"><span>${t('expNote')}</span><input id="ex-note" maxlength="200" value="${esc(x ? x.note || '' : '')}"></label>
      <p class="error-line" id="ex-err" hidden></p>${modalButtons(t('save'))}</div>`,
    async (e, o, close) => {
      const ch = e.target.closest('.choice-btn'); if (ch) return setChoice(ch.closest('.choice'), ch.dataset.cv);
      const b = e.target.closest('[data-v]'); if (!b) return;
      if (b.dataset.v !== '1') return close(false);
      try {
        const f = { date: val('ex-date'), category: val('ex-cat'), amount: val('ex-amount'), note: val('ex-note') };
        if (x) await api.updateExpense(x.id, f); else await api.addExpense(f);
        if (f.date && f.date.slice(0, 7) !== FIN.month) FIN.month = f.date.slice(0, 7); // show the month it went into
        close(true);
      } catch (err) { const el = $('#ex-err', o); el.textContent = errorText(err); el.hidden = false; }
    },
  );
}

register({ dentOpen: (el) => { FIN.dentOpen = FIN.dentOpen === num(el) ? null : num(el); renderFinance(false); } });
register({
  finPrev: () => { FIN.month = finShift(FIN.month, -1); renderFinance(false); },
  finNext: () => { if (FIN.month < finToday()) { FIN.month = finShift(FIN.month, 1); renderFinance(false); } },
  finOpen: (el) => { FIN.open = FIN.open === el.dataset.kind ? '' : el.dataset.kind; renderFinance(false); },
  finNow: () => { FIN.month = finToday(); renderFinance(false); },
  expAdd: () => run(async () => { if (await askExpense(null)) { await renderFinance(false); toast(t('saved')); } }),
  expEdit: (el) => run(async () => { if (await askExpense(FIN.expenses.find((x) => x.id === num(el)))) { await renderFinance(false); toast(t('saved')); } }),
  expDel: (el) => run(async () => { await api.deleteExpense(num(el)); await renderFinance(false); await offerUndo(() => renderFinance(false)); }),
});

// ---------- the Profit tab on a patient (doctor only): what this patient brought in and what it cost ----------
let PROFIT = null, PROFIT_OPEN = false;
async function loadProfit() { PROFIT = await api.patientProfit(S.pid); const b = $('#profit-body'); if (b && PROFIT_OPEN) b.innerHTML = profitTab(); }
// PAT-08: the profit sits at the bottom of Billing, closed until it is clicked
function profitFold() {
  if (!can('admin.finance')) return '';
  return `<details class="profit-fold" id="profit-fold" ${PROFIT_OPEN ? 'open' : ''}><summary><span class="ico" style="background:linear-gradient(135deg,var(--green),var(--teal))">${icon('dollar')}</span>${t('tabProfit')}</summary>
    <div id="profit-body">${PROFIT_OPEN && PROFIT ? profitTab() : ''}</div></details>`;
}
document.addEventListener('toggle', (e) => {
  if (!e.target || e.target.id !== 'profit-fold') return;
  PROFIT_OPEN = e.target.open;
  if (PROFIT_OPEN) { if (PROFIT) $('#profit-body').innerHTML = profitTab(); else loadProfit(); }
}, true);
function profitTab() {
  if (!PROFIT) return `<section class="card"><p class="empty">…</p></section>`;
  const r = PROFIT;
  const line = (label, v, cls = '') => `<div class="cm-line ${cls}"><span>${label}</span><b>${cls === 'neg' ? '−' : ''}${fmtMoney(Math.abs(v))}</b></div>`;
  return `<div class="grid2"><section class="card"><h3><span class="ico" style="background:linear-gradient(135deg,var(--green),var(--teal))">${icon('dollar')}</span>${t('profSoFar')}</h3>
      ${line(t('profPaid'), r.paid)}${line(t('profLabPaid'), r.lab_paid, 'neg')}${line(t('profMaterials'), r.materials, 'neg')}
      <div class="cm-line prof-total ${r.profit_so_far < 0 ? 'loss' : ''}"><span><b>${t('finProfit')}</b></span><b>${signed(r.profit_so_far)}</b></div>
      <p class="muted small-note">${t('profSoFarHint')}</p></section>
    <section class="card"><h3><span class="ico" style="background:linear-gradient(135deg,var(--blue),var(--indigo))">${icon('check')}</span>${t('profExpected')}</h3>
      ${line(t('profBill'), r.net)}${line(t('profLabTotal'), r.lab_total, 'neg')}${line(t('profMaterials'), r.materials, 'neg')}
      <div class="cm-line prof-total ${r.profit_expected < 0 ? 'loss' : ''}"><span><b>${t('finProfit')}</b></span><b>${signed(r.profit_expected)}</b></div>
      <p class="muted small-note">${t('profExpectedHint', fmtMoney(Math.max(r.remaining, 0)))}</p></section></div>
    <section class="card"><h3><span class="ico" style="background:linear-gradient(135deg,var(--orange),var(--pink))">${icon('check')}</span>${t('profByTreatment')}</h3>
      ${r.treatments.length ? `<table class="table"><thead><tr><th>${t('tooth')}</th><th>${t('colProcedure')}</th><th>${t('colClinic')}</th><th>${t('colLab')}</th><th>${t('profMaterials')}</th><th>${t('profMargin')}</th></tr></thead><tbody>
        ${r.treatments.map((x) => `<tr><td>${x.tooth ? `<span class="tooth-badge">${esc(x.tooth)}</span>` : `<span class="muted">${t('general')}</span>`}</td><td>${esc(trName(x))}</td><td class="num">${fmtMoney(x.cost)}${x.discount_share ? `<br><small class="muted">${t('mDiscount')} ${signed(-x.discount_share)}</small>` : ''}</td><td class="num">${x.lab_cost ? fmtMoney(x.lab_cost) : '<span class="muted">—</span>'}</td>
          <td class="num">${x.materials ? fmtMoney(x.materials) : '<span class="muted">—</span>'}</td><td class="num ${x.margin < 0 ? 'owed' : ''}"><b>${signed(x.margin)}</b></td></tr>`).join('')}</tbody></table>
        <p class="muted small-note">${t('profDiscountNote')}</p>`
        : `<p class="empty">${t('profNone')}</p>`}</section>`;
}
