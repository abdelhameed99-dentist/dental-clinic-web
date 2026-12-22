'use strict';
// PH-04: the screens before the patients: connecting the phone, choosing a PIN, the lock, and "connect to refresh".

const ACT = {};          // data-act="name" handlers, filled by the screens

// SEC-10: fingerprint unlock (Android app only: the plugin is not there on the iPhone web app or in a browser)
let bioProxy = null;
const bioPlugin = () => {
  const cap = window.Capacitor;
  if (!cap || !(cap.isNativePlatform && cap.isNativePlatform())) return null;
  if (!bioProxy) bioProxy = (cap.Plugins && cap.Plugins.NativeBiometric) || (cap.registerPlugin ? cap.registerPlugin('NativeBiometric') : null);
  return bioProxy;
};
const Biometric = DCRMBiometric.make(bioPlugin, { get title() { return t('m_bioPrompt'); }, get cancel() { return t('m_cancel'); } });
const b64 = DCRMCrypto.b64url, unb64 = DCRMCrypto.fromB64url;

const langSwitch = () => `<div class="lang-switch" role="group"><button class="${LANG === 'en' ? 'on' : ''}" data-act="setLang" data-lang="en">English</button><button class="${LANG === 'ar' ? 'on' : ''}" data-act="setLang" data-lang="ar">العربية</button></div>`;
const signature = () => `<p class="signature">${t('signatureText', `<span class="sig-name">${esc(t('signatureName'))}</span>`)}</p>`;
const banner = (text, cls = '') => (text ? `<div class="banner ${cls}" role="alert">${esc(text)}</div>` : '');

// iPhone/iPad: Safari and the Home Screen icon keep separate data, so the app must be added to the Home Screen first and connected from there
function installGuide() {
  if (!Platform.secure || !Platform.ios || Platform.standalone()) return '';
  return `<div class="banner info install-guide"><b>${t('m_iosTitle')}</b><ol><li>${t('m_iosStep1')}</li><li>${t('m_iosStep2')}</li><li>${t('m_iosStep3')}</li></ol></div>`;
}

// SYNC-01: the first screen. Choose who you are from the list, type the password: nothing to scan, nothing to copy, no name to type.
// The list is the accounts the doctor turned sign-in on for (the clinic server hands out their display names and roles only).
// (The server address is only there for a clinic that uses its own server: it is filled in already.)
const roleWord = (r) => t(r === 'doctor' ? 'roleDoctor' : 'roleAssistant');
function loginPickHtml() {
  const L = A.loginNames;
  if (L === null) return `<p class="muted"><span class="spin"></span> ${t('m_loginLoading')}</p>`;
  if (L === 'fail') return `<p class="error-line">${esc(A.loginNamesErr || '')}</p><button type="button" class="btn ghost" data-act="loginReload">${t('m_loginRetry')}</button>`;
  if (!L.length) return `<p class="muted">${t('m_loginNoNames')}</p><button type="button" class="btn ghost" data-act="loginReload">${t('m_loginRetry')}</button>`;
  const twice = (n) => L.filter((x) => x.name === n).length > 1;
  return `<select id="login-pick" name="account" autocomplete="username">${L.map((x) => `<option value="${esc(x.id)}" ${x.id === A.loginPick ? 'selected' : ''}>${esc(x.name)}${twice(x.name) ? ` (${esc(roleWord(x.role))})` : ''}</option>`).join('')}</select>`;
}
function screenLogin() {
  const server = A.loginServer || Platform.serverNow();
  if (A.loginNames === undefined) { A.loginNames = null; setTimeout(loadLoginNames, 0); }
  return `<section class="start">${langSwitch()}
    <img class="logo-img" src="${esc(brandSrc())}" alt="">
    <h1>${t('m_loginTitle')}</h1>
    <p class="muted">${t('m_loginIntro')}</p>
    ${banner(A.notice, 'warn')}${installGuide()}
    <form id="login-form" novalidate>
      <label class="field"><span>${t('m_loginWho')}</span><span id="login-who">${loginPickHtml()}</span></label>
      <label class="field"><span>${t('m_loginPass')}</span><input id="login-pass" name="password" type="password" autocomplete="current-password" dir="ltr"></label>
      <label class="keep-row"><input type="checkbox" id="login-keep" ${A.loginKeep === false ? '' : 'checked'}><span><b>${t('m_loginKeep')}</b><small>${t('m_loginKeepHint')}</small></span></label>
      <details class="forgot"><summary>${t('m_loginServer')}</summary><label class="field"><input id="login-server" dir="ltr" class="mono" value="${esc(server)}" autocomplete="off" autocapitalize="none" spellcheck="false"></label></details>
      <button class="btn big" type="submit" id="login-go">${t('m_loginBtn')}</button>
    </form>
    <button class="btn ghost" data-act="showConnect">${t('m_loginUseCode')}</button>${tabletCard()}${signature()}</section>`;
}

