'use strict';

// ---------- settings: prices, schedule & reminders, backup & data, audit log ----------
let APPINFO = { version: '', dataDir: '' };
let LASTBACKUP = null;

// SET-01: the settings are grouped by what they are for, in a list on the side (a side list keeps every page one click away, however many there are)
const SETTINGS_GROUPS = [
  { title: 'sgClinic', tabs: ['clinic', 'appearance', 'schedule', 'messages', 'layout'] },
  { title: 'sgCatalog', tabs: ['prices', 'materials', 'medical'] },
  { title: 'sgPeople', tabs: ['users'] },
  { title: 'sgConnect', tabs: ['phone', 'sheets', 'telegram', 'whatsapp', 'ai'] },
  { title: 'sgData', tabs: ['backup', 'trash'] },   // (SET-06: the activity log is not here any more: it is the small link at the bottom of the menu)
];
const SETTINGS_TABS = SETTINGS_GROUPS.flatMap((g) => g.tabs);
const SETTINGS_DEFS = { clinic: ['home', 'settingsTabClinic', 'var(--blue)'], appearance: ['image', 'settingsTabAppearance', 'var(--pink)'], schedule: ['calendar', 'settingsTabSchedule', 'var(--indigo)'], messages: ['send', 'settingsTabMessages', 'var(--green)'], layout: ['sliders', 'settingsTabLayout', 'var(--purple)'],
  prices: ['tag', 'settingsTabPrices', 'var(--orange)'], materials: ['box', 'settingsTabMaterials', 'var(--teal)'], medical: ['activity', 'settingsTabMedical', 'var(--red)'], phone: ['phone', 'settingsTabPhone', 'var(--teal)'], telegram: ['send', 'settingsTabTelegram', 'var(--blue)'], whatsapp: ['send', 'settingsTabWhatsApp', 'var(--green)'], ai: ['activity', 'settingsTabAi', 'var(--purple)'], sheets: ['upload', 'settingsTabSheets', 'var(--green)'],
  users: ['user', 'settingsTabUsers', 'var(--indigo)'],
  backup: ['download', 'settingsTabBackup', 'var(--green)'], trash: ['trash', 'settingsTabTrash', 'var(--pink)'] };

// SEC-01: what a person needs to open each page of the settings (the doctor can open them all)
const SETTINGS_NEED = { clinic: 'admin.settings', appearance: '*', schedule: 'admin.settings', messages: 'template.edit', layout: 'admin.settings', prices: 'price.edit', materials: ['stock.edit', 'materials.manage'], medical: 'admin.settings', users: 'admin.users', phone: 'admin.phone', telegram: 'admin.settings', whatsapp: 'admin.settings', ai: 'admin.settings', sheets: 'admin.phone', backup: 'admin.backup', trash: 'admin.trash' };
// WEB-20: on the website the computer's own phone link is not shown (phones open the website and sign in with the doctor's login)
const settingsAllowed = (tab) => !(tab === 'phone' && window.api.web) && [].concat(SETTINGS_NEED[tab]).some((k) => (k === '*' ? !!ME : can(k)));   // '*': everybody signed in (UI-06: their own appearance)

async function renderSettings(animate) {
  if (!SETTINGS_TABS.some(settingsAllowed)) { S.page = 'dashboard'; return render(false); }
  [APPINFO, LASTBACKUP] = await Promise.all([api.appInfo(), api.getSetting('last_backup'), reloadCatalogs(), loadSettings(), reloadMedical(), reloadMessages()]);
  if (!SETTINGS_TABS.includes(S.settingsTab) || !settingsAllowed(S.settingsTab)) S.settingsTab = SETTINGS_TABS.includes('prices') && settingsAllowed('prices') ? 'prices' : SETTINGS_TABS.find(settingsAllowed);
  const item = (k) => `<button class="sn-item ${S.settingsTab === k ? 'on' : ''}" role="tab" data-act="settingsTab" data-tab="${k}"><span class="sn-ico" style="--c:${SETTINGS_DEFS[k][2]}">${icon(SETTINGS_DEFS[k][0])}</span><span>${t(SETTINGS_DEFS[k][1])}</span></button>`;
  const html = `
    <header class="page-head"><button type="button" class="btn ghost" data-act="settingsBack">${icon('left', 'flip')}${t('settingsBack')}</button><div><h1>${t('settingsTitle')}</h1><p class="sub">${t('version', esc(APPINFO.version))}</p></div></header>
    <div class="settings-wrap">
      <nav class="settings-nav" id="settings-tabs" role="tablist">${SETTINGS_GROUPS.filter((g) => g.tabs.some(settingsAllowed)).map((g) => `<div class="sn-group"><div class="sn-title">${t(g.title)}</div>${g.tabs.filter(settingsAllowed).map(item).join('')}</div>`).join('')}</nav>
      <div class="tab-body settings-body" id="settings-body"></div>
    </div>`;
  if (S.page === 'settings') { setView(html, animate); paintSettingsBody(); }
}

