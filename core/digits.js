'use strict';
// DR-01 / DR-05: whatever the doctor types as digits ends up as English digits (0123…), even from an Arabic keyboard, in every field.
// Same function as db/digits.js (test/digits.test.js checks they agree). The database converts again when it saves.

function toEnglishDigits(s) {
  return String(s ?? '').replace(/[٠-٩۰-۹０-９٫٬＋]/g, (c) => {
    const n = c.charCodeAt(0);
    if (n >= 0x0660 && n <= 0x0669) return String(n - 0x0660);
    if (n >= 0x06f0 && n <= 0x06f9) return String(n - 0x06f0);
    if (n >= 0xff10 && n <= 0xff19) return String(n - 0xff10);
    return { '٫': '.', '٬': ',', '＋': '+' }[c];
  });
}

const NON_ASCII_DIGIT = /[٠-٩۰-۹０-９٫٬＋]/;
// DR-05: every field where text is typed, everywhere in the app (names, notes, amounts, search boxes, message texts...).
// Not the ones that never hold digits typed by hand (passwords, e-mail, dates and times have their own pickers).
const NOT_TEXT = ['password', 'checkbox', 'radio', 'file', 'color', 'range', 'date', 'time', 'datetime-local', 'month', 'week', 'hidden', 'email', 'url', 'button', 'submit'];
const digitField = (el) => !!el && (el.tagName === 'TEXTAREA' || (el.tagName === 'INPUT' && !NOT_TEXT.includes(el.type)));

// A typed or dropped character is replaced before it reaches the field, so the caret never jumps.
document.addEventListener('beforeinput', (e) => {
  if (!digitField(e.target) || typeof e.data !== 'string' || !NON_ASCII_DIGIT.test(e.data)) return;
  e.preventDefault();
  document.execCommand('insertText', false, toEnglishDigits(e.data));
}, true);

// Pasting Arabic digits into a number field would be refused by the browser, so the text is converted before it goes in.
document.addEventListener('paste', (e) => {
  if (!digitField(e.target)) return;
  const text = e.clipboardData && e.clipboardData.getData('text');
  if (!text || !NON_ASCII_DIGIT.test(text)) return;
  e.preventDefault();
  document.execCommand('insertText', false, toEnglishDigits(text));
}, true);

// Pasted text, autofill and anything else that got through: fix the whole value and keep the caret where it was.
document.addEventListener('input', (e) => {
  const el = e.target;
  if (!digitField(el) || el.type === 'number') return; // a number field never holds Arabic digits as its value
  if (!NON_ASCII_DIGIT.test(el.value)) return;
  const at = el.selectionStart;
  el.value = toEnglishDigits(el.value);
  try { el.setSelectionRange(at, at); } catch (err) { /* not every input type supports a caret */ }
}, true);
