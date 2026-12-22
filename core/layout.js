'use strict';

// ---------- DR-10: what is shown, and in which order (set by the doctor in Settings > Customize) ----------
// One setting called "layout" holds the choice as JSON: { group: ['cards in order', '-hiddenOnesStartWithADash'] }.
// Nothing is ever lost: an item added by a later update shows up at the end, switched on (or off when it is in the group's `off` list); an unknown id is ignored.
// Hiding only hides: the data behind a hidden field or tab stays exactly as it was.

const LAYOUT = {
  cards: { title: 'layCards', hint: 'layCardsHint', locked: [], ids: ['patients', 'today', 'outstanding', 'collected', 'lab'],
    label: { patients: 'statPatients', today: 'statToday', outstanding: 'statOutstanding', collected: 'statCollected', lab: 'statLabOutstanding' } },
  panels: { title: 'layPanels', hint: 'layPanelsHint', locked: [], ids: ['today', 'calls', 'tomorrow', 'lab', 'tasks', 'telegram', 'waReplies', 'instalments', 'materials', 'birthdays', 'upcoming', 'upcomingCalls', 'cash', 'accepted', 'lapsed'],
    label: { tasks: 'tasksPanel', calls: 'callsDue', today: 'todayAppts', tomorrow: 'tomorrowTitle', lab: 'labPanel', materials: 'matPanel', birthdays: 'birthdays', upcoming: 'upcomingAppts', cash: 'cashTitle', upcomingCalls: 'upcomingCalls', telegram: 'tgPanel', waReplies: 'layWaReplies', instalments: 'instPanel', accepted: 'fuAcceptedTitle', lapsed: 'fuLapsedTitle' } },
  tabs: { title: 'layTabs', hint: 'layTabsHint', locked: ['details'], ids: ['chart', 'plan', 'lab', 'billing', 'photos', 'followup', 'timeline', 'details'],
    label: { chart: 'tabChart', plan: 'tabPlan', lab: 'tabLab', billing: 'tabBilling', photos: 'tabPhotos', followup: 'tabFollowUp', timeline: 'tabTimeline', details: 'tabDetails' } },
  sections: { title: 'laySections', hint: 'laySectionsHint', locked: ['personal'], ids: ['personal', 'medical', 'emergency', 'notes'], off: ['emergency'],
    label: { personal: 'secPersonal', medical: 'secMedical', emergency: 'secEmergency', notes: 'secNotes' } },
  // PAT-12: the message language is gone from the form (what is saved stays); email and the ID number start hidden
  fields: { title: 'layFields', hint: 'layFieldsHint', locked: [], ids: ['phone', 'email', 'gender', 'birthday', 'address', 'status', 'nationalId', 'warning'], off: ['email', 'nationalId'],
    label: { phone: 'fPhone', email: 'fEmail', gender: 'fGender', birthday: 'fBirthday', address: 'fAddress', status: 'fStatus', nationalId: 'fNationalId', warning: 'fWarning' } },
  medical: { title: 'layMedical', hint: 'layMedicalHint', locked: [], ids: ['condition', 'allergy', 'medication'],
    label: { condition: 'medDiseases', allergy: 'medAllergies', medication: 'medMedications' } },
};

function layoutState() {
  try { const o = JSON.parse(SET.layout || '{}'); return o && typeof o === 'object' && !Array.isArray(o) ? o : {}; } catch { return {}; }
}

// [{ id, on }] for one group, in the order chosen
function layoutItems(group) {
  const def = LAYOUT[group];
  const stored = layoutState()[group];
  const out = [], seen = new Set();
  for (const raw of Array.isArray(stored) ? stored : []) {
    const off = String(raw).startsWith('-'), id = off ? String(raw).slice(1) : String(raw);
    if (!def.ids.includes(id) || seen.has(id)) continue;
    seen.add(id);
    out.push({ id, on: !off || def.locked.includes(id) });
  }
  for (const id of def.ids) if (!seen.has(id)) out.push({ id, on: !(def.off || []).includes(id) });
  return out;
}
const layoutShown = (group) => layoutItems(group).filter((x) => x.on).map((x) => x.id);

// Saves one group (or removes it when it is the same as the built-in order, so the setting stays small).
async function layoutSet(group, items) {
  const st = layoutState();
  const def = LAYOUT[group];
  const isDefault = items.length === def.ids.length && items.every((x, i) => x.id === def.ids[i] && x.on === !(def.off || []).includes(x.id));
  if (isDefault) delete st[group]; else st[group] = items.map((x) => (x.on ? '' : '-') + x.id);
  SET.layout = Object.keys(st).length ? JSON.stringify(st) : '';
  await api.setSetting('layout', SET.layout);
}
