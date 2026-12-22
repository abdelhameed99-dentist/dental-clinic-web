'use strict';
// COM-11: Settings > Connections > WhatsApp (the doctor connects the clinic's WhatsApp Business number through Meta's Cloud API),
// and the "Send by WhatsApp" button of tomorrow's reminders on the dashboard.

let WA = null;
function whatsappPanel() {
  return `<section class="card" id="wa-card"><h3><span class="ico" style="background:linear-gradient(135deg,var(--green),var(--teal))">${icon('send')}</span>${t('waTitle')}</h3><div id="wa-body"><p class="muted">…</p></div></section>`;
}
async function loadWhatsApp() {
  if (window.api.web) { const b = $('#wa-body'); if (b) b.innerHTML = `<p class="muted">${icon('alert')} ${t('webNotHere')}</p>`; return; }   // WEB-20
  const [st, log, hook] = await Promise.all([api.waStatus().catch(() => null), api.waLog().catch(() => []), api.waHookStatus().catch(() => null)]);
  WA = st;
  const b = $('#wa-body'); if (!b) return;
  if (!WA) { b.innerHTML = `<p class="muted">${t('errorGeneric')}</p>`; return; }
  const field = (id, label, value, extra = '') => `<label class="field"><span>${label}</span><input id="${id}" value="${esc(value || '')}" autocomplete="off" spellcheck="false" ${extra}></label>`;
  const params = ['name', 'date', 'time', 'clinic'];
  const chosen = WA.params || ['name', 'date', 'time'];
  const order = [...chosen, ...params.filter((p) => !chosen.includes(p))];
  b.innerHTML = `<p class="muted">${t('waIntro')}</p>
    <p class="tg-privacy">${icon('dollar')} ${t('waCost')}</p>
    <p class="tg-privacy">${icon('alert')} ${t('waPrivacy')}</p>
    <p class="muted small-note">${t('waNotDone')}</p>
    ${WA.configured ? `<p><b>${t('waConnected', esc(WA.display || WA.phoneId))}</b></p>
      <label class="check tg-switch"><input type="checkbox" id="wa-auto" ${WA.auto ? 'checked' : ''}> <span><b>${t('waAuto')}</b><br><small class="muted">${t('waAutoHint')}</small></span></label>
      <div class="form-row"><label class="field"><span>${t('waTestNo')}</span><input id="wa-test-no" inputmode="tel" autocomplete="off"></label>
        <button class="btn ghost" data-act="waTest" data-lang="en">${icon('send')}${t('waTestBtn')} · EN</button><button class="btn ghost" data-act="waTest" data-lang="ar">${icon('send')}${t('waTestBtn')} · AR</button></div>`
    : `<h4>${t('waStepsTitle')}</h4><ol class="tg-steps"><li>${t('waStep1')}</li><li>${t('waStep2')}</li><li>${t('waStep3')}</li><li>${t('waStep4')}</li></ol>`}
    <div class="form-grid">
      ${field('wa-phone', t('waPhoneId'), WA.phoneId, 'inputmode="numeric"')}
      <label class="field"><span>${WA.token ? t('waTokenKeep') : t('waToken')}</span><input id="wa-token" type="password" autocomplete="off" spellcheck="false"></label>
      ${field('wa-template', t('waTemplate'), WA.template, 'placeholder="visit_reminder"')}
      ${field('wa-lang-en', t('waLangEn'), WA.langEn)}
      ${field('wa-lang-ar', t('waLangAr'), WA.langAr)}
      ${field('wa-version', t('waVersion'), WA.version)}
    </div>
    <p class="muted small-note">${t('waLangHint')}</p>
    <div class="field"><span>${t('waParams')}</span><div class="wa-params">${order.map((p) => `<label class="check"><input type="checkbox" data-wap="${p}" ${chosen.includes(p) ? 'checked' : ''}> ${t('waParam_' + p)}</label>`).join('')}</div>
      <small class="muted">${t('waParamsHint')}</small></div>
    <div class="form-actions">${WA.configured ? `<button class="btn ghost small danger-text" data-act="waClear">${t('waRemove')}</button>` : ''}<button class="btn" data-act="waSetup">${WA.configured ? t('waSave') : t('waConnect')}</button></div>
    ${hookHtml(hook)}
    <h4>${t('waLogTitle')}</h4>
    ${log.length ? `<div class="wa-log">${log.map((r) => `<div class="row"><span class="grow">${esc(r.name || '')} · ${esc(fmtDate(r.date))}${r.time ? ' ' + esc(r.time) : ''}<small class="muted"> · ${esc(fmtDateTime(r.created_at))}${r.auto ? ' · ' + t('waAutoTag') : r.by_name ? ' · ' + esc(r.by_name) : ''}</small></span>
      ${r.status === 'sent' ? `<span class="pill ok">${t('waSentPill')}</span>${deliveryPill(r)}` : `<span class="pill late" title="${esc(waErr(r.error))}">${t('waFailedPill')}</span>`}</div>`).join('')}</div>` : `<p class="muted">${t('waLogNone')}</p>`}`;
  const auto = $('#wa-auto', b);
  if (auto) auto.addEventListener('change', () => run(async () => { WA = await api.waConfigure({ auto: auto.checked }); toast(t('saved')); }));
}
const waErr = (e) => (e === 'no_phone' ? t('waNoPhone') : STR[e] ? t(e) : e || '');
// COM-11b: what Meta said about a reminder it was given (only once answers and delivery reports are on)
const deliveryPill = (r) => (r.delivery === 'read' ? ` <span class="pill ok">${t('waRead')}</span>` : r.delivery === 'delivered' ? ` <span class="pill info">${t('waDelivered')}</span>`
  : r.delivery === 'failed' ? ` <span class="pill late" title="${esc(r.delivery_error || '')}">${t('waNotDelivered')}</span>` : '');

