'use strict';
// BIL-05: the patient's instalment plan on the Billing tab: a down payment and monthly instalments. Payments are still added as
// payments (above); from the plan's first day on they are counted against it in order, so the plan shows what is paid, due and late.
const INST_STATE = { paid: 'ok', part: 'info', soon: 'owe', due: 'gray', late: 'late' };

// WEB-37: a plan counts the payments from its first day on, so money taken today before the plan was made is part of it. The form starts
// with the balance plus today's money as the total, and today's money as the down payment: the plan then shows the same balance left.
function instDefaults(remaining, payments, today) {
  const r2 = (n) => Math.round(n * 100) / 100;
  if (!(remaining > 0)) return { total: '', down: '', paidToday: 0 };
  const paidToday = Math.max(0, r2(payments.filter((x) => x.date >= today).reduce((s, x) => s + x.amount, 0)));
  return { total: r2(remaining + paidToday), down: paidToday || '', paidToday };
}

function instalmentCard() {
  const plans = P.instalments || [];
  const active = plans.find((x) => x.status === 'active');
  const old = plans.filter((x) => x !== active);
  const row = (i) => `<tr><td>${i.kind === 'down' ? t('instDown') : t('instN', i.n)}</td><td>${esc(fmtDate(i.due_date))}</td><td class="num">${fmtMoney(i.amount)}</td>
    <td class="num">${i.paid ? fmtMoney(i.paid) : '<span class="muted">—</span>'}</td><td><span class="pill ${INST_STATE[i.state]}">${t('inst_' + i.state)}</span></td></tr>`;
  const head = `<h3><span class="ico" style="background:linear-gradient(135deg,var(--indigo),var(--blue))">${icon('calendar')}</span>${t('instTitle')}</h3>`;
  if (active) {
    return `<section class="card" id="inst-card">${head}
      <p><b>${t('instSummary', fmtMoney(active.total), fmtMoney(active.paid), fmtMoney(active.left))}</b>${active.late ? ` <span class="pill late">${t('instLateN', active.late)}</span>` : ''}${active.finished ? ` <span class="pill ok">${t('instFinished')}</span>` : ''}</p>
      ${active.note ? `<p class="muted">${esc(active.note)}</p>` : ''}
      <p class="muted small-note">${t('instHow', esc(fmtDate(active.start_date)))}</p>
      <table class="table"><thead><tr><th></th><th>${t('date')}</th><th>${t('amount')}</th><th>${t('colPaid')}</th><th>${t('status')}</th></tr></thead><tbody>${active.items.map(row).join('')}</tbody></table>
      ${can('payment.edit') ? `<div class="form-actions"><button class="btn ghost small danger-text" data-act="instCancel" data-id="${active.id}">${t('instCancel')}</button></div>` : ''}
      ${old.length ? `<p class="muted small-note">${t('instOld', old.length)}</p>` : ''}</section>`;
  }
  if (!can('payment.add')) return old.length ? `<section class="card">${head}<p class="muted">${t('instOld', old.length)}</p></section>` : '';
  const start = instDefaults(P.p.remaining, P.payments, isoToday());   // the balance left, which the plan usually spreads
  const next = (() => { const d = new Date(); d.setMonth(d.getMonth() + 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; })();
  return `<section class="card" id="inst-card">${head}<p class="muted">${t('instIntro')}</p>
    <div class="form-row">
      <label class="field">${t('instTotal')} (${cur()})<input id="inst-total" type="number" min="0" step="any" value="${start.total}"></label>
      <label class="field">${t('instDown')} (${cur()})<input id="inst-down" type="number" min="0" step="any" placeholder="0" value="${start.down}"></label>
      <label class="field">${t('instCount')}<input id="inst-count" type="number" min="1" max="36" step="1" value="6"></label>
      <label class="field">${t('instFirst')}<input id="inst-first" type="date" value="${next}"></label>
      <label class="field grow2">${t('payNote')}<input id="inst-note" maxlength="300"></label>
      <button class="btn" data-act="instMake">${icon('calendar')}${t('instMake')}</button>
    </div>${start.paidToday ? `<p class="muted small-note">${esc(t('instToday', fmtMoney(start.paidToday)))}</p>` : ''}
    ${old.length ? `<p class="muted small-note">${t('instOld', old.length)}</p>` : ''}</section>`;
}

if (typeof module === 'object' && module.exports) module.exports = { instDefaults };   // (test/web-37.test.js)
else register({
  instMake: () => run(async () => {
    await api.addInstalmentPlan({ patient_id: S.pid, total: val('inst-total'), down_payment: val('inst-down'), count: val('inst-count'), first_date: val('inst-first'), note: val('inst-note') });
    toast(t('instMade')); await refresh();
  }),
  instCancel: (el) => run(async () => { if (!(await confirmDialog(t('instCancelConfirm'), t('instCancel')))) return; await api.cancelInstalmentPlan(num(el)); await refresh(); }),
});
