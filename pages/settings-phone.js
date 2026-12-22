'use strict';

// ---------- settings > phone & tablet: the encrypted copy of the clinic data that the phone and tablet apps show (PH-01) ----------
// The computer stays the only place where patients are written; this page switches the copy on, shows what it holds and which
// devices are paired, and pairs a new one (a QR code and a typed code that carry the secret key).
function phonePanel() {
  return `<section class="card c-blue wide-card" id="phone-card"><h3><span class="ico" style="background:linear-gradient(135deg,var(--blue),var(--indigo))">${icon('phone')}</span>${t('phoneTitle')}</h3>
    <p class="muted">${t('phoneIntro')}</p><div id="phone-body"><p class="muted">…</p></div></section>`;
}

const PHONE_PHOTO_CHOICES = [['all', 'phonePhotosAll'], ['recent', 'phonePhotosRecent'], ['none', 'phonePhotosNone']];
const PHONE_DAY_CHOICES = [7, 14, 30, 90];

async function loadPhone() {
  const el = $('#phone-body');
  if (!el) return;
  const s = await api.phoneStatus();
  const sw = `<label class="check"><input type="checkbox" data-chg="phoneToggle" ${s.enabled ? 'checked' : ''}> ${t('phoneSwitch')}</label>`;
  if (!s.enabled) { el.innerHTML = `${sw}<p class="muted small-note">${t('phoneOffNote')}</p>`; return; }
  const c = s.counts;
  const devices = s.devices.length
    ? `<ul class="phone-devices">${s.devices.map((d) => `<li><span><b>${esc(d.name)}</b><small class="muted">${esc(d.user_name ? t('phoneForAccount', d.user_name) : t('phoneForOld'))}</small><small class="muted">${d.last_seen ? t('phoneSeen', esc(fmtDateTime(d.last_seen))) : t('phoneNeverSeen')}</small></span>
        <button class="btn ghost small" data-act="phoneUnpair" data-id="${esc(d.id)}">${icon('trash')}${t('phoneDisconnect')}</button></li>`).join('')}</ul>`
    : `<p class="muted">${t('phoneNoDevices')}</p>`;
  const anyRoad = s.cloud.on || s.lan.running;
  el.innerHTML = `${sw}
    <p><b>${s.last ? t('phoneLast', esc(fmtDateTime(s.last))) : t('phoneNotYet')}</b>${c ? `<br><span class="muted">${t('phoneCounts', c.patients, c.photos)}</span>` : ''}${s.busy ? `<br><span class="muted">${t('phoneBusy')}</span>` : ''}${s.imports && s.imports.n ? `<br><span class="muted">${t('phoneImports', s.imports.n, esc(fmtDateTime(s.imports.last)))}</span>` : ''}</p>
    ${s.lastError ? `<p class="error-line">${t('phoneError', esc(s.lastError))}</p>` : ''}
    <div class="form-grid">
      <div class="field"><span>${t('phonePhotos')}</span>${choiceHtml('phone-photos', PHONE_PHOTO_CHOICES.map(([v, k]) => [v, t(k)]), s.config.photos, { inputAttrs: 'data-chg="phoneCfg" data-k="photos"' })}
        <small class="muted">${t('phonePhotosHint', s.photos_total, s.estimate_mb)}</small></div>
      <div class="field"><span>${t('phoneValid')}</span>${choiceHtml('phone-valid', PHONE_DAY_CHOICES.map((d) => [d, t('phoneDays', d)]), s.config.valid_days, { inputAttrs: 'data-chg="phoneCfg" data-k="valid_days"' })}
        <small class="muted">${t('phoneValidHint')}</small></div>
    </div>
    ${lanBlock(s.lan)}
    ${cloudBlock(s.cloud)}
    ${loginBlock(s)}
    ${s.waiting ? `<p class="muted small-note">${t('phoneWaiting')}</p>` : ''}
    <div class="form-actions wrap">
      <button class="btn" data-act="phonePair" ${anyRoad ? '' : 'disabled'}>${icon('plus')}${t('phonePair')}</button>
      <button class="btn ghost" data-act="phonePublish">${icon('upload')}${t('phonePublish')}</button>
    </div>
    ${anyRoad ? '' : `<p class="muted small-note">${t('phoneNoRoad')}</p>`}
    <h4>${t('phoneDevices')}</h4>${devices}
    <div class="danger-zone"><div><b>${t('phoneDisconnectAll')}</b><p class="muted">${t('phoneDisconnectAllHint')}</p></div>
      <button class="btn danger" data-act="phoneDisconnectAll">${icon('trash')}${t('phoneDisconnectAll')}</button></div>`;
}

