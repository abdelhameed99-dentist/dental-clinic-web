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

// PAT-12: name, phone, birth date or age, and the address (optional). A new patient is always active.
function askNewPatient() {
  if (document.getElementById('np-name')) return document.getElementById('np-name').focus(); // already open: keep what was typed
  const f = (id, label, type = 'text', extra = '') => `<label class="field"><span>${label}</span><input id="${id}" type="${type}" ${extra}></label>`;
  let busy = false;
  const create = (o, close) => run(async () => {
    if (busy) return;
    const name = $('#np-name', o).value.trim();
    if (!name) { $('#np-err', o).hidden = false; $('#np-name', o).focus(); return; }
    const bd = syncDateParts('np-birthday', { quiet: true });
    if (bd.state === 'incomplete' || bd.state === 'invalid') return toast(t('badBirthday'), true);
    const rec = { name, phone: $('#np-phone', o).value.trim(), birthday: bd.value, age: bd.value ? '' : $('#np-age', o).value, address: $('#np-address', o).value.trim(), status: 'active', discount_type: 'percent', discount_value: 0 };
    busy = true;
    try {
      // PAT-04: another patient with this phone number? show who, and let the doctor stop or save anyway
      const dup = await api.findDuplicates({ phone: rec.phone, name: rec.name, excludeId: null });
      if (dup.phone.length) {
        const ans = await askDuplicate(toEnglishDigits(rec.phone), dup.phone);
        if (!ans) return;
        if (ans.open) { close(null); return openPatient(ans.open); }
        rec.confirmDuplicate = true;
      }
      const id = await api.savePatient(rec);
      close(null);
      toast(t('saved'));
      if (dup.name.length) toast(t('sameNameNote', dup.name.map((m) => t('idLabel', m.id)).join(', ')));
      openPatient(Number(id));
    } finally { busy = false; }
  });
  return modal(
    `<h3 class="np-title">${icon('plus')}${t('newPatient')}</h3>
     <div class="form-grid np-form">
       <div class="wide">${f('np-name', t('fName'), 'text', 'autocomplete="off"')}<p class="error-line" id="np-err" hidden>${t('autoNeedName')}</p></div>
       <div class="wide">${f('np-phone', t('fPhone'), 'tel', 'data-digits autocomplete="off"')}</div>
       ${dateParts('np-birthday', '', t('fBirthday'))}
       <label class="field age-field"><span>${t('fAge')}</span><input id="np-age" type="number" inputmode="numeric" min="0" max="130" step="1"></label>
       <div class="wide">${f('np-address', t('fAddressOptional'))}</div>
     </div>${modalButtons(t('createPatient'), 'green')}`,
    (e, o, close) => {
      const b = e.target.closest('[data-v]');
      if (!b) return;
      if (b.dataset.v !== '1') return close(null);
      create(o, close);
    },
    (o) => {
      o.classList.add('np-modal');
      $('#np-name', o).addEventListener('input', () => { $('#np-err', o).hidden = true; });
      o.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && !document.querySelector('.modal-back:not(.np-modal)')) { e.preventDefault(); o.click(); }
        else if (e.key === 'Enter' && e.target.tagName === 'INPUT') { e.preventDefault(); $('.modal-actions [data-v="1"]', o).click(); }
      });
    },
  );
}

let searchTimer;
register({
  openPatient: (el) => openPatient(num(el)),
  pStatusFilter: (el) => { S.pstatus = el.dataset.v; renderPatients(false); },
  // PAT-12: a new patient is added in a small window with only what is needed; the full details are on the patient's page after
  newPatient: () => askNewPatient(),
}, {}, {
  search: (input) => {
    S.search = input.value;
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => renderPatients(false), 150);
  },
});
