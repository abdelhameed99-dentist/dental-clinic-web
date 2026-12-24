'use strict';

// ---------- settings > prices: clinic prices, lab prices and the diagnosis list ----------
const VISUAL_KEYS = ['generic', 'decay', 'missing', 'fracture', 'filling', 'rootcanal', 'crown', 'extraction', 'implant', 'bridge', 'veneer', 'cleaning', 'whitening', 'braces', 'denture'];
const allPriceItems = () => [...CAT, ...LAB];

async function reloadCatalogs() {
  const all = await api.listCatalog();
  CAT = all.filter((c) => c.section === 'clinic');
  LAB = all.filter((c) => c.section === 'lab');
}

const sel = (f, value, options) => `<select data-chg="cat" data-f="${f}">${options.map(([v, label]) => `<option value="${esc(v)}" ${String(value ?? '') === String(v) ? 'selected' : ''}>${esc(label)}</option>`).join('')}</select>`;
const textIn = (f, v, extra = '') => `<input data-chg="cat" data-f="${f}" value="${esc(v)}" ${extra}>`;
const lookOptions = () => VISUAL_KEYS.map((v) => [v, t('v_' + v)]);

// One editable row. variant: 'clinic' (full), 'lab' (no look), 'dx' (a finding: no price)
// SET-02: a row is a small card whose fields wrap to the width of the window, each with its own label, so nothing scrolls sideways
const pc = (label, html, cls = '') => `<label class="pc ${cls}"><small>${esc(label)}</small>${html}</label>`;
function priceRow(c, variant) {
  const color = pc(t('colorLbl'), `<input type="color" class="color-in" data-chg="cat" data-f="color" value="${esc(c.color)}" aria-label="${esc(t('colorLbl'))}">`, 'pc-color');
  const prev = `<span class="prev">${toothPreview(c.visual, c.color)}</span>`;
  const names = pc(t('nameEn'), textIn('name_en', c.name_en, `dir="ltr" aria-label="${esc(t('nameEn'))}"`), 'pc-name') + pc(t('nameAr'), textIn('name_ar', c.name_ar, `dir="rtl" aria-label="${esc(t('nameAr'))}"`), 'pc-name');
  const price = pc(`${t('price')} (${cur()})`, `<input data-chg="cat" data-f="price" type="number" min="0" step="any" value="${c.price}" aria-label="${esc(t('price'))}">`, 'pc-num');
  const del = `<button class="icon-btn pc-del" aria-label="${esc(t('remove'))}" data-act="delCat" data-id="${c.id}">${icon('trash')}</button>`;
  const group = pc(t('groupLbl'), sel('group_key', c.group_key, [['', t('groupNone')], ['crown', t('groupCrown')], ['denture', t('groupDenture')]]));
  const look = pc(t('lookLbl'), sel('visual', c.visual, lookOptions()));
  const cells = variant === 'clinic'
    ? [prev, color, names, pc(t('scopeLbl'), sel('scope', c.scope, [['tooth', t('scopeTooth')], ['general', t('scopeGeneral')]])), group, look,
      pc(t('defaultLab'), sel('lab_item_id', c.lab_item_id, [['', t('noneOpt')], ...LAB.map((l) => [l.id, cname(l)])])), price,
      pc(t('recallLbl'), `<input data-chg="cat" data-f="recall_after_days" type="number" min="1" max="3650" step="1" value="${c.recall_after_days || ''}" placeholder="—" aria-label="${esc(t('recallLbl'))}">`, 'pc-num'), del]
    : variant === 'lab' ? [color, names, group, price, del]
      : [prev, color, names, look,
        pc(t('usualTreatment'), sel('default_treatment_id', c.default_treatment_id, [['', t('noneOpt')], ...CAT.filter((x) => x.kind === 'treatment' && x.scope === 'tooth').map((x) => [x.id, cname(x)])])), del];
  return `<div class="cat-row ${variant}" data-cat="${c.id}" data-variant="${variant}">${cells.join('')}</div>`;
}
const priceHead = () => '';
const priceBlock = (variant, items, addBtn = '') => `<div class="price-block">${priceHead(variant)}<div class="price-rows" data-variant="${variant}">${items.map((c) => priceRow(c, variant)).join('')}</div>${addBtn}</div>`;

