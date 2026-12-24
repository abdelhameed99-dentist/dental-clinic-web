// SHEETS-04: the phone app in Google Sheet mode. Only the copy of the phone app published on the website (the "phone/" folder, made by
// desktop-web/build.js) loads this file, after the phone app's own scripts; the phone app's files are not changed and the Android app and the
// clinic server's copy keep working as before.
// Instead of the copy the clinic computer publishes (and the requests it carries out), the phone keeps the clinic in its own database in the
// browser, the same one the website uses (web/worker.js: the program's database code, rights and Google Sheet sync), so it needs no clinic
// computer: what is done on the phone is done at once on the phone and goes to the Sheet when there is internet.
// The phone app's screens stay as they are. This file only replaces how the copy is read (loadCopy, pullAndLoad), how a front-desk request is
// carried out (sendAction), the sign-in (a name from the clinic's list; the assistant the doctor marked needs no password) and signing out
// (which never erases the phone's database: what it has not sent yet must not be lost).
// WEB-24: what the screens say is true here: the time of the last real exchange with the Sheet, a sync problem in plain words (and who fixes
// it), the changes not sent yet, and nothing about photos, a PIN or an expiry, which this version does not have.
(function () {
  'use strict';
  window.removeEventListener('DOMContentLoaded', boot);   // the phone app's own start (pairing, PIN, the clinic server) is not used here
  if (STR.m_chatHintSheet) STR.m_chatHintTelegram = STR.m_chatHintSheet;
  // WEB-23: here what the phone does is saved at once, with no clinic computer: the texts say so
  [['m_deskPaySent', 'm_deskPaySaved'], ['m_deskBookSent', 'm_deskBookSaved'], ['m_deskRefused', 'm_deskRefusedSheet'], ['m_npSent', 'm_npAdded']].forEach(function (x) { if (STR[x[1]]) STR[x[0]] = STR[x[1]]; });   // TG-01: answers go out from the clinic's Google script, no computer needed
  // WEB-24: "could not reach the clinic", and the program's refusals that name the computer's screens or its "Emergency" tick: not so here
  [['m_err_offline', 'm_sheet_offline'], ['Kept free for emergencies', 'm_whyEmergency'], ['Too close to another visit', 'm_whyTooClose'], ['Outside working hours', 'm_whyHours']].forEach(function (x) { if (STR[x[1]]) STR[x[0]] = STR[x[1]]; });

  // ---- the worker
  var worker = null, next = 1, waiting = {}, ready = null;
  function call(channel) {
    var args = Array.prototype.slice.call(arguments, 1);
    return ready.then(function () {
      return new Promise(function (resolve, reject) {
        var id = next++;
        waiting[id] = { resolve: resolve, reject: reject };
        worker.postMessage({ id: id, channel: channel, args: args });
      });
    });
  }
  function startWorker() {
    ready = new Promise(function (ok, fail) {
      worker = new Worker('../web/worker.js?v=0.8.0-my1g84dn', { type: 'module' });
      worker.onmessage = function (e) {
        var m = e.data || {};
        if (m.event === 'ready') { S.hub = !!m.hub; return ok(); }
        if (m.event === 'failed') return fail(new Error(m.reason || 'webNoStorage'));
        if (m.event === 'data-changed') return changed();
        var w = waiting[m.id]; if (!w) return;
        delete waiting[m.id];
        if (m.ok) return w.resolve(m.value);
        w.reject(Object.assign(new Error(m.error), { code: m.error }));
        // signed out meanwhile (the idle time, without "keep me signed in"): back to the names
        if (m.error === 'notSignedIn' && A.pairing) { A.pairing = null; A.copy = null; try { clearSheet(); dxrForget(); backReset(); } catch (x) { /* none open */ } loadState().then(function () { A.screen = 'login'; render(); }); }
      };
    });
    return ready;
  }

  // ---- what the computer's copy would hold for this person, read from the phone's own database
  var S = { setup: false, hub: false, withCode: false, users: [], pick: null, err: '', busy: false };
  function fromObjects(o) {
    var shards = o.shards || {};
    return {
      manifest: { sheet: true },
      index: function () { return Promise.resolve(o.index); },
      agenda: function () { return Promise.resolve(o.agenda); },
      clinic: function () { return Promise.resolve(o.clinic); },
      patient: function (id) { var sh = shards[Math.floor(id / 100)]; return Promise.resolve((sh && sh[id]) || null); },
    };
  }
  // ---- WEB-24: the state of the exchange with the Google Sheet (replica:status, which everybody signed in may read)
  var LAST = 'dcrm-sheet-last', PENDING_AFTER = 5000, loads = 0, pendingSince = 0, shown = '';
  try { S.last = localStorage.getItem(LAST) || null; } catch (e) { /* none */ }   // the last good exchange, kept over a reload
  var lastAt = function () { return S.st && S.st.on ? S.st.last || S.last || null : null; };
  function note(st) {
    if (!st) return;
    S.st = st;
    if (!(st.pending > 0)) pendingSince = 0; else if (!pendingSince) pendingSince = Date.now();
    if (st.on && st.last) { S.last = st.last; try { localStorage.setItem(LAST, st.last); } catch (e) { /* none */ } }
    if (A.meta) A.meta.generated_at = A.meta.synced_at = lastAt();   // "Data as of" and "Last update" are that exchange, never "now"
  }
  function problemText(code) {
    var text = t(STR['m_sheet_' + code] ? 'm_sheet_' + code : 'm_sheet_script');
    if (['offline', 'busy', 'quota'].indexOf(code) >= 0) return text;   // these pass by themselves
    return text + ' ' + t(A.clinic && A.clinic.me && A.clinic.me.role === 'doctor' ? 'm_sheetFixDoctor' : 'm_sheetTellDoctor');
  }
  bannersHtml = function () {
    var st = S.st;
    if (!A.pairing || !st || !st.on) return '';
    var code = st.error && st.error.code, waiting = st.pending > 0 ? t('m_sheetPending', fmtNum(st.pending)) : '';
    if (code) return banner(problemText(code) + (waiting ? ' ' + waiting : ''), 'warn');
    // a save that goes out at once does not push the screen down and up again: only what stays unsent is said
    return waiting && Date.now() - pendingSince >= PENDING_AFTER ? banner(waiting, 'info') : '';
  };
  // Settings > "Data on this phone" (screens-main.js)
  window.sheetDataHtml = function () {
    var st = S.st || {}, at = lastAt();
    var when = !st.on ? t('m_sheetOff') : at ? t('m_lastUpdate', esc(fmtDateTime(at))) : t('m_sheetNever');
    return '<p>' + when + '</p><p class="muted">' + t('m_patientsCount', fmtNum(A.index.length)) + '</p>' +
      (st.pending > 0 ? '<p class="muted">' + t('m_sheetPending', fmtNum(st.pending)) + '</p>' : '');
  };
  // ---- WEB-34: changes set aside after a sync clash are seen where they happened: on this phone. The doctor sees each one and puts them away as
  // "seen" (nothing is deleted or tried again); the assistant sees how many there are and tells the doctor.
  var isDoctor = function () { return !!(A.clinic && A.clinic.me && A.clinic.me.role === 'doctor'); };
  async function loadAside() { S.aside = isDoctor() ? await call('replica:conflicts') : []; }
  var ASIDE_WHY = { 'delete-kept-local-edit': 'm_asideKept', 'delete-blocked-by-newer-records': 'm_asideBlocked', 'too-big': 'm_asideTooBig', too_big: 'm_asideTooBig', 'bad-field': 'm_asideBadField', bad_field: 'm_asideBadField' };
  var asideRow = function (c) {
    var why = ASIDE_WHY[c.why] || (/UNIQUE constraint/i.test(c.why) ? 'm_asideTaken' : 'm_asideOther');
    // what to do about it: a delete that was not done, a change the Sheet did not take, or one from another device that is not on this phone
    var todo = /^delete-/.test(c.why) ? 'm_asideDeleteAgain' : c.mine ? 'm_asideHere' : 'm_asideNotAdded';
    return '<div class="g-row"><span class="g-txt"><b>' + (STR['tbl_' + c.table] ? t('tbl_' + c.table) : esc(c.table)) + (c.patient ? ' · <bdi>' + esc(c.patient) + '</bdi>' : '') + '</b>' +
      '<small>' + t(why) + '</small><small>' + t(todo) + '</small><small>' + esc(fmtDateTime(c.at)) + '</small></span></div>';
  };
  // Settings, under "Change user" (screens-main.js)
  window.sheetAsideHtml = function () {
    var card = function (n, body) { return '<section class="card"><h3>' + t('m_asideTitle', fmtNum(n)) + '</h3>' + body + '</section>'; };
    if (!isDoctor()) { var n = (S.st && S.st.conflicts) || 0; return n ? card(n, '<p class="muted">' + t('m_sheetTellDoctor') + '</p>') : ''; }
    var all = S.aside || [], fresh = all.filter(function (c) { return !c.seen; }), earlier = all.filter(function (c) { return c.seen; });
    if (!all.length) return '';
    var list = function (rows) { return '<div class="group">' + rows.map(asideRow).join('') + '</div>'; };
    return card(fresh.length, (fresh.length ? list(fresh) + '<button class="btn wide" data-act="sheetAsideSeen" data-upto="' + fresh[fresh.length - 1].n + '">' + icon('check') + t('m_asideSeen') + '</button>' : '') +
      (earlier.length ? '<details class="forgot"><summary>' + t('m_asideEarlier', fmtNum(earlier.length)) + '</summary>' + list(earlier) + '</details>' : ''));
  };
  ACT.sheetAsideSeen = async function (el) {
    try { note(await call('replica:conflictsSeen', Number(el.dataset.upto))); await loadAside(); } catch (e) { toast(deskWhy(e.message), true); }
    repaintStatus();
  };
  function repaintStatus() {
    var now = bannersHtml() + '|' + window.sheetDataHtml() + '|' + window.sheetAsideHtml() + '|' + lastAt();
    if (now === shown) return;
    shown = now;
    renderHeader();
    var box = $('#sheet-data'); if (box) box.innerHTML = window.sheetDataHtml();
    var aside = $('#sheet-aside'); if (aside) aside.innerHTML = window.sheetAsideHtml();
  }
  async function takeStatus(st) {
    if (!A.pairing) return;
    var before = S.st && S.st.conflicts;
    note(st);
    if (st && st.conflicts !== before) await loadAside().catch(function () {});
    repaintStatus();
  }
  function exchange() { return call('phone:sync').then(takeStatus).catch(function () {}); }
  // the database sends and receives by itself too (every minute, and a few seconds after a save): the screen asks how that went
  setInterval(function () { if (A.pairing && !document.hidden) call('replica:status').then(takeStatus).catch(function () {}); }, 5000);
  // photos and documents are files, which are not shared through the Sheet: one note instead of a tab that would always be empty (as WEB-20)
  photosTab = function () { return '<section class="card"><p class="empty">' + t('webNoFiles') + '</p></section>'; };

  loadCopy = async function () {
    var o = await call('phone:copy'), st = await call('replica:status');
    A.copy = fromObjects(o);
    A.clinic = o.clinic; A.index = o.index; A.agenda = o.agenda;
    var brand = brandOf(A.clinic); if (brand !== A.brand) { A.brand = brand; Platform.kv.set('brand', brand).catch(function () {}); }
    Prefs.setComputer(A.clinic.me && A.clinic.me.appearance);
    setCurrency(A.clinic.currency);
    TOOTH_SYSTEM = ['universal', 'palmer'].indexOf(A.clinic.tooth_numbering) >= 0 ? A.clinic.tooth_numbering : 'fdi';
    A.meta = { snapshot_id: 'load-' + (++loads) };   // (the smart search reads the patients again after each load)
    // WEB-38: the patient on the screen is read again with the copy, so what was just done here (money collected, a visit, a finding) shows at once
    var pid = A.pid, open = pid ? await A.copy.patient(pid) : null;
    if (pid && A.pid === pid) A.pdata = open;
    note(st);
    await loadAside().catch(function () {});
    A.byId = null;
  };
  // "refresh": an exchange with the Google Sheet, then the copy again. No problem stops the work (it waits on the phone), but each is said:
  // an exchange that failed is never answered "Up to date".
  pullAndLoad = async function () {
    var st = await call('phone:sync');
    await loadCopy();
    repaintStatus();
    var code = st && (st.on ? st.error && st.error.code : 'off');
    if (code) {
      var e = new Error(code); e.code = code === 'offline' ? 'offline' : 'sheetProblem';
      e.detail = code === 'off' ? t('m_sheetOff') : problemText(code);
      throw e;
    }
    return { stats: { downloaded: 0, road: 'cloud' }, status: st };
  };
  // a front-desk request is done at once on the phone, with the person's rights; its answer is in the copy (agenda.answers)
  sendAction = async function (type, args, uuid) {
    uuid = uuid || crypto.randomUUID();   // (CLN-11c: the diagnosis round names its findings' requests itself)
    A.desk.push({ uuid: uuid, type: type, args: args, at: Date.now() });
    Motion.tap(); repaintDesk();
    var r;
    try { r = await call('phone:act', { uuid: uuid, type: type, args: args, at: new Date().toISOString() }); }
    catch (e) { r = { ok: false, error: e.message }; }
    await loadCopy();
    A.desk = A.desk.filter(function (x) { return x.uuid !== uuid; });   // (first: settleDesk would say a refusal a second time)
    settleDesk(false);
    if (!r.ok) toast(deskWhy(r.error), true);
    render();
    exchange();
    return r;   // front-desk.js says "saved" only when it was
  };
  // photos go to the clinic computer in the other mode; in this one they are not shared yet (they will go to Google Drive)
  Outbox.refresh = async function () { A.outbox = { waiting: 0, onTheWay: 0, acts: [], actsSent: [] }; return A.outbox; };
  Outbox.flush = async function () { return { sent: 0, refused: 0, done: 0 }; };
  Outbox.confirm = async function () {};
  Outbox.queue = async function () { toast(t('webNotHere'), true); throw new Error('webNotHere'); };
  // signing out keeps the phone's database (what has not reached the Sheet yet must not be lost)
  eraseEverything = async function () {
    try { await call('auth:signOut'); } catch (e) { /* signed out already */ }
    A.pairing = A.keys = A.copy = A.pdata = A.pending = A.pid = A.from = A.chatKey = A.smart = null; A.tab = 'chart'; A.q = ''; A.index = [];   // WEB-23: nothing of the last person stays
    S.st = null; S.aside = []; shown = '';
    try { clearSheet(); backReset(); } catch (e) { /* none */ } A.agenda = { visits: [], calls: [] }; A.clinic = {}; A.meta = null; A.desk = []; A.answers = {};
    await loadState();
  };
  ACT.disconnect = async function () { await eraseEverything(); A.screen = 'login'; render(); };

  // what the Sheet brought: the screen shows it (not while somebody types)
  var repaintTimer = null;
  function changed() {
    if (!A.pairing) return;
    clearTimeout(repaintTimer);
    repaintTimer = setTimeout(async function () {
      try { await loadCopy(); } catch (e) { return; }
      var typing = document.activeElement && ['INPUT', 'TEXTAREA', 'SELECT'].indexOf(document.activeElement.tagName) >= 0;
      if (!typing) render(); else renderHeader();
    }, 300);
  }

  // ---- signing in: join the clinic once (the connection code), then a name from the clinic's list
  async function loadState() {
    var st = await call('auth:state');
    S.setup = st.setup; S.users = st.users || []; S.me = st.me;
    var last = null; try { last = Number(localStorage.getItem('dcrm-sheet-who')) || null; } catch (e) { /* none */ }   // the name chosen last time on this phone
    if (!S.pick || !S.users.some(function (u) { return u.id === S.pick; })) S.pick = S.users.some(function (u) { return u.id === last; }) ? last : S.users.length ? S.users[0].id : null;
    return st;
  }
  var picked = function () { return S.users.filter(function (u) { return u.id === S.pick; })[0] || null; };
  screenLogin = function () {
    var head = '<section class="start">' + langSwitch() + '<img class="logo-img" src="' + esc(brandSrc()) + '" alt="">';
    if (S.fatal) return head + banner(S.fatal, 'warn') + signature() + '</section>';   // the phone's copy cannot be opened here (another tab, a private window): no sign-in form
    if (S.setup && S.hub && !S.withCode) {     // WEB-15: the site knows the clinic's Sheet: the doctor signs in once on this phone
      return head + '<h1>' + t('webEnrollTitle') + '</h1><p class="muted">' + t('webEnrollSub') + '</p>' + banner(S.err, 'warn') +
        '<form id="sheet-enroll" novalidate><label class="field"><span>' + t('webEnrollLogin') + '</span><input id="sheet-user" dir="auto" value="' + esc(S.login || '') + '" autocomplete="username" autocapitalize="none" spellcheck="false" maxlength="60"></label>' +
        '<label class="field"><span>' + t('webEnrollPass') + '</span><input id="sheet-pass" type="password" dir="ltr" autocomplete="current-password"></label>' +
        '<button class="btn big" type="submit" ' + (S.busy ? 'disabled' : '') + '>' + t(S.busy ? 'webEnrollBusy' : 'webEnrollBtn') + '</button></form>' +
        '<button class="btn ghost" type="button" data-sheet-mode="code">' + t('webEnrollUseCode') + '</button>' + tabletCard() + signature() + '</section>';
    }
    if (S.setup) {
      return head + '<h1>' + t('webJoinTitle') + '</h1><p class="muted">' + t('webJoinSub') + '</p>' + banner(S.err, 'warn') +
        '<form id="sheet-join" novalidate><label class="field"><span>' + t('webJoinCode') + '</span><input id="sheet-code" dir="ltr" class="mono" placeholder="DCS2.…" autocomplete="off" autocapitalize="none" spellcheck="false"></label>' +
        '<button class="btn big" type="submit" ' + (S.busy ? 'disabled' : '') + '>' + t(S.busy ? 'webJoinBusy' : 'webJoinBtn') + '</button></form>' +
        (S.hub ? '<button class="btn ghost" type="button" data-sheet-mode="login">' + t('webEnrollUseLogin') + '</button>' : '') + tabletCard() + signature() + '</section>';
    }
    var u = picked(), open = !!(u && u.open);
    return head + '<h1>' + t('authWhoTitle') + '</h1>' + banner(S.err, 'warn') +
      '<form id="sheet-login" novalidate><div class="who-list">' + S.users.map(function (x) {
        return '<label class="keep-row"><input type="radio" name="sheet-who" value="' + x.id + '" ' + (x.id === S.pick ? 'checked' : '') + '><span><b>' + esc(x.name) + '</b><small>' + esc(roleWord(x.role)) + '</small></span></label>';
      }).join('') + '</div>' +
      (open ? '' : '<label class="field"><span>' + t('m_loginPass') + '</span><input id="sheet-pass" type="password" autocomplete="current-password" dir="ltr"></label>') +
      '<label class="keep-row"><input type="checkbox" id="sheet-keep" checked><span><b>' + t('m_loginKeep') + '</b><small>' + t('m_loginKeepHint') + '</small></span></label>' +
      '<button class="btn big" type="submit">' + t('m_loginBtn') + '</button></form>' + tabletCard() + signature() + '</section>';
  };
  document.addEventListener('change', function (e) {
    if (e.target && e.target.name === 'sheet-who') { S.pick = Number(e.target.value); S.err = ''; render(); }
  });
  // WEB-15: a short readable name of this phone for the doctor's list of connected devices ("iPhone · Safari")
  function deviceName() {
    var ua = navigator.userAgent || '';
    var os = /iPad/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1) ? 'iPad' : /iPhone|iPod/.test(ua) ? 'iPhone' : /Android/.test(ua) ? 'Android' : /Windows/.test(ua) ? 'Windows' : /Mac/.test(ua) ? 'Mac' : /Linux/.test(ua) ? 'Linux' : 'Browser';
    var br = /Edg\//.test(ua) ? 'Edge' : /OPR\//.test(ua) ? 'Opera' : /Firefox\/|FxiOS/.test(ua) ? 'Firefox' : /SamsungBrowser/.test(ua) ? 'Samsung Internet' : /Chrome\/|CriOS/.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : '';
    return (br ? os + ' · ' + br : os).slice(0, 60);
  }
  document.addEventListener('click', function (e) {
    var b = e.target && e.target.closest && e.target.closest('[data-sheet-mode]');
    if (!b) return;
    S.withCode = b.getAttribute('data-sheet-mode') === 'code'; S.err = ''; render();
  });
  document.addEventListener('submit', async function (e) {
    var f = e.target;
    if (f.id === 'sheet-enroll') {
      e.preventDefault();
      var login = (($('#sheet-user') || {}).value || '').trim(), pw = ($('#sheet-pass') || {}).value || '';
      S.login = login;   // kept on the screen after a wrong try
      if (!login || !pw) { S.err = t('authWrongLogin'); return render(); }
      S.busy = true; S.err = ''; render();
      try { await call('web:enroll', { login: login, password: pw, device: deviceName() }); await loadState(); }
      catch (x) { S.err = STR[x.message] ? t(x.message) : x.message; }
      S.busy = false; render();
    }
    if (f.id === 'sheet-join') {
      e.preventDefault();
      var code = ($('#sheet-code') || {}).value || '';
      S.busy = true; S.err = ''; render();
      try { await call('web:join', code); await loadState(); }
      catch (x) { S.err = STR[x.message] ? t(x.message) : x.message; }
      S.busy = false; render();
    }
    if (f.id === 'sheet-login') {
      e.preventDefault();
      var u = picked(); if (!u) return;
      var pass = $('#sheet-pass'), keep = $('#sheet-keep');
      var r;
      try { r = await call('auth:signIn', { id: u.id, password: pass ? pass.value : undefined, keep: !!(keep && keep.checked) }); }
      catch (x) { S.err = STR[x.message] ? t(x.message) : x.message; return render(); }
      if (!r.ok) { S.err = r.reason === 'locked' ? t('authLocked', r.wait >= 90 ? t('authWaitMin', Math.ceil(r.wait / 60)) : t('authWaitSec', Math.max(1, r.wait))) : t('authWrongLogin'); return render(); }
      S.err = ''; A.celebrate = true;
      try { localStorage.setItem('dcrm-sheet-who', String(u.id)); } catch (x) { /* none */ }
      await enter();
    }
  }, true);

  async function enter() {
    A.pairing = { sheet: true, deviceId: 'sheet', lans: [] }; A.keys = null; A.mode = 'cloud'; A.lockOff = true;
    await loadCopy(); await Outbox.refresh();
    A.screen = 'today'; A.enter = true; touchActivity(); render();
    exchange();
  }

  async function sheetBoot() {
    var lang = 'en';
    try { lang = localStorage.getItem('lang') || ((navigator.language || '').match(/^ar/i) || ['en'])[0].toLowerCase(); } catch (e) { /* none */ }
    setLang(lang); Prefs.apply({}); A.screen = 'boot'; render();
    await Prefs.load();
    A.brand = await Platform.kv.get('brand').catch(function () { return null; });
    try { await startWorker(); } catch (e) { A.screen = 'login'; S.setup = false; S.users = []; S.fatal = STR[e.message] ? t(e.message) : t('webNoStorage'); render(); Splash.hide(); return; }
    var st = await loadState();
    Splash.hide();
    if (st.me) return enter();
    A.screen = 'login'; render();
  }
  window.addEventListener('DOMContentLoaded', sheetBoot);
  window.addEventListener('online', function () { if (A.pairing) exchange(); });
  // somebody using the phone is not idle: without "Stay signed in" the database signs out after the idle time, as on the computer
  var pinged = 0;
  document.addEventListener('pointerdown', function () {
    if (!A.pairing || Date.now() - pinged < 30000) return;
    pinged = Date.now(); call('auth:ping').catch(function () {});
  }, { capture: true, passive: true });
})();
