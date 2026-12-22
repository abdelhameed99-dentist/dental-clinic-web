'use strict';
// Phone numbers are shown as small buttons. Clicking one opens a menu: WhatsApp, Call, Copy.
// The menu never claims a number "has WhatsApp": whether it does can only be seen by WhatsApp itself.

const phoneIcon = () => icon('phone');
const phoneLink = (phone, cls = '') => (phone
  ? `<button type="button" class="phone-link ${cls}" data-act="phoneMenu" data-phone="${esc(phone)}" title="${esc(t('phoneTip'))}">${phoneIcon()}<span class="num-ltr">${esc(phone)}</span></button>`
  : '');

function closePhoneMenu() { document.querySelectorAll('.phone-menu').forEach((m) => m.remove()); }

async function openPhoneMenu(anchor, phone, text) {
  closePhoneMenu();
  const info = await api.contactCheck(phone);
  const menu = document.createElement('div');
  menu.className = 'phone-menu';
  menu.setAttribute('role', 'menu');
  menu.innerHTML = info.ok
    ? `<button type="button" role="menuitem" data-pm="whatsapp" title="${esc(t('phoneTip'))}">${info.hasWhatsApp ? t('phoneWhatsAppApp') : t('phoneWhatsAppWeb')}</button>
       <button type="button" role="menuitem" data-pm="call">${t('phoneCall')}</button>
       <button type="button" role="menuitem" data-pm="copy">${t('phoneCopy')}</button>`
    : `<button type="button" role="menuitem" data-pm="copy">${t('phoneCopy')}</button>`;
  document.body.appendChild(menu);
  const r = anchor.getBoundingClientRect();
  const w = menu.offsetWidth;
  const left = LANG === 'ar' ? Math.max(8, r.right - w) : Math.min(r.left, window.innerWidth - w - 8);
  menu.style.left = `${Math.max(8, left)}px`;
  menu.style.top = `${Math.min(r.bottom + 6, window.innerHeight - menu.offsetHeight - 8)}px`;
  if (!info.ok) toast(t('phoneInvalid'), true);
  menu.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-pm]');
    if (!b) return;
    closePhoneMenu();
    await run(async () => {
      const r = await api.contact({ action: b.dataset.pm, phone, text });
      if (b.dataset.pm === 'copy') toast(t('phoneCopied'));
      if (r && r.copied) toast(t('phoneNoCaller')); // WIN-01: no phone app on this computer
    });
  });
}
document.addEventListener('mousedown', (e) => { if (!e.target.closest('.phone-menu') && !e.target.closest('[data-act="phoneMenu"]')) closePhoneMenu(); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closePhoneMenu(); });

register({ phoneMenu: (el) => openPhoneMenu(el, el.dataset.phone) });

// A pre-filled WhatsApp reminder for an appointment (opens WhatsApp ready to send).
function sendReminder(appt) {
  const tpl = LANG === 'ar' ? setting('template_ar') : setting('template_en');
  const text = fillTemplate(tpl, { name: appt.name, date: fmtDate(appt.date), time: appt.time || '' });
  return api.contact({ action: 'whatsapp', phone: appt.phone, text });
}
