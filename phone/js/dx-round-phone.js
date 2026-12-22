'use strict';
// CLN-11b: the diagnosis round on the phone (the screen and its logic are shared with the computer: shared/dx-round.js).
// The phone cannot write to the clinic's database itself: what is chosen on a tooth waits on the phone (sealed with the clinic key, so it
// survives the app being closed) until the page of that tooth is left, then goes to the computer as one request per finding, done there
// with the rights of this phone's account (the diagnosis right), like the front desk's requests. Until the computer's new copy shows it,
// the finding is marked as on its way.

const DXR_DRAFT = 'dxr-draft';   // { pid, items: [{ id, tooth, catalog_id, surfaces }] } sealed
const DXR_STATE = 'dxr-state';   // pid -> where the round stopped (tooth numbers), sealed too
A.dxr = { draft: null, state: {} };

async function dxrLoad() {
  try { const b = await Platform.kv.get(DXR_STATE); A.dxr.state = (b && A.keys ? await DCRMCrypto.openJson(A.keys, 'dxr-state', b) : null) || {}; } catch { A.dxr.state = {}; }
  try {
    const b = await Platform.kv.get(DXR_DRAFT);
    A.dxr.draft = b && A.keys ? await DCRMCrypto.openJson(A.keys, 'dxr-draft', b) : null;
  } catch { A.dxr.draft = null; }
}
async function dxrSaveDraft() {
  const d = A.dxr.draft;
  if (!d || !d.items.length) { A.dxr.draft = null; await Platform.kv.del(DXR_DRAFT); return; }
  await Platform.kv.set(DXR_DRAFT, await DCRMCrypto.sealJson(A.keys, 'dxr-draft', d));
}
const dxrSaveState = () => (A.keys ? DCRMCrypto.sealJson(A.keys, 'dxr-state', A.dxr.state).then((b) => Platform.kv.set(DXR_STATE, b)) : Promise.resolve()).catch(() => {});
// sends what waits for one tooth (or for all teeth, after the app was closed in the middle of a page). Each finding leaves the draft only
// once its request is in the outbox, so a failed send (the phone locked, storage full) loses nothing: it goes with the next round.
async function dxrSend(tooth) {
  const d = A.dxr.draft;
  if (!d || !A.pairing) return;
  for (const x of d.items.filter((y) => tooth == null || y.tooth === tooth)) {
    await sendAction('dx_add', { patient_id: d.pid, tooth: x.tooth, catalog_id: x.catalog_id, surfaces: x.surfaces || '' });
    if (A.dxr.draft !== d) return;   // (the phone was locked or erased meanwhile)
    d.items = d.items.filter((y) => y !== x);
    await dxrSaveDraft();
  }
}

function phoneDxHost() {
  const pid = A.pid;
  const live = () => (A.pid === pid && A.pdata ? A.pdata : null);   // the copy is read each time: a sync replaces it while the round is open
  const findings = () => ((A.agenda && A.agenda.catalog) || []).filter((c) => c.kind === 'finding' && !c.deleted)
    .sort((a, b) => (a.sort || 0) - (b.sort || 0) || a.id - b.id);
  const cat = (id) => findings().find((c) => c.id === id) || ((A.agenda && A.agenda.catalog) || []).find((c) => c.id === id) || {};
  const cname = (c) => (LANG === 'ar' ? c.name_ar || c.name_en : c.name_en || c.name_ar) || '';
  const draftOf = (n) => (A.dxr.draft && A.dxr.draft.pid === pid ? A.dxr.draft.items.filter((x) => x.tooth === n) : []);
  const P0 = A.pdata;
  const rows = chartRows(dentitionOf(P0.p, ageShown(P0.p)), [...P0.diagnoses, ...P0.treatments].map((x) => x.tooth).filter(Boolean));
  const asItem = (x, extra = {}) => { const c = cat(x.catalog_id); return { catalog_id: x.catalog_id, name: cname(c), color: c.color, visual: c.visual, surfaces: x.surfaces || '', ...extra }; };
  const itemsOf = (n) => {
    const P = live();
    if (!P) return { dx: [], tx: [], marks: [] };
    const copy = P.diagnoses.filter((d) => String(d.tooth) === n && dxLive(d))
      .map((d) => ({ id: d.id, catalog_id: d.catalog_id, name: dxName(d), color: d.color, visual: d.visual, surfaces: d.surfaces }));
    const waiting = A.desk.filter((x) => x.type === 'dx_add' && x.args.patient_id === pid && String(x.args.tooth) === n && !copy.some((d) => d.catalog_id === x.args.catalog_id))
      .map((x) => asItem(x.args, { id: 'w' + x.uuid, waiting: true }));
    const mine = draftOf(n).map((x) => asItem(x, { id: x.id }));
    const dx = [...copy, ...waiting, ...mine];
    const marks = [...(toothItems()[n] || []), ...[...waiting, ...mine].map((d) => ({ visual: d.visual || 'generic', color: d.color || '#8b5e34', status: 'finding', surfaces: d.surfaces }))];
    return { dx, tx: P.treatments.filter((x) => String(x.tooth) === n).map((x) => ({ name: trName(x), color: x.color, status: t(txStatusKey(x.status)) })), marks };
  };
  return {
    name: P0.p.name, set: rows.length > 2 ? 'mixed' : rows[0][2] ? 'primary' : 'permanent', canEdit: mayDo('diagnosis.edit'),
    findings: () => findings().map((c) => ({ id: c.id, name: cname(c), color: c.color, visual: c.visual })),
    itemsOf,
    add: async (n, id) => {
      if (itemsOf(n).dx.some((d) => d.catalog_id === id)) return null;
      if (!A.dxr.draft || A.dxr.draft.pid !== pid) { await dxrSend(); A.dxr.draft = { pid, items: [] }; }
      const x = { id: 'd' + crypto.randomUUID(), tooth: n, catalog_id: id, surfaces: '' };
      A.dxr.draft.items.push(x);
      await dxrSaveDraft();
      return { id: x.id };
    },
    remove: async (id) => { if (A.dxr.draft) { A.dxr.draft.items = A.dxr.draft.items.filter((x) => x.id !== id); await dxrSaveDraft(); } },
    surfaces: async (id, s) => { const x = A.dxr.draft && A.dxr.draft.items.find((y) => y.id === id); if (x) { x.surfaces = s; await dxrSaveDraft(); } },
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
function dxrForget() { clearTimeout(dxrAway); if (typeof DxRound !== 'undefined') DxRound.drop(); A.dxr = { draft: null, state: {} }; }
