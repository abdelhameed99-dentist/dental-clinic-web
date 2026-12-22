'use strict';
// AI-05a: the consultation recorder and note. Before every recording the consent words are shown (Settings > Clinic details) and who
// agreed is chosen; without that there is no recording. The recording is made here with the browser's own recorder and handed to the
// computer, which keeps it in the photos folder. The dentist writes the note (complaint, history, findings, diagnosis, plan, advice) while
// listening back and approves it; only an approved note is part of the patient's history.
// AI-05b: when the doctor set up the AI assistant, the dentist can have the note DRAFTED from their own notes (text only, after the
// patient agreed, without the patient's name and numbers). The draft only fills the empty boxes on screen; nothing is saved until the
// dentist saves or approves it.

// AI-05f: the recording can be written out as text on this computer (free, offline, Arabic dialects); the text fills the AI box, and the AI
// drafts the note with a few-line summary that shows on the patient's card.
const CONS_FIELDS = ['summary', 'complaint', 'history', 'findings', 'diagnosis', 'plan', 'advice'];
const consentWords = () => (LANG === 'ar' ? setting('rec_consent_ar') : setting('rec_consent_en')) || t('recConsentDefault');
const mmss = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

function consultationsCard() {
  const list = P.consultations || [];
  const mine = can('diagnosis.edit');
  return `<section class="card"><div class="card-head"><h3><span class="ico" style="background:linear-gradient(135deg,var(--red),var(--pink))">${icon('mic')}</span>${t('consTitle')}</h3>
      ${mine ? `<span class="card-head-tools"><button class="btn small" data-act="consStart">${icon('mic')}${t('consRecord')}</button><button class="btn ghost small" data-act="consNote">${icon('plus')}${t('consNoteOnly')}</button></span>` : ''}</div>
    ${list.length ? `<div class="cons-list">${list.map((c) => `<button type="button" class="pick-item" data-act="consOpen" data-id="${c.id}"><span class="ss-ico">${icon(c.file_path ? 'mic' : 'tag')}</span>
        <span class="finder-main"><b>${esc(fmtDate(c.date))}${c.duration_s ? ` · ${mmss(c.duration_s)}` : ''}</b><small class="cons-sum" dir="auto">${esc(c.note.summary || c.note.complaint || c.note.diagnosis || t('consNoNote'))}${c.audio_gone_at ? ' · ' + t('consAudioGone') : ''}</small></span>
        ${c.ai_model ? `<span class="pill info">${t('aiPill')}</span>` : ''}${c.approved_at ? `<span class="pill ok">${t('consApproved')}</span>` : `<span class="pill owe">${t('consDraft')}</span>`}</button>`).join('')}</div>`
    : `<p class="empty">${t('consNone')}</p>`}
  </section>`;   // AI-10: no AI drafting of notes any more (the doctor's choice, 2026-12-22); notes drafted earlier keep their mark
}

// the consent: the words to read, who agreed; or a note without a recording
function askConsent() {
  return modal(`<p><b>${t('consConsentTitle')}</b></p><blockquote class="cons-words">${esc(consentWords())}</blockquote>
    <p class="muted small-note">${t('consReadIt')}</p>
    <div class="field"><span>${t('consWhoAgreed')}</span>${choiceHtml('cs-who', [['patient', t('consByPatient')], ['guardian', t('consByGuardian')]], 'patient')}</div>
    <label class="field" id="cs-gname-wrap" hidden><span>${t('consGuardianName')}</span><input id="cs-gname" maxlength="80"></label>
    <label class="check"><input type="checkbox" id="cs-ok"> ${t('consAgreed')}</label>
    <p class="error-line" id="cs-err" hidden>${t('consNeedAgree')}</p>
    <div class="modal-actions"><button class="btn ghost" data-v="0">${t('cancel')}</button><button class="btn ghost" data-v="note">${t('consNoteOnly')}</button><button class="btn" data-v="rec">${icon('mic')}${t('consStartRec')}</button></div>`,
  (e, o, close) => {
    const ch = e.target.closest('[data-choice="cs-who"] [data-cv]');
    if (ch) { setChoice(ch.closest('.choice'), ch.dataset.cv); $('#cs-gname-wrap', o).hidden = ch.dataset.cv !== 'guardian'; return; }
    const b = e.target.closest('[data-v]');
    if (!b) return;
    if (b.dataset.v === '0') return close(null);
    if (b.dataset.v === 'note') return close({ noteOnly: true });
    const who = $('#cs-who', o).value, gname = $('#cs-gname', o).value.trim();
    if (!$('#cs-ok', o).checked || (who === 'guardian' && !gname)) { $('#cs-err', o).hidden = false; return; }
    close({ consent: { given: true, text: consentWords(), by: who === 'guardian' ? `${t('consByGuardian')}: ${gname}` : `${t('consByPatient')} (${P.p.name})` } });
  });
}

