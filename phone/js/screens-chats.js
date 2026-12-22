'use strict';
// COM-01b: the chats with patients on the phone, like a messenger: the list (those waiting for an answer on top), then one chat with its
// bubbles and a box to write in. The chats come in the computer's copy. An answer to a patient who wrote on Telegram is sent to the
// computer (sealed, like the front-desk requests) and the clinic's bot sends it from there, so the computer must be on. WhatsApp is
// opened right here on the phone with the text ready; the computer then keeps a copy of what was sent.

A.chatKey = null;
const chatsOf = () => (A.agenda && A.agenda.chats) || [];
const chatByKey = (k) => chatsOf().find((c) => c.key === k) || null;
const chatsWaiting = () => chatsOf().reduce((n, c) => n + (c.waiting || 0), 0);

function chatClock(at) {
  if (!at) return '';
  const d = new Date(at), day = toISO(d), today = isoToday();
  if (day === today) return d.toLocaleTimeString(loc(), { hour: '2-digit', minute: '2-digit' });
  if (day === addDays(today, -1)) return t('chatsYesterday');
  return d.toLocaleDateString(loc(), { day: 'numeric', month: 'short' });
}
const chatChan = (ch) => `<span class="chan chan-${ch}" title="${esc(t(ch === 'telegram' ? 'chatsTelegram' : 'chatsWhatsApp'))}">${ch === 'telegram' ? 'T' : 'W'}</span>`;
const chatAsDayTime = (s) => { const m = /^(\d{4}-\d{2}-\d{2}) (\d{2}:\d{2})$/.exec(String(s || '').trim()); return m ? `${fmtDayMonth(m[1])} · ${m[2]}` : null; };
// what this phone asked and the computer has not shown yet (an answer on its way)
const chatPending = (key) => {
  const c = chatByKey(key), shown = (x) => c && c.messages.some((m) => m.dir === 'out' && m.text === x.args.text && new Date(m.at).getTime() >= x.at - 60000);
  return (A.desk || []).filter((x) => x.type === 'chat_reply' && x.args.key === key && !shown(x));
};

function screenChats() {
  const list = chatsOf();
  if (!A.agenda || !('chats' in A.agenda)) return `<p class="empty big">${t('m_chatsOld')}</p>`;
  if (!list.length) return `<p class="empty big">${t('chatsNone')}</p>`;
  return `<section class="card chat-list">${list.map((c) => {
    const text = (c.last_kind === 'request' || c.last_kind === 'change' ? chatAsDayTime(c.last_text) : null) || String(c.last_text || '').replace(/\s+/g, ' ');
    return `<button class="item chat-row${c.waiting ? ' unread' : ''}${c.key === A.chatKey ? ' on' : ''}" data-act="openChat" data-key="${esc(c.key)}">${avatar(c.name || '?')}
      <span class="item-main"><span class="chat-row-top"><b class="nm" dir="auto">${esc(c.name || '?')}</b><small>${esc(chatClock(c.last_at))}</small></span>
        <span class="chat-row-sub"><small class="chat-row-text" dir="auto">${c.last_dir === 'out' ? `${t('chatsYou')} ` : ''}${c.last_kind === 'request' ? `${t('tgRequest')}: ` : ''}${esc(text)}</small>
        ${(c.channels || []).map(chatChan).join('')}${c.waiting ? `<span class="chat-n${c.urgent ? ' urgent' : ''}" aria-label="${esc(t('chatsWaitingN', c.waiting))}">${c.waiting}</span>` : ''}</span></span></button>`;
  }).join('')}</section>`;
}

