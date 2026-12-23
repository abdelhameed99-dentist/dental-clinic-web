'use strict';
// CLN-11b: the diagnosis round on the phone (the screen and its logic are shared with the computer: shared/dx-round.js).
// The phone cannot write to the clinic's database itself: what is chosen on a tooth waits on the phone (sealed with the clinic key, so it
// survives the app being closed) until the page of that tooth is left, then goes to the computer as one request per finding, done there
// with the rights of this phone's account (the diagnosis right), like the front desk's requests. Until the computer's new copy shows it,
// the finding is marked as on its way.
// CLN-11c: a finding keeps one id from the moment it is chosen ('d' + the id of the request that will add it), so it can still be taken
// off, or given other surfaces, after its page was left, as on the computer: while its request still waits on the phone it is simply taken
// back; once sent, the phone asks the computer to correct the finding added by that request (dx_remove / dx_surf, only its own findings).

const DXR_DRAFT = 'dxr-draft';   // { pid, items: [{ id, tooth, catalog_id, surfaces }] } sealed
const DXR_STATE = 'dxr-state';   // pid -> where the round stopped (tooth numbers), sealed too
const DXR_SENT = 'dxr-sent';     // CLN-11c: the findings sent in this round, with surface changes not sent yet, sealed too
A.dxr = { draft: null, state: {}, sent: {} };   // sent: finding id -> { uuid, pid, tooth, catalog_id, surfaces, dirty, pendAt, gone, rm }

async function dxrLoad() {
  try { const b = await Platform.kv.get(DXR_STATE); A.dxr.state = (b && A.keys ? await DCRMCrypto.openJson(A.keys, 'dxr-state', b) : null) || {}; } catch { A.dxr.state = {}; }
  try {
    const b = await Platform.kv.get(DXR_DRAFT);
    A.dxr.draft = b && A.keys ? await DCRMCrypto.openJson(A.keys, 'dxr-draft', b) : null;
  } catch { A.dxr.draft = null; }
  try { const b = await Platform.kv.get(DXR_SENT); A.dxr.sent = (b && A.keys ? await DCRMCrypto.openJson(A.keys, 'dxr-sent', b) : null) || A.dxr.sent || {}; } catch { A.dxr.sent = A.dxr.sent || {}; }
  for (const [id, e] of Object.entries(A.dxr.sent)) if (!e.dirty && !(Date.now() - (e.at || 0) < 2 * 86400000)) delete A.dxr.sent[id];   // (only a short memory)
}
const dxrSaveSent = () => (A.keys ? DCRMCrypto.sealJson(A.keys, 'dxr-sent', A.dxr.sent).then((b) => Platform.kv.set(DXR_SENT, b)) : Promise.resolve()).catch(() => {});
async function dxrSaveDraft() {
  const d = A.dxr.draft;
  if (!d || !d.items.length) { A.dxr.draft = null; await Platform.kv.del(DXR_DRAFT); return; }
  if (!A.keys) return;   // WEB-23: the website's phone app has no phone key: the draft stays in memory (each finding is saved at once there anyway)
  await Platform.kv.set(DXR_DRAFT, await DCRMCrypto.sealJson(A.keys, 'dxr-draft', d));
}
const dxrSaveState = () => (A.keys ? DCRMCrypto.sealJson(A.keys, 'dxr-state', A.dxr.state).then((b) => Platform.kv.set(DXR_STATE, b)) : Promise.resolve()).catch(() => {});
// sends what waits for one tooth (or for all teeth, after the app was closed in the middle of a page). Each finding leaves the draft only
// once its request is in the outbox, so a failed send (the phone locked, storage full) loses nothing: it goes with the next round.
async function dxrSend(tooth) {
  const d = A.dxr.draft;
  if (!A.pairing) return;
  if (d) for (const x of d.items.filter((y) => tooth == null || y.tooth === tooth)) {
    const uuid = x.id.slice(1);
    await sendAction('dx_add', { patient_id: d.pid, tooth: x.tooth, catalog_id: x.catalog_id, surfaces: x.surfaces || '' }, uuid);
    if (A.dxr.draft !== d) return;   // (the phone was locked or erased meanwhile)
    A.dxr.sent[x.id] = { uuid, pid: d.pid, tooth: x.tooth, catalog_id: x.catalog_id, surfaces: x.surfaces || '', at: Date.now() };
    await dxrSaveSent();
    d.items = d.items.filter((y) => y !== x);
    await dxrSaveDraft();
  }
  // other surfaces chosen for a finding already sent from this tooth: one request when the page is left, with the last choice
  for (const e of Object.values(A.dxr.sent)) {
    if (!e.dirty || dxrGone(e) || (tooth != null && e.tooth !== tooth)) continue;
    await sendAction('dx_surf', { ref: e.uuid, surfaces: e.surfaces });
    e.dirty = false; e.pendAt = Date.now();   // (only once it is in the outbox: a failed send is tried again)
    await dxrSaveSent();
  }
}
// a sent finding taken back: still waiting on the phone -> its request is simply dropped; already sent -> the computer is asked to take it off
// (a surface correction still waiting for it goes too). Outbox.cancel refuses while a send is under way, so nothing taken back still arrives.
async function dxrUnsend(e) {
  if (await Outbox.cancel(e.uuid)) {
    const surf = A.desk.filter((x) => x.type === 'dx_surf' && x.args.ref === e.uuid).map((x) => x.uuid);
    for (const u of surf) await Outbox.cancel(u);
    A.desk = A.desk.filter((x) => x.uuid !== e.uuid && !surf.includes(x.uuid)); repaintDesk(); return;
  }
  e.rm = crypto.randomUUID();
  await dxrSaveSent();
  await sendAction('dx_remove', { ref: e.uuid }, e.rm);
}
// taken off on the phone, unless the computer refused it (the right was taken away meanwhile): then it shows again
const dxrGone = (e) => !!e && e.gone && !(e.rm && A.answers && A.answers[e.rm] && !A.answers[e.rm].ok);
// the surfaces the phone chose, while they are on their way; then the computer's (the doctor may change them on the chart)
const dxrSurf = (e, copySurf) => (e.dirty || (e.pendAt && Date.now() - e.pendAt < 120000 && (copySurf || '') !== e.surfaces) ? e.surfaces : copySurf);

