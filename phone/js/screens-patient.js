'use strict';
// PH-04: one patient: the header with the money, and the tabs Chart, Plan, Lab, Billing, Photos, Follow-up, Details. Read only.

const UPPER = [18, 17, 16, 15, 14, 13, 12, 11, 21, 22, 23, 24, 25, 26, 27, 28];
const LOWER = [48, 47, 46, 45, 44, 43, 42, 41, 31, 32, 33, 34, 35, 36, 37, 38];
const TABS = [['chart', 'activity', 'tabChart'], ['plan', 'check', 'tabPlan'], ['lab', 'tag', 'tabLab'], ['billing', 'card', 'tabBilling'], ['photos', 'image', 'tabPhotos'], ['followup', 'calendar', 'tabFollowUp'], ['timeline', 'clock', 'tabTimeline'], ['details', 'user', 'tabDetails']];
const ACTIVE_VISIT = ['scheduled', 'confirmed', 'arrived', 'in_chair'];
const txStatusKey = (s) => ({ planned: 'planned', agreed: 'tx_agreed', scheduled: 'tx_scheduled', done: 'done', declined: 'tx_declined' }[s] || 'planned');
const ARCH_KEYS = { upper: 'upper', lower: 'lower', both: 'archBoth' };
const GROUPS = [
  { key: 'rec', of: ['planned'], title: 'planGroupRec', hint: 'planGroupRecHint' },
  { key: 'acc', of: ['agreed', 'scheduled'], title: 'planGroupAcc', hint: 'planGroupAccHint' },
  { key: 'done', of: ['done'], title: 'planGroupDone', hint: 'planGroupDoneHint' },
  { key: 'no', of: ['declined'], title: 'planGroupNo', hint: 'planGroupNoHint' },
];
const sumOf = (list, k) => list.reduce((s, x) => s + (x[k] || 0), 0);
const dxLive = (d) => d.status !== 'resolved' && !d.treated_count;
const dxStatusKey = (d) => (d.status === 'resolved' ? 'dxResolved' : d.treated_count ? 'dxTreated' : 'dxOpen');
const dxName = (d) => (d.name_en ? (LANG === 'ar' ? d.name_ar : d.name_en) : d.description);
const labStepKey = { to_send: 'labStepToSend', sent: 'labStepSent', received: 'labStepReceived', fitted: 'labStepFitted' };
// WEB-38: what the program itself wrote in English is said in the screen's language; what somebody typed stays as typed. A declined option's
// reason is written by db/plan-options.js; the Arabic name of a lab work named from a list comes in the copy (main/phone-sync/exporter.js).
const declinedWhy = (x) => (x.declined_reason === 'Another option was chosen' ? t('otherOptionChosen') : x.declined_reason);
const labName = (o) => (LANG === 'ar' && o.description_ar) || o.description;
const inWords = (P) => ({ ...P, treatments: P.treatments.map((x) => ({ ...x, declined_reason: declinedWhy(x) })), labOrders: P.labOrders.map((o) => ({ ...o, description: labName(o) })) });

async function openPatient(id, tab = 'chart') {
  const data = await A.copy.patient(id);
  if (!data) { toast(t('m_patientGone'), true); return; }
  releaseBlobs();
  // WEB-22: another patient (or the patient page opened from elsewhere) starts at its top; on an iPad the list stays beside it,
  // so the page was left where the last patient was scrolled to, with the name hidden under the top bar. A redraw of the same patient keeps its place.
  const fresh = A.screen !== 'patient' || A.pid !== id;
  A.pid = id; A.pdata = data; A.tab = TABS.some((x) => x[0] === tab) ? tab : 'chart'; A.ptool = { tooth: '', cat: 'all' };   // (PH-19: the smart search opens the tab that answers)
  // the patient is a page of its own: the phone's Back button (or swipe) returns to the screen it was opened from (PH-23)
  closeSheet();
  if (A.screen !== 'patient') { A.from = A.screen; backPush('patient'); }
  A.screen = 'patient'; A.enter = true; render();
  if (fresh) window.scrollTo(0, 0);
}

function heroHtml() {
  const P = A.pdata, p = P.p, e = indexById().get(p.id) || {};
  const chips = [`<span class="chip">${icon('tag')}${esc(t('idLabel', p.id))}</span>`];
  if (p.birthday) chips.push(`<span class="chip">${icon('gift')}${esc(fmtDate(p.birthday))} · ${t('years', ageOf(p.birthday))}</span>`);
  else if (ageShown(p) !== null) chips.push(`<span class="chip">${icon('user')}${t('years', ageShown(p))}</span>`);
  if (p.gender) chips.push(`<span class="chip">${icon('user')}${t(p.gender)}</span>`);
  if (p.status === 'inactive' || p.status === 'archived') chips.push(`<span class="chip">${t('pst_' + p.status)}</span>`);   // PAT-10
  const recall = (P.calls || []).filter((c) => c.source === 'recall' && c.status === 'pending').sort((a, b) => a.date.localeCompare(b.date))[0];
  if (recall) chips.push(`<span class="chip">${icon('calendar')}${t('nextRecall', fmtDate(recall.date))}</span>`);
  const nextVisit = (P.appts || []).filter((a) => ACTIVE_VISIT.includes(a.status) && `${a.date}`.localeCompare(isoToday()) >= 0).sort((a, b) => `${a.date} ${a.time || ''}`.localeCompare(`${b.date} ${b.time || ''}`))[0];
  if (nextVisit) chips.push(`<span class="chip">${icon('calendar')}${t('m_nextVisit', `${dayLabel(nextVisit.date)}${nextVisit.time ? ' ' + nextVisit.time : ''}`)}</span>`);
  const digits = e.ph || '';
  return `<section class="hero" style="background:linear-gradient(rgba(0,0,0,.3), rgba(0,0,0,.3)), linear-gradient(135deg, ${colorOf(p.name)}, #5e5ce6)">
    <div class="hero-main"><button class="hero-back" data-act="backToList" aria-label="${esc(t('m_back'))}">${icon('back', 'flip')}</button>${avatar(p.name, 'xl')}<div><h1>${esc(p.name)}</h1><div class="chips">${chips.join('')}</div></div></div>
    ${p.phone ? `<div class="hero-actions"><a class="btn light" href="tel:+${esc(digits)}">${icon('phone')}${t('m_call')}</a>${digits ? `<a class="btn light" href="https://wa.me/${esc(digits)}" target="_blank" rel="noopener">${icon('send')}${t('m_whatsapp')}</a>` : ''}<span class="phone-num" dir="ltr">${esc(p.phone)}</span></div>` : ''}
    <div class="hero-actions desk-hero"><button class="btn light" data-act="deskBook" data-pid="${p.id}">${icon('calendar')}${t('m_deskBook')}</button>${mayDo('payment.add') ? `<button class="btn light" data-act="deskPay" data-pid="${p.id}">${icon('dollar')}${t('m_deskCollect')}</button>` : ''}</div></section>
    ${alertBanner(p.alerts)}
    ${p.warning ? `<div class="warn-banner" role="note"><b>${icon('alert')}${t('fWarning')}</b><span>${esc(p.warning)}</span></div>` : ''}
    ${p.emergency_phone || p.emergency_name ? `<div class="em-row">${icon('user')}<span>${esc(t('emergencyChip', [p.emergency_name, p.emergency_relation].filter(Boolean).join(' · ') || '—'))}</span>${p.emergency_phone ? `<a class="btn small ghost" href="tel:${esc(String(p.emergency_phone).replace(/[^\d+]/g, ''))}">${icon('phone')}${t('m_call')}</a>` : ''}</div>` : ''}`;
}