function paintSettingsBody(fade) {
  const body = $('#settings-body');
  if (!body) return;
  const scroller = $('#main'), top = scroller.scrollTop;
  body.innerHTML = { clinic: () => clinicPanel() + toothNumberingCard() + currencyCard() + recordingsCard(), appearance: () => `${tabletVersionCard()}${appearanceCards()}${can('admin.settings') ? appIconCard() : ''}`, prices: pricesPanel, medical: medicalPanel, messages: messagesPanel, layout: layoutPanel, schedule: schedulePanel, users: usersPanel, materials: materialsPanel, backup: backupPanel, phone: phonePanel, telegram: telegramPanel, whatsapp: whatsappPanel, ai: aiPanel, sheets: sheetsPanel, trash: trashPanel }[S.settingsTab]();
  if (S.settingsTab === 'trash') loadTrash();
  if (S.settingsTab === 'backup') { if (window.api.web) loadCloudBackup(); else loadAutoBackup(); }   // BAK-01: the website's backup is the Google copy
  if (S.settingsTab === 'telegram') loadTelegram();
  if (S.settingsTab === 'whatsapp') loadWhatsApp();
  if (S.settingsTab === 'ai') loadAiSettings();
  if (S.settingsTab === 'phone') loadPhone();
  if (S.settingsTab === 'sheets') loadSheets();
  if (S.settingsTab === 'users') loadUsers();
  if (S.settingsTab === 'schedule') { loadWorkHours(); loadStaffCard(); }
  if (S.settingsTab === 'materials') loadMaterials();
  body.classList.remove('fade');
  if (fade) { void body.offsetWidth; body.classList.add('fade'); } else scroller.scrollTop = top;
}

