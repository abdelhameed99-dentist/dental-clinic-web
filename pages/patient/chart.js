'use strict';

// --- chart & diagnosis tab: the tooth chart, the tooth panel, the diagnosis list
// The gum (periodontal) chart was taken off the screen at the doctor's request (2026-12-22); saved gum exams stay in the database.
const teethView = () => S.tab === 'chart';
function chartTab() {
  const tooth = (n, lower, baby) => `<button class="tooth ${toothKind(n)} ${lower ? 'lower' : ''} ${baby ? 'primary' : ''}" data-act="tooth" data-t="${n}" aria-label="${t('tooth')} ${esc(TN(n))}">
    <svg viewBox="0 0 24 40"></svg><span>${esc(TN(n))}</span><svg class="occ" viewBox="0 0 24 24" aria-hidden="true"></svg><i class="dots"></i></button>`;
  const arch = ([nums, lower, baby]) => `<div class="arch ${baby ? 'primary' : ''}">${nums.slice(0, nums.length / 2).map((n) => tooth(n, lower, baby)).join('')}<i class="mid"></i>${nums.slice(nums.length / 2).map((n) => tooth(n, lower, baby)).join('')}</div>`;
  // CLN-01b: adult teeth, baby teeth or both (mixed), as chosen for this patient or by age
  const rows = chartRows(patientDentition(), [...P.diagnoses, ...P.treatments].map((x) => x.tooth).filter(Boolean));
  const upper = rows.filter((r) => !r[1]), lower = rows.filter((r) => r[1]);
  const chosen = P.p.dentition || 'auto';
  const dentSeg = `<span class="choice dent-seg">${['auto', 'permanent', 'primary', 'mixed'].map((k) => `<button type="button" class="choice-btn ${chosen === k ? 'on' : ''}" data-act="setDentition" data-v="${k}" aria-pressed="${chosen === k}">${t('dent_' + k)}</button>`).join('')}</span>`;
  return `<section class="card">
      <div class="card-head"><h3><span class="ico" style="background:linear-gradient(135deg,var(--blue),var(--teal))">${icon('activity')}</span>${t('chartTitle')}</h3>
        <span class="card-head-tools"><button class="btn small dxr-start" data-act="dxRound" title="${esc(t('dxrStartHint'))}">${icon('play')}${t('dxrStart')}</button>${dentSeg}${can('treatment.add') ? `<button class="btn ghost small" data-act="generalProc">${icon('plus')}${t('generalProcedure')}</button>` : ''}</span></div>
      <p class="muted center">${t('chartHint')}</p>
      <div class="chart">${TOOTH_DEFS}<div class="side-labels"><span>${t('sideRight')}</span><span>${t('sideLeft')}</span></div><div class="arch-label">${t('upper')}</div>${upper.map(arch).join('')}${lower.map(arch).join('')}<div class="arch-label">${t('lower')}</div></div>
      <div class="denture-badges" id="dent-badges"></div>
      <div class="legend"><span><i class="lg-dx"></i>${t('legendDx')}</span><span><i class="lg-planned"></i>${t('legendPlanned')}</span><span><i class="lg-done"></i>${t('legendDone')}</span><span><i class="lg-sel"></i>${t('legendSelected')}</span><small class="lg-note">${t('legendColour')}</small></div>
      <div class="tp" id="tp"><div class="tp-in" id="tp-in"></div></div>
    </section>
    <section class="card"><h3><span class="ico" style="background:linear-gradient(135deg,var(--purple),var(--pink))">${icon('alert')}</span>${t('dxTitle')}</h3><div id="dx-list"></div></section>`;
}


// CLN-01b: which teeth this patient's chart shows
const patientDentition = () => dentitionOf(P.p, ageShown(P.p));

// Everything recorded on each tooth, as the chart draws it: open diagnoses (a problem mark) and treatments (dashed while planned, solid
// when done). CLN-10: a diagnosis that is resolved, or whose treatment is done, is history: the list keeps it, the tooth shows the work.
const dxLive = (d) => d.status !== 'resolved' && !d.treated_count;
function toothItems() {
  const by = {};
  const add = (tooth, item) => { if (tooth) (by[tooth] = by[tooth] || []).push(item); };
  for (const d of P.diagnoses.filter(dxLive)) add(d.tooth, { visual: d.visual || 'generic', color: d.color || '#8b5e34', status: 'finding', surfaces: d.surfaces });
  for (const x of P.treatments) {
    add(x.tooth, { visual: x.visual || 'generic', color: x.color || '#98989d', status: x.status, surfaces: x.surfaces, pontic: !!x.pontic });
    if (x.bridge_id && x.visual !== 'bridge') add(x.tooth, { visual: 'bridge', color: x.color || '#98989d', status: x.status });   // CLN-01c: the bar that joins a bridge's units
  }
  return by;
}