function moneyHtml() {
  const P = A.pdata, p = P.p;
  const pct = p.net > 0 ? Math.max(0, Math.min(100, Math.round((p.paid / p.net) * 100))) : 0;
  const tile = (c, lbl, val, extra = '') => `<div class="m-tile ${extra}" style="--c:${c}"><div class="lbl">${lbl}</div><div class="val">${val}</div></div>`;
  const discLabel = p.discount_type === 'percent' && p.discount_value > 0 ? `${t('mDiscount')} (${fmtNum(p.discount_value)}%)` : t('mDiscount');
  return `<section class="money main">${tile('var(--indigo)', t('mNet'), money(p.net))}${tile('var(--green)', t('mPaid'), money(p.paid))}${tile(p.remaining > 0 ? 'var(--orange)' : 'var(--green)', p.remaining < 0 ? t('mCredit') : t('mRemaining'), money(Math.abs(p.remaining)))}</section>
    ${p.discount > 0 ? `<section class="money sub">${tile('var(--blue)', t('mTotal'), money(p.total))}${tile('var(--purple)', discLabel, '−' + money(p.discount))}</section>` : ''}
    ${p.net > 0 ? `<div class="progress"><i style="width:${pct}%"></i></div><div class="progress-note">${p.remaining <= 0 ? '✅ ' + t('paidInFull') : t('percentPaid', pct)}</div>` : ''}`;
}

function tabsHtml() {
  const P = A.pdata;
  const counts = { chart: P.diagnoses.filter(dxLive).length, plan: P.treatments.filter((x) => x.status !== 'done' && x.status !== 'declined').length,
    lab: P.labOrders.filter((o) => o.status !== 'fitted').length, photos: P.photos.length,
    followup: P.calls.filter((c) => c.status === 'pending').length + P.appts.filter((a) => ACTIVE_VISIT.includes(a.status)).length };
  return `<div class="tabs" role="tablist">${TABS.map(([k, ic, key]) => `<button class="tab ${A.tab === k ? 'on' : ''}" role="tab" aria-selected="${A.tab === k}" data-act="tab" data-tab="${k}">${icon(ic)}${t(key)}${counts[k] ? `<span class="count">${counts[k]}</span>` : ''}</button>`).join('')}</div>`;
}

function screenPatient() {
  if (!A.pdata) return `<p class="empty">${t('m_pickPatient')}</p>`;
  return `${heroHtml()}${moneyHtml()}${tabsHtml()}<div class="tab-body" id="tab-body">${tabBody()}</div>`;
}
const tabBody = () => ({ chart: chartTab, plan: planTab, lab: labTab, billing: billingTab, photos: photosTab, followup: followTab, timeline: () => `<section class="card">${timelineHtml(timelineOf(inWords(A.pdata)), A.tlf || 'all')}</section>`, details: detailsTab }[A.tab])();   // PAT-02: the timeline

