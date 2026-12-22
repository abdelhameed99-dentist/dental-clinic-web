'use strict';
// DR-04: after deleting a treatment, payment, appointment, photo... a small "Undo" notice stays for 10 seconds (or until the page is left).
// These deletes are not kept anywhere else: when the time is over, or the page is left, they are gone for good.

const UNDO_MS = 10000;
const undoToasts = [];

function closeUndo(entry, forget = true) {
  clearTimeout(entry.timer);
  const i = undoToasts.indexOf(entry);
  if (i >= 0) undoToasts.splice(i, 1);
  entry.el.classList.add('out');
  setTimeout(() => entry.el.remove(), 300);
  if (forget) api.dropUndo(entry.token).catch(() => {});
}
// leaving the page ends the chance to undo
function closeAllUndo() { [...undoToasts].forEach((e) => closeUndo(e)); }

// Call right after a delete. Shows "<what> deleted · Undo". `refreshed` repaints the page after an undo (default: the patient page or the current page).
async function offerUndo(refreshed) {
  const u = await api.lastUndo();
  if (!u) { toast(t('movedToBin')); return; } // kept in the recycle bin instead (a photo, when the doctor chose that)
  const el = document.createElement('div');
  el.className = 'toast undo';
  el.innerHTML = `<span>${esc(t('deletedUndo', u.label || t('ent_' + u.entity)))}</span><button type="button" class="toast-btn">${esc(t('undoBtn'))}</button>`;
  const box = $('#toasts');
  while (box.children.length >= 4) box.firstChild.remove();
  box.appendChild(el);
  const entry = { token: u.token, el, timer: setTimeout(() => closeUndo(entry), UNDO_MS) };
  undoToasts.push(entry);
  el.querySelector('button').addEventListener('click', () => {
    closeUndo(entry, false);
    run(async () => {
      await api.undoDelete(u.token);
      toast(t('undone'));
      await (refreshed ? refreshed() : S.page === 'patient' ? refresh() : render(false));
    });
  });
}
