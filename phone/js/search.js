// PH-04: finding patients on the phone the way the computer does (db/digits.js): Arabic and English alike, without caring about the
// usual spelling differences (ا أ إ آ, ى ي, ة ه, diacritics, Arabic digits). test/mobile.test.js compares this with the computer's own function.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.DCRMSearch = factory();
}(typeof self !== 'undefined' ? self : this, function () {
  // the same as toEnglishDigits in db/digits.js: Arabic-Indic, Persian and full-width digits, and the Arabic decimal/thousand marks
  const toEnglishDigits = (s) => String(s ?? '').replace(/[\u0660-\u0669\u06f0-\u06f9\uff10-\uff19\u066b\u066c\uff0b]/g, (c) => {
    const n = c.charCodeAt(0);
    if (n >= 0x0660 && n <= 0x0669) return String(n - 0x0660);
    if (n >= 0x06f0 && n <= 0x06f9) return String(n - 0x06f0);
    if (n >= 0xff10 && n <= 0xff19) return String(n - 0xff10);
    return { '\u066b': '.', '\u066c': ',', '\uff0b': '+' }[c];
  });
  function searchText(s) {
    return toEnglishDigits(s).normalize('NFKD')
      .replace(/[̀-ًͯ-ٰٟۖ-ۭـ]/g, '')
      .replace(/[آأإٱ]/g, 'ا').replace(/[ىی]/g, 'ي').replace(/ة/g, 'ه').replace(/ک/g, 'ك')
      .toLowerCase().replace(/\s+/g, ' ').trim();
  }
  // How well a patient of the list matches what was typed (0 = not at all), like the computer's quick finder (db/patients.js):
  // a file number ("42", "#42"), a phone in any form (010..., +20 10..., ٠١٠...) or the name (every word, any order, spelling differences ignored).
  // The list entries carry s (the name, normalised), ph (the phone with country code) and phone (as written).
  function score(entry, query) {
    const text = toEnglishDigits(query).trim();
    if (!text) return 1;
    let best = 0;
    if (/^#?\d{1,9}$/.test(text) && Number(text.replace('#', '')) === entry.id) best = 100;
    const digits = text.replace(/\D/g, '').replace(/^0+/, '');
    if (digits.length >= 3 && (entry.ph || '').includes(digits)) best = Math.max(best, entry.ph.endsWith(digits) || entry.ph.startsWith(digits) ? 90 : 80);
    if (text.length >= 2 && toEnglishDigits(entry.phone || '').includes(text)) best = Math.max(best, 70);
    const words = searchText(text).split(' ').filter(Boolean);
    // a name written joined or apart: "عبدالرحمن" finds "عبد الرحمن" and the other way round
    const joined = words.join('');
    if (words.length && joined.length >= 4 && entry.s.replace(/ /g, '').includes(joined)) best = Math.max(best, 35);
    if (words.length && words.every((w) => entry.s.includes(w))) {
      const starts = entry.s.startsWith(words[0]), wordStarts = words.filter((w) => entry.s.split(' ').some((x) => x.startsWith(w))).length;
      best = Math.max(best, 40 + (starts ? 15 : 0) + wordStarts * 3 + (entry.s === words.join(' ') ? 20 : 0));
    }
    return best;
  }
  const matches = (entry, query) => score(entry, query) > 0;
  // the matching entries, best first, then by name
  function find(list, query) {
    if (!String(query ?? '').trim()) return list.slice();
    return list.map((e) => [e, score(e, query)]).filter((x) => x[1] > 0).sort((a, b) => b[1] - a[1] || a[0].name.localeCompare(b[0].name) || a[0].id - b[0].id).map((x) => x[0]);
  }
  // PH-07: the filters and the order of the patient list. chip: all | owes | alert | today (todayIds: the ids with a visit today); by: name | balance
  const FILTERS = ['all', 'owes', 'alert', 'today'];
  function inChip(entry, chip, todayIds) {
    if (chip === 'owes') return (entry.remaining || 0) > 0;
    if (chip === 'alert') return !!(entry.alerts && entry.alerts.length);
    if (chip === 'today') return !!todayIds && todayIds.has(entry.id);
    return true;
  }
  const filterList = (list, chip, todayIds) => (FILTERS.includes(chip) && chip !== 'all' ? list.filter((e) => inChip(e, chip, todayIds)) : list.slice());
  const countsOf = (list, todayIds) => Object.fromEntries(FILTERS.map((c) => [c, list.filter((e) => inChip(e, c, todayIds)).length]));
  const byBalance = (list) => list.slice().sort((a, b) => (b.remaining || 0) - (a.remaining || 0) || a.name.localeCompare(b.name) || a.id - b.id);
  return { searchText, toEnglishDigits, score, matches, find, FILTERS, filterList, countsOf, byBalance };
}));
