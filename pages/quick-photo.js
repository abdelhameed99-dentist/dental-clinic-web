'use strict';

// ---------- PH-10: the quick photo button: choose the patient and the tooth, then the photo, in one small window ----------
// The button is always in the top bar. On a patient's page the patient is already chosen. The tooth is optional (one tap on a number).
const QP_TEETH = [[18, 17, 16, 15, 14, 13, 12, 11], [21, 22, 23, 24, 25, 26, 27, 28], [48, 47, 46, 45, 44, 43, 42, 41], [31, 32, 33, 34, 35, 36, 37, 38],
  [55, 54, 53, 52, 51], [61, 62, 63, 64, 65], [85, 84, 83, 82, 81], [71, 72, 73, 74, 75]];   // CLN-01b: the baby teeth too
let QP_LAST = { category: 'clinical' };   // the kind of picture used last time is the one offered next time

// the tooth numbers as small buttons (the same picker is used on the phone)
const toothGridHtml = (current) => `<div class="tooth-grid" id="qp-teeth">${QP_TEETH.map((row) => `<div>${row.map((n) => `<button type="button" class="tg ${String(n) === String(current) ? 'on' : ''}" data-tooth="${n}">${esc(TN(n))}</button>`).join('')}</div>`).join('')}</div>`;

function askQuickPhoto() {
  let patient = S.page === 'patient' && S.pid && P && P.p ? { id: S.pid, name: P.p.name } : null;
  let tooth = '';
  const chosen = () => (patient ? `<div class="qp-chosen"><b>${esc(patient.name)}</b>${idTag(patient.id)}<button type="button" class="link" data-change="1">${t('qpChange')}</button></div>` : '');
  return modal(
    `<div class="wide-modal-inner"><h3>${t('qpTitle')}</h3>
      <div id="qp-patient">${patient ? chosen() : `<label class="field"><input id="qp-search" data-digits placeholder="${esc(t('findPatient'))}" autocomplete="off"></label><div class="pick-list" id="qp-results"></div>`}</div>
      <div class="field"><span>${t('qpTooth')}</span>${toothGridHtml('')}</div>
      <div class="field"><span>${t('qpType')}</span>${choiceHtml('qp-cat', [['xray', t('phXray')], ['clinical', t('phClinical')]], QP_LAST.category)}</div>
      <p class="error-line" id="qp-err" hidden></p>
      <div class="modal-actions"><button class="btn ghost" data-v="0">${t('cancel')}</button><button class="btn" data-go="1">${icon('camera')}${t('qpChoose')}</button></div></div>`,
    async (e, o, close) => {
      const ch = e.target.closest('.choice-btn'); if (ch) return setChoice(ch.closest('.choice'), ch.dataset.cv);
      const tg = e.target.closest('[data-tooth]');
      if (tg) { tooth = tooth === tg.dataset.tooth ? '' : tg.dataset.tooth; o.querySelectorAll('[data-tooth]').forEach((b) => b.classList.toggle('on', b.dataset.tooth === tooth)); return; }
      const pk = e.target.closest('[data-pid]');
      if (pk) { patient = { id: Number(pk.dataset.pid), name: pk.dataset.name }; $('#qp-patient', o).innerHTML = chosen(); $('#qp-err', o).hidden = true; return; }
      if (e.target.closest('[data-change]')) { patient = null; $('#qp-patient', o).innerHTML = `<label class="field"><input id="qp-search" data-digits placeholder="${esc(t('findPatient'))}" autocomplete="off"></label><div class="pick-list" id="qp-results"></div>`; bindSearch(o); $('#qp-search', o).focus(); return; }
      if (e.target.closest('[data-go]')) {
        const err = (m) => { const el = $('#qp-err', o); el.textContent = m; el.hidden = false; };
        if (!patient) return err(t('needPatient'));
        try {
          QP_LAST.category = val('qp-cat');
          const n = await api.addPhotos({ patient_id: patient.id, category: QP_LAST.category, tooth, situation: '', caption: '' });
          if (n) close({ n, patient });
        } catch (x) { err(errorText(x)); }
        return;
      }
      if (e.target.closest('[data-v]')) close(null);
    },
    (o) => { if (!patient) { bindSearch(o); $('#qp-search', o).focus(); } },
  );
}

// the patient search inside the quick photo window
function bindSearch(o) {
  const input = $('#qp-search', o); let timer;
  const load = async () => {
    const rows = (await api.listPatients(input.value)).slice(0, 6);
    $('#qp-results', o).innerHTML = rows.map((p) => `<button type="button" class="pick-item" data-pid="${p.id}" data-name="${esc(p.name)}">${avatar(p.name)}<span><b>${esc(p.name)}${idTag(p.id)}</b><small>${esc(p.phone || '')}</small></span></button>`).join('') || `<p class="empty">${t('noPatients')}</p>`;
  };
  input.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(load, 120); });
  load();
}

register({
  quickPhoto: () => run(async () => {
    const r = await askQuickPhoto();
    if (!r) return;
    toast(t('qpAdded', r.n, r.patient.name));
    if (S.page === 'patient' && Number(S.pid) === r.patient.id) await refresh();
    else if (S.page === 'dashboard') await renderDashboard(false);
  }),
});
// (the button is outside the page area, so it hands its click to the same action)
$('#quick-photo-btn').addEventListener('click', () => ACT.quickPhoto());