function pricesPanel() {
  const treatments = CAT.filter((c) => c.kind === 'treatment');
  const group = (key) => treatments.filter((c) => c.group_key === key);
  const others = treatments.filter((c) => !c.group_key);
  return `
    <section class="card"><h3><span class="ico" style="background:linear-gradient(135deg,var(--blue),var(--indigo))">${icon('dollar')}</span>${t('clinicPrices')}</h3>
      <p class="muted">${t('clinicPricesHint')}</p><p class="muted small-note">${t('recallHint')}</p>
      <h4 class="price-h">${t('crownTypes')}</h4>${priceBlock('clinic', group('crown'), `<button class="btn ghost small" data-act="addGroupItem" data-g="crown">${t('addCrownType')}</button>`)}
      <h4 class="price-h">${t('dentureTypes')}</h4>${priceBlock('clinic', group('denture'), `<button class="btn ghost small" data-act="addGroupItem" data-g="denture">${t('addDentureType')}</button>`)}
      <h4 class="price-h">${t('otherProcedures')}</h4>${priceBlock('clinic', others)}
      <div class="form-row add-row">
        <label class="field"><span>${t('nameEn')}</span><input id="np-en" dir="ltr"></label><label class="field"><span>${t('nameAr')}</span><input id="np-ar" dir="rtl"></label>
        <div class="field"><span>${t('scopeLbl')}</span>${choiceHtml('np-scope', [['tooth', t('scopeTooth')], ['general', t('scopeGeneral')]], 'tooth')}</div>
        <label class="field"><span>${t('lookLbl')}</span><select id="np-look">${lookOptions().map(([v, l]) => `<option value="${v}">${esc(l)}</option>`).join('')}</select></label>
        <label class="field narrow"><span>${t('price')} (${cur()})</span><input id="np-price" type="number" min="0" step="any" placeholder="0"></label>
        <label class="field narrow"><span>${t('colorLbl')}</span><input id="np-color" type="color" class="color-in" value="#0a84ff"></label>
        <button class="btn green" data-act="addCat">${icon('plus')}${t('addOther')}</button></div>
    </section>
    <section class="card"><h3><span class="ico" style="background:linear-gradient(135deg,var(--teal),var(--blue))">${icon('tag')}</span>${t('labPrices')}</h3>
      <p class="muted">${t('labPricesHint')}</p>${priceBlock('lab', LAB, `<button class="btn ghost small" data-act="addLabItem">${t('addLabItem')}</button>`)}</section>
    <section class="card"><h3><span class="ico" style="background:linear-gradient(135deg,var(--purple),var(--pink))">${icon('alert')}</span>${t('dxList')}</h3>
      <p class="muted">${t('dxListHint')}</p>${priceBlock('dx', CAT.filter((c) => c.kind === 'finding'), `<button class="btn ghost small" data-act="addDxItem">${t('addDxItem')}</button>`)}</section>`;
}

// Creates a new item and redraws, then puts the cursor in its name so it can be renamed straight away.
async function addPriceItem(item) {
  const id = await api.saveCatalogItem(item);
  await reloadCatalogs();
  paintSettingsBody();
  const input = $(`.cat-row[data-cat="${id}"] [data-f="name_en"]`);
  if (input) { input.focus(); input.select(); }
}

register({
  addGroupItem: (el) => run(() => (el.dataset.g === 'crown'
    ? addPriceItem({ section: 'clinic', kind: 'treatment', name_en: STR.newCrownName[0], name_ar: STR.newCrownName[1], visual: 'crown', color: '#e0a000', scope: 'tooth', group_key: 'crown', price: 0 })
    : addPriceItem({ section: 'clinic', kind: 'treatment', name_en: STR.newDentureName[0], name_ar: STR.newDentureName[1], visual: 'denture', color: '#a2845e', scope: 'general', group_key: 'denture', price: 0 }))),
  addLabItem: () => run(() => addPriceItem({ section: 'lab', kind: 'treatment', name_en: STR.newLabName[0], name_ar: STR.newLabName[1], visual: 'generic', color: '#30b0c7', scope: 'general', price: 0 })),
  addDxItem: () => run(() => addPriceItem({ section: 'clinic', kind: 'finding', name_en: STR.newDxName[0], name_ar: STR.newDxName[1], visual: 'generic', color: '#8b5e34', scope: 'tooth', price: 0 })),
  addCat: () => run(async () => {
    await api.saveCatalogItem({ section: 'clinic', kind: 'treatment', name_en: val('np-en'), name_ar: val('np-ar'), scope: val('np-scope'), visual: val('np-look'), price: val('np-price'), color: val('np-color') });
    toast(t('itemAdded')); await reloadCatalogs(); paintSettingsBody();
    $('#np-en').focus();
  }),
  delCat: (el) => run(async () => {
    const c = allPriceItems().find((x) => x.id === num(el));
    if (!(await confirmDialog(t('confirmDeleteItem', cname(c))))) return;
    await api.deleteCatalogItem(c.id); await reloadCatalogs(); paintSettingsBody();
  }),
}, {
  // any edit in a row saves that row
  cat: (el) => run(async () => {
    const row = el.closest('.cat-row');
    const base = allPriceItems().find((x) => x.id === Number(row.dataset.cat));
    const g = (f) => { const i = $(`[data-f="${f}"]`, row); return i ? i.value : undefined; };
    const c = { ...base };
    for (const f of ['name_en', 'name_ar', 'scope', 'group_key', 'visual', 'price', 'color', 'recall_after_days']) { const v = g(f); if (v !== undefined) c[f] = v; }
    const lab = g('lab_item_id'); if (lab !== undefined) c.lab_item_id = lab ? Number(lab) : null;
    const usual = g('default_treatment_id'); if (usual !== undefined) c.default_treatment_id = usual ? Number(usual) : null;
    await api.saveCatalogItem(c);
    await reloadCatalogs();
    const f = el.dataset.f;
    if (f === 'group_key' || f === 'scope') paintSettingsBody(); // the row moves to another group
    else {
      const pv = $('.prev', row); if (pv) pv.innerHTML = toothPreview(c.visual, c.color);
      // a renamed lab item is also listed inside the clinic rows' "default lab item" choices: update those in place
      if (row.dataset.variant === 'lab' && f.startsWith('name')) document.querySelectorAll(`[data-f="lab_item_id"] option[value="${c.id}"]`).forEach((o) => { o.textContent = cname(c); });
    }
    toast(t('saved'));
  }),
});