// the recorder: a timer, a level, pause and stop; the bytes go to the computer
async function recordConsultation(consent) {
  if (!(await api.recMic())) throw new Error(t('consMicDenied'));
  let stream;
  try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } }); }
  catch { throw new Error(t('consMicDenied')); }
  const mime = ['audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus', 'audio/mp4'].find((m) => window.MediaRecorder && MediaRecorder.isTypeSupported(m)) || '';
  const rec = new MediaRecorder(stream, mime ? { mimeType: mime } : {});
  const chunks = [];
  rec.ondataavailable = (e) => { if (e.data && e.data.size) chunks.push(e.data); };
  let secs = 0, paused = false, tick = null, raf = 0;
  const ac = new AudioContext(), an = ac.createAnalyser(); an.fftSize = 512; ac.createMediaStreamSource(stream).connect(an);
  const buf = new Uint8Array(an.fftSize);
  const stopAll = () => { clearInterval(tick); cancelAnimationFrame(raf); stream.getTracks().forEach((x) => x.stop()); ac.close().catch(() => {}); };
  rec.start(1000);
  const done = await modal(`<div class="cons-rec"><span class="rec-dot"></span><b id="rec-time">0:00</b><span class="rec-level"><i id="rec-lvl"></i></span></div>
    <p class="muted small-note">${t('consRecHint')}</p>
    <div class="modal-actions"><button class="btn ghost" data-v="0">${t('consDiscard')}</button><button class="btn ghost" data-v="pause">${t('consPause')}</button><button class="btn" data-v="1">${t('consStopSave')}</button></div>`,
  async (e, o, close) => {
    const b = e.target.closest('[data-v]');
    if (!b) return;
    if (b.dataset.v === 'pause') { paused = !paused; if (paused) rec.pause(); else rec.resume(); b.textContent = paused ? t('consResume') : t('consPause'); o.querySelector('.cons-rec').classList.toggle('paused', paused); return; }
    if (b.dataset.v === '0') { if (await confirmDialog(t('consDiscardConfirm'), t('consDiscard'))) close(false); return; }
    close(true);
  },
  (o) => {
    tick = setInterval(() => { if (!paused) { secs++; const el = $('#rec-time', o); if (el) el.textContent = mmss(secs); } }, 1000);
    const lvl = $('#rec-lvl', o);
    const draw = () => { an.getByteTimeDomainData(buf); let m = 0; for (const v of buf) m = Math.max(m, Math.abs(v - 128)); if (lvl) lvl.style.width = `${Math.min(100, (m / 128) * 160)}%`; raf = requestAnimationFrame(draw); };
    draw();
  });
  const stopped = new Promise((r) => { rec.onstop = r; });
  if (rec.state !== 'inactive') rec.stop();
  await stopped; stopAll();
  if (!done) return null;
  const blob = new Blob(chunks, { type: rec.mimeType || mime || 'audio/webm' });
  const bytes = new Uint8Array(await blob.arrayBuffer());
  return api.recSave({ patient_id: S.pid, mime: blob.type, bytes, duration_s: secs, consent });
}

