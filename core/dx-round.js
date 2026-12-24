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
  if (set === 'mixed' || set === 'both') { const a = quads('permanent'), b = quads('primary'); return a.flatMap((x, i) => [...x, ...b[i]]); }
  return quads('permanent').flat();
}
const dxrSets = () => ['permanent', 'primary', 'mixed', 'both'];   // (CLN-12: 'both' = both whole sets, for a tooth that came early or late)
// CLN-12: the teeth of a round by the patient's age. In a mixed mouth (6 to 12 years) each place in the mouth shows the one tooth that is
// usually there at that age: the adult tooth once it has usually come through, else the baby tooth (a place with no baby tooth and no adult
// tooth yet, such as the second molar of an 8 year old, is left out). The ages are the usual ones, by place 1 to 8, upper and lower.
const DXR_ERUPT = { upper: [7, 8, 11, 10, 11, 6, 12, 17], lower: [6, 7, 10, 10, 11, 6, 12, 17] };
const dxrIsTooth = (n) => { const v = Number(n), q = Math.floor(v / 10), p = v % 10; return Number.isInteger(v) && q >= 1 && q <= 8 && p >= 1 && p <= (q >= 5 ? 5 : 8); };
// where a tooth is in the round: its quadrant in the doctor's order, then its place from where the quadrant starts (a baby tooth right after
// the adult tooth of the same place)
const dxrKey = (n) => {
  const v = Number(n), q = Math.floor(v / 10), p = v % 10, aq = q > 4 ? q - 4 : q, qi = [2, 1, 3, 4].indexOf(aq);
  return qi * 20 + (aq === 2 || aq === 3 ? 8 - p : p - 1) * 2 + (q > 4 ? 1 : 0);
};
function dxrTeeth(set, age = null, recorded = []) {
  let order;
  if (set === 'mixed' && age != null && Number.isFinite(Number(age)) && Number(age) >= 0) {
    const a = Number(age);
    order = DXR_QUADS.permanent.flatMap(([q, from, to]) => DXR_RANGE(q, from, to).map((n) => {
      const pl = Number(n) % 10, e = DXR_ERUPT[q <= 2 ? 'upper' : 'lower'][pl - 1];
      return a >= e ? n : pl <= 5 ? String((q + 4) * 10 + pl) : null;
    }).filter(Boolean));
  } else order = dxrOrder(dxrSets().includes(set) ? set : 'permanent');
  // a tooth that already has something recorded is never left out of the round
  for (const n of [...new Set(recorded.map(String))].filter((x) => dxrIsTooth(x) && !order.includes(x))) {
    const k = order.findIndex((m) => dxrKey(m) > dxrKey(n));
    order.splice(k < 0 ? order.length : k, 0, n);
  }
  return order;
}

