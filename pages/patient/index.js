'use strict';

// ---------- patient page ----------
// The page is built from separate parts (#hero, #money, #tabs, #tab-body) so an action repaints only what it changed.

async function loadPatient(id) {
  const [p, treatments, diagnoses, labOrders, payments, photos, appts, calls, clinic, lab, alerts, medical, tasks, picture, waiting, documents, consultations, instalments] = await Promise.all([
    api.getPatient(id), api.listTreatments(id), api.listDiagnoses(id), api.listLabOrders(id), api.listPayments(id),
    api.listPhotos(id), api.listAppointments(id), api.listCalls(id), api.listCatalog({ section: 'clinic' }), api.listCatalog({ section: 'lab' }), api.listAlerts(id), api.listPatientMedical(id),
    api.listTasks({ status: 'all', patient_id: id, limit: 60 }), api.getPatientPicture(id), api.listWaitlist({ patient_id: id }), api.listDocuments(id), api.listConsultations(id),
    api.listInstalmentPlans(id),   // BIL-05
    loadAiReady(),   // AI-05b: whether the consultation card offers the AI draft
  ]);
  P = { p, treatments, diagnoses, labOrders, payments, photos, appts, calls, alerts, medical, tasks, picture, waiting, documents, consultations, instalments };
  PT_TASKS = tasks;
  CAT = clinic; LAB = lab;
}
// SEC-01 / FIN-01: the profit is the doctor's alone; since PAT-08 it is a closed block in Billing, not a tab
const patientTabs = () => layoutShown('tabs').filter((k) => k !== 'profit');
async function openPatient(id, tab = patientTabs()[0]) {
  histLeave();
  PROFIT = null;
  S.pid = id; S.tab = tab; S.tool = freshTool(); S.pf = { cat: 'all', tooth: '', sit: '', group: 'none' };
  await loadPatient(id);
  S.page = 'patient';
  histArrive();
  render(true);
}

function renderPatient(animate) {
  const isNew = !S.pid;
  if (!isNew && !patientTabs().includes(S.tab)) S.tab = patientTabs()[0]; // a tab the doctor hid cannot be the open one
  // UI-08: a slim patient bar that stays at the top while the page scrolls; the money boxes live on the Billing tab (moneyBlock)
  setView(`<section class="hero docked" id="hero"></section>
    <div id="alerts"></div>
    ${isNew ? `<section class="card">${detailsForm()}</section><p class="muted">${t('savePatientFirst')}</p>` : `
    <div class="tabs" id="tabs" role="tablist"></div><div class="tab-body" id="tab-body"></div>`}`, animate);
  paintHero(); paintAlerts();
  if (isNew) { draftRestore(); return; }
  paintTabs(); paintBody(false);
}

// UI-08: the five money boxes and the paid bar, at the top of the Billing tab (paintMoney fills them)
const moneyBlock = () => `<div id="money"><section class="money" id="money-tiles"></section>
  <div class="estimate-note" id="money-est" hidden></div>
  <div class="progress" id="money-bar"><i data-w="0" style="width:0"></i></div><div class="progress-note" id="money-note"></div></div>`;

// UI-08: what the patient owes, in one chip of the patient bar; it opens the Billing tab
function balanceChip(p) {
  if (!(p.net > 0) && !(p.remaining < 0)) return '';
  const [cls, text] = p.remaining > 0 ? ['chip-owes', t('owes', fmtMoney(p.remaining))]
    : p.remaining < 0 ? ['chip-paid', `${t('mCredit')} ${fmtMoney(Math.abs(p.remaining))}`] : ['chip-paid', t('paidInFull')];
  return `<button type="button" class="chip chip-money ${cls}" data-act="tab" data-tab="billing">${icon('dollar')}${esc(text)}</button>`;
}

// PAT-03: the medical alerts banner, on every tab of the patient page
function paintAlerts() {
  const el = $('#alerts');
  // PAT-10: the warning that is not medical (for example "very anxious"), in amber under the medical alerts
  if (el) el.innerHTML = S.pid ? medicalStrip() + (P.p.warning ? `<div class="warn-banner" role="note"><b>${icon('alert')}${t('fWarning')}</b><span>${esc(P.p.warning)}</span></div>` : '') : '';
}

