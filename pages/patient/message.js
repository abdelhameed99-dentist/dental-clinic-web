'use strict';

// ---------- COM-03: a saved message to this patient ----------
// Pick a saved message (or type "/" and its short word, e.g. /loc), in the language the patient reads. The text is filled in with
// the patient's name, the clinic details, the balance and the next appointment, and can be changed before sending (in the chat: pages/chats.js).

let MSGS = [];
async function reloadMessages() { MSGS = await api.listMessageTemplates(); }

// the language a patient reads: the one saved with the patient, else Arabic for a name written in Arabic letters
const guessLang = (name) => (/[\u0600-\u06FF]/.test(String(name || '')) ? 'ar' : 'en');
const msgLangOf = (p) => (p.language === 'ar' || p.language === 'en' ? p.language : guessLang(p.name));

// what {name}, {clinic}, {address}... mean for this patient, in one language
function msgValues(lang, who = { p: P.p, appts: P.appts }) {
  const p = who.p, ar = lang === 'ar';
  const next = (who.appts || []).filter((a) => ['scheduled', 'confirmed'].includes(a.status) && a.date >= isoToday())
    .sort((a, b) => `${a.date} ${a.time || ''}`.localeCompare(`${b.date} ${b.time || ''}`))[0];
  return {
    name: p.name,
    clinic: (ar ? SET.clinic_name_ar : SET.clinic_name_en) || `${tIn(lang, 'brandName')} · ${tIn(lang, 'brandSub')}`,
    doctor: tIn(lang, 'brandName'),
    phone: SET.clinic_phone || '',
    address: (ar ? SET.clinic_address_ar : SET.clinic_address_en) || '',
    map: SET.clinic_map || '',
    hours: (ar ? SET.clinic_hours_ar : SET.clinic_hours_en) || '',
    balance: `${fmtNum(Math.max(p.remaining, 0))} ${tIn(lang, 'currency')}`,
    date: next ? parseISO(next.date).toLocaleDateString(ar ? 'ar-EG-u-nu-latn' : 'en-GB', { weekday: 'long', day: 'numeric', month: 'long' }) : '',
    time: next ? next.time || '' : '',
  };
}
// the placeholders a text uses that have nothing to fill them with
const msgMissing = (tpl, vals) => [...new Set([...String(tpl).matchAll(/\{(\w+)\}/g)].map((m) => m[1]))].filter((k) => k in vals && vals[k] === '');

function copyText(text) {
  const ta = document.createElement('textarea');
  ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
  document.body.appendChild(ta); ta.select();
  try { document.execCommand('copy'); } finally { ta.remove(); }
}

// COM-01: "Message" opens the patient's chat (the Chats page, like a messenger) instead of a window in the middle of the screen.
// `pid` is the patient (the open one by default); `shortcut` puts a saved message in the box at once (a recall: the check-up message).
function openMessage({ pid = S.pid, shortcut = '' } = {}) {
  openChat(`p${pid}`, { shortcut });
}

register({ patientMessage: () => openMessage() });
