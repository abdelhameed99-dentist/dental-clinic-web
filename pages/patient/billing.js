'use strict';

// --- billing: the patient's discount and payments (clinic money; lab money is on the Lab work tab)
function billingTab() {
  const p = P.p;
  const txs = P.treatments.filter((x) => x.accepted);
  const txName = (id) => { const x = P.treatments.find((r) => r.id === id); return x ? `${trName(x)}${x.tooth ? ' · ' + TN(x.tooth) : ''}` : ''; };
  return `
    ${p.estimate > 0 ? `<section class="card estimate-card"><p><b>${t('estimateLabel')}: ${fmtMoney(p.estimate)}</b></p><p class="muted">${t('estimateBillingHint')}</p></section>` : ''}
    ${can('treatment.price') ? `<section class="card">
      <h3><span class="ico" style="background:linear-gradient(135deg,var(--purple),var(--pink))">${icon('gift')}</span>${t('discountTitle')}</h3>
      <div class="form-row">
        <div class="field"><span>${t('discountType')}</span>${choiceHtml('d-type', [['percent', t('discPercent')], ['amount', t('discAmount')]], p.discount_type || 'percent')}</div>
        <label class="field">${t('discountValue')}<input id="d-value" type="number" min="0" step="any" value="${p.discount_value || ''}" placeholder="0"></label>
        <button class="btn orange" data-act="saveDiscount">${icon('check')}${t('saveDiscount')}</button>
      </div>
    </section>` : ''}
    <section class="card">
      <h3><span class="ico" style="background:linear-gradient(135deg,var(--green),var(--teal))">${icon('dollar')}</span>${t('paymentsTitle')}</h3>
      ${can('payment.add') ? `<div class="form-row">
        <label class="field">${t('amount')} (${cur()})<input id="pay-amount" type="number" min="0" step="any"></label>
        <label class="field">${t('date')}<input id="pay-date" type="date" value="${isoToday()}"></label>
        <div class="field"><span>${t('method')}</span>${choiceHtml('pay-method', ['cash', 'card', 'transfer'].map((m) => [m, t(m)]), 'cash')}</div>
        <label class="field">${t('forTreatment')}<select id="pay-treatment"><option value="">${t('generalPayment')}</option>${txs.map((x) => `<option value="${x.id}">${esc(txName(x.id))}</option>`).join('')}</select></label>
        <label class="field grow2">${t('payNote')}<input id="pay-note"></label>
        <button class="btn ghost" data-act="payFull">${t('payFull')}</button>
        <button class="btn green" data-act="addPayment">${icon('plus')}${t('addPayment')}</button>
      </div>` : ''}
      ${p.remaining > 0 && can('payment.add') ? `<div class="quickpay"><span>${t('payAllTitle', fmtMoney(p.remaining))}</span>${['cash', 'card', 'transfer'].map((m) => `<button class="btn ghost small" data-act="payQuick" data-m="${m}">${t(m)}</button>`).join('')}</div>` : ''}
      ${P.payments.length ? `<table class="table"><thead><tr><th>${t('date')}</th><th>${t('amount')}</th><th>${t('method')}</th><th>${t('forTreatment')}</th><th></th><th></th></tr></thead><tbody>
        ${P.payments.map((x) => `<tr class="${x.amount < 0 ? 'refund-row' : ''}"><td>${esc(fmtDate(x.date))}</td><td class="num"><b>${fmtMoney(x.amount)}</b>${x.amount < 0 ? ` <span class="pill late">${t('refundPill')}</span>` : ''}</td><td><span class="pill info">${t(x.method || 'cash')}</span></td>
          <td>${x.treatment_id ? esc(txName(x.treatment_id)) : `<span class="muted">${t('generalPayment')}</span>`}</td>
          <td class="muted">${esc(x.note || '')}</td><td class="acts">${can('payment.edit') && x.amount > 0 && refundable(x) > 0 ? `<button class="btn ghost small" data-act="refundPay" data-id="${x.id}">${t('refundBtn')}</button>` : ''}${can('payment.edit') ? `<button class="icon-btn" aria-label="${esc(t('remove'))}" data-act="delPayment" data-id="${x.id}">${icon('trash')}</button>` : ''}</td></tr>`).join('')}</tbody></table>`
      : `<p class="empty">${t('noPayments')}</p>`}
    </section>${instalmentCard()}`;
}

// BIL-02b: what is left to give back of a payment (less what was already given back of it)
const refundable = (x) => Math.round((x.amount + P.payments.filter((r) => r.refund_of === x.id).reduce((s, r) => s + r.amount, 0)) * 100) / 100;
function askRefund(x, save) {
  const max = refundable(x), reasons = ['rfNotDone', 'rfTooMuch', 'rfCancelled'];
  return modal(`<p>${esc(t('refundTitle', fmtMoney(x.amount), fmtDate(x.date)))}</p>
    <label class="field"><span>${t('amount')}</span><input id="m-amt" type="number" min="0" step="any" max="${max}" value="${max}"></label><p class="muted small-note">${esc(t('refundMax', fmtMoney(max)))}</p>
    <div class="quick">${reasons.map((k) => `<button type="button" class="chip-btn rf" data-rf="${k}">${t(k)}</button>`).join('')}</div>
    <label class="field"><span>${t('refundWhy')}</span><input id="m-why" maxlength="200"></label>${modalButtons(t('refundBtn'), 'danger')}`, (e, o, close) => {
    const c = e.target.closest('[data-rf]'); if (c) { o.querySelectorAll('.rf').forEach((b) => b.classList.toggle('on', b === c)); $('#m-why', o).value = t(c.dataset.rf); return; }
    const b = e.target.closest('[data-v]');
    if (!b) return;
    if (b.dataset.v !== '1') return close(null);
    submitModal(o, close, { amount: $('#m-amt', o).value, reason: $('#m-why', o).value }, save);
  });
}

register({
  refundPay: (el) => run(async () => {
    const x = P.payments.find((p) => p.id === num(el));
    if (!await askRefund(x, (r) => api.addRefund({ payment_id: x.id, ...r }))) return;
    toast(t('refundDone')); await refresh();
  }),
  saveDiscount: () => run(async () => {
    await api.savePatient({ ...P.p, id: S.pid, discount_type: val('d-type'), discount_value: val('d-value') });
    toast(t('saved')); await refresh();
  }),
  payFull: () => { $('#pay-amount').value = Math.max(P.p.remaining, 0) || ''; },
  addPayment: () => run(async () => {
    await api.addPayment({ patient_id: S.pid, amount: val('pay-amount'), date: val('pay-date'), method: val('pay-method'), note: val('pay-note'), treatment_id: Number(val('pay-treatment')) || null });
    await refresh();
    toast(t('paymentAdded'));
  }),
  // pay everything that is left with one click (cash, card or transfer)
  payQuick: (el) => run(async () => {
    const amount = Math.max(P.p.remaining, 0);
    if (!amount) return;
    await api.addPayment({ patient_id: S.pid, amount, date: isoToday(), method: el.dataset.m, treatment_id: null });
    await refresh();
    toast(t('paymentAdded'));
  }),
  delPayment: (el) => run(async () => { await api.deletePayment(num(el)); await refresh(); await offerUndo(); }),
});
