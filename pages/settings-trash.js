'use strict';

// ---------- settings > recycle bin (SEC-07): deleted records wait here for 30 days ----------
let TRASH = [];

function trashPanel() {
  return `<section class="card"><h3><span class="ico" style="background:linear-gradient(135deg,var(--orange),var(--pink))">${icon('trash')}</span>${t('trashTitle')}</h3>
    <p class="muted">${t('trashIntro')}</p>
    <label class="check"><input type="checkbox" data-chg="trashKeepPhotos" ${SET.trash_keep_photos === '1' ? 'checked' : ''}> ${t('trashKeepPhotos')}</label>
    <div id="trash-list" class="table-scroll"></div></section>`;
}

function paintTrash() {
  const el = $('#trash-list');
  if (!el) return;
  el.innerHTML = TRASH.length ? `<table class="table trash-table"><thead><tr><th>${t('trashDeleted')}</th><th>${t('trashRecord')}</th><th>${t('trashPatient')}</th><th>${t('trashDaysLeft')}</th><th></th></tr></thead><tbody>
    ${TRASH.map((r) => `<tr data-trash="${r.id}"><td class="nowrap">${esc(fmtDateTime(r.deleted_at))}</td>
      <td><b>${esc(t('ent_' + r.entity))}</b> · ${esc(r.label || '')}${r.related ? `<br><small class="muted">${t('trashRelated', r.related)}</small>` : ''}</td>
      <td>${esc(r.patient_name || '')}</td><td class="num">${r.days_left}</td>
      <td class="acts"><button class="btn small" data-act="trashRestore" data-id="${r.id}">${icon('upload')}${t('trashRestore')}</button>
        <button class="btn ghost small danger-text" data-act="trashErase" data-id="${r.id}">${t('trashErase')}</button></td></tr>`).join('')}</tbody></table>`
    : `<p class="empty">${t('trashEmpty')}</p>`;
}

async function loadTrash() { TRASH = await api.listTrash(); paintTrash(); }

// An erasure request needs a written reason, which goes into the audit log.
function askErasure(item) {
  return modal(`<p>${t('eraseTitle', esc(item.label || ''))}</p><p class="muted small-note">${t('eraseHint')}</p>
    <label class="field"><span>${t('eraseReason')}</span><textarea id="m-reason" rows="3"></textarea></label>
    <p class="error-line" id="m-err" hidden>${t('eraseNeedReason')}</p>${modalButtons(t('eraseConfirm'), 'danger')}`, (e, o, close) => {
    const b = e.target.closest('[data-v]');
    if (!b) return;
    if (b.dataset.v !== '1') return close(null);
    const why = $('#m-reason', o).value.trim();
    if (why.length < 3) { $('#m-err', o).hidden = false; return; }
    close(why);
  });
}

register({
  trashRestore: (el) => run(async () => { await api.restoreTrash(num(el)); toast(t('trashRestored')); await loadTrash(); }),
  trashErase: (el) => run(async () => {
    const item = TRASH.find((r) => r.id === num(el));
    const why = await askErasure(item);
    if (!why) return;
    await api.eraseTrash(item.id, why); toast(t('trashErased')); await loadTrash();
  }),
}, {
  trashKeepPhotos: (el) => run(async () => { SET.trash_keep_photos = el.checked ? '1' : ''; await api.setSetting('trash_keep_photos', SET.trash_keep_photos); toast(t('saved')); }),
});