// ---- chart
function toothItems() {
  const P = A.pdata, by = {};
  const add = (tooth, item) => { if (tooth) (by[tooth] = by[tooth] || []).push(item); };
  // CLN-10 (as on the computer): a diagnosis that is resolved, or whose treatment is done, is history: the list keeps it, the tooth shows the work
  for (const d of P.diagnoses.filter(dxLive)) add(d.tooth, { visual: d.visual || 'generic', color: d.color || '#8b5e34', status: 'finding', surfaces: d.surfaces });
  for (const x of P.treatments) {
    add(x.tooth, { visual: x.visual || 'generic', color: x.color || '#98989d', status: x.status, surfaces: x.surfaces, pontic: !!x.pontic });
    if (x.bridge_id && x.visual !== 'bridge') add(x.tooth, { visual: 'bridge', color: x.color || '#98989d', status: x.status });   // CLN-01c
  }
  return by;
}
function chartTab() {
  const by = toothItems(), P = A.pdata;
  const hasImg = (n) => P.photos.some((ph) => String(ph.tooth) === String(n));
  const tooth = (n, lower, baby) => {
    const r = toothMarks(n, by[n] || []);
    return `<button class="tooth ${toothKind(n)} ${lower ? 'lower' : ''} ${baby ? 'primary' : ''} ${r.gone ? 'gone' : ''} ${hasImg(n) ? 'has-img' : ''} ${A.ptool.tooth === String(n) ? 'selected' : ''}" data-act="tooth" data-t="${n}" data-sig="${esc(r.sig)}" aria-label="${esc(t('tooth'))} ${esc(TN(n))}">
      <svg viewBox="0 0 24 40">${r.svg}</svg><span>${esc(TN(n))}</span><svg class="occ" viewBox="0 0 24 24" aria-hidden="true">${occlusalView(n, by[n] || []).svg}</svg><i class="dots">${r.dotsHtml}</i></button>`;   // PH-23c: the biting surface as on the computer
  };
  const arch = ([nums, lower, baby]) => `<div class="arch ${baby ? 'primary' : ''}">${nums.slice(0, nums.length / 2).map((n) => tooth(n, lower, baby)).join('')}<i class="mid"></i>${nums.slice(nums.length / 2).map((n) => tooth(n, lower, baby)).join('')}</div>`;
  const rows = chartRows(dentitionOf(P.p, ageShown(P.p)), [...P.diagnoses, ...P.treatments].map((x) => x.tooth).filter(Boolean));   // CLN-01b
  const dentures = P.treatments.filter((x) => x.group_key === 'denture' && x.status !== 'declined').map((x) => `<span class="dent-badge ${x.status}" style="--c:${x.color || '#a2845e'}"><i></i>${x.notes && ARCH_KEYS[x.notes] ? `${t(ARCH_KEYS[x.notes])} · ` : ''}${esc(trName(x))} · ${t(txStatusKey(x.status))}</span>`).join('');
  return `<section class="card chart-card"><div class="dxr-start-row"><button class="btn dxr-start" data-act="dxRound">${icon('play')}${t('dxrStart')}</button></div><p class="muted center">${t('m_chartHint')}</p>
    <div class="chart">${TOOTH_DEFS}<div class="side-labels"><span>${t('sideRight')}</span><span>${t('sideLeft')}</span></div><div class="arch-label">${t('upper')}</div>${rows.filter((r) => !r[1]).map(arch).join('')}${rows.filter((r) => r[1]).map(arch).join('')}<div class="arch-label">${t('lower')}</div></div>
    ${dentures ? `<div class="denture-badges">${dentures}</div>` : ''}
    <div class="legend"><span><i class="lg-dx"></i>${t('legendDx')}</span><span><i class="lg-planned"></i>${t('legendPlanned')}</span><span><i class="lg-done"></i>${t('legendDone')}</span><small class="lg-note">${t('legendColour')}</small></div></section>
    <section class="card"><h3>${t('dxTitle')}</h3>${P.diagnoses.length ? P.diagnoses.map((d) => `<div class="row"><i class="dot" style="background:${d.color || '#8b5e34'}"></i><span class="grow"><b>${esc(dxName(d))}${d.tooth ? `<span class="tooth-badge">${esc(TN(d.tooth))}${d.surfaces ? ' ' + esc(surfLabel(d.tooth, d.surfaces)) : ''}</span>` : ''}</b><small class="muted">${[d.needs ? `${t('needsLbl')}: ${d.needs}` : '', d.rec_name_en ? `→ ${LANG === 'ar' ? d.rec_name_ar : d.rec_name_en}` : '', d.date ? fmtDate(d.date) : ''].filter(Boolean).map(esc).join(' · ')}</small></span>${pill(dxLive(d) ? 'owe' : 'ok', t(dxStatusKey(d)))}</div>`).join('') : `<p class="empty">${t('m_noDiagnoses')}</p>`}</section>`;
}
ACT.tooth = (el) => {
  const n = el.dataset.t, P = A.pdata;
  A.ptool.tooth = n;
  $$('.tooth').forEach((b) => b.classList.toggle('selected', b.dataset.t === n));
  const dx = P.diagnoses.filter((d) => String(d.tooth) === n), tx = P.treatments.filter((x) => String(x.tooth) === n);
  const photos = P.photos.filter((ph) => String(ph.tooth) === n);
  openSheet(`<h3>${t('tooth')} ${esc(TN(n))}</h3>
    ${!dx.length && !tx.length && !photos.length ? `<p class="empty">${t('m_nothingOnTooth')}</p>` : ''}
    ${dx.length ? `<h4>${t('m_findings')}</h4>${dx.map((d) => `<div class="row"><i class="dot" style="background:${d.color || '#8b5e34'}"></i><span class="grow"><b>${esc(dxName(d))}</b><small class="muted">${d.needs ? esc(d.needs) : ''}</small></span>${pill(dxLive(d) ? 'owe' : 'ok', t(dxStatusKey(d)))}</div>`).join('')}` : ''}
    ${tx.length ? `<h4>${t('m_treatments')}</h4>${tx.map((x) => `<div class="row"><i class="dot" style="background:${x.color || '#98989d'}"></i><span class="grow"><b>${esc(trName(x))}</b><small class="muted">${esc(txDate(x))}</small></span><span class="amt">${money(x.clinic_charge)}</span>${pill(({ planned: 'owe', agreed: 'info', scheduled: 'pink', done: 'ok', declined: 'gray' })[x.status], t(txStatusKey(x.status)))}</div>`).join('')}` : ''}
    ${photos.length ? `<h4>${t('m_toothPhotos')}</h4><div class="thumbs">${photos.map(thumbHtml).join('')}</div>` : ''}
    <div class="sheet-actions"><button class="btn ghost" data-sheet="close">${t('m_close')}</button></div>`, { cls: 'tall' });
  loadThumbs();
};

