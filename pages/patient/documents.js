'use strict';
// CLN-06b: the patient's documents (PDF, Word, Excel, scans): consent forms, prescriptions, reports, referrals, lab papers.
// Added with the file picker or by dropping files on the patient's page; each can belong to a visit or a treatment; opened with the
// computer's own program. They are kept in the photos folder, so every backup carries them.
const DOC_KINDS = ['consent', 'prescription', 'report', 'referral', 'lab', 'xray', 'other'];
// what a document (or a photo) can belong to: one of the patient's treatments or visits
function docLinkOptions(cur = '') {
  const tx = (P.treatments || []).filter((x) => x.status !== 'declined').map((x) => [`t${x.id}`, `${trName(x)}${x.tooth ? ' · ' + TN(x.tooth) : ''}`]);
  const ap = (P.appts || []).slice(0, 30).map((a) => [`a${a.id}`, `${t('tlVisit')} ${fmtDate(a.date)}${a.time ? ' ' + a.time : ''}`]);
  return `<option value="">${t('docForNothing')}</option>${tx.length ? `<optgroup label="${esc(t('tabPlan'))}">${tx.map(([v, l]) => `<option value="${v}" ${cur === v ? 'selected' : ''}>${esc(l)}</option>`).join('')}</optgroup>` : ''}${ap.length ? `<optgroup label="${esc(t('tl_visit'))}">${ap.map(([v, l]) => `<option value="${v}" ${cur === v ? 'selected' : ''}>${esc(l)}</option>`).join('')}</optgroup>` : ''}`;
}
const docLinkValue = (v) => ({ treatment_id: /^t\d+$/.test(v || '') ? Number(v.slice(1)) : null, appointment_id: /^a\d+$/.test(v || '') ? Number(v.slice(1)) : null });
const docLinkOf = (d) => (d.treatment_id ? `t${d.treatment_id}` : d.appointment_id ? `a${d.appointment_id}` : '');
const docSize = (n) => (n >= 1048576 ? `${fmtNum(Math.round(n / 104857.6) / 10)} MB` : `${fmtNum(Math.max(1, Math.round(n / 1024)))} KB`);

function documentsCard() {
  const docs = P.documents || [];
  const head = (n) => `<h3><span class="ico" style="background:linear-gradient(135deg,var(--indigo),var(--blue))">${icon('folder')}</span>${t('docTitle')} ${n ? `<span class="count">${n}</span>` : ''}</h3>`;
  // WEB-30: the website has no files: only the note, nothing to choose, drop or open
  if (!filesHere()) return '';   // the Photos tab already says files are not on the website (said once)
  return `<section class="card" id="docs-card">${head(docs.length)}
    ${can('photo.add') ? `<div class="form-row">
      <div class="field"><span>${t('docKind')}</span>${choiceHtml('doc-kind', DOC_KINDS.map((k) => [k, t('dk_' + k)]), 'consent')}</div>
      <label class="field">${t('docFor')}<select id="doc-for">${docLinkOptions()}</select></label>
      <label class="field grow2">${t('docNote')}<input id="doc-note" maxlength="300"></label>
      <button class="btn" data-act="docAdd">${icon('plus')}${t('docChoose')}</button></div>` : ''}
    ${docs.length ? `<div class="doc-list">${docs.map((d) => `<div class="doc-row">
      <span class="doc-ico">${icon('folder')}</span><span class="doc-main"><b>${esc(d.name)}</b>
        <small><span class="pill info">${t('dk_' + d.kind)}</span> ${esc(fmtDate(d.date))} · ${esc(docSize(d.size))}${d.treatment_description ? ' · ' + esc((LANG === 'ar' && d.treatment_description_ar) || d.treatment_description) : d.appointment_date ? ' · ' + esc(t('tlVisit')) + ' ' + esc(fmtDate(d.appointment_date)) : ''}${d.note ? ' · ' + esc(d.note) : ''}</small></span>
      <span class="doc-acts"><button class="btn ghost small" data-act="docOpen" data-id="${d.id}">${t('docOpen')}</button>
        ${can('photo.add') ? `<select class="doc-link" data-chg="docLink" data-id="${d.id}" aria-label="${esc(t('docFor'))}">${docLinkOptions(docLinkOf(d))}</select>` : ''}
        ${can('photo.delete') ? `<button class="icon-btn" data-act="docDel" data-id="${d.id}" aria-label="${esc(t('remove'))}">${icon('trash')}</button>` : ''}</span></div>`).join('')}</div>`
    : `<p class="empty">${t('docNone')}</p>`}</section>`;
}