// COM-11b: Settings > WhatsApp > "Patients' answers and delivery reports" (the doctor only: it shows the webhook address and token)
function hookHtml(H) {
  if (!H) return '';
  const copyRow = (label, value) => `<div class="field"><span>${label}</span><div class="form-row"><input readonly value="${esc(value)}" spellcheck="false" class="mono">
    <button class="btn ghost small" data-act="waHookCopy" data-v="${esc(value)}">${t('waHookCopy')}</button></div></div>`;
  const head = `<h4>${t('waHookTitle')}</h4><p class="muted">${t('waHookIntro')}</p><p class="tg-privacy">${icon('alert')} ${t('waHookPrivacy')}</p>`;
  if (H.on) {
    return `${head}<p><b>${t('waHookIsOn')}</b> <small class="muted">${H.last ? t('waHookLast', esc(fmtDateTime(H.last))) : t('waHookNever')}</small></p>
      ${H.error ? `<p class="pill late">${esc(waErr(H.error))}</p>` : ''}
      <h4>${t('waHookStepsTitle')}</h4><ol class="tg-steps"><li>${t('waHookStep1')}</li><li>${t('waHookStep2')}</li><li>${t('waHookStep3')}</li></ol>
      ${H.url ? copyRow(t('waHookUrl'), H.url) : ''}${H.verify ? copyRow(t('waHookVerify'), H.verify) : ''}
      <div class="form-actions"><button class="btn ghost small danger-text" data-act="waHookOff">${t('waHookTurnOff')}</button><button class="btn ghost" data-act="waHookCheck">${icon('refresh')}${t('waHookCheck')}</button></div>`;
  }
  if (!H.cloud) return `${head}<p class="muted">${t('waHookNeedsCloud')}</p>`;
  return `${head}<div class="form-row"><label class="field grow2"><span>${t('waHookAppSecret')}</span><input id="wa-app-secret" type="password" autocomplete="off" spellcheck="false"></label>
    <button class="btn" data-act="waHookOn">${t('waHookTurnOn')}</button></div>`;
}

// COM-11b: the dashboard panel of the answers nobody has dealt with yet. An answer changes nothing by itself: confirming the visit is a
// button somebody presses.
function waReplyRows(list) {
  return list.slice(0, 12).map((r) => {
    const who = r.patients || [];
    const text = r.text || t('waReplyMedia', r.kind || '');
    const sub = `“<bdi>${esc(text)}</bdi>”${who.length > 1 ? ' · ' + esc(t('waReplyFamily', who.map((p) => p.name).join(', '))) : ''}`;   // (the answer keeps its own direction)
    const one = who.length === 1 ? who[0] : null;
    const confirm = one && one.next && one.next.status === 'scheduled'
      ? `<button class="act ok" data-act="waReplyConfirm" data-id="${r.id}" data-appt="${one.next.id}" title="${esc(t('waReplyConfirm', fmtDayMonth(one.next.date)))}" aria-label="${esc(t('waReplyConfirm', fmtDayMonth(one.next.date)))}">${icon('calendar')}</button>` : '';
    const done = `<button class="act" data-act="waReplyDone" data-id="${r.id}" title="${esc(t('waReplyDone'))}" aria-label="${esc(t('waReplyDone'))}">${icon('tick')}</button>`;
    const at = new Date(r.received_at), today = new Date().toDateString() === at.toDateString();
    const right = `<small class="muted" title="${esc(fmtDateTime(r.received_at))}">${esc(today ? at.toLocaleTimeString(loc(), { hour: '2-digit', minute: '2-digit' }) : fmtDayMonth(r.received_at.slice(0, 10)))}</small>`;
    const pid = (one || who[0] || {}).id;
    if (pid) {
      return `<div class="item wa-reply"><button class="item-open" data-act="openPatient" data-id="${pid}">${avatar(one ? one.name : who[0].name)}<span class="item-main"><b>${esc(one ? one.name : who.map((p) => p.name).join(', '))}</b><small>${sub}</small></span>
        <span class="item-right">${right}</span></button>${phoneLink('+' + r.phone, 'compact')}${confirm}${done}</div>`;
    }
    return `<div class="item wa-reply"><span class="item-open">${avatar(r.name || '?')}<span class="item-main"><b>${esc(r.name || '+' + r.phone)} · ${t('waReplyUnknown')}</b><small>${sub}</small></span>
      <span class="item-right">${right}</span></span>${phoneLink('+' + r.phone, 'compact')}${done}</div>`;
  });
}