// ---- plan
const txDate = (x) => fmtDate(x.status === 'done' ? x.done_date : x.status === 'scheduled' ? x.scheduled_date : x.status === 'agreed' ? x.agreed_date : x.status === 'declined' ? x.declined_date || '' : '');
function planTab() {
  const P = A.pdata, rows = [...P.treatments].sort((a, b) => (a.tooth ? Number(a.tooth) : 999) - (b.tooth ? Number(b.tooth) : 999) || a.id - b.id);
  if (!rows.length) return `<section class="card"><p class="empty">${t('noTreatments')}</p></section>`;
  // WEB-30, as on the computer: of a set of options only the first still proposed counts in the estimate
  const counted = (x) => !(x.option_of && x.status === 'planned' && rows.some((o) => o.option_of === x.option_of && o.status === 'planned' && o.option_rank < x.option_rank));
  const live = rows.filter((x) => x.status !== 'declined'), billed = live.filter((x) => x.accepted), proposed = live.filter((x) => !x.accepted && counted(x));
  const discount = sumOf(billed, 'discount_share');
  const discRow = (n) => `<div><dt>${t('mDiscount')}</dt><dd>−${money(n)}</dd></div>`;
  // the diagnosis by its name in the screen's language, from the patient's list of diagnoses
  const diagnosisOf = (x) => { const d = P.diagnoses.find((y) => y.id === x.diagnosis_id); return (d && dxName(d)) || x.diagnosis_text; };
  const card = (x) => `<div class="tx ${x.status === 'declined' ? 'dim' : ''}"><div class="tx-head">${x.tooth ? `<span class="tooth-badge">${esc(TN(x.tooth))}${x.surfaces ? ' ' + esc(surfLabel(x.tooth, x.surfaces)) : ''}${x.bridge_id ? ' · ' + esc(t(x.pontic ? 'ponticShort' : 'bridgeShort')) : ''}</span>` : `<span class="muted">${t('general')}</span>`}${x.phase ? ` <span class="pill">${esc(t('phase_' + x.phase))}</span>` : ''}${x.option_of ? ` <span class="pill">${esc(t('optionN', 'ABCD'[(x.option_rank || 1) - 1]))}</span>` : ''}
      <b><i class="dot" style="background:${x.color || '#98989d'}"></i>${esc(trName(x))}${x.group_key === 'denture' && x.notes && ARCH_KEYS[x.notes] ? ` · ${t(ARCH_KEYS[x.notes])}` : ''}</b>
      ${pill(({ planned: 'owe', agreed: 'info', scheduled: 'pink', done: 'ok', declined: 'gray' })[x.status], t(txStatusKey(x.status)))}</div>
      ${x.diagnosis_text ? `<small class="muted">${t('colDiagnosis')}: ${esc(diagnosisOf(x))}</small>` : ''}${txDate(x) ? `<small class="muted">${esc(txDate(x))}</small>` : ''}${x.status === 'declined' && x.declined_reason ? `<small class="muted">${t('dcWhy', esc(declinedWhy(x)))}</small>` : ''}
      <dl class="amounts"><div><dt>${t('colClinic')}</dt><dd>${money(x.clinic_charge)}</dd></div>${x.discount_share > 0 ? discRow(x.discount_share) : ''}${x.lab_cost ? `<div class="lab"><dt>${t('colLab')}</dt><dd>${money(x.lab_cost)}</dd></div>` : ''}
        <div><dt>${t('colTotal')}</dt><dd>${money(x.total)}</dd></div>${paidOn(x) ? `<div><dt>${t('colPaid')}</dt><dd>${money(paidOn(x))}</dd></div>` : ''}
        ${x.status !== 'declined' && x.status !== 'planned' ? `<div class="${x.remaining > 0 ? 'owed' : ''}"><dt>${t('colRemaining')}</dt><dd>${money(x.remaining)}</dd></div>` : ''}</dl></div>`;
  return GROUPS.map((g) => { const list = rows.filter((x) => g.of.includes(x.status)); return list.length ? `<section class="card tx-group g-${g.key}"><h3><span class="gh-dot"></span>${t(g.title)}<span class="count">${list.length}</span></h3><p class="muted small">${t(g.hint)}</p>${list.map(card).join('')}</section>` : ''; }).join('')
    + `<section class="card totals">${proposed.length ? `<div class="row"><span class="grow">${t('estimateRow')}</span><b>${money(sumOf(proposed, 'clinic_charge'))}</b></div>` : ''}
      <div class="row"><span class="grow">${t('billedRow')}</span><b>${money(sumOf(billed, 'clinic_charge'))}</b></div>${discount > 0 ? `<div class="row"><span class="grow">${t('mDiscount')}</span><b>−${money(discount)}</b></div>` : ''}<div class="row"><span class="grow">${t('colPaid')}</span><b>${money(billed.reduce((n, x) => n + paidOn(x), 0))}</b></div>
      <div class="row"><span class="grow">${t('colRemaining')}</span><b>${money(sumOf(billed, 'remaining'))}</b></div></section>`;
}

// ---- lab work (the lab's money is the clinic's own cost: shown apart, in teal)
const labLeft = (o) => Math.round(o.lab_remaining * 100) / 100 + 0;   // WEB-30: to the piastre (no "owes 0" or "-0")
function labTab() {
  const orders = A.pdata.labOrders;
  if (!orders.length) return `<section class="card"><p class="empty">${t('m_noLab')}</p></section>`;
  const p = A.pdata.p, waiting = orders.filter((o) => o.status === 'to_send' || o.status === 'sent').length, ready = orders.filter((o) => o.status === 'received').length;
  const tile = (lbl, val) => `<div class="m-tile lab" style="--c:var(--lab)"><div class="lbl">${lbl}</div><div class="val">${val}</div></div>`;
  const summary = !mayDo('lab.money') ? `<p class="count-line">${t('labChip', waiting, ready)}</p>` : `<section class="money money-lab">${tile(t('labTotalTile'), money(p.lab_total))}${tile(t('labPaidTile'), money(p.lab_paid))}${tile(t('labOutstandingTile'), money(p.lab_remaining))}</section><p class="count-line">${t('labChip', waiting, ready)}</p>`;
  // the treatment the work is for, by its name in the screen's language (as on the plan)
  const forTx = (o) => { const x = A.pdata.treatments.find((y) => y.id === o.treatment_id); return x ? trName(x) : o.treatment_description; };
  return summary + orders.map((o) => `<section class="card lab-card"><div class="tx-head"><b>${esc(labName(o))}</b>${pill('lab', t(labStepKey[o.status] || 'labStepToSend'))}</div>
    <small class="muted">${[o.lab_name ? esc(o.lab_name) : '', o.treatment_description ? t('m_labFor', esc(forTx(o))) : '', o.tooth ? esc(TN(o.tooth)) : '', o.expected_date ? t('m_expectedOn', esc(fmtDate(o.expected_date))) : ''].filter(Boolean).join(' · ')}</small>
    ${!mayDo('lab.money') ? '' : `<dl class="amounts"><div class="lab"><dt>${t('colLab')}</dt><dd>${money(o.lab_cost)}</dd></div><div><dt>${t('colPaid')}</dt><dd>${money(o.lab_paid)}</dd></div><div class="${labLeft(o) > 0 ? 'owed' : ''}"><dt>${t('colRemaining')}</dt><dd>${money(labLeft(o))}</dd></div></dl>`}
    ${(o.payments || []).map((x) => `<div class="row small"><span class="grow">${esc(fmtDate(x.date))}</span><b>${money(x.amount)}</b></div>`).join('')}</section>`).join('');
}