// files dropped on the patient's page that are not pictures: what they are and what they belong to
function askDroppedDocs(files) {
  return modal(`<h3>${esc(t('docDropTitle', P.p.name))}</h3>
    <ul class="doc-drop-list">${files.slice(0, 10).map((f) => `<li>${icon('folder')} ${esc(f.name)}</li>`).join('')}${files.length > 10 ? `<li>+${files.length - 10}</li>` : ''}</ul>
    <div class="form-row"><div class="field"><span>${t('docKind')}</span>${choiceHtml('dd-kind', DOC_KINDS.map((k) => [k, t('dk_' + k)]), 'other')}</div>
      <label class="field">${t('docFor')}<select id="dd-for">${docLinkOptions()}</select></label><label class="field grow2">${t('docNote')}<input id="dd-note" maxlength="300"></label></div>
    <p class="error-line" id="dd-err" hidden></p>
    <div class="modal-actions"><button class="btn ghost" data-v="0">${t('cancel')}</button><button class="btn" data-go="1">${icon('plus')}${t('docDropAdd', files.length)}</button></div>`,
  async (e, o, close) => {
    const ch = e.target.closest('.choice-btn'); if (ch) return setChoice(ch.closest('.choice'), ch.dataset.cv);
    if (e.target.closest('[data-go]')) {
      try {
        const items = [];
        for (const f of files) items.push({ name: f.name, type: f.type, bytes: await readBytes(f) });
        close(await api.addDocumentFiles({ patient_id: P.p.id, kind: $('#dd-kind', o).value, note: $('#dd-note', o).value, ...docLinkValue($('#dd-for', o).value), files: items }));
      } catch (x) { const el = $('#dd-err', o); el.textContent = errorText(x); el.hidden = false; }
      return;
    }
    if (e.target.closest('[data-v]')) close(null);
  });
}

// ---- before / after: two photos of the patient, one over the other with a slider, or side by side
function openCompare(a, b) {
  const [before, after] = [a, b].sort((x, y) => (x.date || '').localeCompare(y.date || '') || x.id - y.id);
  const label = (ph) => [fmtDate(ph.date), ph.situation ? t('sit_' + ph.situation) : '', ph.caption || ''].filter(Boolean).join(' · ');
  return modal(`<div class="cmp-head"><b>${t('cmpTitle')}</b><span class="choice"><button type="button" class="choice-btn on" data-cmp="slide">${t('cmpSlide')}</button><button type="button" class="choice-btn" data-cmp="side">${t('cmpSide')}</button></span></div>
    <div class="cmp slide" id="cmp"><div class="cmp-box"><img class="cmp-a" alt="" src="${esc(fileUrl(before.file_path))}"><div class="cmp-top"><img class="cmp-b" alt="" src="${esc(fileUrl(after.file_path))}"></div><i class="cmp-line"></i></div>
      <input type="range" min="0" max="100" value="50" id="cmp-r" aria-label="${esc(t('cmpSlide'))}"></div>
    <div class="cmp-labels"><span><b>${t('cmpBefore')}</b> ${esc(label(before))}</span><span><b>${t('cmpAfter')}</b> ${esc(label(after))}</span></div>
    <div class="modal-actions"><button class="btn ghost" data-v="0">${t('closePanel')}</button></div>`,
  (e, o, close) => {
    const m = e.target.closest('[data-cmp]');
    if (m) { o.querySelectorAll('[data-cmp]').forEach((x) => x.classList.toggle('on', x === m)); $('#cmp', o).className = `cmp ${m.dataset.cmp}`; return; }
    if (e.target.closest('[data-v]')) close(null);
  },
  (o) => {
    o.querySelector('.modal').classList.add('cmp-modal');
    const r = $('#cmp-r', o), box = $('.cmp-box', o);
    const set = () => box.style.setProperty('--cut', `${r.value}%`);
    r.addEventListener('input', set); set();
  });
}

register({
  docAdd: () => run(async () => {
    const n = await api.addDocuments({ patient_id: S.pid, kind: val('doc-kind'), note: val('doc-note'), ...docLinkValue(val('doc-for')) });
    if (n) { toast(t('docAdded', n)); await refresh(); }
  }),
  docOpen: (el) => run(() => api.openDocument(num(el))),
  docDel: (el) => run(async () => {
    if (!(await confirmDialog(t('docConfirmDelete')))) return;
    await api.deleteDocumentFile(num(el)); await refresh(); await offerUndo();
  }),
  // the photos tab in "compare" mode: tapping photos chooses two
  cmpStart: () => { S.pf.cmp = []; paintBody(false); },
  cmpStop: () => { S.pf.cmp = null; paintBody(false); },
}, {
  docLink: (el) => run(async () => { await api.updateDocument(num(el), docLinkValue(el.value)); await refresh(); }),
});