// asks the server who can sign in, and puts the answer into the list in place (the screen is not drawn again: a password being typed stays)
let namesSeq = 0;
async function loadLoginNames() {
  const mine = ++namesSeq, server = A.loginServer || Platform.serverNow();
  A.loginNames = null;
  const paint = () => { const w = $('#login-who'); if (w && A.screen === 'login') { w.innerHTML = loginPickHtml(); const f = $('#login-pass'); if (f && Array.isArray(A.loginNames) && A.loginNames.length === 1 && document.activeElement === document.body) f.focus({ preventScroll: true }); } };
  paint();
  try { const list = await Sync.loginNames({ server, http: Platform.http }); if (mine !== namesSeq) return; A.loginNames = list; A.loginNamesErr = ''; }
  catch (e) { if (mine !== namesSeq) return; A.loginNames = 'fail'; A.loginNamesErr = errText(e); }
  paint();
}

function screenConnect() {
  return `<section class="start">${langSwitch()}
    <img class="logo-img" src="${esc(brandSrc())}" alt="">
    <h1>${t('m_connectTitle')}</h1>
    <p class="muted">${t('m_connectIntro')}</p>
    ${banner(A.notice, 'warn')}${installGuide()}
    <div id="scan-box" ${A.scanning ? '' : 'hidden'}><video id="scan-video" muted playsinline></video><canvas id="scan-canvas" hidden></canvas>
      <p class="muted">${t('m_scanning')}</p><button class="btn ghost" data-act="scanStop">${t('m_scanStop')}</button></div>
    ${A.scanning ? '' : `<button class="btn big" data-act="scanStart">${icon('search')}${t('m_scan')}</button>`}
    <label class="field"><span>${t('m_orPaste')}</span><textarea id="paste-code" rows="3" dir="ltr" spellcheck="false" autocapitalize="off" autocomplete="off"></textarea></label>
    <button class="btn" data-act="connectPaste">${t('m_connectBtn')}</button>
    <button class="btn ghost" data-act="showLogin">${t('m_loginBack')}</button>${tabletCard()}${signature()}</section>`;
}

const takeShake = () => { const v = !!A.shake; A.shake = false; return v; };

function screenPin() {
  const again = A.pinStep === 2;
  return `<section class="start pin-screen">${langSwitch()}<img class="logo-img small" src="${esc(brandSrc())}" alt=""><h1>${t('m_pinTitle')}</h1><p class="muted">${again ? t('m_pinRepeat') : t('m_pinIntro')}</p>
    ${banner(A.notice, 'warn')}${padHtml(takeShake())}</section>`;
}

function screenLock() {
  return `<section class="start pin-screen">${langSwitch()}<img class="logo-img small" src="${esc(brandSrc())}" alt=""><h1>${t('m_lockTitle')}</h1>
    ${banner(A.notice, 'warn')}${padHtml(takeShake())}
    ${A.bioOn ? `<button class="btn ghost bio-btn" data-act="bioUnlock">${icon('fingerprint')}${t('m_bioUse')}</button>` : ''}
    <details class="forgot"><summary>${t('m_forgot')}</summary><p class="muted">${t('m_forgotHelp')}</p><button class="btn danger" data-act="disconnect">${t('m_disconnectBtn')}</button></details></section>`;
}

