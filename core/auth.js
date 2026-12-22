'use strict';
// SEC-01: sign-in. Nothing of the clinic is shown (or even asked for) until the main process says somebody is signed in.
// Signing out reloads the page, so nothing of the last person stays in memory.

let ME = null; // the person signed in: { id, name, role, avatar, can: { 'treatment.remove': false, ... } }
const can = (key) => !!(ME && ME.can && ME.can[key]);
const BUILTIN_FACES = 12;

const roleLabel = (r) => t(r === 'doctor' ? 'roleDoctor' : 'roleAssistant');

// A person's picture: one of the drawn faces, an uploaded photo, or their initials.
function userAvatar(u, cls = '') {
  const a = u && u.avatar;
  if (a && /^builtin:\d+$/.test(a)) return `<span class="avatar pic ${cls}"><img src="assets/avatars/a${Number(a.slice(8))}.svg" alt=""></span>`;
  if (a && a.startsWith('data:image/jpeg;base64,')) return `<span class="avatar pic ${cls}"><img src="${esc(a)}" alt=""></span>`;
  return avatar(u ? u.name : '?', cls);
}

// The picture picker (used when creating the first account and in Settings › Accounts): faces, an upload button, or initials.
// Returns the markup; `pickerValue(root)` reads the choice, `wirePicker(root)` makes it work.
function pickerHtml(current, name = '') {
  const faces = Array.from({ length: BUILTIN_FACES }, (_, i) => i + 1).map((n) => `<button type="button" class="face ${current === `builtin:${n}` ? 'on' : ''}" data-face="builtin:${n}" aria-label="${n}"><img src="assets/avatars/a${n}.svg" alt=""></button>`).join('');
  const photo = current && current.startsWith('data:image/') ? `<button type="button" class="face on" data-face="${esc(current)}"><img src="${esc(current)}" alt=""></button>` : '';
  return `<div class="picker" data-value="${esc(current || '')}">
    <div class="faces">${photo}${faces}<button type="button" class="face none ${!current ? 'on' : ''}" data-face="" title="${esc(t('userInitials'))}">${esc(initials(name || '?'))}</button></div>
    <label class="btn ghost small upload">${icon('upload')}${t('userUpload')}<input type="file" accept="image/*" hidden></label></div>`;
}
const pickerValue = (root) => $('.picker', root).dataset.value || null;
function wirePicker(root) {
  const box = $('.picker', root);
  const choose = (v) => { box.dataset.value = v; box.querySelectorAll('.face').forEach((b) => b.classList.toggle('on', b.dataset.face === v)); };
  box.addEventListener('click', (e) => { const b = e.target.closest('.face'); if (b) choose(b.dataset.face); });
  $('input[type=file]', box).addEventListener('change', (e) => {
    const f = e.target.files[0]; if (!f) return;
    loadPicture(f).then((img) => {
      // a centred square, 256 px, as a small JPEG
      const side = Math.min(img.width, img.height), c = document.createElement('canvas');
      c.width = c.height = 256;
      c.getContext('2d').drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, 256, 256);
      const data = c.toDataURL('image/jpeg', 0.85);
      box.querySelectorAll('.face[data-photo]').forEach((b) => b.remove());
      const b = document.createElement('button'); b.type = 'button'; b.className = 'face'; b.dataset.face = data; b.dataset.photo = '1'; b.innerHTML = `<img src="${data}" alt="">`;
      box.querySelector('.faces').prepend(b); choose(data);
    }).catch(() => toast(t('errorGeneric'), true));
    e.target.value = '';
  });
}