// ---- billing
// PH-18 (BIL-05): the running instalment plan, read only. The state of each part is worked out again from the phone's date, with the
// computer's rule: paid, late (its day has passed), due soon (within 7 days), partly paid, to pay.
const INST_PILL = { paid: 'ok', part: 'info', soon: 'owe', due: 'gray', late: 'late' };
function instState(i, today) {
  if (i.left <= 0.004) return 'paid';
  if (i.due_date < today) return 'late';
  const d = parseISO(today); d.setDate(d.getDate() + 7);
  return i.due_date <= toISO(d) ? 'soon' : i.paid > 0 ? 'part' : 'due';
}
function instalmentHtml(plan) {
  if (!plan) return '';
  const today = isoToday(), items = plan.items.map((i) => ({ ...i, state: instState(i, today) }));
  const late = items.filter((i) => i.state === 'late').length, finished = items.every((i) => i.state === 'paid');
  return `<section class="card inst-card"><h3>${t('instTitle')}</h3>
    <p><b>${t('instSummary', money(plan.total), money(plan.paid), money(plan.left))}</b>${late ? ` ${pill('late', t('instLateN', late))}` : ''}${finished ? ` ${pill('ok', t('instFinished'))}` : ''}</p>
    ${plan.note ? `<p class="muted">${esc(plan.note)}</p>` : ''}
    ${items.map((i) => `<div class="row"><span class="grow"><b>${i.kind === 'down' ? t('instDown') : t('instN', i.n)} · ${money(i.amount)}</b><small class="muted">${esc(fmtDate(i.due_date))}${i.paid && i.state !== 'paid' ? ` · ${t('colPaid')} ${money(i.paid)}` : ''}</small></span>${pill(INST_PILL[i.state], t('inst_' + i.state))}</div>`).join('')}
    <p class="muted small">${t('instHow', esc(fmtDate(plan.start_date)))}</p></section>`;
}
function billingTab() {
  const P = A.pdata, p = P.p;
  const txName = (id) => { const x = P.treatments.find((r) => r.id === id); return x ? `${trName(x)}${x.tooth ? ' · ' + TN(x.tooth) : ''}` : ''; };
  return `${p.estimate > 0 ? `<section class="card estimate-card"><p><b>${t('estimateLabel')}: ${money(p.estimate)}</b></p><p class="muted">${t('estimateHint')}</p></section>` : ''}
    ${p.discount_value > 0 ? `<section class="card"><div class="row"><span class="grow">${t('m_discountLbl')}</span><b>${p.discount_type === 'percent' ? fmtNum(p.discount_value) + '%' : money(p.discount_value)}</b></div></section>` : ''}
    ${instalmentHtml(P.instalment)}
    <section class="card"><h3>${t('paymentsTitle')}</h3>${P.payments.length ? P.payments.map((x) => `<div class="row"><span class="grow"><b>${money(x.amount)}</b>${x.amount < 0 ? ` ${pill('late', t('refundPill'))}` : ''}<small class="muted">${esc(fmtDate(x.date))} · ${t(x.method || 'cash')} · ${x.treatment_id ? esc(txName(x.treatment_id)) : t('generalPayment')}${x.note ? ' · ' + esc(x.note) : ''}</small></span></div>`).join('') : `<p class="empty">${t('noPayments')}</p>`}</section>`;
}

// ---- follow-up
function followTab() {
  const P = A.pdata, today = isoToday();
  const appts = [...P.appts].sort((a, b) => `${b.date} ${b.time || ''}`.localeCompare(`${a.date} ${a.time || ''}`));
  const upcoming = appts.filter((a) => ACTIVE_VISIT.includes(a.status) && a.date >= today).reverse(), past = appts.filter((a) => !upcoming.includes(a));
  const row = (a) => `<div class="row"><span class="grow"><b>${esc(fmtDate(a.date))}${a.time ? ' · ' + esc(a.time) : ''}</b><small class="muted">${esc(a.reason || '')}</small></span>${pill('st-' + a.status, t('st_' + a.status))}</div>`;
  const calls = [...P.calls].sort((a, b) => (a.status === b.status ? a.date.localeCompare(b.date) : a.status === 'pending' ? -1 : 1));
  const callRow = (c) => `<div class="row"><span class="grow"><b>${esc(fmtDate(c.date))}</b><small class="muted">${esc(callReason(c))}${c.reschedule_count ? ' · ' + t('rescheduledNote', c.reschedule_count) : ''}</small></span>${c.status === 'done' ? pill('ok', '✓ ' + t('callDonePill')) : c.date < today ? pill('late', t('overdue')) : ''}</div>`;
  if (!appts.length && !calls.length) return `<section class="card"><p class="empty">${t('m_noFollowUp')}</p></section>`;
  return `${upcoming.length ? `<section class="card"><h3>${t('upcomingAppts')}</h3>${upcoming.map(row).join('')}</section>` : ''}
    ${calls.length ? `<section class="card"><h3>${t('m_calls')}</h3>${calls.map(callRow).join('')}</section>` : ''}
    ${past.length ? `<section class="card"><h3>${t('m_visits')}</h3>${past.map(row).join('')}</section>` : ''}`;
}

// ---- details
function detailsTab() {
  const P = A.pdata, p = P.p, med = (P.medical && P.medical.rows) || [];
  const names = (kind) => med.filter((r) => r.option_id && r.kind === kind).map((r) => (LANG === 'ar' ? r.name_ar : r.name_en));
  const field = (label, value) => (value ? `<div class="kv"><dt>${label}</dt><dd>${value}</dd></div>` : '');
  const list = (arr) => arr.map((x) => `<span class="med-chip">${esc(x)}</span>`).join('');
  const other = (kind) => med.filter((r) => !r.option_id && r.kind === kind && r.other_text).map((r) => esc(r.other_text)).join(' · ');
  return `<section class="card"><dl>${field(t('m_phoneLbl'), p.phone ? `<span dir="ltr">${esc(p.phone)}</span>` : '')}${field(t('m_emailLbl'), p.email ? `<span dir="ltr">${esc(p.email)}</span>` : '')}
    ${field(t('m_birthLbl'), p.birthday ? `${esc(fmtDate(p.birthday))} · ${t('years', ageOf(p.birthday))}` : ageShown(p) !== null ? t('years', ageShown(p)) : '')}${field(t('m_genderLbl'), p.gender ? t(p.gender) : '')}
    ${field(t('m_addressLbl'), esc(p.address))}${field(t('m_registeredLbl'), p.created_at ? esc(fmtDate(p.created_at.slice(0, 10))) : '')}</dl></section>
    <section class="card"><dl>${field(t('m_allergiesLbl'), esc(p.allergies) + (names('allergy').length ? ' ' + list(names('allergy')) : ''))}${field(t('m_conditionsLbl'), list(names('condition')) + (other('condition') ? ' ' + other('condition') : ''))}
      ${field(t('m_medicationsLbl'), list(names('medication')))}${field(t('m_otherMedLbl'), esc((P.medical && P.medical.other_medication) || ''))}${field(t('m_historyLbl'), esc(p.medical_history))}${field(t('m_notesLbl'), esc(p.notes))}</dl></section>`;
}

