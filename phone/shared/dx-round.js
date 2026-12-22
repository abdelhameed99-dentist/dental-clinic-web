'use strict';
// CLN-11: the diagnosis round. With the patient in the chair the doctor calls out what each tooth has and the assistant records it,
// one tooth per page, in the order the doctor examines: upper left 28 to 21, upper right 11 to 18, lower left 38 to 31, lower right
// 41 to 48 (baby teeth: 65 to 61, 51 to 55, 75 to 71, 81 to 85). "Healthy" goes on without saving anything. Each finding is saved the
// moment it is chosen (on the phone: when the tooth is left), always on the tooth whose page it was chosen on, and the round can be
// continued later from where it stopped.
//
// Shared by the computer, the website (renderer/) and the phone app (copied by mobile/build.js). The first part is plain logic (tested
// in test/diagnosis-round.test.js); the screen below it gets everything it shows and saves from a "host" given by each app.

const DXR_RANGE = (q, from, to) => { const out = []; for (let p = from; from > to ? p >= to : p <= to; p += from > to ? -1 : 1) out.push(String(q * 10 + p)); return out; };
// quadrant by quadrant, in the doctor's order around the mouth
const DXR_QUADS = {
  permanent: [[2, 8, 1], [1, 1, 8], [3, 8, 1], [4, 1, 8]],
  primary: [[6, 5, 1], [5, 1, 5], [7, 5, 1], [8, 1, 5]],
};
// the teeth of a round: 'permanent' (32), 'primary' (20) or 'mixed' (each adult quadrant followed by the same baby quadrant, 52)
function dxrOrder(set) {
  const quads = (k) => DXR_QUADS[k].map(([q, a, b]) => DXR_RANGE(q, a, b));
  if (set === 'primary') return quads('primary').flat();
  if (set === 'mixed') { const a = quads('permanent'), b = quads('primary'); return a.flatMap((x, i) => [...x, ...b[i]]); }
  return quads('permanent').flat();
}
const dxrSets = () => ['permanent', 'primary', 'mixed'];

// Where a round stands: which tooth is on the screen, and which teeth were already gone through. `add` saves a finding and is always
// given the tooth that was on the screen when the finding was chosen, even if the page moves on before the saving has finished.
function createDxRound({ set = 'permanent', start = null, seen = [], add = async () => null }) {
  const order = dxrOrder(set);
  const seenSet = new Set(seen.map(String).filter((n) => order.includes(n)));
  let i = start == null ? 0 : start === 'summary' ? order.length : Math.max(0, order.indexOf(String(start)));
  const r = {
    set, order,
    get index() { return i; },
    get tooth() { return i < order.length ? order[i] : null; },
    get atSummary() { return i >= order.length; },
    get seen() { return order.filter((n) => seenSet.has(n)); },
    isSeen: (n) => seenSet.has(String(n)),
    next() { if (i < order.length) { seenSet.add(order[i]); i++; } return r.tooth; },
    back() { if (i > 0) i--; return r.tooth; },
    jump(n) { const k = order.indexOf(String(n)); if (k >= 0) i = k; return r.tooth; },
    summary() { i = order.length; },
    // a finding for the tooth on the screen now (captured before anything is awaited)
    pick(catalogId, extra) {
      const tooth = r.tooth;
      if (!tooth) return Promise.reject(new Error('No tooth'));
      seenSet.add(tooth);
      return Promise.resolve().then(() => add(tooth, catalogId, extra));
    },
    // what is kept so the round can be continued: the tooth it stopped on and the teeth already done
    state: () => ({ v: 1, set, tooth: i >= order.length ? 'summary' : order[i], seen: r.seen, at: Date.now() }),
  };
  return r;
}
// a kept round is offered again for a week; after that a new round starts from the first tooth
const DXR_KEEP_MS = 7 * 86400000;
function dxrSaved(raw, now = Date.now()) {
  let s = raw;
  if (typeof raw === 'string') { try { s = JSON.parse(raw); } catch { return null; } }
  if (!s || s.v !== 1 || !dxrSets().includes(s.set) || !(now - Number(s.at) < DXR_KEEP_MS)) return null;
  const order = dxrOrder(s.set);
  if (s.tooth !== 'summary' && !order.includes(String(s.tooth))) return null;
  return { set: s.set, tooth: String(s.tooth), seen: (Array.isArray(s.seen) ? s.seen : []).map(String).filter((n) => order.includes(n)), at: Number(s.at) };
}