function paintChart() {
  closeToothPop();
  const by = toothItems();
  view.querySelectorAll('.tooth').forEach((b) => {
    const n = b.dataset.t;
    b.classList.toggle('has-img', toothImages(n).length > 0); // a small mark on teeth that have X-rays or photos
    // CLN-08: pointing at a tooth says what is on it
    const what = [...P.diagnoses.filter((d) => d.tooth === n).map((d) => (d.name_en ? (LANG === 'ar' ? d.name_ar : d.name_en) : d.description)), ...P.treatments.filter((x) => x.tooth === n).map((x) => `${trName(x)} (${t(txStatusKey(x.status))})`)];
    b.title = `${t('tooth')} ${TN(n)}${what.length ? ': ' + what.join(' · ') : ''}`;
    const r = toothMarks(n, by[n] || []);
    const sm = occlusalView(n, by[n] || []);   // CLN-01c / CLN-09: the surfaces, on the biting surface drawn next to the tooth
    if (sm.sig) r.sig += '|' + sm.sig;
    if (b.dataset.sig === r.sig) return;
    b.querySelector('.occ').innerHTML = sm.svg;
    b.classList.toggle('has-surf', !!sm.sig);
    const changed = b.dataset.sig !== undefined;
    b.dataset.sig = r.sig;
    b.querySelector('svg').innerHTML = r.svg;
    b.querySelector('.dots').innerHTML = r.dotsHtml;
    b.classList.toggle('gone', r.gone);
    if (changed) { b.classList.remove('pop'); void b.offsetWidth; b.classList.add('pop'); }
  });
  paintSelection();
  paintDentureBadges();
}
function paintSelection() {
  const sel = S.tool.teeth || [];
  view.querySelectorAll('.tooth').forEach((b) => b.classList.toggle('selected', sel.includes(b.dataset.t)));
}
// CLN-07: the last choices on this computer come first (a short "Recent" row), so the usual ones are one click away
const RECENT_N = 5;
const recentIds = (kind) => { try { return JSON.parse(localStorage.getItem('recent_' + kind) || '[]').filter(Number.isInteger); } catch { return []; } };
const noteRecent = (kind, id) => { try { localStorage.setItem('recent_' + kind, JSON.stringify([id, ...recentIds(kind).filter((x) => x !== id)].slice(0, RECENT_N))); } catch { /* storage unavailable */ } };

// Dentures are not tied to a tooth: they show as a small badge above the arch.
const ARCH_KEYS = { upper: 'upper', lower: 'lower', both: 'archBoth' };
function paintDentureBadges() {
  const el = $('#dent-badges');
  if (!el) return;
  el.innerHTML = P.treatments.filter((x) => x.group_key === 'denture' && x.status !== 'declined').map((x) => `<span class="dent-badge ${x.status}" style="--c:${x.color || '#a2845e'}">
    <i></i>${x.notes && ARCH_KEYS[x.notes] ? `${t(ARCH_KEYS[x.notes])} · ` : ''}${esc(trName(x))} · ${t(txStatusKey(x.status))}</span>`).join('');
}
const dxStatusKey = (d) => (d.status === 'resolved' ? 'dxResolved' : d.treated_count ? 'dxTreated' : 'dxOpen');
const txStatusKey = (s) => ({ planned: 'planned', agreed: 'tx_agreed', scheduled: 'tx_scheduled', done: 'done', declined: 'tx_declined' }[s] || 'planned');

