'use strict';

// ---------- settings > materials (INV-01): what the clinic uses up, how much is left, and what each treatment uses ----------
let MATS = [], RECIPES = [];
const MAT_UNITS = ['piece', 'g', 'ml', 'syringe', 'box', 'pack', 'tube', 'capsule'];
const MAT_SUGGEST = [['composite', 'g'], ['bond', 'ml'], ['etchant', 'ml'], ['anesthetic', 'piece'], ['gloves', 'box'], ['cotton', 'pack'], ['impression', 'pack'], ['cement', 'g'], ['gutta', 'piece'], ['suction', 'pack']];
const unitName = (u) => t('unit_' + (MAT_UNITS.includes(u) ? u : 'piece'));
const matQty = (n) => fmtNum(Math.round(n * 100) / 100);
const MAT_PILL = { out: ['late', 'matStOut'], low: ['owe', 'matStLow'], ok: ['ok', 'matStOk'] };
const matSeesCost = () => can('materials.manage') || can('money.view');

function materialsPanel() {
  return `<section class="card"><h3><span class="ico" style="background:linear-gradient(135deg,var(--teal),var(--blue))">${icon('box')}</span>${t('matTitle')}</h3>
      <p class="muted">${t('matIntro')}</p>
      <div id="mat-list" class="table-scroll"></div>
      ${can('admin.settings') ? `<div class="form-row mat-remind">${numField('mat-days', t('matRemindDays'), '', 'max="365" step="1"')}<button class="btn ghost small" data-act="matDays">${t('save')}</button></div>` : ''}
      <p class="muted small-note">${t('matRemindHint')}</p>
      ${can('materials.manage') ? `<div class="form-actions"><button class="btn" data-act="matAdd">${icon('plus')}${t('matAdd')}</button></div>` : ''}</section>
    <section class="card"><h3><span class="ico" style="background:linear-gradient(135deg,var(--orange),var(--pink))">${icon('check')}</span>${t('recTitle')}</h3>
      <p class="muted">${t('recIntro')}</p><div id="rec-list" class="table-scroll"></div></section>`;
}

function paintMaterials() {
  const el = $('#mat-list');
  if (!el) return;
  const cost = matSeesCost();
  el.innerHTML = MATS.length ? `<table class="table mat-table"><thead><tr><th>${t('matName')}</th><th>${t('matColStock')}</th>${cost ? `<th>${t('matColCost')}</th>` : ''}<th></th></tr></thead><tbody>
    ${MATS.map((m) => { const [cls, key] = MAT_PILL[m.status];
      const sub = [m.refill_level > 0 ? t('matColLevel') + ' ' + matQty(m.refill_level) + ' ' + unitName(m.unit) : '', m.days_left !== null ? t('matColLeft') + ': ' + t('matDaysLeft', fmtNum(m.days_left)) : '',
        m.expires_on ? t('actExpires', fmtDate(m.expires_on)) : ''].filter(Boolean).join(' · ');
      const exp = m.expiry ? ` <span class="pill ${m.expiry === 'expired' ? 'late' : 'owe'}">${t(m.expiry === 'expired' ? 'matStExpired' : 'matStSoon')}</span>` : '';
      return `<tr><td><b>${esc(m.name)}</b>${m.supplier ? `<br><small class="muted">${esc(m.supplier)}</small>` : ''}</td>
        <td><b>${matQty(Math.max(m.stock, 0))}</b> ${esc(unitName(m.unit))} ${m.expiry && m.status === 'ok' ? '' : `<span class="pill ${cls}">${t(key)}</span>`}${exp}${sub ? `<br><small class="muted">${esc(sub)}</small>` : ''}</td>
        ${cost ? `<td class="num">${fmtMoney(m.cost_per_unit)}</td>` : ''}
        <td><div class="mat-acts">${can('stock.edit') ? `<button class="btn small" data-act="matRestock" data-id="${m.id}">${icon('plus')}${t('matRestock')}</button><button class="btn ghost small" data-act="matCount" data-id="${m.id}">${t('matCount')}</button>` : ''}
          <button class="btn ghost small" data-act="matHistory" data-id="${m.id}">${t('matHistory')}</button>
          ${can('materials.manage') ? `<button class="btn ghost small" data-act="matEdit" data-id="${m.id}">${t('usersEdit')}</button>` : ''}</div></td></tr>`; }).join('')}</tbody></table>`
    : `<p class="empty">${t('matNone')}</p>`;

  const rl = $('#rec-list');
  if (!rl) return;
  const items = CAT.filter((c) => c.kind === 'treatment');
  rl.innerHTML = `<table class="table"><tbody>${items.map((c) => {
    const lines = RECIPES.filter((r) => r.catalog_id === c.id);
    return `<tr><td><b>${esc(cname(c))}</b></td>
      <td>${lines.length ? lines.map((r) => `<span class="chip">${esc(r.material_name)} × ${matQty(r.qty)} ${esc(unitName(r.unit))}${can('materials.manage') ? ` <button class="link" data-act="recDel" data-cat="${c.id}" data-mat="${r.material_id}" aria-label="${esc(t('remove'))}">✕</button>` : ''}</span>`).join(' ') : `<span class="muted">${t('recNone')}</span>`}</td>
      <td class="acts">${can('materials.manage') ? `<button class="btn ghost small" data-act="recAdd" data-id="${c.id}">${icon('plus')}${t('recAdd')}</button>` : ''}</td></tr>`;
  }).join('')}</tbody></table>`;
}

