'use strict';
// PH-04: the three main screens: Today, Patients, Settings. All late/overdue/age figures are worked out from the phone's own date.

const alertDot = (kinds) => (kinds && kinds.length ? `<i class="alert-dot" aria-label="${esc(t('alertsTitle'))}">!</i>` : '');
const indexById = () => { if (!A.byId) A.byId = new Map(A.index.map((e) => [e.id, e])); return A.byId; };

// the call and WhatsApp buttons of a person who has a phone number (the same links as on the patient's own screen)
const contactBar = (pid, name) => {
  const e = indexById().get(pid) || {}, ph = e.ph || '';
  if (!ph) return '';
  return `<div class="row-actions"><a class="btn small ghost" href="tel:+${esc(ph)}" aria-label="${esc(t('m_callName', name))}">${icon('phone')}${t('m_call')}</a><a class="btn small ghost" href="https://wa.me/${esc(ph)}" target="_blank" rel="noopener" aria-label="${esc(t('m_waName', name))}">${icon('send')}${t('m_whatsapp')}</a></div>`;
};
// one row: opens the patient (with the call buttons under it when asked)
const personRow = (pid, name, sub, right = '', kinds = null, contact = false) => `<div class="item-wrap"><button class="item" data-act="openPatient" data-id="${pid}">${avatar(name)}
  <span class="item-main"><b><span class="nm">${esc(name)}</span>${kinds && kinds.length ? alertDot(kinds) : ''}</b><small>${esc(sub || '')}</small></span><span class="item-right">${right}</span></button>${contact ? contactBar(pid, name) : ''}</div>`;

