'use strict';
// AI-09a: the smart search in the quick finder. The computer reads fixed phrases ("owes money", "unfinished root canal", "عليه فلوس"...)
// itself (db/smart-search.js); this file only shows what it understood and the patients it found. Nothing is sent anywhere.

const SS_EXAMPLES = [
  ['owes money', 'عليه فلوس'], ['unfinished root canal', 'علاج عصب لم ينته'], ['accepted, not booked', 'مقبول بدون موعد'],
  ['not seen for 6 months', 'لم يحضر منذ 6 شهور'], ['birthday this week', 'عيد ميلاد هذا الأسبوع'], ['waiting for the lab', 'في انتظار المعمل'],
  ['diabetes', 'سكر'], ['calls due', 'مكالمات'],
];
// which tab of the patient answers the question
const SS_TAB = { owes: 'billing', tx: 'plan', unbooked: 'plan', dx: 'chart', tooth: 'chart', notSeen: 'followup', noShow: 'followup', calls: 'followup',
  waitlist: 'followup', lab: 'lab', labOwed: 'lab', alert: 'details', birthday: 'details', newPatient: 'details' };
const ssName = (o) => (o ? (LANG === 'ar' ? o.ar || o.en : o.en || o.ar) : '');
const ssItem = (r) => (r.name_en ? (LANG === 'ar' ? r.name_ar || r.name_en : r.name_en) : r.description || '');
const ssTooth = (n) => (n ? `${t('tooth')} ${TN(n)}` : '');

// what was understood, one chip per condition
function ssChip(c) {
  switch (c.k) {
    case 'owes': return c.min ? t(c.gte ? 'ssOwesAtLeast' : 'ssOwesOver', fmtMoney(c.min)) : t('ssOwes');
    case 'tx': return [c.label ? ssName(c.label) : t('ssAnyTx'), t('ssState_' + c.state), ssTooth(c.tooth), c.period ? t('ssPer_' + c.period) : ''].filter(Boolean).join(' · ');
    case 'dx': return [ssName(c.label), t(c.resolved ? 'ssDxResolved' : 'ssDxOpen'), ssTooth(c.tooth)].filter(Boolean).join(' · ');
    case 'tooth': return t('ssOnTooth', TN(c.tooth));
    case 'unbooked': return t('ssUnbooked');
    case 'notSeen': return t('ssNotSeen', c.n, t(`ssUnit_${c.unit}${c.n === 1 ? '1' : ''}`));
    case 'birthday': return t('ssBirthday', t('ssPer_' + c.period));
    case 'newPatient': return t('ssNew', t('ssPer_' + c.period));
    case 'lab': return t(c.late ? 'ssLabLate' : 'ssLab');
    case 'labOwed': return t('ssLabOwed');
    case 'calls': return c.period ? t('ssCallsIn', t('ssPer_' + c.period)) : t('ssCalls');
    case 'noShow': return c.period ? t('ssNoShowIn', t('ssPer_' + c.period)) : t('ssNoShow');
    case 'waitlist': return t('ssWaitlist');
    case 'alert': return c.kind === 'any' ? t('ssAlertAny') : t('alert_' + c.kind);
    default: return c.k;
  }
}
const ssChips = (r) => [...r.understood.map((c) => `<span class="ss-chip">${esc(ssChip(c))}</span>`), r.name ? `<span class="ss-chip name">${esc(t('ssName', r.name))}</span>` : ''].join('');