async function loadMaterials() {
  [MATS, RECIPES] = await Promise.all([api.listMaterials(), api.listMaterialRecipes()]);
  paintMaterials();
  const days = $('#mat-days');   // INV-03: the doctor's "remind me N days before a supply expires" (30 unless set)
  if (days) { const v = await api.getSetting('supply_expiry_days'); days.value = v === null || v === undefined || v === '' ? 30 : v; }
}
const dateField = (id, label, value) => `<label class="field"><span>${label}</span><input id="${id}" type="date" value="${esc(value || '')}"></label>`;

const numField = (id, label, value, extra = '') => `<label class="field"><span>${label}</span><input id="${id}" type="number" min="0" step="any" value="${esc(value ?? '')}" ${extra}></label>`;

// add or edit a material
function askMaterial(m) {
  const isNew = !m;
  return modal(
    `<div class="wide-modal-inner"><h3>${t(isNew ? 'matAdd' : 'usersEdit')}</h3>
      ${isNew ? `<div class="quick"><small>${t('matSuggest')}</small>${MAT_SUGGEST.map(([k, u]) => `<button type="button" class="chip-btn" data-sug="${k}" data-unit="${u}">${t('matSug_' + k)}</button>`).join('')}</div>` : ''}
      <label class="field"><span>${t('matName')}</span><input id="mt-name" maxlength="80" value="${esc(m ? m.name : '')}"></label>
      <div class="field"><span>${t('matUnit')}</span>${choiceHtml('mt-unit', MAT_UNITS.map((u) => [u, t('unit_' + u)]), m ? m.unit : 'piece')}</div>
      <div class="form-row">${matSeesCost() ? numField('mt-cost', t('matCost', cur()), m ? m.cost_per_unit : '') : ''}
        ${isNew ? numField('mt-stock', t('matStart'), '') : ''}${numField('mt-level', t('matLevel'), m ? m.refill_level : '')}</div>
      <p class="muted small-note">${t('matLevelHint')}</p>
      <div class="form-row">${dateField('mt-exp', t('matExpires'), m ? m.expires_on : '')}</div>
      <p class="muted small-note">${t('matExpHint')}</p>
      <div class="form-row"><label class="field"><span>${t('matSupplier')}</span><input id="mt-sup" maxlength="80" value="${esc(m ? m.supplier || '' : '')}"></label>
        <label class="field grow2"><span>${t('matNote')}</span><input id="mt-note" maxlength="300" value="${esc(m ? m.note || '' : '')}"></label></div>
      <p class="error-line" id="mt-err" hidden></p>
      <div class="modal-actions">${isNew ? '' : `<button class="btn danger-ghost" data-off="1" style="margin-inline-end:auto">${t('matSwitchOff')}</button>`}<button class="btn ghost" data-v="0">${t('cancel')}</button><button class="btn" data-v="1">${t('save')}</button></div></div>`,
    async (e, o, close) => {
      const ch = e.target.closest('.choice-btn'); if (ch) return setChoice(ch.closest('.choice'), ch.dataset.cv);
      const sug = e.target.closest('[data-sug]');
      if (sug) { $('#mt-name', o).value = t('matSug_' + sug.dataset.sug); setChoice($('[data-choice="mt-unit"]', o), sug.dataset.unit); return; }
      const err = (x) => { const el = $('#mt-err', o); el.textContent = errorText(x); el.hidden = false; };
      if (e.target.closest('[data-off]')) {
        if (!(await confirmDialog(t('matConfirmOff', m.name), t('matSwitchOff')))) return;
        try { await api.deleteMaterial(m.id); close(true); } catch (x) { err(x); }
        return;
      }
      const b = e.target.closest('[data-v]'); if (!b) return;
      if (b.dataset.v !== '1') return close(false);
      try {
        const f = { id: m ? m.id : undefined, name: val('mt-name'), unit: val('mt-unit'), refill_level: val('mt-level'), supplier: val('mt-sup'), note: val('mt-note'), expires_on: val('mt-exp') };
        if ($('#mt-cost', o)) f.cost_per_unit = val('mt-cost');
        if (isNew) f.stock = val('mt-stock');
        await api.saveMaterial(f); close(true);
      } catch (x) { err(x); }
    },
  );
}