// PAT-11: everything medical in one red strip (the alerts, the conditions, the medicines, the allergies), instead of half of it in the
// patient bar (a name already said by an alert is not repeated): a dentist and an assistant look in one place before they treat
function medicalStrip() {
  const names = (kind) => ((P.medical && P.medical.rows) || []).filter((r) => r.option_id && r.kind === kind).map((r) => (LANG === 'ar' ? r.name_ar : r.name_en));
  const alerts = (P.alerts || []).map((a) => `<span class="ab-chip kind-${a.kind}">${esc(alertText(a))}</span>`);
  const said = (P.alerts || []).map((a) => alertText(a).toLowerCase()).join(' ');
  const allergy = P.p.allergies && !said.includes(String(P.p.allergies).toLowerCase()) ? [`<span class="ab-chip">${esc(t('allergiesChip', P.p.allergies))}</span>`] : [];
  const soft = [...names('condition'), ...names('medication')].filter((n) => n && !said.includes(String(n).toLowerCase())).map((n) => `<span class="ab-chip soft">${esc(n)}</span>`);
  const all = [...alerts, ...allergy, ...soft];
  return all.length ? `<div class="alert-banner" role="alert"><b>${icon('alert')}${t('alertsTitle')}</b>${all.join('')}</div>` : '';
}
// PAT-11: the next visit this patient has, for the patient bar
function nextVisit() {
  const today = isoToday();
  return (P.appts || []).filter((a) => ['scheduled', 'confirmed'].includes(a.status) && a.date >= today).sort((a, b) => (a.date + (a.time || '')).localeCompare(b.date + (b.time || '')))[0] || null;
}

function paintHero() {
  const p = P.p, isNew = !S.pid;
  const name = isNew ? t('newPatient') : p.name;
  const chips = [];
  if (!isNew) {
    chips.push(`<span class="chip chip-id">${icon('tag')}${esc(t('idLabel', p.id))}</span>`);
    if (patientTabs().includes('billing')) chips.push(balanceChip(p));
    if (p.status === 'inactive' || p.status === 'archived') chips.push(`<span class="chip chip-status">${t('pst_' + p.status)}</span>`);
    if (p.phone) chips.push(`<span class="chip chip-phone">${phoneLink(p.phone, 'on-dark')}</span>`);
    // PAT-11: age and sex in one chip; the birthday date, the e-mail and the medical facts are in Details and in the red strip
    const age = p.birthday ? ageOf(p.birthday) : ageShown(p);
    const who = [age !== null && age !== undefined ? t('years', age) : '', p.gender ? t(p.gender) : ''].filter(Boolean).join(' · ');
    if (who) chips.push(`<span class="chip" ${p.birthday ? `title="${esc(fmtDate(p.birthday))}"` : ''}>${icon(p.birthday ? 'gift' : 'user')}${esc(who)}</span>`);
    const nv = nextVisit();
    if (nv) chips.push(`<button type="button" class="chip chip-next" data-act="tab" data-tab="followup">${icon('calendar')}${esc(t('nextVisitChip', `${fmtDate(nv.date)}${nv.time ? ' ' + nv.time : ''}`))}</button>`);
    const recall = (P.calls || []).filter((c) => c.source === 'recall' && c.status === 'pending').sort((a, b) => a.date.localeCompare(b.date))[0];
    if (recall) chips.push(`<span class="chip" title="${esc(callReason(recall))}">${icon('calendar')}${t('nextRecall', fmtDate(recall.date))}</span>`);
    const waiting = P.labOrders.filter((o) => o.status === 'to_send' || o.status === 'sent').length;
    const ready = P.labOrders.filter((o) => o.status === 'received').length;
    if (waiting || ready) chips.push(`<span class="chip chip-lab">${icon('activity')}${t('labChip', waiting, ready)}</span>`);
    if (p.emergency_name || p.emergency_phone) chips.push(`<span class="chip chip-phone">${icon('user')}${esc(t('emergencyChip', [p.emergency_name, p.emergency_relation].filter(Boolean).join(' · ') || '—'))}${p.emergency_phone ? ' ' + phoneLink(p.emergency_phone, 'on-dark') : ''}</span>`);
  }
  const hero = $('#hero');
  hero.style.background = `linear-gradient(135deg, ${colorOf(p.name || 'new')}, #5e5ce6)`;
  hero.innerHTML = `<div class="top"><button class="btn ghost" data-act="goPatients">${icon('back', 'flip')}${t('back')}</button>
      ${isNew ? '' : `<span class="top-right"><button class="btn ghost" data-act="patientBook">${icon('calendar')}${t('newAppt')}</button>${p.phone ? `<button class="btn ghost" data-act="patientMessage" title="${esc(t('msgButtonTip'))}">${icon('send')}${t('msgButton')}</button>` : ''}${can('diagnosis.edit') ? `<button class="btn ghost" data-act="consStart" title="${esc(t('consRecordTip'))}">${icon('mic')}${t('consButton')}</button>` : ''}${can('admin.audit') ? `<button class="btn ghost" data-act="patientHistory" title="${esc(t('patHistTip'))}">${icon('clock')}${t('patHistory')}</button>` : ''}</span>`}</div>
    <div class="hero-main">${!isNew && P.picture ? `<span class="avatar xl pic"><img src="${esc(P.picture)}" alt=""></span>` : avatar(name, 'xl')}<div><h1>${esc(name)}</h1><div class="chips">${chips.join('')}</div></div></div>`;
}

