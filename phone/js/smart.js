'use strict';
// PH-19: the smart search on the phone ("owes money", "unfinished root canal", "لم يحضر منذ 6 شهور" ...). The question is read by the same
// code as on the computer (shared/smart-query.js, with the clinic's price-list names that come in the copy); here each condition is answered
// from the phone's own copy, the same way the computer answers it from its database (db/smart-search.js). Nothing is sent anywhere.
// What the copy does not hold is refused, as on the computer: the waiting list, and what is owed to the lab for a person without that right.
// Never an answer to part of a question. Older phones whose browser cannot read the phrases simply keep the plain name search.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.PhoneSmart = factory();
}(typeof self !== 'undefined' ? self : this, () => {
  const ACTIVE = ['scheduled', 'confirmed', 'arrived', 'in_chair'];   // a visit that still holds its time (db/util.js ACTIVE_APPT)
  const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const num = (s) => Number(String(s).replace(/-/g, ''));

  function make({ SmartQuery, searchText, toothLabel }) {
    let S = null, broken = false;
    const sq = () => {
      if (!S && !broken) {
        try { S = SmartQuery.make({ searchText, toothLabel }); S.parse('owes money', { cat: () => S.termsFrom([]) }); } catch { S = null; broken = true; }
      }
      return S;
    };
    const parseOf = (q, catalog, clinic) => sq().parse(q, { cat: () => sq().termsFrom(catalog || []), numbering: (clinic || {}).tooth_numbering || null });

    // the conditions only (no patient opened): does this question say something the smart search understands?
    function understood(q, { catalog, clinic } = {}) {
      if (!sq()) return [];
      try { return parseOf(q, catalog, clinic).conds; } catch { return []; }
    }

    // { index, catalog, clinic, bundle(id) -> the patient's piece of the copy, now } -> { understood, name, refused, rows, total }
    async function search(q, { index = [], catalog = [], clinic = {}, bundle, now = new Date(), limit = 200 } = {}) {
      const res = { understood: [], name: '', refused: [], rows: [], total: 0, unsupported: !sq() };
      if (!sq()) return res;
      const { conds, name } = parseOf(q, catalog, clinic);
      Object.assign(res, { understood: conds, name });
      if (!conds.length) return res;
      const may = ((clinic.me || {}).perms) || {};
      res.refused = conds.filter((c) => c.k === 'waitlist' || (c.k === 'labOwed' && !may['lab.money'])).map((c) => c.k);
      if (res.refused.length) return res;   // never the answer to the rest of the question only
      const today = iso(now);
      const all = [];
      for (const e of index) { const b = await bundle(e.id); if (b && b.p) all.push(b); }
      const per = conds.map((c) => evaluate(c, all, today, now, clinic));
      let ids = null;
      for (const m of per) ids = ids ? new Set([...ids].filter((id) => m.has(id))) : new Set(m.keys());
      const byId = new Map(all.map((b) => [b.p.id, b.p]));
      if (name) {
        const words = name.split(' ');
        ids = new Set([...ids].filter((id) => byId.has(id) && words.every((w) => S.norm(byId.get(id).name).includes(w))));
      }
      const list = [...ids].filter((id) => byId.has(id));
      res.total = list.length;
      const lead = per[0];
      list.sort((a, b) => ((lead.get(b).sort ?? 0) - (lead.get(a).sort ?? 0)) || byId.get(a).name.localeCompare(byId.get(b).name) || a - b);
      res.rows = list.slice(0, limit).map((id) => {
        const p = byId.get(id);
        return { id: p.id, name: p.name, phone: p.phone, birthday: p.birthday, status: p.status, alerts: p.alerts || [], total: p.total, remaining: p.remaining, why: per.flatMap((m) => (m.get(id) || { why: [] }).why) };
      });
      return res;
    }

    // one condition -> Map(patient id -> { why, sort }), as db/smart-search.js evaluate() does from the database
    function evaluate(c, all, today, now, clinic) {
      const out = new Map();
      const put = (pid, why, sort) => { if (!out.has(pid)) out.set(pid, { why: [], sort }); const e = out.get(pid); e.why.push(why); if (sort !== undefined && (e.sort === undefined || sort > e.sort)) e.sort = sort; };
      const ws = { saturday: 6, sunday: 0, monday: 1 }[clinic.week_start] ?? 6;
      const range = (k) => S.periodRange(k, now, ws);
      const byTxId = (a, b) => a.id - b.id;
      if (c.k === 'owes') {
        for (const { p } of all) if (c.gte ? p.remaining >= c.min && p.remaining > 0 : p.remaining > c.min) put(p.id, { k: 'owes', amount: p.remaining }, p.remaining);
      } else if (c.k === 'tx' || c.k === 'dx' || c.k === 'tooth') {
        const terms = c.ids ? [...new Set([c.term, ...c.names.flatMap((n) => [n.name_en, n.name_ar, String(n.name_en || '').split(/\s+[–-]\s+/)[0]])].filter(Boolean).map((x) => S.norm(x)))] : [];
        const named = (r) => !c.ids || c.ids.includes(r.catalog_id) || (!r.name_en && terms.some((t) => S.norm(r.description).includes(t)));
        const onTooth = (r) => !c.tooth || S.teethOf(r.tooth).includes(c.tooth);
        if (c.k === 'tx' || c.k === 'tooth') {
          const statuses = c.k === 'tooth' ? S.TX_STATUSES.any : S.TX_STATUSES[c.state] || S.TX_STATUSES.any;
          const [from, to] = c.period ? range(c.period) : [null, null];
          const col = S.TX_DATE[c.state];
          for (const b of all) {
            for (const r of [...(b.treatments || [])].sort(byTxId)) {
              if (!statuses.includes(r.status) || !named(r) || !onTooth(r)) continue;
              if (from && !(r[col] && r[col] >= from && r[col] <= to)) continue;
              put(b.p.id, { k: 'tx', name_en: r.name_en, name_ar: r.name_ar, description: r.description, tooth: r.tooth, status: r.status, date: col ? r[col] : null, cost: r.cost, declined_reason: r.declined_reason }, r.cost);
            }
          }
        }
        if (c.k === 'dx' || c.k === 'tooth') {
          for (const b of all) {
            for (const r of [...(b.diagnoses || [])].sort(byTxId)) {
              if (r.status !== (c.resolved ? 'resolved' : 'open') || (c.k === 'dx' && !named(r)) || !onTooth(r)) continue;
              put(b.p.id, { k: 'dx', name_en: r.name_en, name_ar: r.name_ar, description: r.description, tooth: r.tooth, status: r.status, date: r.date });
            }
          }
        }
      } else if (c.k === 'unbooked') {
        for (const b of all) if (!(b.appts || []).some((a) => a.date >= today && ACTIVE.includes(a.status))) put(b.p.id, { k: 'unbooked' });
      } else if (c.k === 'notSeen') {
        const cutoff = S.minus(now, c.n, c.unit);
        for (const b of all) {
          const seen = [...(b.appts || []).filter((a) => a.date <= today && !['no_show', 'cancelled'].includes(a.status)).map((a) => a.date),
            ...(b.treatments || []).filter((t) => t.done_date && t.done_date <= today).map((t) => t.done_date)];
          const last = seen.length ? seen.reduce((m, x) => (x > m ? x : m)) : null;
          const coming = (b.appts || []).filter((a) => a.date > today && ACTIVE.includes(a.status)).map((a) => a.date);
          const next = coming.length ? coming.reduce((m, x) => (x < m ? x : m)) : null;
          const since = last || String(b.p.created_at || '').slice(0, 10);
          if (since && since < cutoff) put(b.p.id, last ? { k: 'lastVisit', date: last, next } : { k: 'neverCame', since, next }, -num(since));
        }
      } else if (c.k === 'birthday') {
        const [from, to] = range(c.period);
        for (const { p } of all) { const d = p.birthday && S.birthdayIn(p.birthday, from, to); if (d) put(p.id, { k: 'birthday', date: d.date, age: d.age }, -num(d.date)); }
      } else if (c.k === 'newPatient') {
        const [from, to] = range(c.period);
        for (const { p } of all) {
          const d = p.created_at ? (/[zZ]$|[+-]\d\d:\d\d$/.test(p.created_at) ? iso(new Date(p.created_at)) : String(p.created_at).slice(0, 10)) : '';
          if (d && d >= from && d <= to) put(p.id, { k: 'newPatient', date: d }, num(d));
        }
      } else if (c.k === 'lab') {
        for (const b of all) {
          for (const r of [...(b.labOrders || [])].filter((o) => o.status === 'sent').sort(byTxId)) {
            if (c.late && !(r.expected_date && r.expected_date < today)) continue;
            put(b.p.id, { k: 'lab', name_en: r.description_ar ? r.description : null, name_ar: r.description_ar || null, description: r.description, sent_date: r.sent_date, expected_date: r.expected_date, lab_name: r.lab_name }, r.expected_date ? -num(r.expected_date) : -99999999);
          }
        }
      } else if (c.k === 'labOwed') {
        for (const b of all) {
          let due = 0, any = false;
          for (const o of b.labOrders || []) { if (o.lab_cost === null || o.lab_cost === undefined) continue; any = true; due += o.lab_cost - (o.payments || []).reduce((s, x) => s + (x.amount || 0), 0); }
          if (any && due > 0) put(b.p.id, { k: 'labOwed', amount: due }, due);
        }
      } else if (c.k === 'calls') {
        const [from, to] = c.period ? range(c.period) : ['0000-00-00', today];
        for (const b of all) {
          for (const r of [...(b.calls || [])].filter((x) => x.status !== 'done' && x.date >= from && x.date <= to).sort((x, y) => `${x.date} ${x.time || ''}`.localeCompare(`${y.date} ${y.time || ''}`))) {
            put(b.p.id, { k: 'call', date: r.date, time: r.time, reason: r.reason, source: r.source, recall_name_ar: r.recall_name_ar }, -num(r.date));
          }
        }
      } else if (c.k === 'noShow') {
        const [from, to] = c.period ? range(c.period) : ['0000-00-00', '9999-12-31'];
        for (const b of all) {
          const missed = (b.appts || []).filter((a) => a.status === 'no_show' && a.date >= from && a.date <= to).map((a) => a.date);
          if (missed.length) { const last = missed.reduce((m, x) => (x > m ? x : m)); put(b.p.id, { k: 'noShow', date: last, count: missed.length }, num(last)); }
        }
      } else if (c.k === 'alert') {
        for (const { p } of all) { const hit = (p.alerts || []).filter((a) => c.kind === 'any' || a.kind === c.kind); if (hit.length) put(p.id, { k: 'alert', alerts: hit }); }
      }
      return out;
    }

    return { understood, search, available: () => !!sq() };
  }
  return { make };
}));
