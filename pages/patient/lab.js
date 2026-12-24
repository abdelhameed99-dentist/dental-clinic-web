'use strict';

// --- lab work tab: one card per lab order. Lab money (teal) is the clinic's own cost, apart from the patient's money (blue).
const LAB_STEPS = [['to_send', 'labStepToSend'], ['sent', 'labStepSent'], ['received', 'labStepReceived'], ['fitted', 'labStepFitted']];

function labTab() {
  return `<div class="card-head tab-tools"><span></span>${can('lab.manage') ? `<button class="btn small" data-act="labNew">${icon('plus')}${t('labNew')}</button>` : ''}</div>
    ${P.labOrders.length ? P.labOrders.map(labCard).join('') : `<section class="card"><p class="empty">${t('labNone')}</p></section>`}`;
}

function labCard(o) {
  const tx = o.treatment_id ? P.treatments.find((x) => x.id === o.treatment_id) : null;
  const idx = LAB_STEPS.findIndex(([k]) => k === o.status);
  const field = (f, label, val, type = 'text') => `<label class="field"><span>${label}</span><input type="${type}" value="${esc(val ?? '')}" data-chg="labfield" data-id="${o.id}" data-f="${f}" ${can('lab.manage') ? '' : 'disabled'}></label>`;
  const money = can('lab.money'); // SEC-01: what the lab charges the clinic is the doctor's
  const labLeft = Math.round(o.lab_remaining * 100) / 100 + 0;   // WEB-30: to the piastre (no "owes 0" or "-0")
  return `<section class="card lab-card" data-lab="${o.id}">
    <div class="lab-head"><div><b>${esc(o.description)}</b>${o.tooth ? ` <span class="tooth-badge">${esc(TN(o.tooth))}</span>` : ''}
        ${o.late ? `<span class="pill late">${t('labLatePill')}</span>` : ''}
        ${o.not_ready_for_visit ? `<span class="pill late">${t('labNotReady', esc(fmtDate(o.next_visit_date)))}</span>` : ''}</div>
      ${can('treatment.remove') ? `<button class="icon-btn" aria-label="${esc(t('remove'))}" data-act="labDelete" data-id="${o.id}">${icon('trash')}</button>` : ''}</div>
    <div class="steps">${LAB_STEPS.map(([k, key], i) => `<button class="step ${i < idx ? 'past' : i === idx ? 'now' : ''}" data-act="labStep" data-id="${o.id}" data-s="${k}" ${can('lab.manage') ? '' : 'disabled'}><i>${i < idx ? '✓' : i + 1}</i>${t(key)}</button>`).join('')}</div>
    <div class="lab-dates muted">${o.sent_date ? t('labSentOn', esc(fmtDate(o.sent_date))) : ''}${o.received_date ? ` · ${t('labReceivedOn', esc(fmtDate(o.received_date)))}` : ''}</div>
    <div class="form-grid tight">
      ${field('lab_name', t('labName'), o.lab_name)}${field('shade', t('labShade'), o.shade)}${field('expected_date', t('labExpected'), o.expected_date, 'date')}
      ${money ? field('lab_cost', t('labCostLbl') + ` (${cur()})`, o.lab_cost, 'number') : ''}${field('notes', t('secNotes'), o.notes)}
    </div>
    <div class="case-money">
      ${money ? `<div class="cm lab"><h4>${t('labLegend')}</h4><div><span>${t('labCostLbl')}</span><b>${fmtMoney(o.lab_cost)}</b></div><div><span>${t('labPaidLbl')}</span><b>${fmtMoney(o.lab_paid)}</b></div><div><span>${t('labRemainingLbl')}</span><b class="${labLeft > 0 ? 'owed' : ''}">${fmtMoney(labLeft)}</b></div></div>` : ''}
      ${tx ? `<div class="cm clinic"><h4>${t('clinicLegend')}</h4><div><span>${t('colClinic')}</span><b>${fmtMoney(tx.clinic_charge)}</b></div>${tx.discount_share > 0 ? `<div><span>${t('mDiscount')}</span><b>−${fmtMoney(tx.discount_share)}</b></div>` : ''}<div><span>${t('paidByPatient')}</span><b>${fmtMoney(paidOn(tx))}</b></div><div><span>${t('patientRemaining')}</span><b class="${tx.remaining > 0 ? 'owed' : ''}">${tx.accepted ? fmtMoney(tx.remaining) : '—'}</b></div>
        <div class="cm-total"><span>${t('totalCaseCost')}</span><b>${fmtMoney(tx.total)}</b></div></div>` : ''}
    </div>
    ${money ? `<div class="lab-pay"><div class="form-row"><label class="field narrow"><span>${t('amount')} (${cur()})</span><input id="lp-amount-${o.id}" type="number" min="0" step="any"></label>
      <button class="btn small" style="background:linear-gradient(135deg,#30b0c7,#0a84ff)" data-act="labPay" data-id="${o.id}">${icon('plus')}${t('labPayAdd')}</button></div>
      ${o.payments.length ? `<table class="table compact"><tbody>${o.payments.map((p) => `<tr><td>${esc(fmtDate(p.date))}</td><td class="num"><b>${fmtMoney(p.amount)}</b></td><td class="muted">${esc(p.note || '')}</td>
        <td><button class="icon-btn" aria-label="${esc(t('remove'))}" data-act="labPayDelete" data-id="${p.id}">${icon('trash')}</button></td></tr>`).join('')}</tbody></table>` : ''}</div>` : ''}
  </section>`;
}

