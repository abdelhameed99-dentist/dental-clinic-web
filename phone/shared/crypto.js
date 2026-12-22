// PH-01: the encryption of everything the phone sees. One file used by the desktop app (Node) and by the phone app (browser):
// it only needs WebCrypto. Not related to backup-crypto.js on purpose: a phone that holds this key must never be able to open a backup.
//
// Every object is  "DCRMSY01" + iv(12) + AES-256-GCM(ciphertext + tag).  The label of the object ("manifest", "shard:3" ...) is
// authenticated too, so an object cannot be swapped for another one. Object names on the server are an HMAC of the label:
// the server learns nothing about what it stores.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('crypto').webcrypto);
  else root.DCRMCrypto = factory(root.crypto);
}(typeof self !== 'undefined' ? self : this, function (webcrypto) {
  const subtle = webcrypto.subtle;
  const MAGIC = 'DCRMSY01';
  const enc = new TextEncoder(), dec = new TextDecoder();
  const magicBytes = enc.encode(MAGIC);

  const toBytes = (x) => (x instanceof Uint8Array ? x : new Uint8Array(x));
  const hex = (u8) => Array.from(toBytes(u8), (b) => b.toString(16).padStart(2, '0')).join('');
  const b64url = (u8) => {
    let s = ''; toBytes(u8).forEach((b) => { s += String.fromCharCode(b); });
    return (typeof btoa === 'function' ? btoa(s) : Buffer.from(s, 'latin1').toString('base64')).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  };
  const fromB64url = (str) => {
    const b = String(str).replace(/-/g, '+').replace(/_/g, '/'); const pad = b + '='.repeat((4 - (b.length % 4)) % 4);
    const bin = typeof atob === 'function' ? atob(pad) : Buffer.from(pad, 'base64').toString('latin1');
    return Uint8Array.from(bin, (c) => c.charCodeAt(0));
  };

  // the secret shared by the computer and the paired phones: 32 random bytes
  const newSyncKey = () => webcrypto.getRandomValues(new Uint8Array(32));
  const randomToken = () => b64url(webcrypto.getRandomValues(new Uint8Array(24)));

  // two keys from the secret: one encrypts, one makes the object names
  async function deriveKeys(syncKey) {
    const base = await subtle.importKey('raw', toBytes(syncKey), 'HKDF', false, ['deriveKey']);
    const salt = enc.encode('dental-crm-phone-sync-v1');
    const aes = await subtle.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt, info: enc.encode('encrypt') }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
    const mac = await subtle.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt, info: enc.encode('names') }, base, { name: 'HMAC', hash: 'SHA-256', length: 256 }, false, ['sign']);
    return { aes, mac };
  }

  // the name an object has on the server: 40 hex characters that say nothing about the label
  async function objectName(keys, label) {
    return hex(await subtle.sign('HMAC', keys.mac, enc.encode(`name:${label}`))).slice(0, 40);
  }

  async function seal(keys, label, bytes) {
    const iv = webcrypto.getRandomValues(new Uint8Array(12));
    const aad = enc.encode(`${MAGIC}|${label}`);
    const ct = new Uint8Array(await subtle.encrypt({ name: 'AES-GCM', iv, additionalData: aad }, keys.aes, toBytes(bytes)));
    const out = new Uint8Array(magicBytes.length + 12 + ct.length);
    out.set(magicBytes, 0); out.set(iv, magicBytes.length); out.set(ct, magicBytes.length + 12);
    return out;
  }

  async function open(keys, label, blob) {
    const b = toBytes(blob);
    if (b.length < magicBytes.length + 12 + 16 || dec.decode(b.subarray(0, magicBytes.length)) !== MAGIC) throw new Error('Not a phone sync object');
    const iv = b.subarray(magicBytes.length, magicBytes.length + 12);
    try {
      return new Uint8Array(await subtle.decrypt({ name: 'AES-GCM', iv, additionalData: enc.encode(`${MAGIC}|${label}`) }, keys.aes, b.subarray(magicBytes.length + 12)));
    } catch { throw new Error('Wrong key or damaged data'); }
  }

  const sealJson = (keys, label, value) => seal(keys, label, enc.encode(JSON.stringify(value)));
  const openJson = async (keys, label, blob) => JSON.parse(dec.decode(await open(keys, label, blob)));

  async function sha256Hex(bytes) { return hex(await subtle.digest('SHA-256', typeof bytes === 'string' ? enc.encode(bytes) : toBytes(bytes))); }

  // ---- pairing: everything a phone needs, as one piece of text (shown as a QR code, or copied)
  const PAIR_PREFIX = 'DCRM1.';
  function pairingText({ key, token, deviceId, cloud, lan }) {
    const o = { k: b64url(key), t: token, d: deviceId };
    if (cloud) o.c = cloud;
    if (lan && lan.length) o.l = Array.isArray(lan) ? (lan.length === 1 ? lan[0] : lan) : lan; // (a computer may have several network addresses)
    return PAIR_PREFIX + b64url(enc.encode(JSON.stringify(o)));
  }
  function parsePairing(text) {
    const s = String(text || '').trim();
    if (!s.startsWith(PAIR_PREFIX)) throw new Error('This is not a pairing code');
    let o;
    try { o = JSON.parse(dec.decode(fromB64url(s.slice(PAIR_PREFIX.length)))); } catch { throw new Error('This is not a pairing code'); }
    if (!o || !o.k || !o.t || !o.d) throw new Error('This is not a pairing code');
    return { key: fromB64url(o.k), token: o.t, deviceId: o.d, cloud: o.c || null, lan: (Array.isArray(o.l) ? o.l[0] : o.l) || null, lans: Array.isArray(o.l) ? o.l : (o.l ? [o.l] : []) };
  }

  // ---- SYNC-01: signing in on a phone with a name and a password instead of a pairing code.
  // The computer keeps on the clinic's server, for each account that may sign in on phones, one small record: a random salt, a fingerprint of
  // a "proof" key, and the pairing text sealed with a "wrap" key. Both keys come from the password (PBKDF2, many rounds, then HKDF), so the
  // server holds neither the password nor anything that opens the copy; it hands the sealed text out only to somebody who shows the proof.
  const LOGIN_ITER = 600000;
  const normPassword = (p) => String(p == null ? '' : p).normalize('NFKC');
  const normName = (u) => String(u == null ? '' : u).normalize('NFKC').trim().toLowerCase();
  // where the record of an account is kept on the server: says nothing but a fingerprint of the login name
  const loginLookup = async (username) => (await sha256Hex(`dental-crm-login-v1|${normName(username)}`)).slice(0, 40);
  async function loginKeys(password, salt, iterations = LOGIN_ITER) {
    const base = await subtle.importKey('raw', enc.encode(normPassword(password)), 'PBKDF2', false, ['deriveBits']);
    const master = await subtle.importKey('raw', new Uint8Array(await subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: toBytes(salt), iterations }, base, 256)), 'HKDF', false, ['deriveBits', 'deriveKey']);
    const hkdf = { name: 'HKDF', hash: 'SHA-256', salt: enc.encode('dental-crm-login-v1') };
    const proof = b64url(new Uint8Array(await subtle.deriveBits({ ...hkdf, info: enc.encode('proof') }, master, 256)));
    const aes = await subtle.deriveKey({ ...hkdf, info: enc.encode('wrap') }, master, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
    return { proof, wrap: { aes } };
  }
  // what the server keeps: { v, salt, iter, verifier, env }. `payload` is what pairingText takes.
  async function makeLoginRecord(password, payload, { salt = webcrypto.getRandomValues(new Uint8Array(16)), iterations = LOGIN_ITER } = {}) {
    const k = await loginKeys(password, salt, iterations);
    return { v: 1, salt: b64url(salt), iter: iterations, verifier: await sha256Hex(k.proof), env: b64url(await sealJson(k.wrap, 'login-env', payload)) };
  }
  // true when this password is the one the record was made with (the computer uses it to know whether a record needs making again)
  async function loginRecordMatches(record, password) {
    try { return (await sha256Hex((await loginKeys(password, fromB64url(record.salt), record.iter)).proof)) === record.verifier; } catch { return false; }
  }
  // the payload, or null when the password is wrong
  async function openLoginRecord(record, password) {
    try { return await openJson((await loginKeys(password, fromB64url(record.salt), record.iter)).wrap, 'login-env', fromB64url(record.env)); } catch { return null; }
  }
  // the pairing the payload describes (the phone then goes on exactly as after scanning a code)
  const pairingOfPayload = (p) => ({ key: fromB64url(p.k), token: p.t, deviceId: p.d, cloud: p.c || null, lan: (Array.isArray(p.l) ? p.l[0] : p.l) || null, lans: Array.isArray(p.l) ? p.l : (p.l ? [p.l] : []) });

  return { MAGIC, LOGIN_ITER, newSyncKey, randomToken, deriveKeys, objectName, seal, open, sealJson, openJson, sha256Hex, hex, b64url, fromB64url, pairingText, parsePairing, normName, loginLookup, loginKeys, makeLoginRecord, loginRecordMatches, openLoginRecord, pairingOfPayload };
}));
