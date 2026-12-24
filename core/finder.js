'use strict';

// ---------- PAT-07: the quick finder (Ctrl+K, or Cmd+K on a Mac, or the Search button) ----------
// Type a name (Arabic or English), a phone number in any form, or a file number (ID). Enter opens the patient.

const FINDER = { open: false, seq: 0, timer: 0, rows: [], sel: 0 };

function finderEl() {
  let o = document.getElementById('finder');
  if (o) return o;
  o = document.createElement('div');
  o.id = 'finder'; o.className = 'finder-back'; o.hidden = true;
  o.innerHTML = `<div class="finder" role="dialog" aria-modal="true">
    <label class="finder-box"><span class="ico">${icon('search')}</span><input id="finder-q" autocomplete="off" spellcheck="false"></label>
    <div class="finder-list" id="finder-list" role="listbox"></div>
    <div class="finder-foot" id="finder-foot"></div></div>`;
  document.body.appendChild(o);
  o.addEventListener('mousedown', (e) => { if (e.target === o) closeFinder(); });
  o.addEventListener('click', (e) => {
    const x = e.target.closest('[data-ssx]'); if (x) { $('#finder-q', o).value = x.dataset.ssx; $('#finder-q', o).focus(); runFinder(); return; }   // AI-09a: an example question
    if (e.target.closest('[data-smart]')) { openSmartFromFinder(); return; }
    const b = e.target.closest('[data-fid]'); if (b) chooseFinder(Number(b.dataset.fid));
  });
  o.addEventListener('mousemove', (e) => { const b = e.target.closest('[data-fi]'); if (b && Number(b.dataset.fi) !== FINDER.sel) { FINDER.sel = Number(b.dataset.fi); markFinder(); } });
  $('#finder-q', o).addEventListener('input', () => { clearTimeout(FINDER.timer); FINDER.timer = setTimeout(runFinder, 60); });
  $('#finder-q', o).addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (FINDER.rows.length) { FINDER.sel = (FINDER.sel + (e.key === 'ArrowDown' ? 1 : -1) + FINDER.rows.length) % FINDER.rows.length; markFinder(); }
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const r = FINDER.rows[FINDER.sel];
      if (r && r.smart) openSmartFromFinder(); else if (r) chooseFinder(r.id); else runFinder(true);
    } else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closeFinder(); }
  });
  return o;
}

const finderKeys = () => (window.api.platform === 'darwin' ? '⌘K' : 'Ctrl K');

function openFinder() {
  if (typeof APP_READY !== 'undefined' && !APP_READY) return; // WEB-36: not before the app has started
  if (document.querySelector('.modal-back') || !$('#lightbox').hidden) return; // a dialog or the photo viewer is open: leave it alone
  const o = finderEl();
  const q = $('#finder-q', o);
  q.placeholder = t('finderPlaceholder');
  q.value = '';
  FINDER.open = true; FINDER.rows = []; FINDER.sel = 0;
  o.hidden = false;
  document.body.classList.add('overlay-open');
  $('#finder-list', o).innerHTML = `<p class="empty">${t('finderHint')}</p>${ssExamplesHtml()}`;
  $('#finder-foot', o).textContent = t('finderKeys');
  q.focus();
}

function closeFinder() {
  const o = document.getElementById('finder');
  if (!o || o.hidden) return;
  o.hidden = true; FINDER.open = false; FINDER.seq++;
  if (!document.querySelector('.modal-back') && $('#lightbox').hidden) document.body.classList.remove('overlay-open');
}

function markFinder() {
  document.querySelectorAll('#finder-list [data-fi]').forEach((b) => {
    const on = Number(b.dataset.fi) === FINDER.sel;
    b.classList.toggle('sel', on); b.setAttribute('aria-selected', on);
    if (on) b.scrollIntoView({ block: 'nearest' });
  });
}

async function runFinder() {
  const q = $('#finder-q').value;
  const seq = ++FINDER.seq;
  if (!q.trim()) { FINDER.rows = []; $('#finder-list').innerHTML = `<p class="empty">${t('finderHint')}</p>${ssExamplesHtml()}`; $('#finder-foot').textContent = t('finderKeys'); return; }
  // AI-09a: the same text is also read as a question ("owes money"); its list is an extra row on top, the names stay below
  const [res, smart] = await Promise.all([api.quickFind({ q, limit: 12 }), api.smartSearch({ q, preview: true }).catch(() => null)]);
  if (seq !== FINDER.seq || !FINDER.open) return; // an older answer arrived late
  const understood = !!(smart && smart.understood.length), open = understood && !smart.refused.length;
  FINDER.rows = [...(open ? [{ smart: true, q }] : []), ...res.rows]; FINDER.sel = 0;
  const off = open ? 1 : 0;
  const chip = (p) => (p.total === 0 ? '' : p.remaining > 0 ? `<span class="pill owe">${t('owes', fmtMoney(p.remaining))}</span>` : '');
  $('#finder-list').innerHTML = (understood ? ssFinderRow(smart, 0) : '') + (res.rows.length ? res.rows.map((p, i) => `<button type="button" class="pick-item" role="option" data-fid="${p.id}" data-fi="${i + off}">${avatar(p.name)}
      <span class="finder-main"><b>${esc(p.name)}${idTag(p.id)}${alertBadge(p.alerts)}</b><small>${esc([p.phone, p.birthday ? fmtDate(p.birthday) : ''].filter(Boolean).join(' · '))}</small></span>${chip(p)}</button>`).join('')
    : understood ? '' : `<p class="empty">${t('finderNone')}</p>`);
  $('#finder-foot').textContent = res.total > res.rows.length ? t('finderMore', res.total - res.rows.length) : t('finderKeys');
  markFinder();
}

function openSmartFromFinder() {
  const r = FINDER.rows[0];
  if (!r || !r.smart) return;
  closeFinder();
  run(() => openSmartList(r.q));
}

function chooseFinder(id) {
  closeFinder();
  openPatient(id);
}

document.addEventListener('keydown', (e) => {
  // e.code, not e.key: on an Arabic keyboard layout the K key prints another letter
  if ((e.metaKey || e.ctrlKey) && !e.altKey && !e.shiftKey && e.code === 'KeyK') { e.preventDefault(); FINDER.open ? closeFinder() : openFinder(); }
}, true);
$('#finder-btn').addEventListener('click', openFinder);
