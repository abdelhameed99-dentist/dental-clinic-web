// PH-04: the phone/tablet side of the sync. Works in a browser, in the Android app and in Node (the tests): it needs only WebCrypto and a
// function that makes HTTP requests. It never writes what it reads in the clear: the cache holds the pieces exactly as the computer made
// them (encrypted), and the readable data only lives in memory while the app is unlocked.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('../../../main/phone-sync/crypto'));
  else root.DCRMSync = factory(root.DCRMCrypto);
}(typeof self !== 'undefined' ? self : this, function (C) {
  const SUPPORTED_FORMAT = 1;       // a copy made with a newer format is refused (the app must be updated)
  const THUMB_PREFIX = 'thumb:';

  class SyncError extends Error {
    constructor(code, detail) { super(code); this.code = code; this.detail = detail || ''; }
  }

  // A "you are not let in" answer counts as "this phone was disconnected" (which erases the phone) only when it comes from the clinic's own
  // server, which always says why in its own words. Another device that happens to have the clinic Wi-Fi address on some other network
  // (a router page, a NAS) can answer 401 too: that is only a road that does not work here.
  function refusedByClinic(res) {
    if (res.status !== 401 && res.status !== 403) return false;
    try { const j = JSON.parse(new TextDecoder().decode(res.bytes)); return !!j && (j.error === 'unauthorized' || j.error === 'forbidden'); } catch { return false; }
  }

  // ---- HTTP: one request to one road. `http(url, { headers })` -> { status, bytes }; it throws when the network does not answer.
  async function fetchPiece(http, base, token, name, timeoutMs) {
    const res = await http(`${base}/o/${name}`, { headers: { Authorization: `Bearer ${token}` }, timeoutMs });
    if (res.status === 404) return null;
    if (refusedByClinic(res)) throw new SyncError('revoked');
    if (res.status === 429 || res.status >= 500) throw new SyncError('server', String(res.status));
    if (res.status !== 200) throw new SyncError('server', String(res.status));
    return res.bytes;
  }

  // The roads to try, in order. mode: 'auto' (Wi-Fi first, quickly, then the cloud), 'wifi' or 'cloud'.
  function roadsFor(pairing, mode) {
    const lan = (pairing.lans && pairing.lans.length ? pairing.lans : (pairing.lan ? [pairing.lan] : [])).map((base) => ({ kind: 'lan', base: base.replace(/\/+$/, '') }));
    const cloud = pairing.cloud ? [{ kind: 'cloud', base: pairing.cloud.replace(/\/+$/, '') }] : [];
    if (mode === 'wifi') return lan;
    if (mode === 'cloud') return cloud;
    return [...lan, ...cloud];
  }

  // Gets one piece from the first road that answers. Wi-Fi gets a short time in auto mode (it is simply not there when away from the clinic),
  // and once it has failed it is not tried again for a minute and a half (many pieces, such as the photos, would each wait for it), unless a new update starts.
  let lanDownAt = 0;
  async function fromRoads(http, roads, token, name, mode) {
    let lastErr = null, notHere = null;
    const skipLan = mode === 'auto' && Date.now() - lanDownAt < 90000 && roads.some((r) => r.kind !== 'lan');
    for (const r of skipLan ? roads.filter((x) => x.kind !== 'lan') : roads) {
      try {
        const bytes = await fetchPiece(http, r.base, token, name, r.kind === 'lan' && mode === 'auto' ? 3000 : 20000);
        if (r.kind === 'lan') lanDownAt = 0;
        if (bytes === null) { notHere = notHere || { bytes: null, road: r }; continue; }   // this road answered "not here" (PH-22): another road may have it
        return { bytes, road: r };
      } catch (e) {
        if (e instanceof SyncError && e.code === 'revoked') throw e;
        if (r.kind === 'lan' && mode === 'auto') lanDownAt = Date.now();
        lastErr = e;
      }
    }
    if (notHere) return notHere;   // every road that answered said "not here"
    throw lastErr instanceof SyncError ? lastErr : new SyncError(roads.length ? 'offline' : 'no_road');
  }

  // ---- reading the copy
  // cache: { get(key) -> Uint8Array|null, put(key, bytes), delete(key), keys() -> [key], getMeta(), setMeta(obj) }   (IndexedDB in the app, memory in tests)
  const cacheKey = (name, hash) => `${name}@${hash}`;

  async function openManifest(keys, bytes) {
    let manifest;
    try { manifest = await C.openJson(keys, 'manifest', bytes); } catch (e) { throw new SyncError('key'); }
    if (!manifest || typeof manifest.format !== 'number') throw new SyncError('damaged');
    if (manifest.format > SUPPORTED_FORMAT) throw new SyncError('format', String(manifest.format));
    return manifest;
  }

  async function runPool(items, limit, fn) {
    let i = 0; const out = new Array(items.length);
    await Promise.all(Array.from({ length: Math.min(limit, items.length) }, async () => { while (i < items.length) { const k = i++; out[k] = await fn(items[k], k); } }));
    return out;
  }

  // Brings the cache up to date with the computer's latest copy. Only pieces that changed are downloaded; the old complete copy stays usable
  // until the new one is complete (the manifest is the last thing that is replaced).
  async function pullSnapshot({ pairing, keys, cache, http, mode = 'auto', now = () => Date.now() }) {
    const roads = roadsFor(pairing, mode);
    lanDownAt = 0;   // a new update looks for the clinic Wi-Fi again
    const mName = await C.objectName(keys, 'manifest');
    const got = await fromRoads(http, roads, pairing.token, mName, mode);
    if (!got.bytes) throw new SyncError('empty');
    const manifest = await openManifest(keys, got.bytes);
    const meta = (await cache.getMeta()) || {};
    const stats = { downloaded: 0, kept: 0, bytes: 0, road: got.road.kind };
    const wanted = Object.entries(manifest.objects).map(([label, o]) => ({ label, name: o.name, hash: o.hash, key: cacheKey(o.name, o.hash) }));
    const have = new Set(await cache.keys());
    const todo = wanted.filter((w) => !have.has(w.key));
    stats.kept = wanted.length - todo.length;
    await runPool(todo, 4, async (w) => {
      const r = await fromRoads(http, [got.road, ...roads.filter((x) => x !== got.road)], pairing.token, w.name, mode);
      if (!r.bytes) throw new SyncError('damaged', w.label);
      let plain;
      try { plain = await C.open(keys, w.label, r.bytes); } catch { throw new SyncError('tampered', w.label); }
      if ((await C.sha256Hex(plain)) !== w.hash) throw new SyncError('tampered', w.label);
      await cache.put(w.key, r.bytes);
      stats.downloaded++; stats.bytes += r.bytes.length;
    });
    // all pieces are here: switch to the new copy
    await cache.put('manifest', got.bytes);
    const synced_at = new Date(now()).toISOString();
    await cache.setMeta({ ...meta, snapshot_id: manifest.snapshot_id, generated_at: manifest.generated_at, valid_days: manifest.valid_days, synced_at, counts: manifest.counts, wanted: wanted.map((w) => w.key) });
    // forget what the new copy does not use any more (an old version of a piece, a deleted patient's shard, photos that are gone)
    const keep = new Set(['manifest', ...wanted.map((w) => w.key)]);
    const shardsPhotos = await photoNames(keys, cache, manifest);
    for (const k of await cache.keys()) {
      if (keep.has(k)) continue;
      if (k.startsWith(THUMB_PREFIX) && shardsPhotos.has(k.slice(THUMB_PREFIX.length))) continue;
      if (k.startsWith('out:')) continue; // photos waiting to be sent to the computer
      await cache.delete(k);
    }
    return { manifest, stats, synced_at };
  }

  // names of the thumbnails the copy knows (so unknown ones in the cache can be dropped)
  async function photoNames(keys, cache, manifest) {
    const out = new Set();
    for (const [label, o] of Object.entries(manifest.objects)) {
      if (!label.startsWith('shard:')) continue;
      const bytes = await cache.get(cacheKey(o.name, o.hash)); if (!bytes) continue;
      const shard = await C.openJson(keys, label, bytes);
      for (const b of Object.values(shard)) for (const ph of b.photos || []) if (ph.thumb) out.add(await C.objectName(keys, `photo:${ph.id}`));
    }
    return out;
  }

  // ---- the data, decrypted on demand (memory only)
  async function openCopy({ keys, cache }) {
    const mBytes = await cache.get('manifest');
    if (!mBytes) return null;
    const manifest = await openManifest(keys, mBytes);
    const memo = new Map();
    const read = async (label) => {
      if (memo.has(label)) return memo.get(label);
      const o = manifest.objects[label];
      if (!o) return null;
      const bytes = await cache.get(cacheKey(o.name, o.hash));
      if (!bytes) throw new SyncError('damaged', label);
      const v = await C.openJson(keys, label, bytes);
      memo.set(label, v);
      return v;
    };
    return {
      manifest,
      index: () => read('index'), agenda: () => read('agenda'), clinic: () => read('clinic'),
      // everything the copy holds for one patient (patient, treatments, diagnoses, payments, lab orders, appointments, calls, photos, medical)
      async patient(id) { const shard = await read(`shard:${Math.floor(id / 100)}`); return (shard && shard[id]) || null; },
    };
  }

  // A photo thumbnail: from the cache, else from a road (and cached). null when the computer did not send one.
  async function getThumb({ keys, cache, http, pairing, mode, photoId }) {
    const name = await C.objectName(keys, `photo:${photoId}`);
    const k = THUMB_PREFIX + name;
    let bytes = await cache.get(k);
    if (!bytes) {
      const r = await fromRoads(http, roadsFor(pairing, mode), pairing.token, name, mode);
      if (!r.bytes) return null;
      bytes = r.bytes; await cache.put(k, bytes);
    }
    try { return await C.open(keys, `photo:${photoId}`, bytes); } catch { await cache.delete(k); throw new SyncError('tampered', `photo:${photoId}`); }
  }

  // Is the data still allowed to be shown? (the computer says for how many days; counted from the last successful sync)
  function expiry(meta, now = Date.now()) {
    if (!meta || !meta.synced_at) return { expired: true, daysLeft: 0 };
    const days = Number(meta.valid_days) || 14, ageDays = (now - new Date(meta.synced_at).getTime()) / 86400000;
    return { expired: ageDays > days || ageDays < -1, daysLeft: Math.max(0, Math.ceil(days - ageDays)) };
  }

  // A photo (already resized by the phone) sealed for the computer's inbox.  label "photo-in" ties it to its purpose.
  async function sealInbox(keys, record, jpegBytes) {
    const header = new TextEncoder().encode(JSON.stringify(record));
    const out = new Uint8Array(4 + header.length + jpegBytes.length);
    new DataView(out.buffer).setUint32(0, header.length);
    out.set(header, 4); out.set(jpegBytes, 4 + header.length);
    return C.seal(keys, 'photo-in', out);
  }
  // PH-17: something the phone asks the computer to do (a visit marked arrived, a payment, a visit booked), sealed for its inbox
  const sealAction = (keys, record) => C.sealJson(keys, 'act-in', record);
  // what the phone said about a photo it is sending (without the picture): patient, tooth, type ...
  async function openInboxRecord(keys, sealed) {
    const plain = await C.open(keys, 'photo-in', sealed);
    const n = new DataView(plain.buffer, plain.byteOffset, plain.byteLength).getUint32(0);
    return JSON.parse(new TextDecoder().decode(plain.subarray(4, 4 + n)));
  }
  async function putInbox({ http, roads, token, mode = 'auto', name, bytes }) {
    let lastErr = null;
    // PH-16: a clinic Wi-Fi that did not answer a moment ago is not waited for again (the photo goes by the internet at once)
    const skipLan = mode === 'auto' && Date.now() - lanDownAt < 90000 && roads.some((r) => r.kind !== 'lan');
    for (const r of skipLan ? roads.filter((x) => x.kind !== 'lan') : roads) {
      try {
        const res = await http(`${r.base}/o/${name}`, { method: 'PUT', headers: { Authorization: `Bearer ${token}` }, body: bytes, timeoutMs: r.kind === 'lan' && mode === 'auto' ? 5000 : 60000 });
        if (r.kind === 'lan' && (res.status === 0 || res.status >= 500)) lanDownAt = Date.now(); else if (r.kind === 'lan') lanDownAt = 0; // (away from the clinic the Wi-Fi address does not answer: go on to the cloud)
        if (res.status === 200) return r.kind;
        if (refusedByClinic(res)) throw new SyncError('revoked');
        if (res.status === 422) { let why = ''; try { why = JSON.parse(new TextDecoder().decode(res.bytes)).error || ''; } catch { /* no reason given */ } throw new SyncError('refused', why === 'refused' ? '' : why); }
        if (res.status === 413) throw new SyncError('too_large');
        lastErr = new SyncError('server', String(res.status));
      } catch (e) { if (e instanceof SyncError && ['revoked', 'refused', 'too_large'].includes(e.code)) throw e; if (r.kind === 'lan' && mode === 'auto') lanDownAt = Date.now(); lastErr = e; }
    }
    throw lastErr instanceof SyncError ? lastErr : new SyncError(roads.length ? 'offline' : 'no_road');
  }

  // ---- SYNC-01: signing in with a login name and a password (no pairing code). Asks the clinic's server for the salt of the account, shows the proof
  // made from the password, and opens the sealed record it gets back: the pairing the phone then goes on with exactly as after scanning a code.
  // Throws a SyncError: 'bad_login' (name or password not right: the two are never told apart), 'login_locked' (detail = seconds to wait), 'offline',
  // 'server'. The password is never sent: only the proof, which the server can check but cannot turn back into the password.
  // the names the sign-in screen lets somebody choose from: [{ id, name, role }] (the display name and the role only; `id` is what `login` needs)
  async function loginNames({ server, http }) {
    const base = String(server || '').trim().replace(/\/+$/, '');
    if (!/^https?:\/\/[^\s/]+$/.test(base)) throw new SyncError('no_server');
    let res; try { res = await http(`${base}/logins`, { timeoutMs: 20000 }); } catch { throw new SyncError('offline'); }
    if (res.status !== 200) throw new SyncError('server', String(res.status));
    let j; try { j = JSON.parse(new TextDecoder().decode(res.bytes)); } catch { throw new SyncError('server', 'names'); }
    return (Array.isArray(j && j.names) ? j.names : []).filter((x) => x && /^[0-9a-f]{40}$/.test(x.id) && typeof x.name === 'string' && x.name.trim() && x.name.length <= 60 && (x.role === 'doctor' || x.role === 'assistant')).slice(0, 50);
  }

  // `lookup` is the id from loginNames (a person chooses a name from the list); a typed `username` still works (the tests and the code path of older clinics)
  async function login({ server, username, lookup: picked, password, http }) {
    const base = String(server || '').trim().replace(/\/+$/, '');
    if (!/^https?:\/\/[^\s/]+$/.test(base)) throw new SyncError('no_server');
    const name = String(username || '').trim();
    if ((!name && !picked) || !password) throw new SyncError('bad_login');
    const lookup = picked && /^[0-9a-f]{40}$/.test(picked) ? picked : await C.loginLookup(name);
    const ask = async (url, init) => { try { return await http(url, { timeoutMs: 20000, ...init }); } catch { throw new SyncError('offline'); } };
    const jsonOf = (res) => { try { return JSON.parse(new TextDecoder().decode(res.bytes)); } catch { return {}; } };
    const first = await ask(`${base}/login/${lookup}`);
    if (first.status !== 200) throw new SyncError('server', String(first.status));
    const { salt, iter } = jsonOf(first);
    if (typeof salt !== 'string' || !Number.isInteger(iter) || iter < 100000 || iter > 2000000) throw new SyncError('server', 'salt');
    const k = await C.loginKeys(password, C.fromB64url(salt), iter);
    const res = await ask(`${base}/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ lookup, proof: k.proof }) });
    if (res.status === 429) throw new SyncError('login_locked', String(jsonOf(res).retry_after || 60));
    if (res.status === 401) throw new SyncError('bad_login');
    if (res.status !== 200) throw new SyncError('server', String(res.status));
    const record = jsonOf(res).record;
    if (!record || record.v !== 1 || typeof record.env !== 'string') throw new SyncError('server', 'record');
    let payload;
    try { payload = record.salt === salt ? await C.openJson(k.wrap, 'login-env', C.fromB64url(record.env)) : await C.openLoginRecord(record, password); } catch { payload = null; }
    if (!payload || !payload.k || !payload.t || !payload.d) throw new SyncError('bad_login');
    const pairing = C.pairingOfPayload(payload);
    if (!pairing.cloud) pairing.cloud = base;   // (the record is for the internet road: the server that answered is the cloud)
    return pairing;
  }

  // a cache in memory (tests, and the fallback when the browser gives no storage)
  function memoryCache() {
    const m = new Map(); let meta = null;
    return { async get(k) { return m.get(k) || null; }, async put(k, b) { m.set(k, new Uint8Array(b)); }, async delete(k) { m.delete(k); }, async keys() { return [...m.keys()]; }, async getMeta() { return meta; }, async setMeta(v) { meta = v; }, async clear() { m.clear(); meta = null; } };
  }

  return { SUPPORTED_FORMAT, SyncError, roadsFor, fromRoads, pullSnapshot, openCopy, getThumb, expiry, sealInbox, sealAction, openInboxRecord, putInbox, login, loginNames, memoryCache, cacheKey };
}));