// ---- photos: small pictures (thumbnails) that are fetched when they come into view and kept encrypted on the phone
function photosTab() {
  const P = A.pdata, cat = A.ptool.cat;
  const list = P.photos.filter((ph) => cat === 'all' || (cat === 'xray' ? ph.category === 'xray' : ph.category !== 'xray')).sort((a, b) => String(b.date).localeCompare(String(a.date)) || b.id - a.id);
  const ob = A.outbox || { waiting: 0, onTheWay: 0 };
  const pending = pendingFor(A.pid, P.photos).filter((x) => cat === 'all' || (cat === 'xray' ? x.category === 'xray' : x.category !== 'xray'));
  // an account whose "add photos" is off sees no add button: the computer would refuse the picture (main/phone-sync/inbox-importer.js)
  return `<section class="card">${mayDo('photo.add') ? `<button class="btn" data-act="addPhoto">${icon('plus')}${t('m_addPhoto')}</button>` : ''}
    ${ob.waiting ? `<p class="photo-note warn">${t('m_photosWaiting', ob.waiting)}</p>` : ''}${ob.onTheWay ? `<p class="photo-note"><span class="spin"></span> ${t('m_photosOnTheWay', ob.onTheWay)}</p>` : ''}
    ${segHtml('photocat', [['all', 'm_allPhotos'], ['xray', 'm_xrays'], ['clinical', 'm_clinicalPhotos']], cat, 'photoCat', 'cat')}
    ${list.length || pending.length ? `<div class="thumbs">${pending.map(pendingThumbHtml).join('')}${list.map(thumbHtml).join('')}</div>` : `<p class="empty">${t('noPhotos')}</p>`}</section>${documentsHtml(P.documents)}`;
}
// PH-20: the patient's documents (consent forms, prescriptions, reports...), as a list: the files themselves stay on the computer
function documentsHtml(docs) {
  if (!docs || !docs.length) return '';
  const size = (n) => (n >= 1048576 ? `${fmtNum(Math.round(n / 104857.6) / 10)} MB` : `${fmtNum(Math.max(1, Math.round(n / 1024)))} KB`);
  return `<section class="card docs-card"><h3>${t('docTitle')} <span class="count">${fmtNum(docs.length)}</span></h3>
    ${docs.map((d) => `<div class="row"><span class="grow"><b>${esc(d.name)}</b><small class="muted">${[t('dk_' + (d.kind || 'other')), d.date ? fmtDate(d.date) : '', d.size ? size(d.size) : '',
      d.treatment_description || '', d.appointment_date ? fmtDate(d.appointment_date) : ''].filter(Boolean).map(esc).join(' · ')}</small>${d.note ? `<small class="muted">${esc(d.note)}</small>` : ''}</span></div>`).join('')}
    <p class="muted small">${t('m_docOnComputer')}</p></section>`;
}
// PH-16: a photo just sent shows at once, from the small copy kept in memory, until the computer's own copy of it arrives
const pendingThumbHtml = (x) => `<div class="thumb pending" aria-label="${esc(t('m_photoSending'))}"><img src="${esc(x.thumb)}" alt=""><span class="spin"></span>
  <i class="kind ${x.category === 'xray' ? 'xr' : ''}">${x.category === 'xray' ? esc(t('m_xrayShort')) : ''}${x.tooth ? (x.category === 'xray' ? ' ' : '') + esc(TN(x.tooth)) : ''}</i></div>`;
function pendingFor(pid, photos) {
  const have = new Set((photos || []).map((p) => p.uuid).filter(Boolean));
  A.pending = (A.pending || []).filter((x) => !have.has(x.uuid) && Date.now() - x.at < 3600000);
  return A.pending.filter((x) => x.patient_id === pid);
}
const thumbHtml = (ph) => `<button class="thumb ${ph.thumb ? '' : 'none'}" data-act="viewPhoto" data-id="${ph.id}" ${ph.thumb ? '' : 'disabled'} aria-label="${esc(ph.caption || t('tabPhotos'))}">
  ${ph.thumb ? `<img data-photo="${ph.id}" alt="" hidden><span class="spin"></span>` : `<span class="nopic">${icon('image')}<small>${t('m_noThumb')}</small></span>`}
  <i class="kind ${ph.category === 'xray' ? 'xr' : ''}">${ph.category === 'xray' ? esc(t('m_xrayShort')) : ''}${ph.tooth ? (ph.category === 'xray' ? ' ' : '') + esc(ph.tooth) : ''}</i></button>`;

const blobUrls = new Map();   // photo id -> object URL (revoked when the patient is left or the app locks)
function releaseBlobs() { for (const u of blobUrls.values()) URL.revokeObjectURL(u); blobUrls.clear(); }
function mimeOf(b) { return b[0] === 0xff && b[1] === 0xd8 ? 'image/jpeg' : b[0] === 0x89 && b[1] === 0x50 ? 'image/png' : b[0] === 0x52 && b[1] === 0x49 ? 'image/webp' : 'image/jpeg'; }
async function photoUrl(id) {
  if (blobUrls.has(id)) return blobUrls.get(id);
  const bytes = await Sync.getThumb({ keys: A.keys, cache: Platform.cache, http: Platform.http, pairing: A.pairing, mode: A.mode, photoId: id });
  if (!bytes) return null;
  const url = URL.createObjectURL(new Blob([bytes], { type: mimeOf(bytes) }));
  blobUrls.set(id, url);
  return url;
}
let thumbQueue = 0;
function loadThumbs() {
  for (const img of $$('img[data-photo]:not([data-state])')) {
    img.dataset.state = 'loading';
    const run = async () => {
      try {
        const url = await photoUrl(Number(img.dataset.photo));
        if (!img.isConnected) return;
        if (url) { img.src = url; img.hidden = false; img.nextElementSibling && img.nextElementSibling.remove(); } else { img.parentElement.classList.add('none'); }
      } catch { if (img.isConnected) { img.parentElement.classList.add('none'); img.nextElementSibling && img.nextElementSibling.remove(); } }
    };
    run();
  }
}

