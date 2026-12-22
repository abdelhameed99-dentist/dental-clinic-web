// PH-04: what the phone must keep secret (the sync key and the phone's token) is stored locked with the PIN, never in the clear.
// PIN -> PBKDF2-SHA256 (many rounds, so guessing is slow) -> AES-256-GCM. A wrong PIN fails the check of the lock itself.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('crypto').webcrypto);
  else root.DCRMVault = factory(root.crypto);
}(typeof self !== 'undefined' ? self : this, function (webcrypto) {
  const subtle = webcrypto.subtle, enc = new TextEncoder(), dec = new TextDecoder();
  const ITERATIONS = 250000;
  const b64 = (u8) => { let s = ''; u8.forEach((b) => { s += String.fromCharCode(b); }); return (typeof btoa === 'function' ? btoa(s) : Buffer.from(s, 'latin1').toString('base64')); };
  const unb64 = (s) => { const bin = typeof atob === 'function' ? atob(s) : Buffer.from(s, 'base64').toString('latin1'); return Uint8Array.from(bin, (c) => c.charCodeAt(0)); };

  async function wrapKey(pin, salt, iterations) {
    const base = await subtle.importKey('raw', enc.encode(String(pin)), 'PBKDF2', false, ['deriveKey']);
    return subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  }

  // locks `secret` (any JSON) with the PIN -> a record that can be stored anywhere
  async function lock(pin, secret, iterations = ITERATIONS) {
    const salt = webcrypto.getRandomValues(new Uint8Array(16)), iv = webcrypto.getRandomValues(new Uint8Array(12));
    const key = await wrapKey(pin, salt, iterations);
    const ct = new Uint8Array(await subtle.encrypt({ name: 'AES-GCM', iv, additionalData: enc.encode('dcrm-vault-1') }, key, enc.encode(JSON.stringify(secret))));
    return { v: 1, iterations, salt: b64(salt), iv: b64(iv), ct: b64(ct) };
  }

  // the secret, or null when the PIN is wrong (or the record was changed)
  async function unlock(pin, record) {
    try {
      const key = await wrapKey(pin, unb64(record.salt), record.iterations);
      return JSON.parse(dec.decode(await subtle.decrypt({ name: 'AES-GCM', iv: unb64(record.iv), additionalData: enc.encode('dcrm-vault-1') }, key, unb64(record.ct))));
    } catch { return null; }
  }

  // how long to wait after wrong PINs: nothing for the first four, then 30 s, 1 min, 5 min ... ; 10 wrong in a row erase the phone
  const MAX_TRIES = 10;
  const waitSeconds = (fails) => (fails < 5 ? 0 : fails < 7 ? 30 : fails < 9 ? 60 : 300);

  return { ITERATIONS, MAX_TRIES, lock, unlock, waitSeconds };
}));
