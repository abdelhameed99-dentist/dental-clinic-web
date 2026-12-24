// WEB-10: starts the browser version of the computer program. It starts the worker (the database and the rules), then runs the program's own
// preload.js with a stand-in for Electron, so window.api is exactly the program's, and then loads the program's screens in their order.
// The build (desktop-web/build.js) puts the preload text and the list of screens in place of the two markers below.
(function () {
  'use strict';
  var PRELOAD = function (require, process) {
const { contextBridge, ipcRenderer, webFrame } = require('electron');

// The list of database methods comes from the main process, so it can never drift out of step.
const api = { platform: process.platform };
for (const m of ipcRenderer.sendSync('app:methods')) api[m] = (...args) => ipcRenderer.invoke(`db:${m}`, ...args);
api.addPhotos = (data) => ipcRenderer.invoke('photo:add', data);
api.addPhotoFiles = (data) => ipcRenderer.invoke('photo:addData', data);
api.deletePhoto = (id) => ipcRenderer.invoke('photo:delete', id);
api.addDocuments = (a) => ipcRenderer.invoke('doc:add', a);          // CLN-06b
api.addDocumentFiles = (a) => ipcRenderer.invoke('doc:addData', a);
api.openDocument = (id) => ipcRenderer.invoke('doc:open', id);
api.deleteDocumentFile = (id) => ipcRenderer.invoke('doc:delete', id);
api.appInfo = () => ipcRenderer.invoke('app:info');
api.phoneStatus = () => ipcRenderer.invoke('phone:status');
api.phoneEnable = (on) => ipcRenderer.invoke('phone:enable', on);
api.phoneConfig = (c) => ipcRenderer.invoke('phone:config', c);
api.phonePublish = () => ipcRenderer.invoke('phone:publish');
api.phonePair = (name) => ipcRenderer.invoke('phone:pair', name);
api.phoneCloudSet = (c) => ipcRenderer.invoke('phone:cloudSet', c);
api.phoneLanSet = (c) => ipcRenderer.invoke('phone:lanSet', c);
api.phoneCloudTest = () => ipcRenderer.invoke('phone:cloudTest');
api.phoneUnpair = (id) => ipcRenderer.invoke('phone:unpair', id);
api.phoneDisconnectAll = () => ipcRenderer.invoke('phone:disconnectAll');
api.phoneLoginOn = (userId, password) => ipcRenderer.invoke('phone:loginOn', { userId, password });   // SYNC-01
api.phoneLoginOff = (userId) => ipcRenderer.invoke('phone:loginOff', userId);
// SHEETS-02b: the clinic's copy in a Google Sheet
api.replicaStatus = () => ipcRenderer.invoke('replica:status');
api.replicaEnable = (a) => ipcRenderer.invoke('replica:enable', a);
api.replicaDisable = () => ipcRenderer.invoke('replica:disable');
api.replicaSyncNow = () => ipcRenderer.invoke('replica:syncNow');
api.replicaTest = (a) => ipcRenderer.invoke('replica:test', a);
api.replicaConflicts = () => ipcRenderer.invoke('replica:conflicts');
api.replicaConflictsSeen = (upTo) => ipcRenderer.invoke('replica:conflictsSeen', upTo);
api.replicaScript = () => ipcRenderer.invoke('replica:script');
api.replicaCode = () => ipcRenderer.invoke('replica:code');
api.cloudBackupInfo = () => ipcRenderer.invoke('cloudBackup:info');
api.cloudBackupNow = (a) => ipcRenderer.invoke('cloudBackup:now', a);
api.cloudBackupRestore = (a) => ipcRenderer.invoke('cloudBackup:restore', a);
api.replicaDevices = () => ipcRenderer.invoke('replica:devices');
api.replicaForgetDevice = (id) => ipcRenderer.invoke('replica:forgetDevice', id);
// SEC-01: accounts and sign-in
api.authState = () => ipcRenderer.invoke('auth:state');
api.authSetup = (a) => ipcRenderer.invoke('auth:setup', a);
api.authSignIn = (a) => ipcRenderer.invoke('auth:signIn', a);
api.authRecover = (a) => ipcRenderer.invoke('auth:recover', a);
api.authSignOut = () => ipcRenderer.invoke('auth:signOut');
api.authPing = () => ipcRenderer.invoke('auth:ping');
api.authProfile = (a) => ipcRenderer.invoke('auth:profile', a);
api.authSetRequired = (a) => ipcRenderer.invoke('auth:setRequired', a);
api.authQuickState = () => ipcRenderer.invoke('auth:quickState');
api.authQuickSignIn = (a) => ipcRenderer.invoke('auth:quickSignIn', a);
api.authQuickEnroll = (a) => ipcRenderer.invoke('auth:quickEnroll', a);
api.authQuickRemove = () => ipcRenderer.invoke('auth:quickRemove');
api.authPinState = () => ipcRenderer.invoke('auth:pinState');
api.authPinSignIn = (a) => ipcRenderer.invoke('auth:pinSignIn', a);
api.authPinSet = (a) => ipcRenderer.invoke('auth:pinSet', a);
api.authPinRemove = () => ipcRenderer.invoke('auth:pinRemove');
api.appIconGet = () => ipcRenderer.invoke('appIcon:get');
api.appIconSet = (a) => ipcRenderer.invoke('appIcon:set', a);
// UI-06: the person's appearance (kept with their account) and the text size of this window
api.appearanceGet = () => ipcRenderer.invoke('appearance:get');
api.appearanceSet = (a) => ipcRenderer.invoke('appearance:set', a);
api.setZoom = (f) => { const n = Number(f); if (n >= 0.8 && n <= 1.5) webFrame.setZoomFactor(n); };
api.usersList = () => ipcRenderer.invoke('users:list');
api.usersSave = (u) => ipcRenderer.invoke('users:save', u);
api.usersNewRecovery = (a) => ipcRenderer.invoke('users:newRecovery', a);
api.showData = () => ipcRenderer.invoke('app:showData');
api.createBackup = () => ipcRenderer.invoke('backup:create');
api.exportData = () => ipcRenderer.invoke('export:save');
api.recSave = (a) => ipcRenderer.invoke('rec:save', a);
api.recDropAudio = (id) => ipcRenderer.invoke('rec:dropAudio', id);
api.recMic = () => ipcRenderer.invoke('rec:mic');
// AI-05f: speech to text on this computer
api.sttStatus = () => ipcRenderer.invoke('stt:status');
api.sttConfigure = (f) => ipcRenderer.invoke('stt:configure', f);
api.sttDownload = () => ipcRenderer.invoke('stt:download');
api.sttRemove = (key) => ipcRenderer.invoke('stt:remove', key);
api.sttAudio = (id) => ipcRenderer.invoke('stt:audio', id);
api.sttTranscribe = (a) => ipcRenderer.invoke('stt:transcribe', a);
api.aiSummarize = (id) => ipcRenderer.invoke('ai:summarize', id);
api.onSttProgress = (fn) => { const h = (_e, p) => fn(p); ipcRenderer.on('stt:progress', h); return () => ipcRenderer.removeListener('stt:progress', h); };
api.tgStatus = () => ipcRenderer.invoke('tg:status');
api.tgSetToken = (t) => ipcRenderer.invoke('tg:setToken', t);
api.tgClearToken = () => ipcRenderer.invoke('tg:clearToken');
api.tgConfigure = (f) => ipcRenderer.invoke('tg:configure', f);
api.tgReply = (chatId, text) => ipcRenderer.invoke('tg:reply', chatId, text);
api.tgBooked = (messageId, appointmentId) => ipcRenderer.invoke('tg:booked', messageId, appointmentId);
// AI-05b: the consultation note drafted with AI
api.aiStatus = () => ipcRenderer.invoke('ai:status');
api.aiSetKey = (key) => ipcRenderer.invoke('ai:setKey', key);
api.aiConfigure = (f) => ipcRenderer.invoke('ai:configure', f);
api.aiClear = () => ipcRenderer.invoke('ai:clear');
api.aiDraft = (a) => ipcRenderer.invoke('ai:draft', a);
api.aiLocalModels = () => ipcRenderer.invoke('ai:localModels');
api.aiUseProvider = (f) => ipcRenderer.invoke('ai:useProvider', f);
api.aiSetLocalUrl = (url) => ipcRenderer.invoke('ai:setLocalUrl', url);   // AI-05e
api.aiAskStatus = () => ipcRenderer.invoke('ai:askStatus');   // AI-09b
api.aiAsk = (a) => ipcRenderer.invoke('ai:ask', a);
api.aiAskConfigure = (f) => ipcRenderer.invoke('ai:askConfigure', f);
api.aiBrief = (a) => ipcRenderer.invoke('ai:brief', a);   // AI-09c
api.aiBriefFeedback = (a) => ipcRenderer.invoke('ai:briefFeedback', a);
api.aiDo = (id, f) => ipcRenderer.invoke('ai:do', id, f);   // AI-09d (f: { quantity } for supplies)
api.aiReadReceipt = (a) => ipcRenderer.invoke('ai:readReceipt', a);   // AI-09e
api.aiSetVisionModel = (name) => ipcRenderer.invoke('ai:setVisionModel', name);
api.aiDrop = (id) => ipcRenderer.invoke('ai:drop', id);
api.aiProfile = () => ipcRenderer.invoke('ai:profile');   // AI-09f
api.aiAskEngine = (f) => ipcRenderer.invoke('ai:askEngine', f);   // AI-09g
api.aiOrClear = () => ipcRenderer.invoke('ai:orClear');
api.aiOrTest = () => ipcRenderer.invoke('ai:orTest');
api.aiOrModels = () => ipcRenderer.invoke('ai:orModels');
api.aiSaveProfile = (a) => ipcRenderer.invoke('ai:saveProfile', a);
api.aiOnlineSet = (f) => ipcRenderer.invoke('ai:onlineSet', f);   // AI-06
api.aiOnlineTest = () => ipcRenderer.invoke('ai:onlineTest');
api.aiOnlineClear = () => ipcRenderer.invoke('ai:onlineClear');
// SEC-05: the database encrypted on this computer
api.dbCryptStatus = () => ipcRenderer.invoke('dbcrypt:status');
api.dbCryptPrepare = (password) => ipcRenderer.invoke('dbcrypt:prepare', { password });
api.dbCryptCancel = () => ipcRenderer.invoke('dbcrypt:cancel');
api.dbCryptOn = (password) => ipcRenderer.invoke('dbcrypt:on', { password });
api.dbCryptOff = (password) => ipcRenderer.invoke('dbcrypt:off', { password });
// COM-11: WhatsApp Cloud API reminders
api.waStatus = () => ipcRenderer.invoke('wa:status');
api.waSetup = (f) => ipcRenderer.invoke('wa:setup', f);
api.waConfigure = (f) => ipcRenderer.invoke('wa:configure', f);
api.waClear = () => ipcRenderer.invoke('wa:clear');
api.waSendTest = (phone, lang) => ipcRenderer.invoke('wa:sendTest', phone, lang);
api.waDue = () => ipcRenderer.invoke('wa:due');
api.waSend = (ids) => ipcRenderer.invoke('wa:send', ids);
api.waLog = () => ipcRenderer.invoke('wa:log');
api.waHookStatus = () => ipcRenderer.invoke('wa:hookStatus');            // COM-11b
api.waHookSetup = (f) => ipcRenderer.invoke('wa:hookSetup', f);
api.waHookOff = () => ipcRenderer.invoke('wa:hookOff');
api.waHookPull = () => ipcRenderer.invoke('wa:hookPull');
api.showExport = (dir) => ipcRenderer.invoke('export:show', dir);
api.pickBackup = () => ipcRenderer.invoke('backup:pick');
api.restoreBackup = (dir) => ipcRenderer.invoke('backup:restore', dir);
api.autoBackupStatus = () => ipcRenderer.invoke('autobackup:status');
api.autoBackupRun = () => ipcRenderer.invoke('autobackup:run');
api.autoBackupTest = () => ipcRenderer.invoke('autobackup:test');
api.autoBackupKey = () => ipcRenderer.invoke('autobackup:key');
api.autoBackupPickDir = () => ipcRenderer.invoke('autobackup:pickDir');
api.pickEncryptedBackup = () => ipcRenderer.invoke('backup:pickEncrypted');
api.restoreEncryptedBackup = (file, key) => ipcRenderer.invoke('backup:restoreEncrypted', file, key);

api.contactCheck = (phone) => ipcRenderer.invoke('contact:check', phone);
api.contact = (args) => ipcRenderer.invoke('contact:open', args);
// The main process can ask the page to open a screen (e.g. when a reminder notification is clicked).
api.onNavigate = (cb) => ipcRenderer.on('nav', (_e, page, arg) => cb(page, arg));

// Something changed behind the page's back (a photo arrived from a phone): the page repaints what it shows.
api.onDataChanged = (cb) => ipcRenderer.on('data-changed', (_e, change) => cb(change));

api.onHistory = (cb) => ipcRenderer.on('history', (_e, dir) => cb(dir));

contextBridge.exposeInMainWorld('api', api);

};
  var SCRIPTS = ["core/splash.js?v=0.8.0-my1f94b3","i18n.js?v=0.8.0-my1f94b3","core/themes.js?v=0.8.0-my1f94b3","core/appearance.js?v=0.8.0-my1f94b3","core/timeline.js?v=0.8.0-my1f94b3","tooth.js?v=0.8.0-my1f94b3","core/dom.js?v=0.8.0-my1f94b3","core/digits.js?v=0.8.0-my1f94b3","core/format.js?v=0.8.0-my1f94b3","core/undo.js?v=0.8.0-my1f94b3","core/state.js?v=0.8.0-my1f94b3","core/router.js?v=0.8.0-my1f94b3","core/history.js?v=0.8.0-my1f94b3","core/choice.js?v=0.8.0-my1f94b3","core/layout.js?v=0.8.0-my1f94b3","core/slots.js?v=0.8.0-my1f94b3","core/modals.js?v=0.8.0-my1f94b3","core/logo.js?v=0.8.0-my1f94b3","core/auth.js?v=0.8.0-my1f94b3","core/smart-search.js?v=0.8.0-my1f94b3","core/finder.js?v=0.8.0-my1f94b3","core/contact.js?v=0.8.0-my1f94b3","core/dx-round.js?v=0.8.0-my1f94b3","core/sync-status.js?v=0.8.0-my1f94b3","pages/dashboard.js?v=0.8.0-my1f94b3","pages/stat.js?v=0.8.0-my1f94b3","pages/tasks.js?v=0.8.0-my1f94b3","pages/followup.js?v=0.8.0-my1f94b3","pages/quick-photo.js?v=0.8.0-my1f94b3","pages/finance.js?v=0.8.0-my1f94b3","pages/patients.js?v=0.8.0-my1f94b3","pages/schedule.js?v=0.8.0-my1f94b3","pages/waitlist.js?v=0.8.0-my1f94b3","pages/settings.js?v=0.8.0-my1f94b3","pages/settings-prices.js?v=0.8.0-my1f94b3","pages/settings-medical.js?v=0.8.0-my1f94b3","pages/settings-messages.js?v=0.8.0-my1f94b3","pages/settings-layout.js?v=0.8.0-my1f94b3","pages/settings-autobackup.js?v=0.8.0-my1f94b3","pages/settings-cloudbackup.js?v=0.8.0-my1f94b3","pages/settings-phone.js?v=0.8.0-my1f94b3","pages/settings-sheets.js?v=0.8.0-my1f94b3","pages/settings-trash.js?v=0.8.0-my1f94b3","pages/settings-users.js?v=0.8.0-my1f94b3","pages/settings-icon.js?v=0.8.0-my1f94b3","pages/settings-hours.js?v=0.8.0-my1f94b3","pages/settings-staff.js?v=0.8.0-my1f94b3","pages/telegram.js?v=0.8.0-my1f94b3","pages/whatsapp.js?v=0.8.0-my1f94b3","pages/chats.js?v=0.8.0-my1f94b3","pages/settings-ai.js?v=0.8.0-my1f94b3","pages/assistant.js?v=0.8.0-my1f94b3","pages/settings-materials.js?v=0.8.0-my1f94b3","pages/settings-audit.js?v=0.8.0-my1f94b3","pages/patient/index.js?v=0.8.0-my1f94b3","pages/patient/details.js?v=0.8.0-my1f94b3","pages/patient/chart.js?v=0.8.0-my1f94b3","pages/patient/tooth-photos.js?v=0.8.0-my1f94b3","pages/patient/treatments.js?v=0.8.0-my1f94b3","pages/patient/lab.js?v=0.8.0-my1f94b3","pages/patient/billing.js?v=0.8.0-my1f94b3","pages/patient/instalments.js?v=0.8.0-my1f94b3","pages/patient/message.js?v=0.8.0-my1f94b3","pages/patient/photos.js?v=0.8.0-my1f94b3","pages/patient/photo-drop.js?v=0.8.0-my1f94b3","pages/patient/documents.js?v=0.8.0-my1f94b3","pages/patient/consultation.js?v=0.8.0-my1f94b3","pages/patient/followup.js?v=0.8.0-my1f94b3","pages/patient/audit.js?v=0.8.0-my1f94b3","lightbox.js?v=0.8.0-my1f94b3","main.js?v=0.8.0-my1f94b3"];
  var mac = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);

  // WEB-16: a phone opens the phone app, an iPad asks once which version (web/device.js); a computer starts the program at once
  if (window.DCRM_DEVICE) window.DCRM_DEVICE.route(begin); else begin();
  function begin() {
    // installed as an app, and opens without the internet
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('sw.js').then(function (reg) {
        // AI-05g: a new version of the helper can stay "waiting" behind the old one; it is told to take over at once, because only the new one
        // gives the page the headers for every processor core (speech to text). The page is reloaded for it only while nobody is signed in
        // (the sign-in screen), so no typing is ever lost; otherwise the next open of the site has it.
        var nudge = function (w) { if (w) w.postMessage('skipWaiting'); };
        nudge(reg.waiting);
        reg.addEventListener('updatefound', function () { var w = reg.installing; if (w) w.addEventListener('statechange', function () { if (w.state === 'installed') nudge(w); }); });
      }).catch(function () { /* the site still works, only not offline */ });
      navigator.serviceWorker.addEventListener('controllerchange', function () {
        var auth = document.getElementById('auth'), signedOut = !window.api || (auth && !auth.hidden);
        var once = false; try { once = sessionStorage.getItem('dcrm-isolate') === '1'; sessionStorage.setItem('dcrm-isolate', '1'); } catch (e) { once = true; }
        if (!self.crossOriginIsolated && signedOut && !once) location.reload();
      });
    }

    function say(key) {
      var ar = /^ar/.test(navigator.language || '');
      var t = {
        webOtherTab: ar ? 'البرنامج مفتوح في صفحة أخرى في هذا المتصفح. أغلقها ثم حدّث هذه الصفحة.' : 'The program is already open in another tab of this browser. Close it, then reload this page.',
        webNoStorage: ar ? 'هذا المتصفح لا يسمح للموقع بحفظ البيانات. افتحه في Chrome أو Edge أو Safari العادي (وليس في نافذة خاصة).' : 'This browser does not let the site keep data. Open it in Chrome, Edge or Safari (not a private window).',
      }[key] || key;
      var splash = document.getElementById('webBootMessage');
      if (splash) { splash.textContent = t; splash.hidden = false; }
    }

    var worker = new Worker('web/worker.js?v=0.8.0-my1f94b3', { type: 'module' });
    var next = 1, waiting = {}, listeners = {};
    function invoke(channel) {
      var args = Array.prototype.slice.call(arguments, 1);
      return new Promise(function (resolve, reject) {
        var id = next++;
        waiting[id] = { resolve: resolve, reject: reject };
        worker.postMessage({ id: id, channel: channel, args: args });
      });
    }
    worker.onmessage = function (e) {
      var m = e.data || {};
      if (m.event === 'ready') return start(m.methods, m.kept, m.hub);
      if (m.event === 'failed') { if (m.detail && window.console) console.error(m.detail); return say(m.reason); }
      if (m.event === 'data-changed') return (listeners['data-changed'] || []).forEach(function (cb) { cb({}, m.change); });
      var w = waiting[m.id];
      if (!w) return;
      delete waiting[m.id];
      // the same shape as an error from the program's main process, so the screens show it the same way
      if (m.ok) w.resolve(m.value); else w.reject(new Error("Error invoking remote method 'web': Error: " + m.error));
    };

    // WEB-19: Call, WhatsApp and Copy of a patient's number. The worker says what to open (desktop-web/backend.js webContact); the page opens it,
    // still inside the click (a browser lets a page open a tab only right after a click). Copy needs no worker.
    function contact(args) {
      var a = args || {};
      if (a.action === 'copy') return navigator.clipboard.writeText(String(a.phone || '')).then(function () { return true; });
      return invoke('contact:open', a).then(function (r) {
        if (r && r.url && /^https:/.test(r.url)) window.open(r.url, '_blank', 'noopener');
        else if (r && r.url && /^tel:/.test(r.url)) location.href = r.url;
        return { copied: false };
      });
    }

    // AI-05g: speech to text runs in this page's own worker (desktop-web/speech-worker.js, started on first use), so the sound never leaves
    // the device; the database worker keeps the rights, the stored text and the audit lines (desktop-web/backend.js: stt:status, stt:save...)
    var STT = { 'stt:status': 1, 'stt:configure': 1, 'stt:download': 1, 'stt:remove': 1, 'stt:transcribe': 1 };
    var stt = null, sttNext = 1, sttWaiting = {};
    var sttCan = function () { return typeof WebAssembly === 'object' && !!window.caches && typeof OfflineAudioContext !== 'undefined' && typeof Worker !== 'undefined'; };
    var asError = function (key) { return new Error("Error invoking remote method 'web': Error: " + key); };
    function sttAsk(op, data, transfer) {
      if (!stt) {
        stt = new Worker('web/stt/speech-worker.js?v=0.8.0-my1f94b3', { type: 'module' });
        stt.onmessage = function (e) {
          var m = e.data || {};
          if (m.event === 'progress') return (listeners['stt:progress'] || []).forEach(function (cb) { cb({}, m.p); });
          var w = sttWaiting[m.id]; if (!w) return;
          delete sttWaiting[m.id];
          if (m.ok) w.resolve(m.value); else w.reject(asError(m.error));
        };
        stt.onerror = function () { Object.keys(sttWaiting).forEach(function (k) { sttWaiting[k].reject(asError('sttUnavailable')); delete sttWaiting[k]; }); try { stt.terminate(); } catch (e) { /* gone */ } stt = null; };
      }
      return new Promise(function (resolve, reject) {
        var id = sttNext++;
        sttWaiting[id] = { resolve: resolve, reject: reject };
        data.id = id; data.op = op;
        stt.postMessage(data, transfer || []);
      });
    }
    function sttWith(st) {   // the database worker's answer + what only this page knows: can this browser run it, and does it keep the model
      st.available = sttCan();
      if (!st.available) { st.downloaded = false; return Promise.resolve(st); }
      return sttAsk('has', { model: st.models[st.model] }).then(function (h) { st.downloaded = !!h; return st; },
        function () { st.available = false; st.downloaded = false; return st; });   // the worker could not start here: "does not work in this browser", not an error
    }
    function sttChannel(channel, a) {
      if (channel === 'stt:status') return invoke('stt:status').then(sttWith);
      if (channel === 'stt:configure') return invoke('stt:configure', a).then(sttWith);
      return invoke('stt:status').then(function (st) {
        if (!sttCan()) throw asError('sttUnavailable');
        // the doctor's Settings: the right is checked by the database worker BEFORE anything is downloaded or removed
        if (channel === 'stt:download') {
          var m = st.models[st.model];
          return invoke('stt:may').then(function () { return sttAsk('download', { model: { id: m.id, dtype: st.dtype, files: m.files } }); })
            .then(function () { return invoke('stt:log', { what: 'download', model: st.model }); }).then(function () { return sttWith(st); });
        }
        if (channel === 'stt:remove') {
          var key = a && st.models[a] ? a : st.model;
          return invoke('stt:may').then(function () { return sttAsk('remove', { model: st.models[key] }); })
            .then(function () { return invoke('stt:log', { what: 'remove', model: key }); }).then(function () { return sttWith(st); });
        }
        // stt:transcribe { consultation_id, samples, download } -> the text, kept with the consultation by the database worker
        var s = a && a.samples;
        if (!(s instanceof Float32Array) || s.length < 8000) throw asError('sttTooShort');
        if (s.length > 3 * 60 * 60 * 16000) throw asError('sttTooLong');
        var copy = new Float32Array(s);   // (its own buffer, handed over to the worker without copying again)
        return sttAsk('transcribe', { model: { id: st.id, dtype: st.dtype, files: st.files }, lang: st.lang, samples: copy, download: !!a.download }, [copy.buffer])
          .then(function (r) { return invoke('stt:save', { consultation_id: a.consultation_id, text: r.text, model: st.id, seconds: r.seconds, took_s: r.took_s }); });
      });
    }

    var electron = {
      contextBridge: { exposeInMainWorld: function (name, obj) { window[name] = obj; } },
      ipcRenderer: {
        invoke: function (channel) { return channel === 'contact:open' ? contact(arguments[1]) : STT[channel] ? sttChannel(channel, arguments[1]) : invoke.apply(null, arguments); },
        sendSync: function () { return electron.methods; },
        on: function (channel, cb) { (listeners[channel] = listeners[channel] || []).push(cb); },
        removeListener: function (channel, cb) { listeners[channel] = (listeners[channel] || []).filter(function (x) { return x !== cb; }); },
      },
      webFrame: { setZoomFactor: function (f) { document.documentElement.style.zoom = String(f); } },
      methods: [],
    };

    function start(methods, kept, hub) {
      electron.methods = methods;
      PRELOAD(function (name) { if (name === 'electron') return electron; throw new Error('not in the browser: ' + name); }, { platform: mac ? 'darwin' : 'web' });
      window.api.web = { kept: kept, hub: !!hub };
      window.api.webJoin = function (code) { return invoke('web:join', code); };
      window.api.webEnroll = function (a) { return invoke('web:enroll', a); };   // WEB-15: the doctor's login once, instead of a code
      document.documentElement.classList.add('web');
      // the program's screens, one after the other in their order (as the <script> tags of renderer/index.html)
      (function load(i) {
        if (i >= SCRIPTS.length) return;
        var s = document.createElement('script');
        s.src = SCRIPTS[i];
        s.onload = function () { load(i + 1); };
        s.onerror = function () { say('Could not load ' + SCRIPTS[i]); };
        document.body.appendChild(s);
      })(0);
    }
  }
})();