// --- the tooth panel
let tpCloseTimer;
function paintToothPanel() {
  const tp = $('#tp'), inner = $('#tp-in');
  if (!tp) return;
  const tl = S.tool;
  if (!tl.tooth) {
    tp.classList.remove('open');
    clearTimeout(tpCloseTimer);
    tpCloseTimer = setTimeout(() => { if (!S.tool.tooth) inner.innerHTML = ''; }, 400);
    return;
  }
  clearTimeout(tpCloseTimer);
  const chip = (c, on, act, price, locked) => `<button class="opt ${on ? 'on' : ''}" data-act="${act}" data-id="${c.id}" style="--c:${c.color}" ${locked ? 'disabled' : ''}><i></i><span>${esc(cname(c))}</span>${price && c.price ? `<small>${fmtMoney(c.price)}</small>` : ''}</button>`;

  // what is already recorded on this tooth: each one can be clicked to edit its details below
  const dx = P.diagnoses.find((d) => d.id === tl.dxId) || null;
  const tx = P.treatments.find((x) => x.id === tl.txId) || null;
  // CLN-08: each thing on the tooth can also be taken off right here (×): a finding, or a treatment that is only proposed; Undo brings it back
  const rmDx = (d) => (can('diagnosis.edit') ? `<button type="button" class="here-x" data-act="dxDelete" data-id="${d.id}" aria-label="${esc(t('remove'))}" title="${esc(t('remove'))}">×</button>` : '');
  const rmTx = (x) => (can('treatment.remove') && x.status === 'planned' ? `<button type="button" class="here-x" data-act="txRemoveHere" data-id="${x.id}" aria-label="${esc(t('remove'))}" title="${esc(t('remove'))}">×</button>` : '');
  const here = [
    ...P.diagnoses.filter((d) => d.tooth === tl.tooth).map((d) => `<span class="here-item"><button type="button" class="here-chip ${dx && dx.id === d.id ? 'on' : ''}" data-act="editHere" data-kind="dx" data-id="${d.id}" style="--c:${d.color || '#8b5e34'}"><i></i>${esc(d.name_en ? (LANG === 'ar' ? d.name_ar : d.name_en) : d.description)} · ${t(dxStatusKey(d))}</button>${rmDx(d)}</span>`),
    ...P.treatments.filter((x) => x.tooth === tl.tooth).map((x) => `<span class="here-item"><button type="button" class="here-chip ${tx && tx.id === x.id ? 'on' : ''}" data-act="editHere" data-kind="tx" data-id="${x.id}" style="--c:${x.color || '#98989d'}"><i></i>${esc(trName(x))} · ${t(txStatusKey(x.status))}</button>${rmTx(x)}</span>`),
  ];

  // CLN-01c: which surfaces of the tooth (saved at once; click again to take a surface off)
  const surfPick = (kind, rec, locked) => (rec ? `<div class="surf-pick" role="group" aria-label="${esc(t('surfacesLbl'))}"><span>${t('surfacesLbl')}</span>${['M', 'O', 'D', 'B', 'L'].map((k) => {
    const on = String(rec.surfaces || '').includes(k);
    return `<button type="button" class="${on ? 'on' : ''}" data-act="surfToggle" data-kind="${kind}" data-id="${rec.id}" data-s="${k}" aria-pressed="${on}" title="${esc(t('surf_' + k))}" ${locked ? 'disabled' : ''}>${esc(surfLabel(tl.tooth, k))}</button>`; }).join('')}</div>` : '');
  // DR-11: choosing a finding or a treatment saves it at once; the fields below edit what was chosen and save themselves
  const item = tx ? CAT.find((c) => c.id === tx.catalog_id) : null;
  const lab = labItemOf(item);
  const txFoot = tx && !can('treatment.price')
    ? `<div class="tp-foot"><span class="listprice">${t('costThisCase', cur())}: <b>${fmtMoney(tx.cost)}</b></span></div>` // SEC-01: the price comes from the price list
    : tx
    ? `<div class="tp-foot"><label class="field grow">${t('costThisCase', cur())}<input id="tp-cost" data-inp="tpcost" data-chg="tpcost" type="number" min="0" step="any" value="${esc(tx.cost)}" placeholder="0"></label>
      <span class="listprice">${item ? `${t('listPrice', fmtMoney(item.price))} <button class="link" data-act="resetPrice">${t('resetPrice')}</button>` : ''}
        ${lab ? `<br><span class="lab-note">${t('labWillBeCreated', esc(cname(lab)) + ' · ' + fmtMoney(lab.price))}</span>` : ''}</span>
      <span class="saved-flag" id="tx-saved" aria-live="polite"></span></div>${tx.tooth ? surfPick('tx', tx, !can('treatment.add')) : ''}${tx.bridge_id ? `<p class="muted small-note">${t(tx.pontic ? 'bridgePonticNote' : 'bridgeUnitNote', P.treatments.filter((x) => x.bridge_id === tx.bridge_id).map((x) => TN(x.tooth)).join(', '))}</p>` : ''}`
    : `<p class="muted small-note">${t('pickAutoHint')}</p>`;
  const dxLocked = !can('diagnosis.edit'); // SEC-01: an assistant sees the findings but the doctor records them
  const off = dx && !dxLocked ? '' : 'disabled';
  // CLN-07: a row of the recent choices first, then all of them
  const withRecent = (list, kind, render) => { const rec = recentIds(kind).map((id) => list.find((c) => c.id === id)).filter(Boolean);
    return `${rec.length && list.length > 6 ? `<div class="opts recent"><span class="recent-lbl">${t('recentLbl')}</span>${rec.map(render).join('')}</div>` : ''}<div class="opts">${list.map(render).join('')}</div>`; };
  const multiBtn = `<button type="button" class="btn ghost small ${tl.multi ? 'on' : ''}" data-act="multiTeeth" aria-pressed="${!!tl.multi}">${icon('plus')}${t('severalTeeth')}</button>`;
  // CLN-07: right after a finding, its usual treatment can go into the plan with one click (also for several teeth at once)
  const quickPlanFor = (dxs) => { const todo = dxs.filter((d) => d && d.recommended_catalog_id && !d.treatments_count && toothTreatments().some((c) => c.id === d.recommended_catalog_id));
    if (!todo.length || !can('treatment.add')) return '';
    const c = CAT.find((x) => x.id === todo[0].recommended_catalog_id);
    return `<button type="button" class="btn small green quick-plan" data-act="quickPlan" data-ids="${todo.map((d) => d.id).join(',')}">${icon('check')}${esc(todo.length > 1 ? t('planQuickMany', cname(c), todo.length) : t('planQuick', cname(c)))}</button>`; };

  if (tl.teeth.length > 1) {
    const lastDx = (tl.lastDx || []).map((id) => P.diagnoses.find((d) => d.id === id));
    inner.innerHTML = `<div class="tp-head"><b>${esc(t('teethTitle', tl.teeth.join(', ')))}</b><span class="tp-head-tools">${multiBtn}<button class="icon-btn" data-act="closeTooth" aria-label="${esc(t('closePanel'))}">${icon('x')}</button></span></div>
      <p class="muted small-note">${t('multiHint')}</p>
      <div class="tp-cols">
        <div class="tp-col dx"><div class="tp-sub">${t('dxSection')}</div>${withRecent(findings(), 'dx', (c) => chip(c, false, 'pickFinding', false, dxLocked))}${quickPlanFor(lastDx)}</div>
        <div class="tp-col tx"><div class="tp-sub">${t('planSection')}</div>
          ${can('treatment.add') ? `<div class="bridge-row"><button type="button" class="btn ghost small ${tl.bridge ? 'on' : ''}" data-act="bridgeToggle" aria-pressed="${!!tl.bridge}">${icon('tag')}${t('bridgeJoin')}</button>
            ${tl.bridge ? `<span class="muted small-note">${t('bridgePonticHint')}</span><span class="pontic-pick">${[...tl.teeth].sort().map((n) => `<button type="button" class="${(tl.pontics || []).includes(n) ? 'on' : ''}" data-act="ponticToggle" data-t="${n}" aria-pressed="${(tl.pontics || []).includes(n)}">${esc(TN(n))}</button>`).join('')}</span>` : ''}</div>` : ''}
          ${withRecent(toothTreatments(), 'tx', (c) => chip(c, false, 'pick', true, !can('treatment.add')))}</div>
      </div>`;
    tp.classList.add('open');
    return;
  }

  inner.innerHTML = `<div class="tp-head"><b>${esc(t('toothTitle', TN(tl.tooth)))}</b><span class="tp-head-tools">${multiBtn}<button class="icon-btn" data-act="closeTooth" aria-label="${esc(t('closePanel'))}">${icon('x')}</button></span></div>
    <div class="tp-sub">${t('onThisTooth')}</div><div class="here">${here.join('') || `<span class="muted">${t('nothingOnTooth')}</span>`}</div>
    ${toothPanelImages(tl.tooth)}
    <div class="tp-cols">
      <div class="tp-col dx"><div class="tp-sub">${t('dxSection')}</div>
        ${withRecent(findings(), 'dx', (c) => chip(c, dx && dx.catalog_id === c.id, 'pickFinding', false, dxLocked))}
        ${dx ? quickPlanFor([dx]) : ''}
        ${dxLocked ? '' : `<p class="muted small-note">${dx ? `${t('dxEditHint')} ${t('dxChangeHint')}` : t('pickAutoHint')}</p>${dx ? `<button type="button" class="btn ghost small" data-act="dxNew">${icon('plus')}${t('dxNewFinding')}</button>` : ''}`}
        <div class="form-grid tight ${dx ? '' : 'idle'}">
          <label class="field wide">${t('needsLbl')}<input data-inp="dxneeds" data-chg="dxneeds" ${off} value="${esc(dx ? dx.needs : '')}" placeholder="${esc(t('needsHint'))}"></label>
          <label class="field">${t('recommended')}<select data-chg="dxrec" ${off}><option value="">${t('noneOpt')}</option>
            ${toothTreatments().map((c) => `<option value="${c.id}" ${dx && String(dx.recommended_catalog_id) === String(c.id) ? 'selected' : ''}>${esc(cname(c))}</option>`).join('')}</select></label>
          <label class="field">${t('secNotes')}<input data-inp="dxnotes" data-chg="dxnotes" ${off} value="${esc(dx ? dx.notes : '')}"></label>
        </div>${surfPick('dx', dx, dxLocked)}<span class="saved-flag" id="dx-saved" aria-live="polite"></span></div>
      <div class="tp-col tx"><div class="tp-sub">${t('planSection')}</div>
        ${withRecent(toothTreatments(), 'tx', (c) => chip(c, tx && tx.catalog_id === c.id, 'pick', true))}${txFoot}</div>
    </div>`;
  tp.classList.add('open');
}

