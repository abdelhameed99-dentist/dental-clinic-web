'use strict';

// ---------- the audit log (SEC-03): who did what to patient data, and when. SET-06: it is shown in an edge card opened by the small link at the bottom of the menu ----------
const AUDIT = { q: '', action: '', from: '', to: '', rows: [], more: false, limit: 100 };
let auditTimer;
const AUDIT_ACTIONS = ['view', 'create', 'update', 'delete', 'export', 'restore', 'purge', 'login', 'logout', 'refused'];

function auditPanel() {
  return `<section class="card"><h3><span class="ico" style="background:linear-gradient(135deg,var(--indigo),var(--purple))">${icon('clock')}</span>${t('auditTitle')}</h3>
    <p class="muted">${t('auditIntro')}</p>
    <div class="form-row">
      <label class="field grow2"><span>${t('auditSearch')}</span><input id="audit-q" data-inp="auditq" value="${esc(AUDIT.q)}" autocomplete="off"></label>
      <label class="field"><span>${t('auditAction')}</span><select id="audit-action" data-chg="auditfilter"><option value="">${t('auditAll')}</option>
        ${AUDIT_ACTIONS.map((a) => `<option value="${a}" ${AUDIT.action === a ? 'selected' : ''}>${t('act_' + a)}</option>`).join('')}</select></label>
      <label class="field"><span>${t('auditFrom')}</span><input id="audit-from" type="date" data-chg="auditfilter" value="${esc(AUDIT.from)}"></label>
      <label class="field"><span>${t('auditTo')}</span><input id="audit-to" type="date" data-chg="auditfilter" value="${esc(AUDIT.to)}"></label>
    </div><div id="audit-list" class="table-scroll"></div>
    <div class="danger-zone"><div><b>${t('auditEraseTitle')}</b><p class="muted">${t('auditEraseHint')}</p></div>
      <button class="btn ghost danger-text" data-act="auditErase">${icon('trash')}${t('auditEraseBtn')}</button></div></section>`;
}

const auditChanged = (r) => {
  if (r.action !== 'update' || !r.before_json || !r.after_json) return '';
  try {
    const b = JSON.parse(r.before_json), a = JSON.parse(r.after_json);
    return Object.keys(a).filter((k) => a[k] !== b[k]).map((k) => `<code>${esc(k)}</code>`).join(' ');
  } catch { return ''; }
};

// who did it: a person is recorded as "Name (role)"; the role and the sign-in screen are said in the screen's language
const auditActor = (a) => (LANG !== 'ar' ? String(a || '') : a === 'sign-in screen' ? t('actorSignIn') : String(a || '').replace(/ \((doctor|assistant)\)$/, (m, role) => ` (${roleLabel(role)})`));

// The table of audit entries, used by the edge card and by a patient's History window.
function auditTableHtml(rows, { patientCol = true } = {}) {
  const pretty = (j) => { try { return esc(JSON.stringify(JSON.parse(j), null, 2)); } catch { return esc(j || ''); } };
  return `<table class="table audit-table"><thead><tr><th>${t('auditWhen')}</th><th>${t('auditWho')}</th><th>${t('auditAction')}</th><th>${t('auditWhat')}</th>${patientCol ? `<th>${t('auditPatientCol')}</th>` : ''}<th>${t('auditChanges')}</th></tr></thead><tbody>
    ${rows.map((r) => `<tr><td class="nowrap">${esc(fmtDateTime(r.at))}</td><td>${esc(auditActor(r.actor))}</td>
      <td><span class="pill ${{ view: 'gray', create: 'ok', update: 'info', delete: 'late', export: 'pink', restore: 'owe', purge: 'late' }[r.action] || 'gray'}">${t('act_' + r.action)}</span></td>
      <td>${esc(t('ent_' + (r.entity || 'system')))}${r.entity_id ? ` #${r.entity_id}` : ''}${r.entity === 'audit' ? `<br><small class="muted">${esc(r.summary || '')}</small>` : ''}</td>${patientCol ? `<td>${esc(r.patient_name || '')}</td>` : ''}
      <td>${auditChanged(r)}${r.before_json || r.after_json ? `<details class="audit-detail"><summary>${t('auditDetails')}</summary>
        ${r.before_json ? `<b>${t('auditBefore')}</b><pre>${pretty(r.before_json)}</pre>` : ''}${r.after_json ? `<b>${t('auditAfter')}</b><pre>${pretty(r.after_json)}</pre>` : ''}</details>` : ''}</td></tr>`).join('')}
    </tbody></table>`;
}