// New lab order: optionally tied to a treatment and a lab price-list item (which fills in the cost).
function askLabOrder() {
  const txs = P.treatments.filter((x) => x.status !== 'declined');
  return modal(
    `<p>${t('labNew')}</p>
     <div class="form-row"><label class="field"><span>${t('labLinkedTx')}</span><select id="m-tx"><option value="">${t('labNoTx')}</option>${txs.map((x) => `<option value="${x.id}">${esc(trName(x))}${x.tooth ? ' · ' + TN(x.tooth) : ''}</option>`).join('')}</select></label>
       <label class="field"><span>${t('labItemLbl')}</span><select id="m-item"><option value="" data-price="">${t('noneOpt')}</option>${LAB.map((l) => `<option value="${l.id}" data-price="${l.price}">${esc(cname(l))}</option>`).join('')}</select></label></div>
     <div class="form-row"><label class="field"><span>${t('labDesc')}</span><input id="m-desc"></label><label class="field"><span>${t('labName')}</span><input id="m-lab"></label></div>
     <div class="form-row"><label class="field"><span>${t('labExpected')}</span><input id="m-exp" type="date"></label>${can('lab.money') ? `<label class="field narrow"><span>${t('labCostLbl')} (${cur()})</span><input id="m-cost" type="number" min="0" step="any"></label>` : ''}</div>
     <p class="error-line" id="m-err" hidden>${t('Description is required')}</p>${modalButtons(t('save'))}`,
    (e, o, close) => {
      const b = e.target.closest('[data-v]');
      if (!b) return;
      if (b.dataset.v !== '1') return close(null);
      const item = $('#m-item', o).value, desc = $('#m-desc', o).value.trim();
      if (!item && !desc) { $('#m-err', o).hidden = false; return; }
      close({ treatment_id: Number($('#m-tx', o).value) || null, lab_catalog_id: Number(item) || null, description: desc, lab_name: $('#m-lab', o).value, expected_date: $('#m-exp', o).value, lab_cost: $('#m-cost', o) ? $('#m-cost', o).value : '' });
    },
    (o) => {
      const item = $('#m-item', o);
      item.addEventListener('change', () => { if ($('#m-cost', o)) $('#m-cost', o).value = item.selectedOptions[0].dataset.price || ''; });
      // WEB-37: a treatment the price list ties to a lab item picks it (and its cost); another one can still be chosen
      $('#m-tx', o).addEventListener('change', (e) => {
        const x = txs.find((r) => r.id === Number(e.target.value));
        const lab = x && labItemOf(CAT.find((c) => c.id === x.catalog_id));
        if (!lab) return;
        item.value = String(lab.id);
        item.dispatchEvent(new Event('change'));
      });
    },
  );
}

register({
  labNew: () => run(async () => {
    const r = await askLabOrder();
    if (!r) return;
    await api.addLabOrder({ patient_id: S.pid, ...r });
    toast(t('labOrderAdded')); await refresh();
  }),
  labStep: (el) => run(async () => {
    // WEB-37: a step back empties the date(s) of the steps after it, so it is asked first
    const o = P.labOrders.find((r) => r.id === num(el));
    const at = (s) => LAB_STEPS.findIndex(([k]) => k === s);
    const cleared = !!o && ((at(el.dataset.s) < 1 && !!o.sent_date) || (at(el.dataset.s) < 2 && !!o.received_date));
    if (cleared && !(await confirmDialog(t('labStepBackConfirm', t(LAB_STEPS[at(el.dataset.s)][1])), t('labStepBack')))) return;
    await api.setLabStatus(num(el), el.dataset.s); await refresh();
  }),
  labPay: (el) => run(async () => {
    const amount = val(`lp-amount-${num(el)}`), o = P.labOrders.find((r) => r.id === num(el));
    // WEB-37: more than what is owed to the lab is usually a typing slip (an extra zero): asked first
    if (o && Number(amount) > 0 && Number(amount) > o.lab_remaining + 0.001 && !(await confirmDialog(t('labPayOverConfirm', fmtMoney(Number(amount)), fmtMoney(Math.max(o.lab_remaining, 0))), t('labPayAdd')))) return;
    await api.addLabPayment({ lab_order_id: num(el), amount });
    toast(t('paymentAdded')); await refresh();
  }),
  labPayDelete: (el) => run(async () => { await api.deleteLabPayment(num(el)); await refresh(); await offerUndo(); }),
  labDelete: (el) => run(async () => {
    if (!(await confirmDialog(t('confirmDeleteLab')))) return;
    await api.deleteLabOrder(num(el)); await refresh(); await offerUndo();
  }),
}, {
  labfield: (el) => run(async () => { await api.updateLabOrder(num(el), { [el.dataset.f]: el.value }); await refresh(); }),
});
