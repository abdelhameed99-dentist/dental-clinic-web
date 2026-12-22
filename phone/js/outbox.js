'use strict';
// PH-05: photos taken on the phone. A photo is resized, sealed with the sync key and kept (still sealed) in the cache until the computer
// has taken it, so nothing is lost when the clinic cannot be reached. The computer's answer decides what happens to it:
// taken -> forgotten here once the photo comes back in the copy; refused for good -> dropped with a notice; not now -> kept and tried again.

const Outbox = (() => {
  let running = null, again = null;   // the send under way (one at a time), and the one asked for while it runs
  const OUT = 'out:';
  const get = async (k) => (await Platform.kv.get(k)) || [];

  // the picture, as the phone sends it: at most 1600 px, JPEG (which also drops the location and other hidden details of the photo).
  // PH-16: 1600 px instead of 2000 and a little more compression: about half the bytes to send, still sharp for a clinical photo or an X-ray
  async function prepareImage(file) {
    let bmp;
    try { bmp = await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch {
      bmp = await new Promise((resolve, reject) => { const img = new Image(), url = URL.createObjectURL(file); img.onload = () => { URL.revokeObjectURL(url); resolve(img); }; img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('bad picture')); }; img.src = url; });
    }
    const w0 = bmp.width, h0 = bmp.height;
    if (!w0 || !h0) throw new Error('bad picture');
    const k = Math.min(1, 1600 / Math.max(w0, h0)), w = Math.round(w0 * k), h = Math.round(h0 * k);
    const canvas = document.createElement('canvas'); canvas.width = w; canvas.height = h;
    const ctx = canvas.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, w, h); ctx.drawImage(bmp, 0, 0, w, h);
    const blob = await new Promise((r) => canvas.toBlob(r, 'image/jpeg', 0.82));
    if (!blob || blob.size < 100) throw new Error('bad picture');
    // a small copy kept in memory only (never stored), shown in the patient's photos while the real one travels to the computer
    const tk = Math.min(1, 320 / Math.max(w, h)), small = document.createElement('canvas'); small.width = Math.round(w * tk); small.height = Math.round(h * tk);
    small.getContext('2d').drawImage(canvas, 0, 0, small.width, small.height);
    if (bmp.close) bmp.close();
    return { bytes: new Uint8Array(await blob.arrayBuffer()), width: w, height: h, preview: URL.createObjectURL(blob), thumb: small.toDataURL('image/jpeg', 0.7) };
  }

  // seals the photo for the computer and puts it in the outbox
  async function queue({ patient_id, category, tooth, situation, caption, jpeg, takenAt }) {
    const uuid = crypto.randomUUID(), name = `in-${uuid}`;
    const record = { v: 1, uuid, patient_id, category, tooth: tooth || '', situation: situation || '', caption: String(caption || '').trim().slice(0, 200), taken_at: new Date(takenAt || Date.now()).toISOString(), device_id: A.pairing.deviceId };
    await Platform.cache.put(OUT + name, await Sync.sealInbox(A.keys, record, jpeg));
    const l = await get('outbox'); l.push({ name, uuid, queued_at: Date.now() });
    await Platform.kv.set('outbox', l);
    await refresh();
    return { name, uuid };
  }

  // PH-17: something the phone asks the computer to do (already sealed): waits in the same outbox as the photos
  async function queueSealed({ name, uuid, bytes, type }) {
    await Platform.cache.put(OUT + name, bytes);
    const l = await get('outbox'); l.push({ name, uuid, kind: 'act', type, queued_at: Date.now() });
    await Platform.kv.set('outbox', l);
    await refresh();
    return { name, uuid };
  }
  // a request still waiting on the phone can be taken back (once it is sent, only the computer can undo it)
  async function cancel(uuid) {
    const l = await get('outbox'), it = l.find((x) => x.uuid === uuid);
    if (!it || running) return false;
    await Platform.cache.delete(OUT + it.name); await Platform.kv.set('outbox', l.filter((x) => x.uuid !== uuid));
    await refresh(); return true;
  }

  // tries to send everything waiting. Returns what happened; throws only when this phone was disconnected by the computer.
  // One send at a time: a send asked for while another runs waits for it, then sends what is still waiting (so a request queued in the
  // meantime goes at once instead of waiting for the next sync). The lists are read again before they are saved, so a request queued
  // while a send was under way is never wiped from them.
  async function flush() {
    if (!A.pairing) return { sent: 0, refused: 0, left: 0 };
    if (running) return (again = again || running.catch(() => {}).then(() => { again = null; return flush(); }));
    const mine = pass();
    running = mine;
    try { return await mine; } finally { if (running === mine) running = null; await refresh(); }
  }
  async function pass() {
    const out = { sent: 0, refused: 0, left: 0 };
    const done = new Set(), sentNow = [];
    for (const item of [...await get('outbox')]) {
      const bytes = await Platform.cache.get(OUT + item.name);
      if (!bytes) { done.add(item.name); continue; }
      try {
        const road = await Sync.putInbox({ http: Platform.http, roads: Sync.roadsFor(A.pairing, A.mode), token: A.pairing.token, name: item.name, bytes });
        // PH-17: over the clinic Wi-Fi the computer answers at once; by the internet the answer comes back in the next copy
        if (item.kind === 'act' && road === 'lan') { (A.answers = A.answers || {})[item.uuid] = { ok: true }; out.done = (out.done || 0) + 1; }
        else sentNow.push({ name: item.name, uuid: item.uuid, kind: item.kind || 'photo', sent_at: Date.now() });
        out.sent++;
      } catch (e) {
        if (e.code === 'revoked') throw e;
        if (e.code !== 'refused' && e.code !== 'too_large') break;      // not now (no connection, the computer is busy): keep it and try again later
        out.refused++;                                                  // refused for good: drop it
        A.pending = (A.pending || []).filter((x) => x.uuid !== item.uuid);   // PH-16: its small copy goes too
        if (item.kind === 'act') { (A.answers = A.answers || {})[item.uuid] = { ok: false, error: e.detail || 'refused' }; out.actRefused = (out.actRefused || []).concat(e.detail || 'refused'); }
      }
      await Platform.cache.delete(OUT + item.name); done.add(item.name);
    }
    const left = (await get('outbox')).filter((x) => !done.has(x.name));
    await Platform.kv.set('outbox', left);
    if (sentNow.length) await Platform.kv.set('sent', (await get('sent')).concat(sentNow));
    out.left = left.length;
    return out;
  }

  // a photo that came back in the computer's copy (it carries the id the phone gave it) is no longer "on the way"
  async function confirm() {
    const was = await get('sent');
    let sent = was;
    if (!sent.length || !A.copy) return;
    // PH-17: a request sent by the internet is answered in the copy (agenda.answers)
    for (const a of (A.agenda && A.agenda.answers) || []) { if (sent.some((x) => x.uuid === a.uuid)) (A.answers = A.answers || {})[a.uuid] = { ok: a.ok, error: a.error }; }
    sent = sent.filter((x) => x.kind !== 'act' || !(A.answers && A.answers[x.uuid]));
    const want = new Set(sent.filter((x) => x.kind !== 'act').map((x) => x.uuid));
    for (const e of A.index) { const b = await A.copy.patient(e.id); if (b) for (const ph of b.photos) want.delete(ph.uuid); if (!want.size) break; }
    sent = sent.filter((x) => (x.kind === 'act' || want.has(x.uuid)) && Date.now() - x.sent_at < 3 * 86400000);
    const gone = new Set(was.filter((x) => !sent.includes(x)).map((x) => x.name));
    await Platform.kv.set('sent', (await get('sent')).filter((x) => !gone.has(x.name)));   // (what was sent meanwhile stays)
    await refresh();
  }

  async function refresh() { const w = await get('outbox'), s = await get('sent'); A.outbox = { waiting: w.filter((x) => x.kind !== 'act').length, onTheWay: s.filter((x) => x.kind !== 'act').length, acts: w.filter((x) => x.kind === 'act').map((x) => x.uuid), actsSent: s.filter((x) => x.kind === 'act').map((x) => x.uuid) }; return A.outbox; }

  return { prepareImage, queue, queueSealed, cancel, flush, confirm, refresh };
})();
if (typeof module === 'object' && module.exports) module.exports = Outbox;   // (for the tests)