let SIGN_IN_REQUIRED = true;   // SEC-11: false while the doctor has the sign-in turned off (the program opens as the doctor)
const Auth = (() => {
  const root = () => $('#auth');
  let resolveGate = null, idleTimer = null, lastPing = 0;

  const roleName = roleLabel;
  const waitText = (s) => (s >= 90 ? t('authWaitMin', Math.ceil(s / 60)) : t('authWaitSec', Math.max(1, s)));
  const langSwitch = () => `<div class="seg auth-lang" role="group" aria-label="Language"><button data-act="authLang" data-lang="en" class="${LANG === 'en' ? 'on' : ''}">EN</button><button data-act="authLang" data-lang="ar" class="${LANG === 'ar' ? 'on' : ''}">عربي</button></div>`;
  const card = (inner) => { const r = root(); r.hidden = false; document.body.classList.add('signing-in'); r.innerHTML = `${langSwitch()}<div class="auth-card"><img class="auth-logo app-logo" src="${esc(APP_LOGO)}" alt="">${inner}</div>`; const f = $('input', r); if (f) f.focus(); };
  const err = (msg) => { const e = $('#auth-err'); if (!e) return; e.textContent = msg || ''; e.hidden = !msg; };
  // SEC-12: "Keep me signed in on this computer" (for whichever way the person signs in)
  const keepBox = () => `<label class="check-row auth-keep"><input type="checkbox" id="a-keep"><span><b>${t('authKeep')}</b><small>${t('authKeepHint')}</small></span></label>`;
  const keep = () => { const k = $('#a-keep'); return !!(k && k.checked); };
  // a sign-in worked: the page continues (and says so when it could not be kept)
  const finish = (r) => { ME = r.me; if (r.keepFailed) toast(t('rememberNoStorage'), true); done(); };

  // ---- the screens
  // WEB-10: the browser version first offers to join the clinic (its accounts and records come from the Google Sheet); a new clinic is the second choice
  // WEB-15: a short readable name of this device for the doctor's list of connected devices ("iPhone · Safari")
  const deviceName = () => {
    const ua = navigator.userAgent || '';
    const os = /iPad/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1) ? 'iPad' : /iPhone|iPod/.test(ua) ? 'iPhone' : /Android/.test(ua) ? 'Android' : /Windows/.test(ua) ? 'Windows' : /Mac/.test(ua) ? 'Mac' : /Linux/.test(ua) ? 'Linux' : 'Browser';
    const br = /Edg\//.test(ua) ? 'Edge' : /OPR\//.test(ua) ? 'Opera' : /Firefox\/|FxiOS/.test(ua) ? 'Firefox' : /Chrome\/|CriOS/.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : '';
    return (br ? `${os} · ${br}` : os).slice(0, 60);
  };
  // WEB-15: the website knows the clinic's Google Sheet: the doctor signs in once on this device (no connection code)
  let codeHere = false;   // "I have a connection code" was chosen, so a change of language keeps that screen
  function screenEnroll() {
    codeHere = false;
    const kept = (document.getElementById('a-user') || {}).value || '';   // the login typed stays when the language changes (never the password)
    card(`<h1>${t('webEnrollTitle')}</h1><p class="auth-sub">${t('webEnrollSub')}</p>
      <form id="auth-form">
        <label class="field">${t('webEnrollLogin')}<input id="a-user" maxlength="60" required dir="auto" autocomplete="username" autocapitalize="off" spellcheck="false"></label>
        <label class="field">${t('webEnrollPass')}<input id="a-pw" type="password" required dir="ltr" autocomplete="current-password"></label>
        <p class="auth-err" id="auth-err" hidden></p>
        <button class="btn auth-go" type="submit">${t('webEnrollBtn')}</button>
      </form><button class="link" type="button" id="a-code-instead">${t('webEnrollUseCode')}</button><button class="link" type="button" id="a-new">${t('webJoinNew')}</button>`);
    $('#a-user').value = kept;
    $('#a-code-instead').onclick = () => screenJoin(true);
    $('#a-new').onclick = () => screenSetup(true);
    $('#auth-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const go = $('.auth-go', root());
      go.disabled = true; go.textContent = t('webEnrollBusy'); err('');
      try { await api.webEnroll({ login: val('a-user').trim(), password: $('#a-pw').value, device: deviceName() }); location.reload(); }
      catch (x) { err(errorText(x)); go.disabled = false; go.textContent = t('webEnrollBtn'); }
    });
  }

  function screenJoin(withCode) {
    if (withCode) codeHere = true;
    if (!codeHere && api.web && api.web.hub && api.webEnroll) return screenEnroll();
    card(`<h1>${t('webJoinTitle')}</h1><p class="auth-sub">${t('webJoinSub')}</p>
      <form id="auth-form" autocomplete="off">
        <label class="field">${t('webJoinCode')}<input id="a-code" required dir="ltr" class="mono" placeholder="DCS2.…" autocomplete="off" spellcheck="false"></label>
        <p class="auth-err" id="auth-err" hidden></p>
        <button class="btn auth-go" type="submit">${t('webJoinBtn')}</button>
      </form>${api.web && api.web.hub && api.webEnroll ? `<button class="link" type="button" id="a-login-instead">${t('webEnrollUseLogin')}</button>` : ''}<button class="link" type="button" id="a-new">${t('webJoinNew')}</button>`);
    $('#a-new').onclick = () => screenSetup(true);
    if ($('#a-login-instead')) $('#a-login-instead').onclick = () => screenEnroll();
    $('#auth-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const go = $('.auth-go', root());
      go.disabled = true; go.textContent = t('webJoinBusy'); err('');
      try { await api.webJoin(val('a-code')); location.reload(); }
      catch (x) { err(errorText(x)); go.disabled = false; go.textContent = t('webJoinBtn'); }
    });
  }

  let setupHere = false;   // the browser version: "start a new clinic here" was chosen, so a change of language keeps that screen
  function screenSetup(here) {
    if (!here && !setupHere && api.web && api.webJoin) return screenJoin();
    if (here) setupHere = true;
    const typed = (id) => { const f = document.getElementById(id); return f ? f.value : ''; };
    const kept = { name: typed('a-name'), user: typed('a-user') };   // what was typed stays when the language changes (never the passwords)
    card(`<h1>${t('authCreateTitle')}</h1><p class="auth-sub">${t('authCreateSub')}</p>
      <form id="auth-form" autocomplete="off">
        <label class="field">${t('authName')}<input id="a-name" maxlength="60" required></label>
        <label class="field">${t('authLogin')}<input id="a-user" maxlength="60" required dir="ltr" autocapitalize="off" spellcheck="false"></label>
        <label class="field">${t('authPassword')}<input id="a-pw" type="password" required dir="ltr"></label>
        <label class="field">${t('authPassword2')}<input id="a-pw2" type="password" required dir="ltr"></label>
        <div class="field"><span>${t('authPicture')}</span>${pickerHtml('builtin:1')}</div>
        <p class="auth-err" id="auth-err" hidden></p>
        <button class="btn auth-go" type="submit">${t('authCreateBtn')}</button>
      </form>`);
    wirePicker(root());
    if (kept.name) $('#a-name').value = kept.name;
    if (kept.user) $('#a-user').value = kept.user;
    $('#auth-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      if (val('a-pw') !== val('a-pw2')) return err(t('authPwMismatch'));
      try {
        const r = await api.authSetup({ name: val('a-name'), username: val('a-user'), password: val('a-pw'), avatar: pickerValue(root()) });
        ME = r.me; screenRecovery(r.recovery, t('recoveryHint'), () => done());
      } catch (x) { err(errorText(x)); }
    });
  }

  function screenRecovery(code, hint, next) {
    card(`<h1>${t('recoveryTitle')}</h1><p class="auth-sub">${esc(hint)}</p>
      <div class="recovery-code" dir="ltr" id="rc">${esc(code)}</div>
      <div class="auth-row"><button class="btn ghost" type="button" id="rc-copy">${icon('send')}${t('recoveryCopy')}</button><button class="btn" type="button" id="rc-done">${t('recoveryDone')}</button></div>`);
    $('#rc-copy').onclick = () => { try { navigator.clipboard.writeText(code); toast(t('recoveryCopied')); } catch { /* the code is on screen anyway */ } };
    $('#rc-done').onclick = next;
  }

  function screenPick(users, note) {
    const tiles = users.map((u) => `<button class="who" type="button" data-act="authWho" data-id="${u.id}">${userAvatar(u, 'xl')}<b>${esc(u.name)}</b><small>${roleName(u.role)}${quick.users.includes(u.id) || pin.users.includes(u.id) ? ` · ${icon('lock')}` : ''}</small></button>`).join('');
    card(`<h1>${t('authWhoTitle')}</h1><p class="auth-sub">${t('authWelcome')}</p>${note ? `<p class="auth-note">${esc(note)}</p>` : ''}
      <div class="whos">${tiles}</div><button class="link" type="button" data-act="authOther">${t('authOtherLogin')}</button>`);
  }

  function screenPassword(user, note) {
    const hasPin = pin.users.includes(user.id);
    card(`<div class="auth-who">${userAvatar(user, 'xl')}<b>${esc(user.name)}</b><small>${roleName(user.role)}</small></div>
      <p class="auth-err" id="auth-err" ${note ? '' : 'hidden'}>${esc(note || '')}</p>
      ${hasPin ? `<form id="pin-form"><label class="field">${t('authPin')}<input id="a-pin" type="password" inputmode="numeric" pattern="[0-9]*" maxlength="6" required dir="ltr" autocomplete="off" placeholder="••••"></label>
        <button class="btn auth-go" type="submit">${t('authPinBtn')}</button></form><p class="auth-or">${t('authOrPassword')}</p>` : ''}
      <form id="auth-form"><label class="field">${t('authPassword')}<input id="a-pw" type="password" ${hasPin ? '' : 'required'} dir="ltr" autocomplete="current-password"></label>
        <button class="btn ${hasPin ? 'ghost' : ''} auth-go" type="submit">${t('authSignInBtn')}</button></form>
      ${quick.users.includes(user.id) ? `<button class="btn ghost auth-touch" type="button" data-act="authTouch" data-id="${user.id}">${icon('lock')}${t('authTouchBtn')}</button>` : ''}
      ${keepBox()}
      <div class="auth-links"><button class="link" type="button" data-act="authBack">${t('authBack')}</button>${user.role === 'doctor' ? `<button class="link" type="button" data-act="authForgot">${t('authForgot')}</button>` : ''}</div>`);
    $('#auth-form').addEventListener('submit', (e) => { e.preventDefault(); if (!val('a-pw')) return err(t('authWrongLogin')); attempt({ id: user.id, password: val('a-pw'), keep: keep() }); });
    if (hasPin) $('#pin-form').addEventListener('submit', (e) => { e.preventDefault(); pinAttempt(user); });
    if (quick.users.includes(user.id)) setTimeout(() => { if ($('.auth-touch')) touch(user.id); }, 250);   // the fingerprint is asked at once; the password stays below
  }

  function screenOther() {
    card(`<h1>${t('authOtherLogin')}</h1>
      <form id="auth-form"><label class="field">${t('authLogin')}<input id="a-user" required dir="ltr" autocapitalize="off" spellcheck="false"></label>
        <label class="field">${t('authPassword')}<input id="a-pw" type="password" required dir="ltr"></label>
        <p class="auth-err" id="auth-err" hidden></p>
        <button class="btn auth-go" type="submit">${t('authSignInBtn')}</button>${keepBox()}</form>
      <div class="auth-links"><button class="link" type="button" data-act="authBack">${t('authBack')}</button><button class="link" type="button" data-act="authForgot">${t('authForgot')}</button></div>`);
    $('#auth-form').addEventListener('submit', (e) => { e.preventDefault(); attempt({ username: val('a-user'), password: val('a-pw'), keep: keep() }, true); });
  }

  function screenRecover() {
    card(`<h1>${t('recoverTitle')}</h1>
      <form id="auth-form"><label class="field">${t('recoverCode')}<input id="a-code" required dir="ltr" autocapitalize="characters" spellcheck="false" placeholder="XXXX-XXXX-XXXX-XXXX"></label>
        <label class="field">${t('recoverNewPw')}<input id="a-pw" type="password" required dir="ltr"></label>
        <label class="field">${t('authPassword2')}<input id="a-pw2" type="password" required dir="ltr"></label>
        <p class="auth-err" id="auth-err" hidden></p>
        <button class="btn auth-go" type="submit">${t('recoverBtn')}</button></form>
      <div class="auth-links"><button class="link" type="button" data-act="authBack">${t('authBack')}</button></div>`);
    $('#auth-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      if (val('a-pw') !== val('a-pw2')) return err(t('authPwMismatch'));
      try {
        const r = await api.authRecover({ code: val('a-code'), password: val('a-pw') });
        if (!r.ok) return err(r.reason === 'locked' ? t('authLocked', waitText(r.wait)) : t('recoverBad'));
        screenRecovery(r.recovery, t('recoverNewCode'), () => start());
      } catch (x) { err(errorText(x)); }
    });
  }

  // SEC-10: Touch ID (the main process asks macOS; a cancelled or wrong fingerprint leaves the password form where it is)
  async function touch(id) {
    try {
      const r = await api.authQuickSignIn({ id, keep: keep() });
      if (r.ok) finish(r);
    } catch (x) { err(errorText(x)); }
  }

  // SEC-12: the quick PIN (five wrong ones in a row turn it off: then the password is the way in)
  async function pinAttempt(user) {
    try {
      const r = await api.authPinSignIn({ id: user.id, pin: val('a-pin'), keep: keep() });
      if (r.ok) return finish(r);
      if (r.reason === 'locked') return err(t('authLocked', waitText(r.wait)));
      if (r.reason === 'pinOff') { pin = await api.authPinState().catch(() => ({ available: false, users: [] })); return screenPassword(user, t('pinTurnedOff')); }
      err(t('authPinWrong', r.left));
      const f = $('#a-pin'); if (f) { f.value = ''; f.focus(); }
    } catch (x) { err(errorText(x)); }
  }

  async function attempt(who, typed) {
    try {
      const r = await api.authSignIn(who);
      if (r.ok) return finish(r);
      if (r.reason === 'locked') return err(t('authLocked', waitText(r.wait)));
      err(typed || r.left === undefined ? t('authWrongLogin') : t('authWrong', r.left));
      const pw = $('#a-pw'); if (pw) { pw.value = ''; pw.focus(); }
    } catch (x) { err(errorText(x)); }
  }

  // ---- flow
  let users = [];
  let quick = { available: false, users: [] };   // SEC-10: Touch ID (Mac): which accounts have it switched on
  let pin = { available: false, users: [] };     // SEC-12: the quick PIN: which accounts have it switched on
  async function start(note) {
    const st = await api.authState();
    users = st.users;
    SIGN_IN_REQUIRED = st.required !== false;
    quick = await api.authQuickState().catch(() => ({ available: false, users: [] }));
    pin = await api.authPinState().catch(() => ({ available: false, users: [] }));
    if (st.me) { ME = st.me; return done(); }
    if (st.setup) { screenSetup(); Splash.hide(); return; }
    let idleNote = note;
    try { if (sessionStorage.getItem('idle-out')) { idleNote = t('authIdleOut'); sessionStorage.removeItem('idle-out'); } } catch { /* storage unavailable */ }
    screenPick(users, idleNote);
    Splash.hide();
  }

  function done() {
    const r = root(); r.hidden = true; r.innerHTML = ''; document.body.classList.remove('signing-in');
    if (SIGN_IN_REQUIRED && !(ME && ME.kept)) watchIdle();   // nobody is signed out for being idle when the sign-in is off, nor somebody who chose to stay signed in (SEC-12)
    if (resolveGate) { const f = resolveGate; resolveGate = null; f(ME); }
  }

  // The page asks once at start; it continues when somebody is signed in.
  function gate() { return new Promise((resolve) => { resolveGate = resolve; start().catch((e) => { document.body.classList.add('signing-in'); toast(errorText(e), true); }); }); }

  // ---- signing out: automatically when idle, by hand, or when the main process says the session is over
  async function signOut(why) {
    try { if (why === 'idle') sessionStorage.setItem('idle-out', '1'); } catch { /* storage unavailable */ }
    try { await api.authSignOut(); } catch { /* the page reloads either way */ }
    location.reload();
  }
  function watchIdle() {
    const arm = () => {
      clearTimeout(idleTimer);
      const m = Number(SET && SET.idle_minutes);
      const minutes = Number.isFinite(m) && SET.idle_minutes !== '' && SET.idle_minutes != null ? m : 15;
      if (minutes > 0) idleTimer = setTimeout(() => signOut('idle'), minutes * 60000);
    };
    const poke = () => {
      arm();
      const n = Date.now();
      if (n - lastPing > 20000) { lastPing = n; api.authPing().then((ok) => { if (!ok) signOut('idle'); }).catch(() => {}); } // keeps the main process's own clock in step
    };
    for (const ev of ['pointerdown', 'keydown', 'wheel']) document.addEventListener(ev, poke, { capture: true, passive: true });
    arm();
  }

  // ---- clicks
  document.addEventListener('click', (e) => {
    const b = e.target.closest('#auth [data-act]'); if (!b) return;
    const a = b.dataset.act;
    if (a === 'authLang') { LANG = LANGS.includes(b.dataset.lang) ? b.dataset.lang : 'en'; try { localStorage.setItem('lang', LANG); } catch { /* storage unavailable */ } applyStatic(); return start(); }
    if (a === 'authWho') {
      const who = users.find((u) => u.id === Number(b.dataset.id));
      // WEB-11: an assistant the doctor lets in without a password opens at once; if that changed meanwhile, the password is asked
      if (who && who.open) return api.authSignIn({ id: who.id }).then((r) => (r.ok ? finish(r) : screenPassword(who))).catch(() => screenPassword(who));
      return screenPassword(who);
    }
    if (a === 'authTouch') return touch(Number(b.dataset.id));
    if (a === 'authOther') return screenOther();
    if (a === 'authBack') return start();
    if (a === 'authForgot') return screenRecover();
  });

  return { gate, signOut, start };
})();

