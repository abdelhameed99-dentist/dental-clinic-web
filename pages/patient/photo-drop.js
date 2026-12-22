'use strict';

// PH-13: drag one or many pictures from the computer onto a patient's page: a small window opens with the pictures, to choose the kind,
// the tooth, the situation and a caption for them, then they are added to that patient. (Nothing happens on other pages.)
const DROP = { n: 0, busy: false };
const droppedPictures = (e) => [...((e.dataTransfer && e.dataTransfer.files) || [])].filter((f) => /^image\//.test(f.type) || /\.(jpe?g|png|gif|webp|heic)$/i.test(f.name));
const hasFiles = (e) => !!e.dataTransfer && [...(e.dataTransfer.types || [])].includes('Files');
const readDataUrl = (f) => new Promise((res) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = () => res(''); r.readAsDataURL(f); });
const readBytes = (f) => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = () => rej(r.error); r.readAsArrayBuffer(f); });

function dropOverlay(on) {
  let el = document.getElementById('drop-overlay');
  if (!on) { if (el) el.remove(); return; }
  if (el || !(S.page === 'patient' && S.pid && P && P.p)) return;
  el = document.createElement('div'); el.id = 'drop-overlay';
  el.innerHTML = `<div>${icon('image')}<b>${esc(t('phDropHint', P.p.name))}</b></div>`;
  document.body.appendChild(el);
}

async function askDroppedPhotos(files) {
  const previews = await Promise.all(files.slice(0, 8).map(readDataUrl));
  const more = files.length - previews.length;
  return modal(
    `<div class="wide-modal-inner"><h3>${esc(t('phDropTitle', P.p.name))}</h3>
      <div class="drop-thumbs">${previews.map((u) => `<img alt="" src="${esc(u)}">`).join('')}${more > 0 ? `<span class="drop-more">+${more}</span>` : ''}</div>
      <div class="form-row">
        <div class="field"><span>${t('phCategory')}</span>${choiceHtml('dp-cat', [['xray', t('phXray')], ['clinical', t('phClinical')]], 'clinical')}</div>
        <label class="field">${t('phTooth')}<select id="dp-tooth"><option value="">${t('phNoTooth')}</option>${ALL_TEETH.map((n) => `<option value="${n}">${esc(TN(n))}</option>`).join('')}</select></label>
        <label class="field">${t('phSituation')}${situationSelect('dp-sit', '', 'noSituation')}</label>
        <label class="field grow2">${t('phCaption')}<input id="dp-cap"></label>
      </div>
      <p class="error-line" id="dp-err" hidden></p>
      <div class="modal-actions"><button class="btn ghost" data-v="0">${t('cancel')}</button><button class="btn" data-go="1">${icon('plus')}${t('phDropAdd', files.length)}</button></div></div>`,
    async (e, o, close) => {
      const ch = e.target.closest('.choice-btn'); if (ch) return setChoice(ch.closest('.choice'), ch.dataset.cv);
      if (e.target.closest('[data-go]')) {
        if (DROP.busy) return; DROP.busy = true;
        try {
          const items = [];
          for (const f of files) items.push({ name: f.name, type: f.type, bytes: await readBytes(f) });
          const n = await api.addPhotoFiles({ patient_id: P.p.id, category: val('dp-cat'), tooth: val('dp-tooth'), situation: val('dp-sit'), caption: val('dp-cap'), files: items });
          close(n);
        } catch (x) { const el = $('#dp-err', o); el.textContent = errorText(x); el.hidden = false; } finally { DROP.busy = false; }
        return;
      }
      if (e.target.closest('[data-v]')) close(null);
    },
  );
}

// the whole window listens (a dropped file must never make the window open the file itself); only a patient's page takes it
document.addEventListener('dragenter', (e) => { if (!hasFiles(e)) return; e.preventDefault(); DROP.n++; dropOverlay(true); });
document.addEventListener('dragover', (e) => { if (hasFiles(e)) e.preventDefault(); });
document.addEventListener('dragleave', (e) => { if (!hasFiles(e)) return; DROP.n = Math.max(0, DROP.n - 1); if (!DROP.n) dropOverlay(false); });
document.addEventListener('drop', async (e) => {
  if (!hasFiles(e)) return;
  e.preventDefault(); DROP.n = 0; dropOverlay(false);
  if (!(S.page === 'patient' && S.pid && P && P.p) || !can('photo.add')) return;
  if (!filesHere()) { toast(t('webNoFiles'), true); return; }   // WEB-20
  const files = droppedPictures(e);
  // CLN-06b: anything that is not a picture (a PDF, a Word file, a scan...) is a document of the patient
  const docs = [...((e.dataTransfer && e.dataTransfer.files) || [])].filter((f) => !files.includes(f));
  if (files.length) { const n = await askDroppedPhotos(files); if (n) { toast(t('photosAdded', n)); await refresh(); } }
  if (docs.length) { const n = await askDroppedDocs(docs); if (n) { toast(t('docAdded', n)); await refresh(); } else if (n === 0) toast(t('docNoneTaken'), true); }
});