// why a patient is on the list
function ssWhy(w) {
  switch (w.k) {
    case 'owes': return t('owes', fmtMoney(w.amount));
    case 'tx': return [ssItem(w), ssTooth(w.tooth), t('ssSt_' + w.status), w.date ? fmtDate(w.date) : '', (w.declined_reason === 'Another option was chosen' ? t('otherOptionChosen') : w.declined_reason || '')].filter(Boolean).join(' · ');
    case 'dx': return [ssItem(w), ssTooth(w.tooth), w.date ? fmtDate(w.date) : ''].filter(Boolean).join(' · ');
    case 'unbooked': return t('ssNoVisitBooked');
    case 'lastVisit': return t('ssLastVisit', fmtDate(w.date)) + (w.next ? ' · ' + t('ssNextVisit', fmtDate(w.next)) : '');
    case 'neverCame': return t('ssNeverCame', fmtDate(w.since)) + (w.next ? ' · ' + t('ssNextVisit', fmtDate(w.next)) : '');
    case 'birthday': return t('ssTurns', fmtDate(w.date), w.age);
    case 'newPatient': return t('ssRegistered', fmtDate(w.date));
    case 'lab': return [(LANG === 'ar' && w.description_ar) || ssItem(w), w.lab_name || '', w.sent_date ? t('labSentOn', fmtDate(w.sent_date)) : '', w.expected_date ? t('ssExpected', fmtDate(w.expected_date)) : ''].filter(Boolean).join(' · ');
    case 'labOwed': return t('ssLabDue', fmtMoney(w.amount));
    case 'call': return [t('ssCallOn', fmtDate(w.date)), callReason(w)].filter(Boolean).join(' · ');
    case 'noShow': return t('ssMissedOn', fmtDate(w.date)) + (w.count > 1 ? ` (${w.count})` : '');
    case 'waitlist': return [t('wlSince', fmtDate(tlStamp(w.since).slice(0, 10))), w.reason || ''].filter(Boolean).join(' · ');
    case 'alert': return w.alerts.map(alertText).join(' · ');
    default: return '';
  }
}

// the finder's empty state: what can be asked, as buttons that fill the box
const ssExamplesHtml = () => `<div class="ss-examples"><small>${t('ssTry')}</small>${SS_EXAMPLES.map(([en, ar]) => { const q = LANG === 'ar' ? ar : en; return `<button type="button" class="chip-btn" data-ssx="${esc(q)}">${esc(q)}</button>`; }).join('')}</div>`;

// the row on top of the finder's results when the question was understood
function ssFinderRow(r, i) {
  if (r.refused.length) return `<div class="pick-item ss-row refused"><span class="ss-ico">${icon('search')}</span><span class="finder-main"><b>${t('ssRefused')}</b><small>${ssChips(r)}</small></span></div>`;
  return `<button type="button" class="pick-item ss-row" role="option" data-smart="1" data-fi="${i}"><span class="ss-ico">${icon('search')}</span>
    <span class="finder-main"><b>${r.total ? t('ssShow', r.total) : t('ssNone')}</b><small class="ss-chips">${ssChips(r)}</small></span></button>`;
}

// the list itself
async function openSmartList(q) {
  const r = await api.smartSearch({ q });
  const tab = SS_TAB[(r.understood[0] || {}).k] || 'details';
  const rows = r.rows.map((p) => `<div class="ss-item"><button type="button" class="pick-item" data-pid="${p.id}">${avatar(p.name)}
      <span class="finder-main"><b>${esc(p.name)}${idTag(p.id)}${alertBadge(p.alerts)}</b><small>${esc(p.why.map(ssWhy).filter(Boolean).join(' · '))}</small></span>
      ${p.total > 0 && p.remaining > 0 && !p.why.some((w) => w.k === 'owes') ? `<span class="pill owe">${t('owes', fmtMoney(p.remaining))}</span>` : ''}</button>${phoneLink(p.phone, 'compact')}</div>`).join('');
  return modal(`<div class="ss-head"><b>${t('ssTitle')}</b><span class="count">${r.total}</span></div>
    <div class="ss-chips">${ssChips(r)}</div>
    ${r.refused.length ? `<p class="error-line">${t('ssRefused')}</p>` : ''}
    <div class="ss-list">${rows || `<p class="empty">${t('ssNone')}</p>`}</div>
    ${r.total > r.rows.length ? `<p class="muted small-note">${t('ssFirst', r.rows.length, r.total)}</p>` : ''}
    <p class="muted small-note">${t('ssLocal')}</p>
    <div class="modal-actions"><button class="btn ghost" data-v="0">${t('closePanel')}</button></div>`,
  (e, o, close) => {
    const ph = e.target.closest('[data-act="phoneMenu"]'); if (ph) return openPhoneMenu(ph, ph.dataset.phone);
    const b = e.target.closest('[data-pid]'); if (b) { close(null); return openPatient(Number(b.dataset.pid), tab); }
    if (e.target.closest('[data-v]')) close(null);
  },
  (o) => o.querySelector('.modal').classList.add('ss-modal'));
}
