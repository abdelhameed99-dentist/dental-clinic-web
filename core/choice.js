'use strict';
// DR-06: quick ways to enter things.
//  - choiceHtml: a few options as buttons (Male | Female) instead of a dropdown: one click chooses.
//  - dateParts: a date as three boxes (day, month, year): type it, or pick each part from the list that opens.

// The value lives in a hidden input with `id`, so val(id) and the drafts work as they did with a dropdown.
// options: [[value, label], ...]. clearable: clicking the chosen one again clears it. inputAttrs: e.g. data-chg="setting" data-k="week_start".
function choiceHtml(id, options, value, { clearable = false, inputAttrs = '' } = {}) {
  const cur = String(value ?? '');
  return `<div class="choice" role="radiogroup" data-choice="${esc(id)}" data-clearable="${clearable ? 1 : 0}"><input type="hidden" id="${esc(id)}" value="${esc(cur)}" ${inputAttrs}>${
    options.map(([v, label]) => `<button type="button" class="choice-btn ${cur === String(v) ? 'on' : ''}" role="radio" aria-checked="${cur === String(v)}" data-act="choose" data-cv="${esc(v)}">${esc(label)}</button>`).join('')}</div>`;
}

// Chooses a value in a choice group from code too (tests, drafts)
function setChoice(box, v) {
  const input = $('input[type="hidden"]', box);
  input.value = v;
  box.querySelectorAll('.choice-btn').forEach((b) => { const on = b.dataset.cv === v; b.classList.toggle('on', on); b.setAttribute('aria-checked', on); });
  input.dispatchEvent(new Event('input', { bubbles: true }));
  input.dispatchEvent(new Event('change', { bubbles: true }));
}

// (the attribute is data-cv, not data-v: dialogs already use data-v for their OK / Cancel buttons)
// Makes the buttons agree with the hidden values, e.g. after a draft was put back
function syncChoices(root = document) {
  root.querySelectorAll('.choice').forEach((box) => { const v = $('input[type="hidden"]', box).value; box.querySelectorAll('.choice-btn').forEach((b) => { const on = b.dataset.cv === v; b.classList.toggle('on', on); b.setAttribute('aria-checked', on); }); });
}

register({
  choose: (el) => {
    const box = el.closest('.choice');
    const cur = $('input[type="hidden"]', box).value;
    setChoice(box, cur === el.dataset.cv && box.dataset.clearable === '1' ? '' : el.dataset.cv);
  },
});

// ---------- date of birth in three parts ----------
const MONTH_NAMES = {
  en: ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'],
  ar: ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'],
  ru: ['январь', 'февраль', 'март', 'апрель', 'май', 'июнь', 'июль', 'август', 'сентябрь', 'октябрь', 'ноябрь', 'декабрь'],
};
const monthLabel = (m) => (LANG === 'ar' ? MONTH_NAMES.ar : MONTH_NAMES[LANG === 'ru' ? 'ru' : 'en'].map((n) => n[0].toUpperCase() + n.slice(1)))[m - 1];
// "5", "05", "may", "ماي..." -> 5 ; anything else -> 0
function parseMonth(s) {
  s = toEnglishDigits(s).trim().toLowerCase();
  if (/^\d{1,2}$/.test(s)) { const n = Number(s); return n >= 1 && n <= 12 ? n : 0; }
  if (s.length < 3) return 0;
  const i = [...MONTH_NAMES.en, ...MONTH_NAMES.ar, ...MONTH_NAMES.ru].findIndex((n) => n.startsWith(s));
  return i < 0 ? 0 : (i % 12) + 1;
}
// "85" -> 1985, "05" -> 2005, "1985" -> 1985 (two digits: this century if that is not in the future)
function parseYear(s) {
  s = toEnglishDigits(s).trim();
  if (!/^\d{2}$|^\d{4}$/.test(s)) return 0;
  let y = Number(s);
  if (s.length === 2) y += y <= new Date().getFullYear() % 100 ? 2000 : 1900;
  return y >= 1900 && y <= new Date().getFullYear() ? y : 0;
}

function dateParts(id, iso, label) {
  const [y, m, d] = iso && /^\d{4}-\d{2}-\d{2}$/.test(iso) ? iso.split('-').map(Number) : ['', '', ''];
  const thisYear = new Date().getFullYear();
  const box = (part, ph, list, val, w) => `<input id="${id}-${part}" class="dp-${part}" list="dl-${part}" inputmode="${part === 'm' ? 'text' : 'numeric'}" maxlength="${part === 'y' ? 4 : part === 'm' ? 12 : 2}" autocomplete="off" placeholder="${esc(ph)}" aria-label="${esc(t(list))}" value="${esc(val)}">`;
  return `<div class="field dparts" data-dparts="${esc(id)}"><span>${label}</span>
    <div class="dp-row">${box('d', t('dpDay'), 'dpDay', d, 2)}${box('m', t('dpMonth'), 'dpMonth', m ? monthLabel(m) : '', 12)}${box('y', t('dpYear'), 'dpYear', y, 4)}
      <input type="hidden" id="${esc(id)}" value="${esc(iso || '')}"><i class="dp-age" id="${esc(id)}-age"></i></div></div>`;
}