// the Photos tab shows the notes about photos on their way: repaint it when that changes
function repaintPhotos() { const tb = $('#tab-body'); if (tb && A.tab === 'photos' && A.pdata) { tb.innerHTML = photosTab(); loadThumbs(); } }
ACT.photoCat = (el) => { A.ptool.cat = el.dataset.cat; $('#tab-body').innerHTML = photosTab(); loadThumbs(); };
ACT.viewPhoto = async (el) => {
  const id = Number(el.dataset.id), ph = A.pdata.photos.find((x) => x.id === id);
  const v = $('#viewer'); if (v.hidden) backPush('viewer'); v.hidden = false; document.body.classList.add('viewer-open');
  v.innerHTML = `<button class="viewer-close" data-act="closeViewer" aria-label="${esc(t('m_close'))}">${icon('x')}</button><div class="viewer-stage" id="viewer-stage"><span class="spin big"></span></div>
    <div class="viewer-cap">${ph && ph.caption ? `<b>${esc(ph.caption)}</b> ` : ''}<small>${ph ? esc([ph.category === 'xray' ? t('m_xrays') : '', ph.tooth ? `${t('tooth')} ${ph.tooth}` : '', fmtDate(ph.date)].filter(Boolean).join(' · ')) : ''}</small></div>`;
  try {
    const url = await photoUrl(id);
    if (!url) throw new Error('none');
    $('#viewer-stage').innerHTML = `<img id="viewer-img" src="${url}" alt="">`; setupZoom($('#viewer-img'), $('#viewer-stage'));
  } catch { $('#viewer-stage').innerHTML = `<p class="viewer-msg">${t('m_photoFailed')}</p>`; }
};
const clearViewer = () => { const v = $('#viewer'); v.hidden = true; v.innerHTML = ''; document.body.classList.remove('viewer-open'); };
ACT.closeViewer = () => { const open = !$('#viewer').hidden; clearViewer(); if (open) backDrop('viewer'); };
Back.on.viewer = clearViewer;

// pinch with two fingers, double tap to zoom in and out, drag when zoomed
function setupZoom(img, stage) {
  let scale = 1, x = 0, y = 0; const pts = new Map(); let startDist = 0, startScale = 1, last = null, lastTap = 0;
  const apply = () => { img.style.transform = `translate(${x}px, ${y}px) scale(${scale})`; };
  const reset = () => { scale = 1; x = y = 0; apply(); };
  stage.style.touchAction = 'none';
  stage.onpointerdown = (e) => {
    stage.setPointerCapture(e.pointerId); pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pts.size === 2) { const [a, b] = [...pts.values()]; startDist = Math.hypot(a.x - b.x, a.y - b.y); startScale = scale; }
    else { last = { x: e.clientX, y: e.clientY }; const now = Date.now(); if (now - lastTap < 300) { scale === 1 ? (scale = 2.5) : reset(); apply(); } lastTap = now; }
  };
  stage.onpointermove = (e) => {
    if (!pts.has(e.pointerId)) return;
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pts.size === 2) { const [a, b] = [...pts.values()]; scale = Math.max(1, Math.min(6, startScale * Math.hypot(a.x - b.x, a.y - b.y) / (startDist || 1))); apply(); }
    else if (scale > 1 && last) { x += e.clientX - last.x; y += e.clientY - last.y; last = { x: e.clientX, y: e.clientY }; apply(); }
  };
  stage.onpointerup = stage.onpointercancel = (e) => { pts.delete(e.pointerId); if (scale === 1) { x = y = 0; apply(); } last = null; };
  stage.onwheel = (e) => { e.preventDefault(); scale = Math.max(1, Math.min(6, scale * (e.deltaY < 0 ? 1.15 : 0.87))); if (scale === 1) { x = y = 0; } apply(); };
}

// ---- actions
ACT.openPatient = (el) => openPatient(Number(el.dataset.id));
// back from a patient: to the screen it was opened from (Today, a chat, the list)
const showList = () => {
  releaseBlobs(); A.pdata = null; A.pid = null;
  A.screen = ['today', 'chats', 'chat'].includes(A.from) && !(A.from === 'chat' && !A.chatKey) ? A.from : 'patients'; A.from = null; A.enter = true; render();
};
ACT.backToList = () => { if (backOpen('patient')) backDrop('patient'); showList(); };
Back.on.patient = () => { if (A.screen === 'patient' && A.pairing) showList(); };
// PAT-02: the timeline's filter; an item opens its tab
ACT.tlFilter = (el) => { A.tlf = el.dataset.v; $('#tab-body').innerHTML = tabBody(); };
ACT.tlGo = (el) => ACT.tab(el);
ACT.tab = (el) => { A.tab = el.dataset.tab; closeSheet(); $$('.tab').forEach((b) => { b.classList.toggle('on', b.dataset.tab === A.tab); b.setAttribute('aria-selected', b.dataset.tab === A.tab); }); $('#tab-body').innerHTML = tabBody(); if (A.tab === 'photos') loadThumbs(); };

// ---- adding a photo (the phone camera or the gallery): the picture is prepared here, sent to the computer by the outbox
const SITUATIONS = ['initial', 'before', 'during', 'after', 'followup', 'other'];
let draft = null;   // { bytes, preview, category }
let photoFor = null;   // { id, name } when the photo was started from the camera button; null = the open patient
function releaseDraft() { if (draft && draft.preview) URL.revokeObjectURL(draft.preview); draft = null; }
const photoPatientId = () => (photoFor ? photoFor.id : A.pid);
// the tooth numbers as small buttons (one tap, tap again to clear); the chosen number sits in the hidden field #ph-tooth
const TOOTH_ROWS = [[18, 17, 16, 15, 14, 13, 12, 11], [21, 22, 23, 24, 25, 26, 27, 28], [48, 47, 46, 45, 44, 43, 42, 41], [31, 32, 33, 34, 35, 36, 37, 38],
  [55, 54, 53, 52, 51], [61, 62, 63, 64, 65], [85, 84, 83, 82, 81], [71, 72, 73, 74, 75]];   // CLN-01b: the baby teeth too
