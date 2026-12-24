'use strict';

// ---------- settings > backup: automatic encrypted backups, restore test, recovery key (SEC-06) ----------
function autoBackupCard() {
  return `<section class="card c-green wide-card" id="autobackup-card"><h3><span class="ico" style="background:linear-gradient(135deg,var(--green),var(--teal))">${icon('download')}</span>${t('autoTitle')}</h3>
    <p class="muted">${t('autoIntro')}</p><div id="autobackup-body"><p class="muted">…</p></div></section>`;
}

async function loadAutoBackup() {
  const el = $('#autobackup-body');
  if (!el) return;
  const s = await api.autoBackupStatus();
  const tst = s.test;
  el.innerHTML = `
    <label class="check"><input type="checkbox" data-chg="autotoggle" ${s.enabled ? 'checked' : ''}> ${t('autoOn')}</label>
    <p><b>${s.last ? t('autoLast', esc(fmtDateTime(s.last))) : t('autoNone')}</b>${s.count ? `<br><span class="muted">${t('autoCount', s.count, s.keep)}</span>` : ''}</p>
    <p class="muted">${t('autoFolder')}: <span class="path">${esc(s.dir)}</span></p>
    <p class="muted small-note">${t('autoFolderHint')}</p>
    ${s.error ? `<p class="error-line">${esc(errorText(s.error))}</p>` : ''}
    <p class="${tst && !tst.ok ? 'error-line' : ''}"><b>${t('autoTestTitle')}:</b> ${tst ? (tst.ok ? t('autoTestOk', esc(fmtDateTime(tst.at)), tst.patients, tst.photos) + (tst.warning ? ' ' + t('autoTestWarn', tst.warning) : '') : t('autoTestFail', esc(fmtDateTime(tst.at)), tst.error ? esc(errorText(tst.error)) : '')) : t('autoTestNone')}</p>
    <div class="form-actions wrap">
      <button class="btn green" data-act="autoRun">${icon('download')}${t('autoNow')}</button>
      <button class="btn ghost" data-act="autoTest">${icon('check')}${t('autoTestNow')}</button>
      <button class="btn ghost" data-act="autoPickDir">${icon('folder')}${t('autoChoose')}</button>
      <button class="btn ghost" data-act="autoKey">${icon('tag')}${t('autoKey')}</button>
      <button class="btn orange" data-act="autoRestore">${icon('upload')}${t('autoRestore')}</button>
    </div>`;
}

// shows or asks for the recovery key
function askKey({ title, hint, value = '', input = false, okLabel }) {
  return modal(`<p><b>${title}</b></p><p class="muted small-note">${hint}</p>
    ${input ? `<label class="field"><input id="m-key" class="mono" value="${esc(value)}" autocomplete="off" placeholder="XXXX-XXXX-XXXX-XXXX-XXXX-XXXX"></label>` : `<p class="recovery-key" id="m-key-show">${esc(value)}</p>`}
    <p class="error-line" id="m-err" hidden>${t('autoKeyNeeded')}</p>${modalButtons(okLabel)}`, (e, o, close) => {
    const b = e.target.closest('[data-v]');
    if (!b) return;
    if (b.dataset.v !== '1') return close(null);
    if (!input) return close(true);
    const v = $('#m-key', o).value.trim();
    if (v.replace(/[^A-Za-z0-9]/g, '').length < 20) { $('#m-err', o).hidden = false; return; }
    close(v);
  });
}

register({
  autoRun: () => run(async () => { const r = await api.autoBackupRun(); toast(t('autoDone', r.photos)); await loadAutoBackup(); }),
  autoTest: () => run(async () => {
    toast(t('autoTesting'));
    const r = await api.autoBackupTest();
    toast(r.ok ? t('autoTestPassed') : t('autoTestFail', fmtDateTime(r.at), r.error ? errorText(r.error) : ''));
    await loadAutoBackup();
  }),
  autoPickDir: () => run(async () => { const d = await api.autoBackupPickDir(); if (d) { toast(t('saved')); await loadAutoBackup(); } }),
  autoKey: () => run(async () => { await askKey({ title: t('autoKeyTitle'), hint: t('autoKeyHint'), value: await api.autoBackupKey(), okLabel: t('autoKeyDone') }); }),
  autoRestore: () => run(async () => {
    const file = await api.pickEncryptedBackup();
    if (!file) return;
    const key = await askKey({ title: t('autoRestoreKeyTitle'), hint: t('autoRestoreKeyHint'), value: await api.autoBackupKey(), input: true, okLabel: t('restoreOk') });
    if (!key) return;
    if (!(await confirmDialog(t('restoreConfirm'), t('restoreOk')))) return;
    await api.restoreEncryptedBackup(file, key);
    toast(t('restored'));
  }),
}, {
  autotoggle: (el) => run(async () => { await api.setSetting('auto_backup', el.checked ? '1' : '0'); SET.auto_backup = el.checked ? '1' : '0'; toast(t('saved')); await loadAutoBackup(); }),
});