function screenToday() {
  const today = isoToday(), tomorrow = addDays(today, 1), week = addDays(today, 7);
  const idx = indexById();
  const visits = A.agenda.visits.filter((v) => !['cancelled', 'no_show'].includes(v.status));
  const kindsOf = (id) => (idx.get(id) || {}).alerts || [];
  const visitRow = (v, withDay) => personRow(v.patient_id, v.name, `${v.time || ''}${v.reason ? ' · ' + v.reason : ''}`.trim() || v.phone, `${withDay ? esc(dayLabel(v.date)) + ' ' : ''}${pill('st-' + v.status, t('st_' + v.status))}`, kindsOf(v.patient_id), v.date <= tomorrow);
  const asked = (A.desk || []).filter((x) => x.type === 'book').map((x) => { const e = idx.get(x.args.patient_id) || {}; return { id: `p-${x.uuid}`, patient_id: x.args.patient_id, name: e.name || '', date: x.args.date, time: x.args.time, duration: x.args.duration, reason: x.args.reason, status: 'scheduled', asked: true }; });
  visits.push(...asked.filter((v) => v.name)); visits.sort((a, b) => `${a.date} ${a.time || ''}`.localeCompare(`${b.date} ${b.time || ''}`));
  const todayV = visits.filter((v) => v.date === today), tomV = visits.filter((v) => v.date === tomorrow), soon = visits.filter((v) => v.date > tomorrow && v.date <= week);
  const due = A.agenda.calls.filter((c) => c.date <= today), late = due.filter((c) => c.date < today).length;
  const callRow = (c) => personRow(c.patient_id, c.name, callReason(c), c.date < today ? pill('late', `${t('overdue')} · ${fmtDate(c.date)}`) : '', kindsOf(c.patient_id), true);
  // what needs refilling (from the computer's Materials list); older copies do not have it
  const refill = A.agenda.refill || [];
  const refillRow = (m) => `<div class="item-wrap"><div class="item"><span class="avatar" style="background:${m.status === 'out' ? 'var(--red)' : 'var(--orange)'}">${icon('box')}</span>
    <span class="item-main"><b><span class="nm">${esc(m.name)}</span></b><small>${esc(t('matPanelLeft', fmtNum(m.stock), t('unit_' + m.unit), fmtNum(m.refill_level)))}${m.days_left !== null && m.days_left !== undefined ? ' · ' + esc(t('matDaysLeft', fmtNum(m.days_left))) : ''}</small></span>
    <span class="item-right">${pill(m.status === 'out' ? 'late' : 'owe', t(m.status === 'out' ? 'matStOut' : 'matStLow'))}</span></div></div>`;
  // the tasks written on the computer (read only here): late ones, today's, and the next week's
  const tasks = A.agenda.tasks || [];
  const taskRow = (x) => `<div class="item-wrap"><div class="item"><span class="task-ring" aria-hidden="true"></span>
    <span class="item-main"><b><span class="nm">${esc(x.title)}</span></b><small>${esc([x.patient_name, x.assignee_name, x.due_time].filter(Boolean).join(' · '))}</small></span>
    <span class="item-right">${x.due_date < today ? pill('late', `${t('overdue')} · ${fmtDate(x.due_date)}`) : x.due_date > today ? esc(dayLabel(x.due_date)) : ''}</span></div></div>`;
  const owed = A.index.reduce((s, e) => s + Math.max(0, e.remaining || 0), 0), lab = A.index.reduce((s, e) => s + Math.max(0, e.lab_remaining || 0), 0);
  const section = (title, rows, empty, count = '') => `<section class="card"><h3>${title}${count}</h3>${rows.length ? rows.join('') : `<p class="empty">${empty}</p>`}</section>`;
  return `<div class="tiles"><div class="tile" style="--c:var(--purple)"><div class="lbl">${t('todayAppts')}</div><div class="val">${fmtNum(todayCount(todayV))}</div></div>
      ${mayDo('money.view') ? `<div class="tile" style="--c:var(--orange)"><div class="lbl">${t('m_outstandingAll')}</div><div class="val">${money(owed)}</div></div>` : ''}
      ${mayDo('money.view') && mayDo('lab.money') ? `<div class="tile" style="--c:var(--lab)"><div class="lbl">${t('m_labAll')}</div><div class="val">${money(lab)}</div></div>` : ''}
      <div class="tile" style="--c:var(--blue)"><div class="lbl">${t('statPatients')}</div><div class="val">${fmtNum(A.index.length)}</div></div></div>
    <section class="card desk"><div class="desk-head"><h3>${t('todayAppts')}</h3><button class="btn small" data-act="deskBook">${icon('plus')}${t('m_deskBook')}</button></div>
      ${todayV.length ? todayV.map((v) => deskVisit(v, kindsOf(v.patient_id))).join('') : `<p class="empty">${t('noTodayAppts')}</p>`}</section>
    ${tasks.length ? section(t('tasksPanel'), tasks.map(taskRow), '', `<span class="count">${fmtNum(tasks.length)}</span>`) : ''}
    ${section(t('callsDue'), due.map(callRow), t('m_noCallsDue'), late ? `<span class="count late">${t('m_callsLate', late)}</span>` : '')}
    ${refill.length ? section(t('matPanel'), refill.map(refillRow), '') : ''}
    ${section(t('tomorrowTitle'), tomV.map((v) => deskVisit(v, kindsOf(v.patient_id))), t('noTomorrow'))}
    ${section(t('m_next7'), soon.map((v) => visitRow(v, true)), t('m_noVisitsSoon'))}`;
}