// the clinic Wi-Fi road: the phones on the same network ask this computer directly (no account, no internet)
const lanErr = (e) => (STR[e] ? t(e) : e);
function lanBlock(l) {
  return `<div class="phone-road" id="phone-lan"><h4>${icon('home')}${t('phoneLanTitle')}</h4>
    <p class="muted small-note">${t('phoneLanIntro')}</p>
    ${l.on ? `${l.urls.length ? `<p>${t('phoneLanAt')}</p><p class="path">${l.urls.map(esc).join('<br>')}</p>` : `<p class="error-line">${t('phoneLanNoAddress')}</p>`}
      ${l.error ? `<p class="error-line">${esc(lanErr(l.error))}</p>` : ''}
      <p class="muted small-note">${t('phoneLanHint')}</p>
      <div class="form-actions wrap"><button class="btn ghost small" data-act="phoneLanOff">${icon('x')}${t('phoneLanOff')}</button></div>`
    : `${l.error ? `<p class="error-line">${esc(lanErr(l.error))}</p>` : ''}
      <div class="form-actions wrap"><button class="btn small" data-act="phoneLanOn">${t('phoneLanOn')}</button>
        <label class="field inline-field"><span>${t('phoneLanPort')}</span><input id="phone-lan-port" class="mono" inputmode="numeric" data-digits maxlength="5" value="${esc(l.port)}"></label></div>`}</div>`;
}

// SYNC-01: who may sign in on a phone (or the web app) with a name and a password, with no code to scan
function loginBlock(s) {
  const list = (s.logins || []).filter((u) => u.active);
  return `<div class="phone-road" id="phone-login"><h4>${icon('lock')}${t('phoneLoginTitle')}</h4>
    <p class="muted small-note">${t('phoneLoginIntro')}</p>
    ${s.cloud.on ? `<ul class="phone-devices">${list.map((u) => `<li><span><b>${esc(u.name)}</b><small class="muted">${esc(u.username)} · ${esc(t(u.role === 'doctor' ? 'roleDoctor' : 'roleAssistant'))}</small><small class="muted">${u.on ? t('phoneLoginOn') : t('phoneLoginOff')}</small></span>
      ${u.on ? `<button class="btn ghost small" data-act="phoneLoginOff" data-id="${u.id}">${t('phoneLoginTurnOff')}</button>` : `<button class="btn small" data-act="phoneLoginOn" data-id="${u.id}" data-name="${esc(u.name)}">${t('phoneLoginTurnOn')}</button>`}</li>`).join('')}</ul>`
    : `<p class="muted small-note">${t('phoneLoginNeedsCloud')}</p>`}</div>`;
}

// asks for the password of the account (it is used once, to seal that account's sign-in record, and is not kept)
const askLoginPassword = (name) => modal(`<p><b>${t('phoneLoginPwTitle', esc(name))}</b></p><p class="muted small-note">${t('phoneLoginPwHint')}</p>
    <label class="field"><input id="m-login-pw" type="password" dir="ltr" autocomplete="off"></label>${modalButtons(t('phoneLoginTurnOn'))}`,
(e, o, close) => {
  const b = e.target.closest('[data-v]'); if (!b) return;
  if (b.dataset.v !== '1') return close(null);
  const v = $('#m-login-pw', o).value;
  close(v || null);
});