function askRestock(m) {
  return modal(
    `<h3>${esc(t('matRestockTitle', m.name))}</h3>
     ${numField('rs-qty', `${t('matRestockQty')} (${esc(unitName(m.unit))})`, '')}
     ${matSeesCost() ? numField('rs-price', t('matRestockPrice'), m.cost_per_unit) : ''}
     ${dateField('rs-exp', t('matRestockExp'), '')}
     <label class="field"><span>${t('matNote')}</span><input id="rs-note" maxlength="200"></label>
     <p class="error-line" id="rs-err" hidden></p>${modalButtons(t('save'))}`,
    async (e, o, close) => {
      const b = e.target.closest('[data-v]'); if (!b) return;
      if (b.dataset.v !== '1') return close(false);
      try { await api.restockMaterial(m.id, val('rs-qty'), { unit_cost: $('#rs-price', o) && Number(val('rs-price')) !== m.cost_per_unit ? val('rs-price') : undefined, note: val('rs-note'), expires_on: val('rs-exp') || undefined }); close(true); }
      catch (x) { const el = $('#rs-err', o); el.textContent = errorText(x); el.hidden = false; }
    },
  );
}

function askCount(m) {
  return modal(
    `<h3>${esc(t('matCountTitle', m.name))}</h3>${numField('ct-qty', `${t('matCountQty')} (${esc(unitName(m.unit))})`, m.stock)}
     <label class="field"><span>${t('matNote')}</span><input id="ct-note" maxlength="200"></label>
     <p class="error-line" id="ct-err" hidden></p>${modalButtons(t('save'))}`,
    async (e, o, close) => {
      const b = e.target.closest('[data-v]'); if (!b) return;
      if (b.dataset.v !== '1') return close(false);
      try { await api.adjustMaterial(m.id, val('ct-qty'), val('ct-note')); close(true); }
      catch (x) { const el = $('#ct-err', o); el.textContent = errorText(x); el.hidden = false; }
    },
  );
}