function screenExpired() {
  const days = (A.meta && A.meta.valid_days) || 14;
  return `<section class="start"><div class="logo">${icon('clock')}</div><h1>${t('m_expiredTitle')}</h1><p class="muted">${t('m_expiredText', days)}</p>
    ${banner(A.notice, 'warn')}<button class="btn big" data-act="syncOpen" ${A.sync.busy ? 'disabled' : ''}>${A.sync.busy ? t('m_syncing') : t('m_connectNow')}</button>
    ${A.lockOff ? '' : `<button class="btn ghost" data-act="lockNow">${t('m_lockNow')}</button>`}</section>`;
}

// ---- actions
const vaultRecordKey = 'vault';

ACT.setLang = (el) => { setLang(el.dataset.lang); render(); };

ACT.scanStart = async () => {
  A.scanning = true; A.notice = ''; render();
  try {
    A.stopScan = await Platform.scanQR($('#scan-video'), $('#scan-canvas'), (text) => {
      if (!/^DCRM1\./.test(text.trim())) return false;
      A.scanning = false; A.stopScan = null; connectWith(text); return true;
    });
  } catch { A.scanning = false; A.notice = t('m_camDenied'); render(); }
};
ACT.scanStop = () => { if (A.stopScan) A.stopScan(); A.stopScan = null; A.scanning = false; render(); };
ACT.connectPaste = () => connectWith($('#paste-code').value);

// the first copy: with the pairing (read from a code, or handed over by "Sign in") the encrypted copy is fetched and opened. Throws with a code (SyncError) when it fails.
async function firstCopy(p) {
  const keys = await DCRMCrypto.deriveKeys(p.key);
  await Platform.cache.clear();
  const pairing = { key: p.key, token: p.token, deviceId: p.deviceId, cloud: p.cloud, lans: p.lans };
  A.pending = { pairing, keys, stored: { key: b64(p.key), token: p.token, deviceId: p.deviceId, cloud: p.cloud, lans: p.lans } };
  A.pairing = pairing; A.keys = keys; A.mode = Platform.effectiveMode('auto');
  await pullAndLoad();
}
const forgetFirst = async () => { await Platform.cache.clear(); A.pending = null; A.pairing = A.keys = A.copy = null; };

// first connection: read the code, fetch the copy, then ask for a PIN
async function connectWith(text) {
  let p;
  try { p = DCRMCrypto.parsePairing(text); } catch { A.notice = t('m_badCode'); render(); return; }
  if (Platform.secure && !p.cloud) { A.notice = t('m_err_web_needs_cloud'); render(); return; }
  A.notice = ''; A.busyText = 'm_firstSync'; A.screen = 'connecting'; render();
  try {
    await firstCopy(p);
    A.pinStep = 1; A.pinFirst = null; A.screen = 'pin'; render();
  } catch (e) {
    await forgetFirst(); A.screen = 'connect'; A.notice = errText(e); render();
  }
}