// the internet road: a server of the clinic's own on a free Cloudflare account (see cloud/README.md)
const cloudErr = (e) => (STR[e] ? t(e) : e);
function cloudBlock(c) {
  const info = c.info;
  return `<div class="phone-road" id="phone-cloud"><h4>${icon('upload')}${t('phoneCloudTitle')}</h4>
    <p class="muted small-note">${t('phoneCloudIntro')}</p>
    ${c.on ? `<p class="path">${esc(c.url)}</p>
      <p><b>${c.last ? t('phoneCloudLast', esc(fmtDateTime(c.last))) : t('phoneCloudNever')}</b>${info ? `<br><span class="muted">${t('phoneCloudStorage', esc(info.storage || ''), info.objects ?? 0, Math.round((info.bytes || 0) / 1048576))}</span>` : ''}</p>
      ${c.progress && c.progress.total ? `<p class="muted">${t('phoneCloudProgress', fmtNum(c.progress.sent || 0), fmtNum(c.progress.total))}</p>` : ''}
      ${c.error ? `<p class="error-line">${esc(cloudErr(c.error))}</p>` : ''}
      <div class="phone-ios"><b>${t('phoneIosTitle')}</b><p class="muted small-note">${t('phoneIosText')}</p><p class="path" dir="ltr">${esc(c.url)}/app/</p>
        <button class="btn ghost small" data-act="phoneIosCopy" data-url="${esc(c.url)}/app/">${t('phoneIosCopy')}</button></div>
      <div class="form-actions wrap"><button class="btn ghost small" data-act="phoneCloudTest">${icon('check')}${t('phoneCloudTest')}</button>
        <button class="btn ghost small" data-act="phoneCloudSteps">${t('phoneCloudSteps')}</button>
        <button class="btn ghost small" data-act="phoneCloudOff">${icon('x')}${t('phoneCloudOff')}</button></div>`
    : `<label class="field"><span>${t('phoneCloudAddress')}</span><input id="phone-cloud-url" dir="ltr" class="mono" value="${esc(c.url || c.default_url || '')}" placeholder="https://dental-crm-sync.your-name.workers.dev" autocomplete="off"></label>
      ${c.error ? `<p class="error-line">${esc(cloudErr(c.error))}</p>` : ''}
      <div class="form-actions wrap"><button class="btn small" data-act="phoneCloudOn">${t('phoneCloudConnect')}</button>
        <button class="btn ghost small" data-act="phoneCloudSteps">${t('phoneCloudSteps')}</button></div>`}</div>`;
}

const showCloudSteps = () => modal(`<p><b>${t('phoneCloudStepsTitle')}</b></p>
    <ol class="cloud-steps">${[t('phoneCloudStep1'), t('phoneCloudStep2'), t('phoneCloudStep3'), t('phoneCloudStep4'), t('phoneCloudStep5'), t('phoneCloudStep6'), t('phoneCloudStep7')].map((x) => `<li>${esc(x)}</li>`).join('')}</ol>
    <p class="muted small-note">${t('phoneCloudStepsNote')}</p>
    <div class="modal-actions"><button class="btn" data-v="1">${t('autoKeyDone')}</button></div>`, (e, o, close) => { if (e.target.closest('[data-v]')) close(true); });

// asks for the device's name and (PH-17) whose phone it is: the doctor's gets everything, an assistant's gets only what her account may see
async function askPhoneName() {
  const users = ((await api.usersList()).users || []).filter((u) => u.active);
  return modal(`<p><b>${t('phonePairTitle')}</b></p>
    <div class="field"><span>${t('phonePairWho')}</span><div class="choice" id="m-phone-who">${users.map((u) => `<button type="button" class="choice-btn" data-uid="${u.id}">${esc(u.name)} <small class="muted">· ${esc(t(u.role === 'doctor' ? 'roleDoctor' : 'roleAssistant'))}</small></button>`).join('')}</div>
      <small class="muted">${t('phonePairWhoHint')}</small></div>
    <p class="muted small-note">${t('phonePairNameHint')}</p>
    <label class="field"><input id="m-phone-name" maxlength="60" value="${esc(t('phoneDefaultName'))}" autocomplete="off"></label>
    <p class="error-line" id="m-phone-err" hidden>${t('phonePairWhoNeeded')}</p>${modalButtons(t('phonePairNext'))}`,
  (e, o, close) => {
    const w = e.target.closest('[data-uid]');
    if (w) { o.querySelectorAll('[data-uid]').forEach((b) => b.classList.toggle('on', b === w)); return; }
    const b = e.target.closest('[data-v]'); if (!b) return;
    if (b.dataset.v !== '1') return close(null);
    const on = o.querySelector('[data-uid].on');
    if (!on) { $('#m-phone-err', o).hidden = false; return; }   // no default: the wrong default would hand the full copy to an assistant
    close({ name: $('#m-phone-name', o).value.trim() || t('phoneDefaultName'), userId: Number(on.dataset.uid) });
  });
}

