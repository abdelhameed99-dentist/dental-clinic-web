'use strict';

// ---------- state ----------
const SITS = ['initial', 'before', 'during', 'after', 'followup', 'other'];
const SIT_PILL = { initial: 'info', before: 'owe', during: 'pink', after: 'ok', followup: 'info', other: 'gray' };
const UPPER = [18, 17, 16, 15, 14, 13, 12, 11, 21, 22, 23, 24, 25, 26, 27, 28];
const LOWER = [48, 47, 46, 45, 44, 43, 42, 41, 31, 32, 33, 34, 35, 36, 37, 38];
const ALL_TEETH = [...UPPER, ...LOWER, ...PRIMARY_UPPER, ...PRIMARY_LOWER].sort((a, b) => a - b);   // CLN-01b: with the baby teeth

const S = {
  page: 'dashboard', stat: '', statRange: 'month', pid: null, tab: 'chart', search: '', settingsTab: 'prices',
  sched: { view: 'day', date: null }, // the schedule page: 'day' | 'week' and the date being looked at
  tool: { tooth: null, dxId: null, txId: null, busy: false },
  pf: { cat: 'all', tooth: '', sit: '', group: 'none' },
};
// the tooth being worked on, and the diagnosis / treatment its fields edit (DR-11: they are saved as soon as they are chosen)
// CLN-07: `teeth` is the selection (one tooth, or several when the doctor chose several); `tooth` is the first of them
const freshTool = (tooth = null) => ({ tooth, teeth: tooth ? [tooth] : [], multi: false, dxId: null, txId: null, busy: false, lastDx: [] });

let P = null;    // the open patient: { p, treatments, diagnoses, labOrders, payments, photos, appts, calls }
let CAT = [];    // clinic price list (treatments and findings)
let LAB = [];    // lab price list
let MED = [];    // the lists of diseases, allergies and medications (DR-03)
let SET = {};    // settings saved in the database
let STAFF = { dentists: [], rooms: [] };   // SCH-01b: the active dentists and rooms

// Settings the interface falls back to when nothing is saved yet.
const SETTING_DEFAULTS = {
  week_start: 'saturday', day_start: '08:00', day_end: '22:00', country_code: '20',
  template_en: 'Hello {name}, this is a reminder of your appointment at Dr. Abdelhameed Lotfy\'s clinic on {date} at {time}. Please reply to confirm.',
  template_ar: 'مرحبًا {name}، نذكّرك بموعدك في عيادة د. عبد الحميد لطفي يوم {date} الساعة {time}. برجاء الرد للتأكيد.',
};
const setting = (k) => (SET[k] !== undefined && SET[k] !== null && SET[k] !== '' ? SET[k] : SETTING_DEFAULTS[k]);
async function loadSettings() { SET = await api.getSettings(); TOOTH_SYSTEM = ['universal', 'palmer'].includes(SET.tooth_numbering) ? SET.tooth_numbering : 'fdi'; setCurrency(SET.currency); STAFF = await api.listStaff().catch(() => ({ dentists: [], rooms: [] })); }

// Price-list helpers: clinic items by use.
const toothTreatments = () => CAT.filter((c) => c.kind === 'treatment' && c.scope === 'tooth');
const generalTreatments = () => CAT.filter((c) => c.kind === 'treatment' && c.scope === 'general');
const findings = () => CAT.filter((c) => c.kind === 'finding');
const labItemOf = (c) => (c && c.lab_item_id ? LAB.find((l) => l.id === c.lab_item_id) : null);
