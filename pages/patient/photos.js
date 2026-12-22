'use strict';

// --- photos

function visiblePhotos() {
  const f = S.pf;
  return P.photos.filter((ph) => (f.cat === 'all' || ph.category === f.cat)
    && (!f.tooth || (f.tooth === 'none' ? !ph.tooth : ph.tooth === f.tooth)) && (!f.sit || ph.situation === f.sit));
}

function photoGroups() {
  const list = visiblePhotos();
  if (S.pf.group === 'none') return [{ title: null, items: list }];
  const byTooth = S.pf.group === 'tooth';
  const map = new Map();
  for (const ph of list) { const k = (byTooth ? ph.tooth : ph.situation) || ''; if (!map.has(k)) map.set(k, []); map.get(k).push(ph); }
  const rank = (k) => (k === '' ? 1e9 : byTooth ? Number(k) : (SITS.indexOf(k) < 0 ? 99 : SITS.indexOf(k)));
  return [...map.keys()].sort((a, b) => rank(a) - rank(b)).map((k) => ({
    title: k === '' ? t(byTooth ? 'noTooth' : 'noSituation') : byTooth ? `${t('tooth')} ${TN(k)}` : t('sit_' + k), items: map.get(k),
  }));
}

const photoBadges = (ph) => `<span class="ph-badges"><span class="pill ${ph.category === 'xray' ? 'info' : 'owe'}">${t(ph.category === 'xray' ? 'phXraySingle' : 'phClinicalSingle')}</span>
  ${ph.tooth ? `<span class="pill gray">${t('tooth')} ${esc(TN(ph.tooth))}</span>` : ''}${ph.situation ? `<span class="pill ${SIT_PILL[ph.situation] || 'gray'}">${t('sit_' + ph.situation)}</span>` : ''}</span>`;

// PH-13: the situation is a drop-down list, in the add form and in the filter ("" = none / any)
const situationSelect = (id, cur, emptyKey, attrs = '') => `<select id="${id}" ${attrs}><option value="">${t(emptyKey)}</option>${SITS.map((x) => `<option value="${x}" ${cur === x ? 'selected' : ''}>${t('sit_' + x)}</option>`).join('')}</select>`;

function photosTab() {
  const cnt = (c) => P.photos.filter((x) => c === 'all' || x.category === c).length;
  const teethWithPhotos = [...new Set(P.photos.map((x) => x.tooth).filter(Boolean))].sort((a, b) => a - b);
  const addCat = S.pf.cat === 'all' ? 'clinical' : S.pf.cat;
  const groups = photoGroups();
  const sub = (k, label, cls) => `<button class="subtab ${cls} ${S.pf.cat === k ? 'on' : ''}" data-act="photoCat" data-c="${k}">${label} (${cnt(k)})</button>`;
  return `
    ${!filesHere() ? notOnWebCard() : ''}${can('photo.add') && filesHere() ? `<section class="card">
      <h3><span class="ico" style="background:linear-gradient(135deg,var(--orange),var(--pink))">${icon('image')}</span>${t('phAddTitle')}</h3>
      <div class="form-row">
        <div class="field"><span>${t('phCategory')}</span>${choiceHtml('ph-cat', [['xray', t('phXray')], ['clinical', t('phClinical')]], addCat)}</div>
        <label class="field">${t('phTooth')}<select id="ph-tooth"><option value="">${t('phNoTooth')}</option>${ALL_TEETH.map((n) => `<option value="${n}">${esc(TN(n))}</option>`).join('')}</select></label>
        <label class="field">${t('phSituation')}${situationSelect('ph-sit', '', 'noSituation')}</label>
        <label class="field grow2">${t('phCaption')}<input id="ph-cap"></label>
        <button class="btn orange" data-act="addPhotos">${icon('plus')}${t('phChoose')}</button>
      </div>
    </section>` : ''}
    <div class="subtabs">${sub('all', t('phAll'), '')}${sub('xray', t('phXray'), 'xr')}${sub('clinical', t('phClinical'), 'cl')}
      ${P.photos.length >= 2 ? (S.pf.cmp ? `<span class="cmp-bar">${t('cmpPick', S.pf.cmp.length)}<button class="btn ghost small" data-act="cmpStop">${t('cancel')}</button></span>` : `<button class="btn ghost small cmp-btn" data-act="cmpStart">${icon('image')}${t('cmpBtn')}</button>`) : ''}</div>
    <div class="filters">
      <label class="field">${t('phFilterTooth')}<select data-chg="pfTooth"><option value="">${t('phAnyTooth')}</option><option value="none" ${S.pf.tooth === 'none' ? 'selected' : ''}>${t('phNoTooth')}</option>
        ${teethWithPhotos.map((n) => `<option value="${n}" ${S.pf.tooth === n ? 'selected' : ''}>${t('tooth')} ${esc(TN(n))}</option>`).join('')}</select></label>
      <label class="field">${t('phFilterSituation')}${situationSelect('pf-sit', S.pf.sit, 'phAnySituation', 'data-chg="pfSit"')}</label>
      <div class="field"><span>${t('phGroup')}</span>${choiceHtml('pf-group', [['none', t('phGroupNone')], ['tooth', t('phGroupTooth')], ['situation', t('phGroupSituation')]], S.pf.group, { inputAttrs: 'data-chg="pfGroup"' })}</div>
    </div>
    ${visiblePhotos().length ? groups.map((g) => `<div class="photo-group">${g.title ? `<h4>${esc(g.title)}</h4>` : ''}<div class="photos">
      ${g.items.map((ph) => `<button class="photo ${S.pf.cmp && S.pf.cmp.includes(ph.id) ? 'picked' : ''}" data-act="openPhoto" data-id="${ph.id}">
        <span class="ph-img"><img loading="lazy" alt="" src="${esc(fileUrl(ph.file_path))}"></span>${photoBadges(ph)}
        <small>${esc([ph.caption, fmtDate(ph.date)].filter(Boolean).join(' · '))}</small></button>`).join('')}</div></div>`).join('')
    : `<div class="card"><p class="empty">${t('noPhotos')}</p></div>`}
    ${documentsCard()}`;
}

register({
  photoCat: (el) => { S.pf.cat = el.dataset.c; paintBody(false); },
  addPhotos: () => run(async () => {
    const n = await api.addPhotos({ patient_id: S.pid, category: val('ph-cat'), tooth: val('ph-tooth'), situation: val('ph-sit'), caption: val('ph-cap') });
    if (n) { toast(t('photosAdded', n)); await refresh(); }
  }),
  openPhoto: (el) => {
    if (!S.pf.cmp) return openLightbox(num(el));
    // CLN-06b: choosing two photos to compare
    const id = num(el), i = S.pf.cmp.indexOf(id);
    if (i >= 0) S.pf.cmp.splice(i, 1); else S.pf.cmp.push(id);
    if (S.pf.cmp.length === 2) { const [a, b] = S.pf.cmp.map((x) => P.photos.find((p) => p.id === x)); S.pf.cmp = null; paintBody(false); return openCompare(a, b); }
    paintBody(false);
  },
}, {
  pfTooth: (el) => { S.pf.tooth = el.value; paintBody(false); },
  pfSit: (el) => { S.pf.sit = el.value; paintBody(false); },
  pfGroup: (el) => { S.pf.group = el.value; paintBody(false); },
});