// --- the diagnosis list
function paintDx() {
  const el = $('#dx-list');
  if (!el) return;
  const rows = P.diagnoses;
  el.innerHTML = rows.length ? `<table class="table"><thead><tr><th>${t('tooth')}</th><th>${t('colFinding')}</th><th>${t('colNeeds')}</th><th>${t('status')}</th><th></th></tr></thead><tbody>
    ${rows.map((d) => `<tr class="${d.status === 'resolved' ? 'dim' : ''}"><td>${d.tooth ? `<span class="tooth-badge">${esc(TN(d.tooth))}</span>${d.surfaces ? `<small class="surf-txt">${esc(surfLabel(d.tooth, d.surfaces))}</small>` : ''}` : `<span class="muted">${t('general')}</span>`}</td>
      <td><i class="dot" style="background:${d.color || '#8b5e34'}"></i>${esc(d.name_en ? (LANG === 'ar' ? d.name_ar : d.name_en) : d.description)}${d.notes ? `<br><small class="muted">${esc(d.notes)}</small>` : ''}</td>
      <td>${esc(d.needs || '')}${d.rec_name_en ? `<br><small class="muted">→ ${esc(LANG === 'ar' ? d.rec_name_ar : d.rec_name_en)}</small>` : ''}</td>
      <td><span class="pill ${dxLive(d) ? 'owe' : 'ok'}">${t(dxStatusKey(d))}</span>${d.treatments_count ? ` <small class="muted">${t('tabPlan')}: ${d.treatments_count}</small>` : ''}</td>
      <td class="acts">${can('treatment.add') && dxLive(d) ? `<button class="btn small" data-act="dxPlan" data-id="${d.id}">${t('planTreatment')}</button>` : ''}
        ${d.tooth ? `<button class="icon-btn" aria-label="${esc(t('dxEditOnChart'))}" title="${esc(t('dxEditOnChart'))}" data-act="dxOpenTooth" data-id="${d.id}">${icon('edit')}</button>` : ''}
        ${can('diagnosis.edit') ? `<button class="btn ghost small" data-act="dxToggle" data-id="${d.id}">${t(d.status === 'resolved' ? 'reopen' : 'dxMarkResolved')}</button>
        <button class="icon-btn" aria-label="${esc(t('remove'))}" title="${esc(t('remove'))}" data-act="dxDelete" data-id="${d.id}">${icon('trash')}</button>` : ''}</td></tr>`).join('')}</tbody></table>`
    : `<p class="empty">${t('noDx')}</p>`;
}