// datalists with the choices (shared by every date box on the page)
function ensureDateLists() {
  if (document.getElementById('dl-d')) { // names change with the language
    document.getElementById('dl-m').innerHTML = Array.from({ length: 12 }, (_, i) => `<option value="${monthLabel(i + 1)}"></option>`).join('');
    return;
  }
  const thisYear = new Date().getFullYear();
  const holder = document.createElement('div');
  holder.innerHTML = `<datalist id="dl-d">${Array.from({ length: 31 }, (_, i) => `<option value="${i + 1}"></option>`).join('')}</datalist>
    <datalist id="dl-m">${Array.from({ length: 12 }, (_, i) => `<option value="${monthLabel(i + 1)}"></option>`).join('')}</datalist>
    <datalist id="dl-y">${Array.from({ length: 111 }, (_, i) => `<option value="${thisYear - i}"></option>`).join('')}</datalist>`;
  document.body.appendChild(holder);
}

// Reads the three boxes: { value: 'YYYY-MM-DD' | '', state: 'empty' | 'ok' | 'incomplete' | 'invalid' }
function readDateParts(id) {
  const g = (p) => (document.getElementById(`${id}-${p}`) || {}).value || '';
  const dd = toEnglishDigits(g('d')).trim(), mm = g('m').trim(), yy = g('y').trim();
  if (!dd && !mm && !yy) return { value: '', state: 'empty' };
  if (!dd || !mm || !yy) return { value: '', state: 'incomplete' };
  const d = Number(dd), m = parseMonth(mm), y = parseYear(yy);
  if (!(d >= 1 && d <= 31) || !m || !y) return { value: '', state: 'invalid' };
  const date = new Date(y, m - 1, d);
  if (date.getMonth() !== m - 1 || date > new Date()) return { value: '', state: 'invalid' };
  return { value: toISO(date), state: 'ok' };
}

// Keeps the hidden value, the age and the colours in step with the boxes
function syncDateParts(id, { quiet = false } = {}) {
  const r = readDateParts(id);
  const hidden = document.getElementById(id);
  if (!hidden) return r;
  const changed = hidden.value !== r.value;
  hidden.value = r.value;
  const age = document.getElementById(`${id}-age`);
  if (age) age.textContent = '';
  const ageIn = document.getElementById('f-age');   // PAT-08: a birth date fills the age box (and locks it); without a birth date the age can be typed
  if (id === 'f-birthday' && ageIn) { ageIn.disabled = !!r.value; if (r.value) ageIn.value = ageOf(r.value); else if (changed) ageIn.value = ''; }
  document.querySelectorAll(`[data-dparts="${id}"] input[list]`).forEach((i) => i.classList.toggle('bad', r.state === 'invalid' || (r.state === 'incomplete' && !i.value.trim())));
  if (changed && !quiet) { hidden.dispatchEvent(new Event('input', { bubbles: true })); hidden.dispatchEvent(new Event('change', { bubbles: true })); }
  return r;
}

// typing: the month name is completed to the full name when the box is left, and focus moves on as soon as a part is complete
view.addEventListener('input', (e) => {
  const el = e.target, box = el.closest && el.closest('[data-dparts]');
  if (!box || el.type === 'hidden') return;
  const id = box.dataset.dparts, part = el.id.slice(id.length + 1), v = toEnglishDigits(el.value).trim();
  if (part === 'd' && (v.length === 2 || Number(v) > 3)) document.getElementById(`${id}-m`).focus();
  if (part === 'm' && (/^\d+$/.test(v) && (v.length === 2 || Number(v) > 1))) document.getElementById(`${id}-y`).focus();
  syncDateParts(id);
});
view.addEventListener('focusin', (e) => { if (e.target.closest && e.target.closest('[data-dparts]')) ensureDateLists(); });
view.addEventListener('focusout', (e) => {
  const el = e.target, box = el.closest && el.closest('[data-dparts]');
  if (!box || el.type === 'hidden') return;
  const id = box.dataset.dparts, part = el.id.slice(id.length + 1);
  if (part === 'm') { const m = parseMonth(el.value); if (m) el.value = monthLabel(m); }
  if (part === 'y') { const y = parseYear(el.value); if (y) el.value = String(y); }
  if (part === 'd' && /^\d$/.test(el.value.trim())) el.value = el.value.trim();
  syncDateParts(id);
});
