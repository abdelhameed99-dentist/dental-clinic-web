'use strict';

// ---------- lightbox ----------

const L = { list: [], i: 0, scale: 1, x: 0, y: 0, drag: null, moved: false };

const lb = { box: $('#lightbox'), img: $('#lb-img'), stage: $('#lb-stage'), meta: $('#lb-meta'), count: $('#lb-count') };

function lbTransform() {
  lb.img.style.transform = `translate(${L.x}px, ${L.y}px) scale(${L.scale})`;
  lb.stage.classList.toggle('zoomed', L.scale > 1);
}

function lbZoom(to) {
  L.scale = Math.max(1, Math.min(6, to));
  if (L.scale === 1) { L.x = 0; L.y = 0; }
  lbTransform();
}

function lbShow() {
  const ph = L.list[L.i];
  lb.img.style.animation = 'none'; void lb.img.offsetWidth; lb.img.style.animation = '';
  lb.img.src = fileUrl(ph.file_path);
  L.scale = 1; L.x = 0; L.y = 0; lbTransform();
  lb.meta.innerHTML = `<span class="pill">${t(ph.category === 'xray' ? 'phXraySingle' : 'phClinicalSingle')}</span>
    ${ph.tooth ? `<span class="pill">${t('tooth')} ${esc(ph.tooth)}</span>` : ''}${ph.situation ? `<span class="pill">${t('sit_' + ph.situation)}</span>` : ''}
    <span class="pill">${esc(fmtDate(ph.date))}</span>${ph.caption ? `<span class="cap">${esc(ph.caption)}</span>` : ''}
    ${S.pid && P && can('photo.add') && typeof docLinkOptions === 'function' ? `<select class="lb-link" id="lb-link" aria-label="${esc(t('docFor'))}">${docLinkOptions(docLinkOf(ph))}</select>` : ''}`;
  const sel = $('#lb-link');   // CLN-06b: the visit or treatment the photo belongs to
  if (sel) sel.onchange = () => run(async () => { const v = docLinkValue(sel.value); await api.linkPhoto(ph.id, v); Object.assign(ph, v); toast(t('saved')); });
  lb.count.textContent = `${L.i + 1} / ${L.list.length}`;
  $('#lb-left').hidden = $('#lb-right').hidden = L.list.length < 2;
}

function openLightbox(id, list) {
  if (typeof closeToothPop === 'function') closeToothPop();
  L.list = list || photoGroups().flatMap((g) => g.items); // from the tooth chart: only that tooth's images
  L.i = Math.max(0, L.list.findIndex((x) => x.id === id));
  const label = { 'lb-close': ['x', 'lbClose'], 'lb-zoomin': ['zoomin', 'lbZoomIn'], 'lb-zoomout': ['zoomout', 'lbZoomOut'], 'lb-fit': ['fit', 'lbFit'], 'lb-delete': ['trash', 'lbDelete'] };
  for (const [elId, [ic, key]] of Object.entries(label)) { const b = $('#' + elId); b.innerHTML = icon(ic); b.title = t(key); b.setAttribute('aria-label', t(key)); }
  const rtl = LANG === 'ar';
  $('#lb-left').innerHTML = icon('left'); $('#lb-right').innerHTML = icon('right');
  $('#lb-left').title = t(rtl ? 'lbNext' : 'lbPrev'); $('#lb-right').title = t(rtl ? 'lbPrev' : 'lbNext');
  lb.box.hidden = false;
  document.body.classList.add('overlay-open');
  lbShow();
}

function closeLightbox() { lb.box.hidden = true; lb.img.removeAttribute('src'); if (!document.querySelector('.modal-back')) document.body.classList.remove('overlay-open'); }

function lbStep(d) { if (L.list.length > 1) { L.i = (L.i + d + L.list.length) % L.list.length; lbShow(); } }

const lbVisualStep = (side) => lbStep((side === 'left' ? -1 : 1) * (LANG === 'ar' ? -1 : 1));

$('#lb-close').onclick = closeLightbox;

$('#lb-left').onclick = () => lbVisualStep('left');

$('#lb-right').onclick = () => lbVisualStep('right');

$('#lb-zoomin').onclick = () => lbZoom(L.scale + .6);

$('#lb-zoomout').onclick = () => lbZoom(L.scale - .6);

$('#lb-fit').onclick = () => lbZoom(1);

