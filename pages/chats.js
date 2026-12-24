'use strict';
// COM-01: the chats with patients, like a messenger. The conversations on one side (those waiting for an answer on top), the open one on
// the other: bubbles, days, and a box at the bottom to write in. A patient's chat holds everything the clinic and that patient wrote:
// Telegram (through the clinic's bot), WhatsApp answers and reminders, and the saved messages sent from the app.
// Writing: by Telegram when the patient wrote to the clinic's bot (the bot sends it at once), else by WhatsApp (WhatsApp opens with the
// text ready; the app cannot send a free WhatsApp message by itself). Saved messages and their "/" short words work as before (COM-03).
// The data is read in db/chats.js; nothing here is the only protection (the rules are in main/permissions.js).

const CH = { list: [], th: null, q: '', lang: 'en', via: null, tpl: null, sug: [], sel: 0, token: null, who: null, pending: null, chips: false };

const chatTitleOf = (m) => (LANG === 'ar' ? m.title_ar : m.title_en);
const chatBodyOf = (m) => (CH.lang === 'ar' ? m.body_ar : m.body_en);
const chatFilled = (m) => fillTemplate(chatBodyOf(m), msgValues(CH.lang, CH.who));

// opens a conversation: `key` is p<patient id>, t<Telegram chat> or w<WhatsApp number>; `shortcut` puts that saved message in the box
function openChat(key, { shortcut = '' } = {}) {
  CH.pending = shortcut ? { shortcut } : null;
  closeAuditEdge(); histLeave();
  const already = S.page === 'chats';
  S.chat = key; S.page = 'chats';
  histArrive();
  if (already && $('#chat-main')) { paintChatList(); return run(() => loadThread(key, { fresh: true })); }
  return render(true);
}

async function renderChats(animate) {
  const [list] = await Promise.all([api.chatList(), reloadMessages()]);
  CH.list = list;
  paintNavChats(list.reduce((n, c) => n + c.waiting, 0));
  setView(`<div class="chats${S.chat ? ' open' : ''}" id="chats">
    <aside class="chat-side" aria-label="${esc(t('chatsTitle'))}">
      <div class="chat-side-head"><h1>${t('chatsTitle')}</h1></div>
      <label class="chat-search">${icon('search')}<input id="chat-q" type="search" data-inp="chatFilter" value="${esc(CH.q)}" placeholder="${esc(t('chatsSearch'))}" aria-label="${esc(t('chatsSearch'))}" autocomplete="off" spellcheck="false"></label>
      <div class="chat-list" id="chat-list">${chatRows()}</div>
    </aside>
    <section class="chat-main" id="chat-main">${S.chat ? '' : chatEmpty()}</section>
  </div>`, animate);
  if (S.chat) await loadThread(S.chat, { fresh: true }).catch((e) => { S.chat = null; $('#chats').classList.remove('open'); $('#chat-main').innerHTML = chatEmpty(); toast(errorText(e), true); });
}

const chatEmpty = () => `<div class="chat-empty">${icon('chat')}<b>${t('chatsPick')}</b><p class="muted">${t('chatsPickHint')}</p></div>`;