// the reminders panel: which of tomorrow's visits WhatsApp has reminded (only when the Cloud API is set up)
const WAD = { on: false, byId: new Map() };
async function loadWaDue() {
  const st = await api.waStatus().catch(() => null);
  WAD.on = !!(st && st.configured);
  WAD.byId = new Map(WAD.on ? (await api.waDue().catch(() => [])).map((a) => [a.id, a]) : []);
}
function waPill(apptId) {
  const a = WAD.on && WAD.byId.get(apptId);
  if (!a || !a.wa) return '';
  return a.wa.status === 'sent' ? `<span class="pill ok">${t('waSentPill')}</span>` : `<span class="pill late" title="${esc(waErr(a.wa.error))}">${t('waFailedPill')}</span>`;
}
function waSendAllBtn() {
  if (!WAD.on) return '';
  const n = [...WAD.byId.values()].filter((a) => !a.wa || a.wa.status !== 'sent').length;
  return n ? `<button class="btn small wa-send-all" data-act="waSendAll">${icon('send')}${t('waSendAll', n)}</button>` : '';
}

register({
  // COM-11b
  waHookOn: () => run(async () => { await api.waHookSetup({ appSecret: $('#wa-app-secret').value }); toast(t('waHookOnToast')); loadWhatsApp(); }),
  waHookOff: () => run(async () => { if (!(await confirmDialog(t('waHookOffConfirm'), t('waHookTurnOff')))) return; await api.waHookOff(); loadWhatsApp(); }),
  waHookCheck: () => run(async () => { const r = await api.waHookPull(); toast(t('waHookPulled', r.answers || 0, r.statuses || 0)); loadWhatsApp(); }),
  waHookCopy: (el) => run(async () => { await navigator.clipboard.writeText(el.dataset.v); toast(t('copied')); }),
  waReplyDone: (el) => run(async () => { await api.waReplyDone(Number(el.dataset.id)); await renderDashboard(false); }),
  waReplyConfirm: (el) => run(async () => {
    await api.setAppointmentStatus(Number(el.dataset.appt), 'confirmed');
    await api.waReplyDone(Number(el.dataset.id));
    toast(t('waReplyConfirmed')); await renderDashboard(false);
  }),
  waSetup: () => run(async () => {
    const b = $('#wa-body');
    const params = [...b.querySelectorAll('[data-wap]')].filter((x) => x.checked).map((x) => x.dataset.wap);
    WA = await api.waSetup({ phoneId: $('#wa-phone').value, token: $('#wa-token').value, template: $('#wa-template').value, langEn: $('#wa-lang-en').value, langAr: $('#wa-lang-ar').value, version: $('#wa-version').value, params });
    toast(t('waConnectedToast')); loadWhatsApp();
  }),
  waClear: () => run(async () => { if (!(await confirmDialog(t('waRemoveConfirm'), t('waRemove')))) return; WA = await api.waClear(); loadWhatsApp(); }),
  waTest: (el) => run(async () => { const r = await api.waSendTest($('#wa-test-no').value, el.dataset.lang); toast(t('waTestSent', r.to)); loadWhatsApp(); }),
  waSendAll: (el) => run(async () => {
    el.disabled = true;
    try { const r = await api.waSend(null); toast(t('waSentToast', r.sent, r.failed), r.failed > 0); } finally { el.disabled = false; }
    await renderDashboard(false);
  }),
});
