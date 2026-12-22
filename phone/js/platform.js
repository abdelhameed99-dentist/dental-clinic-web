'use strict';
// PH-04: what the phone has to do with the device itself: keep the cache and settings (IndexedDB), make requests, read a QR code with the camera.
// The same code runs in the Android app and in the web app (iPhone/iPad); nothing here is Android-only.

const Platform = (() => {
  // ---- storage: IndexedDB with two stores, 'kv' (small settings and the locked vault) and 'objects' (the encrypted pieces)
  let dbp = null;
  function openDb() {
    if (dbp) return dbp;
    dbp = new Promise((resolve, reject) => {
      if (typeof indexedDB === 'undefined') return reject(new Error('no storage'));
      const r = indexedDB.open('dcrm-phone', 1);
      r.onupgradeneeded = () => { r.result.createObjectStore('kv'); r.result.createObjectStore('objects'); };
      r.onsuccess = () => resolve(r.result);
      r.onerror = () => reject(r.error || new Error('no storage'));
      r.onblocked = () => reject(new Error('no storage'));
    });
    return dbp;
  }
  const tx = async (store, mode, fn) => {
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const t = db.transaction(store, mode), s = t.objectStore(store);
      let out;
      Promise.resolve(fn(s)).then((v) => { out = v; }, reject);
      t.oncomplete = () => resolve(out); t.onerror = () => reject(t.error); t.onabort = () => reject(t.error);
    });
  };
  const req = (r) => new Promise((resolve, reject) => { r.onsuccess = () => resolve(r.result); r.onerror = () => reject(r.error); });

  const kv = {
    get: (k) => tx('kv', 'readonly', (s) => req(s.get(k))).then((v) => (v === undefined ? null : v)),
    set: (k, v) => tx('kv', 'readwrite', (s) => req(s.put(v, k))),
    del: (k) => tx('kv', 'readwrite', (s) => req(s.delete(k))),
  };
  // the cache the sync client wants (see sync-client.js)
  const cache = {
    get: (k) => tx('objects', 'readonly', (s) => req(s.get(k))).then((v) => (v ? new Uint8Array(v) : null)),
    put: (k, b) => tx('objects', 'readwrite', (s) => req(s.put(new Uint8Array(b), k))),
    delete: (k) => tx('objects', 'readwrite', (s) => req(s.delete(k))),
    keys: () => tx('objects', 'readonly', (s) => req(s.getAllKeys())),
    getMeta: () => kv.get('meta'),
    setMeta: (v) => kv.set('meta', v),
    clear: async () => { await tx('objects', 'readwrite', (s) => req(s.clear())); await kv.del('meta'); },
  };
  // everything the app keeps: used by "Disconnect and erase"
  async function eraseAll() {
    await tx('objects', 'readwrite', (s) => req(s.clear()));
    await tx('kv', 'readwrite', (s) => req(s.clear()));
    try { const lang = localStorage.getItem('lang'), server = localStorage.getItem('server'); localStorage.clear(); if (lang) localStorage.setItem('lang', lang); if (server) localStorage.setItem('server', server); } catch { /* none */ }
  }
  async function storageWorks() { try { await kv.set('probe', 1); await kv.del('probe'); return true; } catch { return false; } }

  // ---- requests. One function for every road: { status, bytes }. A network failure throws.
  async function http(url, { method = 'GET', headers = {}, body, timeoutMs = 20000 } = {}) {
    const ctl = new AbortController(); const timer = setTimeout(() => ctl.abort(), timeoutMs);
    try {
      const res = await fetch(url, { method, headers, body, signal: ctl.signal, cache: 'no-store', credentials: 'omit' });
      return { status: res.status, bytes: new Uint8Array(await res.arrayBuffer()) };
    } finally { clearTimeout(timer); }
  }

  // ---- the QR code: the camera is read frame by frame and each frame is looked at by jsQR
  async function scanQR(video, canvas, onFrame) {
    const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false });
    video.srcObject = stream; video.setAttribute('playsinline', ''); await video.play();
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    let stopped = false;
    const stop = () => { stopped = true; stream.getTracks().forEach((t) => t.stop()); video.srcObject = null; };
    const tick = () => {
      if (stopped) return;
      if (video.readyState >= 2 && video.videoWidth) {
        const w = Math.min(video.videoWidth, 640), h = Math.round(video.videoHeight * (w / video.videoWidth));
        canvas.width = w; canvas.height = h; ctx.drawImage(video, 0, 0, w, h);
        const img = ctx.getImageData(0, 0, w, h);
        const code = jsQR(img.data, w, h, { inversionAttempts: 'attemptBoth' });
        if (code && code.data && onFrame(code.data)) return stop();
      }
      setTimeout(() => requestAnimationFrame(tick), 120);
    };
    tick();
    return stop;
  }

  // ---- PH-06: the web app (iPhone/iPad, installed from Safari with "Add to Home Screen", or any browser)
  // `secure`: the page came over https (the clinic's own server). Such a page may not call a plain-http address, so the clinic Wi-Fi road
  // cannot be used there: the app then uses the internet road only. The Android app is not a web page of this kind (its address is http).
  const secure = typeof location !== 'undefined' && location.protocol === 'https:';
  const ua = typeof navigator !== 'undefined' ? navigator : {};
  const ios = /iPad|iPhone|iPod/.test(ua.userAgent || '') || (ua.platform === 'MacIntel' && ua.maxTouchPoints > 1);   // an iPad asks for the "desktop" page
  const standalone = () => { try { return ua.standalone === true || window.matchMedia('(display-mode: standalone)').matches; } catch { return false; } };
  const effectiveMode = (mode) => (secure ? 'cloud' : mode);
  // SYNC-01: where "Sign in" goes. The web app is served by the clinic's own server, so it is that page's own address; the Android app has no
  // address of its own and uses this clinic's server (the same one the computer offers by default). A different one can be typed on the sign-in
  // screen (it is only an address, not a secret, so it survives "Sign out").
  const CLINIC_SERVER = 'https://dental-crm-sync.dental-crm-8gywav.workers.dev';
  const defaultServer = () => (secure ? location.origin : CLINIC_SERVER);
  const serverNow = () => { try { return localStorage.getItem('server') || defaultServer(); } catch { return defaultServer(); } };
  const saveServer = (v) => { try { if (v && v !== defaultServer()) localStorage.setItem('server', v); else localStorage.removeItem('server'); } catch { /* none */ } };
  // keeps the app's own files for offline use; asks the browser not to throw the stored copy away; tells when a new version took over
  async function startWebApp(onUpdated) {
    if (!secure || !('serviceWorker' in navigator)) return false;
    try {
      const had = !!navigator.serviceWorker.controller;
      navigator.serviceWorker.addEventListener('controllerchange', () => { if (had && onUpdated) onUpdated(); });
      await navigator.serviceWorker.register('sw.js', { scope: './' });
    } catch { return false; }
    try { if (navigator.storage && navigator.storage.persist) await navigator.storage.persist(); } catch { /* the browser decides */ }
    return true;
  }

  return { kv, cache, eraseAll, storageWorks, http, scanQR, secure, ios, standalone, effectiveMode, startWebApp, defaultServer, serverNow, saveServer };
})();
