'use strict';

// ---------- settings > customize (DR-10): show, hide and re-order the dashboard, the patient card and the details form ----------
// Every change is saved at once. Rows can be dragged, or moved with the arrows.

const layRow = (g, it, i, n) => `<div class="lay-row ${it.on ? '' : 'off'}" draggable="true" data-group="${g}" data-id="${it.id}">
    <span class="lay-grip" aria-hidden="true">⋮⋮</span><span class="lay-name">${esc(t(LAYOUT[g].label[it.id]))}</span>
    <span class="lay-tools">
      <button type="button" class="act" data-act="layMove" data-group="${g}" data-id="${it.id}" data-d="-1" ${i === 0 ? 'disabled' : ''} title="${esc(t('layUp'))}" aria-label="${esc(t('layUp'))}">▲</button>
      <button type="button" class="act" data-act="layMove" data-group="${g}" data-id="${it.id}" data-d="1" ${i === n - 1 ? 'disabled' : ''} title="${esc(t('layDown'))}" aria-label="${esc(t('layDown'))}">▼</button>
      ${LAYOUT[g].locked.includes(it.id) ? `<span class="pill gray lay-lock">${t('layAlways')}</span>`
    : `<label class="check lay-show"><input type="checkbox" data-chg="layShow" data-group="${g}" data-id="${it.id}" ${it.on ? 'checked' : ''}> ${t('layShow')}</label>`}
    </span></div>`;

function layoutPanel() {
  return `<p class="muted lay-intro">${t('layIntro')}</p><div class="grid2">${Object.keys(LAYOUT).map((g) => {
    const items = layoutItems(g);
    return `<section class="card lay-card" data-group="${g}"><h3><span class="ico" style="background:linear-gradient(135deg,var(--blue),var(--purple))">${icon('sliders')}</span>${t(LAYOUT[g].title)}</h3>
      <p class="muted small-note">${t(LAYOUT[g].hint)}</p>
      <div class="lay-list">${items.map((it, i) => layRow(g, it, i, items.length)).join('')}</div>
      <div class="form-actions"><button class="btn ghost small" data-act="layReset" data-group="${g}">${icon('undo')}${t('layReset')}</button></div></section>`;
  }).join('')}</div>
    <div class="form-actions"><button class="btn ghost" data-act="layResetAll">${icon('undo')}${t('layResetAll')}</button></div>`;
}

// moves `id` to just before (or after) `targetId`, or by `d` places when no target is given
async function layMove(g, id, { targetId, after, d } = {}) {
  const items = layoutItems(g);
  const from = items.findIndex((x) => x.id === id);
  if (from < 0) return;
  const [it] = items.splice(from, 1);
  let to;
  if (targetId) { const ti = items.findIndex((x) => x.id === targetId); to = ti < 0 ? from : ti + (after ? 1 : 0); } else to = Math.min(Math.max(from + d, 0), items.length);
  items.splice(to, 0, it);
  await layoutSet(g, items);
  paintSettingsBody(false);
}

register({
  layMove: (el) => run(() => layMove(el.dataset.group, el.dataset.id, { d: Number(el.dataset.d) })),
  layReset: (el) => run(async () => { await layoutSet(el.dataset.group, LAYOUT[el.dataset.group].ids.map((id) => ({ id, on: !(LAYOUT[el.dataset.group].off || []).includes(id) }))); toast(t('layResetDone')); paintSettingsBody(false); }),
  layResetAll: () => run(async () => {
    if (!await confirmDialog(t('layResetAllAsk'), t('layResetAll'))) return;
    SET.layout = ''; await api.setSetting('layout', ''); toast(t('layResetDone')); paintSettingsBody(false);
  }),
}, {
  layShow: (el) => run(async () => {
    const g = el.dataset.group;
    await layoutSet(g, layoutItems(g).map((x) => (x.id === el.dataset.id ? { ...x, on: el.checked } : x)));
    paintSettingsBody(false);
  }),
});

// ----- drag and drop (HTML5): rows can be dragged inside their own card only
let LAY_DRAG = null;
const layClear = () => document.querySelectorAll('.lay-row.drop-before, .lay-row.drop-after, .lay-row.dragging').forEach((r) => r.classList.remove('drop-before', 'drop-after', 'dragging'));
document.addEventListener('dragstart', (e) => {
  const r = e.target.closest && e.target.closest('.lay-row');
  if (!r) return;
  LAY_DRAG = { g: r.dataset.group, id: r.dataset.id };
  e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', r.dataset.id);
  r.classList.add('dragging');
});
document.addEventListener('dragover', (e) => {
  if (!LAY_DRAG) return;
  const r = e.target.closest && e.target.closest('.lay-row');
  if (!r || r.dataset.group !== LAY_DRAG.g || r.dataset.id === LAY_DRAG.id) return;
  e.preventDefault(); e.dataTransfer.dropEffect = 'move';
  const box = r.getBoundingClientRect(), after = e.clientY > box.top + box.height / 2;
  document.querySelectorAll('.lay-row.drop-before, .lay-row.drop-after').forEach((x) => x.classList.remove('drop-before', 'drop-after'));
  r.classList.add(after ? 'drop-after' : 'drop-before');
});
document.addEventListener('drop', (e) => {
  if (!LAY_DRAG) return;
  const r = e.target.closest && e.target.closest('.lay-row');
  const drag = LAY_DRAG; LAY_DRAG = null; layClear();
  if (!r || r.dataset.group !== drag.g || r.dataset.id === drag.id) return;
  e.preventDefault();
  const box = r.getBoundingClientRect();
  run(() => layMove(drag.g, drag.id, { targetId: r.dataset.id, after: e.clientY > box.top + box.height / 2 }));
});
document.addEventListener('dragend', () => { LAY_DRAG = null; layClear(); });
