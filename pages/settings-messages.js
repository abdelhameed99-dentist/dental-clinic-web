'use strict';

// ---------- settings > messages (COM-03): the saved WhatsApp messages, in English and Arabic ----------
// Every edit is saved as soon as the box is left. A message is used from the patient page (Message button) or by typing / and its short word.

function msgEditCard(m, i, n) {
  const f = (name, label, value, extra = '') => `<label class="field grow"><span>${label}</span><input data-chg="msgs" data-f="${name}" value="${esc(value || '')}" ${extra}></label>`;
  return `<section class="card msg-edit" data-msg="${m.id}">
    <div class="msg-edit-head">
      <label class="field"><span>${t('msgShortcut')}</span><span class="msg-slash"><b>/</b><input data-chg="msgs" data-f="shortcut" value="${esc(m.shortcut || '')}" dir="ltr" maxlength="20" autocomplete="off"></span></label>
      ${f('title_en', t('nameEn'), m.title_en, 'dir="ltr"')}${f('title_ar', t('nameAr'), m.title_ar, 'dir="rtl"')}
      <span class="lay-tools">
        <button type="button" class="act" data-act="msgMove" data-id="${m.id}" data-d="-1" ${i === 0 ? 'disabled' : ''} title="${esc(t('layUp'))}" aria-label="${esc(t('layUp'))}">▲</button>
        <button type="button" class="act" data-act="msgMove" data-id="${m.id}" data-d="1" ${i === n - 1 ? 'disabled' : ''} title="${esc(t('layDown'))}" aria-label="${esc(t('layDown'))}">▼</button>
        <button class="icon-btn" aria-label="${esc(t('remove'))}" data-act="delMsg" data-id="${m.id}">${icon('trash')}</button></span></div>
    <div class="form-grid">
      <label class="field">${t('msgBodyEn')}<textarea data-chg="msgs" data-f="body_en" rows="4" dir="ltr">${esc(m.body_en)}</textarea></label>
      <label class="field">${t('msgBodyAr')}<textarea data-chg="msgs" data-f="body_ar" rows="4" dir="rtl">${esc(m.body_ar)}</textarea></label>
    </div></section>`;
}

function messagesPanel() {
  return `<p class="muted">${t('msgSettingsHint')}</p><p class="muted small-note">${t('msgVars')}</p>
    ${MSGS.map((m, i) => msgEditCard(m, i, MSGS.length)).join('') || `<p class="empty">${t('msgNone')}</p>`}
    <div class="form-actions"><button class="btn ghost" data-act="addMsg">${icon('plus')}${t('addMsg')}</button></div>`;
}

register({
  addMsg: () => run(async () => {
    const id = await api.saveMessageTemplate({ shortcut: '', title_en: STR.newMsg[0], title_ar: STR.newMsg[1], body_en: 'Hello {name},', body_ar: 'مرحبًا {name}،' });
    await reloadMessages(); paintSettingsBody();
    const input = $(`.msg-edit[data-msg="${id}"] [data-f="title_en"]`);
    if (input) { input.focus(); input.select(); }
  }),
  msgMove: (el) => run(async () => { await api.moveMessageTemplate(num(el), Number(el.dataset.d)); await reloadMessages(); paintSettingsBody(); }),
  delMsg: (el) => run(async () => {
    const m = MSGS.find((x) => x.id === num(el));
    if (!(await confirmDialog(t('confirmDeleteMsg', LANG === 'ar' ? m.title_ar : m.title_en)))) return;
    await api.deleteMessageTemplate(m.id); await reloadMessages(); paintSettingsBody();
  }),
}, {
  // any edit in a card saves that message
  msgs: (el) => run(async () => {
    const card = el.closest('.msg-edit');
    const g = (f) => $(`[data-f="${f}"]`, card).value;
    try {
      await api.saveMessageTemplate({ id: Number(card.dataset.msg), shortcut: g('shortcut'), title_en: g('title_en'), title_ar: g('title_ar'), body_en: g('body_en'), body_ar: g('body_ar') });
    } catch (e) { await reloadMessages(); paintSettingsBody(); throw e; } // the card goes back to what is saved, and the reason is shown
    await reloadMessages();
    toast(t('saved'));
  }),
});