$('#lb-delete').onclick = async () => {
  if (!(await confirmDialog(t('confirmDeletePhoto')))) return;
  await run(async () => {
    await api.deletePhoto(L.list[L.i].id);
    await loadPatient(S.pid);
    L.list.splice(L.i, 1);
    if (!L.list.length) closeLightbox(); else { L.i = Math.min(L.i, L.list.length - 1); lbShow(); }
    paintTabs(); paintBody(false);
    await offerUndo();
  });
};
lb.stage.addEventListener('click', (e) => { if (L.moved) { L.moved = false; return; } if (e.target === lb.stage) closeLightbox(); else lbZoom(L.scale > 1 ? 1 : 2.5); });
lb.stage.addEventListener('wheel', (e) => { e.preventDefault(); lbZoom(L.scale * (e.deltaY < 0 ? 1.15 : 1 / 1.15)); }, { passive: false });
lb.stage.addEventListener('mousedown', (e) => { if (L.scale > 1) { L.drag = { x: e.clientX - L.x, y: e.clientY - L.y }; L.moved = false; lb.img.classList.add('dragging'); } });

window.addEventListener('mousemove', (e) => { if (L.drag) { L.x = e.clientX - L.drag.x; L.y = e.clientY - L.drag.y; L.moved = true; lbTransform(); } });

window.addEventListener('mouseup', () => { L.drag = null; lb.img.classList.remove('dragging'); });

// WEB-16: on a touch screen one finger moves a zoomed photo, two fingers zoom it, and a sideways swipe on a whole photo shows the next one
let lbTouch = null;
const lbDist = (ts) => Math.hypot(ts[0].clientX - ts[1].clientX, ts[0].clientY - ts[1].clientY);
lb.stage.addEventListener('touchstart', (e) => {
  const ts = e.touches;
  lbTouch = { x0: ts[0].clientX, y0: ts[0].clientY, x: L.x, y: L.y, scale: L.scale, d0: ts.length > 1 ? lbDist(ts) : 0, pinched: lbTouch ? lbTouch.pinched : false };
  if (ts.length > 1) lbTouch.pinched = true;
}, { passive: true });
lb.stage.addEventListener('touchmove', (e) => {
  if (!lbTouch) return;
  const ts = e.touches;
  if (ts.length > 1 && lbTouch.d0) { e.preventDefault(); lbZoom(lbTouch.scale * (lbDist(ts) / lbTouch.d0)); return; }
  const dx = ts[0].clientX - lbTouch.x0, dy = ts[0].clientY - lbTouch.y0;
  if (Math.hypot(dx, dy) > 8) L.moved = true;
  if (L.scale > 1) { e.preventDefault(); L.x = lbTouch.x + dx; L.y = lbTouch.y + dy; lb.img.classList.add('dragging'); lbTransform(); }
}, { passive: false });
lb.stage.addEventListener('touchend', (e) => {
  if (e.touches.length) { lbTouch = { ...lbTouch, x0: e.touches[0].clientX, y0: e.touches[0].clientY, x: L.x, y: L.y, scale: L.scale, d0: 0 }; return; }   // one finger of two lifted
  const s = lbTouch; lbTouch = null;
  lb.img.classList.remove('dragging');
  if (L.moved) setTimeout(() => { L.moved = false; }, 400);   // a moved finger is not also a tap that zooms
  if (!s || s.pinched || s.scale > 1 || L.scale > 1) return;
  const p = e.changedTouches[0], dx = p.clientX - s.x0, dy = p.clientY - s.y0;
  if (Math.abs(dx) > 60 && Math.abs(dx) > 1.5 * Math.abs(dy)) lbVisualStep(dx < 0 ? 'right' : 'left');
});

lb.stage.addEventListener('touchcancel', () => { lbTouch = null; L.moved = false; lb.img.classList.remove('dragging'); });

document.addEventListener('keydown', (e) => {
  const m = $('.modal-back');
  if (m) { if (e.key === 'Escape') m.click(); return; }
  if (lb.box.hidden) return;
  if (e.key === 'Escape') closeLightbox();
  else if (e.key === 'ArrowLeft') lbVisualStep('left');
  else if (e.key === 'ArrowRight') lbVisualStep('right');
  else if (e.key === '+' || e.key === '=') lbZoom(L.scale + .6);
  else if (e.key === '-') lbZoom(L.scale - .6);
  else if (e.key === '0') lbZoom(1);
});