// Where a round stands: which tooth is on the screen, and which teeth were already gone through. `add` saves a finding and is always
// given the tooth that was on the screen when the finding was chosen, even if the page moves on before the saving has finished.
function createDxRound({ set = 'permanent', order: given = null, start = null, seen = [], add = async () => null }) {
  const order = Array.isArray(given) && given.length ? given.map(String) : dxrOrder(set);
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
    state: () => ({ v: 1, set, order, tooth: i >= order.length ? 'summary' : order[i], seen: r.seen, at: Date.now() }),
  };
  return r;
}
// CLN-12: findings a first examination often needs, offered in the round's list editor (added only when the doctor asks, never twice)
const DXR_SUGGESTED = [
  { name_en: 'Existing filling', name_ar: 'حشو موجود', visual: 'filling', color: '#5e5ce6' },
  { name_en: 'Existing crown', name_ar: 'تاج موجود', visual: 'crown', color: '#bf8f00' },
  { name_en: 'Root canal treated', name_ar: 'علاج عصب سابق', visual: 'rootcanal', color: '#ff375f' },
  { name_en: 'Root remnant', name_ar: 'بقايا جذر', visual: 'generic', color: '#a2845e' },
  { name_en: 'Periapical lesion', name_ar: 'التهاب حول الجذر', visual: 'generic', color: '#ff453a' },
  { name_en: 'Mobility', name_ar: 'حركة في السن', visual: 'generic', color: '#ff9f0a' },
  { name_en: 'Calculus or gingivitis', name_ar: 'جير أو التهاب لثة', visual: 'cleaning', color: '#30b0c7' },
  { name_en: 'Impacted tooth', name_ar: 'سن مدفون', visual: 'generic', color: '#64d2ff' },
  { name_en: 'Attrition or abrasion', name_ar: 'تآكل', visual: 'generic', color: '#98989d' },
  { name_en: 'Sensitivity', name_ar: 'حساسية', visual: 'generic', color: '#32d74b' },
  { name_en: 'Discoloration', name_ar: 'تغير لون', visual: 'generic', color: '#ac8e68' },
];
const dxrNameKey = (s) => String(s || '').trim().toLowerCase();
// the suggestions not in the list yet (by their English or Arabic name)
const dxrSuggestedMissing = (list) => {
  const have = new Set(list.flatMap((c) => [dxrNameKey(c.name_en), dxrNameKey(c.name_ar)]).filter(Boolean));
  return DXR_SUGGESTED.filter((x) => !have.has(dxrNameKey(x.name_en)) && !have.has(dxrNameKey(x.name_ar)));
};
// a kept round is offered again for a week; after that a new round starts from the first tooth
const DXR_KEEP_MS = 7 * 86400000;
function dxrSaved(raw, now = Date.now()) {
  let s = raw;
  if (typeof raw === 'string') { try { s = JSON.parse(raw); } catch { return null; } }
  if (!s || s.v !== 1 || !dxrSets().includes(s.set) || !(now - Number(s.at) < DXR_KEEP_MS)) return null;
  const order = Array.isArray(s.order) && s.order.length && s.order.length <= 52 && s.order.every(dxrIsTooth) ? s.order.map(String) : dxrOrder(s.set);
  if (s.tooth !== 'summary' && !order.includes(String(s.tooth))) return null;
  return { set: s.set, order, tooth: String(s.tooth), seen: (Array.isArray(s.seen) ? s.seen : []).map(String).filter((n) => order.includes(n)), at: Number(s.at) };
}

// whoever can only look (no diagnosis right) goes through the teeth without touching the kept round: someone else's stays where it was
const dxrStore = (store, canEdit) => (canEdit ? store : { get: () => null, set: () => {}, clear: () => {} });

if (typeof module === 'object' && module.exports) module.exports = { dxrOrder, dxrTeeth, createDxRound, dxrSaved, DXR_KEEP_MS, DXR_SUGGESTED, dxrSuggestedMissing, dxrStore };

