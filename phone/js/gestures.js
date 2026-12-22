'use strict';
// UI-02b: the small touch behaviours of the redesign, all of them optional: the large title that shrinks into the top bar, the sliding thumb of the
// segmented controls, the bottom sheet you can drag down to close, and the swipe from the edge that goes back from a patient.

// ---- large title: when it has scrolled under the top bar, the bar shows the screen's name instead (an observer, not scroll events)
let titleWatch = null;
function watchTitle() {
  if (titleWatch) { titleWatch.disconnect(); titleWatch = null; }
  const lt = $('.large-title'), top = $('.top');
  document.body.classList.toggle('no-large-title', !lt);   // PAT-09: a screen without a large title (a patient) keeps a solid top bar
  if (!lt || !top || !window.IntersectionObserver) { document.body.classList.remove('title-collapsed', 'title-under'); return; }
  const edge = Math.round(top.getBoundingClientRect().height - 4);
  titleWatch = new IntersectionObserver(([e]) => {
    document.body.classList.toggle('title-collapsed', !e.isIntersecting && e.boundingClientRect.top < edge);
    document.body.classList.toggle('title-under', e.boundingClientRect.top < edge);   // PAT-09: the bar turns frosted as soon as the title starts to go under it
  }, { rootMargin: `-${edge}px 0px 0px 0px`, threshold: [0, 0.99] });
  titleWatch.observe(lt);
}

// ---- segmented control (iOS style): a pill with a thumb that slides to the chosen option. The thumb starts where it was and moves one frame later.
const SEG_LAST = {};
function segHtml(id, items, cur, act, attr) {
  const i = Math.max(0, items.findIndex((x) => x[0] === cur));
  const from = SEG_LAST[id] === undefined ? i : SEG_LAST[id];
  return `<div class="choice seg" role="radiogroup" data-seg="${id}" data-i="${i}" style="--n:${items.length};--i:${from}">${items.map(([v, key]) =>
    `<button class="choice-btn ${v === cur ? 'on' : ''}" data-act="${act}" data-${attr}="${v}" role="radio" aria-checked="${v === cur}">${t(key)}</button>`).join('')}</div>`;
}
function segSettle() {
  for (const el of $$('[data-seg]')) { el.style.setProperty('--i', el.dataset.i); SEG_LAST[el.dataset.seg] = Number(el.dataset.i); }
}
new MutationObserver(() => requestAnimationFrame(() => requestAnimationFrame(segSettle))).observe(document.body, { childList: true, subtree: true });

// ---- a sheet follows the finger down from its grip, closes when it is pulled far or fast, and springs back otherwise
function dragSheet(sheet, back) {
  const grip = sheet.querySelector('.sheet-grip'); if (!grip) return;
  let y0 = 0, t0 = 0, dy = 0, on = false;
  const z = () => Prefs.zoom() || 1;
  grip.addEventListener('pointerdown', (e) => { on = true; y0 = e.clientY; t0 = e.timeStamp; dy = 0; grip.setPointerCapture(e.pointerId); sheet.style.animation = 'none'; sheet.style.transition = 'none'; });
  grip.addEventListener('pointermove', (e) => {
    if (!on) return; dy = Math.max(0, (e.clientY - y0) / z());
    sheet.style.transform = `translateY(${dy}px)`; back.style.opacity = String(Math.max(0, 1 - dy / Math.max(1, sheet.offsetHeight)));
  });
  const end = (e) => {
    if (!on) return; on = false;
    const speed = dy / Math.max(1, e.timeStamp - t0);
    if (dy > 110 || (speed > 0.6 && dy > 30)) { sheet.style.transition = 'transform .2s ease-in'; sheet.style.transform = 'translateY(100%)'; back.style.transition = 'opacity .2s'; back.style.opacity = '0'; setTimeout(() => back.click(), 190); }
    else { sheet.style.transition = 'transform .38s cubic-bezier(.2, 1.25, .35, 1)'; sheet.style.transform = ''; back.style.opacity = ''; }
  };
  grip.addEventListener('pointerup', end); grip.addEventListener('pointercancel', end);
}

// ---- swipe back: drag the patient screen from its starting edge; past a third of the way (or quickly) it slides away and returns to the list
function initSwipeBack() {
  let x0 = 0, y0 = 0, dx = 0, mode = '';
  const target = () => $('#main');
  const dir = () => (document.documentElement.dir === 'rtl' ? -1 : 1);
  const ok = () => A.screen === 'patient' && !isWide() && !document.body.classList.contains('sheet-open') && !document.body.classList.contains('viewer-open') && !document.body.classList.contains('dxr-open');   // CLN-11b: the round has its own swipe
  document.addEventListener('touchstart', (e) => {
    const p = e.touches[0]; mode = '';
    if (!ok() || e.touches.length !== 1) return;
    const fromEdge = dir() === 1 ? p.clientX < 28 : p.clientX > window.innerWidth - 28;
    if (fromEdge) { mode = 'maybe'; x0 = p.clientX; y0 = p.clientY; dx = 0; }
  }, { passive: true });
  document.addEventListener('touchmove', (e) => {
    if (!mode) return; const p = e.touches[0];
    const mx = (p.clientX - x0) * dir(), my = p.clientY - y0;
    if (mode === 'maybe') { if (Math.abs(my) > 14 && Math.abs(my) > Math.abs(mx)) { mode = ''; return; } if (mx > 10) mode = 'drag'; else return; }
    dx = Math.max(0, mx); const m = target(); if (!m) return;
    m.style.transition = 'none'; m.style.transform = `translateX(${dx * dir()}px)`; m.style.opacity = String(1 - Math.min(.5, dx / window.innerWidth));
  }, { passive: true });
  const end = (e) => {
    if (mode !== 'drag') { mode = ''; return; } mode = '';
    const m = target(); if (!m) return;
    if (dx > window.innerWidth / 3) { m.style.transition = 'transform .2s ease-out, opacity .2s'; m.style.transform = `translateX(${window.innerWidth * dir()}px)`; m.style.opacity = '0'; setTimeout(() => ACT.backToList(), 190); }
    else { m.style.transition = 'transform .35s cubic-bezier(.2, 1.25, .35, 1), opacity .2s'; m.style.transform = ''; m.style.opacity = ''; }
  };
  document.addEventListener('touchend', end); document.addEventListener('touchcancel', end);
}
initSwipeBack();
