'use strict';

// ---------- settings > accounts (SEC-01): who works in the clinic and what each person may do ----------
let USERS = [], PERM_SWITCHES = [];   // PERM_SWITCHES: [[key, group, what an assistant may do by default], ...] (from the main process)

const permLabel = (key) => t('perm_' + key.replace('.', '_'));

function usersPanel() {
  return `<section class="card"><h3><span class="ico" style="background:linear-gradient(135deg,var(--green),var(--teal))">${icon('lock')}</span>${t('signInTitle')}</h3>
      <p class="muted">${t(SIGN_IN_REQUIRED ? 'signInOnText' : 'signInOffText')}</p>
      <div class="form-actions"><button class="btn ${SIGN_IN_REQUIRED ? 'ghost' : ''}" data-act="signInSwitch">${t(SIGN_IN_REQUIRED ? 'signInTurnOff' : 'signInTurnOn')}</button></div></section>
    <section class="card"><h3><span class="ico" style="background:linear-gradient(135deg,var(--indigo),var(--purple))">${icon('user')}</span>${t('usersTitle')}</h3>
      <p class="muted">${t('usersIntro')}</p>
      <div id="users-list"></div>
      <div class="form-actions"><button class="btn" data-act="userAdd">${icon('plus')}${t('usersAdd')}</button></div></section>
    <section class="card"><h3><span class="ico" style="background:linear-gradient(135deg,var(--blue),var(--teal))">${icon('clock')}</span>${t('idleTitle')}</h3>
      <p class="muted">${t('idleHint')}</p>
      <label class="field narrow"><span>${t('idleMinutes')}</span><input type="number" min="0" max="600" step="1" data-chg="setting" data-k="idle_minutes" value="${esc(SET.idle_minutes === undefined || SET.idle_minutes === null || SET.idle_minutes === '' ? 15 : SET.idle_minutes)}"></label></section>
    <section class="card"><h3><span class="ico" style="background:linear-gradient(135deg,var(--orange),var(--pink))">${icon('tag')}</span>${t('recoveryCardTitle')}</h3>
      <p class="muted">${t('recoveryCardHint')}</p>
      <div class="form-actions"><button class="btn ghost" data-act="userNewRecovery">${t('recoveryNewBtn')}</button></div></section>`;
}

function paintUsers() {
  const el = $('#users-list');
  if (!el) return;
  el.innerHTML = USERS.map((u) => {
    const status = !u.active ? `<span class="pill gray">${t('usersOff')}</span>` : u.locked ? `<span class="pill owe">${t('usersLocked')}</span>` : '';
    const last = u.last_login_at ? t('usersLast', esc(fmtDateTime(u.last_login_at))) : t('usersNever');
    return `<div class="user-row">${userAvatar(u)}
      <div class="u-main"><b>${esc(u.name)} ${status}</b><span class="u-sub" dir="ltr">${esc(u.username)}</span><span class="u-sub">${roleLabel(u.role)} · ${last}</span></div>
      <button class="btn ghost small" data-act="userEdit" data-id="${u.id}">${t('usersEdit')}</button></div>`;
  }).join('');
}

async function loadUsers() { const r = await api.usersList(); USERS = r.users; PERM_SWITCHES = r.switches; paintUsers(); }

