'use strict';
// UI-02c: the quiet motion of the redesign. Everything here is optional and switches itself off when the phone asks to remove animations
// (prefers-reduced-motion): the entrance of a screen, a light tap on the finger, and one burst of confetti the first time the phone is connected.
const Motion = (() => {
  const calm = () => !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  // a screen's cards rise and fade in one after another, but only when the person went somewhere (A.enter), never when the same screen is redrawn
  function enter() {
    if (!A.enter) return; A.enter = false;
    const main = $('#main'); if (!main || calm()) return;
    [...main.children].slice(0, 9).forEach((el, i) => { el.style.setProperty('--i', i); el.classList.add('rise'); });
    setTimeout(() => $$('#main > .rise').forEach((el) => { el.classList.remove('rise'); el.style.removeProperty('--i'); }), 900);
  }

  // a light tap under the finger (the Android app has the plugin; a browser may vibrate; an iPhone does neither)
  let lastTap = 0;
  function tap() {
    const now = Date.now(); if (now - lastTap < 60) return; lastTap = now;
    try {
      const h = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.Haptics;
      if (h && h.impact) h.impact({ style: 'LIGHT' }).catch(() => {}); else if (navigator.vibrate) navigator.vibrate(8);
    } catch { /* no haptics here */ }
  }
  document.addEventListener('pointerdown', (e) => { if (e.pointerType === 'mouse') return; const b = e.target.closest('button:not([disabled]), .item, .thumb, [data-act]'); if (b) tap(); }, { passive: true });

  // confetti: one burst, about two seconds, then the canvas is removed. Drawn by hand, no library.
  function confetti() {
    if (calm()) return;
    const cv = document.createElement('canvas'); cv.className = 'confetti'; cv.setAttribute('aria-hidden', 'true');
    const dpr = Math.min(2, window.devicePixelRatio || 1), W = window.innerWidth, H = window.innerHeight;
    cv.width = W * dpr; cv.height = H * dpr; document.body.appendChild(cv);
    const g = cv.getContext('2d'); g.scale(dpr, dpr);
    const colours = ['#0a6cdc', '#6ea5fe', '#34c759', '#ffcc00', '#ff6b6b', '#b57bff'];
    const ps = Array.from({ length: 70 }, () => ({ x: W / 2 + (Math.random() - .5) * 60, y: H * .42, vx: (Math.random() - .5) * 11, vy: -(Math.random() * 11 + 5), r: Math.random() * 6, w: 5 + Math.random() * 5, h: 3 + Math.random() * 4, c: colours[Math.floor(Math.random() * colours.length)], vr: (Math.random() - .5) * .35 }));
    const t0 = performance.now();
    (function frame(now) {
      const age = now - t0; g.clearRect(0, 0, W, H);
      for (const p of ps) {
        p.vy += .32; p.vx *= .992; p.x += p.vx; p.y += p.vy; p.r += p.vr;
        g.save(); g.globalAlpha = Math.max(0, 1 - age / 2200); g.translate(p.x, p.y); g.rotate(p.r); g.fillStyle = p.c; g.fillRect(-p.w / 2, -p.h / 2, p.w, p.h); g.restore();
      }
      if (age < 2200) requestAnimationFrame(frame); else cv.remove();
    })(t0);
  }
  document.addEventListener('visibilitychange', () => document.documentElement.classList.toggle('still', document.hidden));
  return { enter, tap, confetti, calm };
})();