// the note, with the recording to listen to
let AI_READY = false, AI_LOCAL_ON = false, AI_ASK = true, AI_PROV = 'claude', AI_HOST = '';   // AI-05b: the AI assistant is set up and on (Settings > Connections > AI assistant); AI-05c: Ollama; AI-05e: the patient's agreement is asked (Claude, another online AI, or Ollama on the internet); AI-06: another online AI (its host)
// the agreement is skipped only for Ollama on this computer or in the clinic's network; Claude and another online AI (AI-06) always ask
const loadAiReady = async () => { const st = await api.aiStatus().catch(() => null); AI_READY = !!(st && st.ready); AI_LOCAL_ON = !!(st && st.provider === 'local'); AI_PROV = (st && st.provider) || 'claude'; AI_HOST = (st && st.online && st.online.host) || ''; AI_ASK = !st || st.provider !== 'local' || st.askConsent !== false; return AI_READY; };
const aiSection = (c) => `<details class="cons-ai"><summary>${icon('activity')} ${t('aiDraftTitle')}</summary>
    <label class="field"><span>${t('aiNotesLbl')}</span><textarea id="ai-notes" dir="auto" rows="4" maxlength="40000" placeholder="${esc(t('aiNotesHint'))}"></textarea></label>
    ${!AI_ASK ? '' : `<label class="check"><input type="checkbox" id="ai-ok"> ${AI_PROV === 'online' ? t('aiConsentLblOnline', esc(AI_HOST)) : t(AI_LOCAL_ON ? 'aiConsentLblOllama' : 'aiConsentLbl')}</label>
    <label class="field"><span>${t('aiConsentBy')}</span><input id="ai-by" value="${esc(c.consent_by || '')}" placeholder="${esc(t('consByPatient'))}"></label>`}
    <div class="form-actions"><button class="btn" type="button" data-v="aidraft">${icon('activity')}${t('aiDraftBtn')}</button></div>
    <p class="muted small-note">${t('aiDraftNote')}</p><div id="ai-out"></div></details>`;

// AI-05f: speech to text on this computer; the summary by the clinic assistant's AI (AI-10: the only AI the doctor kept)
let STT = null, ASK_READY = false;
const sttNote = () => (!STT || !STT.available ? t('sttUnavailable') : STT.downloaded ? t('sttLocalNote') : t('sttFirstTime', STT.mb));
const sttSection = (c) => `<details class="cons-ai cons-stt"${c.transcript ? '' : ' open'}><summary>${icon('mic')} ${t('sttTitle')}</summary>
    <textarea id="stt-text" class="stt-text" dir="auto" rows="5" maxlength="48000" aria-label="${esc(t('sttTitle'))}" ${c.transcript ? '' : 'hidden'}>${esc(c.transcript || '')}</textarea>
    <p class="muted small-note" id="stt-edit-note" ${c.transcript ? '' : 'hidden'}>${t('sttEditNote')}</p>
    <div class="form-actions"><button class="btn${c.transcript ? ' ghost' : ''}" type="button" data-v="stt" ${STT && STT.available ? '' : 'disabled'}>${icon('mic')}${t(c.transcript ? 'sttAgain' : 'sttBtn')}</button>
      <button class="btn${c.transcript ? '' : ' ghost'}" type="button" data-v="sttsum" ${c.transcript ? '' : 'hidden'}>${icon('activity')}${t('sttSumBtn')}</button>
      <button class="btn ghost danger-text" type="button" data-v="sttdel" ${c.transcript ? '' : 'hidden'}>${t('sttDelete')}</button></div>
    <p class="muted small-note" id="stt-msg">${sttNote()}</p><div id="stt-ai"></div></details>`;