// ---------------------------------------------------------------------------------------------------------------------------------
// The screen. A host gives:
//   name                  the patient's name (title)
//   set                   'permanent' | 'primary' | 'mixed' (what the chart shows)
//   age                   the patient's age in years, or null (CLN-12: a mixed mouth shows the teeth of that age)
//   recorded()            the teeth that already have something recorded (always in the round)
//   canEditList           may this account change the clinic's list of findings (the price list right)
//   listAdd(item)         adds a finding to the list: { name_en, name_ar, color, visual }; resolves when done
//   listHide(id)          takes a finding off the list (past records keep it)
//   listWaiting()         (optional) [{ name }] added on this device and not in the list yet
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
  let H = null, R = null, root = null, lastAdded = {}, busy = 0, touch = null, editing = false, askHide = null;
  let mine = new Set();   // the findings added in this round: only these can be taken off here (earlier ones are changed on the chart)
  const inflight = new Set();   // a finding being saved: a second tap on it does not save it twice
  const q = (s) => root && root.querySelector(s);
  const rtl = () => document.documentElement.dir === 'rtl';
  const quadName = (n) => 'dxrQ' + (((Math.floor(Number(n) / 10) - 1) % 4) + 1);   // upper right, upper left, lower left, lower right
  const kept = () => dxrStore(H.store, H.canEdit);
  const keep = () => { try { kept().set(R.state()); } catch { /* storage unavailable */ } };

  function open(host) {
    close(true);
    H = host; R = null; mine = new Set();
    const saved = dxrSaved(kept().get());
    if (saved) return askResume(saved);
    begin({ set: H.set });
  }
  const teethFor = (set) => dxrTeeth(set, H.age, H.recorded ? H.recorded() : []);
  function begin({ set, order = null, tooth = null, seen = [] }) {
    R = createDxRound({ set, order: order || teethFor(set), start: tooth, seen, add: (n, id) => H.add(n, id) });
    lastAdded = {}; mine = new Set(); editing = false;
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
    root.addEventListener('submit', onSubmit);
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
  // the small mouth map: the teeth of this round, upper row and lower row, the patient's right on the left. When a place has both its adult
  // and its baby tooth in the round, the baby teeth get rows of their own (as on the chart)
  function mapRows() {
    const place = (n) => Number(n) % 10, quad = (n) => Math.floor(Number(n) / 10), right = (n) => [1, 4, 5, 8].includes(quad(n)), upper = (n) => [1, 2, 5, 6].includes(quad(n));
    const both = R.order.some((n) => quad(n) > 4 && R.order.includes(String((quad(n) - 4) * 10 + place(n))));
    const side = (list) => [list.filter(right).sort((a, b) => place(b) - place(a) || quad(a) - quad(b)), list.filter((n) => !right(n)).sort((a, b) => place(a) - place(b) || quad(a) - quad(b))];
    const groups = both
      ? [(n) => upper(n) && quad(n) <= 4, (n) => upper(n) && quad(n) > 4, (n) => !upper(n) && quad(n) > 4, (n) => !upper(n) && quad(n) <= 4]
      : [upper, (n) => !upper(n)];
    return groups.map((g) => side(R.order.filter(g))).filter(([a, b]) => a.length + b.length);
  }
  function mapHtml() {
    const cell = (n) => {
      const it = H.itemsOf(n), dx = it.dx.length, gone = it.dx.some((d) => d.visual === 'missing');
      const cls = [n === R.tooth ? 'cur' : '', R.isSeen(n) ? 'seen' : '', dx ? 'has' : '', gone ? 'gone' : ''].join(' ');
      return `<button type="button" class="dxr-cell ${cls}" data-x="jump" data-t="${n}" aria-label="${esc(t('tooth'))} ${esc(TN(n))}" ${n === R.tooth ? 'aria-current="true"' : ''}>${esc(TN(n))}${dx ? `<i style="background:${esc(it.dx[0].color || '#8b5e34')}"></i>` : ''}</button>`;
    };
    const sets = `<span class="choice dxr-sets" role="group" aria-label="${esc(t('dxrTeethSet'))}">${dxrSets().map((k) => `<button type="button" class="choice-btn ${R.set === k ? 'on' : ''}" data-x="set" data-v="${k}" aria-pressed="${R.set === k}">${esc(t('dxrSet_' + k))}</button>`).join('')}</span>`;
    return `<div class="dxr-map" dir="ltr">${sets}<div class="dxr-rows">${mapRows().map(([a, b]) => `<div class="dxr-row"><span class="half r">${a.map(cell).join('')}</span><i class="mid"></i><span class="half l">${b.map(cell).join('')}</span></div>`).join('')}</div></div>`;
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
    const onIds = new Set(it.dx.map((d) => d.catalog_id));
    // CLN-12b: the missing tooth sits beside the tooth itself, always in sight (never in the list that may scroll)
    const missBtn = missing ? `<button type="button" class="dxr-f miss ${onIds.has(missing.id) ? 'on' : ''}" data-x="pick" data-id="${missing.id}" style="--c:${esc(missing.color || '#8e8e93')}" ${H.canEdit ? '' : 'disabled'}><kbd>M</kbd><i></i><span>${esc(missing.name)}</span></button>` : '';
    const chip = (c, k) => `<button type="button" class="dxr-f ${onIds.has(c.id) ? 'on' : ''}" data-x="pick" data-id="${c.id}" style="--c:${esc(c.color || '#8b5e34')}" ${H.canEdit ? '' : 'disabled'}>${k ? `<kbd>${k}</kbd>` : ''}<i></i><span>${esc(c.name)}</span></button>`;
    const here = [
      ...it.dx.map((d) => `<span class="dxr-here" style="--c:${esc(d.color || '#8b5e34')}"><i></i><span class="dxr-ht">${esc(d.name)}${d.surfaces ? ` <small>${esc(surfLabel(n, d.surfaces))}</small>` : ''}${d.waiting ? ` <small class="muted">· ${esc(t('dxrWaiting'))}</small>` : ''}</span>${mine.has(d.id) && H.canEdit ? `<button type="button" class="dxr-x" data-x="remove" data-id="${esc(d.id)}" aria-label="${esc(t('remove'))}" title="${esc(t('remove'))}">×</button>` : ''}</span>`),
      ...it.tx.map((x) => `<span class="dxr-here tx" style="--c:${esc(x.color || '#98989d')}"><i></i>${esc(x.name)} <small>${esc(x.status)}</small></span>`),
    ];
    // the surfaces of the finding chosen last on this tooth
    const last = it.dx.find((d) => d.id === lastAdded[n]);
    // CLN-12: its place is kept on every tooth (empty when there is nothing to choose), so the findings below never move
    const surfOn = !!(last && H.surfaces && H.canEdit && last.visual !== 'missing');
    const surf = `<div class="dxr-surf ${surfOn ? '' : 'off'}" role="group" aria-label="${esc(t('surfacesLbl'))}" ${surfOn ? '' : 'aria-hidden="true"'}><span>${esc(surfOn ? t('dxrSurfFor', last.name) : t('surfacesLbl'))}</span>${['M', 'O', 'D', 'B', 'L'].map((k) => {
      const on = surfOn && String(last.surfaces || '').includes(k);
      return surfOn ? `<button type="button" class="${on ? 'on' : ''}" data-x="surf" data-id="${esc(last.id)}" data-s="${k}" aria-pressed="${on}" title="${esc(t('surf_' + k))}">${esc(surfLabel(n, k))}</button>` : `<button type="button" tabindex="-1" disabled>${esc(surfLabel(n, k))}</button>`; }).join('')}</div>`;
    const has = it.dx.length > 0;
    const nextLbl = R.index === R.order.length - 1 ? t('dxrToSummary') : has || !H.canEdit ? t('dxrNext') : t('dxrHealthy');   // only looking: nothing is marked healthy
    // CLN-12: a steady page. The tooth and what it has sit in a box of fixed height, the surfaces keep their place, and every finding is
    // always in the same spot (the list scrolls inside its own box when it is long), so the pointer can stay where it is from tooth to tooth
    return [`<div class="dxr-page steady" data-t="${n}">
      <div class="dxr-head"><div class="dxr-top"><div class="dxr-num" aria-live="polite"><small>${esc(t('tooth'))}</small><b>${esc(TN(n))}</b><span>${esc(t(quadName(n)))}</span></div>${toothHtml(n, it)}${missBtn}</div>
      <div class="dxr-heres">${here.join('') || `<span class="muted">${esc(t('dxrNothingYet'))}</span>`}</div></div>
      ${H.canEdit ? '' : `<p class="dxr-locked">${esc(t('dxrLocked'))}</p>`}
      ${surf}
      <div class="dxr-fs-box"><div class="dxr-fs">${list.map((c, k) => chip(c, k < 8 ? k + 1 : '')).join('')}</div></div>
    </div>`, `<div class="dxr-foot"><button type="button" class="btn ghost dxr-back" data-x="back" ${R.index === 0 ? 'disabled' : ''}>${esc(t('dxrBack'))}</button>
      <button type="button" class="btn dxr-next ${has || !H.canEdit ? '' : 'green'}" data-x="next">${esc(nextLbl)}</button></div>
    <p class="dxr-keys">${esc(t('dxrKeys'))}</p>`];
  }
  // CLN-12: the list of findings, changed from the round (the bin button): take one off (past records keep it), add one, or add the usual ones
  function editHtml() {
    const all = H.findings(), waiting = H.listWaiting ? H.listWaiting() : [], sugg = dxrSuggestedMissing([...all, ...waiting]);
    // the missing tooth stays (the round's own button and the M key); taking one off asks once more on the same spot (a second tap)
    const row = (c) => `<li class="dxr-ed-row" style="--c:${esc(c.color || '#8b5e34')}"><i></i><span>${esc(c.name)}</span>${c.visual === 'missing' ? '' : String(askHide) === String(c.id)
      ? `<button type="button" class="btn small danger dxr-ed-yes" data-x="hide" data-id="${esc(c.id)}">${esc(t('dxrListHideYes'))}</button>`
      : `<button type="button" class="dxr-ed-hide" data-x="hide" data-id="${esc(c.id)}" aria-label="${esc(t('dxrListHide', c.name))}" title="${esc(t('dxrListHide', c.name))}">${typeof icon === 'function' ? icon('trash') : '×'}</button>`}</li>`;
    const sname = (x) => (typeof LANG !== 'undefined' && LANG === 'ar' ? x.name_ar : x.name_en);
    return [`<div class="dxr-page dxr-edit">
      <h2>${esc(t('dxrListTitle'))}</h2><p class="muted small-note">${esc(t('dxrListHint'))}</p>
      <ul class="dxr-ed-list">${all.map(row).join('')}${waiting.map((w) => `<li class="dxr-ed-row wait"><i></i><span>${esc(w.name)}</span><small class="muted">${esc(t('dxrWaiting'))}</small></li>`).join('')}</ul>
      <form class="dxr-ed-add" data-x="addform"><label>${esc(t('dxrListNameEn'))}<input name="en" maxlength="60" autocomplete="off" dir="auto"></label><label>${esc(t('dxrListNameAr'))}<input name="ar" maxlength="60" autocomplete="off" dir="auto"></label><button type="submit" class="btn">${esc(t('dxrListAdd'))}</button></form>
      ${sugg.length ? `<div class="dxr-ed-sh"><h3>${esc(t('dxrListSugg'))}</h3><button type="button" class="btn small dxr-ed-all" data-x="suggall">${esc(t('dxrListAddAll', sugg.length))}</button></div>
      <div class="dxr-ed-sugg">${sugg.map((x) => `<button type="button" class="dxr-ed-s" data-x="sugg" data-k="${esc(x.name_en)}" style="--c:${esc(x.color)}"><i></i>+ ${esc(sname(x))}</button>`).join('')}</div>` : ''}
    </div>`, `<div class="dxr-foot"><button type="button" class="btn" data-x="editdone">${esc(t('dxrListDone'))}</button></div>`];
  }
  function summaryHtml() {
    const withDx = R.order.filter((n) => H.itemsOf(n).dx.length), healthy = R.order.filter((n) => R.isSeen(n) && !H.itemsOf(n).dx.length);
    const unseen = R.order.filter((n) => !R.isSeen(n) && !H.itemsOf(n).dx.length);
    const row = (n) => { const it = H.itemsOf(n);
      return `<button type="button" class="dxr-sum-row" data-x="jump" data-t="${n}"><b>${esc(TN(n))}</b><span>${it.dx.map((d) => `<em style="--c:${esc(d.color || '#8b5e34')}"><i></i>${esc(d.name)}${d.surfaces ? ' ' + esc(surfLabel(n, d.surfaces)) : ''}</em>`).join('')}</span></button>`; };
    return [`<div class="dxr-page dxr-sum"><h2>${esc(t('dxrSummary'))}</h2>
      <p class="dxr-counts"><span>${esc(t('dxrCountDx', withDx.length))}</span>${H.canEdit ? `<span>${esc(t('dxrCountOk', healthy.length))}</span>` : ''}${unseen.length ? `<span class="warn">${esc(t('dxrCountUnseen', unseen.length))}</span>` : ''}</p>
      ${withDx.length ? `<div class="dxr-sum-list">${withDx.map(row).join('')}</div>` : `<p class="muted">${esc(t(H.canEdit ? 'dxrAllHealthy' : 'dxrNoneRecorded'))}</p>`}
      ${unseen.length ? `<p class="muted small-note">${esc(t('dxrUnseenList', unseen.map((n) => TN(n)).join(', ')))}</p>` : ''}
      <p class="muted small-note">${esc(t('dxrFixHint'))}</p></div>`, `<div class="dxr-foot"><button type="button" class="btn ghost" data-x="back">${esc(t('dxrBack'))}</button><button type="button" class="btn green" data-x="finish">${esc(t('dxrFinish'))}</button></div>`];
  }
  function paint() {
    if (!root || !R) return;
    const pos = R.atSummary ? t('dxrSummary') : t('dxrProgress', R.index + 1, R.order.length);
    const parts = editing ? editHtml() : R.atSummary ? summaryHtml() : pageHtml();
    const hadFocus = root.contains(document.activeElement) ? (document.activeElement.dataset || {}).x : null;
    const box = q('.dxr-fs-box') || q('.dxr-body'), scrollY = box ? box.scrollTop : 0, same = q('.dxr-page') && q('.dxr-page').dataset.t === String(R.tooth);
    const edScroll = editing && q('.dxr-edit') ? q('.dxr-body').scrollTop : null;
    const typed = editing && q('form[data-x="addform"]') ? { en: q('form[data-x="addform"]').elements.en.value, ar: q('form[data-x="addform"]').elements.ar.value, focus: (document.activeElement || {}).name } : null;
    root.innerHTML = `<div class="dxr-card">
      <div class="dxr-bar"><div class="dxr-title"><b>${esc(t('dxrTitle'))}</b><small>${esc(H.name || '')}</small></div>
        <span class="dxr-pos">${esc(pos)}</span>
        ${R.atSummary || editing ? '' : `<button type="button" class="btn ghost small" data-x="summary">${esc(t('dxrSummary'))}</button>`}
        ${H.canEditList && !editing ? `<button type="button" class="icon-btn dxr-bin" data-x="edit" aria-label="${esc(t('dxrListEdit'))}" title="${esc(t('dxrListEdit'))}">${typeof icon === 'function' ? icon('trash') : '🗑'}</button>` : ''}
        <button type="button" class="icon-btn dxr-close" data-x="close" aria-label="${esc(t('dxrClose'))}" title="${esc(t('dxrClose'))}">×</button></div>
      <div class="dxr-prog"><i style="width:${Math.round((R.seen.length / R.order.length) * 100)}%"></i></div>
      ${editing ? '' : mapHtml()}
      <div class="dxr-body ${editing || R.atSummary ? '' : 'fixed'}">${parts[0]}</div>${parts[1]}</div>`;
    // the keyboard focus stays in the round (on the same kind of button, else on Next) so Tab and the screen reader keep their place
    if (hadFocus) { const f = q(`[data-x="${hadFocus}"]:not(:disabled)`) || q('[data-x="next"]') || q('[data-x="finish"]'); if (f) f.focus({ preventScroll: true }); }
    if (typed && q('form[data-x="addform"]')) {   // (a repaint while typing a new finding keeps what was typed, and the cursor)
      const f = q('form[data-x="addform"]'); f.elements.en.value = typed.en; f.elements.ar.value = typed.ar;
      if (typed.focus === 'en' || typed.focus === 'ar') f.elements[typed.focus].focus({ preventScroll: true });
    }
    if (edScroll != null) q('.dxr-body').scrollTop = edScroll;
    else if (same && q('.dxr-fs-box')) q('.dxr-fs-box').scrollTop = scrollY;
    else if (same) q('.dxr-body').scrollTop = scrollY;
    else { const p = q('.dxr-page'); if (p) { p.classList.add('in'); } }
  }

  // ---- moving
  async function leaveThen(fn) {
    const n = R.tooth;
    fn();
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
    try { kept().clear(); } catch { /* storage unavailable */ }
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
    if (x === 'resume') { const s = root._saved; root.innerHTML = ''; return begin({ set: s.set, order: s.order, tooth: s.tooth, seen: s.seen }); }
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
    if (x === 'edit') { editing = true; askHide = null; return paint(); }
    if (x === 'editdone') { editing = false; askHide = null; return paint(); }
    if (x === 'hide') {
      const id = isNaN(Number(b.dataset.id)) ? b.dataset.id : Number(b.dataset.id);
      if (String(askHide) !== String(id)) { askHide = id; paint(); const y = q('[data-x="hide"].dxr-ed-yes'); if (y) y.focus({ preventScroll: true }); return; }
      askHide = null;
      return listDo(() => H.listHide(id));
    }
    if (x === 'sugg') { const it = DXR_SUGGESTED.find((y) => y.name_en === b.dataset.k); return it && listDo(() => H.listAdd({ ...it })); }
    if (x === 'suggall') return listDo(async () => { for (const it of dxrSuggestedMissing([...H.findings(), ...(H.listWaiting ? H.listWaiting() : [])])) await H.listAdd({ ...it }); });
    if (x === 'set' && b.dataset.v !== R.set) {   // another set of teeth: the round goes on from the same tooth when it is in the new set
      const n = R.tooth, seen = R.seen, order = teethFor(b.dataset.v);
      R = createDxRound({ set: b.dataset.v, order, start: n && order.includes(n) ? n : null, seen, add: (m, id) => H.add(m, id) });
      keep(); return paint();
    }
  }
  // keys: Enter or Space = healthy / next, Backspace = back, the arrows follow the reading direction (as the swipe), 1-8 the findings,
  // M a missing tooth, Escape closes (the round is kept)
  let listBusy = false;
  async function listDo(fn) {
    if (listBusy || !H.canEditList) return;
    listBusy = true;
    try { await fn(); } catch (e) { H.toast(errorOf(e), true); } finally { listBusy = false; if (root && R) paint(); }
  }
  function onSubmit(e) {
    const f = e.target.closest('form[data-x="addform"]');
    if (!f) return;
    e.preventDefault();
    const en = f.elements.en.value.trim().slice(0, 60), ar = f.elements.ar.value.trim().slice(0, 60);
    if (!en && !ar) { f.elements.en.focus(); return; }
    listDo(async () => { await H.listAdd({ name_en: en || ar, name_ar: ar || en, visual: 'generic', color: '#8b5e34' }); }).then(() => { const g = q('form[data-x="addform"] input'); if (g) g.focus(); });
  }
  function onKey(e) {
    if (!root) return;
    if (editing) { if (e.key === 'Escape') { if (askHide != null) askHide = null; else editing = false; paint(); e.preventDefault(); e.stopPropagation(); } else if (e.ctrlKey || e.metaKey) e.stopPropagation(); return; }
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
    if (e.touches.length !== 1 || editing || e.target.closest('.dxr-map')) { touch = null; return; }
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