// CLN-11: the diagnosis round (renderer/core/dx-round.js) on this computer: each finding is saved the moment it is chosen
function dxRoundHost() {
  const pid = S.pid;
  const dxName = (d) => (d.name_en ? (LANG === 'ar' ? d.name_ar : d.name_en) : d.description);
  // CLN-12: the teeth of the patient's age (not both whole sets); a tooth with something recorded is added by the round itself
  const set = patientDentition(), age = ageShown(P.p);
  const recorded = () => (S.pid === pid ? [...P.diagnoses, ...P.treatments].map((x) => x.tooth).filter(Boolean) : []);
  const reload = async () => {
    const list = await api.listDiagnoses(pid);
    if (S.pid !== pid) return;
    P.diagnoses = list;
    if (S.page === 'patient' && teethView()) { paintChart(); paintDx(); }
  };
  const key = 'dxround_' + pid;
  return {
    name: P.p.name, set, age, recorded, canEdit: can('diagnosis.edit'),
    // CLN-12: the list of findings changed from the round, with the same right as Settings > Prices (taken off = hidden; records keep it)
    canEditList: can('price.edit'),
    listAdd: async (c) => { await api.saveCatalogItem({ name_en: c.name_en, name_ar: c.name_ar, kind: 'finding', section: 'clinic', price: 0, color: c.color, visual: c.visual }); await reloadCatalogs(); },
    listHide: async (id) => { await api.deleteCatalogItem(id); await reloadCatalogs(); },
    findings: () => findings().map((c) => ({ id: c.id, name: cname(c), name_en: c.name_en, name_ar: c.name_ar, color: c.color, visual: c.visual })),
    itemsOf: (n) => (S.pid !== pid ? { dx: [], tx: [], marks: [] } : {
      dx: P.diagnoses.filter((d) => d.tooth === n && dxLive(d)).map((d) => ({ id: d.id, catalog_id: d.catalog_id, name: dxName(d), color: d.color, visual: d.visual, surfaces: d.surfaces })),
      tx: P.treatments.filter((x) => x.tooth === n).map((x) => ({ name: trName(x), color: x.color, status: t(txStatusKey(x.status)) })),
      marks: toothItems()[n] || [],
    }),
    add: async (n, id) => {
      if (P.diagnoses.some((d) => d.tooth === n && d.catalog_id === id && d.status === 'open' && !d.treated_count)) return null;
      const newId = await api.addDiagnosis({ patient_id: pid, tooth: n, catalog_id: id });
      noteRecent('dx', id);
      await reload();
      return { id: newId };
    },
    remove: async (id) => { await api.deleteDiagnosis(id); await reload(); toast(t('movedToBin')); },
    surfaces: async (id, s) => { await api.setDiagnosisSurfaces(id, s); await reload(); },
    leave: null,
    store: {
      get: () => { try { return localStorage.getItem(key); } catch { return null; } },
      set: (v) => localStorage.setItem(key, JSON.stringify(v)),
      clear: () => localStorage.removeItem(key),
    },
    toast,
    onClose: () => { if (S.pid === pid && S.page === 'patient') refresh(); },
  };
}

// --- dialogs
// General procedures (scaling, whitening, dentures, consultation...) need no tooth.
function askGeneral() {
  let pick = null;
  const items = generalTreatments();
  const body = () => {
    const c = items.find((x) => x.id === pick);
    const lab = labItemOf(c);
    return `<p>${t('generalProcTitle')}</p><p class="muted small-note">${t('generalProcHint')}</p>
      <div class="opts">${items.map((x) => `<button type="button" class="opt ${pick === x.id ? 'on' : ''}" data-gp="${x.id}" style="--c:${x.color}"><i></i><span>${esc(cname(x))}</span>${x.price ? `<small>${fmtMoney(x.price)}</small>` : ''}</button>`).join('')}</div>
      ${c ? `<div class="form-row gp-fields">${can('treatment.price') ? `<label class="field"><span>${t('costThisCase', cur())}</span><input id="m-cost" type="number" min="0" step="any" value="${c.price || ''}" placeholder="0"></label>` : ''}
        ${c.group_key === 'denture' ? `<div class="field"><span>${t('archLbl')}</span>${choiceHtml('m-arch', [['upper', t('upper')], ['lower', t('lower')], ['both', t('archBoth')]], 'upper')}</div>` : ''}</div>
        ${lab ? `<p class="lab-note">${t('labWillBeCreated', esc(cname(lab)) + ' · ' + fmtMoney(lab.price))}</p>` : ''}` : `<p class="muted small-note">${t('chooseItem')}</p>`}
      <p class="error-line" id="m-err" hidden>${t('chooseItem')}</p>${modalButtons(t('addToPlan'))}`;
  };
  return modal(body(), (e, o, close) => {
    const ch = e.target.closest('.choice-btn');
    if (ch) return setChoice(ch.closest('.choice'), ch.dataset.cv);
    const g = e.target.closest('[data-gp]');
    if (g) { pick = Number(g.dataset.gp); $('.modal', o).innerHTML = body(); return; }
    const b = e.target.closest('[data-v]');
    if (!b) return;
    if (b.dataset.v !== '1') return close(null);
    if (!pick) { $('#m-err', o).hidden = false; return; }
    close({ catalog_id: pick, cost: $('#m-cost', o) ? $('#m-cost', o).value : '', arch: $('#m-arch', o) ? $('#m-arch', o).value : null });
  });
}