// the recording as sound samples, 16,000 a second, one channel (the browser decodes it and changes the rate)
async function toSamples(bytes) {
  const ac = new OfflineAudioContext(1, 1, 16000);
  const buf = await ac.decodeAudioData(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength));
  if (buf.numberOfChannels === 1) return buf.getChannelData(0);
  const out = new Float32Array(buf.length);
  for (let ch = 0; ch < buf.numberOfChannels; ch++) { const d = buf.getChannelData(ch); for (let i = 0; i < d.length; i++) out[i] += d[i] / buf.numberOfChannels; }
  return out;
}
// the AI's draft goes only into the empty boxes; nothing is saved until the dentist saves or approves
async function summarize(c, o) {
  const btn = $('[data-v="sttsum"]', o), out = $('#stt-ai', o);
  if (!ASK_READY) { out.innerHTML = `<p class="muted small-note">${t('sttSumNeedsAi')}</p>`; return; }
  btn.disabled = true; out.innerHTML = `<p class="muted">${t('sttSumWorking')}</p>`;
  try {
    await keepText(c, o);   // the dentist's corrections are what the AI reads
    const r = await api.aiSummarize(c.id);
    let kept = 0;
    for (const k of CONS_FIELDS) {
      const box = $('#cf-' + k, o);
      if (box.value.trim()) { if (r.fields[k]) kept++; continue; }
      if (r.fields[k]) { box.value = r.fields[k]; box.classList.add('ai-filled'); box.addEventListener('input', () => box.classList.remove('ai-filled'), { once: true }); }
    }
    out.innerHTML = `<p class="ai-banner">${icon('alert')} ${t('aiCheckIt', esc(r.model))}${kept ? ' ' + t('aiKeptYours', kept) : ''}</p>`;
    const m = $('#stt-msg', o); if (m) m.textContent = t('sttDone');
    const f = $('#cf-summary', o); if (f) f.scrollIntoView({ block: 'nearest' });
  } catch (x) { out.innerHTML = `<p class="error-line">${esc(errorText(x))}</p>`; } finally { btn.disabled = false; }
}
// the written-out text as the dentist corrected it (kept only when it changed)
async function keepText(c, o) {
  const box = $('#stt-text', o);
  if (!box || box.hidden || box.value.trim() === String(c.transcript || '').trim()) return;
  await api.setConsultationTranscript(c.id, box.value);
  c.transcript = box.value.trim() || null;
}
async function writeOut(c, o) {
  const btn = $('[data-v="stt"]', o), msg = $('#stt-msg', o);
  if (!btn || btn.disabled) return;
  const first = !STT.downloaded;
  if (first && !(await confirmDialog(t('sttDownloadConfirm', STT.mb), t('sttDownloadBtn')))) return;
  btn.disabled = true;
  const off = api.onSttProgress((p) => { if (!p) return; msg.textContent = p.stage === 'download' ? t('sttDownloading', p.done, p.mb) : t('sttListening', mmss(p.seconds || 0)); });
  let done = false;
  try {
    msg.textContent = t('sttPreparing');
    const samples = await toSamples(await api.sttAudio(c.id));
    const r = await api.sttTranscribe({ consultation_id: c.id, samples, download: first });
    STT.downloaded = true; c.transcript = r.text; done = true;
    const box = $('#stt-text', o); box.value = r.text; box.hidden = false; $('#stt-edit-note', o).hidden = false; $('[data-v="sttdel"]', o).hidden = false;
    btn.classList.add('ghost'); btn.lastChild.textContent = t('sttAgain');
    const sum = $('[data-v="sttsum"]', o); sum.hidden = false; sum.classList.remove('ghost');
    msg.textContent = t(ASK_READY ? 'sttDoneDrafting' : 'sttDone');
  } catch (x) { msg.innerHTML = `<span class="error-line">${esc(errorText(x))}</span>`; }
  finally { off(); btn.disabled = false; }
  if (done && ASK_READY) await summarize(c, o);   // straight on to the summary
}