const todayIds = () => new Set(A.agenda.visits.filter((v) => v.date === isoToday() && !['cancelled', 'no_show'].includes(v.status)).map((v) => v.patient_id));
function patientRows() {
  const base = Search.filterList(A.index.slice().sort((a, b) => a.name.localeCompare(b.name)), A.chip, todayIds());
  let found = Search.find(base, A.q);
  if (A.sort === 'balance') found = Search.byBalance(found);
  return { found, shown: found.slice(0, A.limit) };
}
function listRowsHtml() {
  const { found, shown } = patientRows();
  const row = (e) => `<button class="item ${A.pid === e.id ? 'on' : ''}" data-act="openPatient" data-id="${e.id}">${avatar(e.name)}
    <span class="item-main"><b><span class="nm">${esc(e.name)}</span>${alertDot(e.alerts)}</b><small>${esc(e.phone || '')}${e.phone ? ' · ' : ''}${esc(t('idLabel', e.id))}</small></span>
    <span class="item-right">${e.remaining > 0 ? pill('owe', t('m_balance', money(e.remaining))) : ''}</span></button>`;
  if (!found.length && smartShown()) return '';   // PH-19: the smart search above answers; no "no matches" under it
  return `<p class="count-line">${t('m_patientsCount', fmtNum(found.length))}</p>${shown.map(row).join('') || `<p class="empty">${t('m_noMatches')}</p>`}
    ${found.length > shown.length ? `<button class="btn ghost wide" data-act="showMore">${t('m_showMore')}</button>` : ''}`;
}
// the filter chips (with how many each holds) and the order
function filtersHtml() {
  const counts = Search.countsOf(A.index, todayIds());
  const chip = (c, key) => `<button class="choice-btn ${A.chip === c ? 'on' : ''}" data-act="setChip" data-chip="${c}" role="radio" aria-checked="${A.chip === c}">${t(key)} <span class="n">${fmtNum(counts[c])}</span></button>`;
  return { chips: `<div class="filters" role="radiogroup">${chip('all', 'm_filterAll')}${chip('owes', 'm_filterOwes')}${chip('alert', 'm_filterAlert')}${chip('today', 'm_filterToday')}</div>`,
    sort: `<div class="filters sorts"><span class="muted small">${t('m_sortBy')}</span>${segHtml('sort', [['name', 'm_sortName'], ['balance', 'm_sortBalance']], A.sort, 'setSort', 'sort')}</div>` };
}
const repaintFilters = () => { const f = filtersHtml(); $('#pfilters').innerHTML = f.chips; $('#psort').innerHTML = f.sort; };
function screenPatients() {
 const f = filtersHtml();
  return `<div class="list-tools"><div class="searchbar">${icon('search')}<input id="q" type="search" value="${esc(A.q)}" placeholder="${esc(t('m_searchPlaceholder'))}" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="search"></div><button class="btn small np-btn" data-act="newPatient">${icon('plus')}${t('m_newPatient')}</button>
    <div id="pfilters">${f.chips}</div></div><div id="psort">${f.sort}</div><div id="psmart">${smartHtml()}</div><div id="plist">${listRowsHtml()}</div>`;
}

// ---- PH-19: the smart search ("owes money", "unfinished root canal", "لم يحضر منذ 6 شهور"), answered from this phone's copy. It is shown above
// the name results when the question says something it understands; the name search below works as before.
const Smart = PhoneSmart.make({ SmartQuery, searchText: Search.searchText, toothLabel });
let smartTimer = null, smartOpen = null;   // the patients opened for a search, kept in memory only (never stored) and forgotten on lock
const smartForget = () => { smartOpen = null; A.smart = null; clearTimeout(smartTimer); };
const smartShown = () => !!(A.smart && A.smart.q === A.q && A.smart.r.understood.length);
async function smartBundle(id) {
  const key = (A.meta && (A.meta.snapshot_id || A.meta.generated_at)) || '';
  if (!smartOpen || smartOpen.key !== key) smartOpen = { key, map: new Map() };
  if (!smartOpen.map.has(id)) smartOpen.map.set(id, await A.copy.patient(id));
  return smartOpen.map.get(id);
}
function smartSoon() {
  clearTimeout(smartTimer);
  const q = A.q;
  const ctx = { catalog: (A.agenda || {}).catalog || [], clinic: A.clinic || {} };
  if (!q.trim() || !Smart.understood(q, ctx).length) { if (A.smart) { A.smart = null; const b = $('#psmart'); if (b) b.innerHTML = ''; } return; }
  smartTimer = setTimeout(async () => {
    let r;
    try { r = await Smart.search(q, { ...ctx, index: A.index, bundle: smartBundle, now: new Date() }); } catch { return; }
    if (A.q !== q || A.screen !== 'patients') return;   // typed on meanwhile
    A.smart = { q, r };
    const b = $('#psmart'); if (b) b.innerHTML = smartHtml();
    const l = $('#plist'); if (l) l.innerHTML = listRowsHtml();
  }, 350);
}
function smartHtml() {
  if (!smartShown()) return '';
  const r = A.smart.r;
  const head = `<h3>${icon('search')}${t('ssTitle')}${r.refused.length ? '' : ` <span class="count">${fmtNum(r.total)}</span>`}</h3><div class="ss-chips">${ssChips(r)}</div>`;
  if (r.refused.length) return `<section class="card ss-card">${head}<p class="error-line">${r.refused.includes('waitlist') ? t('m_ssNotOnPhone') : t('ssRefused')}</p></section>`;
  const tab = SS_TAB[(r.understood[0] || {}).k] || 'details';
  const rows = r.rows.map((p) => `<button class="item" data-act="openSmart" data-id="${p.id}" data-tab="${tab}">${avatar(p.name)}
    <span class="item-main"><b><span class="nm">${esc(p.name)}</span>${alertDot((p.alerts || []).map((a) => a.kind))}</b><small>${esc(p.why.map((w) => ssWhy(w.declined_reason ? { ...w, declined_reason: declinedWhy(w) } : w)).filter(Boolean).join(' · '))}</small></span>
    <span class="item-right">${p.remaining > 0 && !p.why.some((w) => w.k === 'owes') ? pill('owe', t('m_balance', money(p.remaining))) : ''}</span></button>`).join('');
  return `<section class="card ss-card">${head}${rows || `<p class="empty">${t('ssNone')}</p>`}
    ${r.total > r.rows.length ? `<p class="muted small">${t('ssFirst', r.rows.length, r.total)}</p>` : ''}
    <p class="muted small">${t('m_ssLocal')} ${asOfText()}</p></section>`;
}
ACT.openSmart = (el) => openPatient(Number(el.dataset.id), el.dataset.tab);