function phoneDxHost() {
  const pid = A.pid;
  const live = () => (A.pid === pid && A.pdata ? A.pdata : null);   // the copy is read each time: a sync replaces it while the round is open
  const findings = () => ((A.agenda && A.agenda.catalog) || []).filter((c) => c.kind === 'finding' && !c.deleted)
    .sort((a, b) => (a.sort || 0) - (b.sort || 0) || a.id - b.id);
  const cat = (id) => findings().find((c) => c.id === id) || ((A.agenda && A.agenda.catalog) || []).find((c) => c.id === id) || {};
  const cname = (c) => (LANG === 'ar' ? c.name_ar || c.name_en : c.name_en || c.name_ar) || '';
  const draftOf = (n) => (A.dxr.draft && A.dxr.draft.pid === pid ? A.dxr.draft.items.filter((x) => x.tooth === n) : []);
  const P0 = A.pdata;
  const asItem = (x, extra = {}) => { const c = cat(x.catalog_id); return { catalog_id: x.catalog_id, name: cname(c), color: c.color, visual: c.visual, surfaces: x.surfaces || '', ...extra }; };
  const itemsOf = (n) => {
    const P = live();
    if (!P) return { dx: [], tx: [], marks: [] };
    const sent = Object.entries(A.dxr.sent).filter(([, e]) => e.pid === pid && e.tooth === n);
    const sentFor = (catalogId) => sent.find(([, e]) => e.catalog_id === catalogId);   // (a finding is on a tooth once: add() refuses a second)
    const copy = P.diagnoses.filter((d) => String(d.tooth) === n && dxLive(d) && !dxrGone((sentFor(d.catalog_id) || [])[1]))
      .map((d) => { const s = sentFor(d.catalog_id); return { id: s ? s[0] : d.id, catalog_id: d.catalog_id, name: dxName(d), color: d.color, visual: d.visual, surfaces: s ? dxrSurf(s[1], d.surfaces) : d.surfaces }; });
    const waiting = A.desk.filter((x) => x.type === 'dx_add' && x.args.patient_id === pid && String(x.args.tooth) === n && !copy.some((d) => d.catalog_id === x.args.catalog_id) && !dxrGone(A.dxr.sent['d' + x.uuid]))
      .map((x) => { const e = A.dxr.sent['d' + x.uuid]; return asItem({ ...x.args, surfaces: e ? e.surfaces : x.args.surfaces }, { id: 'd' + x.uuid, waiting: true }); });
    const mine = draftOf(n).map((x) => asItem(x, { id: x.id }));
    const dx = [...copy, ...waiting, ...mine];
    // the tooth drawing: the treatments of the copy, and the findings as this page lists them (one taken off is no longer drawn; new surfaces at once)
    const marks = [...(toothItems()[n] || []).filter((m) => m.status !== 'finding'), ...dx.map((d) => ({ visual: d.visual || 'generic', color: d.color || '#8b5e34', status: 'finding', surfaces: d.surfaces }))];
    return { dx, tx: P.treatments.filter((x) => String(x.tooth) === n).map((x) => ({ name: trName(x), color: x.color, status: t(txStatusKey(x.status)) })), marks };
  };
  return {
    // CLN-12: the teeth of the patient's age (the round adds any tooth that already has something recorded)
    name: P0.p.name, set: dentitionOf(P0.p, ageShown(P0.p)), age: ageShown(P0.p), canEdit: mayDo('diagnosis.edit'),
    recorded: () => { const P = live(); return P ? [...P.diagnoses, ...P.treatments].map((x) => x.tooth).filter(Boolean) : []; },
    findings: () => { const hid = new Set(A.desk.filter((x) => x.type === 'cat_hide').map((x) => x.args.id)); return findings().filter((c) => !hid.has(c.id)).map((c) => ({ id: c.id, name: cname(c), name_en: c.name_en, name_ar: c.name_ar, color: c.color, visual: c.visual })); },
    // CLN-12: the list of findings changed from the round: requests to the clinic, with the price list right (as on the computer)
    canEditList: mayDo('price.edit'),
    listAdd: (c) => sendAction('cat_add', { name_en: c.name_en, name_ar: c.name_ar, color: c.color, visual: c.visual }),
    listHide: (id) => sendAction('cat_hide', { id }),
    listWaiting: () => A.desk.filter((x) => x.type === 'cat_add' && !findings().some((c) => c.name_en === x.args.name_en || c.name_ar === x.args.name_ar))
      .map((x) => ({ name: LANG === 'ar' ? x.args.name_ar || x.args.name_en : x.args.name_en || x.args.name_ar, name_en: x.args.name_en, name_ar: x.args.name_ar })),
    itemsOf,
    add: async (n, id) => {
      if (itemsOf(n).dx.some((d) => d.catalog_id === id)) return null;
      if (!A.dxr.draft || A.dxr.draft.pid !== pid) { await dxrSend(); A.dxr.draft = { pid, items: [] }; }
      const x = { id: 'd' + crypto.randomUUID(), tooth: n, catalog_id: id, surfaces: '' };
      A.dxr.draft.items.push(x);
      await dxrSaveDraft();
      return { id: x.id };
    },
    remove: async (id) => {
      if (A.dxr.draft && A.dxr.draft.items.some((x) => x.id === id)) { A.dxr.draft.items = A.dxr.draft.items.filter((x) => x.id !== id); await dxrSaveDraft(); return; }
      const e = A.dxr.sent[id];
      if (e && !dxrGone(e)) { e.gone = true; e.rm = null; await dxrUnsend(e); }
    },
    surfaces: async (id, s) => {
      const x = A.dxr.draft && A.dxr.draft.items.find((y) => y.id === id);
      if (x) { x.surfaces = s; await dxrSaveDraft(); return; }
      const e = A.dxr.sent[id];
      if (e && !dxrGone(e)) { e.surfaces = s; e.dirty = true; await dxrSaveSent(); }
    },
    leave: (n) => dxrSend(n),
    store: {
      get: () => A.dxr.state[pid] || null,
      set: (v) => { A.dxr.state[pid] = v; dxrSaveState(); },
      clear: () => { delete A.dxr.state[pid]; dxrSaveState(); },
    },
    toast,
    onClose: () => { backDrop('dxr'); if (A.pid === pid && A.screen === 'patient' && A.tab === 'chart' && $('#tab-body')) $('#tab-body').innerHTML = tabBody(); },
  };
}

ACT.dxRound = async () => {
  await dxrLoad();
  await dxrSend().catch(() => {});   // what was left waiting when the app was closed in the middle of a tooth goes now
  backPush('dxr');
  DxRound.open(phoneDxHost());
};
Back.on.dxr = () => DxRound.close();
// leaving the app in the middle of a tooth: what was chosen on it is kept sealed; after a minute away it is sent (a quick look at another
// app and back changes nothing, so the surfaces can still be chosen); if the phone stops the app, it goes with the next round
let dxrAway = null;
document.addEventListener('visibilitychange', () => {
  clearTimeout(dxrAway);
  if (document.hidden && DxRound.isOpen) dxrAway = setTimeout(() => { if (DxRound.isOpen && DxRound.round && DxRound.round.tooth) dxrSend(DxRound.round.tooth).catch(() => {}); }, 60000);
});
// the phone locks or is erased: the round closes with nothing sent and nothing left on the screen (a waiting finding stays sealed)
function dxrForget() { clearTimeout(dxrAway); if (typeof DxRound !== 'undefined') DxRound.drop(); A.dxr = { draft: null, state: {}, sent: {} }; }
