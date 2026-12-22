'use strict';
// AI-05b: Settings > Connections > AI assistant (doctor only): where the drafting is done and the switch for drafting consultation notes.
// Three choices: Claude online (the Anthropic API key, paid per note), AI-06 another online AI with an OpenAI-style address, or, AI-05c, a free
// open-source model in Ollama on this computer (AI-05e: or on another computer of the clinic, or a server on the internet, at an address the
// doctor types and tests).
let AIST = null, AI_LOCAL = null;   // AI_LOCAL: what Ollama on this computer answered when "Check" was pressed
// AI-10 (2026-12-22): the doctor removed every AI but the clinic assistant through OpenRouter: only its card is shown
function aiPanel() { return `${askCard()}${sttCard()}`; }   // AI-05f: and speech to text on this computer
function aiPanelOld() {
  return `<section class="card" id="ai-card"><h3><span class="ico" style="background:linear-gradient(135deg,var(--purple),var(--indigo))">${icon('activity')}</span>${t('aiTitle')}</h3><div id="ai-body"><p class="muted">…</p></div></section>${askCard()}`;
}
const aiGb = (n) => (n ? `${(n / 1e9).toFixed(1)} GB` : '');
function aiClaudeHtml() {
  return `<p class="tg-privacy">${icon('alert')} ${t('aiPrivacy')}</p>
    <p class="tg-privacy">${icon('dollar')} ${t('aiCost')}</p>
    ${AIST.key ? `<p><b>${t('aiKeySaved', esc(AIST.provider === 'claude' ? AIST.model : 'Claude'))}</b></p>
      <div class="form-actions"><button class="btn ghost small danger-text" data-act="aiClear">${t('aiRemove')}</button></div>`
    : `<ol class="tg-steps"><li>${t('aiStep1')}</li><li>${t('aiStep2')}</li><li>${t('aiStep3')}</li><li>${t('aiStep4')}</li></ol>
      <div class="form-row"><label class="field grow2"><span>${t('aiKey')}</span><input id="ai-key" type="password" autocomplete="off" spellcheck="false" placeholder="sk-ant-…"></label>
      <button class="btn" data-act="aiSaveKey">${t('aiSaveKey')}</button></div>`}`;
}
function aiLocalHtml() {
  const L = AI_LOCAL;
  const found = !L ? '' : L.error ? `<p class="error-line">${esc(L.error)}</p>`
    : !L.models.length ? `<p class="error-line">${t('aiLocalNone')}</p>`
    : `<p class="muted small-note">${t('aiLocalFound', L.models.length, esc(L.version || '?'))}</p>
      <div class="form-row"><label class="field grow2"><span>${t('aiLocalPick')}</span><select id="ai-model">${L.models.map((m) => `<option value="${esc(m.name)}" ${m.name === AIST.model ? 'selected' : ''}>${esc(m.name)}${m.parameters ? ` · ${esc(m.parameters)}` : ''}${m.size ? ` · ${aiGb(m.size)}` : ''}</option>`).join('')}</select></label>
      <button class="btn" data-act="aiUseModel">${t('aiLocalUse')}</button></div>`;
  const W = AIST.where;
  return `<div class="form-row"><label class="field grow2"><span>${t('aiOllamaAddr')}</span><input id="ai-url" type="url" dir="ltr" autocomplete="off" spellcheck="false" value="${esc(AIST.custom ? AIST.url : '')}" placeholder="${esc(t('aiOllamaAddrHint'))}"></label>
      <button class="btn ghost" data-act="aiTestUrl">${icon('refresh')}${t('aiOllamaTest')}</button>
      ${AIST.custom ? `<button class="btn ghost small" data-act="aiResetUrl">${t('aiOllamaThisPc')}</button>` : ''}</div>
    <p class="muted small-note">${t('aiOllamaAddrNote')}</p>
    <p class="tg-privacy">${icon(W === 'computer' ? 'lock' : 'alert')} ${t(W === 'internet' ? 'aiOllamaInternet' : W === 'network' ? 'aiOllamaNetwork' : 'aiLocalPrivacy', esc(AIST.url))}</p>
    <p class="tg-privacy">${icon('dollar')} ${t('aiLocalCost')}</p>
    ${AIST.provider === 'local' && AIST.model ? `<p><b>${t('aiLocalSaved', esc(AIST.model))}</b></p>` : `<ol class="tg-steps"><li>${t('aiLocalStep1')}</li><li>${t('aiLocalStep2')}</li><li>${t('aiLocalStep3')}</li><li>${t('aiStep4')}</li></ol>`}
    <div class="form-actions"><button class="btn ghost small" data-act="aiLocalCheck">${icon('refresh')}${t(AIST.model && AIST.provider === 'local' ? 'aiLocalChange' : 'aiLocalCheck')}</button></div>
    <div id="ai-local">${found}</div>`;
}
// AI-06: another online AI with an OpenAI-style address: the address, the model and the token are typed here; the token is never shown again
function aiOnlineHtml() {
  const o = AIST.online || {};
  return `<p class="tg-privacy">${icon('alert')} ${t('aiOnlinePrivacy')}</p>
    <p class="tg-privacy">${icon('dollar')} ${t('aiOnlineCost')}</p>
    ${o.configured ? `<p><b>${t('aiOnlineSaved', esc(o.host || ''), esc(o.model || ''))}</b></p>` : `<ol class="tg-steps"><li>${t('aiOnlineStep1')}</li><li>${t('aiOnlineStep2')}</li><li>${t('aiOnlineStep3')}</li><li>${t('aiStep4')}</li></ol>`}
    <p class="muted small-note">${t('aiOnlineExamples')}</p>
    <div class="form-row"><label class="field grow2"><span>${t('aiOnlineUrl')}</span><input id="ai-o-url" dir="ltr" type="text" autocomplete="off" spellcheck="false" placeholder="https://…/v1"></label>
      <label class="field"><span>${t('aiOnlineModel')}</span><input id="ai-o-model" dir="ltr" type="text" autocomplete="off" spellcheck="false" value="${esc(o.model || '')}"></label></div>
    <div class="form-row"><label class="field grow2"><span>${t('aiOnlineToken')}</span><input id="ai-o-token" dir="ltr" type="password" autocomplete="off" spellcheck="false"></label>
      <button class="btn" data-act="aiOnlineSave">${t('aiOnlineSave')}</button></div>
    ${o.configured ? `<p class="muted small-note">${t('aiOnlineKeep')}</p>
      <div class="form-actions"><button class="btn ghost small" data-act="aiOnlineTest">${t('aiOnlineTest')}</button><button class="btn ghost small danger-text" data-act="aiOnlineRemove">${t('aiOnlineRemove')}</button></div>
      <div id="ai-o-result"></div>` : ''}`;
}
// AI-09b: the clinic assistant (ask about the clinic's records), with the doctor's own rules for it
let ASKST = null, ASK_ENG = null, OR_MODELS = null, OR_TRIED = false;   // AI-10: OR_MODELS: OpenRouter's models, once loaded   // AI-09g: ASK_ENG: the choice shown (before it is saved)
// AI-05f: speech to text on this computer: which model, which language, download once, remove
function sttCard() {
  return `<section class="card" id="stt-card"><h3><span class="ico" style="background:linear-gradient(135deg,var(--red),var(--pink))">${icon('mic')}</span>${t('sttSetTitle')}</h3><div id="stt-body"><p class="muted">…</p></div></section>`;
}
async function loadSttSettings() {
  const st = await api.sttStatus().catch(() => null);
  const b = $('#stt-body'); if (!b) return;
  if (!st) { b.innerHTML = `<p class="muted">${t('errorGeneric')}</p>`; return; }
  if (!st.available) { b.innerHTML = `<p class="muted">${t('sttSetIntro')}</p><p class="error-line">${t('sttUnavailable')}</p>`; return; }
  const pick = (id, cur, opts) => `<div class="choice" role="radiogroup">${opts.map(([v, label]) => `<button type="button" class="choice-btn ${cur === v ? 'on' : ''}" data-act="${id}" data-v="${v}" aria-pressed="${cur === v}">${label}</button>`).join('')}</div>`;
  b.innerHTML = `<p class="muted">${t('sttSetIntro')}</p>
    <p class="tg-privacy">${icon('lock')} ${t('sttPrivacy')}</p>
    <div class="field"><span>${t('sttModel')}</span>${pick('sttModel', st.model, [['dialect', t('sttModelDialect')], ['general', t('sttModelGeneral')]])}</div>
    <div class="field"><span>${t('sttLang')}</span>${pick('sttLang', st.lang, [['ar', t('sttLangAr')], ['en', t('sttLangEn')], ['auto', t('sttLangAuto')]])}</div>
    <p id="stt-set-msg" class="${st.downloaded ? '' : 'muted'}">${st.downloaded ? `${icon('check')} ${t('sttReady')}` : t('sttNotYet', st.mb)}</p>
    <div class="form-actions">${st.downloaded ? `<button class="btn danger-ghost" data-act="sttRemove">${t('sttRemove')}</button>` : `<button class="btn" data-act="sttDownload">${t('sttDownloadBtn')}</button>`}</div>`;
}
function askCard() {
  return `<section class="card" id="ask-card"><h3><span class="ico" style="background:linear-gradient(135deg,var(--teal),var(--blue))">${icon('activity')}</span>${t('askSetTitle')}</h3><div id="ask-body"><p class="muted">…</p></div></section>`;
}
async function loadAskSettings() {
  ASKST = await api.aiAskStatus().catch(() => null);
  const b = $('#ask-body'); if (!b) return;
  if (!ASKST) { b.innerHTML = `<p class="muted">${t('errorGeneric')}</p>`; return; }
  const orView = ASKST.engine === 'openrouter';   // AI-10: OpenRouter only (the Ollama choice was removed)
  const why = ASKST.ready ? '' : orView ? t('orNotYet') : ASKST.where === 'internet' ? t('askNeedsClinic') : t('askNeedsOllama');
  b.innerHTML = `<p class="muted">${t('askSetIntro')}</p>
    <ul class="tg-list"><li>${t('askRuleRead')}</li><li>${t('askRuleRights')}</li><li>${t('askRuleSaved')}</li></ul>
    ${orView ? orHtml() : `<p class="tg-privacy">${icon(ASKST.where === 'computer' ? 'lock' : 'alert')} ${t(ASKST.where === 'computer' ? 'askPrivacyPc' : ASKST.where === 'network' ? 'askPrivacyNet' : 'askNeedsClinic')}</p>`}
    ${why ? `<p class="error-line">${why}</p>` : `<label class="check tg-switch"><input type="checkbox" id="ask-on" ${ASKST.on ? 'checked' : ''}> <span><b>${t('askSwitch')}</b><br><small class="muted">${t('askSwitchHint', esc(ASKST.model || ''))}</small></span></label>`}
    ${why ? '' : `<label class="check tg-switch"><input type="checkbox" id="ask-act" ${ASKST.act ? 'checked' : ''}> <span><b>${t('askAct')}</b><br><small class="muted">${t('askActHint')}</small></span></label>`}
    ${why ? '' : `<label class="check tg-switch"><input type="checkbox" id="ask-daily" ${ASKST.daily ? 'checked' : ''}> <span><b>${t('briefDaily')}</b><br><small class="muted">${t('briefDailyHint')}</small></span></label>`}
    ${!why && ASKST.act && !orView ? `<div class="form-row"><label class="field grow2"><span>${t('visionModel')}</span><input id="ask-vision" dir="ltr" spellcheck="false" value="${esc(ASKST.vision || '')}" placeholder="${esc(t('visionHint', ASKST.model || ''))}"></label><button class="btn ghost" data-act="askVision">${t('save')}</button></div>
    <p class="muted small-note">${t('visionNote')}</p>` : ''}
    <label class="field"><span>${t('askRules')}</span><textarea id="ask-rules" rows="5" maxlength="4000" dir="auto" placeholder="${esc(t('askRulesHint'))}">${esc(ASKST.rules)}</textarea></label>
    <p class="muted small-note">${t('askRulesNote')}</p>
    <div class="form-actions"><button class="btn" data-act="askSaveRules">${t('askRulesSave')}</button></div>
    <label class="field"><span>${t('askPatientInfo')}</span><textarea id="ask-pinfo" rows="5" maxlength="4000" dir="auto" placeholder="${esc(t('askPatientInfoHint'))}">${esc(ASKST.patientInfo || '')}</textarea></label>
    <p class="muted small-note">${t('askPatientInfoNote')}</p>
    <div class="form-actions"><button class="btn" data-act="askSavePinfo">${t('askRulesSave')}</button></div>`;
  const sw = $('#ask-on', b);
  if (sw) sw.addEventListener('change', () => run(async () => { ASKST = await api.aiAskConfigure({ on: sw.checked }); toast(t('saved')); refreshAskNav(); }));
  if (orView && ASKST.orKey && !OR_MODELS && !OR_TRIED) { OR_TRIED = true; api.aiOrModels().then((m) => { OR_MODELS = m; loadAskSettings(); }).catch(() => {}); }   // AI-10: the list to choose from
  const act = $('#ask-act', b);   // AI-09d
  if (act) act.addEventListener('change', () => run(async () => { ASKST = await api.aiAskConfigure({ act: act.checked }); toast(t('saved')); loadAskSettings(); }));
  const daily = $('#ask-daily', b);   // AI-09c
  if (daily) daily.addEventListener('change', () => run(async () => { ASKST = await api.aiAskConfigure({ daily: daily.checked }); toast(t('saved')); }));
}
// AI-09g: OpenRouter on the internet: the warning, the key (never shown again once saved), the model, and the doctor's "I accept"
function orHtml() {
  return `<p class="tg-privacy or-warn">${icon('alert')} ${t('orWarn')}</p>
    <ul class="tg-list"><li>${t('orHow1')}</li><li>${t('orHow2')}</li></ul>
    <div class="form-row"><label class="field grow2"><span>${t('orKey')}</span><input id="or-key" type="password" dir="ltr" autocomplete="off" spellcheck="false" placeholder="${esc(ASKST.orKey ? t('orKeySaved') : 'sk-or-v1-…')}"></label>
      </div>
    <div class="form-row"><label class="field grow2"><span>${t('orModel')}</span>${OR_MODELS ? `<select id="or-model" dir="ltr">${(OR_MODELS.some((m) => m.id === ASKST.orModel) ? OR_MODELS : [{ id: ASKST.orModel, name: ASKST.orModel, free: false, per_million: null }, ...OR_MODELS]).map((m) => `<option value="${esc(m.id)}" ${m.id === ASKST.orModel ? 'selected' : ''}>${esc(m.name)}${m.id !== m.name ? ` (${esc(m.id)})` : ''} · ${m.free ? t('orFree') : m.per_million !== null ? t('orPrice', fmtNum(m.per_million)) : ''}</option>`).join('')}</select>`
      : `<input id="or-model" dir="ltr" spellcheck="false" value="${esc(ASKST.orModel || 'openrouter/free')}">`}</label>
      ${OR_MODELS ? '' : `<button class="btn ghost" data-act="orModels">${icon('refresh')}${t('orModelsLoad')}</button>`}</div>
    <p class="muted small-note">${t('orModelNote', esc(ASKST.orModel || 'openrouter/free'))}</p>
    <label class="check"><input type="checkbox" id="or-accept" ${ASKST.orConsent ? 'checked disabled' : ''}> <span>${t('orAccept')}</span></label>
    <div class="form-actions"><button class="btn" data-act="orSave">${t('orSave')}</button>${ASKST.orKey ? `<button class="btn ghost" data-act="orTest">${t('aiOllamaTest')}</button><button class="btn danger-ghost" data-act="orClear">${t('orClear')}</button>` : ''}</div>`;
}
async function loadAiSettings() {
  loadAskSettings();
  loadSttSettings();
  AIST = await api.aiStatus().catch(() => null);
  const b = $('#ai-body'); if (!b) return;
  if (!AIST) { b.innerHTML = `<p class="muted">${t('errorGeneric')}</p>`; return; }
  const local = AIST.provider === 'local';
  b.innerHTML = `<p class="muted">${t('aiIntro')}</p>
    <ul class="tg-list"><li>${t('aiRule4')}</li></ul>
    <div class="field"><span>${t('aiWhere')}</span><div class="choice" role="radiogroup">${['claude', 'online', 'local'].map((p) => `<button type="button" class="choice-btn ${AIST.provider === p ? 'on' : ''}" data-act="aiProvider" data-v="${p}" aria-pressed="${AIST.provider === p}">${t(p === 'local' ? 'aiProvLocal' : p === 'online' ? 'aiProvOnline' : 'aiProvClaude')}</button>`).join('')}</div></div>
    ${local ? aiLocalHtml() : AIST.provider === 'online' ? aiOnlineHtml() : aiClaudeHtml()}
    ${AIST.configured ? `<label class="check tg-switch"><input type="checkbox" id="ai-on" ${AIST.on ? 'checked' : ''}> <span><b>${t('aiSwitch')}</b><br><small class="muted">${t('aiSwitchHint')}</small></span></label>` : ''}`;
  const sw = $('#ai-on', b);
  if (sw) sw.addEventListener('change', () => run(async () => { AIST = await api.aiConfigure({ on: sw.checked }); toast(t('saved')); }));
}
async function aiCheckLocal() {
  const box = $('#ai-local'); if (box) box.innerHTML = `<p class="muted">${t('aiLocalChecking')}</p>`;
  try { AI_LOCAL = await api.aiLocalModels(); } catch (x) { AI_LOCAL = { error: errorText(x), models: [] }; }
  loadAiSettings();
}
register({
  sttModel: (el) => run(async () => { await api.sttConfigure({ model: el.dataset.v }); toast(t('saved')); loadSttSettings(); }),
  sttLang: (el) => run(async () => { await api.sttConfigure({ lang: el.dataset.v }); toast(t('saved')); loadSttSettings(); }),
  sttDownload: (el) => run(async () => {
    el.disabled = true;
    const msg = $('#stt-set-msg');
    const off = api.onSttProgress((p) => { if (msg && p && p.stage === 'download') msg.textContent = t('sttDownloading', p.done, p.mb); });
    try { await api.sttDownload(); toast(t('sttReady')); } finally { off(); el.disabled = false; loadSttSettings(); }
  }),
  sttRemove: () => run(async () => { if (!(await confirmDialog(t('sttRemoveAsk'), t('sttRemove')))) return; await api.sttRemove(); loadSttSettings(); }),
  askEngine: (el) => run(async () => {   // AI-09g: going back to Ollama is saved at once; OpenRouter waits for the key and "I accept"
    ASK_ENG = el.dataset.v;
    if (ASK_ENG === 'ollama' && ASKST && ASKST.engine !== 'ollama') { ASKST = await api.aiAskEngine({ engine: 'ollama' }); toast(t('saved')); refreshAskNav(); }
    loadAskSettings();
  }),
  orSave: () => run(async () => {
    const accept = $('#or-accept').checked;
    if (!accept) return toast(t('aiOrConsent'), true);
    ASKST = await api.aiAskEngine({ engine: 'openrouter', key: $('#or-key').value, model: $('#or-model').value, accept });
    ASK_ENG = null; toast(t('saved')); refreshAskNav(); loadAskSettings();
  }),
  orModels: () => run(async () => { OR_MODELS = await api.aiOrModels(); loadAskSettings(); }),   // AI-10
  orTest: () => run(async () => { const r = await api.aiOrTest(); toast(t('orTestOk', r.model)); }),
  orClear: () => run(async () => { if (!(await confirmDialog(t('orClearAsk'), t('orClear')))) return; ASKST = await api.aiOrClear(); ASK_ENG = null; toast(t('saved')); refreshAskNav(); loadAskSettings(); }),
  askVision: () => run(async () => { ASKST = await api.aiSetVisionModel($('#ask-vision').value); toast(t('saved')); }),   // AI-09e
  askSavePinfo: () => run(async () => { ASKST = await api.aiAskConfigure({ patientInfo: $('#ask-pinfo').value }); toast(t('saved')); }),   // AI-11
  askSaveRules: () => run(async () => { ASKST = await api.aiAskConfigure({ rules: $('#ask-rules').value }); toast(t('saved')); }),
  aiSaveKey: () => run(async () => { AIST = await api.aiSetKey($('#ai-key').value); toast(t('aiKeyOk')); loadAiSettings(); }),
  aiClear: () => run(async () => { if (!(await confirmDialog(t('aiRemoveConfirm'), t('aiRemove')))) return; AIST = await api.aiClear(); loadAiSettings(); }),
  aiProvider: (el) => run(async () => {
    if (el.dataset.v === (AIST && AIST.provider)) return;
    AIST = await api.aiUseProvider({ provider: el.dataset.v });
    await loadAiSettings();
    if (el.dataset.v === 'local' && !AI_LOCAL) aiCheckLocal();
  }),
  aiOnlineSave: () => run(async () => { AIST = await api.aiOnlineSet({ url: $('#ai-o-url').value, model: $('#ai-o-model').value, token: $('#ai-o-token').value }); toast(t('aiOnlineSavedNow')); loadAiSettings(); }),
  aiOnlineTest: () => run(async () => {
    const box = $('#ai-o-result'); if (box) box.innerHTML = `<p class="muted">${t('aiOnlineTesting')}</p>`;
    try { const r = await api.aiOnlineTest(); if (box) box.innerHTML = `<p>${icon('check')} ${t('aiOnlineTestOk', esc(r.host), esc(r.model))}</p>`; } catch (x) { if (box) box.innerHTML = `<p class="error-line">${esc(errorText(x))}</p>`; }
  }),
  aiOnlineRemove: () => run(async () => { if (!(await confirmDialog(t('aiOnlineRemoveConfirm'), t('aiOnlineRemove')))) return; AIST = await api.aiOnlineClear(); loadAiSettings(); }),
  aiLocalCheck: () => aiCheckLocal(),
  // AI-05e: the address is tested with Ollama there and kept only when it answers; then its models are listed
  aiTestUrl: () => run(async () => {
    const box = $('#ai-local'); if (box) box.innerHTML = `<p class="muted">${t('aiLocalChecking')}</p>`;
    try { AIST = await api.aiSetLocalUrl($('#ai-url').value); } catch (x) { if (box) box.innerHTML = `<p class="error-line">${esc(errorText(x))}</p>`; return; }
    toast(t('aiOllamaOk'));
    await aiCheckLocal();
  }),
  aiResetUrl: () => run(async () => { AIST = await api.aiSetLocalUrl(''); AI_LOCAL = null; await aiCheckLocal(); }),
  aiUseModel: () => run(async () => { AIST = await api.aiUseProvider({ provider: 'local', model: $('#ai-model').value }); toast(t('aiLocalOk', AIST.model)); AI_LOCAL = null; loadAiSettings(); }),
});