// SCH-10: the days and hours the doctor works, as set on the computer
function hoursCard() {
  let w = [];
  try { w = JSON.parse((A.clinic || {}).work_hours || '[]'); } catch { w = []; }
  if (!Array.isArray(w) || w.length !== 7) return '';
  const start = { saturday: [6, 0, 1, 2, 3, 4, 5], sunday: [0, 1, 2, 3, 4, 5, 6], monday: [1, 2, 3, 4, 5, 6, 0] }[(A.clinic || {}).week_start] || [6, 0, 1, 2, 3, 4, 5];
  const name = (d) => new Date(2099, 0, 4 + d).toLocaleDateString(loc(), { weekday: 'long' });   // 4 January 2099 is a Sunday
  const row = (d) => { const h = w[d]; return `<div class="row"><span class="grow"><b>${esc(name(d))}</b></span><span class="${h.on ? '' : 'muted'}" dir="ltr">${h.on ? `${esc(h.from)} – ${esc(h.to)}` : esc(t('schedClosed'))}${h.on && h.bFrom ? ` <small class="muted">(${esc(h.bFrom)} – ${esc(h.bTo)})</small>` : ''}</span></div>`; };
  return `<section class="card"><h3>${t('workHoursTitle')}</h3>${start.map(row).join('')}</section>`;
}

// WEB-16: an iPad that chose the Light version on the clinic's website can go back to the Advanced one (the full computer program) here.
// Only in a browser on a tablet (Safari on an iPad says it is a Mac, so touch tells them apart); never in the Android app or on a phone.
// the site's own phone/ copy goes one folder up; the clinic server's copy (Cloudflare /app/) goes to the site's address
const ADVANCED_SITE = /\/phone\/(index\.html)?$/.test(location.pathname) ? '../?version=advanced' : 'https://abdelhameed99-dentist.github.io/dental-clinic-web/?version=advanced';
function isWebTablet() {
  if (window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform()) return false;
  const ua = navigator.userAgent || '';
  return /iPad/.test(ua) || (/Macintosh/.test(ua) && (navigator.maxTouchPoints || 0) > 1) || (/Android/i.test(ua) && !/Mobile/i.test(ua));
}
function tabletCard() {
  if (!isWebTablet()) return '';
  return `<div class="card tablet-version"><h3>${t('m_tabletTitle')}</h3><p class="muted">${t('m_tabletHint')}</p>
    <a class="btn" href="${ADVANCED_SITE}" data-tablet-advanced>${icon('right', 'flip')}${t('m_tabletAdvanced')}</a></div>`;
}