if (typeof module === 'object' && module.exports) module.exports = { dxrOrder, createDxRound, dxrSaved, DXR_KEEP_MS };

// ---------------------------------------------------------------------------------------------------------------------------------
// The screen. A host gives:
//   name                  the patient's name (title)
//   set                   'permanent' | 'primary' | 'mixed' (what the chart shows)
//   findings()            [{ id, name, color, visual }] in the order to offer them (the usual ones first)
//   itemsOf(tooth)        { dx: [{ id, catalog_id, name, color, visual, surfaces, waiting }], tx: [{ name, color, status }], marks: [...] }
//   canEdit               may this account record diagnoses
//   add(tooth, catId)     saves a finding; resolves { id } (or null when it was already there)
//   remove(id)            takes off a finding added in this round
//   surfaces(id, s)       sets the surfaces of a finding (null: surfaces not offered)
//   leave(tooth)          the page of this tooth is being left (the phone sends what was chosen)
//   store                 { get(), set(state), clear() } where the round is kept
//   toast(msg, error)     a short message
//   onClose()             the round was closed (repaint the chart)

const DxRound = (() => {
  let H = null, R = null, root = null, more = false, lastAdded = {}, busy = 0, touch = null;
  let mine = new Set();   // the findings added in this round: only these can be taken off here (earlier ones are changed on the chart)
  const inflight = new Set();   // a finding being saved: a second tap on it does not save it twice
  const q = (s) => root && root.querySelector(s);
  const rtl = () => document.documentElement.dir === 'rtl';
  const quadName = (n) => 'dxrQ' + (((Math.floor(Number(n) / 10) - 1) % 4) + 1);   // upper right, upper left, lower left, lower right
  const keep = () => { try { H.store.set(R.state()); } catch { /* storage unavailable */ } };

  function open(host) {
    close(true);
    H = host; R = null; mine = new Set();
    const saved = dxrSaved(H.store.get());
    if (saved) return askResume(saved);
    begin({ set: H.set });
  }
  function begin({ set, tooth = null, seen = [] }) {
    R = createDxRound({ set, start: tooth, seen, add: (n, id) => H.add(n, id) });
    more = false; lastAdded = {}; mine = new Set();
    mount();
    keep();
    paint();
  }
  function mount() {
    if (root) return;
    root = document.createElement('div');
    root.className = 'dxr';
    root.setAttribute('role', 'dialog');
    root.setAttribute('aria-modal', 'true');
    root.setAttribute('aria-label', t('dxrTitle'));
    document.body.appendChild(root);
    document.body.classList.add('overlay-open', 'dxr-open');
    root.addEventListener('click', onClick);
    root.addEventListener('touchstart', onTouchStart, { passive: true });
    root.addEventListener('touchend', onTouchEnd);
    window.addEventListener('keydown', onKey, true);   // (before the app's own shortcuts, which listen on the document)
  }
  // quiet: replaced by a new round (no repaint of the chart behind); drop: the app locks or is erased (nothing is sent, nothing repainted)
  function close(quiet, drop) {
    if (!root) return;
    const n = R && R.tooth;
    window.removeEventListener('keydown', onKey, true);
    root.remove(); root = null; R = null;
    document.body.classList.remove('dxr-open');
    if (!document.querySelector('.modal-back')) document.body.classList.remove('overlay-open');
    const h = H;
    if (n && h.leave && !drop) Promise.resolve().then(() => h.leave(n)).catch((e) => h.toast(errorOf(e), true));   // (sent in the background)
    if (!quiet && h.onClose) h.onClose();
  }

  function askResume(saved) {
    mount();
    const where = saved.tooth === 'summary' ? t('dxrSummary') : `${t('tooth')} ${TN(saved.tooth)}`;
    root.innerHTML = `<div class="dxr-card dxr-ask">
      <h2>${esc(t('dxrTitle'))}</h2><p>${esc(t('dxrResumeQ', where, saved.seen.length))}</p>
      <div class="dxr-ask-acts"><button type="button" class="btn" data-x="resume">${esc(t('dxrResume', where))}</button>
      <button type="button" class="btn ghost" data-x="restart">${esc(t('dxrRestart'))}</button>
      <button type="button" class="btn ghost" data-x="close">${esc(t('cancel'))}</button></div></div>`;
    root._saved = saved;
    const b = q('[data-x="resume"]'); if (b) b.focus();
  }

  // ---- painting
  function mapHtml() {
    const rows = chartRows(R.set).map(([nums]) => nums.map(String).filter((n) => R.order.includes(n))).filter((r) => r.length);
    const cell = (n) => {
      const it = H.itemsOf(n), dx = it.dx.length, gone = it.dx.some((d) => d.visual === 'missing');
      const cls = [n === R.tooth ? 'cur' : '', R.isSeen(n) ? 'seen' : '', dx ? 'has' : '', gone ? 'gone' : ''].join(' ');
      return `<button type="button" class="dxr-cell ${cls}" data-x="jump" data-t="${n}" aria-label="${esc(t('tooth'))} ${esc(TN(n))}" ${n === R.tooth ? 'aria-current="true"' : ''}>${esc(TN(n))}${dx ? `<i style="background:${esc(it.dx[0].color || '#8b5e34')}"></i>` : ''}</button>`;
    };
    return `<div class="dxr-map" dir="ltr">${rows.map((r) => `<div class="dxr-row">${r.slice(0, r.length / 2).map(cell).join('')}<i class="mid"></i>${r.slice(r.length / 2).map(cell).join('')}</div>`).join('')}</div>`;
  }
  function toothHtml(n, it) {
    const lower = [3, 4, 7, 8].includes(Math.floor(Number(n) / 10)), m = toothMarks(n, it.marks || []);
    const occ = occlusalView(n, it.marks || []);
    return `<div class="dxr-tooth chart" aria-hidden="true">${TOOTH_DEFS}<span class="tooth ${toothKind(n)} ${lower ? 'lower' : ''} ${m.gone ? 'gone' : ''}"><svg viewBox="0 0 24 40">${m.svg}</svg><svg class="occ" viewBox="0 0 24 24">${occ.svg}</svg></span></div>`;
  }
  function pageHtml() {
    const n = R.tooth, it = H.itemsOf(n), all = H.findings();
    const missing = all.find((c) => c.visual === 'missing');
    const list = all.filter((c) => c !== missing);
    const big = list.slice(0, 8), rest = list.slice(8);
    const onIds = new Set(it.dx.map((d) => d.catalog_id));
    const chip = (c, k) => `<button type="button" class="dxr-f ${onIds.has(c.id) ? 'on' : ''}" data-x="pick" data-id="${c.id}" style="--c:${esc(c.color || '#8b5e34')}" ${H.canEdit ? '' : 'disabled'}>${k ? `<kbd>${k}</kbd>` : ''}<i></i><span>${esc(c.name)}</span></button>`;
    const here = [
      ...it.dx.map((d) => `<span class="dxr-here" style="--c:${esc(d.color || '#8b5e34')}"><i></i><span class="dxr-ht">${esc(d.name)}${d.surfaces ? ` <small>${esc(surfLabel(n, d.surfaces))}</small>` : ''}${d.waiting ? ` <small class="muted">· ${esc(t('dxrWaiting'))}</small>` : ''}</span>${mine.has(d.id) && H.canEdit ? `<button type="button" class="dxr-x" data-x="remove" data-id="${esc(d.id)}" aria-label="${esc(t('remove'))}" title="${esc(t('remove'))}">×</button>` : ''}</span>`),
      ...it.tx.map((x) => `<span class="dxr-here tx" style="--c:${esc(x.color || '#98989d')}"><i></i>${esc(x.name)} <small>${esc(x.status)}</small></span>`),
    ];
    // the surfaces of the finding chosen last on this tooth
    const last = it.dx.find((d) => d.id === lastAdded[n]);
    const surf = last && H.surfaces && H.canEdit && last.visual !== 'missing' ? `<div class="dxr-surf" role="group" aria-label="${esc(t('surfacesLbl'))}"><span>${esc(t('dxrSurfFor', last.name))}</span>${['M', 'O', 'D', 'B', 'L'].map((k) => {
      const on = String(last.surfaces || '').includes(k);
      return `<button type="button" class="${on ? 'on' : ''}" data-x="surf" data-id="${esc(last.id)}" data-s="${k}" aria-pressed="${on}" title="${esc(t('surf_' + k))}">${esc(surfLabel(n, k))}</button>`; }).join('')}</div>` : '';
    const has = it.dx.length > 0;
    const nextLbl = R.index === R.order.length - 1 ? t('dxrToSummary') : has ? t('dxrNext') : t('dxrHealthy');
    return [`<div class="dxr-page" data-t="${n}">
      <div class="dxr-top"><div class="dxr-num" aria-live="polite"><small>${esc(t('tooth'))}</small><b>${esc(TN(n))}</b><span>${esc(t(quadName(n)))}</span></div>${toothHtml(n, it)}</div>
      <div class="dxr-heres">${here.join('') || `<span class="muted">${esc(t('dxrNothingYet'))}</span>`}</div>
      ${H.canEdit ? '' : `<p class="dxr-locked">${esc(t('dxrLocked'))}</p>`}
      <div class="dxr-fs">${big.map((c, k) => chip(c, k + 1)).join('')}${missing ? `<button type="button" class="dxr-f miss ${onIds.has(missing.id) ? 'on' : ''}" data-x="pick" data-id="${missing.id}" style="--c:${esc(missing.color || '#8e8e93')}" ${H.canEdit ? '' : 'disabled'}><kbd>M</kbd><i></i><span>${esc(missing.name)}</span></button>` : ''}</div>
      ${rest.length ? `<button type="button" class="dxr-more" data-x="more" aria-expanded="${more}">${esc(more ? t('dxrLess') : t('dxrMore', rest.length))}</button>${more ? `<div class="dxr-fs small">${rest.map((c) => chip(c, '')).join('')}</div>` : ''}` : ''}
      ${surf}
    </div>`, `<div class="dxr-foot"><button type="button" class="btn ghost dxr-back" data-x="back" ${R.index === 0 ? 'disabled' : ''}>${esc(t('dxrBack'))}</button>
      <button type="button" class="btn dxr-next ${has ? '' : 'green'}" data-x="next">${esc(nextLbl)}</button></div>
    <p class="dxr-keys">${esc(t('dxrKeys'))}</p>`];
  }
  function summaryHtml() {
    const withDx = R.order.filter((n) => H.itemsOf(n).dx.length), healthy = R.order.filter((n) => R.isSeen(n) && !H.itemsOf(n).dx.length);
    const unseen = R.order.filter((n) => !R.isSeen(n) && !H.itemsOf(n).dx.length);
    const row = (n) => { const it = H.itemsOf(n);
      return `<button type="button" class="dxr-sum-row" data-x="jump" data-t="${n}"><b>${esc(TN(n))}</b><span>${it.dx.map((d) => `<em style="--c:${esc(d.color || '#8b5e34')}"><i></i>${esc(d.name)}${d.surfaces ? ' ' + esc(surfLabel(n, d.surfaces)) : ''}</em>`).join('')}</span></button>`; };
    return [`<div class="dxr-page dxr-sum"><h2>${esc(t('dxrSummary'))}</h2>
      <p class="dxr-counts"><span>${esc(t('dxrCountDx', withDx.length))}</span><span>${esc(t('dxrCountOk', healthy.length))}</span>${unseen.length ? `<span class="warn">${esc(t('dxrCountUnseen', unseen.length))}</span>` : ''}</p>
      ${withDx.length ? `<div class="dxr-sum-list">${withDx.map(row).join('')}</div>` : `<p class="muted">${esc(t('dxrAllHealthy'))}</p>`}
      ${unseen.length ? `<p class="muted small-note">${esc(t('dxrUnseenList', unseen.map((n) => TN(n)).join(', ')))}</p>` : ''}
      <p class="muted small-note">${esc(t('dxrFixHint'))}</p></div>`, `<div class="dxr-foot"><button type="button" class="btn ghost" data-x="back">${esc(t('dxrBack'))}</button><button type="button" class="btn green" data-x="finish">${esc(t('dxrFinish'))}</button></div>`];
  }
  function paint() {
    if (!root || !R) return;
    const pos = R.atSummary ? t('dxrSummary') : t('dxrProgress', R.index + 1, R.order.length);
    const sets = H.set !== 'permanent' ? `<span class="choice dxr-sets">${dxrSets().map((k) => `<button type="button" class="choice-btn ${R.set === k ? 'on' : ''}" data-x="set" data-v="${k}" aria-pressed="${R.set === k}">${esc(t('dent_' + k))}</button>`).join('')}</span>` : '';
    const parts = R.atSummary ? summaryHtml() : pageHtml();
    const hadFocus = root.contains(document.activeElement) ? (document.activeElement.dataset || {}).x : null;
    const scrollY = q('.dxr-body') ? q('.dxr-body').scrollTop : 0, same = q('.dxr-page') && q('.dxr-page').dataset.t === String(R.tooth);
    root.innerHTML = `<div class="dxr-card">
      <div class="dxr-bar"><div class="dxr-title"><b>${esc(t('dxrTitle'))}</b><small>${esc(H.name || '')}</small></div>
        <span class="dxr-pos">${esc(pos)}</span>${sets}
        ${R.atSummary ? '' : `<button type="button" class="btn ghost small" data-x="summary">${esc(t('dxrSummary'))}</button>`}
        <button type="button" class="icon-btn dxr-close" data-x="close" aria-label="${esc(t('dxrClose'))}" title="${esc(t('dxrClose'))}">×</button></div>
      <div class="dxr-prog"><i style="width:${Math.round((R.seen.length / R.order.length) * 100)}%"></i></div>
      ${mapHtml()}
      <div class="dxr-body">${parts[0]}</div>${parts[1]}</div>`;
    // the keyboard focus stays in the round (on the same kind of button, else on Next) so Tab and the screen reader keep their place
    if (hadFocus) { const f = q(`[data-x="${hadFocus}"]:not(:disabled)`) || q('[data-x="next"]') || q('[data-x="finish"]'); if (f) f.focus({ preventScroll: true }); }
    if (same) q('.dxr-body').scrollTop = scrollY;
    else { const p = q('.dxr-page'); if (p) { p.classList.add('in'); } }
  }

  // ---- moving
  async function leaveThen(fn) {
    const n = R.tooth;
    fn();
    more = false;
    keep(); paint();
    if (n && n !== R.tooth && H.leave) { try { await H.leave(n); } catch (e) { H.toast(errorOf(e), true); } }
  }
  const errorOf = (e) => (typeof errorText === 'function' ? errorText(e) : t('errorGeneric'));
  const next = () => leaveThen(() => R.next());
  const back = () => leaveThen(() => { if (R.atSummary) R.jump(R.order[R.order.length - 1]); else R.back(); });

  async function pick(id) {
    if (!H.canEdit || R.atSummary) return;
    const n = R.tooth, c = H.findings().find((x) => x.id === id);
    if (!c) return;
    const already = H.itemsOf(n).dx.find((d) => d.catalog_id === id);
    if (already) {   // chosen again: a finding added in this round comes off again; one recorded before stays (the chart can change it)
      if (mine.has(already.id) && already.id === lastAdded[n]) return remove(already.id);
      return H.toast(t('dxrAlready'));
    }
    const key = `${n}|${id}`;
    if (inflight.has(key)) return;
    inflight.add(key); busy++;
    try {
      const r = await R.pick(id);
      if (r && r.id != null) { lastAdded[n] = r.id; mine.add(r.id); }
      keep(); paint();
      // a missing tooth needs nothing else: go on to the next one
      if (c.visual === 'missing' && R.tooth === n) next();
    } catch (e) { H.toast(errorOf(e), true); } finally { busy--; inflight.delete(key); }
  }
  async function remove(id) {
    if (!mine.has(id)) return;
    try { await H.remove(id); mine.delete(id); if (lastAdded[R.tooth] === id) delete lastAdded[R.tooth]; paint(); } catch (e) { H.toast(errorOf(e), true); }
  }
  async function surf(id, k) {
    const d = H.itemsOf(R.tooth).dx.find((x) => String(x.id) === String(id));
    if (!d) return;
    const cur = String(d.surfaces || '');
    try { await H.surfaces(d.id, cur.includes(k) ? cur.replace(k, '') : cur + k); paint(); } catch (e) { H.toast(errorOf(e), true); }
  }
  function finish() {
    try { H.store.clear(); } catch { /* storage unavailable */ }
    R = null;
    const h = H;
    window.removeEventListener('keydown', onKey, true);
    if (root) { root.remove(); root = null; }
    document.body.classList.remove('dxr-open');
    if (!document.querySelector('.modal-back')) document.body.classList.remove('overlay-open');
    h.toast(t('dxrDone'));
    if (h.onClose) h.onClose();
  }

  function onClick(e) {
    const b = e.target.closest('[data-x]');
    if (!b || b.disabled) return;
    const x = b.dataset.x;
    if (x === 'resume') { const s = root._saved; root.innerHTML = ''; return begin({ set: s.set, tooth: s.tooth, seen: s.seen }); }
    if (x === 'restart') { root.innerHTML = ''; return begin({ set: H.set }); }
    if (x === 'close') return close(false);
    if (!R) return;
    if (x === 'next') return next();
    if (x === 'back') return back();
    if (x === 'jump') return leaveThen(() => R.jump(b.dataset.t));
    if (x === 'summary') return leaveThen(() => R.summary());
    if (x === 'finish') return finish();
    if (x === 'pick') return pick(Number(b.dataset.id));
    if (x === 'remove') return remove(isNaN(Number(b.dataset.id)) ? b.dataset.id : Number(b.dataset.id));
    if (x === 'surf') return surf(b.dataset.id, b.dataset.s);
    if (x === 'more') { more = !more; return paint(); }
    if (x === 'set' && b.dataset.v !== R.set) {   // another set of teeth: the round goes on from the same tooth when it is in the new set
      const n = R.tooth, seen = R.seen;
      R = createDxRound({ set: b.dataset.v, start: n && dxrOrder(b.dataset.v).includes(n) ? n : null, seen, add: (m, id) => H.add(m, id) });
      keep(); return paint();
    }
  }
  // keys: Enter or Space = healthy / next, Backspace = back, the arrows follow the reading direction (as the swipe), 1-8 the findings,
  // M a missing tooth, Escape closes (the round is kept)
  function onKey(e) {
    if (!root) return;
    // the app's own shortcuts (Ctrl/Cmd+K finds a patient...) would work behind the round: they wait until it is closed
    if (e.ctrlKey || e.metaKey) { e.stopPropagation(); return; }
    if (e.altKey) return;
    if (document.querySelector('.modal-back')) return;   // a question on top of the round (Undo, a confirmation) gets its own keys
    const tag = (e.target && e.target.tagName) || '';
    if (/^(INPUT|TEXTAREA|SELECT)$/.test(tag)) return;
    const k = e.key, fwd = rtl() ? 'ArrowLeft' : 'ArrowRight', bwd = rtl() ? 'ArrowRight' : 'ArrowLeft';
    let done = true;
    if (k === 'Escape') close(false);
    else if (!R) done = false;
    else if (k === 'Enter' || k === ' ' || k === fwd) { if (k === 'Enter' && e.target.closest && e.target.closest('.dxr [data-x]:not([data-x="next"])')) done = false; else if (R.atSummary) { if (k !== fwd) finish(); } else next(); }
    else if (k === 'Backspace' || k === bwd) back();
    else if (/^[1-8]$/.test(k) || /^Digit[1-8]$/.test(e.code) || /^Numpad[1-8]$/.test(e.code)) {
      const d = Number((/[1-8]/.exec(/^[1-8]$/.test(k) ? k : e.code) || [])[0]);
      const c = H.findings().filter((f) => f.visual !== 'missing')[d - 1];
      if (c) pick(c.id); else done = false;
    } else if (e.code === 'KeyM') { const c = H.findings().find((f) => f.visual === 'missing'); if (c) pick(c.id); else done = false; }
    else done = false;
    if (done) { e.preventDefault(); e.stopPropagation(); }
  }
  // a swipe turns the page like a book in the screen's language: towards the start of the line for the next tooth
  function onTouchStart(e) {
    if (e.touches.length !== 1 || e.target.closest('.dxr-map')) { touch = null; return; }
    touch = { x: e.touches[0].clientX, y: e.touches[0].clientY, at: Date.now() };
  }
  function onTouchEnd(e) {
    if (!touch || !R) return;
    const c = e.changedTouches[0], dx = c.clientX - touch.x, dy = c.clientY - touch.y, fast = Date.now() - touch.at < 600;
    touch = null;
    if (Math.abs(dx) < 60 || Math.abs(dx) < Math.abs(dy) * 1.5 || !fast) return;
    const forward = rtl() ? dx > 0 : dx < 0;
    if (forward) { if (!R.atSummary) next(); } else back();
  }

  return { open, close: () => close(false), drop: () => { close(true, true); H = null; }, get isOpen() { return !!root; }, repaint: () => { if (root && R) paint(); }, get round() { return R; }, get busy() { return busy > 0; } };
})();