function schedulePanel() {
  const sset = (k, extra = '') => `data-chg="setting" data-k="${k}" ${extra}`;
  return `
    <section class="card"><h3><span class="ico" style="background:linear-gradient(135deg,var(--blue),var(--indigo))">${icon('clock')}</span>${t('workHoursTitle')}</h3>
      <p class="muted">${t('workHoursHint')}</p><div id="work-hours"></div></section>
    ${staffCard()}
    <section class="card"><h3><span class="ico" style="background:linear-gradient(135deg,var(--blue),var(--indigo))">${icon('calendar')}</span>${t('settingsTabSchedule')}</h3>
      <div class="form-grid">
        <div class="field"><span>${t('weekStart')}</span>${choiceHtml('week-start', ['saturday', 'sunday', 'monday'].map((d) => [d, t({ saturday: 'wdSaturday', sunday: 'wdSunday', monday: 'wdMonday' }[d])]), setting('week_start'), { inputAttrs: sset('week_start') })}</div>
        <label class="field">${t('countryCode')}<input ${sset('country_code')} dir="ltr" value="${esc(setting('country_code'))}" placeholder="${esc(t('countryCodeHint'))}" inputmode="numeric" data-digits></label>
      </div></section>
    ${window.api.web ? '' : `<section class="card"><h3><span class="ico" style="background:linear-gradient(135deg,var(--purple),var(--indigo))">${icon('clock')}</span>${t('notifyTitle')}</h3>
      <p class="muted">${t('notifyHint')}</p>
      <label class="check tg-switch"><input type="checkbox" ${sset('notify_visits')} ${setting('notify_visits') === '0' ? '' : 'checked'}> <span><b>${t('notifyVisits')}</b></span></label>
      <div class="field"><span>${t('notifyWhen')}</span>${choiceHtml('notify-when', [['both', t('notifyWhenBoth')], ['day', t('notifyWhenDay')]], setting('notify_when') === 'day' ? 'day' : 'both', { inputAttrs: sset('notify_when') })}</div>
      <label class="check tg-switch"><input type="checkbox" ${sset('notify_telegram')} ${setting('notify_telegram') === '0' ? '' : 'checked'}> <span><b>${t('notifyTelegram')}</b><br><small class="muted">${t('notifyTelegramHint')}</small></span></label>
      <label class="check tg-switch"><input type="checkbox" ${sset('notify_silent')} ${setting('notify_silent') === '1' ? 'checked' : ''}> <span><b>${t('notifySilent')}</b><br><small class="muted">${t('notifySilentHint')}</small></span></label></section>`}
    <section class="card"><h3><span class="ico" style="background:linear-gradient(135deg,var(--orange),var(--red))">${icon('alert')}</span>${t('bookRulesTitle')}</h3>
      <p class="muted">${t('bookRulesHint')}</p>
      <div class="form-grid">
        <label class="field">${t('bookBuffer')}<input ${sset('book_buffer')} type="number" min="0" max="120" step="5" value="${esc(setting('book_buffer'))}" placeholder="0" data-digits></label>
        <label class="field">${t('bookMaxNew')}<input ${sset('book_max_new')} type="number" min="0" max="100" step="1" value="${esc(setting('book_max_new'))}" placeholder="0" data-digits></label>
        <label class="field">${t('bookEmergency')}<input ${sset('book_emergency')} dir="ltr" value="${esc(setting('book_emergency'))}" placeholder="12:00, 16:30" data-digits></label>
        <label class="field">${t('bookEmergencyLen')}<input ${sset('book_emergency_len')} type="number" min="10" max="120" step="5" value="${esc(setting('book_emergency_len'))}" placeholder="30" data-digits></label>
        <label class="field">${t('bookEmergencyUntil')}<input ${sset('book_emergency_until')} type="time" value="${esc(setting('book_emergency_until'))}"></label>
      </div><p class="muted small-note">${t('bookEmergencyHint')}</p></section>
    <section class="card"><h3><span class="ico" style="background:linear-gradient(135deg,var(--green),var(--teal))">${icon('send')}</span>${t('tomorrowTitle')}</h3>
      <p class="muted">${t('reminderIntro')}</p>
      <div class="form-grid">
        <label class="field wide">${t('tplEn')}<textarea ${sset('template_en')} rows="3" dir="ltr">${esc(setting('template_en'))}</textarea></label>
        <label class="field wide">${t('tplAr')}<textarea ${sset('template_ar')} rows="3" dir="rtl">${esc(setting('template_ar'))}</textarea></label>
      </div><p class="muted small-note">${t('tplHint')}</p></section>`;
}

function clinicPanel() {
  const sset = (k, extra = '') => `data-chg="setting" data-k="${k}" ${extra}`;
  return `
    <section class="card"><h3><span class="ico" style="background:linear-gradient(135deg,var(--orange),var(--pink))">${icon('tag')}</span>${t('clinicDetailsTitle')}</h3>
      <p class="muted">${t('clinicDetailsHint')}</p>
      <div class="form-grid">
        <label class="field">${t('clinicNameEn')}<input ${sset('clinic_name_en')} dir="ltr" value="${esc(SET.clinic_name_en || '')}" placeholder="${esc(`${STR.brandName[0]} · ${STR.brandSub[0]}`)}"></label>
        <label class="field">${t('clinicNameAr')}<input ${sset('clinic_name_ar')} value="${esc(SET.clinic_name_ar || '')}" dir="rtl" placeholder="${esc(`${STR.brandName[1]} · ${STR.brandSub[1]}`)}"></label>
        <label class="field">${t('clinicPhone')}<input ${sset('clinic_phone')} dir="ltr" value="${esc(SET.clinic_phone || '')}"></label><span></span>
        <label class="field">${t('clinicAddressEn')}<input ${sset('clinic_address_en')} dir="ltr" value="${esc(SET.clinic_address_en || '')}"></label>
        <label class="field">${t('clinicAddressAr')}<input ${sset('clinic_address_ar')} value="${esc(SET.clinic_address_ar || '')}" dir="rtl"></label>
        <label class="field">${t('clinicHoursEn')}<input ${sset('clinic_hours_en')} dir="ltr" value="${esc(SET.clinic_hours_en || '')}"></label>
        <label class="field">${t('clinicHoursAr')}<input ${sset('clinic_hours_ar')} value="${esc(SET.clinic_hours_ar || '')}" dir="rtl"></label>
        <label class="field wide">${t('clinicMap')}<input ${sset('clinic_map')} value="${esc(SET.clinic_map || '')}" dir="ltr" placeholder="https://maps.google.com/..."></label>
      </div></section>`;
}

