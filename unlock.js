'use strict';
// SEC-05: the recovery-key window (renderer/unlock.html); see main/db-unlock.js
try { const l = localStorage.getItem('lang'); if (LANGS.includes(l)) LANG = l; } catch (e) { /* none */ }
const paint = () => {
  document.documentElement.lang = LANG; document.documentElement.dir = LANG === 'ar' ? 'rtl' : 'ltr';
  document.getElementById('t').textContent = t('dbUnlockTitle');
  document.getElementById('x').textContent = t('dbUnlockText');
  document.getElementById('go').textContent = t('dbUnlockBtn');
};
paint();
document.querySelectorAll('[data-l]').forEach((a) => a.addEventListener('click', () => { LANG = a.dataset.l; try { localStorage.setItem('lang', LANG); } catch (e) { /* none */ } paint(); }));
const go = async () => {
  const b = document.getElementById('go'); b.disabled = true; document.getElementById('err').textContent = '';
  const r = await window.unlock.tryKey(document.getElementById('code').value);
  b.disabled = false;
  if (!r.ok) document.getElementById('err').textContent = t(r.error);
};
document.getElementById('go').addEventListener('click', go);
document.getElementById('code').addEventListener('keydown', (e) => { if (e.key === 'Enter') go(); });