function screenSettings() {
  const m = A.meta || {}, c = m.counts || {};
  const exp = Sync.expiry(m);
  const P = Prefs.get();
  // the phone copy of the website (Google Sheet): signing out only changes who is using the phone, nothing is erased, so it is offered first, plainly
  const sheet = !!(A.pairing && A.pairing.sheet), me = (A.clinic && A.clinic.me) || {};
  const switchCard = sheet ? `<section class="card"><h3>${t('m_switchTitle')}</h3><p class="muted">${me.name ? t('m_switchNow', esc(me.name)) + ' ' : ''}${t('m_switchText')}</p><button class="btn big" data-act="disconnect">${icon('refresh')}${t('m_switchBtn')}</button></section>` : '';
  // WEB-34: changes set aside after a sync clash on this phone (desktop-web/phone-sheet.js)
  const aside = sheet ? `<div id="sheet-aside" style="display:contents">${sheetAsideHtml()}</div>` : '';
  return `${switchCard}${aside}<section class="card"><h3>${t('m_langTitle')}</h3>${langSwitch()}</section>
    ${tabletCard()}
    <section class="card"><h3>${t('m_appearance')}</h3><h4>${t('m_textSize')}</h4><p class="muted small">${t('m_sizeHint')}</p>
      <div class="size-ctl" dir="ltr"><button class="icon-btn" data-act="sizeStep" data-d="-1" aria-label="${esc(t('m_sizeSmaller'))}" ${P.scale <= Prefs.MIN ? 'disabled' : ''}><b>A−</b></button><output class="size-val" aria-live="polite">${fmtNum(P.scale)}%</output><button class="icon-btn" data-act="sizeStep" data-d="1" aria-label="${esc(t('m_sizeBigger'))}" ${P.scale >= Prefs.MAX ? 'disabled' : ''}><b>A+</b></button></div>
      <button class="btn ghost small" data-act="sizeReset" ${P.scale === 100 ? 'disabled' : ''}>${t('m_sizeReset')}</button>
      <h4>${t('m_palette')}</h4><div class="choice palettes">${[['computer', t('m_paletteComputer')], ...Themes.THEMES.map((x) => [x.id, t('th_' + x.id)])].map(([v, label]) => `<button type="button" class="choice-btn ${P.palette === v ? 'on' : ''}" data-act="setPalette" data-v="${v}" aria-pressed="${P.palette === v}">${esc(label)}</button>`).join('')}</div>
      ${Prefs.darkOnly() ? '' : `<h4>${t('m_theme')}</h4>${segHtml('theme', [['auto', 'm_themeAuto'], ['light', 'm_themeLight'], ['dark', 'm_themeDark']], P.theme, 'setTheme', 'theme')}`}
      ${Prefs.lookForced() ? '' : `<h4>${t('m_look')}</h4>${segHtml('look', [['colourful', 'm_lookColourful'], ['simple', 'm_lookSimple']], P.look, 'setLook', 'look')}`}</section>
    <section class="card"><h3>${t('m_dataSection')}</h3>
      ${sheet ? `<div id="sheet-data">${sheetDataHtml()}</div>` : `<p>${m.synced_at ? t('m_lastUpdate', esc(fmtDateTime(m.synced_at))) : ''}</p>
      <p class="muted">${t('m_counts', fmtNum(c.patients || 0), fmtNum(c.photos || 0))}</p>
      <p class="muted">${t('m_validFor', m.valid_days || 14)} ${t('m_expiresIn', exp.daysLeft)}</p>`}
      <div class="actions"><button class="btn" data-act="syncNow" ${A.sync.busy ? 'disabled' : ''}>${icon('refresh')}${A.sync.busy ? t('m_syncing') : t('m_syncNow')}</button>
        ${sheet ? '' : `<button class="btn ghost" data-act="downloadPhotos" ${A.sync.busy ? 'disabled' : ''}>${icon('image')}${t('m_downloadPhotos')}</button>`}</div>
      ${sheet ? '' : '<p class="muted" id="photo-progress"></p>'}</section>
    ${hoursCard()}
    ${Platform.secure || sheet ? '' : `<section class="card"><h3>${t('m_modeTitle')}</h3><div class="group"><div class="g-row"><span class="g-ic">${icon('refresh')}</span><span class="g-txt"><b>${t('m_wifiFirst')}</b></span><button class="switch ${A.mode === 'cloud' ? '' : 'on'}" role="switch" aria-checked="${A.mode !== 'cloud'}" data-act="wifiToggle" aria-label="${esc(t('m_wifiFirst'))}"></button></div></div></section>`}
    ${sheet ? '' : `<section class="card"><h3>${t('m_lockSection')}</h3><div class="group">
      ${A.lockOff ? '' : `<button class="g-row" data-act="lockNow"><span class="g-ic">${icon('lock')}</span><span class="g-txt">${t('m_lockNow')}</span>${icon('right', 'flip g-chev')}</button>
      <button class="g-row" data-act="changePin"><span class="g-ic">${icon('refresh')}</span><span class="g-txt">${t('m_changePin')}</span>${icon('right', 'flip g-chev')}</button>`}
      ${A.bioAvail && !A.lockOff ? `<div class="g-row"><span class="g-ic">${icon('fingerprint')}</span><span class="g-txt"><b>${t('m_bioOn')}</b><small>${t('m_bioHint')}</small></span><button class="switch ${A.bioOn ? 'on' : ''}" role="switch" aria-checked="${!!A.bioOn}" data-act="bioToggle" aria-label="${esc(t('m_bioOn'))}"></button></div>` : ''}
      <div class="g-row"><span class="g-ic">${icon('lock')}</span><span class="g-txt"><b>${t('m_pinAsk')}</b><small>${t(A.lockOff ? 'm_pinAskOff' : 'm_pinAskOn')}</small></span><button class="switch ${A.lockOff ? '' : 'on'}" role="switch" aria-checked="${!A.lockOff}" data-act="${A.lockOff ? 'pinOn' : 'pinOff'}" aria-label="${esc(t('m_pinAsk'))}"></button></div></div></section>`}
    ${sheet ? '' : `<section class="card"><h3>${t('m_disconnectSection')}</h3><p class="muted">${t('m_disconnectText')}</p><button class="btn danger" data-act="disconnect">${icon('trash')}${t('m_disconnectBtn')}</button></section>`}
    <p class="muted center small">${t('m_version', esc(APP_VERSION))}</p>${signature()}`;
}