async function askHistory(m) {
  const moves = await api.listMaterialMoves(m.id, 40);
  const reason = { restock: 'mvRestock', use: 'mvUse', undo: 'mvUndo', adjust: 'mvAdjust' };
  return modal(
    `<div class="wide-modal-inner"><h3>${esc(t('matHistoryTitle', m.name))}</h3>
     ${moves.length ? `<table class="table compact"><tbody>${moves.map((x) => `<tr><td class="nowrap">${esc(fmtDateTime(x.at))}</td><td>${t(reason[x.reason] || 'mvAdjust')}${x.note && x.note !== 'initial' ? ` <small class="muted">· ${esc(x.note)}</small>` : ''}</td>
       <td class="num"><b>${x.qty_change > 0 ? '+' : '−'}${matQty(Math.abs(x.qty_change))}</b> ${esc(unitName(m.unit))}</td></tr>`).join('')}</tbody></table>` : `<p class="empty">${t('matHistoryNone')}</p>`}
     <div class="modal-actions"><button class="btn" data-v="1">${t('closePanel')}</button></div></div>`,
    (e, o, close) => { if (e.target.closest('[data-v]')) close(true); },
  );
}

// which material a treatment uses, and how much
function askRecipe(c) {
  const mats = MATS;
  return modal(
    `<h3>${esc(t('recAddTitle', cname(c)))}</h3>
     <label class="field"><span>${t('recMaterial')}</span><select id="rc-mat">${mats.map((m) => `<option value="${m.id}" data-unit="${esc(unitName(m.unit))}">${esc(m.name)} (${esc(unitName(m.unit))})</option>`).join('')}</select></label>
     ${numField('rc-qty', t('recQty'), '')}
     <p class="error-line" id="rc-err" hidden></p>${modalButtons(t('save'))}`,
    async (e, o, close) => {
      const b = e.target.closest('[data-v]'); if (!b) return;
      if (b.dataset.v !== '1') return close(false);
      try { await api.saveMaterialRecipe({ catalog_id: c.id, material_id: Number(val('rc-mat')), qty: val('rc-qty') }); close(true); }
      catch (x) { const el = $('#rc-err', o); el.textContent = errorText(x); el.hidden = false; }
    },
  );
}

register({
  matDays: () => run(async () => {
    const n = Math.floor(Number(val('mat-days')));
    if (!Number.isFinite(n) || n < 0 || n > 365) return toast(t('matDaysBad'), true);
    await api.setSetting('supply_expiry_days', String(n)); await loadMaterials(); toast(t('saved'));
  }),
  matAdd: () => run(async () => { if (await askMaterial(null)) { await loadMaterials(); toast(t('matSaved')); } }),
  matEdit: (el) => run(async () => { if (await askMaterial(MATS.find((m) => m.id === num(el)))) { await loadMaterials(); toast(t('matSaved')); } }),
  matRestock: (el) => run(async () => { if (await askRestock(MATS.find((m) => m.id === num(el)))) { await loadMaterials(); toast(t('matRestocked')); } }),
  matCount: (el) => run(async () => { if (await askCount(MATS.find((m) => m.id === num(el)))) { await loadMaterials(); toast(t('saved')); } }),
  matHistory: (el) => run(() => askHistory(MATS.find((m) => m.id === num(el)))),
  recAdd: (el) => run(async () => {
    if (!MATS.length) return toast(t('recNeedMaterials'), true);
    if (await askRecipe(CAT.find((c) => c.id === num(el)))) { await loadMaterials(); toast(t('saved')); }
  }),
  recDel: (el) => run(async () => { await api.saveMaterialRecipe({ catalog_id: Number(el.dataset.cat), material_id: Number(el.dataset.mat), qty: 0 }); await loadMaterials(); }),
});