// The signed-in person at the bottom of the sidebar, and the menu items they may open.
function paintMe() {
  const chip = $('#me-chip');
  if (!ME) { chip.hidden = true; return; }
  chip.hidden = false;
  // the name has the chip's whole width on one line (it was squeezed beside the buttons into two broken lines); the role and the buttons share the line under it
  chip.innerHTML = `${userAvatar(ME)}<div class="me-name"><b title="${esc(ME.name)}">${esc(ME.name)}</b><div class="me-sub"><small>${roleLabel(ME.role)}</small>
    <div class="me-btns"><button type="button" data-act="myProfile" title="${esc(t('meProfile'))}" aria-label="${esc(t('meProfile'))}">${icon('user')}</button>${SIGN_IN_REQUIRED ? `<button type="button" data-act="signOut" title="${esc(t('meSignOut'))}" aria-label="${esc(t('meSignOut'))}">${icon('back')}</button>` : ''}</div></div></div>`;
  $('#nav-settings').hidden = !SETTINGS_TABS.some(settingsAllowed);
  $('#nav-finance').hidden = !can('admin.finance'); // the clinic's own money is the doctor's alone
  $('#audit-edge').hidden = !can('admin.audit');     // SET-06: the activity log (the doctor's)
  refreshAskNav();                                    // AI-09b: "Ask the assistant" once the doctor turned it on
  $('#lb-delete').hidden = !can('photo.delete');
  $('#quick-photo-btn').hidden = !can('photo.add') || !filesHere();   // WEB-20: no files on the website
}

