// UI-04 became UI-06: the old "Simple look" switch is now the Simple theme. Kept for the start of the page (renderer/main.js).
function applyLook() { Appearance.start(); }

// UI-06: Settings > Appearance: the theme and the person's own choices. They are kept with the account (also on the person's phone),
// and on this computer for the sign-in page. Every choice shows at once.
function appearanceCards() {
  const p = Appearance.get(), th = Themes.BY_ID[p.theme];
  const prev = (x) => {
    const dark = !!x.darkOnly, v = dark ? { ...Themes.DARK, ...x.dark } : x.light;
    const bg = v.bg || (x.id === 'simple' ? '#f6f7f9' : '#f2f4f9'), card = v['surface-strong'] || '#fff';
    const a = (dark && x.dark.accent) || x.accent, a2 = (dark && x.dark.accent2) || x.accent2;
    return `--p-bg:${bg};--p-side:${dark ? 'rgba(255,255,255,.04)' : 'rgba(255,255,255,.75)'};--p-card:${card};--p-a:${a};--p-a2:${a2};--p-line:${dark ? 'rgba(255,255,255,.14)' : 'rgba(0,0,0,.09)'}`;
  };
  const tile = (x) => `<button type="button" class="th-tile ${p.theme === x.id ? 'on' : ''}" data-act="apTheme" data-v="${x.id}" aria-pressed="${p.theme === x.id}">
      <span class="th-prev" style="${prev(x)}"><span class="s"><i></i><i></i><i></i></span><span class="m"><i class="btnp"></i><i></i><i></i></span></span><b>${esc(t('th_' + x.id))}</b></button>`;
  const seg = (k, vals, label) => `<div class="choice">${vals.map((v) => `<button type="button" class="choice-btn ${p[k] === v ? 'on' : ''}" data-act="apSet" data-k="${k}" data-v="${v}" aria-pressed="${p[k] === v}">${label(v)}</button>`).join('')}</div>`;
  const swatches = (k) => {
    const mine = p[k], def = k === 'accent' ? th.accent : th.accent2;
    const own = mine && !Themes.SWATCHES.includes(mine) ? mine : '';
    return `<div class="swatches"><button type="button" class="swatch def ${!mine ? 'on' : ''}" style="--sw:${th.accent};--sw2:${th.accent2}" data-act="apColour" data-k="${k}" data-v="" title="${esc(t('apThemeColour'))}" aria-label="${esc(t('apThemeColour'))}" aria-pressed="${!mine}"></button>
      ${Themes.SWATCHES.map((c) => `<button type="button" class="swatch ${mine === c ? 'on' : ''}" style="--sw:${c}" data-act="apColour" data-k="${k}" data-v="${c}" aria-label="${c}" aria-pressed="${mine === c}"></button>`).join('')}
      <label class="swatch own ${own ? 'on' : ''}" title="${esc(t('apOwnColour'))}" ${own ? `style="background:${own}"` : ''}><input type="color" value="${esc(own || def)}" data-chg="apOwnColour" data-k="${k}" aria-label="${esc(t('apOwnColour'))}"></label></div>`;
  };
  const row = (label, html) => `<div class="ap-row"><span>${label}</span>${html}</div>`;
  return `<section class="card"><h3><span class="ico" style="background:linear-gradient(135deg,var(--pink),var(--orange))">${icon('gift')}</span>${t('apThemeTitle')}</h3>
      <div class="th-grid">${Themes.THEMES.map(tile).join('')}</div></section>
    <section class="card"><h3><span class="ico" style="background:linear-gradient(135deg,var(--accent),var(--accent-2))">${icon('sliders')}</span>${t('apOptionsTitle')}</h3>
      ${th.darkOnly ? '' : row(t('apMode'), seg('mode', Themes.CHOICES.mode, (v) => t('apMode_' + v)))}
      ${row(t('apAccent'), swatches('accent'))}
      ${row(t('apAccent2'), swatches('accent2'))}
      ${row(t('apSidebar'), seg('sidebar', Themes.CHOICES.sidebar, (v) => t('apSidebar_' + v)))}
      ${row(t('apRadius'), seg('radius', Themes.CHOICES.radius, (v) => t('apRadius_' + v)))}
      ${row(t('apDensity'), seg('density', Themes.CHOICES.density, (v) => t('apDensity_' + v)))}
      ${row(t('apText'), seg('text', Themes.CHOICES.text, (v) => `${v}%`))}
      <div class="form-actions"><button type="button" class="btn ghost small" data-act="apReset">${icon('back')}${t('apReset')}</button></div></section>`;
}
const apChoose = (change) => run(async () => { await Appearance.choose(change); paintSettingsBody(false); });

