'use strict';

// CLN-06: point at a tooth that has X-rays or photos and a small pop-up shows them; click it to see them.
// A tooth with no images shows no pop-up at all. The pop-up is a page-level element (like the phone menu), so it works
// wherever the chart is scrolled and is never left behind when the chart is repainted.

const TPOP = { el: null, tooth: null, showTimer: null, hideTimer: null };
const POP_THUMBS = 4;

const toothImages = (n) => (P && P.photos ? P.photos.filter((ph) => ph.tooth === String(n)) : []);

function closeToothPop() {
  clearTimeout(TPOP.showTimer); clearTimeout(TPOP.hideTimer);
  if (TPOP.el) TPOP.el.remove();
  TPOP.el = null; TPOP.tooth = null;
}
const hideToothPopSoon = () => { clearTimeout(TPOP.hideTimer); TPOP.hideTimer = setTimeout(closeToothPop, 220); };

// the Photos tab, filtered to this tooth
function showToothPhotos(n) {
  closeToothPop();
  S.tab = 'photos'; S.pf = { cat: 'all', tooth: String(n), sit: '', group: 'none' };
  paintTabs(); paintBody(true);
}

function openToothPop(btn) {
  const n = btn.dataset.t, imgs = toothImages(n);
  closeToothPop();
  if (!imgs.length) return; // nothing attached to this tooth: no pop-up
  const xr = imgs.filter((x) => x.category === 'xray').length, cl = imgs.length - xr;
  const shown = imgs.slice(0, POP_THUMBS);
  const el = document.createElement('div');
  el.className = 'tooth-pop';
  el.setAttribute('role', 'dialog');
  el.setAttribute('aria-label', t('toothTitle', n));
  el.innerHTML = `<div class="tpop-head"><b>${esc(t('toothTitle', n))}</b><span>${[xr ? t('popXrays', xr) : '', cl ? t('popPhotos', cl) : ''].filter(Boolean).join(' · ')}</span></div>
    <div class="tpop-imgs">${shown.map((ph) => `<button type="button" class="tpop-img" data-pid="${ph.id}" title="${esc([t(ph.category === 'xray' ? 'phXraySingle' : 'phClinicalSingle'), ph.caption, fmtDate(ph.date)].filter(Boolean).join(' · '))}">
      <img alt="" src="${esc(fileUrl(ph.file_path))}"><i class="tpop-kind ${ph.category === 'xray' ? 'xr' : 'cl'}">${esc(t(ph.category === 'xray' ? 'phXraySingle' : 'phClinicalSingle'))}</i></button>`).join('')}</div>
    <div class="tpop-foot">${imgs.length > POP_THUMBS ? `<span>${esc(t('popMore', imgs.length - POP_THUMBS))}</span>` : '<span></span>'}<b>${esc(t('popOpen'))} ${icon('right', 'flip')}</b></div>`;
  document.body.appendChild(el);
  el.querySelectorAll('img').forEach((im) => im.addEventListener('error', () => im.closest('.tpop-img').classList.add('broken')));
  // place it on the outer side of the arch (above the upper teeth, below the lower ones), inside the window
  const r = btn.getBoundingClientRect(), w = el.offsetWidth, h = el.offsetHeight, lower = btn.classList.contains('lower');
  let top = lower ? r.bottom + 6 : r.top - h - 6;
  if (top < 8 || top + h > window.innerHeight - 8) top = lower ? r.top - h - 6 : r.bottom + 6; // no room: the other side
  el.style.top = `${Math.max(8, Math.min(top, window.innerHeight - h - 8))}px`;
  el.style.left = `${Math.max(8, Math.min(r.left + r.width / 2 - w / 2, window.innerWidth - w - 8))}px`;
  el.addEventListener('mouseenter', () => clearTimeout(TPOP.hideTimer));
  el.addEventListener('mouseleave', hideToothPopSoon);
  el.addEventListener('click', (e) => {
    const img = e.target.closest('.tpop-img');
    if (img) { const list = toothImages(n); closeToothPop(); openLightbox(Number(img.dataset.pid), list); return; }
    showToothPhotos(n);
  });
  TPOP.el = el; TPOP.tooth = n;
}

// WEB-16: a finger has no "pointing": a tap on a tooth opens its panel, which lists the tooth's images, so the pop-up is not opened by a tap
view.addEventListener('mouseover', (e) => {
  const b = e.target.closest('.tooth');
  if (!b || fingerUsed()) return;
  clearTimeout(TPOP.hideTimer);
  if (TPOP.tooth === b.dataset.t) return;
  clearTimeout(TPOP.showTimer);
  TPOP.showTimer = setTimeout(() => openToothPop(b), 120);
});
view.addEventListener('mouseout', (e) => {
  const b = e.target.closest('.tooth');
  if (!b || (e.relatedTarget && b.contains(e.relatedTarget))) return;
  clearTimeout(TPOP.showTimer);
  if (TPOP.el) hideToothPopSoon();
});
view.addEventListener('focusin', (e) => { const b = e.target.closest('.tooth'); if (b && !fingerUsed()) openToothPop(b); });
view.addEventListener('focusout', (e) => { if (e.target.closest('.tooth')) hideToothPopSoon(); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeToothPop(); });
document.addEventListener('scroll', () => closeToothPop(), true); // the page scrolled under a fixed pop-up

// the images of the tooth shown in the tooth panel (the touch and keyboard way to reach them), and adding one for this tooth
function toothPanelImages(n) {
  const imgs = toothImages(n);
  return `<div class="tp-sub">${t('toothImages')}</div>
    <div class="tp-imgs">${imgs.slice(0, 8).map((ph) => `<button type="button" class="tpop-img small" data-act="toothImg" data-id="${ph.id}" title="${esc([t(ph.category === 'xray' ? 'phXraySingle' : 'phClinicalSingle'), ph.caption, fmtDate(ph.date)].filter(Boolean).join(' · '))}">
        <img loading="lazy" alt="" src="${esc(fileUrl(ph.file_path))}"><i class="tpop-kind ${ph.category === 'xray' ? 'xr' : 'cl'}">${esc(t(ph.category === 'xray' ? 'phXraySingle' : 'phClinicalSingle'))}</i></button>`).join('')}
      ${imgs.length ? '' : `<span class="muted">${t('noToothImages')}</span>`}</div>
    <div class="tp-img-actions">${can('photo.add') && filesHere() ? `<button class="btn ghost small" data-act="addToothXray">${icon('plus')}${t('addToothXray')}</button><button class="btn ghost small" data-act="addToothPhoto">${icon('plus')}${t('addToothPhoto')}</button>` : ''}
      ${imgs.length ? `<button class="btn ghost small" data-act="toothAll" data-t="${esc(n)}">${t('popOpen')}</button>` : ''}</div>`;
}

const addToothImage = (category) => run(async () => {
  const n = await api.addPhotos({ patient_id: S.pid, category, tooth: S.tool.tooth, situation: '', caption: '' });
  if (n) { toast(t('photosAdded', n)); await refresh(); }
});

register({
  addToothXray: () => addToothImage('xray'),
  addToothPhoto: () => addToothImage('clinical'),
  toothImg: (el) => { const list = toothImages(S.tool.tooth); openLightbox(num(el), list); },
  toothAll: (el) => showToothPhotos(el.dataset.t),
});
