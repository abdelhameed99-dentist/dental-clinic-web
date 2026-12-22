'use strict';
// BRAND-01: takes the opening picture away once the app is ready, but never before it has been on screen for a moment (so it does not flash).
const Splash = (() => {
  const SHOW_MS = 700, started = (typeof performance !== 'undefined' ? performance.now() : 0);
  let done = false;
  function hide() {
    if (done) return; done = true;
    const el = document.getElementById('splash'); if (!el) return;
    const wait = Math.max(0, SHOW_MS - (performance.now() - started));
    setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 300); }, wait);
  }
  setTimeout(hide, 6000);          // whatever happens, it is gone after six seconds
  return { hide };
})();
