'use strict';
// PH-11: the PIN pad. The numbers are on the screen (nothing to open, nothing to tap into): six dots fill as you type and the PIN is
// checked by itself at the sixth digit. A keyboard on a computer works too (digits and Backspace).

const PAD = { value: '', onDone: null, busy: false, active: false };
const PIN_LEN = 6;

const dotsHtml = () => Array.from({ length: PIN_LEN }, (_, i) => `<i class="${i < PAD.value.length ? 'on' : ''}"></i>`).join('');
// the pad itself; "shake" makes the dots shake once (a wrong PIN)
function padHtml(shake = false) {
  const key = (k) => `<button type="button" class="key" data-act="pinKey" data-key="${k}" aria-label="${k}">${k}</button>`;
  return `<div class="pin-dots ${shake ? 'shake' : ''}" id="pin-dots" role="img" aria-label="${esc(t('m_pinDigits', PAD.value.length))}">${dotsHtml()}</div>
    <div class="keypad" role="group">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(key).join('')}<span></span>${key(0)}<button type="button" class="key del" data-act="pinKey" data-key="del" aria-label="${esc(t('m_pinDel'))}">${icon('backspace', 'flip')}</button></div>`;
}
// start a new entry: the digits are empty and onDone(pin) is called when the sixth digit is typed
function padStart(onDone) { PAD.value = ''; PAD.onDone = onDone; PAD.busy = false; PAD.active = true; }
function padStop() { PAD.active = false; PAD.value = ''; PAD.onDone = null; }
function padPaint() { const d = $('#pin-dots'); if (d) { d.innerHTML = dotsHtml(); d.setAttribute('aria-label', t('m_pinDigits', PAD.value.length)); } }
function padKey(k) {
  if (!PAD.active || PAD.busy) return;
  if (k === 'del') PAD.value = PAD.value.slice(0, -1);
  else if (PAD.value.length < PIN_LEN) PAD.value += k;
  padPaint();
  if (PAD.value.length === PIN_LEN) {
    PAD.busy = true;
    const v = PAD.value, done = PAD.onDone;
    setTimeout(async () => { try { await done(v); } finally { PAD.busy = false; } }, 140);   // a short moment so the sixth dot is seen
  }
}
ACT.pinKey = (el) => padKey(el.dataset.key);
document.addEventListener('keydown', (e) => {
  if (!PAD.active || e.ctrlKey || e.metaKey || e.altKey) return;
  const a = document.activeElement;
  if (a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)) return;
  if (/^[0-9]$/.test(e.key)) { padKey(e.key); e.preventDefault(); }
  else if (e.key === 'Backspace') { padKey('del'); e.preventDefault(); }
});