// ---- actions
ACT.openPatients = () => { A.screen = 'patients'; render(); };
ACT.showMore = () => { A.limit += 100; $('#plist').innerHTML = listRowsHtml(); };
ACT.sizeStep = async (el) => { await Prefs.save({ scale: Prefs.get().scale + Number(el.dataset.d) * Prefs.STEP }); render(); };
ACT.sizeReset = async () => { await Prefs.save({ scale: 100 }); render(); };
ACT.setLook = async (el) => { await Prefs.save({ look: el.dataset.look }); render(); };
ACT.setTheme = async (el) => { await Prefs.save({ theme: el.dataset.theme }); render(); };
ACT.setPalette = async (el) => { await Prefs.save({ palette: el.dataset.v }); render(); };
ACT.setChip = (el) => { A.chip = el.dataset.chip; A.limit = 100; repaintFilters(); $('#plist').innerHTML = listRowsHtml(); };
ACT.setSort = (el) => { A.sort = el.dataset.sort; A.limit = 100; repaintFilters(); $('#plist').innerHTML = listRowsHtml(); };
ACT.wifiToggle = async () => { A.mode = A.mode === 'cloud' ? 'auto' : 'cloud'; await Platform.kv.set('mode', A.mode); render(); };
ACT.saveAddr = async () => {
  let v = $('#lan-addr').value.trim();
  if (v && !/^https?:\/\//i.test(v)) v = 'http://' + v;
  try { if (v) v = new URL(v).origin; } catch { toast(t('m_badCode'), true); return; }
  await Platform.kv.set('addr', { lan: v || null });
  A.pairing.lans = v ? [v] : [];
  toast(t('m_addressSaved'));
};
ACT.lockNow = () => lockApp();
// SEC-11: the PIN on or off. Turning it off needs the PIN and a warning; the phone then opens straight into the copy (the data still disappears
// after the number of days the computer says, and "Disconnect" from the computer still erases it).
function pinSheetFlow(steps, finish) {
  const st = { n: 0, got: [] };
  const body = (msg = '', shake = false) => `<h3>${t(steps[st.n].title)}</h3><p class="muted">${t(steps[st.n].hint)}</p>${msg ? `<p class="error-line">${esc(msg)}</p>` : ''}${padHtml(shake)}
    <div class="sheet-actions"><button class="btn ghost" data-sheet="close">${t('m_cancel')}</button></div>`;
  const show = (msg, shake) => { $('.sheet-body').innerHTML = body(msg, shake); padStart(onPin); };
  const onPin = async (pin) => {
    const bad = steps[st.n].check ? await steps[st.n].check(pin, st.got) : null;
    if (bad) { if (bad.back !== undefined) { st.n = bad.back; st.got = []; } return show(bad.msg, true); }
    st.got.push(pin);
    if (st.n < steps.length - 1) { st.n++; return show(); }
    await finish(st.got);
  };
  openSheet(body(), { cls: 'tall' });
  A.sheetPad = true; padStart(onPin);
}
ACT.pinOff = async () => {
  if (!(await confirmBox(t(Platform.secure ? 'm_pinOffWarnWeb' : 'm_pinOffWarn'), t('m_pinOffGo')))) return;
  pinSheetFlow([{ title: 'm_pinOffTitle', hint: 'm_pinCurrent', check: async (pin) => ((await Vault.unlock(pin, await Platform.kv.get('vault'))) ? null : { msg: t('m_pinWrong', Vault.MAX_TRIES) }) }], async ([pin]) => {
    const secret = await Vault.unlock(pin, await Platform.kv.get('vault'));
    await storeOpenSecret(secret);
    if (!(await readOpenSecret())) { closeSheet(); return toast(t('m_pinOffFailed'), true); }   // never leave the phone without a way in
    await Platform.kv.set('lockmode', 'open'); await Platform.kv.del('vault'); await Platform.kv.del('fails'); await Platform.kv.del('locked_until');
    try { await Biometric.remove(); } catch { /* none */ }
    await Platform.kv.del('bio'); A.bioOn = false; A.lockOff = true;
    closeSheet(); toast(t('m_pinOffDone')); render();
  });
};
ACT.pinOn = () => pinSheetFlow([
  { title: 'm_pinOnTitle', hint: 'm_pinNewOne' },
  { title: 'm_pinOnTitle', hint: 'm_pinRepeat', check: (pin, got) => (pin === got[0] ? null : { msg: t('m_pinMismatch'), back: 0 }) },
], async ([pin]) => {
  const stored = { key: b64(A.pairing.key), token: A.pairing.token, deviceId: A.pairing.deviceId, cloud: A.pairing.cloud, lans: A.pairing.lans };
  await Platform.kv.set('vault', await Vault.lock(pin, stored)); await Platform.kv.set('fails', 0); await Platform.kv.del('lockmode');
  await dropOpenSecret();
  A.lockOff = false; touchActivity(); closeSheet(); toast(t('m_pinOnDone')); render();
});

// SEC-10: fingerprint unlock on or off (from the unlocked app, so the secret is at hand)
ACT.bioToggle = async () => {
  if (A.bioOn) { await Biometric.remove(); await Platform.kv.del('bio'); A.bioOn = false; toast(t('m_bioIsOff')); return render(); }
  try {
    await Biometric.enable({ key: b64(A.pairing.key), token: A.pairing.token, deviceId: A.pairing.deviceId, cloud: A.pairing.cloud, lans: A.pairing.lans });
    await Platform.kv.set('bio', 1); A.bioOn = true; toast(t('m_bioIsOn')); render();
  } catch { toast(t('m_bioFailed'), true); }
};
// changing the PIN: the current one, the new one, the new one again (on the same pad)
ACT.changePin = () => {
  const st = { n: 'old', old: null, first: null };
  const heads = { old: 'm_pinCurrent', new: 'm_pinNewOne', again: 'm_pinRepeat' };
  const body = (msg = '', shake = false) => `<h3>${t('m_changePin')}</h3><p class="muted">${t(heads[st.n])}</p>${msg ? `<p class="error-line">${esc(msg)}</p>` : ''}${padHtml(shake)}
    <div class="sheet-actions"><button class="btn ghost" data-sheet="close">${t('m_cancel')}</button></div>`;
  const show = (msg, shake) => { $('.sheet-body').innerHTML = body(msg, shake); padStart(onPin); };
  const onPin = async (pin) => {
    const rec = await Platform.kv.get('vault');
    if (st.n === 'old') { if (!(await Vault.unlock(pin, rec))) return show(t('m_pinWrong', Vault.MAX_TRIES), true); st.old = pin; st.n = 'new'; return show(); }
    if (st.n === 'new') { st.first = pin; st.n = 'again'; return show(); }
    if (pin !== st.first) { st.n = 'new'; st.first = null; return show(t('m_pinMismatch'), true); }
    const secret = await Vault.unlock(st.old, rec);
    await Platform.kv.set('vault', await Vault.lock(pin, secret));
    closeSheet(); toast(t('m_pinChanged'));
  };
  openSheet(body(), { cls: 'tall' });
  A.sheetPad = true; padStart(onPin);
};
