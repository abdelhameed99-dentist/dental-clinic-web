'use strict';
// SEC-05: Settings > Backup & data > "Encrypt the database on this computer" (doctor only; each change asks the doctor's password).
// The real work is in main/db-crypt.js; this page only explains, asks and shows the recovery key once.

function dbCryptCard() {
  return `<section class="card wide-card" id="dbcrypt-card"><h3><span class="ico" style="background:linear-gradient(135deg,var(--indigo),var(--purple))">${icon('lock')}</span>${t('dbTitle')}</h3>
    <p class="muted">${t('dbIntro')}</p><p class="tg-privacy">${icon('alert')} ${t('dbLimits')}</p><div id="dbcrypt-body"><p class="muted">…</p></div></section>`;
}
async function loadDbCrypt() {
  const el = $('#dbcrypt-body'); if (!el) return;
  const s = await api.dbCryptStatus().catch(() => null);
  if (!s) { el.innerHTML = ''; return; }
  const why = !s.module ? t('dbCipherMissing') : !s.protectedStorage ? t('dbNoSafeStorage') : '';
  el.innerHTML = `<p><b>${s.on ? t('dbOnState') : t('dbOffState')}</b></p>
    ${s.error ? `<p class="error-line">${esc(t('dbLastError', STR[s.error] ? t(s.error) : s.error))}</p>` : ''}
    ${!s.on && why ? `<p class="muted">${esc(t('dbNotAvailable', why))}</p>` : ''}
    <p class="muted small-note">${t('dbRestartNote')}</p>
    <div class="form-actions">${s.on ? `<button class="btn ghost" data-act="dbCryptOff">${icon('lock')}${t('dbTurnOff')}</button>`
      : `<button class="btn" data-act="dbCryptOn" ${why ? 'disabled' : ''}>${icon('lock')}${t('dbTurnOn')}</button>`}</div>`;
}
// asks the doctor's password; `step(pw)` is tried with it and its error is shown in the same window
const askDbPassword = (title, text, okLabel, step) => modal(
  `<h3>${title}</h3><p class="muted">${text}</p>
   <label class="field">${t('authPassword')}<input id="db-pw" type="password" dir="ltr" autocomplete="current-password"></label>
   <p class="error-line" id="db-err" hidden></p>${modalButtons(okLabel)}`,
  async (e, o, close) => {
    const b = e.target.closest('[data-v]'); if (!b) return;
    if (b.dataset.v !== '1') return close(null);
    const pw = $('#db-pw', o).value;
    try { const r = await step(pw); close({ pw, r }); } catch (x) { const er = $('#db-err', o); er.textContent = errorText(x); er.hidden = false; }
  },
  (o) => $('#db-pw', o).focus());

register({
  dbCryptOn: () => run(async () => {
    const got = await askDbPassword(t('dbTurnOn'), t('dbAskPw'), t('dbTurnOn'), (pw) => api.dbCryptPrepare(pw));
    if (!got) return;
    const code = got.r.code;
    const go = await modal(`<h3>${t('dbCodeTitle')}</h3><p class="muted">${t('dbCodeText')}</p>
      <p class="db-code" dir="ltr">${esc(code)}</p>
      <div class="form-actions"><button class="btn ghost" type="button" data-copy="1">${icon('send')}${t('recoveryCopy')}</button></div>
      <label class="check"><input type="checkbox" id="db-wrote"> ${t('dbCodeOk')}</label>
      <p class="muted small-note">${t('dbRestartNote')}</p>${modalButtons(t('dbEncryptNow'))}`,
    (e, o, close) => {
      if (e.target.closest('[data-copy]')) { try { navigator.clipboard.writeText(code); toast(t('recoveryCopied')); } catch { /* on screen anyway */ } return; }
      const b = e.target.closest('[data-v]'); if (!b) return;
      if (b.dataset.v !== '1') return close(false);
      if (!$('#db-wrote', o).checked) { $('#db-wrote', o).closest('label').classList.add('shake'); return; }
      close(true);
    });
    if (!go) { await api.dbCryptCancel(); return; }
    toast(t('dbWorking'));
    await api.dbCryptOn(got.pw);   // the app closes and opens again
  }),
  dbCryptOff: () => run(async () => {
    // a wrong password is said in the window; a right one closes the app, which opens again with the ordinary file
    await askDbPassword(t('dbTurnOff'), t('dbOffConfirm'), t('dbTurnOff'), (pw) => { toast(t('dbWorking')); return api.dbCryptOff(pw); });
  }),
});
