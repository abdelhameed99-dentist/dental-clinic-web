'use strict';
// BAK-01: Settings > Backup & data on the website: the daily backup copy the clinic's Google script keeps (one file in the clinic's Google account,
// replaced each day). Shows when it was made, makes one now, and puts it back (the doctor, with his password). The work is in the script
// (sheets/apps-script/Code.js) and main/replica/index.js.

function cloudBackupCard() {
  return `<section class="card c-green wide-card" id="cloudbackup-card"><h3><span class="ico" style="background:linear-gradient(135deg,var(--green),var(--teal))">${icon('download')}</span>${t('cbTitle')}</h3>
    <p class="muted">${t('cbIntro')}</p><div id="cloudbackup-body"><p class="muted">…</p></div></section>`;
}

let CLOUDBACKUP = null;   // the last answer, so the buttons know the date shown and whether a warning is waiting
async function loadCloudBackup() {
  const el = $('#cloudbackup-body'); if (!el) return;
  const st = await api.replicaStatus().catch(() => null);
  if (!st || !st.on) { el.innerHTML = `<p class="muted">${t('cbNotOn')}</p>`; return; }
  let b;
  try { b = await api.cloudBackupInfo(); } catch (e) { el.innerHTML = `<p class="error-line">${esc(errorText(e))}</p>`; return; }
  CLOUDBACKUP = b;
  const doctor = ME && ME.role === 'doctor';
  el.innerHTML = `<p><b>${b.at ? t('cbLast', esc(fmtDateTime(b.at)), b.total) : t('cbNone')}</b></p>
    ${b.warning ? `<p class="error-line">${esc(t('cbShrank', b.warning.total, b.warning.before))}</p>` : ''}
    <div class="form-actions wrap">
      <button class="btn green" data-act="cloudBackupNow">${icon('download')}${b.warning ? t('cbAnyway') : t('cbNow')}</button>
      ${doctor && b.at ? `<button class="btn orange" data-act="cloudBackupRestore">${icon('upload')}${t('cbRestore')}</button>` : ''}
    </div>`;
}

register({
  cloudBackupNow: () => run(async () => {
    const r = await api.cloudBackupNow({ force: !!(CLOUDBACKUP && CLOUDBACKUP.warning) });
    toast(r.ok ? t('cbDone') : t('cbShrank', r.backup.warning.total, r.backup.warning.before), !r.ok);
    loadCloudBackup();
  }),
  cloudBackupRestore: () => run(async () => {
    const at = CLOUDBACKUP && CLOUDBACKUP.at; if (!at) return;
    const got = await modal(
      `<h3>${t('cbRestoreTitle', esc(fmtDateTime(at)))}</h3><p class="muted">${t('cbRestoreText')}</p>
       <label class="field">${t('authPassword')}<input id="cb-pw" type="password" dir="ltr" autocomplete="current-password"></label>
       <p class="error-line" id="cb-err" hidden></p>${modalButtons(t('cbRestore'))}`,
      async (e, o, close) => {
        const b = e.target.closest('[data-v]'); if (!b) return;
        if (b.dataset.v !== '1') return close(null);
        b.disabled = true;
        try { close(await api.cloudBackupRestore({ at, password: $('#cb-pw', o).value })); }
        catch (x) { const er = $('#cb-err', o); er.textContent = errorText(x); er.hidden = false; b.disabled = false; }
      },
      (o) => $('#cb-pw', o).focus());
    if (!got) return;
    toast(got.refused ? t('cbRestoredPart', got.changed, got.refused) : t('cbRestored', got.changed), !!got.refused);
    loadCloudBackup();
  }),
});