function paintMoney(first) {
  if (!$('#money-tiles')) return;   // UI-08: only on the Billing tab
  const p = P.p;
  const pct = p.net > 0 ? Math.max(0, Math.min(100, Math.round((p.paid / p.net) * 100))) : 0;
  const settled = p.net > 0 && p.remaining <= 0;
  const tile = (c, lbl, val, extra = '') => `<div class="m-tile ${extra}" style="--c:${c}"><div class="lbl">${lbl}</div><div class="val">${val}</div></div>`;
  const discLabel = p.discount_type === 'percent' && p.discount_value > 0 ? `${t('mDiscount')} (${fmtNum(p.discount_value)}%)` : t('mDiscount');
  $('#money-tiles').innerHTML = [
    tile('var(--blue)', t('mTotal'), fmtMoney(p.total)),
    tile('var(--purple)', discLabel, p.discount > 0 ? '−' + fmtMoney(p.discount) : fmtMoney(0)),
    tile('var(--indigo)', t('mNet'), fmtMoney(p.net), 'big'),
    tile('var(--green)', t('mPaid'), fmtMoney(p.paid)),
    tile(p.remaining > 0 ? 'var(--orange)' : 'var(--green)', p.remaining < 0 ? t('mCredit') : t('mRemaining'), fmtMoney(Math.abs(p.remaining)), 'big'),
  ].join('');
  // planned treatments are an estimate for the doctor to see: not on the bill until the patient accepts
  const est = $('#money-est');
  est.hidden = !(p.estimate > 0);
  est.innerHTML = p.estimate > 0 ? `<b>${t('estimateLabel')}: ${fmtMoney(p.estimate)}</b> · ${t('estimateHint')}` : '';
  $('#money-bar').hidden = p.net <= 0;
  $('#money-note').textContent = p.net <= 0 ? '' : settled ? '✅ ' + t('paidInFull') : t('percentPaid', pct);
  const bar = $('#money-bar i'); bar.dataset.w = pct;
  if (!first) bar.style.width = pct + '%'; // updating: the CSS transition animates from the old width
}

// PAT-11: deleting a patient is rare and cannot be done by a slip any more: it is at the end of Details, not in the patient bar
const deleteZone = () => (can('patient.delete') ? `<section class="card danger-zone"><div><b>${t('deletePatient')}</b><p class="muted small-note">${t('deletePatientHint')}</p></div>
  <button class="btn danger-ghost" data-act="deletePatient">${icon('trash')}${t('deletePatient')}</button></section>` : '');

const TABS = ['chart', 'plan', 'lab', 'billing', 'photos', 'followup', 'timeline', 'details'];
function paintTabs() {
  const counts = {
    chart: P.diagnoses.filter((d) => d.status === 'open').length,
    plan: P.treatments.filter((x) => x.status !== 'done' && x.status !== 'declined').length,
    lab: P.labOrders.filter((o) => o.status !== 'fitted').length,
    photos: P.photos.length + (P.documents || []).length,
    followup: P.calls.filter((c) => c.status === 'pending').length + (P.tasks || []).filter((x) => x.status === 'open').length + P.appts.filter((a) => ['scheduled', 'confirmed', 'arrived', 'in_chair'].includes(a.status)).length,
  };
  const defs = { chart: ['activity', 'tabChart'], plan: ['check', 'tabPlan'], lab: ['tag', 'tabLab'], billing: ['card', 'tabBilling'], photos: ['image', 'tabPhotos'], followup: ['calendar', 'tabFollowUp'], timeline: ['clock', 'tabTimeline'], details: ['user', 'tabDetails'] };
  $('#tabs').innerHTML = patientTabs().map((k) => `<button class="tab ${S.tab === k ? 'on' : ''}" role="tab" data-act="tab" data-tab="${k}">
    ${icon(defs[k][0])}${t(defs[k][1])}${counts[k] ? `<span class="count">${counts[k]}</span>` : ''}</button>`).join('');
}