// SYNC-01: sign in with a name and a password. The phone asks the clinic's server for the sealed record of that name (the password opens it
// here, on the phone: the server never sees the password or the key), gets the same pairing a scanned code would have given, and goes on from
// there. "Stay signed in" (the default) opens straight into the app; without it the phone asks for a PIN, as after a code.
ACT.loginSubmit = async () => {
  const pick = ($('#login-pick') && $('#login-pick').value) || '', pass = $('#login-pass').value || '';
  const server = (($('#login-server') && $('#login-server').value) || '').trim().replace(/\/+$/, '') || Platform.defaultServer();
  A.loginPick = pick; A.loginServer = server; A.loginKeep = $('#login-keep') ? $('#login-keep').checked : true;
  if (!pick || !pass) { A.notice = t(pick ? 'm_loginMissing' : 'm_loginNoneChosen'); return render(); }
  A.notice = ''; A.busyText = 'm_signingIn'; A.screen = 'connecting'; render();
  try {
    const p = await Sync.login({ server, lookup: pick, password: pass, http: Platform.http });
    A.busyText = 'm_firstSync'; render();
    await firstCopy(p);
    Platform.saveServer(server);
    if (!A.loginKeep) { A.loginServer = null; A.loginNames = undefined; A.pinStep = 1; A.pinFirst = null; A.screen = 'pin'; return render(); }
    await storeOpenSecret(A.pending.stored);
    if (!(await readOpenSecret())) throw new Sync.SyncError('storage');   // never leave the phone without a way back in
    await Platform.kv.set('lockmode', 'open'); await Platform.kv.set('mode', Platform.effectiveMode('auto')); await Platform.kv.set('fails', 0);
    A.lockOff = true; A.bioAvail = await Biometric.available(); A.bioOn = false;
    A.pending = null; A.loginPick = ''; A.loginServer = null; A.loginNames = undefined; A.notice = ''; A.screen = 'today'; A.enter = true; A.celebrate = true; touchActivity(); render();
  } catch (e) {
    await forgetFirst(); try { await dropOpenSecret(); await Platform.kv.del('lockmode'); } catch { /* none */ }
    A.lockOff = false; A.screen = 'login'; A.notice = errText(e); render();
    const f = $('#login-pass'); if (f) f.focus({ preventScroll: true });
  }
};
ACT.showConnect = () => { A.notice = ''; A.screen = 'connect'; render(); };
ACT.showLogin = () => { A.notice = ''; A.screen = 'login'; render(); };
ACT.loginReload = () => { A.loginServer = (($('#login-server') && $('#login-server').value) || '').trim() || A.loginServer; return loadLoginNames(); };

// choosing the PIN: the first time and then once more to be sure
async function pinStep(pin) {
  if (A.pinStep !== 2) { A.pinFirst = pin; A.pinStep = 2; A.notice = ''; return render(); }
  if (pin !== A.pinFirst) { A.pinStep = 1; A.pinFirst = null; A.notice = t('m_pinMismatch'); A.shake = true; return render(); }
  const rec = await Vault.lock(pin, A.pending.stored);
  await Platform.kv.set(vaultRecordKey, rec); await Platform.kv.set('fails', 0); await Platform.kv.set('mode', Platform.effectiveMode('auto'));
  A.bioAvail = await Biometric.available(); A.bioOn = false;
  A.pending = null; A.pinFirst = null; A.notice = ''; A.screen = 'today'; A.enter = true; A.celebrate = true; touchActivity(); render();
}

async function unlockWith(pin) {
  const until = (await Platform.kv.get('locked_until')) || 0;
  if (Date.now() < until) { A.notice = t('m_pinWait', Math.ceil((until - Date.now()) / 1000)); A.shake = true; return render(); }
  const rec = await Platform.kv.get(vaultRecordKey);
  // the try is counted (and its wait set) BEFORE the slow PIN check: closing the app during the check must not give a free try
  const fails = ((await Platform.kv.get('fails')) || 0) + 1;
  await Platform.kv.set('fails', fails);
  const wait = Vault.waitSeconds(fails);
  if (wait) await Platform.kv.set('locked_until', Date.now() + wait * 1000);
  const secret = rec ? await Vault.unlock(pin, rec) : null;
  if (!secret) {
    if (fails >= Vault.MAX_TRIES) { await eraseEverything(); A.notice = t('m_erasedTries'); A.screen = 'login'; return render(); }
    A.notice = wait ? t('m_pinWait', wait) : t('m_pinWrong', Vault.MAX_TRIES - fails);
    A.shake = true;
    return render();
  }
  await Platform.kv.set('fails', 0); await Platform.kv.del('locked_until');
  A.notice = '';
  const pairing = { ...secret, key: unb64(secret.key) };
  await startSession(pairing, await DCRMCrypto.deriveKeys(pairing.key));
}