// the QR code and the typed code; scanning (or typing) it on the phone pairs it
const showPhoneCode = (r) => modal(`<p><b>${t('phonePairScan')}</b></p><div class="phone-qr" id="phone-qr">${r.svg}</div>
    <p class="muted small-note" id="phone-via">${t('phonePairVia', r.via.map((v) => t(v === 'lan' ? 'phoneViaLan' : 'phoneViaCloud')).join(' · '))}</p>
    <p class="muted small-note">${t('phonePairOr')}</p><textarea class="mono phone-code" id="phone-code" readonly rows="4">${esc(r.text)}</textarea>
    <p class="muted small-note">${t('phonePairWarn')}</p>
    <div class="modal-actions"><button class="btn ghost" data-v="2">${t('phoneCodeCopy')}</button><button class="btn" data-v="1">${t('autoKeyDone')}</button></div>`,
(e, o, close) => {
  const b = e.target.closest('[data-v]'); if (!b) return;
  if (b.dataset.v === '2') { const ta = $('#phone-code', o); ta.select(); try { navigator.clipboard.writeText(ta.value); } catch { document.execCommand('copy'); } toast(t('copied')); return; }
  close(true);
});

register({
  phonePublish: () => run(async () => {
    toast(t('phonePublishing'));
    const r = await api.phonePublish();
    if (r.error) toast(t('phoneError', r.error)); else if (r.skipped) toast(t('phoneBusy')); else toast(t('phonePublished', r.counts.patients, r.counts.photos));
    await loadPhone();
  }),
  phonePair: () => run(async () => {
    const who = await askPhoneName();
    if (!who) return;
    const r = await api.phonePair(who);
    await loadPhone();
    await showPhoneCode(r);
  }),
  phoneLanOn: () => run(async () => {
    try { await api.phoneLanSet({ on: true, port: $('#phone-lan-port').value.trim() }); } catch (e) { toast(errorText(e), 'err'); await loadPhone(); return; }
    toast(t('saved')); await loadPhone();
  }),
  phoneLanOff: () => run(async () => { await api.phoneLanSet({ on: false }); toast(t('saved')); await loadPhone(); }),
  phoneIosCopy: (el) => run(async () => { try { await navigator.clipboard.writeText(el.dataset.url); } catch { /* shown on the page anyway */ } toast(t('copied')); }),
  phoneCloudSteps: () => run(async () => { await showCloudSteps(); }),
  phoneCloudOn: () => run(async () => {
    const url = $('#phone-cloud-url').value.trim();
    toast(t('phoneCloudConnecting'));
    try { await api.phoneCloudSet({ on: true, url }); } catch (e) { toast(errorText(e), 'err'); return; }
    toast(t('phoneCloudConnected')); await loadPhone();
  }),
  phoneCloudOff: () => run(async () => {
    if (!(await confirmDialog(t('phoneCloudOffConfirm'), t('phoneCloudOff')))) return;
    await api.phoneCloudSet({ on: false }); toast(t('saved')); await loadPhone();
  }),
  phoneCloudTest: () => run(async () => {
    try { const r = await api.phoneCloudTest(); toast(t('phoneCloudTestOk', r.storage)); } catch (e) { toast(errorText(e), 'err'); }
    await loadPhone();
  }),
  phoneLoginOn: (el) => run(async () => {
    const pw = await askLoginPassword(el.dataset.name);
    if (!pw) return;
    try { await api.phoneLoginOn(Number(el.dataset.id), pw); } catch (e) { toast(errorText(e), 'err'); return; }
    toast(t('phoneLoginTurnedOn')); await loadPhone();
  }),
  phoneLoginOff: (el) => run(async () => {
    if (!(await confirmDialog(t('phoneLoginOffConfirm'), t('phoneLoginTurnOff')))) return;
    await api.phoneLoginOff(Number(el.dataset.id)); toast(t('phoneLoginTurnedOff')); await loadPhone();
  }),
  phoneUnpair: (el) => run(async () => {
    if (!(await confirmDialog(t('phoneDisconnectConfirm'), t('phoneDisconnect')))) return;
    await api.phoneUnpair(el.dataset.id); toast(t('phoneDisconnected')); await loadPhone();
  }),
  phoneDisconnectAll: () => run(async () => {
    if (!(await confirmDialog(t('phoneDisconnectAllConfirm'), t('phoneDisconnectAll')))) return;
    await api.phoneDisconnectAll(); toast(t('phoneDisconnected')); await loadPhone();
  }),
}, {
  phoneToggle: (el) => run(async () => {
    if (!el.checked && !(await confirmDialog(t('phoneOffConfirm'), t('phoneSwitchOff')))) { el.checked = true; return; }
    await api.phoneEnable(el.checked); toast(t('saved')); await loadPhone();
  }),
  phoneCfg: (el) => run(async () => { await api.phoneConfig({ [el.dataset.k]: el.dataset.k === 'valid_days' ? Number(el.value) : el.value }); toast(t('saved')); await loadPhone(); }),
});
