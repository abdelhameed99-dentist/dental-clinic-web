'use strict';

// ---------- DR-09: the History button on a patient card: the audit log, only for this patient ----------
// Opens in a window over the patient page. Every change and every time the card was opened is listed, newest first.

function patientHistory() {
  const pid = S.pid, name = P.p.name;
  const st = { action: '', limit: 100 };
  const load = async (o) => {
    const rows = await api.listAudit({ patient_id: pid, action: st.action, limit: st.limit + 1 });
    const more = rows.length > st.limit;
    $('#ph-count', o).textContent = rows.length ? t('patHistCount', more ? `${st.limit}+` : rows.length) : '';
    $('#ph-list', o).innerHTML = rows.length ? `${auditTableHtml(rows.slice(0, st.limit), { patientCol: false })}${more ? `<div class="form-actions"><button class="btn ghost" data-more="1">${t('auditMore')}</button></div>` : ''}`
      : `<p class="empty">${t('patHistNone')}</p>`;
  };
  return modal(`<h3 class="hist-title"><span class="ico" style="background:linear-gradient(135deg,var(--indigo),var(--purple))">${icon('clock')}</span>${t('patHistTitle', esc(name))}${idTag(pid)}</h3>
    <p class="muted">${t('patHistIntro')}</p>
    <div class="form-row hist-filter"><label class="field"><span>${t('auditAction')}</span><select id="ph-action"><option value="">${t('auditAll')}</option>
      ${AUDIT_ACTIONS.filter((a) => !['purge', 'login', 'logout', 'refused'].includes(a)).map((a) => `<option value="${a}">${t('act_' + a)}</option>`).join('')}</select></label><span class="muted" id="ph-count"></span></div>
    <div id="ph-list" class="table-scroll"></div>
    <div class="modal-actions"><button class="btn ghost" data-v="0">${t('closePanel')}</button></div>`,
  (e, o, close) => {
    if (e.target.closest('[data-more]')) { st.limit += 100; return run(() => load(o)); }
    if (e.target.closest('[data-v]')) close(null);
  },
  (o) => {
    o.querySelector('.modal').classList.add('wide');
    $('#ph-action', o).addEventListener('change', (e) => { st.action = e.target.value; run(() => load(o)); });
    run(() => load(o));
  });
}

register({
  patientHistory: () => run(() => patientHistory()),
});
