'use strict';
// COM-10: Settings > Telegram (the doctor connects the clinic's bot) and the Telegram inbox (the front desk answers and books requests).

// ---- Settings > Connections > Telegram
let TG = null;
function telegramPanel() {
  return `<section class="card" id="tg-card"><h3><span class="ico" style="background:linear-gradient(135deg,var(--blue),var(--teal))">${icon('send')}</span>${t('tgTitle')}</h3><div id="tg-body"><p class="muted">…</p></div></section>`;
}
async function loadTelegram() {
  TG = await api.tgStatus().catch(() => null);
  const b = $('#tg-body'); if (!b) return;
  if (!TG) { b.innerHTML = `<p class="muted">${t('tgUnavailable')}</p>`; return; }
  // TG-01: on the website the bot is the clinic's Google script's
  const web = TG.where === 'google';
  if (web && TG.noSheet) { b.innerHTML = `<p class="muted">${t('tgIntroWeb')}</p><p class="tg-privacy">${icon('alert')} ${t('tgNoSheet')}</p>`; return; }
  const when = (iso) => { try { return new Date(iso).toLocaleString(loc(), { dateStyle: 'medium', timeStyle: 'short' }); } catch { return iso; } };
  const problem = TG.error === 'tg_no_timer' ? `<p class="tg-privacy">${icon('alert')} ${t('tgNoTimer')}</p>` : '';
  const sw = (k, label, hint) => `<label class="check tg-switch"><input type="checkbox" data-tgsw="${k}" ${TG[k] ? 'checked' : ''} ${TG.token ? '' : 'disabled'}> <span><b>${label}</b><br><small class="muted">${hint}</small></span></label>`;
  b.innerHTML = `<p class="muted">${t(web ? 'tgIntroWeb' : 'tgIntro')}</p>
    <ul class="tg-list"><li>${t('tgDoes1')}</li><li>${t('tgDoes2')}</li><li>${t('tgDoes3')}</li><li>${t('tgDoes4')}</li></ul>
    <p class="tg-privacy">${icon('alert')} ${t('tgPrivacy')}</p>
    ${TG.token ? `<p><b>${t('tgConnected', esc(TG.username ? '@' + TG.username : ''))}</b> · ${TG.running ? `<span class="pill ok">${t('tgRunning')}</span>` : `<span class="pill gray">${t('tgStopped')}</span>`}${TG.error ? ` <span class="pill late" title="${esc(TG.error)}">${t('tgError')}</span>` : ''}</p>
        ${web ? `${problem}${TG.stalled ? `<p class="tg-privacy">${icon('alert')} ${t('tgStalledWeb')}</p>` : ''}${TG.slow ? `<p class="tg-privacy">${icon('alert')} ${t('tgSlowWeb')}</p>` : ''}<p class="muted">${t('tgDelayWeb')}${TG.last ? `<br><small>${t('tgLastCheck', esc(when(TG.last)))}</small>` : ''}${TG.dayMin ? `<br><small>${t('tgUsedToday', TG.usedMin || 0, TG.dayMin)}</small>` : ''}</p>` : ''}
        ${sw('enabled', t('tgSwOn'), t('tgSwOnHint'))}${sw('reminders', t('tgSwRem'), t('tgSwRemHint'))}${sw('prices', t('tgSwPrices'), t('tgSwPricesHint'))}
        <div class="form-actions"><button class="btn ghost small danger-text" data-act="tgClear">${t('tgRemove')}</button></div>`
    : `<ol class="tg-steps"><li>${t('tgStep1')}</li><li>${t('tgStep2')}</li><li>${t(web ? 'tgStep3Web' : 'tgStep3')}</li></ol>
       <div class="form-row"><label class="field grow2"><span>${t('tgToken')}</span><input id="tg-token" type="password" autocomplete="off" spellcheck="false" placeholder="123456789:AA…"></label>
       <button class="btn" data-act="tgConnect">${t('tgConnect')}</button></div>`}`;
  b.querySelectorAll('[data-tgsw]').forEach((el) => el.addEventListener('change', () => run(async () => { TG = await api.tgConfigure({ [el.dataset.tgsw]: el.checked }); toast(t('saved')); loadTelegram(); })));
}

// ---- the inbox: a dashboard panel (each chat opens on the Chats page: pages/chats.js)
function tgRows(chats) {
  return chats.slice(0, 8).map((c) => `<div class="item"><button class="item-open" data-act="tgOpen" data-key="${esc(c.patient_id && c.patient_name ? `p${c.patient_id}` : `t${c.chat_id}`)}">${avatar(c.patient_name || c.first_name || 'T')}
    <span class="item-main"><b>${esc(c.patient_name || c.first_name || c.username || 'Telegram')}${c.patient_id ? idTag(c.patient_id) : ''}</b><small>${esc(c.last_text || '')}</small></span>
    <span class="item-right">${c.waiting ? `<span class="pill owe">${t('tgWaitingN', c.waiting)}</span>` : ''}</span></button></div>`);
}
register({
  tgConnect: () => run(async () => { const v = $('#tg-token').value; TG = await api.tgSetToken(v); toast(t('tgConnectedToast', TG.username ? '@' + TG.username : '')); loadTelegram(); }),
  tgClear: () => run(async () => { if (!(await confirmDialog(t('tgRemoveConfirm'), t('tgRemove')))) return; TG = await api.tgClearToken(); loadTelegram(); }),
  tgOpen: (el) => openChat(el.dataset.key),   // COM-01: the chat opens on the Chats page, like a messenger
});