// ---- the list of conversations
function chatTime(at) {
  if (!at) return '';
  const d = new Date(at), today = isoToday(), day = toISO(d);
  if (day === today) return d.toLocaleTimeString(loc(), { hour: '2-digit', minute: '2-digit' });
  if (day === addDays(today, -1)) return t('chatsYesterday');
  return d.toLocaleDateString(loc(), { day: 'numeric', month: 'short' });
}
// a visit asked for is kept as "2099-01-05 11:00": shown as a day and a time in the reader's language
const asDayTime = (s) => { const m = /^(\d{4}-\d{2}-\d{2}) (\d{2}:\d{2})$/.exec(String(s || '').trim()); return m ? `${fmtDayMonth(m[1])} · ${m[2]}` : null; };
const rowText = (c) => (c.last_kind === 'request' || c.last_kind === 'change' ? asDayTime(c.last_text) : null) || String(c.last_text || '').replace(/\s+/g, ' ').slice(0, 90);
const chanBadge = (ch) => `<span class="chan chan-${ch}" title="${esc(t(ch === 'telegram' ? 'chatsTelegram' : 'chatsWhatsApp'))}">${ch === 'telegram' ? 'T' : 'W'}</span>`;
function chatRows() {
  const q = CH.q.trim().toLowerCase(), qd = toEnglishDigits(q).replace(/\D/g, '');
  const rows = CH.list.filter((c) => !q || String(c.name || '').toLowerCase().includes(q) || (qd.length >= 3 && String(c.phone || '').includes(qd.replace(/^0+/, ''))));
  if (!rows.length) return `<p class="muted chat-none">${t(CH.list.length ? 'chatsNoMatch' : 'chatsNone')}</p>`;
  return rows.map((c) => `<button type="button" class="chat-row${c.key === S.chat ? ' on' : ''}${c.waiting ? ' unread' : ''}" data-act="chatOpen" data-key="${esc(c.key)}" ${c.key === S.chat ? 'aria-current="true"' : ''}>
    ${avatar(c.name || '?')}
    <span class="chat-row-main"><span class="chat-row-top"><b dir="auto">${esc(c.name || '?')}</b><small>${esc(chatTime(c.last_at))}</small></span>
      <span class="chat-row-sub"><span class="chat-row-text" dir="auto">${c.last_dir === 'out' ? `<i>${t('chatsYou')}</i> ` : ''}${c.last_kind === 'request' ? `<i>${t('tgRequest')}:</i> ` : c.last_kind === 'reminder' ? `<i>${t('chatsReminderPill')}</i> ` : c.last_kind === 'emergency' ? `<i class="urgent">${t('tgUrgent')}</i> ` : ''}${esc(rowText(c))}</span>
      ${c.channels.map(chanBadge).join('')}${c.waiting ? `<span class="chat-n${c.urgent ? ' urgent' : ''}" aria-label="${esc(t('chatsWaitingN', c.waiting))}">${c.waiting}</span>` : ''}</span></span></button>`).join('');
}
function paintChatList() { const el = $('#chat-list'); if (el) el.innerHTML = chatRows(); }

// the number of messages waiting for an answer, on "Chats" in the side bar
async function paintNavChats(n) {
  const el = document.getElementById('nav-chats-n'); if (!el) return;
  if (n === undefined) n = await api.chatWaiting().catch(() => 0);
  el.hidden = !n; el.textContent = n > 99 ? '99+' : String(n);
}

// ---- one conversation
async function loadThread(key, { fresh = false } = {}) {
  const th = await api.chatThread(key);
  if (S.chat !== key) return;   // another chat was opened meanwhile
  const box = $('#chat-text'), keep = !fresh && box ? { text: box.value, at: box.selectionStart } : null;
  const sc = $('#chat-scroll'), atBottom = !sc || sc.scrollHeight - sc.scrollTop - sc.clientHeight < 60;
  CH.th = th;
  if (fresh) {
    CH.tpl = null; CH.sug = [];
    CH.who = th.patient_id ? await Promise.all([api.getPatient(th.patient_id), api.listAppointments(th.patient_id)]).then(([p, appts]) => ({ p, appts }))
      : { p: { name: th.name, remaining: 0 }, appts: [] };
    CH.lang = th.patient_id ? msgLangOf(CH.who.p) : (th.language === 'ar' ? 'ar' : th.language === 'en' ? 'en' : guessLang(th.name));
    const lastIn = th.messages.filter((m) => m.dir === 'in').pop();
    CH.via = th.telegram && (!th.whatsapp || !lastIn || lastIn.src === 'telegram') ? 'telegram' : th.whatsapp ? 'whatsapp' : null;
  }
  $('#chats').classList.add('open');
  $('#chat-main').innerHTML = threadHtml(th);
  const ta = $('#chat-text');
  if (ta) {
    if (keep) { ta.value = keep.text; ta.setSelectionRange(keep.at, keep.at); }
    bindComposer(ta);
    growBox(ta);
    if (fresh) ta.focus();
  }
  const s2 = $('#chat-scroll'); if (s2 && (fresh || atBottom)) s2.scrollTop = s2.scrollHeight;
  if (fresh && CH.pending && ta) {
    const m = MSGS.find((x) => x.shortcut === CH.pending.shortcut);
    if (m) putTemplate(m);
  }
  CH.pending = null;
}