// CLN-01b: how tooth numbers are written everywhere (the app keeps FDI numbers)
function toothNumberingCard() {
  const cur = ['universal', 'palmer'].includes(SET.tooth_numbering) ? SET.tooth_numbering : 'fdi';
  return `<section class="card"><h3><span class="ico" style="background:linear-gradient(135deg,var(--teal),var(--blue))">${icon('activity')}</span>${t('toothNumTitle')}</h3>
    <div class="choice">${['fdi', 'universal', 'palmer'].map((k) => `<button type="button" class="choice-btn ${cur === k ? 'on' : ''}" data-act="toothNumbering" data-v="${k}" aria-pressed="${cur === k}">${t('num_' + k)}</button>`).join('')}</div>
    <p class="muted small-note">${['16', '26', '36', '46', '55'].map((n) => `${n} → <b dir="ltr">${esc(toothLabel(n, cur))}</b>`).join(' · ')}</p></section>`;
}
// AI-05a: consultation recordings: how long they are kept, and the consent words read to the patient before each one
function recordingsCard() {
  const sset = (k, extra = '') => `data-chg="setting" data-k="${k}" ${extra}`;
  const keep = setting('rec_keep_days') || '30';
  return `<section class="card"><h3><span class="ico" style="background:linear-gradient(135deg,var(--red),var(--pink))">${icon('mic')}</span>${t('recSetTitle')}</h3>
    <p class="muted">${t('recSetIntro')}</p>
    <label class="field cur-field"><span>${t('recKeep')}</span><select ${sset('rec_keep_days')}>${['7', '30', '90', '365', '0'].map((d) => `<option value="${d}" ${keep === d ? 'selected' : ''}>${d === '0' ? t('consKeepForever') : t('consKeepN', d)}</option>`).join('')}</select></label>
    <div class="form-row"><label class="field grow2"><span>${t('recConsentEn')}</span><textarea rows="3" dir="ltr" ${sset('rec_consent_en')} placeholder="${esc(STR.recConsentDefault[0])}">${esc(setting('rec_consent_en') || '')}</textarea></label>
      <label class="field grow2"><span>${t('recConsentAr')}</span><textarea rows="3" dir="rtl" ${sset('rec_consent_ar')} placeholder="${esc(STR.recConsentDefault[1])}">${esc(setting('rec_consent_ar') || '')}</textarea></label></div>
    <p class="muted small-note">${t('recConsentHint')}</p></section>`;
}
// SET-04: the clinic's currency
function currencyCard() {
  return `<section class="card"><h3><span class="ico" style="background:linear-gradient(135deg,var(--green),var(--teal))">${icon('dollar')}</span>${t('curTitle')}</h3>
    <p class="muted">${t('curIntro')}</p>
    <label class="field cur-field"><select data-chg="currency" aria-label="${esc(t('curTitle'))}">${CURRENCIES.map((c) => `<option value="${c}" ${CURRENCY === c ? 'selected' : ''}>${esc(t('curName_' + c))} (${esc(t('cur_' + c))})</option>`).join('')}</select></label>
    <p class="muted small-note">${esc(fmtMoney(1250))}</p></section>`;
}
register({}, {
  currency: (el) => run(async () => { await api.setSetting('currency', el.value); SET.currency = el.value; setCurrency(el.value); paintSettingsBody(false); toast(t('saved')); }),
});
register({
  toothNumbering: (el) => run(async () => { await api.setSetting('tooth_numbering', el.dataset.v); SET.tooth_numbering = el.dataset.v; TOOTH_SYSTEM = el.dataset.v; paintSettingsBody(false); toast(t('saved')); }),
});