const toothGrid = (current) => `<input type="hidden" id="ph-tooth" value="${esc(current)}"><div class="tooth-grid" role="group" aria-label="${esc(t('m_photoTooth'))}">${TOOTH_ROWS.map((row) => `<div>${row.map((n) => `<button type="button" class="tg ${String(n) === String(current) ? 'on' : ''}" data-act="photoTooth" data-tooth="${n}">${esc(TN(n))}</button>`).join('')}</div>`).join('')}</div>`;
function addPhotoHtml() {
  const kind = (draft && draft.category) || 'clinical';
  return `<h3>${t('m_addPhoto')}</h3>
    ${photoFor ? `<div class="photo-for"><span>${t('m_photoFor')}</span><b>${esc(photoFor.name)}</b><button type="button" class="link" data-act="photoChange">${t('m_photoChange')}</button></div>` : ''}
    <div class="photo-source"><button class="btn" data-act="pickCam">${icon('camera')}${t('m_takePhoto')}</button><button class="btn ghost" data-act="pickGallery">${icon('folder')}${t('m_choosePhoto')}</button></div>
    <input type="file" id="ph-cam" accept="image/*" capture="environment" hidden><input type="file" id="ph-gal" accept="image/*" hidden>
    <div class="photo-preview" id="ph-preview">${draft ? `<img src="${draft.preview}" alt="">` : ''}</div>
    <div class="field"><span>${t('m_photoType')}</span><div class="choice"><button class="choice-btn ${kind === 'xray' ? 'on' : ''}" data-act="photoKind" data-kind="xray">${t('m_xrays')}</button><button class="choice-btn ${kind === 'clinical' ? 'on' : ''}" data-act="photoKind" data-kind="clinical">${t('m_clinicalPhotos')}</button></div></div>
    <div class="field"><span>${t('m_photoTooth')}</span>${toothGrid(photoFor ? '' : A.ptool.tooth)}</div>
    <label class="field"><span>${t('m_photoSituation')}</span><select id="ph-sit"><option value="">${t('m_noSituation')}</option>${SITUATIONS.map((x) => `<option value="${x}">${t('sit_' + x)}</option>`).join('')}</select></label>
    <label class="field"><span>${t('m_photoNote')}</span><input id="ph-note" maxlength="200" autocomplete="off"></label>
    <p class="error-line" id="ph-err" hidden></p>
    <div class="sheet-actions"><button class="btn ghost" data-sheet="close">${t('m_cancel')}</button><button class="btn" data-act="photoSend" id="ph-send" ${draft ? '' : 'disabled'}>${t('m_photoSend')}</button></div>`;
}
ACT.addPhoto = () => { if (!mayDo('photo.add')) return; releaseDraft(); photoFor = null; openSheet(addPhotoHtml(), { cls: 'tall' }); };
ACT.photoTooth = (el) => {
  const input = $('#ph-tooth'), same = input.value === el.dataset.tooth;
  input.value = same ? '' : el.dataset.tooth;
  $$('[data-act="photoTooth"]').forEach((b) => b.classList.toggle('on', !same && b === el));
};

// the camera button (on Today, Patients and a patient): on a patient it adds to that patient, elsewhere it first asks which patient
function patientPickHtml(q) {
  const today = todayIds();
  const base = A.index.slice().sort((a, b) => (today.has(b.id) - today.has(a.id)) || a.name.localeCompare(b.name));
  const rows = (String(q || '').trim() ? Search.find(A.index, q) : base).slice(0, 8);
  return rows.length
    ? rows.map((e) => `<button type="button" class="item" data-act="photoPatient" data-id="${e.id}" data-name="${esc(e.name)}">${avatar(e.name)}<span class="item-main"><b><span class="nm">${esc(e.name)}</span></b><small>${esc(e.phone || '')}${e.phone ? ' · ' : ''}${esc(t('idLabel', e.id))}</small></span></button>`).join('')
    : `<p class="empty">${t('m_photoNoPatients')}</p>`;
}
function openPatientPicker() {
  openSheet(`<h3>${t('m_quickPhoto')}</h3><label class="field"><input id="qp-q" type="search" placeholder="${esc(t('m_photoFindPatient'))}" autocomplete="off"></label><div class="pick-list" id="qp-list">${patientPickHtml('')}</div>`, { cls: 'tall' });
  const input = $('#qp-q'); let timer;
  input.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(() => { const l = $('#qp-list'); if (l) l.innerHTML = patientPickHtml(input.value); }, 100); });
  input.focus({ preventScroll: true });
}
ACT.quickPhoto = () => {
  if (!mayDo('photo.add')) return;
  if (A.pid && A.pdata && (A.screen === 'patient' || (isWide() && A.screen === 'patients'))) return ACT.addPhoto();
  releaseDraft(); photoFor = null; openPatientPicker();
};
ACT.photoChange = () => openPatientPicker();
ACT.photoPatient = (el) => { releaseDraft(); photoFor = { id: Number(el.dataset.id), name: el.dataset.name }; openSheet(addPhotoHtml(), { cls: 'tall' }); };
ACT.pickCam = () => $('#ph-cam').click();
ACT.pickGallery = () => $('#ph-gal').click();
ACT.photoKind = (el) => { if (!draft) draft = { category: 'clinical' }; draft.category = el.dataset.kind; $$('[data-act="photoKind"]').forEach((b) => b.classList.toggle('on', b === el)); };
document.addEventListener('change', async (e) => {
  if (!e.target.matches || !e.target.matches('#ph-cam, #ph-gal')) return;
  const file = e.target.files && e.target.files[0]; if (!file) return;
  const prev = $('#ph-preview'), err = $('#ph-err'); err.hidden = true; prev.innerHTML = `<span class="spin big"></span><small>${t('m_photoPreparing')}</small>`;
  try {
    const img = await Outbox.prepareImage(file);
    const kind = (draft && draft.category) || 'clinical'; releaseDraft();
    draft = { ...img, category: kind, takenAt: file.lastModified || Date.now() };
    prev.innerHTML = `<img src="${img.preview}" alt="">`; $('#ph-send').disabled = false;
  } catch { prev.innerHTML = ''; err.textContent = t('m_photoBad'); err.hidden = false; }
});
ACT.photoSend = async () => {
  if (!draft || !draft.bytes) { const err = $('#ph-err'); err.textContent = t('m_photoPickFirst'); err.hidden = false; return; }
  const d = draft, patient_id = photoPatientId();
  const body = { patient_id, category: d.category, tooth: $('#ph-tooth').value, situation: $('#ph-sit').value, caption: $('#ph-note').value, jpeg: d.bytes, takenAt: d.takenAt };
  $('#ph-send').disabled = true;
  const q = await Outbox.queue(body);
  if (d.thumb) (A.pending = A.pending || []).push({ uuid: q.uuid, patient_id, thumb: d.thumb, category: d.category, tooth: body.tooth, at: Date.now() });
  if (A.tab === 'photos' && patient_id === A.pid) repaintPhotos();   // the photo is in the list at once
  releaseDraft(); closeSheet();
  const r = await Outbox.flush().catch(async (e) => { if (e.code === 'revoked') { await eraseEverything(); A.screen = 'login'; A.notice = t('m_wasDisconnected'); render(); } return null; });
  if (!r) return;
  toast(r.refused ? t('m_photoRefused') : r.sent ? t('m_photoSent') : t('m_photoQueued'), !!r.refused);
  if (r.sent) watchArrival();
  const sentTo = patient_id; photoFor = null;
  if (A.tab === 'photos' && !['connect', 'login'].includes(A.screen) && sentTo === A.pid) { const tb = $('#tab-body'); if (tb) { tb.innerHTML = photosTab(); loadThumbs(); } }
};