async function openConsultation(id, fresh) {
  const c = id ? await api.getConsultation(id) : { id: null, date: isoToday(), note: {}, file_path: null };
  const mine = can('diagnosis.edit');
  if (mine && c.file_path) { STT = await api.sttStatus().catch(() => null); const a = await api.aiAskStatus().catch(() => null); ASK_READY = !!(a && a.ready && a.on); }   // AI-05f
  let played = false;
  const status = c.approved_at ? `<span class="pill ok">${t('consApprovedBy', esc(c.approved_by || ''), esc(fmtDate(c.approved_at.slice(0, 10))))}</span>` : `<span class="pill owe">${t('consDraft')}</span>`;
  const res = await modal(`<div class="ss-head"><b>${t('consTitleOne', esc(fmtDate(c.date)))}</b>${status}</div>
    ${c.file_path ? `<audio controls preload="metadata"${api.web ? '' : ` src="${esc(fileUrl(c.file_path))}"`} class="cons-audio"></audio>
      <p class="muted small-note">${t('consConsentWas', esc(c.consent_by || ''), esc(c.consent_at ? fmtDate(c.consent_at.slice(0, 10)) : ''))} · ${t('consKeptDays', setting('rec_keep_days') === '0' ? t('consKeepForever') : t('consKeepN', setting('rec_keep_days') || '30'))}</p>`
    : c.audio_gone_at ? `<p class="muted small-note">${t('consAudioGoneOn', esc(fmtDate(c.audio_gone_at.slice(0, 10))))}</p>` : ''}
    ${mine && c.file_path ? sttSection(c) : ''}
    <div class="cons-fields">${CONS_FIELDS.map((k) => `<label class="field${k === 'summary' ? ' cons-summary' : ''}"><span>${t('consF_' + k)}${k === 'summary' && c.ai_model && c.note.summary ? ` <span class="pill info">${t('consSumAiMark', esc(c.ai_model))}</span>` : ''}</span><textarea id="cf-${k}" dir="auto" rows="${k === 'summary' ? 3 : 2}" maxlength="4000" ${mine ? '' : 'disabled'}>${esc(c.note[k] || '')}</textarea></label>`).join('')}</div>
    <div class="modal-actions">${mine && c.id ? `<button class="btn ghost danger-text" data-v="del">${t('consDelete')}</button>` : ''}${mine && c.file_path ? `<button class="btn ghost" data-v="drop">${t('consDropAudio')}</button>` : ''}
      <button class="btn ghost" data-v="0">${t('closePanel')}</button>${mine ? `<button class="btn ghost" data-v="save">${t('consSaveDraft')}</button><button class="btn" data-v="approve">${icon('check')}${t('consApprove')}</button>` : ''}</div>`,
  async (e, o, close) => {
    const b = e.target.closest('[data-v]');
    if (!b) return;
    const note = Object.fromEntries(CONS_FIELDS.map((k) => [k, $('#cf-' + k, o).value]));
    if (b.dataset.v === '0') return close(null);
    if (b.dataset.v === 'stt') return writeOut(c, o);
    if (b.dataset.v === 'sttsum') return summarize(c, o);
    if (b.dataset.v === 'sttdel') {
      if (!(await confirmDialog(t('sttDeleteAsk'), t('sttDelete')))) return;
      try { await api.setConsultationTranscript(c.id, ''); } catch (x) { toast(errorText(x), true); return; }
      c.transcript = null; const box = $('#stt-text', o); box.value = ''; box.hidden = true;
      for (const k of ['stt-edit-note']) $('#' + k, o).hidden = true;
      $('[data-v="sttdel"]', o).hidden = true; $('[data-v="sttsum"]', o).hidden = true; $('#stt-ai', o).innerHTML = '';
      toast(t('sttDeleted')); return;
    }
    if (b.dataset.v === 'aidraft') {
      if (AI_ASK && !$('#ai-ok', o).checked) { toast(t('aiNeedsConsent'), true); return; }   // (the free AI on this computer asks nobody: nothing leaves it)
      b.disabled = true; const out = $('#ai-out', o); out.innerHTML = `<p class="muted">${t(AI_LOCAL_ON ? 'aiWorkingLocal' : 'aiWorking')}</p>`;
      try {
        if (!c.id) c.id = await api.saveConsultationNote({ patient_id: S.pid, note });   // a new note is saved as a draft first, so the agreement is kept with it
        const r = await api.aiDraft({ consultation_id: c.id, text: $('#ai-notes', o).value, consent_by: !AI_ASK ? '' : ($('#ai-by', o).value || t('consByPatient')), provider: AI_LOCAL_ON ? 'local' : AI_PROV });
        let kept = 0;
        for (const k of CONS_FIELDS) {
          const box = $('#cf-' + k, o);
          if (box.value.trim()) { if (r.fields[k]) kept++; continue; }   // never over what the dentist already wrote
          if (r.fields[k]) { box.value = r.fields[k]; box.classList.add('ai-filled'); box.addEventListener('input', () => box.classList.remove('ai-filled'), { once: true }); }
        }
        out.innerHTML = `<p class="ai-banner">${icon('alert')} ${t('aiCheckIt', esc(r.model))}${kept ? ' ' + t('aiKeptYours', kept) : ''}</p>
          <details class="ai-sent"><summary>${t(r.local && r.where === 'computer' ? 'aiWhatRead' : 'aiWhatSent')}</summary><pre>${esc(r.sent)}</pre></details>`;
      } catch (x) { out.innerHTML = `<p class="error-line">${esc(errorText(x))}</p>`; } finally { b.disabled = false; }
      return;
    }
    try {
      if (b.dataset.v === 'del') { if (!(await confirmDialog(t('consDeleteConfirm')))) return; await api.deleteConsultation(c.id); return close('deleted'); }
      if (b.dataset.v === 'drop') { if (!(await confirmDialog(t('consDropConfirm'), t('consDropAudio')))) return; await api.recDropAudio(c.id); return close('saved'); }
      if (c.id) await keepText(c, o);   // AI-05f: the corrected text too
      const nid = await api.saveConsultationNote(c.id ? { id: c.id, note } : { patient_id: S.pid, note });
      if (b.dataset.v === 'approve') await api.approveConsultation(nid);
      close(b.dataset.v === 'approve' ? 'approved' : 'saved');
    } catch (x) { toast(errorText(x), true); }
  },
  (o) => { o.querySelector('.modal').classList.add('cons-modal'); const a = $('.cons-audio', o); if (a) a.addEventListener('play', () => { if (!played) { played = true; api.consultationPlayed(c.id).catch(() => {}); } }); if (fresh) { const f = $('#cf-complaint', o); if (f) f.focus(); }
    if (a && api.web && mine) {   // AI-05g: on the website the recording is kept in this browser's copy (there is no file to point at)
      api.sttAudio(c.id).then((bytes) => { const u = URL.createObjectURL(new Blob([bytes], { type: c.mime || 'audio/webm' })); a.src = u; a.addEventListener('emptied', () => URL.revokeObjectURL(u), { once: true }); })
        .catch(() => { a.replaceWith(Object.assign(document.createElement('p'), { className: 'muted small-note', textContent: t('sttOtherDevice') })); });
    }
    if (fresh && mine && c.file_path && STT && STT.available && STT.downloaded) writeOut(c, o);   // AI-05f: a new recording is written out at once
  });
  if (res) { toast(t(res === 'approved' ? 'consApprovedToast' : res === 'deleted' ? 'consDeletedToast' : 'saved')); await refresh(); if (res === 'deleted') await offerUndo(); }
}

register({
  consStart: () => run(async () => {
    const r = await askConsent();
    if (!r) return;
    if (r.noteOnly) return openConsultation(null, true);
    const id = await recordConsultation(r.consent);
    if (!id) return;
    await refresh();
    await openConsultation(id, true);
  }),
  consNote: () => run(() => openConsultation(null, true)),
  consOpen: (el) => run(() => openConsultation(num(el))),
});