// (the sidebar is outside the page area that dispatches data-act clicks, so the chip handles its own two buttons)
$('#me-chip').addEventListener('click', (e) => { const b = e.target.closest('[data-act]'); if (b && ACT[b.dataset.act]) ACT[b.dataset.act](b); });

register({
  signOut: () => Auth.signOut(),
  // each person can change their own picture and password
  myProfile: async () => {
    const qs = await api.authQuickState().catch(() => ({ available: false, users: [] })), hadTouch = qs.users.includes(ME.id);
    const ps = await api.authPinState().catch(() => ({ available: false, users: [] })), hadPin = ps.users.includes(ME.id);
    const saved = await modal(
      `<h3>${t('profileTitle')}</h3><div class="auth-who" style="margin-bottom:10px">${userAvatar(ME, 'xl')}<b>${esc(ME.name)}</b><small>${roleLabel(ME.role)}</small></div>
       <div class="field"><span>${t('authPicture')}</span>${pickerHtml(ME.avatar, ME.name)}</div>
       <label class="field">${t('profileCurrentPw')}<input id="pf-cur" type="password" dir="ltr" autocomplete="current-password"></label>
       <label class="field">${t('profileNewPw')}<input id="pf-new" type="password" dir="ltr" autocomplete="new-password"></label>
       ${qs.available ? `<label class="check-row"><input type="checkbox" id="pf-touch" ${hadTouch ? 'checked' : ''}><span><b>${t('profileTouch')}</b><small>${t('profileTouchHint')}</small></span></label>` : ''}
       ${ps.available ? `<label class="check-row"><input type="checkbox" id="pf-pin-on" ${hadPin ? 'checked' : ''}><span><b>${t('profilePin')}</b><small>${t('profilePinHint')}</small></span></label>
         <input id="pf-pin" type="password" inputmode="numeric" maxlength="6" dir="ltr" autocomplete="off" placeholder="${esc(hadPin ? t('profilePinKeep') : t('profilePinNew'))}" ${hadPin ? '' : 'hidden'}>` : ''}
       <p class="error-line" id="pf-err" hidden></p>
       <div class="modal-actions"><button class="btn ghost" data-v="0">${t('cancel')}</button><button class="btn" data-v="1">${t('save')}</button></div>`,
      async (e, o, close) => {
        const b = e.target.closest('[data-v]'); if (!b) return;
        if (b.dataset.v !== '1') return close(false);
        try {
          const r = await api.authProfile({ current: $('#pf-cur', o).value, password: $('#pf-new', o).value, avatar: pickerValue(o) });
          ME = r;
          const wantTouch = qs.available && $('#pf-touch', o).checked;
          if (qs.available && wantTouch !== hadTouch) { if (wantTouch) await api.authQuickEnroll({ password: $('#pf-cur', o).value }); else await api.authQuickRemove(); }
          if (ps.available) {   // SEC-12: the quick PIN
            const wantPin = $('#pf-pin-on', o).checked, newPin = $('#pf-pin', o).value.trim();
            if (wantPin && (newPin || !hadPin)) await api.authPinSet({ password: $('#pf-cur', o).value, pin: newPin });
            else if (!wantPin && hadPin) await api.authPinRemove();
          }
          close(true);
        } catch (x) { const el = $('#pf-err', o); el.textContent = errorText(x); el.hidden = false; }
      },
      (o) => { wirePicker(o); const on = $('#pf-pin-on', o), f = $('#pf-pin', o); if (on && f) on.addEventListener('change', () => { f.hidden = !on.checked; if (on.checked) f.focus(); }); },
    );
    if (saved) { paintMe(); toast(t('profileSaved')); }
  },
});

// The page was open when the session ended (idle in the main process): the next call says so, and the page starts over.
const NEEDS_SIGN_IN = 'notSignedIn';
