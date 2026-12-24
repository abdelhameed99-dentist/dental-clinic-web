'use strict';
// AI-09a / PH-19: what a smart search question says, the same on the computer and on the phone. Fixed phrases in English and Arabic
// ("owes money", "unfinished root canal", "عليه فلوس" ...) become conditions; the computer answers them from its database
// (db/smart-search.js) and the phone from its own copy (mobile/www/js/smart.js). Moved here unchanged from db/smart-search.js.
// Loads as a Node module and as a plain script (the phone). `searchText` and `toothLabel` are given by each side.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.SmartQuery = factory();
}(typeof self !== 'undefined' ? self : this, () => {
  function make({ searchText, toothLabel }) {
    const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  // ---- the same normalising for the phrases, the query and the patients' names
  // spelling differences ignored (searchText), punctuation removed, an English plural "s" dropped, Arabic "al-" (and "wa-al", "bi-al", "lil")
  // dropped from the front of a word. The result has a space at both ends, so whole words can be matched in any language.
  const word = (w) => (/^[a-z]+$/.test(w) ? (w.length > 3 && w.endsWith('s') && !w.endsWith('ss') ? w.slice(0, -1) : w)
    : w.replace(/^و?(?:بال|لل|ال)(?=\S{2,})/, ''));
  const norm = (s) => ` ${searchText(s).replace(/(\d)[,،](?=\d{3}(?!\d))/g, '$1').replace(/[?!.,;:()"'`&+*،؛؟«»\-–—_/\\[\]{}]+/g, ' ').split(' ').filter(Boolean).map(word).join(' ')} `;

  // ---- the phrases. '#' is a number, '@' a unit of time.
  const UNITS = { month: ['month', 'شهر', 'شهور', 'اشهر'], year: ['year', 'سنه', 'سنين', 'سنوات', 'عام', 'اعوام'], week: ['week', 'اسبوع', 'اسابيع'], day: ['day', 'يوم', 'ايام'] };
  const UNIT_OF = new Map(Object.entries(UNITS).flatMap(([u, ws]) => ws.map((w) => [norm(w).trim(), u])));
  const UNIT_RE = [...UNIT_OF.keys()].join('|');
  const PERIODS = {
    today: ['today', 'النهارده', 'اليوم', 'هذا اليوم'],
    tomorrow: ['tomorrow', 'بكره', 'بكرا', 'غدا', 'غدوه'],
    thisWeek: ['this week', 'هذا الاسبوع', 'الاسبوع ده', 'الاسبوع دا', 'الاسبوع الحالي'],
    nextWeek: ['next week', 'الاسبوع الجاي', 'الاسبوع القادم', 'الاسبوع المقبل'],
    thisMonth: ['this month', 'هذا الشهر', 'الشهر ده', 'الشهر دا', 'الشهر الحالي'],
    lastMonth: ['last month', 'الشهر الماضي', 'الشهر اللي فات', 'الشهر السابق'],
    nextMonth: ['next month', 'الشهر الجاي', 'الشهر القادم', 'الشهر المقبل'],
    thisYear: ['this year', 'هذه السنه', 'السنه دي', 'هذا العام', 'السنه الحاليه'],
  };
  const STATES = {
    // accepted by the patient, not done yet (agreed or scheduled)
    open: ['unfinished', 'not finished', 'not done', 'not complete', 'not completed', 'incomplete', 'in progress', 'ongoing', 'open', 'still open', 'pending',
      'لم ينته', 'لم ينتهي', 'لم ينتهى', 'لم تنته', 'لم تنتهي', 'لم تكتمل', 'ما خلصتش', 'ما خلصش', 'مخلصش', 'لسه ما خلصش', 'لم يكتمل', 'غير مكتمل', 'مش مكتمل', 'ناقص', 'مش خالص', 'مفتوح', 'جاري', 'لم يتم'],
    done: ['done', 'finished', 'completed', 'تم', 'تمت', 'خلصت', 'انتهت', 'اكتملت', 'خلص', 'خلصان', 'منتهي', 'انتهى', 'اكتمل', 'مكتمل', 'اتعمل', 'معمول'],
    planned: ['planned', 'recommended', 'proposed', 'suggested', 'not accepted', 'not agreed', 'مقترح', 'مقترحه', 'لم يوافق', 'ما وافقش', 'موصى به', 'مخطط'],
    declined: ['declined', 'refused', 'rejected', 'refuse', 'رفض', 'رفضه', 'رفضها', 'مرفوض', 'رافض'],
    accepted: ['accepted', 'agreed', 'وافق', 'موافق', 'وافق عليه', 'مقبول', 'مقبوله', 'اتقبل'],
  };
  const TX_STATUSES = { open: ['agreed', 'scheduled'], done: ['done'], planned: ['planned'], declined: ['declined'], accepted: ['agreed', 'scheduled', 'done'], any: ['planned', 'agreed', 'scheduled', 'done'] };
  const TX_DATE = { done: 'done_date', declined: 'declined_date', accepted: 'agreed_date', open: 'agreed_date' };
  const ALERTS = {
    diabetes: ['diabetes', 'diabetic', 'sugar', 'سكر', 'سكري', 'مريض سكر'],
    allergy: ['allergy', 'allergic', 'allergies', 'حساسيه', 'عنده حساسيه'],
    anticoagulant: ['blood thinner', 'anticoagulant', 'warfarin', 'marevan', 'aspirin', 'plavix', 'سيوله', 'مسيل', 'مسيلات', 'مميع', 'اسبرين', 'ماريفان'],
    pregnancy: ['pregnant', 'pregnancy', 'حامل', 'حمل'],
    heart: ['heart', 'cardiac', 'heart disease', 'قلب', 'مريض قلب'],
    any: ['medical alert', 'alert', 'any alert', 'تنبيه', 'تنبيه طبي', 'تحذير طبي'],
  };
  // [condition, phrases, what the match adds]
  const RULES = [
    ['owes', ['owe', 'owe money', 'owing', 'debt', 'debtor', 'unpaid', 'not paid', 'has balance', 'balance', 'remaining', 'still owe',
      'عليه', 'عليه فلوس', 'عليهم فلوس', 'عليه باقي', 'باقي عليه', 'لسه عليه', 'مديون', 'مديونيه', 'متبقي', 'لم يدفع', 'ما دفعش', 'مدفعش', 'لم يسدد']],
    ['owes', ['owe more than #', 'owe over #', 'owe above #', 'balance over #', 'balance more than #', 'debt over #', 'debt more than #', 'more than # owed',
      'عليه اكثر من #', 'عليه اكتر من #', 'عليه فوق #', 'متبقي اكثر من #', 'باقي اكثر من #', 'مديون باكثر من #'], (m) => ({ min: m.n })],
    ['owes', ['owe at least #', 'balance at least #', 'عليه على الاقل #'], (m) => ({ min: m.n, gte: true })],
    ['unbooked', ['not booked', 'unbooked', 'unscheduled', 'not scheduled', 'no appointment', 'without appointment', 'without an appointment', 'no booking',
      'no future appointment', 'no visit booked', 'need booking', 'need to book', 'to book',
      'بدون موعد', 'بدون ميعاد', 'مالوش ميعاد', 'ملوش ميعاد', 'ليس له موعد', 'لا يوجد موعد', 'لم يحجز', 'ما حجزش', 'محجزش', 'مش محجوز', 'غير محجوز', 'محتاج ميعاد', 'يحتاج موعد']],
    ['notSeen', ['not seen for # @', 'not seen in # @', 'not seen # @', 'no visit for # @', 'no visit in # @', 'no visit # @', 'not visited in # @', 'not visited for # @',
      'not come for # @', 'not come in # @', 'not came for # @', 'hasn t come in # @', 'haven t come in # @', 'hasn t been in # @', 'last visit over # @', 'last visit more than # @',
      'last visit before # @', '# @ no visit', '# @ without visit', 'more than # @ since last visit', 'not seen for over # @', 'not seen for more than # @',
      'لم يحضر منذ # @', 'لم يحضر من # @', 'لم يات منذ # @', 'ما جاش من # @', 'مجاش من # @', 'ماجاش من # @', 'مفيش زياره من # @', 'لا زياره منذ # @',
      'اخر زياره من # @', 'اخر زياره منذ # @', 'اخر زياره اكثر من # @', 'اخر زياره من اكثر من # @', 'لم يزر منذ # @', 'لم يزرنا منذ # @', 'غايب من # @', 'غائب منذ # @',
      'لم يحضر منذ اكثر من # @', 'من # @ ما جاش', 'من # @ مجاش'], (m) => ({ n: m.n, unit: m.unit })],
    ['notSeen', ['not seen for #', 'no visit for #', 'not seen in #'], (m) => ({ n: m.n, unit: 'month' })],
    ['notSeen', ['not seen', 'no visit', 'no recent visit', 'not come back', 'not came back', 'not returned', 'didn t come back', 'not been back', 'lost patient',
      'لم يرجع', 'ما رجعش', 'مرجعش', 'انقطع', 'منقطع', 'لم يعد', 'مفيش زياره'], () => ({ n: 6, unit: 'month' })],
    ['newPatient', ['new', 'new patient', 'newly registered', 'registered', 'joined', 'جديد', 'جدد', 'مرضى جدد', 'مريض جديد', 'اتسجل', 'سجل جديد', 'المسجلين']],
    ['birthday', ['birthday', 'birth day', 'born', 'عيد ميلاد', 'عيد الميلاد', 'ميلاد', 'اعياد ميلاد', 'عيد ميلاده']],
    ['lab', ['lab', 'lab work', 'lab waiting', 'waiting for lab', 'waiting for the lab', 'at the lab', 'in the lab', 'lab not received', 'not back from lab', 'lab case',
      'معمل', 'في المعمل', 'انتظار المعمل', 'في انتظار المعمل', 'مستني المعمل', 'لم يصل من المعمل', 'شغل المعمل', 'عند المعمل']],
    ['lab', ['lab late', 'late lab', 'overdue lab', 'lab overdue', 'lab delayed', 'delayed lab', 'المعمل متاخر', 'متاخر في المعمل', 'تاخير المعمل', 'المعمل اتاخر'], () => ({ late: true })],
    ['labOwed', ['owe the lab', 'owe lab', 'lab unpaid', 'unpaid lab', 'lab not paid', 'lab balance', 'lab payment due', 'lab money',
      'فلوس المعمل', 'حساب المعمل', 'المعمل لم يدفع', 'مستحقات المعمل', 'باقي المعمل', 'للمعمل فلوس']],
    ['calls', ['call', 'calls due', 'to call', 'call back', 'callback', 'need a call', 'need call', 'phone call', 'recall due',
      'اتصال', 'اتصالات', 'مكالمه', 'مكالمات', 'يتصل', 'نكلمه', 'لازم نتصل', 'نتصل به', 'نتصل بيه']],
    ['noShow', ['no show', 'noshow', 'missed', 'missed visit', 'missed appointment', 'did not come', 'didn t come', 'did not show', 'didn t show',
      'لم يحضر', 'ما حضرش', 'محضرش', 'ما جاش', 'مجاش', 'غاب', 'غياب', 'لم يات', 'لم ياتي']],
    ['waitlist', ['waiting list', 'waitlist', 'wait list', 'on the waiting list', 'قائمه الانتظار', 'قائمه انتظار', 'انتظار', 'منتظر موعد']],
    ['tooth', ['tooth #', 'teeth #', 'on tooth #', 'سن #', 'السن #', 'ضرس #', 'الضرس #', 'سن رقم #', 'ضرس رقم #', 'tooth number #'], (m) => ({ tooth: m.n })],
    ['resolved', ['resolved', 'treated', 'تم علاجه', 'اتعالج', 'محلول']],
    ...Object.entries(PERIODS).map(([k, ps]) => ['period', ps, () => ({ period: k })]),
    ...Object.entries(STATES).map(([k, ps]) => ['state', ps, () => ({ state: k })]),
    ...Object.entries(ALERTS).map(([k, ps]) => ['alert', ps, () => ({ kind: k })]),
  ];
  // the default names of the price list and of the findings have other words people use for them; any item the doctor adds is found by its own names
  const SYN = {
    'root canal': ['rct', 'endo', 'endodontic', 'nerve treatment', 'عصب', 'حشو عصب', 'علاج جذور', 'سحب عصب'],
    filling: ['restoration', 'حشو', 'حشوه', 'حشوات'],
    extraction: ['extract', 'pull out', 'خلع'],
    implant: ['زرع', 'زراعه', 'زرعه', 'غرسه'],
    bridge: ['جسر', 'كوبري'],
    veneer: ['laminate', 'فينير', 'عدسات', 'لومينير'],
    'scaling polishing': ['scaling', 'cleaning', 'polishing', 'تنظيف', 'جير', 'تلميع'],
    whitening: ['bleaching', 'تبييض', 'تبيض'],
    orthodontic: ['brace', 'ortho', 'تقويم'],
    crown: ['cap', 'تاج', 'تيجان', 'طربوش'],
    denture: ['طقم', 'تركيبه', 'اطقم'],
    consultation: ['checkup', 'check up', 'exam', 'examination', 'كشف'],
    'caries decay': ['caries', 'decay', 'cavity', 'cavitie', 'تسوس', 'سوس'],
    'missing tooth': ['missing', 'مفقود', 'ضرس مفقود'],
    'fractured tooth': ['fracture', 'fractured', 'broken tooth', 'كسر', 'مكسور'],
  };
  const SYN_N = new Map(Object.entries(SYN).map(([k, v]) => [norm(k).trim(), v]));
  // words that say nothing by themselves ("patients who ...", "show me ...")
  const STOP = new Set(['patient', 'who', 'whose', 'with', 'without', 'a', 'an', 'the', 'have', 'has', 'had', 'having', 'is', 'are', 'was', 'were', 'all', 'show',
    'me', 'list', 'find', 'search', 'and', 'or', 'of', 'for', 'in', 'on', 'at', 'to', 'from', 'people', 'any', 'that', 'still', 'their', 'his', 'her', 'them', 'they',
    'there', 'some', 'which', 'yet', 'but', 'also', 'please', 'get', 'give', 'need', 'treatment', 'case', 'money', 'visit', 'appointment', 'than', 'more', 'over',
    'مرضى', 'مريض', 'اللي', 'الذين', 'الذي', 'الي', 'عنده', 'عندهم', 'عندها', 'لديه', 'لديهم', 'له', 'لهم', 'كل', 'اظهر', 'اعرض', 'ورني', 'هات', 'من', 'في', 'و',
    'او', 'على', 'عن', 'مع', 'الى', 'ده', 'دي', 'دول', 'هو', 'هي', 'هم', 'حالات', 'حاله', 'علاج', 'علاجات', 'لسه', 'بس', 'مين', 'فيه', 'فلوس', 'مبلغ', 'مبالغ', 'موعد', 'زياره'].map((w) => norm(w).trim()));

  // a phrase -> a regular expression on normalised text (whole words, '#' a number, '@' a unit)
  function phraseRe(p) {
    const n = norm(String(p).replace(/#/g, ' 9999 ').replace(/@/g, ' 8888 ')).trim();
    const body = n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/9999/g, '(\\d+(?:\\.\\d+)?)').replace(/8888/g, `(${UNIT_RE})`);
    return { re: new RegExp(`(?<= )${body}(?= )`, 'g'), num: p.includes('#'), unit: p.includes('@') };
  }
  let COMPILED = null;   // built on first use (the regular expressions look behind, which older iPhones cannot do: see parse)
  const compiled = () => (COMPILED = COMPILED || RULES.flatMap(([key, phrases, more]) => phrases.map((p) => ({ key, more, ...phraseRe(p) }))));

  // ---- dates
  function periodRange(key, now, weekStart) {
    const d = (y, m, day) => iso(new Date(y, m, day));
    const y = now.getFullYear(), m = now.getMonth(), t = now.getDate();
    const ws = t - ((now.getDay() - weekStart + 7) % 7);
    return {
      today: [d(y, m, t), d(y, m, t)], tomorrow: [d(y, m, t + 1), d(y, m, t + 1)],
      thisWeek: [d(y, m, ws), d(y, m, ws + 6)], nextWeek: [d(y, m, ws + 7), d(y, m, ws + 13)],
      thisMonth: [d(y, m, 1), d(y, m + 1, 0)], lastMonth: [d(y, m - 1, 1), d(y, m, 0)], nextMonth: [d(y, m + 1, 1), d(y, m + 2, 0)],
      thisYear: [d(y, 0, 1), d(y, 11, 31)], next7: [d(y, m, t), d(y, m, t + 6)],
    }[key];
  }
  const minus = (now, n, unit) => {
    const x = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    if (unit === 'year') x.setFullYear(x.getFullYear() - n); else if (unit === 'week') x.setDate(x.getDate() - 7 * n);
    else if (unit === 'day') x.setDate(x.getDate() - n); else x.setMonth(x.getMonth() - n);
    return iso(x);
  };
  // the day of the birthday that falls between from and to (29 February is the 28th in other years), or null
  function birthdayIn(birthday, from, to) {
    const [by, bm, bd] = String(birthday).split('-').map(Number);
    if (!by || !bm || !bd) return null;
    for (let y = Number(from.slice(0, 4)); y <= Number(to.slice(0, 4)); y++) {
      const last = new Date(y, bm, 0).getDate();
      const day = iso(new Date(y, bm - 1, Math.min(bd, last)));
      if (day >= from && day <= to) return { date: day, age: y - by };
    }
    return null;
  }
  // Universal number (1-32) -> the FDI number the app keeps
  const UNIVERSAL = new Map();
  for (let q = 1; q <= 4; q++) for (let p = 1; p <= 8; p++) UNIVERSAL.set(toothLabel(q * 10 + p, 'universal'), String(q * 10 + p));
  const teethOf = (s) => String(s || '').split(/[^0-9]+/).filter(Boolean);

    // the price list's treatments and the findings (rows: { id, kind, name_en, name_ar, deleted }), with every name they are known by
    function termsFrom(rows) {
      const terms = new Map();   // normalised term -> { kind: 'tx' | 'dx', ids: Set }
      const add = (term, kind, id) => {
        const t = norm(term).trim();
        if (t.length < 2 || STOP.has(t)) return;
        const k = `${kind}|${t}`;
        if (!terms.has(k)) terms.set(k, { term: t, kind, ids: new Set() });
        terms.get(k).ids.add(id);
      };
      for (const r of rows) {
        const kind = r.kind === 'finding' ? 'dx' : 'tx';
        for (const name of [r.name_en, r.name_ar]) {
          if (!name) continue;
          if (!r.deleted) add(name, kind, r.id);
          const base = String(name).split(/\s+[–-]\s+/)[0];
          if (base !== name || r.deleted) add(base, kind, r.id);   // "Crown" for every crown; a deleted item still names old treatments
          for (const s of SYN_N.get(norm(base).trim()) || []) add(s, kind, r.id);
        }
      }
      return { rows: new Map(rows.map((r) => [r.id, r])), terms: [...terms.values()] };
    }

    // `cat`: a function giving termsFrom(...) of the clinic's items; `numbering`: the clinic's tooth numbering ('fdi', 'universal', ...)
    function parse(q, { cat: catOf, numbering = null } = {}) {
      const text = norm(q);
      if (!text.trim()) return { conds: [], name: '' };
      const found = [];
      for (const c of compiled()) {
        c.re.lastIndex = 0;
        let m;
        while ((m = c.re.exec(text))) {
          const g = m.slice(1);
          const hit = { key: c.key, start: m.index, end: m.index + m[0].length };
          if (c.num) hit.n = Number(g[0]);
          if (c.unit) hit.unit = UNIT_OF.get(g[c.num ? 1 : 0]);
          Object.assign(hit, c.more ? c.more(hit) : {});
          found.push(hit);
        }
      }
      const cat = catOf();
      for (const t of cat.terms) {
        const re = new RegExp(`(?<= )${t.term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?= )`, 'g');
        let m;
        while ((m = re.exec(text))) found.push({ key: t.kind, start: m.index, end: m.index + m[0].length, ids: t.ids, term: t.term });
      }
      found.sort((a, b) => (b.end - b.start) - (a.end - a.start) || a.start - b.start);
      const used = new Array(text.length).fill(false), hits = [];
      for (const h of found) {
        if (used.slice(h.start, h.end).some(Boolean)) continue;
        for (let i = h.start; i < h.end; i++) used[i] = true;
        hits.push(h);
      }
      hits.sort((a, b) => a.start - b.start);
      const left = text.split('').map((ch, i) => (used[i] ? ' ' : ch)).join('').split(' ').filter((w) => w && !STOP.has(w));

      // modifiers: a state, a period, a tooth, "resolved"
      const state = (hits.find((h) => h.key === 'state') || {}).state || null;
      const periodHit = hits.find((h) => h.key === 'period');
      const toothHit = hits.find((h) => h.key === 'tooth');
      let tooth = toothHit ? String(toothHit.n) : null;
      if (tooth && numbering === 'universal') tooth = UNIVERSAL.get(tooth) || tooth;   // the number as the clinic writes it
      const base = (x) => String(x || '').split(/\s+[–-]\s+/)[0];
      const item = (h) => {
        const rs = [...h.ids].map((id) => cat.rows.get(id)).filter(Boolean);
        const full = rs.find((r) => norm(r.name_en).trim() === h.term || norm(r.name_ar).trim() === h.term);
        const first = full || rs.find((r) => !r.deleted) || rs[0];
        const label = full ? { en: first.name_en, ar: first.name_ar } : { en: base(first.name_en), ar: base(first.name_ar) };
        return { ids: rs.map((r) => r.id), names: rs.map((r) => ({ id: r.id, name_en: r.name_en, name_ar: r.name_ar })), term: h.term, label };
      };
      const conds = [];
      let periodUsed = false;
      const unbooked = hits.some((h) => h.key === 'unbooked');
      const txHits = hits.filter((h) => h.key === 'tx'), dxHits = hits.filter((h) => h.key === 'dx');
      // "caries done" is a finding that was treated
      const resolved = hits.some((h) => h.key === 'resolved') || (state === 'done' && dxHits.length > 0 && !txHits.length);
      const txState = unbooked && (!state || state === 'accepted') ? 'open' : state || 'any';   // not booked: still to be done
      const txPeriod = periodHit && TX_DATE[txState] ? periodHit.period : null;
      if (txPeriod) periodUsed = true;
      for (const h of txHits) conds.push({ k: 'tx', ...item(h), state: txState, tooth, period: txPeriod });
      for (const h of dxHits) conds.push({ k: 'dx', ...item(h), resolved, tooth });
      if (!txHits.length && ((state && !(state === 'done' && dxHits.length)) || unbooked)) conds.push({ k: 'tx', ids: null, names: [], state: txState, tooth, period: txPeriod });
      if (tooth && !txHits.length && !dxHits.length && !conds.some((c) => c.k === 'tx')) conds.push({ k: 'tooth', tooth });
      if (unbooked) conds.push({ k: 'unbooked' });
      for (const h of hits) {
        if (h.key === 'owes') conds.push({ k: 'owes', min: h.min || 0, gte: !!h.gte });
        else if (h.key === 'notSeen') conds.push({ k: 'notSeen', n: h.n, unit: h.unit || 'month' });
        else if (h.key === 'birthday') { conds.push({ k: 'birthday', period: periodHit ? periodHit.period : 'next7' }); if (periodHit) periodUsed = true; }
        else if (h.key === 'newPatient') { conds.push({ k: 'newPatient', period: periodHit ? periodHit.period : 'thisMonth' }); if (periodHit) periodUsed = true; }
        else if (h.key === 'lab') conds.push({ k: 'lab', late: !!h.late });
        else if (h.key === 'labOwed') conds.push({ k: 'labOwed' });
        else if (h.key === 'calls') { conds.push({ k: 'calls', period: periodHit ? periodHit.period : null }); if (periodHit) periodUsed = true; }
        else if (h.key === 'noShow') { conds.push({ k: 'noShow', period: periodHit ? periodHit.period : null }); if (periodHit) periodUsed = true; }
        else if (h.key === 'waitlist') conds.push({ k: 'waitlist' });
        else if (h.key === 'alert') conds.push({ k: 'alert', kind: h.kind });
      }
      // a period nothing can use is not understood: its words go back to the name, so the chip shows it
      if (periodHit && !periodUsed) left.push(...text.slice(periodHit.start, periodHit.end).trim().split(' ').filter((w) => !STOP.has(w)));
      return { conds, name: left.join(' ') };
    }

    return { norm, parse, termsFrom, periodRange, minus, birthdayIn, teethOf, TX_STATUSES, TX_DATE, UNIVERSAL, STOP };
  }
  return { make };
}));
