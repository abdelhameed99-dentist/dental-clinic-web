'use strict';

// ---------- settings > medical lists: the choices shown on the patient form (DR-03) ----------
const MED_KINDS = ['condition', 'allergy', 'medication'];
const MED_TITLES = { condition: 'medDiseases', allergy: 'medAllergies', medication: 'medMedications' };
const MED_ICONS = { condition: ['activity', 'var(--red),var(--orange)'], allergy: ['alert', 'var(--orange),var(--pink)'], medication: ['tag', 'var(--teal),var(--blue)'] };

async function reloadMedical() { MED = await api.listMedicalOptions(); }

function medRow(o) {
  const alert = `<select data-chg="med" data-f="alert_kind" aria-label="${esc(t('medAlertLbl'))}"><option value="">${t('noAlert')}</option>${ALERT_KINDS.map((k) => `<option value="${k}" ${o.alert_kind === k ? 'selected' : ''}>${esc(t('alert_' + k))}</option>`).join('')}</select>`;
  return `<div class="med-row" data-med="${o.id}">
    <input data-chg="med" data-f="name_en" dir="ltr" value="${esc(o.name_en)}" aria-label="${esc(t('nameEn'))}">
    <input data-chg="med" data-f="name_ar" dir="rtl" value="${esc(o.name_ar)}" aria-label="${esc(t('nameAr'))}">
    ${alert}<button class="icon-btn" aria-label="${esc(t('remove'))}" data-act="delMed" data-id="${o.id}">${icon('trash')}</button></div>`;
}

function medicalPanel() {
  return `<p class="muted">${t('medListsHint')}</p>${MED_KINDS.map((kind) => `<section class="card"><h3><span class="ico" style="background:linear-gradient(135deg,${MED_ICONS[kind][1]})">${icon(MED_ICONS[kind][0])}</span>${t(MED_TITLES[kind])}</h3>
    <div class="med-rows">${MED.filter((o) => o.kind === kind).map(medRow).join('')}</div>
    <div class="form-actions"><button class="btn ghost small" data-act="addMed" data-kind="${kind}">${icon('plus')}${t('addMedItem')}</button></div></section>`).join('')}`;
}

register({
  addMed: (el) => run(async () => {
    const id = await api.saveMedicalOption({ kind: el.dataset.kind, name_en: STR.newMedName[0], name_ar: STR.newMedName[1] });
    await reloadMedical(); paintSettingsBody();
    const input = $(`.med-row[data-med="${id}"] [data-f="name_en"]`);
    if (input) { input.focus(); input.select(); }
  }),
  delMed: (el) => run(async () => {
    const o = MED.find((x) => x.id === num(el));
    if (!(await confirmDialog(t('confirmDeleteMed', cname(o))))) return;
    await api.deleteMedicalOption(o.id); await reloadMedical(); paintSettingsBody();
  }),
}, {
  // any edit in a row saves that row
  med: (el) => run(async () => {
    const row = el.closest('.med-row');
    const base = MED.find((x) => x.id === Number(row.dataset.med));
    const g = (f) => $(`[data-f="${f}"]`, row).value;
    await api.saveMedicalOption({ ...base, name_en: g('name_en'), name_ar: g('name_ar'), alert_kind: g('alert_kind') || null });
    await reloadMedical();
    toast(t('saved'));
  }),
});