function threadHtml(th) {
  const chans = [th.telegram ? 'telegram' : null, th.whatsapp ? 'whatsapp' : null].filter(Boolean);
  const sub = [chans.map((c) => t(c === 'telegram' ? 'chatsTelegram' : 'chatsWhatsApp')).join(' · '), th.phone ? `<span class="num-ltr">${esc(th.phone)}</span>` : '',
    th.telegram && !th.patient_id ? t(th.telegram.phone_known ? 'tgNotFound' : 'tgNotLinked') : ''].filter(Boolean).join(' · ');
  return `<header class="chat-head">
      <button type="button" class="icon-btn chat-back" data-act="chatBack" aria-label="${esc(t('chatsBack'))}" title="${esc(t('chatsBack'))}">${icon('left', 'flip')}</button>
      ${avatar(th.name || '?')}
      <div class="chat-who"><b dir="auto">${esc(th.name || '?')}</b>${th.patient_id ? idTag(th.patient_id) : ''}<small>${sub}</small></div>
      <div class="chat-head-acts">
        ${th.waiting ? `<button type="button" class="btn ghost small" data-act="chatDone" title="${esc(t('chatsDoneTip'))}">${icon('tick')}${t('chatsDone')}</button>` : ''}
        ${th.patient_id ? `<button type="button" class="btn ghost small" data-act="chatPatient" data-id="${th.patient_id}">${icon('user')}${t('wlOpenPatient')}</button>` : ''}
      </div>
    </header>
    <div class="chat-scroll" id="chat-scroll" role="log" aria-live="polite" aria-label="${esc(t('chatsTitle'))}">${bubbles(th) || `<p class="chat-first muted">${t('chatsFirst')}</p>`}</div>
    ${composerHtml(th)}`;
}

function dayLabel(day) {
  const today = isoToday();
  if (day === today) return t('chatsToday');
  if (day === addDays(today, -1)) return t('chatsYesterday');
  return parseISO(day).toLocaleDateString(loc(), { weekday: 'long', day: 'numeric', month: 'long', year: day.slice(0, 4) === today.slice(0, 4) ? undefined : 'numeric' });
}
function bubbles(th) {
  let lastDay = '';
  return th.messages.map((m) => {
    const d = new Date(m.at), day = toISO(d);
    const sep = day !== lastDay ? `<div class="chat-day"><span>${esc(dayLabel(day))}</span></div>` : '';
    lastDay = day;
    const pill = m.kind === 'emergency' ? `<span class="pill late">${t('tgUrgent')}</span>` : m.kind === 'request' ? `<span class="pill info">${t('tgRequest')}</span>`
      : m.kind === 'change' ? `<span class="pill owe">${t('tgChange')}</span>` : m.kind === 'reminder' ? `<span class="pill gray">${t('chatsReminderPill')}</span>` : '';
    const when = m.payload && /^\d{4}-\d{2}-\d{2}$/.test(m.payload.date || '') ? `${weekdayName(m.payload.date, 'long')} ${fmtDayMonth(m.payload.date)}` : '';
    const text = m.kind === 'reminder' && m.src === 'whatsapp' ? t('chatsReminder', when, (m.payload && m.payload.time) || '')
      : ((m.kind === 'request' || m.kind === 'change') && asDayTime(m.text)) || m.text || '';
    const who = m.by === 'bot' ? t('tgBot') : m.dir === 'out' && m.by ? m.by : '';
    const tgState = m.src === 'telegram' && (m.kind === 'queued' || m.kind === 'failed') ? `<span class="chat-ticks ${m.kind}" title="${esc(t(m.kind === 'queued' ? 'chatsQueued' : 'chatsFailed'))}">${m.kind === 'queued' ? icon('clock') : '!'}</span>` : '';
    const ticks = m.dir === 'out' && m.src === 'whatsapp' && m.delivery ? `<span class="chat-ticks ${m.delivery}" title="${esc(t('chatsDelivery_' + m.delivery))}">${m.delivery === 'failed' ? '!' : m.delivery === 'sent' ? '✓' : '✓✓'}</span>` : '';
    const ticksOut = tgState || ticks;
    const book = m.kind === 'request' && !m.done && th.patient_id && m.payload ? `<button type="button" class="btn small" data-act="chatBook" data-id="${m.tg_id}" data-date="${esc(m.payload.date)}" data-time="${esc(m.payload.time)}">${icon('calendar')}${t('tgBook')}</button>` : '';
    return `${sep}<div class="chat-msg ${m.dir === 'out' ? 'out' : 'in'}${m.kind === 'system' || m.by === 'bot' ? ' bot' : ''}${m.dir === 'in' && !m.done ? ' new' : ''}">
      <div class="chat-bubble">${pill ? `<div class="chat-pills">${pill}</div>` : ''}<div class="chat-text" dir="auto">${esc(text)}</div>${book}
      <span class="chat-meta">${m.src === 'copy' ? t('chatsCopied') : chanBadge(m.src === 'telegram' ? 'telegram' : 'whatsapp')}${who ? `<span>${esc(who)}</span>` : ''}<time datetime="${esc(m.at)}">${esc(d.toLocaleTimeString(loc(), { hour: '2-digit', minute: '2-digit' }))}</time>${ticksOut}</span></div></div>`;
  }).join('');
}