// The add / edit dialog. Resolves with true when saved.
function askUser(u) {
  const isNew = !u, role = u ? u.role : 'assistant';
  const groups = [...new Set(PERM_SWITCHES.map((s) => s[1]))];
  const perms = (current) => groups.map((g) => `<div class="perm-group">${t(g)}</div>${PERM_SWITCHES.filter((s) => s[1] === g).map(([k, , def]) => {
    const on = current ? !!current[k] : def;
    return `<label class="perm-row"><input type="checkbox" data-perm="${k}" data-def="${def ? 1 : 0}" ${on ? 'checked' : ''}><span>${esc(permLabel(k))}</span></label>`;
  }).join('')}`).join('');
  return modal(
    `<div class="wide-modal-inner"><h3>${t(isNew ? 'userFormNew' : 'userFormEdit')}</h3>
      <div class="form-row"><label class="field grow2">${t('authName')}<input id="u-name" maxlength="60" value="${esc(u ? u.name : '')}"></label>
        <label class="field">${t('authLogin')}<input id="u-user" maxlength="32" dir="ltr" autocapitalize="off" spellcheck="false" value="${esc(u ? u.username : '')}"></label></div>
      <label class="field">${t(isNew ? 'userPwNew' : 'userPwKeep')}<input id="u-pw" type="password" dir="ltr" autocomplete="new-password"></label>
      <div class="field"><span>${t('userRole')}</span>${choiceHtml('u-role', [['assistant', t('roleAssistant')], ['doctor', t('roleDoctor')]], role)}</div>
      <div class="field"><span>${t('authPicture')}</span>${pickerHtml(u ? u.avatar : null, u ? u.name : '')}</div>
      <div id="u-perms"><label class="perm-row"><input type="checkbox" id="u-open" ${u && u.noPassword ? 'checked' : ''}><span><b>${t('userNoPassword')}</b><br><small class="muted">${t('userNoPasswordHint')}</small></span></label>
        <div class="perm-group" style="display:flex;justify-content:space-between;align-items:center"><span>${t('userPerms')}</span><button type="button" class="link" data-reset="1">${t('userPermsReset')}</button></div>${perms(u && u.role === 'assistant' ? u.can : null)}
        <p class="perm-fixed">${t('userPermsFixed')}</p></div>
      <p class="muted" id="u-doctor" hidden>${t('userPermsDoctor')}</p>
      ${isNew ? '' : `<label class="perm-row"><input type="checkbox" id="u-active" ${u.active ? 'checked' : ''}><span>${t('userActive')}</span></label>`}
      <p class="error-line" id="u-err" hidden></p>
      ${modalButtons(t('save'))}</div>`,
    async (e, o, close) => {
      const ch = e.target.closest('.choice-btn'); if (ch) return setChoice(ch.closest('.choice'), ch.dataset.cv);
      if (e.target.closest('[data-reset]')) { o.querySelectorAll('[data-perm]').forEach((c) => { c.checked = c.dataset.def === '1'; }); return; }
      const b = e.target.closest('[data-v]'); if (!b) return;
      if (b.dataset.v !== '1') return close(false);
      const permissions = {};
      o.querySelectorAll('[data-perm]').forEach((c) => { permissions[c.dataset.perm] = c.checked; });
      try {
        await api.usersSave({ id: u ? u.id : undefined, name: val('u-name'), username: val('u-user'), password: val('u-pw'), role: val('u-role'), avatar: pickerValue(o), permissions, noPassword: $('#u-open', o).checked, active: isNew ? true : $('#u-active', o).checked });
        close(true);
      } catch (x) { const el = $('#u-err', o); el.textContent = errorText(x); el.hidden = false; }
    },
    (o) => {
      wirePicker(o);
      const sync = () => { const doctor = val('u-role') === 'doctor'; $('#u-perms', o).hidden = doctor; $('#u-doctor', o).hidden = !doctor; };
      $('#u-role', o).addEventListener('change', sync); sync();
    },
  );
}

register({
  // SEC-11: the sign-in on or off for this computer
  signInSwitch: () => run(async () => {
    if (!SIGN_IN_REQUIRED) { await api.authSetRequired({ on: true }); return Auth.signOut(); }   // from now on everybody signs in (the page starts over at the sign-in screen)
    const done = await modal(
      `<h3>${t('signInTurnOff')}</h3><p class="muted">${t('signInOffWarn')}</p>
       <label class="field">${t('authPassword')}<input id="si-pw" type="password" dir="ltr" autocomplete="current-password"></label>
       <p class="error-line" id="si-err" hidden></p>${modalButtons(t('signInTurnOff'))}`,
      async (e, o, close) => {
        const b = e.target.closest('[data-v]'); if (!b) return;
        if (b.dataset.v !== '1') return close(false);
        try { await api.authSetRequired({ on: false, password: val('si-pw') }); close(true); } catch (x) { const el = $('#si-err', o); el.textContent = errorText(x); el.hidden = false; }
      },
    );
    if (!done) return;
    SIGN_IN_REQUIRED = false; paintMe(); paintSettingsBody(false); toast(t('saved'));
  }),
  userAdd: () => run(async () => { if (await askUser(null)) { await loadUsers(); toast(t('saved')); } }),
  userEdit: (el) => run(async () => {
    const u = USERS.find((x) => x.id === num(el));
    if (u && await askUser(u)) {
      await loadUsers(); toast(t('saved'));
      if (u.id === ME.id) { const me = (await api.authState()).me; if (me) { ME = me; paintMe(); } } // the doctor changed their own account
    }
  }),
  userNewRecovery: () => run(async () => {
    const code = await modal(
      `<h3>${t('recoveryCardTitle')}</h3><label class="field">${t('authPassword')}<input id="rc-pw" type="password" dir="ltr" autocomplete="current-password"></label>
       <p class="error-line" id="rc-err" hidden></p>${modalButtons(t('recoveryNewBtn'))}`,
      async (e, o, close) => {
        const b = e.target.closest('[data-v]'); if (!b) return;
        if (b.dataset.v !== '1') return close(null);
        try { close((await api.usersNewRecovery({ password: val('rc-pw') })).recovery); } catch (x) { const el = $('#rc-err', o); el.textContent = errorText(x); el.hidden = false; }
      },
    );
    if (!code) return;
    await modal(`<h3>${t('recoveryTitle')}</h3><p class="muted">${t('recoveryHint')}</p><div class="recovery-code" dir="ltr">${esc(code)}</div>
      <div class="modal-actions"><button class="btn" data-v="1">${t('recoveryDone')}</button></div>`, (e, o, close) => { if (e.target.closest('[data-v]')) close(true); });
  }),
});
