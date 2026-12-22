'use strict';

// ---------- settings > working hours (SCH-10): the days and hours the doctor works ----------
let WH = [];   // seven days, Sunday first: { day, on, from, to, bFrom, bTo }
const WH_TIMES = []; for (let m = 300; m <= 1410; m += 30) WH_TIMES.push(`${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`); // 05:00 to 23:30
const whDays = () => ({ saturday: [6, 0, 1, 2, 3, 4, 5], sunday: [0, 1, 2, 3, 4, 5, 6], monday: [1, 2, 3, 4, 5, 6, 0] }[setting('week_start')] || [6, 0, 1, 2, 3, 4, 5]);

function paintWorkHours() {
  const el = $('#work-hours');
  if (!el) return;
  const sel = (d, f, cur, none) => `<select data-chg="whChange" data-d="${d}" data-f="${f}" ${WH[d].on ? '' : 'disabled'} aria-label="${esc(t('wh_' + f))}">${none ? `<option value="">—</option>` : ''}${WH_TIMES.map((v) => `<option value="${v}" ${v === cur ? 'selected' : ''}>${v}</option>`).join('')}</select>`;
  el.innerHTML = `<div class="wh"><div class="wh-row wh-head"><span></span><span>${t('wh_from')}</span><span>${t('wh_to')}</span><span>${t('wh_bFrom')}</span><span>${t('wh_bTo')}</span></div>
    ${whDays().map((d) => { const h = WH[d]; return `<div class="wh-row ${h.on ? '' : 'off'}">
      <label class="wh-day"><input type="checkbox" data-chg="whChange" data-d="${d}" data-f="on" ${h.on ? 'checked' : ''}><b>${esc(weekdayName(addDays('2099-01-04', d), 'long'))}</b></label>
      ${h.on ? `${sel(d, 'from', h.from)}${sel(d, 'to', h.to)}${sel(d, 'bFrom', h.bFrom, true)}${sel(d, 'bTo', h.bTo, true)}` : `<span class="muted wh-closed">${t('schedClosed')}</span><span></span><span></span><span></span>`}</div>`; }).join('')}</div>
    <div class="form-actions"><button class="btn ghost small" data-act="whCopy">${t('whCopy')}</button></div>`;
}

async function loadWorkHours() { WH = await api.workingHours(); paintWorkHours(); }
async function saveWorkHours() {
  const list = WH.map(({ on, from, to, bFrom, bTo }) => ({ on, from, to, bFrom, bTo }));
  const text = JSON.stringify(list);
  await api.setSetting('work_hours', text); SET.work_hours = text;
  await loadWorkHours(); toast(t('saved'));
}

register({
  whCopy: () => run(async () => { const first = WH[whDays()[0]]; WH = WH.map((h) => ({ ...first, day: h.day })); await saveWorkHours(); }),
}, {
  whChange: (el) => run(async () => {
    const h = WH[Number(el.dataset.d)], f = el.dataset.f;
    if (f === 'on') h.on = el.checked; else h[f] = el.value || null;
    if (h.on && WH_TIMES.indexOf(h.to) <= WH_TIMES.indexOf(h.from)) { toast(t('whErr'), true); await loadWorkHours(); return; }
    if ((h.bFrom && !h.bTo) || (!h.bFrom && h.bTo)) { await new Promise((r) => setTimeout(r, 0)); paintWorkHours(); return; } // a break needs both ends: wait for the other one
    await saveWorkHours();
  }),
});