// ---- the box to write in
function composerHtml(th) {
  if (!CH.via) return `<footer class="chat-compose"><p class="muted chat-noway">${t(th.patient_id ? 'chatsNoWayPatient' : 'chatsNoWay')}</p></footer>`;
  const langBtns = ['en', 'ar'].map((l) => `<button type="button" class="choice-btn ${CH.lang === l ? 'on' : ''}" data-act="chatLang" data-l="${l}">${l === 'en' ? 'English' : 'العربية'}</button>`).join('');
  const via = th.telegram && th.whatsapp ? `<span class="muted chat-via-label">${t('chatsSendBy')}</span><span class="choice chat-via" role="group" aria-label="${esc(t('chatsSendBy'))}">${['telegram', 'whatsapp'].map((v) => `<button type="button" class="choice-btn ${CH.via === v ? 'on' : ''}" data-act="chatVia" data-v="${v}" aria-pressed="${CH.via === v}">${t(v === 'telegram' ? 'chatsTelegram' : 'chatsWhatsApp')}</button>`).join('')}</span>`
    : `<span class="muted chat-via-one">${t('chatsSendByOne', t(CH.via === 'telegram' ? 'chatsTelegram' : 'chatsWhatsApp'))}</span>`;
  return `<footer class="chat-compose">
    <div class="chat-tools">
      <button type="button" class="btn ghost small${CH.chips ? ' on' : ''}" data-act="chatChips" aria-expanded="${CH.chips}" aria-controls="chat-chips">${icon('tag')}${t('chatsSaved')}</button>
      <span class="choice chat-lang" role="group" aria-label="${esc(t('rcMsgLang'))}">${langBtns}</span>
      ${via}
    </div>
    <div class="msg-chips chat-chips" id="chat-chips" ${CH.chips ? '' : 'hidden'}>${chipsHtml() || `<span class="muted">${t('msgNone')}</span>`}</div>
    <p class="msg-warn" id="msg-warn" hidden></p>
    <div class="chat-bar">
      <div class="msg-box chat-box"><textarea id="chat-text" rows="1" dir="auto" maxlength="3500" placeholder="${esc(t('chatsWrite'))}" aria-label="${esc(t('chatsWrite'))}"></textarea><div class="msg-sug" id="msg-sug" hidden></div></div>
      ${th.patient_id ? `<button type="button" class="icon-btn chat-copy" data-act="chatCopy" title="${esc(t('msgCopy'))}" aria-label="${esc(t('msgCopy'))}">${icon('copy')}</button>` : ''}
      <button type="button" class="chat-send" data-act="chatSend" title="${esc(t('tgSend'))}" aria-label="${esc(t('tgSend'))}">${icon('send', 'flip')}</button>
    </div>
    <small class="muted chat-hint">${t(CH.via === 'telegram' ? (api.web ? 'chatsHintTelegramWeb' : 'chatsHintTelegram') : 'chatsHintWhatsApp')}</small>
  </footer>`;
}
const chipsHtml = () => MSGS.map((m) => `<button type="button" class="msg-chip ${CH.tpl === m.id ? 'on' : ''}" data-act="chatTpl" data-m="${m.id}">${esc(chatTitleOf(m))}${m.shortcut ? `<small dir="ltr">/${esc(m.shortcut)}</small>` : ''}</button>`).join('');