// Fill the tab area. `fade` plays a short entrance only when the user switched tabs.
function paintBody(fade) {
  closeToothPop();
  const body = $('#tab-body');
  const builders = { chart: chartTab, plan: planTab, lab: labTab, billing: () => moneyBlock() + billingTab() + profitFold(), photos: photosTab, followup: followUpTab, timeline: () => `<section class="card">${timelineHtml(timelineOf(P), S.tlf || 'all')}</section>`, details: () => `<section class="card">${detailsForm()}</section>${alertsEditor()}${deleteZone()}` };
  body.innerHTML = builders[S.tab]();
  body.classList.remove('fade');
  if (fade) { void body.offsetWidth; body.classList.add('fade'); }
  if (teethView()) { paintChart(); paintDx(); paintToothPanel(); }
  if (S.tab === 'plan') paintTx();
  if (S.tab === 'details') detailsOpened();
  if (S.tab === 'followup') wireSlots(body, { date: 'ap-date', dur: 'ap-dur', time: 'ap-time', box: 'ap-slots', dentist: 'ap-dentist', room: 'ap-room' });
  if (S.tab === 'billing') paintMoney(false);   // (the paid bar grows from empty)
  if (S.tab === 'billing' && PROFIT_OPEN && !PROFIT) loadProfit();
}

// Reload the patient and repaint everything that can change, without touching the chart nodes.
async function refresh() {
  await loadPatient(S.pid);
  PROFIT = null; // what this patient brought in changes with every payment or finished treatment
  paintHero(); paintAlerts(); paintMoney(false); paintTabs();
  if (teethView()) { paintChart(); paintDx(); paintToothPanel(); } else paintBody(false);
}

// DR-11: after something was saved from a box the doctor is typing in: reload the patient and repaint what it can change
// (name, money, tabs, chart marks, lists), but not the box being typed in. Skipped if the doctor already left this patient.
async function refreshQuiet() {
  const pid = S.pid;
  if (!pid || S.page !== 'patient') return;
  await loadPatient(pid);
  if (S.pid !== pid || S.page !== 'patient') return;
  paintHero(); paintAlerts(); paintMoney(false); paintTabs();
  if (teethView()) { paintChart(); paintDx(); }
}

// a photo arrived from a phone while this patient is open: reload and repaint the photo count and, when the Photos tab is open, the photos
async function refreshPhotos() {
  const pid = S.pid;
  await loadPatient(pid);
  if (S.pid !== pid || S.page !== 'patient') return;
  paintHero(); paintTabs();
  if (S.tab === 'photos') paintBody(false); else if (teethView()) paintChart();
}

register({
  tab: (el) => { S.tab = el.dataset.tab; paintTabs(); paintBody(true); },
  // PAT-02: the timeline's filter, and an item opens the tab it belongs to
  tlFilter: (el) => { S.tlf = el.dataset.v; paintBody(false); },
  tlGo: (el) => { S.tab = el.dataset.tab; paintTabs(); paintBody(true); },
  // WEB-37: book the patient who is at the desk, from any tab (today filled in)
  patientBook: () => run(async () => {
    const pid = S.pid;
    if (!await askAppointment({ date: isoToday() }, { save: (v) => api.addAppointment({ patient_id: pid, ...v.extra }) })) return;
    toast(t('apptAdded'));
    if (S.page === 'patient' && S.pid === pid) await refresh();
  }),
  deletePatient: async () => {
    if (!(await confirmDialog(t('confirmDeletePatient', P.p.name)))) return;
    await run(async () => { await api.deletePatient(S.pid); toast(t('movedToBin')); go('patients'); });
  },
});
