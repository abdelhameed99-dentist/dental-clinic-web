'use strict';

const loc = () => (LANG === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB');

const fmtNum = (n) => Number(n).toLocaleString('en', { maximumFractionDigits: 2 });

// SET-04: the clinic's currency (Settings > Clinic details); Egyptian pounds unless another is chosen. Shared with the phone app.
const CURRENCIES = ['EGP', 'SAR', 'AED', 'KWD', 'QAR', 'BHD', 'OMR', 'JOD', 'LYD', 'IQD', 'USD', 'EUR', 'GBP', 'RUB', 'TRY'];
let CURRENCY = 'EGP';
const setCurrency = (c) => { CURRENCY = CURRENCIES.includes(c) ? c : 'EGP'; };
const cur = () => t('cur_' + CURRENCY);
const fmtMoney = (n) => `${fmtNum(n)} ${cur()}`;

const parseISO = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };

const toISO = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

const fmtDate = (s) => (s ? parseISO(s.slice(0, 10)).toLocaleDateString(loc(), { day: 'numeric', month: 'short', year: 'numeric' }) : '');

const fmtDateTime = (s) => (s ? new Date(s).toLocaleString(loc(), { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '');
// PAT-03 medical alerts: "Allergy: Penicillin", and a small red mark (with the text on hover) for lists and appointment cards
// a ticked medical item carries its Arabic name too (note_ar)
const alertNote = (a) => (LANG === 'ar' && a.note_ar ? a.note_ar : a.note);
// "Diabetes" for a ticked item that already says what the alert is, "Allergy: Penicillin" otherwise
const alertText = (a) => {
  const label = t('alert_' + a.kind), note = alertNote(a) || '';
  const same = !!note && a.note_ar !== undefined && (note.toLowerCase().includes(label.toLowerCase()) || label.toLowerCase().includes(note.toLowerCase()));
  return `${same ? note : label}${note && !same ? ': ' + note : ''}`;
};
// WEB-22: what was paid on a treatment: money tied to it plus its share of money paid without naming a treatment
const paidOn = (x) => (x.patient_paid || 0) + (x.general_paid || 0);
const alertBadge = (alerts) => (alerts && alerts.length ? `<i class="alert-dot" title="${esc(alerts.map(alertText).join(' · '))}" aria-label="${esc(t('alertsTitle'))}">!</i>` : '');
const alertBanner = (alerts) => (alerts && alerts.length ? `<div class="alert-banner" role="alert"><b>${icon('alert')}${t('alertsTitle')}</b>${alerts.map((a) => `<span class="ab-chip kind-${a.kind}">${esc(alertText(a))}</span>`).join('')}</div>` : '');
// SCH-03 appointment flow: booked -> confirmed -> arrived -> in chair -> completed, or no-show / cancelled
const APPT_ALL = ['scheduled', 'confirmed', 'arrived', 'in_chair', 'completed', 'no_show', 'cancelled'];
const APPT_NEXT = { scheduled: 'confirmed', confirmed: 'arrived', arrived: 'in_chair', in_chair: 'completed' };
const APPT_CLASS = { scheduled: 'sc', confirmed: 'cf', arrived: 'ar', in_chair: 'ic', completed: 'cm', cancelled: 'cn', no_show: 'ns' };
// PAT-04: the patient ID shown next to a name (two patients can have the same name)
// REC-02: what a call is about. A recall made by the app is described from the treatment, in the language of the screen.
const callReason = (c) => (c.source === 'recall' ? `${t('recallPill')}: ${LANG === 'ar' && c.recall_name_ar ? c.recall_name_ar : (c.reason || '')}` : (c.reason || ''));
const idTag = (id) => (id ? `<span class="pid">${esc(t('idLabel', id))}</span>` : '');
const fmtDayMonth = (s) => parseISO(s).toLocaleDateString(loc(), { day: 'numeric', month: 'long' });

const isoToday = () => toISO(new Date());

const ageOf = (s) => { const b = parseISO(s), n = new Date(); let a = n.getFullYear() - b.getFullYear(); if (n < new Date(n.getFullYear(), b.getMonth(), b.getDate())) a--; return a; };

// PAT-08: a patient's age: from the birth date, or else the age that was typed, grown by the years since the day it was typed
const ageShown = (p) => {
  if (!p) return null;
  if (p.birthday) return ageOf(p.birthday);
  if (p.age_years === null || p.age_years === undefined || !p.age_on) return null;
  const b = parseISO(p.age_on), n = new Date(); let y = n.getFullYear() - b.getFullYear(); if (n < new Date(n.getFullYear(), b.getMonth(), b.getDate())) y--;
  return p.age_years + Math.max(0, y);
};

// "7d", "14d", "1m", "3m", "6m" -> a date from today
function dateAfter(code) {
  const d = new Date(); const n = parseInt(code, 10);
  if (code.endsWith('m')) d.setMonth(d.getMonth() + n); else d.setDate(d.getDate() + n);
  return toISO(d);
}

const cname = (c) => (LANG === 'ar' ? c.name_ar : c.name_en);

const trName = (x) => (x.name_en ? (LANG === 'ar' ? x.name_ar : x.name_en) : x.description);
// WEB-40: a lab work in the screen's language: the program sends `description_ar` for a name it wrote itself (db/names.js), typed text stays
// as typed. (Not `labName`: the phone app, which loads this file too, declares that name itself.)
const labTitle = (o) => (LANG === 'ar' && o.description_ar ? o.description_ar : o.description);
// WEB-40: a visit's reason in the screen's language (`reason_ar` comes with it when the program wrote the reason from a treatment)
const visitReason = (a) => (LANG === 'ar' && a.reason_ar ? a.reason_ar : a.reason || '');

function fileUrl(p) {
  let s = p.replace(/\\/g, '/');
  if (!s.startsWith('/')) s = '/' + s;
  return 'file://' + encodeURI(s).replace(/[?#]/g, encodeURIComponent);
}

// "HH:MM" -> minutes since midnight (and back)
const toMinutes = (hhmm) => { const [h, m] = String(hhmm || '0:0').split(':').map(Number); return h * 60 + (m || 0); };
const fromMinutes = (n) => `${String(Math.floor(n / 60)).padStart(2, '0')}:${String(n % 60).padStart(2, '0')}`;
const addDays = (iso, n) => { const d = parseISO(iso); d.setDate(d.getDate() + n); return toISO(d); };
const weekdayName = (iso, style = 'short') => parseISO(iso).toLocaleDateString(loc(), { weekday: style });
// First day of the week containing `iso`, for the configured week start
function weekStartOf(iso) {
  const startDay = { saturday: 6, sunday: 0, monday: 1 }[setting('week_start')] ?? 6;
  const d = parseISO(iso);
  return addDays(iso, -((d.getDay() - startDay + 7) % 7));
}
// Fills {name}, {date} and {time} in a reminder message
const fillTemplate = (tpl, vars) => String(tpl).replace(/\{(\w+)\}/g, (m, k) => (vars[k] !== undefined ? vars[k] : m));
