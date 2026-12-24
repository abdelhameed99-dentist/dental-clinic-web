// WEB-16: which version of the program this device opens. It runs before web/boot.js (which starts the database), so nothing opens
// that is not used. Phones go to the light version (the phone app), computers keep the full program, as before. An iPad (or another
// tablet) asks once: "Advanced" (the full computer program, recommended) or "Light" (the phone app); the choice is kept in this browser
// and can be changed from inside both versions (the full program: Settings › Appearance; the phone app: its own settings).
//   ?version=advanced | ?version=light   keeps that choice on a tablet (the phone app's button comes back with ?version=advanced)
//   ?computer                            keeps the full program on any device (WEB-10, as before)
(function (root) {
  'use strict';
  // where the light version lives: the phone app straight from the clinic's Google Sheet, on this same site (WEB-15: the doctor signs in once
  // on each new device). The clinic server's copy (Cloudflare /app/) stays for the phones already connected to it.
  var LIGHT_APP = 'phone/';
  var KEY = 'dcrm-ipad-version', COMPUTER = 'dcrm-computer';

  // 'phone' | 'tablet' | 'computer'. Safari on an iPad says it is a Mac ("Macintosh"): a Mac has no touch screen, so touch tells them apart.
  // Windows computers with a touch screen say "Windows", so they stay computers.
  function kind(nav) {
    var ua = String((nav && nav.userAgent) || ''), touch = Number((nav && nav.maxTouchPoints) || 0);
    if (/Android.+Mobile|iPhone|iPod|Windows Phone/i.test(ua)) return 'phone';
    if (/iPad/.test(ua) || (/Macintosh/.test(ua) && touch > 1) || (/Android/i.test(ua) && !/Mobile/i.test(ua))) return 'tablet';
    return 'computer';
  }

  // what to do: { go: url } | { ask: true } | { stay: true }. store: { get(k), set(k, v) } (localStorage; may throw in a private window)
  function decide(nav, search, store) {
    var get = function (k) { try { return store.get(k); } catch (e) { return null; } };
    var set = function (k, v) { try { store.set(k, v); } catch (e) { /* private window: asked again next time */ } };
    var q = /[?&]version=(advanced|light)\b/.exec(String(search || ''));
    var computer = /[?&]computer\b/.test(String(search || ''));
    if (computer) set(COMPUTER, '1');
    var k = kind(nav);
    if (k === 'computer') return { stay: true };
    if (k === 'phone') return get(COMPUTER) === '1' ? { stay: true } : { go: LIGHT_APP };
    // a tablet: its own choice first (an old "?computer" counts as Advanced until a choice is made)
    if (computer && !q) q = [null, 'advanced'];   // "?computer" on a tablet is the Advanced version
    if (q) set(KEY, q[1]);
    var v = q ? q[1] : get(KEY);
    if (v === 'advanced') return { stay: true };
    if (v === 'light') return { go: LIGHT_APP };
    if (get(COMPUTER) === '1') return { stay: true };
    return { ask: true };
  }

  var WORDS = {
    en: { title: 'How do you want to use the clinic program on {device}?', ipad: 'this iPad', tablet: 'this tablet', adv: 'Advanced', advHint: 'The full computer program: every page and the big tooth chart.', rec: 'Recommended',
      light: 'Light', lightHint: 'The simple phone version: today\'s visits, patients, booking and payments.', later: 'You can change this later: Settings › Appearance (Advanced) or the phone app\'s settings (Light).', other: 'العربية' },
    ar: { title: 'كيف تريد استخدام برنامج العيادة على {device}؟', ipad: 'هذا الآيباد', tablet: 'هذا الجهاز اللوحي', adv: 'النسخة الكاملة', advHint: 'برنامج الكمبيوتر كله: كل الصفحات ورسم الأسنان الكبير.', rec: 'موصى بها',
      light: 'النسخة الخفيفة', lightHint: 'نسخة الهاتف البسيطة: مواعيد اليوم والمرضى والحجز والتحصيل.', later: 'يمكنك تغيير ذلك لاحقاً: الإعدادات › الشكل (في الكاملة) أو إعدادات تطبيق الهاتف (في الخفيفة).', other: 'English' },
  };

  // the one-time question, drawn before the program starts; pick(choice) is called with 'advanced' or 'light'
  function ask(doc, lang, pick) {
    var box = doc.createElement('div');
    box.id = 'deviceChoice';
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-modal', 'true');
    var style = doc.createElement('style');
    style.textContent = '#deviceChoice{position:fixed;inset:0;z-index:99999;display:flex;align-items:center;justify-content:center;padding:24px;background:#f5f7fb;font:16px/1.45 -apple-system,system-ui,"Segoe UI",Tahoma,sans-serif;color:#0f172a;overflow:auto}' +
      '#deviceChoice .dc-in{width:100%;max-width:640px}#deviceChoice h1{font-size:26px;margin:0 0 20px;text-align:center}' +
      '#deviceChoice .dc-opt{display:block;width:100%;text-align:start;margin:0 0 14px;padding:20px 22px;min-height:96px;border-radius:16px;border:2px solid #cbd5e1;background:#fff;font:inherit;color:inherit;cursor:pointer;touch-action:manipulation}' +
      '#deviceChoice .dc-opt.dc-adv{border-color:#2563eb;box-shadow:0 6px 20px rgba(37,99,235,.18)}#deviceChoice .dc-opt b{font-size:21px}#deviceChoice .dc-opt span{display:block;color:#475569;margin-top:4px}' +
      '#deviceChoice .dc-rec{display:inline-block!important;margin:0 8px!important;padding:2px 10px;border-radius:99px;background:#2563eb;color:#fff!important;font-size:13px;vertical-align:middle}' +
      '#deviceChoice .dc-later{color:#64748b;font-size:14px;text-align:center;margin:8px 0 16px}#deviceChoice .dc-lang{display:block;margin:0 auto;min-height:44px;padding:8px 18px;border-radius:10px;border:1px solid #cbd5e1;background:#fff;font:inherit;color:#2563eb;cursor:pointer}';
    function draw() {
      var w = WORDS[lang] || WORDS.en;
      // an Android tablet is not an iPad (Safari on an iPad says "Macintosh")
      var title = w.title.replace('{device}', /iPad|Macintosh/.test(String((root.navigator || {}).userAgent || '')) ? w.ipad : w.tablet);
      box.setAttribute('dir', lang === 'ar' ? 'rtl' : 'ltr');
      box.setAttribute('lang', lang);
      box.setAttribute('aria-label', title);
      box.innerHTML = '';
      var inner = doc.createElement('div'); inner.className = 'dc-in';
      var h = doc.createElement('h1'); h.textContent = title; inner.appendChild(h);
      [['advanced', 'dc-adv', w.adv, w.advHint, w.rec], ['light', 'dc-light', w.light, w.lightHint, '']].forEach(function (o) {
        var b = doc.createElement('button');
        b.type = 'button'; b.className = 'dc-opt ' + o[1]; b.setAttribute('data-choice', o[0]);
        var t = doc.createElement('b'); t.textContent = o[2]; b.appendChild(t);
        if (o[4]) { var r = doc.createElement('span'); r.className = 'dc-rec'; r.textContent = o[4]; b.appendChild(r); }
        var s = doc.createElement('span'); s.textContent = o[3]; b.appendChild(s);
        b.addEventListener('click', function () { box.remove(); style.remove(); pick(o[0]); });
        inner.appendChild(b);
      });
      var p = doc.createElement('p'); p.className = 'dc-later'; p.textContent = w.later; inner.appendChild(p);
      var l = doc.createElement('button'); l.type = 'button'; l.className = 'dc-lang'; l.textContent = w.other;
      l.addEventListener('click', function () { lang = lang === 'ar' ? 'en' : 'ar'; try { root.localStorage.setItem('lang', lang); } catch (e) { /* private window */ } draw(); });
      inner.appendChild(l);
      box.appendChild(inner);
      var first = box.querySelector('.dc-adv'); if (first) first.focus();
    }
    doc.head.appendChild(style);
    draw();
    doc.body.appendChild(box);
  }

  var store = { get: function (k) { return root.localStorage.getItem(k); }, set: function (k, v) { root.localStorage.setItem(k, v); } };

  // the page: go, ask, or start the program (start = what web/boot.js does)
  function route(start) {
    var d = decide(root.navigator, root.location.search, store);
    if (d.go) { root.location.replace(d.go); return; }
    if (d.stay) { start(); return; }
    var lang = null; try { lang = root.localStorage.getItem('lang'); } catch (e) { /* private window */ }
    if (lang !== 'ar' && lang !== 'en') lang = /^ar/i.test(root.navigator.language || '') ? 'ar' : 'en';
    ask(root.document, lang, function (choice) {
      try { store.set(KEY, choice); } catch (e) { /* private window: asked again next time */ }
      if (choice === 'light') root.location.replace(LIGHT_APP); else start();
    });
  }

  // from inside the full program (Settings › Appearance): this tablet uses the light version from now on
  function useLight() { try { store.set(KEY, 'light'); } catch (e) { /* private window */ } root.location.replace(LIGHT_APP); }

  var api = { kind: kind, decide: decide, LIGHT_APP: LIGHT_APP, KEY: KEY, ask: ask };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else {
    api.route = route; api.useLight = useLight;
    api.isTablet = function () { return kind(root.navigator) === 'tablet'; };
    root.DCRM_DEVICE = api;
  }
})(typeof window !== 'undefined' ? window : globalThis);