// Choose which treatment a diagnosis becomes (the recommended one is preselected) and its price for this patient.
function askPlan(d) {
  const items = toothTreatments();
  const start = items.find((c) => c.id === d.recommended_catalog_id) || items[0];
  const name = d.name_en ? (LANG === 'ar' ? d.name_ar : d.name_en) : d.description;
  return modal(
    `<p>${esc(t('planFromDxTitle', `${name}${d.tooth ? ' · ' + t('tooth') + ' ' + TN(d.tooth) : ''}`))}</p>
     <div class="form-row"><label class="field"><span>${t('treatment')}</span><select id="m-item">${items.map((c) => `<option value="${c.id}" data-price="${c.price}" ${start && c.id === start.id ? 'selected' : ''}>${esc(cname(c))}</option>`).join('')}</select></label>
       ${can('treatment.price') ? `<label class="field narrow"><span>${t('costThisCase', cur())}</span><input id="m-cost" type="number" min="0" step="any" value="${start ? start.price || '' : ''}"></label>` : ''}</div>
     ${modalButtons(t('addToPlan'))}`,
    (e, o, close) => {
      const b = e.target.closest('[data-v]');
      if (b) close(b.dataset.v === '1' ? { catalog_id: Number($('#m-item', o).value), cost: $('#m-cost', o) ? $('#m-cost', o).value : '' } : null);
    },
    (o) => $('#m-item', o).addEventListener('change', (e) => { if ($('#m-cost', o)) $('#m-cost', o).value = e.target.selectedOptions[0].dataset.price || ''; }),
  );
}

// DR-11: saving what is typed in the tooth panel. The panel itself is not repainted (the cursor stays where it is).
const flashSaved = (id) => {
  const f = $('#' + id);
  if (!f) return;
  f.textContent = `✓ ${t('saved')}`; f.classList.add('on');
  clearTimeout(f._t); f._t = setTimeout(() => f.classList.remove('on'), 1800);
};
let dxTimer, txTimer;
async function dxSaveNow() {
  clearTimeout(dxTimer);
  const id = S.tool.dxId, needs = $('.tp-col.dx [data-inp="dxneeds"]');
  if (!id || !needs || needs.disabled) return;
  const f = { needs: needs.value, notes: $('.tp-col.dx [data-inp="dxnotes"]').value, recommended_catalog_id: $('.tp-col.dx [data-chg="dxrec"]').value };
  const cur = P.diagnoses.find((d) => d.id === id);
  if (!cur || ((cur.needs || '') === f.needs && (cur.notes || '') === f.notes && String(cur.recommended_catalog_id || '') === f.recommended_catalog_id)) return;
  await run(async () => { await api.updateDiagnosis(id, f); await refreshQuiet(); flashSaved('dx-saved'); });
}
async function txSaveNow() {
  clearTimeout(txTimer);
  const id = S.tool.txId, inp = $('#tp-cost');
  if (!id || !inp || inp.value === '') return; // an empty box means "still typing": the price is not changed
  const cur = P.treatments.find((x) => x.id === id);
  if (!cur || Number(inp.value) === Number(cur.cost)) return;
  await run(async () => { await api.setTreatmentCost(id, inp.value); await refreshQuiet(); flashSaved('tx-saved'); });
}
// anything typed in the panel but not yet saved is saved before the panel changes or the page is left
const toolFlush = () => { if (S.page === 'patient' && S.pid) { dxSaveNow(); txSaveNow(); } };