function growBox(ta) { ta.style.height = 'auto'; ta.style.height = `${Math.min(ta.scrollHeight, 180)}px`; }
function bindComposer(ta) {
  ta.addEventListener('input', () => { growBox(ta); showSug(); });
  ta.addEventListener('keydown', (e) => {
    const sug = $('#msg-sug');
    if (sug && !sug.hidden) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); CH.sel = (CH.sel + (e.key === 'ArrowDown' ? 1 : -1) + CH.sug.length) % CH.sug.length; paintSug(); return; }
      if (e.key === 'Enter' || e.key === 'Tab') { e.preventDefault(); pickSug(CH.sel); return; }
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); sug.hidden = true; return; }
    }
    // Enter sends, Shift+Enter makes a new line; Enter that finishes typing in an input method (IME) does not send
    if (e.key !== 'Enter' || e.shiftKey || e.ctrlKey || e.metaKey || e.altKey) return;
    e.preventDefault();
    if (e.isComposing || e.keyCode === 229 || e.repeat) return;
    ACT.chatSend();
  });
}

// put a saved message in the box (instead of what is there), with a note about anything that could not be filled in
function putTemplate(m) {
  const ta = $('#chat-text'); if (!ta || !m) return;
  CH.tpl = m.id;
  ta.value = chatFilled(m);
  growBox(ta); ta.focus();
  const ch = $('#chat-chips'); if (ch) ch.innerHTML = chipsHtml();
  warnMissing([chatBodyOf(m)]);
}
function warnMissing(texts) {
  const vals = msgValues(CH.lang, CH.who);
  const miss = [...new Set(texts.flatMap((x) => msgMissing(x, vals)))];
  const w = $('#msg-warn'); if (!w) return;
  w.hidden = !miss.length;
  w.textContent = miss.length ? t('msgMissing', miss.map((k) => t('msgVar_' + k)).join(', ')) : '';
}
// "/loc" typed in the box: the matching saved messages are offered
function showSug() {
  const ta = $('#chat-text'), el = $('#msg-sug'); if (!ta || !el) return;
  const before = ta.value.slice(0, ta.selectionStart);
  const m = before.match(/(^|\s)\/([\p{L}\p{N}_-]*)$/u);
  if (!m) { el.hidden = true; return; }
  const word = m[2].toLowerCase();
  CH.sug = MSGS.filter((x) => x.shortcut && x.shortcut.startsWith(word)).slice(0, 6); CH.sel = 0;
  CH.token = { start: before.length - m[2].length - 1, end: ta.selectionStart };
  paintSug();
}
function paintSug() {
  const el = $('#msg-sug'); if (!el) return;
  el.hidden = !CH.sug.length;
  el.innerHTML = CH.sug.map((x, i) => `<button type="button" class="msg-sug-item ${i === CH.sel ? 'sel' : ''}" data-act="chatSug" data-i="${i}"><b dir="ltr">/${esc(x.shortcut)}</b><span>${esc(chatTitleOf(x))}</span></button>`).join('');
}
function pickSug(i) {
  const x = CH.sug[i], ta = $('#chat-text');
  if (!x || !ta) return;
  const text = chatFilled(x);
  ta.value = ta.value.slice(0, CH.token.start) + text + ta.value.slice(CH.token.end);
  const caret = CH.token.start + text.length;
  ta.setSelectionRange(caret, caret); ta.focus(); growBox(ta);
  CH.tpl = x.id;
  const ch = $('#chat-chips'); if (ch) ch.innerHTML = chipsHtml();
  $('#msg-sug').hidden = true;
  warnMissing([chatBodyOf(x)]);
}

// something changed (a new Telegram message, a WhatsApp answer, a reply sent): the list and the open chat follow, what is typed stays
async function refreshChats() {
  if (S.page !== 'chats' || !$('#chat-list')) return paintNavChats();
  CH.list = await api.chatList();
  paintChatList();
  paintNavChats(CH.list.reduce((n, c) => n + c.waiting, 0));
  if (S.chat) await loadThread(S.chat).catch(() => {});
}