// SEC-10: the fingerprint opens the same secret the PIN does; a cancel leaves the PIN pad where it is
async function tryFingerprint() {
  if (A.screen !== 'lock' || A.bioBusy || !(await Platform.kv.get('bio'))) return;
  A.bioBusy = true;
  try {
    const secret = await Biometric.unlock();
    if (!secret) return;
    if (secret.gone) { await Platform.kv.del('bio'); A.bioOn = false; A.notice = t('m_bioReset'); return render(); }
    await Platform.kv.set('fails', 0); await Platform.kv.del('locked_until'); A.notice = '';
    const pairing = { ...secret, key: unb64(secret.key) };
    await startSession(pairing, await DCRMCrypto.deriveKeys(pairing.key));
  } finally { A.bioBusy = false; }
}
ACT.bioUnlock = () => tryFingerprint();

// SEC-11: with the PIN turned off the secret is kept without a PIN: by the Android Keystore in the app, in the page's own storage on the iPhone web app
async function storeOpenSecret(secret) { if (!(await Biometric.storeOpen(secret))) await Platform.kv.set('open', secret); }
async function readOpenSecret() { return (await Biometric.loadOpen()) || (await Platform.kv.get('open')) || null; }
async function dropOpenSecret() { await Biometric.dropOpen(); await Platform.kv.del('open'); }

// the unlocked session: load the cached copy into memory, check it is still allowed to be shown, open the app
async function startSession(pairing, keys) {
  A.bioAvail = await Biometric.available(); A.bioOn = A.bioAvail && !!(await Platform.kv.get('bio'));
  const addr = await Platform.kv.get('addr');
  A.pairing = { ...pairing, lans: addr && addr.lans && addr.lans.length ? addr.lans : addr && addr.lan ? [addr.lan] : pairing.lans || [] };
  const saved = (await Platform.kv.get('mode')) || 'auto';
  A.keys = keys; A.mode = Platform.effectiveMode(saved === 'cloud' ? 'cloud' : 'auto');   // the old "Wi-Fi only" choice is now simply Wi-Fi first
  A.meta = await Platform.cache.getMeta();
  if (!A.meta || Sync.expiry(A.meta).expired) {
    A.screen = 'expired'; render();
    return;
  }
  await loadCopy(); await Outbox.refresh();
  A.screen = 'today'; render();
  syncNow({ quiet: true });
}

ACT.syncOpen = async () => {
  await syncNow({ quiet: false });
  if (A.meta && !Sync.expiry(A.meta).expired && A.copy) { A.screen = 'today'; render(); }
};

async function eraseEverything() {
  if (typeof smartForget === 'function') smartForget();   // PH-19
  if (typeof dxrForget === 'function') dxrForget();   // CLN-11b: an open diagnosis round goes with everything else
  try { await Biometric.remove(); await Biometric.dropOpen(); } catch { /* none */ }
  A.lockOff = false; A.loginNames = undefined; A.loginPick = '';   // (the sign-in screen asks the server for its list again)
  if (A.stopScan) { try { A.stopScan(); } catch { /* none */ } }
  A.pairing = A.keys = A.copy = A.pdata = A.pending = null; A.index = []; A.agenda = { visits: [], calls: [] }; A.clinic = {}; A.meta = null;
  await Platform.eraseAll();
}

// signing out erases the phone: what was saved on the phone and has not reached the clinic yet (photos, front-desk requests) would go with it, so it is said first
ACT.disconnect = async () => {
  const unsent = A.outbox ? (A.outbox.waiting || 0) + (A.outbox.acts || []).length : 0;
  if (!(await confirmBox(unsent ? t('m_signOutUnsent', unsent) : t('m_disconnectConfirm'), t('m_disconnectBtn')))) return;
  await eraseEverything(); A.screen = 'login'; A.notice = ''; render();
};
