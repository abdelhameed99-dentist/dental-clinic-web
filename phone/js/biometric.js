(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.DCRMBiometric = factory();
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  // SEC-10: fingerprint unlock (the Android app). The same secret that the PIN protects (the sync key and the phone's token) is also kept under an
  // Android Keystore key that only a fingerprint can open (the NativeBiometric plugin: BiometricPrompt with a CryptoObject, the key is thrown away if
  // a fingerprint is added or removed on the phone). The PIN stays the root: it always works, and it is the way back. Where there is no plugin (the
  // iPhone web app, a browser) nothing is offered. `getPlugin` returns the Capacitor plugin or null; tests pass a fake one.
  const KEY = 'dcrm-vault';
  const OPEN_KEY = 'dcrm-open';                // SEC-11: the same secret when the PIN is turned off: under a Keystore key that needs no fingerprint
  const CURRENT_SET = 1;                       // AccessControl.BIOMETRY_CURRENT_SET of the plugin (no enum in a page without a bundler)
  const NO_PROTECTED_DATA = 21;                // BiometricAuthError.NO_PROTECTED_CREDENTIALS_FOUND

  function make(getPlugin, text = {}) {
    const say = (k, fallback) => text[k] || fallback;
    return {
      // is a fingerprint ready on this phone (hardware there and at least one finger saved)?
      async available() {
        const p = getPlugin(); if (!p) return false;
        try { const r = await p.isAvailable({ useFallback: false }); return !!(r && r.isAvailable); } catch { return false; }
      },
      // stores the secret under a fingerprint-only key; asks for the fingerprint once. Throws when it is refused.
      async enable(secret) {
        const p = getPlugin(); if (!p) throw new Error('no_plugin');
        await p.setData({ key: KEY, value: JSON.stringify(secret), accessControl: CURRENT_SET, title: say('title', 'Dental CRM'), negativeButtonText: say('cancel', 'Cancel') });
      },
      // the secret, after a good fingerprint; null when the person cancelled or it did not match; { gone: true } when the key was thrown away
      async unlock() {
        const p = getPlugin(); if (!p) return null;
        try {
          const r = await p.getSecureData({ key: KEY, title: say('title', 'Dental CRM'), subtitle: say('subtitle', ''), negativeButtonText: say('cancel', 'Cancel'), maxAttempts: 3 });
          let secret = null;
          try { secret = JSON.parse(r.value); } catch { secret = null; }
          return secret && secret.key && secret.token ? secret : { gone: true };
        } catch (e) {
          const code = Number(e && (e.code !== undefined ? e.code : e.errorCode));
          return code === NO_PROTECTED_DATA || /No protected data/i.test(String(e && e.message)) ? { gone: true } : null;
        }
      },
      // SEC-11: the PIN is switched off: the secret is kept by the Android Keystore without asking for anything. Returns false where there is no plugin.
      async storeOpen(secret) {
        const p = getPlugin(); if (!p) return false;
        await p.setData({ key: OPEN_KEY, value: JSON.stringify(secret), accessControl: 0 });
        return true;
      },
      async loadOpen() {
        const p = getPlugin(); if (!p) return null;
        try { const r = await p.getData({ key: OPEN_KEY }); const s = JSON.parse(r.value); return s && s.key && s.token ? s : null; } catch { return null; }
      },
      async dropOpen() { const p = getPlugin(); if (p) { try { await p.deleteData({ key: OPEN_KEY }); } catch { /* nothing was stored */ } } },
      async remove() { const p = getPlugin(); if (p) { try { await p.deleteData({ key: KEY }); } catch { /* nothing was stored */ } } },
    };
  }
  return { make, KEY };
}));
