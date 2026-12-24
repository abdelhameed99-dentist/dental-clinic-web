'use strict';
// PAT-02: everything that happened to a patient, in one feed: what is still to come on top, then the past, newest first, by month.
// Built from the records the patient page already has (the same bundle on the computer and on the phone), so nothing is counted twice
// and nothing can disagree with the other tabs. Shared: the phone app gets this file too (mobile/build.js).
const TL_TYPES = ['visit', 'consult', 'treatment', 'diagnosis', 'payment', 'photo', 'call', 'lab', 'task'];
const TL_TAB = { visit: 'followup', call: 'followup', task: 'followup', treatment: 'plan', diagnosis: 'chart', consult: 'followup', payment: 'billing', photo: 'photos', lab: 'lab', patient: 'details' };
const TL_ICON = { visit: 'calendar', call: 'phone', task: 'check', treatment: 'check', diagnosis: 'activity', consult: 'mic', payment: 'dollar', photo: 'image', lab: 'tag', patient: 'user' };

// "2026-11-05", "2026-11-05T10:30" or a full ISO time (kept in UTC) -> local "YYYY-MM-DDTHH:MM" (or just the day)
function tlStamp(s) {
  if (!s) return '';
  const v = String(s);
  if (/[zZ]$|[+-]\d\d:\d\d$/.test(v)) {
    const d = new Date(v);
    if (Number.isNaN(d.getTime())) return v.slice(0, 16);
    const p = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
  }
  return v.slice(0, 16).replace(' ', 'T');
}

// P: { p, treatments, diagnoses, labOrders, payments, photos, appts, calls, tasks } -> [{ type, sub, at, day, future, ref }]
function timelineOf(P, today) {
  const out = [];
  const add = (type, when, sub, ref) => { const at = tlStamp(when); if (at) out.push({ type, sub, at, day: at.slice(0, 10), ref }); };
  const p = (P && P.p) || {};
  add('patient', p.created_at, 'registered', p);
  for (const d of (P && P.diagnoses) || []) add('diagnosis', d.date || d.created_at, d.status === 'resolved' ? 'resolved' : 'found', d);
  for (const x of (P && P.treatments) || []) {
    if (x.agreed_date) add('treatment', x.agreed_date, 'accepted', x);
    if (x.done_date) add('treatment', x.done_date, 'done', x);
    if (x.status === 'declined' && x.declined_date) add('treatment', x.declined_date, 'declined', x);   // TRT-01b
  }
  for (const a of (P && P.appts) || []) add('visit', a.time ? `${a.date}T${a.time}` : a.date, a.status, a);
  for (const c of (P && P.calls) || []) add('call', c.status === 'done' && c.done_at ? c.done_at : c.time ? `${c.date}T${c.time}` : c.date, c.status === 'done' ? 'done' : 'due', c);
  for (const x of (P && P.payments) || []) add('payment', x.date, x.method || 'cash', x);
  for (const x of (P && P.consultations) || []) add('consult', x.started_at && x.file_path ? x.started_at : x.date, x.approved_at ? 'approved' : 'draft', x);   // AI-05a (the computer only)
  for (const ph of (P && P.photos) || []) add('photo', ph.date, ph.category === 'xray' ? 'xray' : 'clinical', ph);
  for (const o of (P && P.labOrders) || []) {
    add('lab', o.created_at, 'ordered', o);
    if (o.sent_date) add('lab', o.sent_date, 'sent', o);
    if (o.received_date) add('lab', o.received_date, 'received', o);
  }
  for (const k of (P && P.tasks) || []) {
    add('task', k.created_at, 'made', k);
    if (k.done_at) add('task', k.done_at, 'done', k);
  }
  const now = today || (() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; })();
  for (const e of out) e.future = e.day > now;
  // what is to come: the nearest first; the past: the newest first
  const future = out.filter((e) => e.future).sort((a, b) => a.at.localeCompare(b.at));
  const past = out.filter((e) => !e.future).sort((a, b) => b.at.localeCompare(a.at));
  return [...future, ...past];
}

