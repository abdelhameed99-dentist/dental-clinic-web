// WEB-21: an open page (computer, iPad or phone) learns that a new version of the website was published, and takes it without anyone
// knowing a trick. The page knows its own version (<meta name="dcrm-version">, written by desktop-web/build.js); version.json at the site's
// root says the newest one. It is asked every 10 minutes, when the page comes back to the screen and when the internet comes back.
// When they differ:
//   - the page is in the background (another tab, the phone locked) and nothing is open or typed: it reloads by itself, so the person
//     comes back to the new version;
//   - otherwise one line shows, "A new version is ready", with an Update button. Update never reloads over work: while a window, a sheet,
//     the diagnosis round or a recording is open, or something is typed and not saved, the line says to finish that first.
// A reload never loses what waits to sync: it is kept in the browser's database until it is sent. Every file of a page is asked for with
// the page's version (?v=), so a page never runs with old and new files mixed (sw.js keeps each version's files apart).
(function () {
  'use strict';
  if (window.DCRM_UPDATE) return;
  var meta = document.querySelector('meta[name="dcrm-version"]');
  var mine = meta && meta.getAttribute('content');
  var base = (meta && meta.getAttribute('data-root')) || './';
  if (!mine || mine.indexOf('__') === 0) return;   // not built (the source page): nothing to compare

  // live microphone or camera streams (a consultation being recorded, a QR scan): never reloaded over
  var live = [];
  try {
    var md = navigator.mediaDevices;
    if (md && md.getUserMedia) {
      var gum = md.getUserMedia.bind(md);
      md.getUserMedia = function (c) { return gum(c).then(function (s) { live.push(s); return s; }); };
    }
  } catch (e) { /* the page still works */ }
  function recording() {
    live = live.filter(function (s) { return s.getTracks().some(function (t) { return t.readyState === 'live'; }); });
    return live.length > 0;
  }
  function typed() {
    var f = document.querySelectorAll('input, textarea, select');
    for (var i = 0; i < f.length; i++) {
      var el = f[i];
      if (el.disabled || el.readOnly || !el.offsetParent) continue;
      if (el.tagName === 'SELECT') { for (var j = 0; j < el.options.length; j++) if (el.options[j].selected !== el.options[j].defaultSelected) return true; continue; }
      var ty = (el.type || '').toLowerCase();
      if (ty === 'checkbox' || ty === 'radio') { if (el.checked !== el.defaultChecked) return true; continue; }
      if (ty === 'button' || ty === 'submit' || ty === 'hidden' || ty === 'file' || ty === 'range' || ty === 'color') continue;
      if (ty === 'search' || el.getAttribute('role') === 'searchbox' || el.hasAttribute('data-no-keep')) continue;   // a search box holds no work
      if (el.value !== el.defaultValue) return true;
    }
    return !!document.querySelector('[contenteditable="true"]:not(:empty)');
  }
  // a window (computer), a sheet (phone) or the diagnosis round is open
  function open() { return !!document.querySelector('.modal-back, .sheet, .dxr'); }
  function busy() { return open() || typed() || recording(); }

  function ar() { var d = document.documentElement; return (d.lang || '').indexOf('ar') === 0 || d.dir === 'rtl'; }
  var T = {
    ready: ['A new version is ready.', 'توجد نسخة جديدة من البرنامج.'],
    update: ['Update', 'حدّث'],
    finish: ['Finish or close what is open first, then press Update.', 'أنهِ أو أغلق ما هو مفتوح أولًا، ثم اضغط «حدّث».'],
  };
  function say(k) { return T[k][ar() ? 1 : 0]; }

  var bar = null, ready = false;
  function show(note) {
    if (!bar) {
      bar = document.createElement('div');
      bar.id = 'dcrmUpdate';
      bar.setAttribute('role', 'status');
      bar.style.cssText = 'position:fixed;inset-inline:0;bottom:calc(12px + env(safe-area-inset-bottom));margin:0 auto;width:max-content;max-width:calc(100% - 24px);z-index:2147483000;display:flex;gap:12px;align-items:center;padding:10px 14px;border-radius:14px;background:#1e293b;color:#fff;font:600 14px/1.35 system-ui,-apple-system,"Segoe UI",Tahoma,sans-serif;box-shadow:0 8px 30px rgba(0,0,0,.25)';
      bar.innerHTML = '<span data-t></span><button type="button" data-go style="border:0;border-radius:10px;padding:7px 14px;background:#2563eb;color:#fff;font:inherit;cursor:pointer"></button>';
      bar.querySelector('[data-go]').addEventListener('click', function () { if (busy()) show('finish'); else go(); });
      document.body.appendChild(bar);
    }
    bar.dir = ar() ? 'rtl' : 'ltr';
    bar.querySelector('[data-t]').textContent = say(note || 'ready');
    bar.querySelector('[data-go]').textContent = say('update');
    bar.hidden = false;
  }
  function go() { try { location.reload(); } catch (e) { /* none */ } }

  function decide() {
    if (!ready) return;
    if (document.hidden && !busy()) return go();   // in the background with nothing open: it just comes back new
    show();
  }
  var asking = false;
  function check() {
    if (asking || ready || !navigator.onLine) return;
    asking = true;
    fetch(base + 'version.json?t=' + Date.now(), { cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; }).then(function (j) {
      asking = false;
      if (j && j.v && j.v !== mine) {
        ready = true;
        try { navigator.serviceWorker && navigator.serviceWorker.getRegistration().then(function (reg) { if (reg) reg.update(); }); } catch (e) { /* none */ }
        decide();
      }
    }, function () { asking = false; });
  }
  document.addEventListener('visibilitychange', function () { if (ready) decide(); else if (!document.hidden) check(); });
  window.addEventListener('online', check);
  setInterval(function () { if (ready) decide(); else check(); }, 10 * 60 * 1000);
  setTimeout(check, 5000);
  window.DCRM_UPDATE = { check: check, busy: busy, version: mine, state: function () { return { ready: ready, shown: !!(bar && !bar.hidden) }; } };
})();