register({
  // CLN-01b: adult, baby or both (or back to "by age") for this patient
  setDentition: (el) => run(async () => {
    const v = el.dataset.v === 'auto' ? null : el.dataset.v;
    await api.savePatient({ ...P.p, id: S.pid, dentition: v });
    P.p = await api.getPatient(S.pid); S.tool = freshTool(); paintBody(false);
  }),
  tooth: (el, e) => {
    toolFlush();
    const n = el.dataset.t, tl = S.tool;
    // CLN-07: with "Several teeth" on (or Shift / Ctrl / Cmd held) a click adds the tooth to the selection or takes it out
    if (tl.tooth && (tl.multi || (e && (e.shiftKey || e.ctrlKey || e.metaKey)))) {
      const teeth = tl.teeth.includes(n) ? tl.teeth.filter((x) => x !== n) : [...tl.teeth, n];
      S.tool = { ...freshTool(teeth[0] || null), teeth, multi: true };
    } else S.tool = tl.tooth === n && tl.teeth.length === 1 ? freshTool() : freshTool(n);
    paintSelection(); paintToothPanel();
  },
  // CLN-01c: a surface of the chosen finding or treatment on or off (saved at once)
  surfToggle: (el) => run(async () => {
    const id = num(el), kind = el.dataset.kind, rec = (kind === 'dx' ? P.diagnoses : P.treatments).find((x) => x.id === id);
    if (!rec) return;
    const cur = String(rec.surfaces || ''), k = el.dataset.s;
    const next = cur.includes(k) ? cur.replace(k, '') : cur + k;
    await (kind === 'dx' ? api.setDiagnosisSurfaces(id, next) : api.setTreatmentSurfaces(id, next));
    await refresh();
  }),
  bridgeToggle: () => { const tl = S.tool; tl.bridge = !tl.bridge; if (!tl.bridge) tl.pontics = []; paintToothPanel(); },
  ponticToggle: (el) => { const tl = S.tool, n = el.dataset.t; tl.pontics = (tl.pontics || []).includes(n) ? tl.pontics.filter((x) => x !== n) : [...(tl.pontics || []), n]; paintToothPanel(); },
  multiTeeth: () => {
    toolFlush();
    const tl = S.tool;
    S.tool = tl.multi ? freshTool(tl.tooth) : { ...tl, multi: true };
    paintSelection(); paintToothPanel();
  },
  // CLN-07: the usual treatment of the finding(s) just recorded goes into the plan in one click
  quickPlan: (el) => run(async () => {
    const ids = el.dataset.ids.split(',').map(Number);
    for (const id of ids) { const d = P.diagnoses.find((x) => x.id === id); if (d && d.recommended_catalog_id && !d.treatments_count) await api.planFromDiagnosis(id, { catalog_id: d.recommended_catalog_id, cost: null }); }
    const c = CAT.find((x) => x.id === (P.diagnoses.find((d) => d.id === ids[0]) || {}).recommended_catalog_id); if (c) noteRecent('tx', c.id);
    S.tool.lastDx = [];
    toast(t('planAdded')); await refresh();
  }),
  dxRound: () => { toolFlush(); S.tool = freshTool(); paintSelection(); paintToothPanel(); DxRound.open(dxRoundHost()); },
  closeTooth: () => { toolFlush(); S.tool = freshTool(); paintSelection(); paintToothPanel(); },
  // a finding is saved as a diagnosis the moment it is chosen (with its usual treatment as the recommendation, set in Settings)
  pickFinding: (el) => run(async () => {
    const tl = S.tool, id = num(el);
    if (tl.busy || !tl.tooth) return;
    noteRecent('dx', id);
    if (tl.teeth.length > 1) {   // CLN-07: the same finding on every selected tooth (a tooth that already has it open is left as it is)
      tl.busy = true; let added = 0; const ids = [];
      try {
        const def = CAT.find((c) => c.id === id)?.default_treatment_id;
        for (const n of tl.teeth) {
          const old = P.diagnoses.find((d) => d.tooth === n && d.catalog_id === id && d.status === 'open');
          if (old) { ids.push(old.id); continue; }
          ids.push(await api.addDiagnosis({ patient_id: S.pid, tooth: n, catalog_id: id, recommended_catalog_id: def && toothTreatments().some((c) => c.id === def) ? def : null })); added++;
        }
        tl.lastDx = ids;
        toast(added ? t('addedToTeeth', added) : t('alreadyOnTeeth')); await refresh();
      } finally { tl.busy = false; }
      return;
    }
    const old = P.diagnoses.find((d) => d.tooth === tl.tooth && d.catalog_id === id && d.status === 'open');
    const cur = P.diagnoses.find((d) => d.id === tl.dxId);
    if (old) {   // already recorded: edit that one, do not add it twice
      await dxSaveNow();
      if (cur && cur.id !== old.id) toast(t('dxAlreadyHere'));
      tl.dxId = old.id; return paintToothPanel();
    }
    await dxSaveNow();
    if (cur && cur.tooth === tl.tooth && cur.status === 'open') {   // CLN-10: a finding is open below: choosing another one changes it (no second finding by accident)
      tl.busy = true;
      try { await api.updateDiagnosis(cur.id, { catalog_id: id }); toast(t('dxChanged')); await refresh(); } finally { tl.busy = false; }
      return;
    }
    tl.busy = true;
    try {
      const def = CAT.find((c) => c.id === id)?.default_treatment_id;
      tl.dxId = await api.addDiagnosis({ patient_id: S.pid, tooth: tl.tooth, catalog_id: id, recommended_catalog_id: def && toothTreatments().some((c) => c.id === def) ? def : null });
      toast(t('dxAdded')); await refresh();
    } finally { tl.busy = false; }
    const f = $('.tp-col.dx [data-inp="dxneeds"]'); if (f) f.focus();
  }),
  // a treatment is added to the plan at its list price the moment it is chosen; the price can be changed right after
  pick: (el) => run(async () => {
    const tl = S.tool, c = CAT.find((x) => x.id === num(el));
    if (tl.busy || !tl.tooth || !c) return;
    noteRecent('tx', c.id);
    if (tl.teeth.length > 1 && tl.bridge) {   // CLN-01c: one bridge over the selected teeth (they must be neighbours on one arch)
      tl.busy = true;
      try { await api.addBridge({ patient_id: S.pid, teeth: tl.teeth, pontics: tl.pontics || [], catalog_id: c.id }); toast(t('bridgeAdded', tl.teeth.length)); S.tool = freshTool(); await refresh(); paintSelection(); paintToothPanel(); } finally { tl.busy = false; }
      return;
    }
    if (tl.teeth.length > 1) {   // CLN-07: the same treatment, at its list price, on every selected tooth (not twice on one tooth)
      tl.busy = true; let added = 0;
      try {
        for (const n of tl.teeth) {
          if (P.treatments.some((x) => x.tooth === n && x.catalog_id === c.id && ['planned', 'agreed', 'scheduled'].includes(x.status))) continue;
          await api.addTreatment({ patient_id: S.pid, tooth: n, catalog_id: c.id, cost: null }); added++;
        }
        toast(added ? t('addedToTeeth', added) : t('alreadyOnTeeth')); await refresh();
      } finally { tl.busy = false; }
      return;
    }
    const old = P.treatments.find((x) => x.tooth === tl.tooth && x.catalog_id === c.id && ['planned', 'agreed', 'scheduled'].includes(x.status));
    if (old) { await txSaveNow(); tl.txId = old.id; return paintToothPanel(); }
    await txSaveNow();
    tl.busy = true;
    try {
      tl.txId = await api.addTreatment({ patient_id: S.pid, tooth: tl.tooth, catalog_id: c.id, cost: null });
      toast(t('planAdded')); await refresh();
    } finally { tl.busy = false; }
    const f = $('#tp-cost'); if (f) { f.focus(); f.select(); }
  }),
  // one of the things already on this tooth: its details open below
  editHere: (el) => run(async () => {
    await dxSaveNow(); await txSaveNow();
    if (el.dataset.kind === 'dx') S.tool.dxId = num(el); else S.tool.txId = num(el);
    paintToothPanel();
  }),
  resetPrice: () => {
    const x = P.treatments.find((r) => r.id === S.tool.txId), c = x && CAT.find((k) => k.id === x.catalog_id);
    if (c && $('#tp-cost')) { $('#tp-cost').value = c.price || 0; txSaveNow(); }
  },
  generalProc: () => run(async () => {
    const r = await askGeneral();
    if (!r) return;
    await api.addTreatment({ patient_id: S.pid, tooth: null, catalog_id: r.catalog_id, cost: r.cost === '' ? null : r.cost, notes: r.arch });
    toast(t('planAdded')); await refresh();
  }),
  dxPlan: (el) => run(async () => {
    const d = P.diagnoses.find((x) => x.id === num(el));
    const r = await askPlan(d);
    if (!r) return;
    await api.planFromDiagnosis(d.id, { catalog_id: r.catalog_id, cost: r.cost === '' ? null : r.cost });
    toast(t('planAdded')); await refresh();
  }),
  // CLN-10: the next finding chosen is added as a new one (the one open below is kept as it is)
  dxNew: () => run(async () => { await dxSaveNow(); S.tool.dxId = null; paintToothPanel(); }),
  // a row of the diagnosis list opens on the chart, ready to edit
  dxOpenTooth: (el) => run(async () => {
    toolFlush();
    const d = P.diagnoses.find((x) => x.id === num(el));
    if (!d || !d.tooth) return;
    S.tool = { ...freshTool(d.tooth), dxId: d.id }; paintSelection(); paintToothPanel();
    const b = view.querySelector(`.tooth[data-t="${d.tooth}"]`); if (b) b.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }),
  dxToggle: (el) => run(async () => {
    const d = P.diagnoses.find((x) => x.id === num(el));
    await api.setDiagnosisStatus(d.id, d.status === 'resolved' ? 'open' : 'resolved'); await refresh();
  }),
  dxDelete: (el) => run(async () => { clearTimeout(dxTimer); await api.deleteDiagnosis(num(el)); if (S.tool.dxId === num(el)) S.tool.dxId = null; await refresh(); await offerUndo(); }),
  txRemoveHere: (el) => run(async () => { await txSaveNow(); await api.deleteTreatment(num(el)); if (S.tool.txId === num(el)) S.tool.txId = null; await refresh(); await offerUndo(); }),
}, {
  dxrec: () => dxSaveNow(),
  dxneeds: () => dxSaveNow(),
  dxnotes: () => dxSaveNow(),
  tpcost: () => txSaveNow(),
}, {
  dxneeds: () => { clearTimeout(dxTimer); dxTimer = setTimeout(dxSaveNow, 800); },
  dxnotes: () => { clearTimeout(dxTimer); dxTimer = setTimeout(dxSaveNow, 800); },
  tpcost: () => { clearTimeout(txTimer); txTimer = setTimeout(txSaveNow, 800); },
});
