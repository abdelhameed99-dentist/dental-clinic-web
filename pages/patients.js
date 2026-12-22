'use strict';

// ---------- patients list ----------
async function renderPatients(animate) {
  const all = await api.listPatients(S.search);
  // PAT-10: everybody, or only one status (an empty status is "active")
  const st = (p) => p.status || 'active';
  const list = S.pstatus && S.pstatus !== 'all' ? all.filter((p) => st(p) === S.pstatus) : all;
  const filt = ['all', 'active', 'inactive', 'archived'].map((k) => `<button type="button" class="choice-btn ${(S.pstatus || 'all') === k ? 'on' : ''}" data-act="pStatusFilter" data-v="${k}" aria-pressed="${(S.pstatus || 'all') === k}">${t(k === 'all' ? 'pstAll' : 'pst_' + k)}${k === 'all' ? '' : ` <small>${all.filter((p) => st(p) === k).length}</small>`}</button>`).join('');
  const chip = (p) => p.total === 0 ? `<span class="pill gray">${t('noCharges')}</span>`
    : p.remaining > 0 ? `<span class="pill owe">${t('owes', fmtMoney(p.remaining))}</span>` : `<span class="pill ok">${t('paidInFull')}</span>`;
  const html = `
    <header class="page-head"><div><h1>${t('patientsTitle')}</h1><p class="sub">${list.length === 1 ? t('patientCountOne') : t('patientCount', list.length)}</p></div></header>
    <div class="toolbar"><label class="search"><span class="ico">${icon('search')}</span>
      <input id="search" data-digits data-inp="search" value="${esc(S.search)}" placeholder="${esc(t('searchPlaceholder'))}" autocomplete="off"></label>
      <div class="choice p-status">${filt}</div></div>
    <div class="card list-card">${list.length ? list.map((p) => `<div class="item"><button class="item-open" data-act="openPatient" data-id="${p.id}">
      ${avatar(p.name)}<span class="item-main"><b>${esc(p.name)}${idTag(p.id)}${alertBadge(p.alerts)}</b><small>${esc(p.phone || '')}${p.birthday ? ` · ${esc(fmtDate(p.birthday))}` : ''}</small></span>
      <span class="item-right">${p.status === 'inactive' || p.status === 'archived' ? `<span class="pill gray">${t('pst_' + p.status)}</span>` : ''}${chip(p)}</span></button>${phoneLink(p.phone, 'compact')}</div>`).join('')
      : `<p class="empty">${S.search ? t('noPatients') : t('noPatientsYet')}</p>`}</div>`;
  if (S.page !== 'patients') return;
  const hadFocus = document.activeElement && document.activeElement.id === 'search';
  setView(html, animate);
  if (hadFocus) { const i = $('#search'); i.focus(); i.setSelectionRange(i.value.length, i.value.length); }
}

// an empty patient for the New patient form
const newPatientState = () => ({ p: { discount_type: 'percent', discount_value: 0 }, treatments: [], diagnoses: [], labOrders: [], payments: [], photos: [], appts: [], calls: [], alerts: [], medical: { options: [], other_medication: '', rows: [] } });

let searchTimer;
register({
  openPatient: (el) => openPatient(num(el)),
  pStatusFilter: (el) => { S.pstatus = el.dataset.v; renderPatients(false); },
  newPatient: () => {
    if (S.page === 'patient' && !S.pid && document.getElementById('f-name')) return document.getElementById('f-name').focus(); // the form is already open: keep what was typed
    histLeave();
    S.pid = null; S.tab = 'details'; S.page = 'patient';
    P = newPatientState();
    histArrive();
    render(true);
  },
}, {}, {
  search: (input) => {
    S.search = input.value;
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => renderPatients(false), 150);
  },
});
