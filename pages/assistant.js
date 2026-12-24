'use strict';
// AI-09b: "Ask the assistant": a chat window over the clinic's records, answered by the free AI in Ollama. It only reads, and it
// sees only what the person asking may see (main/ai-assistant.js). The conversation lives in this window only: nothing is saved.
let ASK_HISTORY = [], ASK_WHO = null, ASK_BRIEF = null;   // AI-09c: ASK_BRIEF: today's suggestions, prepared at sign-in
async function refreshAskNav() {
  const b = $('#nav-ask'); if (!b) return;
  const who = typeof ME !== 'undefined' && ME ? ME.id : null;
  if (who !== ASK_WHO) { ASK_HISTORY = []; ASK_BRIEF = null; ASK_WHO = who; b.classList.remove('nav-new'); }   // somebody else signed in: they never see the last person's questions
  const st = await api.aiAskStatus().catch(() => null);
  b.hidden = !(st && st.on);   // AI-12: on but not ready on this device (no key in this browser): the button says what to do
  // AI-09c: once a day per person, today's suggestions are prepared in the background; a dot on the menu item says they are ready
  if (!b.hidden && st.ready && st.daily && who && !ASK_BRIEF) {
    const key = `ai_brief_${who}`, today = isoToday();
    let last = null; try { last = localStorage.getItem(key); } catch { /* storage unavailable */ }
    if (last === today) return;
    try { localStorage.setItem(key, today); } catch { /* storage unavailable */ }
    api.aiBrief({ lang: LANG }).then((r) => {
      if (ASK_WHO !== who) return;   // signed out meanwhile
      ASK_BRIEF = r; ASK_HISTORY.push({ role: 'assistant', content: r.answer, items: r.items, used: r.used, brief: true });
      b.classList.add('nav-new');
    }).catch(() => { /* the button in the window can try again */ });
  }
}
// AI-09c: a suggestion becomes a task only when the person presses its button (the ordinary "add a task", as them)
// (the text can be changed before the task is saved); "Not right" tells the assistant, with why, for this person's next suggestions
const briefItem = (x, i, j) => {
  const at = `data-i="${i}" data-j="${j}"`;
  if (x.mode === 'edit') return `<li><input class="brief-edit" id="be-${i}-${j}" dir="auto" maxlength="200" value="${esc(x.text)}">
    <div class="brief-btns"><button class="btn small" type="button" data-v="taskSave" ${at}>${icon('check')}${t('briefSaveTask')}</button><button class="btn ghost small" type="button" data-v="itemCancel" ${at}>${t('cancel')}</button></div></li>`;
  if (x.mode === 'why') return `<li><span>${esc(x.text)}</span><input class="brief-edit" id="bw-${i}-${j}" dir="auto" maxlength="200" placeholder="${esc(t('briefWhyHint'))}">
    <div class="brief-btns"><button class="btn small" type="button" data-v="wrongSend" ${at}>${t('briefWrongSend')}</button><button class="btn ghost small" type="button" data-v="itemCancel" ${at}>${t('cancel')}</button></div></li>`;
  return `<li><span class="${x.marked ? 'brief-marked' : ''}">${esc(x.text)}${x.patient ? ` <small>· ${esc(x.patient)}</small>` : ''}</span>
    <div class="brief-btns">${x.added ? `<span class="pill ok">${icon('check')}${t('briefAdded')}</span>` : x.marked ? '' : `<button class="btn ghost small" type="button" data-v="task" ${at}>${icon('plus')}${t('briefAddTask')}</button>`}
    ${x.marked ? `<span class="brief-flag on" title="${esc(t('briefMarked'))}" aria-label="${esc(t('briefMarked'))}">${icon('alert')}</span>` : x.added ? '' : `<button class="brief-flag" type="button" data-v="wrong" ${at} title="${esc(t('briefWrong'))}" aria-label="${esc(t('briefWrong'))}">${icon('alert')}</button>`}</div></li>`;
};
const briefItems = (m, i) => `<ol class="brief-list">${m.items.map((x, j) => briefItem(x, i, j)).join('')}</ol>`;
// the words on a card: a day is written as everywhere else in the program, a treatment by its name in the screen's language
const actWhen = (day, time) => esc([fmtDate(day), time].filter(Boolean).join(' '));
const actName = (v) => esc(LANG === 'ar' && v.treatment_ar ? v.treatment_ar : v.treatment);
// AI-09d: a change the assistant prepared: nothing happens until the person presses "Do it" (a message opens in WhatsApp to send there)
function actLine(p) {
  const v = p.view || {}, tooth = v.tooth ? ` (${t('actTooth', esc(v.tooth))})` : '';
  switch (p.kind) {
    case 'book_visit': return t('act_book_visit', esc(v.patient), esc(fmtDate(v.date)), esc(v.time)) + (v.reason ? ` · ${esc(v.reason)}` : '');
    case 'move_visit': return t('act_move_visit', esc(v.patient), actWhen(...String(v.from).split(' ')), actWhen(v.date, v.time));
    case 'cancel_visit': return t('act_cancel_visit', esc(v.patient), actWhen(v.date, v.time));
    case 'add_treatment': return t('act_add_treatment', esc(v.patient), actName(v) + tooth) + (v.priced ? '' : ` <small>${t('actNotPriced')}</small>`);
    case 'remove_treatment': return t('act_remove_treatment', esc(v.patient), actName(v) + tooth);
    case 'add_task': return t('act_add_task', esc(v.title), esc(fmtDate(v.date))) + (v.patient ? ` · ${esc(v.patient)}` : '');
    case 'add_call': return t('act_add_call', esc(v.patient), esc(fmtDate(v.date))) + (v.reason ? ` · ${esc(v.reason)}` : '');
    case 'restock_material': return t('act_restock_material', esc(v.material), esc(String(v.quantity)), esc(v.unit)) + (v.expires_on ? ` · ${t('actExpires', esc(fmtDate(v.expires_on)))}` : '');
    case 'add_material': return t('act_add_material', esc(v.material), esc(String(v.quantity)), esc(v.unit)) + (v.expires_on ? ` · ${t('actExpires', esc(fmtDate(v.expires_on)))}` : '');
    case 'set_supply_reminder': return [v.level !== null && v.level !== undefined ? t('act_supply_level', esc(v.material), esc(String(v.level)), esc(v.unit)) : '',
      v.expires_on ? t('act_supply_expiry', esc(v.material), esc(fmtDate(v.expires_on))) : ''].filter(Boolean).join(' · ');
    case 'app_change': return `${esc(v.summary)}${v.del ? `<br><small class="act-bin">${t('actBin')}</small>` : ''}<br><small class="muted" dir="ltr">${esc(v.fn)}(${esc(v.args)})</small>`;   // AI-09h
    case 'message_patient': return `${t('act_message_patient', esc(v.patient))}<blockquote class="act-text" dir="auto">${esc(v.text)}</blockquote>`;
    default: return esc(p.kind);
  }
}
// (a card follows the screen's direction, not that of the model's answer above it)
const actCards = (m, i) => `<div class="act-list" dir="${LANG === 'ar' ? 'rtl' : 'ltr'}">${m.proposals.map((p, j) => `<div class="act-card ${p.state || ''}"><div>${actLine(p)}${p.err && !p.state ? `<p class="error-line" role="alert">${esc(p.err)}</p>` : ''}</div>
  <div class="brief-btns">${p.state === 'done' ? `<span class="pill ok">${icon('check')}${t('actDone')}</span>` : p.state === 'dropped' ? `<span class="pill">${t('actDropped')}</span>`
    : `${p.kind === 'restock_material' || p.kind === 'add_material' ? `<label class="act-qty">${t('actQty')} <input type="number" min="0" step="any" id="aq-${i}-${j}" value="${esc(String(p.view.quantity))}"></label>` : ''}<button class="btn small" type="button" data-v="actDo" data-i="${i}" data-j="${j}">${icon('check')}${t(p.kind === 'message_patient' ? 'actOpenWa' : 'actDo')}</button><button class="btn ghost small" type="button" data-v="actDrop" data-i="${i}" data-j="${j}">${t('cancel')}</button>`}</div></div>`).join('')}</div>`;