async function sendChat() {
  const ta = $('#chat-text'), th = CH.th;
  if (!ta || !th) return;
  const text = ta.value.trim();
  if (!text) return toast(t('msgEmpty'), true);
  const m = MSGS.find((x) => x.id === CH.tpl);
  if (CH.via === 'telegram') await api.tgReply(th.telegram.chat_id, text);
  else {
    if (!th.whatsapp) return toast(t('rcNoPhone'), true);
    if (th.patient_id) await api.recordMessage({ patient_id: th.patient_id, title: m ? chatTitleOf(m) : t('msgCustom'), via: 'whatsapp', lang: CH.lang, text });
    await api.contact({ action: 'whatsapp', phone: th.patient_id ? th.phone : `+${th.whatsapp}`, text });
    toast(t('chatsWhatsAppOpened'));
  }
  ta.value = ''; CH.tpl = null; growBox(ta); warnMissing([]);
  await refreshChats();
  const s = $('#chat-scroll'); if (s) s.scrollTop = s.scrollHeight;
  $('#chat-text') && $('#chat-text').focus();
}

register({
  chatOpen: (el) => openChat(el.dataset.key),
  chatBack: () => { histLeave(); S.chat = null; histArrive(); CH.th = null; $('#chats').classList.remove('open'); $('#chat-main').innerHTML = chatEmpty(); paintChatList(); },
  chatPatient: (el) => openPatient(Number(el.dataset.id), 'followup'),
  chatDone: () => run(async () => { await api.chatDone(S.chat); await refreshChats(); }),
  chatChips: () => { CH.chips = !CH.chips; const c = $('#chat-chips'), b = document.querySelector('[data-act="chatChips"]'); if (c) c.hidden = !CH.chips; if (b) { b.classList.toggle('on', CH.chips); b.setAttribute('aria-expanded', String(CH.chips)); } },
  chatTpl: (el) => putTemplate(MSGS.find((m) => m.id === Number(el.dataset.m))),
  chatSug: (el) => pickSug(Number(el.dataset.i)),
  chatLang: (el) => {
    CH.lang = el.dataset.l;
    document.querySelectorAll('[data-act="chatLang"]').forEach((b) => b.classList.toggle('on', b.dataset.l === CH.lang));
    const m = MSGS.find((x) => x.id === CH.tpl); if (m) putTemplate(m);
  },
  chatVia: (el) => {
    CH.via = el.dataset.v;
    document.querySelectorAll('[data-act="chatVia"]').forEach((b) => { b.classList.toggle('on', b.dataset.v === CH.via); b.setAttribute('aria-pressed', String(b.dataset.v === CH.via)); });
    const h = document.querySelector('.chat-hint'); if (h) h.textContent = t(CH.via === 'telegram' ? (api.web ? 'chatsHintTelegramWeb' : 'chatsHintTelegram') : 'chatsHintWhatsApp');
  },
  chatSend: () => run(sendChat),
  chatCopy: () => run(async () => {
    const ta = $('#chat-text'), text = ta ? ta.value.trim() : '';
    if (!text) return toast(t('msgEmpty'), true);
    const m = MSGS.find((x) => x.id === CH.tpl);
    copyText(text);
    await api.recordMessage({ patient_id: CH.th.patient_id, title: m ? chatTitleOf(m) : t('msgCustom'), via: 'copy', lang: CH.lang, text });
    toast(t('msgCopied'));
    ta.value = ''; CH.tpl = null; growBox(ta);
    await refreshChats();
  }),
  // COM-10: a visit a patient asked for on Telegram is booked here (every schedule rule), then the bot tells the patient
  chatBook: (el) => run(async () => {
    let id = null;
    if (!await askAppointment({ date: el.dataset.date, time: el.dataset.time, duration: 30, reason: 'Telegram' }, { save: async (v) => { id = await api.addAppointment({ patient_id: CH.th.patient_id, ...v.extra }); } })) return;
    await api.tgBooked(Number(el.dataset.id), id);
    toast(t('tgBookedToast'));
    await refreshChats();
  }),
}, {}, {
  chatFilter: (el) => { CH.q = el.value; paintChatList(); },
});