// BRAND-03: Settings > Clinic details > App icon. Three built-in pictures and the doctor's own (PNG, cut to a centred square). The choice is
// the logo inside the apps and, while the computer app runs, the window and Dock icon (main/app-icon.js).
function appIconCard() {
  const cur = APP_ICON_ID;
  const tile = (id, src, label) => `<button type="button" class="icon-tile ${cur === id ? 'on' : ''}" data-act="appIconPick" data-id="${id}" aria-pressed="${cur === id}"><img src="${esc(src)}" alt=""><span>${label}</span></button>`;
  const mine = SET.app_icon_custom && /^data:image\/png;base64,/.test(SET.app_icon_custom) ? tile('custom', SET.app_icon_custom, t('iconCustom')) : '';
  return `<section class="card"><h3><span class="ico" style="background:linear-gradient(135deg,var(--blue),var(--indigo))">${icon('image')}</span>${t('appIconTitle')}</h3>
    <p class="muted">${t('appIconHint')}</p>
    <div class="icon-tiles">${tile('tooth', 'assets/icons/tooth.png', t('iconTooth'))}${tile('classic', 'assets/icons/classic.png', t('iconClassic'))}${tile('plain', 'assets/icons/plain.png', t('iconPlain'))}${mine}</div>
    <div class="form-actions"><label class="btn ghost small upload">${icon('upload')}${t('iconUpload')}<input type="file" accept="image/*" hidden data-chg="appIconFile"></label></div>
    <p class="muted small-note">${t('appIconNote')}</p></section>`;
}

// a picture of the doctor's own: a centred square, 256 px, as a PNG (the cut-out keeps its see-through parts); smaller if it is still too big
async function pictureToPng(file) {
  const img = await loadPicture(file), side = Math.min(img.width, img.height);
  for (const size of [256, 192, 128]) {
    const c = document.createElement('canvas'); c.width = c.height = size;
    c.getContext('2d').drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, size, size);
    const data = c.toDataURL('image/png');
    if (data.length <= 140000) return data;
  }
  throw new Error('iconBad');
}

async function chooseAppIcon(choice) {
  const st = await api.appIconSet(choice);
  Logo.use(st);
  SET.app_icon = st.id;
  if (choice.id === 'custom') SET.app_icon_custom = st.src;
  paintSettingsBody(false);
  toast(t('saved'));
}

register({
  apTheme: (el) => apChoose({ theme: el.dataset.v }),
  apSet: (el) => apChoose({ [el.dataset.k]: el.dataset.k === 'text' ? Number(el.dataset.v) : el.dataset.v }),
  apColour: (el) => apChoose({ [el.dataset.k]: el.dataset.v || null }),
  apReset: () => run(async () => { await Appearance.reset(); paintSettingsBody(false); }),
  appIconPick: (el) => run(() => chooseAppIcon({ id: el.dataset.id, ...(el.dataset.id === 'custom' ? { dataUrl: SET.app_icon_custom } : {}) })),
}, {
  apOwnColour: (el) => apChoose({ [el.dataset.k]: el.value }),
  appIconFile: (el) => run(async () => {
    const f = el.files && el.files[0]; el.value = '';
    if (!f) return;
    await chooseAppIcon({ id: 'custom', dataUrl: await pictureToPng(f) });
  }),
});