function screenChat() {
  const c = chatByKey(A.chatKey);
  if (!c) return `<p class="empty big">${t('chatsPick')}</p>`;
  let last = '';
  const msgs = c.messages.concat(chatPending(c.key).map((x) => ({ id: x.uuid, src: 'telegram', dir: 'out', kind: 'sending', text: x.args.text, at: new Date(x.at).toISOString() })));
  const bubbles = msgs.map((m) => {
    const d = new Date(m.at), day = toISO(d);
    const sep = day !== last ? `<div class="chat-day"><span>${esc(day === isoToday() ? t('chatsToday') : day === addDays(isoToday(), -1) ? t('chatsYesterday') : fmtDate(day))}</span></div>` : '';
    last = day;
    const pillHtml = m.kind === 'emergency' ? pill('late', t('tgUrgent')) : m.kind === 'request' ? pill('info', t('tgRequest')) : m.kind === 'change' ? pill('owe', t('tgChange')) : m.kind === 'reminder' ? pill('gray', t('chatsReminderPill')) : '';
    const text = m.kind === 'reminder' && m.date ? t('chatsReminder', fmtDayMonth(m.date), m.time || '') : ((m.kind === 'request' || m.kind === 'change') && chatAsDayTime(m.text)) || m.text || '';
    const state = m.kind === 'sending' || m.kind === 'queued' ? `<span class="chat-state" title="${esc(t('chatsQueued'))}">${icon('clock')}</span>`
      : m.kind === 'failed' ? `<span class="chat-state failed" title="${esc(t('chatsFailed'))}">!</span>`
        : m.delivery ? `<span class="chat-state ${esc(m.delivery)}">${m.delivery === 'failed' ? '!' : m.delivery === 'sent' ? '✓' : '✓✓'}</span>` : '';
    const who = m.by === 'bot' ? t('tgBot') : m.dir === 'out' && m.by ? m.by : '';
    return `${sep}<div class="chat-msg ${m.dir === 'out' ? 'out' : 'in'}${m.by === 'bot' ? ' bot' : ''}${m.dir === 'in' && !m.done ? ' new' : ''}"><div class="chat-bubble">
      ${pillHtml ? `<div>${pillHtml}</div>` : ''}<div class="chat-text" dir="auto">${esc(text)}</div>
      <span class="chat-meta">${m.src === 'copy' ? esc(t('chatsCopied')) : chatChan(m.src === 'telegram' ? 'telegram' : 'whatsapp')}${who ? `<span>${esc(who)}</span>` : ''}<time>${esc(d.toLocaleTimeString(loc(), { hour: '2-digit', minute: '2-digit' }))}</time>${state}</span></div></div>`;
  }).join('');
  const via = A.chatVia && ((A.chatVia === 'telegram' && c.telegram) || (A.chatVia === 'whatsapp' && c.whatsapp)) ? A.chatVia : c.telegram ? 'telegram' : c.whatsapp ? 'whatsapp' : null;
  A.chatVia = via;
  const viaBtns = c.telegram && c.whatsapp ? `<div class="choice chat-via" role="group" aria-label="${esc(t('chatsSendBy'))}">${['telegram', 'whatsapp'].map((v) => `<button type="button" class="choice-btn ${via === v ? 'on' : ''}" data-act="chatVia" data-v="${v}" aria-pressed="${via === v}">${t(v === 'telegram' ? 'chatsTelegram' : 'chatsWhatsApp')}</button>`).join('')}</div>` : '';
  return `<section class="chat-screen">
    <div class="chat-head">
      <button class="icon-btn" data-act="closeChat" aria-label="${esc(t('chatsBack'))}">${icon('left', 'flip')}</button>
      ${avatar(c.name || '?')}<div class="chat-who"><b dir="auto">${esc(c.name || '?')}</b><small>${(c.channels || []).map((x) => t(x === 'telegram' ? 'chatsTelegram' : 'chatsWhatsApp')).join(' · ')}</small></div>
      ${c.waiting ? `<button class="btn small ghost" data-act="chatDone">${icon('tick')}${t('chatsDone')}</button>` : ''}
      ${c.patient_id ? `<button class="icon-btn" data-act="openPatient" data-id="${c.patient_id}" aria-label="${esc(t('wlOpenPatient'))}">${icon('user')}</button>` : ''}
    </div>
    <div class="chat-scroll" id="chat-scroll" role="log" aria-live="polite">${bubbles || `<p class="empty">${t('chatsFirst')}</p>`}</div>
    ${via ? `<div class="chat-compose">${viaBtns}
      <div class="chat-bar"><textarea id="chat-text" rows="1" dir="auto" maxlength="3500" placeholder="${esc(t('m_chatWrite'))}" aria-label="${esc(t('m_chatWrite'))}">${esc(A.chatDraft || '')}</textarea>
      <button class="chat-send" data-act="chatSend" aria-label="${esc(t('tgSend'))}">${icon('send', 'flip')}</button></div>
      <small class="muted chat-hint">${t(via === 'telegram' ? 'm_chatHintTelegram' : 'm_chatHintWhatsApp')}</small></div>`
    : `<p class="empty">${t(c.patient_id ? 'chatsNoWayPatient' : 'chatsNoWay')}</p>`}
  </section>`;
}

// after the screen is drawn: the newest message in view, the box grows with the text
function chatAfterRender() {
  const s = $('#chat-scroll'); if (s) s.scrollTop = s.scrollHeight;
  const ta = $('#chat-text');
  if (ta && !ta.dataset.bound) {
    ta.dataset.bound = '1';
    const grow = () => { ta.style.height = 'auto'; ta.style.height = `${Math.min(ta.scrollHeight, 140)}px`; };
    ta.addEventListener('input', () => { A.chatDraft = ta.value; grow(); });
    grow();
  }
}

ACT.openChat = (el) => { if (A.screen !== 'chat') backPush('chat'); A.chatKey = el.dataset.key; A.chatDraft = ''; A.chatVia = null; A.screen = 'chat'; A.enter = true; render(); };
const leaveChat = () => { A.chatKey = null; A.screen = 'chats'; A.enter = true; render(); };
ACT.closeChat = () => { if (backOpen('chat')) backDrop('chat'); leaveChat(); };
Back.on.chat = () => { if (A.screen === 'chat') leaveChat(); };   // PH-23
ACT.chatVia = (el) => { A.chatVia = el.dataset.v; render(); };
ACT.chatDone = () => sendAction('chat_done', { key: A.chatKey }).then(() => { const c = chatByKey(A.chatKey); if (c) { c.waiting = 0; c.messages.forEach((m) => { if (m.dir === 'in' && m.kind !== 'request') m.done = 1; }); } render(); });
ACT.chatSend = async () => {
  const ta = $('#chat-text'), c = chatByKey(A.chatKey);
  const text = ta ? ta.value.trim() : '';
  if (!c || !text) return toast(t('msgEmpty'), true);
  if (A.chatVia === 'whatsapp') {
    // WhatsApp opens on this phone with the text ready; the computer keeps a copy of it in the chat
    window.open(`https://wa.me/${encodeURIComponent(c.whatsapp)}?text=${encodeURIComponent(text)}`, '_blank', 'noopener');
    if (c.patient_id) await sendAction('chat_sent', { patient_id: c.patient_id, text, lang: c.language === 'ar' ? 'ar' : 'en' });
  } else await sendAction('chat_reply', { key: c.key, text });
  A.chatDraft = '';
  if (A.screen === 'chat') render();
};

// while the chats are open, the phone asks for the newest copy every minute (new messages show without pressing refresh)
setInterval(() => { if (A.pairing && ['chats', 'chat'].includes(A.screen) && !document.hidden && typeof syncNow === 'function') syncNow({ quiet: true }); }, 60000);