const askBubble = (m, i) => `<div class="tg-msg ${m.role === 'user' ? 'out' : ''}"><div class="tg-bubble" dir="auto">${m.thumb ? `<img class="ask-thumb" src="${m.thumb}" alt="">` : ''}${m.brief ? `<b>${t('briefTitle')}</b>\n` : ''}${m.brief && Array.isArray(m.items) ? briefItems(m, i) : esc(m.content)}${Array.isArray(m.proposals) && m.proposals.length ? actCards(m, i) : ''}${m.brief ? `<small>${t('briefNote')}</small>` : ''}${m.used && m.used.length ? `<small>${t('askRead', esc(m.used.map((u) => t('askTool_' + u)).join(' · ')))}</small>` : ''}${m.model ? `<small class="ask-by" dir="ltr">${esc(m.model)}</small>` : ''}</div></div>`;
function askPaint(o) {
  const box = $('#ask-thread', o);
  box.innerHTML = ASK_HISTORY.length ? ASK_HISTORY.map(askBubble).join('') : `<p class="muted">${t('askEmpty')}</p>`;
  box.scrollTop = box.scrollHeight;
}
// AI-09e: a photo of a receipt or of the supplies, made smaller on this computer first (the AI reads it; it is not kept)
function shrinkPhoto(file, max) {
  return new Promise((resolve, reject) => {
    const fr = new FileReader(), img = new Image();   // (a data: address: the page's rules allow no blob: pictures)
    img.onload = () => {
      const k = Math.min(1, max / Math.max(img.width, img.height)), c = document.createElement('canvas');
      c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      resolve(c.toDataURL('image/jpeg', 0.85));
    };
    img.onerror = () => reject(new Error('aiBadImage'));
    fr.onload = () => { img.src = fr.result; };
    fr.onerror = () => reject(new Error('aiBadImage'));
    fr.readAsDataURL(file);
  });
}
async function readPhoto(o, file) {
  const go = $('[data-v="photo"]', o); if (!file || go.disabled) return;
  go.disabled = true;
  try {
    const [big, thumb] = await Promise.all([shrinkPhoto(file, 1600), shrinkPhoto(file, 240)]);
    ASK_HISTORY.push({ role: 'user', content: t('receiptSent'), thumb });
    askPaint(o);
    $('#ask-thread', o).insertAdjacentHTML('beforeend', `<p class="muted" id="ask-wait">${t('receiptReading')}</p>`);
    $('#ask-thread', o).scrollTop = 1e9;
    const r = await api.aiReadReceipt({ image: big, lang: LANG });
    ASK_HISTORY.push({ role: 'assistant', content: r.answer || (r.proposals.length ? t('receiptFound', r.proposals.length) : t('receiptNone')), proposals: r.proposals.map((p) => ({ ...p, state: '' })) });
  } catch (x) { toast(errorText(x), true); }
  go.disabled = false; askPaint(o);
}
// AI-09f: the first time a person opens the assistant, a few questions to get to know them (their own answers; "Later" asks again next time)
const ME_KEYS = ['call', 'work', 'help', 'remind', 'never', 'style'];
let ME_LATER = null;
async function askAboutMe() {
  const p = await api.aiProfile();
  return modal(`<div class="wide-modal-inner"><h3>${icon('activity')} ${t('meTitle')}</h3><p class="muted">${t('meIntro')}</p>
    ${ME_KEYS.map((k) => `<label class="field"><span>${t('meQ_' + k)}</span><textarea id="me-${k}" rows="${k === 'call' || k === 'style' ? 1 : 2}" maxlength="500" dir="auto" placeholder="${esc(t('meH_' + k))}">${esc(p.answers[k] || '')}</textarea></label>`).join('')}
    <p class="error-line" id="me-err" hidden></p>
    <div class="modal-actions"><button class="btn ghost" data-v="0">${t('meLater')}</button><button class="btn" data-v="1">${icon('check')}${t('save')}</button></div></div>`,
  async (e, o, close) => {
    const b = e.target.closest('[data-v]'); if (!b) return;
    if (b.dataset.v !== '1') { ME_LATER = ASK_WHO; return close(false); }
    try { await api.aiSaveProfile(Object.fromEntries(ME_KEYS.map((k) => [k, $(`#me-${k}`, o).value]))); toast(t('meSaved')); close(true); }
    catch (x) { const el = $('#me-err', o); el.textContent = errorText(x); el.hidden = false; }
  });
}
async function openAssistant() {
  const st = await api.aiAskStatus().catch(() => null);
  // AI-12: no OpenRouter key on this device (each browser keeps its own): say where it is entered, instead of an error
  if (st && st.on && !st.ready) {
    const doctor = can('admin.settings');
    return modal(`<div class="ss-head"><b>${icon('activity')} ${t('askTitle')}</b></div><p>${t(doctor ? 'askKeyHereDoctor' : 'askKeyHereOther')}</p>
      <div class="modal-actions"><button class="btn ghost" data-v="close">${t('closePanel')}</button>${doctor ? `<button class="btn" data-v="settings">${t('askKeyOpenSettings')}</button>` : ''}</div>`,
    (e, o, close) => { const b = e.target.closest('[data-v]'); if (!b) return; close(); if (b.dataset.v === 'settings') { S.settingsTab = 'ai'; go('settings'); } });
  }
  if (st && !st.known && ME_LATER !== ASK_WHO) await askAboutMe().catch(() => {});
  const send = async (o) => {
    const input = $('#ask-q', o), go = $('[data-v="ask"]', o);
    const q = input.value.trim();
    if (!q || go.disabled) return;
    const history = ASK_HISTORY.map(({ role, content }) => ({ role, content }));
    ASK_HISTORY.push({ role: 'user', content: q });
    input.value = ''; go.disabled = true;
    askPaint(o);
    $('#ask-thread', o).insertAdjacentHTML('beforeend', `<p class="muted" id="ask-wait">${t('askThinking')}</p>`);
    const who = ASK_WHO;
    try {
      const r = await api.aiAsk({ question: q, history });
      if (ASK_WHO !== who) return;   // signed out meanwhile: the answer was for the person before
      ASK_HISTORY.push({ role: 'assistant', content: r.answer, used: r.used, model: r.model, proposals: (r.proposals || []).map((p) => ({ ...p, state: '' })) });
    } catch (x) {
      ASK_HISTORY.pop(); input.value = q;
      toast(errorText(x), true);
    }
    go.disabled = false;
    askPaint(o); input.focus();
  };
  // AI-09c: today's suggestions, on demand
  const briefNow = async (o) => {
    const go = $('[data-v="brief"]', o); if (go.disabled) return;
    go.disabled = true;
    $('#ask-thread', o).insertAdjacentHTML('beforeend', `<p class="muted" id="ask-wait">${t('briefWorking')}</p>`);
    $('#ask-thread', o).scrollTop = 1e9;
    const who = ASK_WHO;
    try { const r = await api.aiBrief({ lang: LANG }); if (ASK_WHO !== who) return; ASK_HISTORY = ASK_HISTORY.filter((m) => !m.brief); ASK_HISTORY.push({ role: 'assistant', content: r.answer, items: r.items, used: r.used, brief: true }); }
    catch (x) { toast(errorText(x), true); }
    go.disabled = false; askPaint(o);
  };
  $('#nav-ask').classList.remove('nav-new');
  modal(`<div class="ss-head"><b>${icon('activity')} ${t('askTitle')}${st && st.model ? `<small class="ask-model" dir="ltr" title="${esc(t('askModelNow'))}">${esc(st.model)}</small>` : ''}</b><span class="brief-btns"><button class="btn ghost small" data-v="me">${t('meBtn')}</button><button class="btn ghost small" data-v="brief">${icon('check')}${t('briefBtn')}</button></span></div>
    <p class="muted small-note">${t('askNote')}</p>
    <div class="tg-thread" id="ask-thread"></div>
    <label class="field"><span>${t('askLabel')}</span><textarea id="ask-q" rows="2" maxlength="2000" dir="auto" placeholder="${esc(t('askHint'))}"></textarea></label>
    <div class="modal-actions"><button class="btn ghost" data-v="clear">${t('askClear')}</button><button class="btn ghost" data-v="0">${t('closePanel')}</button><button class="btn ghost" data-v="photo" title="${esc(t('receiptHint'))}">${icon('image')}${t('receiptBtn')}</button><input type="file" id="ask-photo" accept="image/*" hidden><button class="btn" data-v="ask">${icon('send')}${t('askSend')}</button></div>`,
  (e, o, close) => {
    const b = e.target.closest('[data-v]'); if (!b) return;
    if (b.dataset.v === '0') return close(null);
    if (b.dataset.v === 'clear') { ASK_HISTORY = []; askPaint(o); return; }
    if (b.dataset.v === 'brief') briefNow(o);
    if (b.dataset.v === 'me') { askAboutMe().catch((x) => toast(errorText(x), true)); return; }
    if (b.dataset.v === 'photo') { $('#ask-photo', o).click(); return; }
    if (b.dataset.v === 'ask') { send(o); return; }   // (the Ask button; Enter sends too)
    if (b.dataset.v === 'actDo' || b.dataset.v === 'actDrop') {
      const pm = ASK_HISTORY[Number(b.dataset.i)], p = pm && pm.proposals && pm.proposals[Number(b.dataset.j)];
      if (!p || p.state) return;
      const top = $('#ask-thread', o).scrollTop;
      b.disabled = true;
      run(async () => {
        if (b.dataset.v === 'actDrop') { await api.aiDrop(p.id); p.state = 'dropped'; } else {
          const qb = $(`#aq-${b.dataset.i}-${b.dataset.j}`, o);   // AI-09e: the quantity as corrected by the person
          let r;
          try { r = await api.aiDo(p.id, qb ? { quantity: qb.value } : {}); }
          catch (x) { p.err = errorText(x); askPaint(o); $('#ask-thread', o).scrollTop = top; return; }   // AI-14: the reason stays on the card; it can be pressed again
          p.state = 'done'; p.err = '';
          if (r && r.whatsapp) await api.contact({ action: 'whatsapp', phone: r.whatsapp.phone, text: r.whatsapp.text });
          else toast(t('actDoneToast'));
        }
        askPaint(o); $('#ask-thread', o).scrollTop = top;
      }).finally(() => { b.disabled = false; });
      return;
    }
    const m = b.dataset.i !== undefined ? ASK_HISTORY[Number(b.dataset.i)] : null, x = m && m.items && m.items[Number(b.dataset.j)];
    if (!x) return;
    const keep = $('#ask-thread', o).scrollTop, repaint = () => { askPaint(o); $('#ask-thread', o).scrollTop = keep; };
    if (b.dataset.v === 'task' || b.dataset.v === 'wrong') { x.mode = b.dataset.v === 'task' ? 'edit' : 'why'; repaint(); const f = $(`#${x.mode === 'edit' ? 'be' : 'bw'}-${b.dataset.i}-${b.dataset.j}`, o); if (f) f.focus(); return; }
    if (b.dataset.v === 'itemCancel') { x.mode = null; repaint(); return; }
    if (b.dataset.v === 'taskSave') {
      const title = $(`#be-${b.dataset.i}-${b.dataset.j}`, o).value.trim(); if (!title) return;
      b.disabled = true;
      run(async () => { await api.addTask({ title, patient_id: x.patient_id || undefined, due_date: isoToday() }); x.text = title; x.added = true; x.mode = null; toast(t('briefTaskOk')); repaint(); }).finally(() => { b.disabled = false; });
    }
    if (b.dataset.v === 'wrongSend') {
      b.disabled = true;
      run(async () => { await api.aiBriefFeedback({ text: x.text, reason: $(`#bw-${b.dataset.i}-${b.dataset.j}`, o).value }); x.marked = true; x.mode = null; toast(t('briefWrongOk')); repaint(); }).finally(() => { b.disabled = false; });
    }
  },
  (o) => {
    o.querySelector('.modal').classList.add('tg-modal');
    o.classList.add('ask-side');   // AI-10: a panel at the side of the window, like a chat app (the whole screen on a phone-sized window)
    $('#ask-photo', o).addEventListener('change', (e) => { const f = e.target.files[0]; e.target.value = ''; readPhoto(o, f); });
    askPaint(o);
    $('#ask-q', o).addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(o); } });
    setTimeout(() => $('#ask-q', o).focus(), 0);
  });
}