// the feed as HTML (computer and phone); filter: 'all' or one of TL_TYPES
function timelineHtml(items, filter = 'all') {
  const counts = Object.fromEntries(TL_TYPES.map((k) => [k, items.filter((e) => e.type === k).length]));
  const chips = `<div class="choice tl-filter">${['all', ...TL_TYPES.filter((k) => counts[k])].map((k) => `<button type="button" class="choice-btn ${filter === k ? 'on' : ''}" data-act="tlFilter" data-v="${k}" aria-pressed="${filter === k}">${t(k === 'all' ? 'tlAll' : 'tl_' + k)}${k === 'all' ? '' : ` <small>${counts[k]}</small>`}</button>`).join('')}</div>`;
  const shown = filter === 'all' ? items : items.filter((e) => e.type === filter);
  if (!shown.length) return `${chips}<p class="empty">${t('tlEmpty')}</p>`;
  const tooth = (n) => (n ? ` · ${t('tooth')} ${TN(n)}` : '');
  const title = (e) => {
    const r = e.ref || {};
    switch (e.type) {
      case 'patient': return t('tlRegistered');
      case 'diagnosis': return `${t('tlDx', r.name_en ? (LANG === 'ar' ? r.name_ar : r.name_en) : (r.description || ''))}${tooth(r.tooth)}`;
      case 'treatment': return `${t(e.sub === 'done' ? 'tlTxDone' : e.sub === 'declined' ? 'tlTxDeclined' : 'tlTxAccepted', trName(r))}${tooth(r.tooth)}${e.sub === 'declined' && r.declined_reason ? ' · ' + (r.declined_reason === 'Another option was chosen' ? t('otherOptionChosen') : r.declined_reason) : ''}`;
      case 'visit': return `${t('tlVisit')}${r.reason ? ' · ' + visitReason(r) : ''}`;
      case 'call': return `${t(e.sub === 'done' ? 'tlCallDone' : 'tlCallDue')}${callReason(r) ? ' · ' + callReason(r) : ''}`;
      case 'payment': return r.amount < 0 ? `${t('tlRefund', fmtMoney(-r.amount))}${r.note ? ' · ' + r.note : ''}` : t('tlPayment', fmtMoney(r.amount));
      case 'photo': return `${t(e.sub === 'xray' ? 'tlXray' : 'tlPhoto')}${tooth(r.tooth)}${r.caption ? ' · ' + r.caption : ''}`;
      case 'lab': return t({ ordered: 'tlLabOrdered', sent: 'tlLabSent', received: 'tlLabReceived' }[e.sub], labTitle(r) || '');
      case 'task': return t(e.sub === 'done' ? 'tlTaskDone' : 'tlTaskMade', r.title || '');
      case 'consult': return `${t(e.sub === 'approved' ? 'tlConsult' : 'tlConsultDraft')}${r.note && (r.note.complaint || r.note.diagnosis) ? ' · ' + (r.note.complaint || r.note.diagnosis) : ''}`;
      default: return '';
    }
  };
  const pill = (e) => {
    if (e.type === 'visit') return `<span class="pill st-${e.sub}">${t('st_' + e.sub)}</span>`;
    if (e.type === 'payment') return `<span class="pill info">${t(e.sub)}</span>`;
    if (e.type === 'diagnosis' && e.sub === 'resolved') return `<span class="pill gray">${t('tlResolved')}</span>`;
    return '';
  };
  const when = (e) => `${fmtDate(e.day)}${e.at.length > 10 && e.type !== 'payment' && e.type !== 'photo' ? ' · ' + e.at.slice(11, 16) : ''}`;
  const monthOf = (day) => { const [y, m] = day.split('-').map(Number); return new Date(y, m - 1, 1).toLocaleDateString(LANG === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB', { month: 'long', year: 'numeric' }); };
  let group = null, html = '';
  for (const e of shown) {
    const g = e.future ? 'future' : e.day.slice(0, 7);
    if (g !== group) { group = g; html += `<div class="tl-group">${e.future ? t('tlComing') : esc(monthOf(e.day))}</div>`; }
    html += `<button type="button" class="tl-item tl-${e.type} ${e.future ? 'future' : ''}" data-act="tlGo" data-tab="${TL_TAB[e.type]}">
      <span class="tl-dot">${icon(TL_ICON[e.type])}</span><span class="tl-main"><b>${esc(title(e))}</b><small>${esc(when(e))}</small></span>${pill(e)}</button>`;
  }
  return `${chips}<div class="tl-list">${html}</div>`;
}

if (typeof module === 'object' && module.exports) module.exports = { timelineOf, tlStamp, TL_TYPES, TL_TAB };