function paintAudit() {
  const el = $('#audit-list');
  if (!el) return;
  el.innerHTML = AUDIT.rows.length ? `${auditTableHtml(AUDIT.rows)}${AUDIT.more ? `<div class="form-actions"><button class="btn ghost" data-act="auditMore">${t('auditMore')}</button></div>` : ''}`
    : `<p class="empty">${t('auditNone')}</p>`;
}

async function loadAudit(reset) {
  if (reset) { AUDIT.rows = []; AUDIT.limit = 100; }
  const rows = await api.listAudit({ q: AUDIT.q, action: AUDIT.action, from: AUDIT.from, to: AUDIT.to, limit: AUDIT.limit + 1, offset: 0 });
  AUDIT.more = rows.length > AUDIT.limit;
  AUDIT.rows = rows.slice(0, AUDIT.limit);
  paintAudit();
}

// DR-09: the one place that deletes the whole log; asks first, and says how many entries go
function askAuditErase(n) {
  return modal(`<p><b>${t('auditEraseAsk', fmtNum(n))}</b></p><p class="muted small-note">${t('auditEraseWarn')}</p>${modalButtons(t('auditEraseConfirm', fmtNum(n)), 'danger')}`,
    (e, o, close) => { const b = e.target.closest('[data-v]'); if (b) close(b.dataset.v === '1'); }).then((v) => v === true);
}

register({
  auditMore: () => run(async () => { AUDIT.limit += 100; await loadAudit(false); }),
  auditErase: () => run(async () => {
    const n = await api.auditCount();
    if (!n) return toast(t('auditNone'));
    if (!await askAuditErase(n)) return;
    await api.eraseAuditLog({ confirm: true });
    toast(t('auditErased', fmtNum(n)));
    await loadAudit(true);
  }),
}, {
  auditfilter: () => run(async () => {
    AUDIT.action = val('audit-action'); AUDIT.from = val('audit-from'); AUDIT.to = val('audit-to');
    await loadAudit(true);
  }),
}, {
  auditq: (input) => { AUDIT.q = input.value; clearTimeout(auditTimer); auditTimer = setTimeout(() => run(() => loadAudit(true)), 200); },
});

// ---------- SET-06: the edge card ----------
// A card at the edge of the window (the right edge, the left one in Arabic): out of the way until it is asked for, closed by its cross, by Esc,
// by the link again, by going to another page and by changing the language. It sits outside the page area that routes clicks, so it routes its own.
function routeIn(root) {
  root.addEventListener('click', (e) => { const el = e.target.closest('[data-act]'); if (el && ACT[el.dataset.act]) ACT[el.dataset.act](el, e); });
  root.addEventListener('change', (e) => { const el = e.target.closest('[data-chg]'); if (el && CHG[el.dataset.chg]) CHG[el.dataset.chg](el); });
  root.addEventListener('input', (e) => { const k = e.target.dataset.inp; if (k && INP[k]) INP[k](e.target); });
}
function closeAuditEdge() {
  const d = $('#audit-edge-card');
  if (!d) return;
  d.classList.remove('open');
  const link = $('#audit-edge'); if (link) link.classList.remove('on');
  setTimeout(() => d.remove(), 220);
  d.id = 'audit-edge-card-closing';
}
function openAuditEdge() {
  if ($('#audit-edge-card')) return closeAuditEdge();
  Object.assign(AUDIT, { q: '', action: '', from: '', to: '' });   // a card opened again starts with no filters
  const d = document.createElement('aside');
  d.id = 'audit-edge-card'; d.className = 'edge-card'; d.setAttribute('role', 'dialog'); d.setAttribute('aria-label', t('auditTitle'));
  d.innerHTML = `<button class="icon-btn edge-close" id="audit-close" type="button" aria-label="${esc(t('closePanel'))}">${icon('x')}</button>${auditPanel()}`;
  document.body.appendChild(d);
  routeIn(d);
  $('#audit-close', d).addEventListener('click', closeAuditEdge);
  const link = $('#audit-edge'); if (link) link.classList.add('on');
  requestAnimationFrame(() => d.classList.add('open'));
  loadAudit(true).catch(() => {});
}
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && $('#audit-edge-card') && !document.querySelector('.modal-back')) closeAuditEdge(); });