function backupPanel() {
  if (window.api.web) return `<div class="grid2">${cloudBackupCard()}${exportCard()}</div>`;   // BAK-01: saving to a folder of this computer does not work in a browser
  return `${autoBackupCard()}<div class="grid2">
    <section class="card c-green"><h3><span class="ico" style="background:linear-gradient(135deg,var(--green),var(--teal))">${icon('download')}</span>${t('backupTitle')}</h3>
      <p class="muted">${t('backupIntro')}</p>
      <p id="backup-last"><b>${LASTBACKUP ? t('backupLast', esc(fmtDate(LASTBACKUP))) : t('backupNone')}</b></p>
      <p class="muted" id="backup-where"></p>
      <div class="form-actions"><button class="btn green" data-act="backupNow">${icon('download')}${t('backupBtn')}</button></div></section>
    <section class="card"><h3><span class="ico" style="background:linear-gradient(135deg,var(--orange),var(--pink))">${icon('upload')}</span>${t('restoreTitle')}</h3>
      <p class="muted">${t('restoreIntro')}</p>
      <div class="form-actions"><button class="btn orange" data-act="restoreNow">${icon('upload')}${t('restoreBtn')}</button></div></section>
    ${exportCard()}</div>`;
}

// SET-03: the computer saves the spreadsheets in a folder; the website (WEB-27) downloads them as one ZIP
function exportCard() {
  const web = window.api.web;
  return `<section class="card"><h3><span class="ico" style="background:linear-gradient(135deg,var(--teal),var(--blue))">${icon('download')}</span>${t('exportTitle')}</h3>
      <p class="muted">${t(web ? 'webExportIntro' : 'exportIntro')}</p><p class="muted" id="export-where"></p>
      <div class="form-actions"><button class="btn" data-act="exportData">${icon('download')}${t(web ? 'webExportBtn' : 'exportBtn')}</button></div></section>`;
}

// WEB-16: on an iPad (the website asked once: Advanced or Light) the version can be changed here; nothing shows on a computer or in the Mac app
function tabletVersionCard() {
  if (!window.api.web || !window.DCRM_DEVICE || !window.DCRM_DEVICE.isTablet()) return '';
  return `<section class="card"><h3><span class="ico" style="background:linear-gradient(135deg,var(--blue),var(--indigo))">${icon('phone')}</span>${t('tabletVersionTitle')}</h3>
    <p class="muted">${t('tabletVersionHint')}</p>
    <div class="form-actions"><button type="button" class="btn ghost" data-act="tabletUseLight">${icon('phone')}${t('tabletUseLight')}</button></div></section>`;
}

register({
  tabletUseLight: () => window.DCRM_DEVICE.useLight(),
  settingsTab: (el) => {
    S.settingsTab = el.dataset.tab;
    $('#settings-tabs').querySelectorAll('.sn-item').forEach((b) => b.classList.toggle('on', b.dataset.tab === S.settingsTab));
    paintSettingsBody(true);
  },
  backupNow: () => run(async () => {
    const out = await api.createBackup();
    if (!out) return;
    toast(t('backupDone', out.photos));
    LASTBACKUP = new Date().toISOString();
    $('#backup-last').innerHTML = `<b>${t('backupLast', esc(fmtDate(LASTBACKUP)))}</b>`;
    $('#backup-where').textContent = t('backupFolder', out.dir);
  }),
  // SET-03: the data as spreadsheets
  exportData: () => run(async () => {
    const out = await api.exportData();
    if (!out) return;
    if (window.api.web) {   // WEB-27: the ZIP the worker made goes to the browser's downloads
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([out.bytes], { type: 'application/zip' }));
      a.download = out.name;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 60000);
      const where = $('#export-where'); if (where) where.textContent = t('webExportDone', out.name, out.files.length);
      return toast(t('webExportToast'));
    }
    $('#export-where').textContent = t('exportWhere', out.files.length, out.dir);
    toastAction(t('exportDone', out.files.length), t('exportShow'), () => api.showExport(out.dir), 10000);
  }),
  restoreNow: () => run(async () => {
    const dir = await api.pickBackup();
    if (!dir) return;
    if (!(await confirmDialog(t('restoreConfirm'), t('restoreOk')))) return;
    await api.restoreBackup(dir);
    toast(t('restored'));
  }),
}, {
  setting: (el) => run(async () => {
    const k = el.dataset.k;
    const v = el.type === 'checkbox' ? (el.checked ? '1' : '0') : el.value;   // SET-05: a switch is saved as 1 or 0
    await api.setSetting(k, v);
    SET[k] = v;
    toast(t('saved'));
  }),
});
