// BRAND-03: the logo the pages show is the app icon the doctor chose in Settings > App icon. It is read before the sign-in page appears
// (reading it is open), so the sign-in page shows it too. Every <img class="app-logo"> follows it.
let APP_LOGO = 'assets/logo.png';   // until the choice is known: the cartoon tooth
let APP_ICON_ID = 'tooth';
// a picture file as an <img> (read as data: the page's security rules allow data: pictures, not blob: ones)
function loadPicture(file) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onerror = () => reject(new Error('iconBad'));
    r.onload = () => { const img = new Image(); img.onload = () => resolve(img); img.onerror = () => reject(new Error('iconBad')); img.src = r.result; };
    r.readAsDataURL(file);
  });
}
const Logo = {
  use(st) {
    if (!st || !st.src) return;
    APP_LOGO = st.src; APP_ICON_ID = st.id;
    document.querySelectorAll('img.app-logo').forEach((i) => { i.src = APP_LOGO; });
  },
  async load() { try { Logo.use(await api.appIconGet()); } catch { /* the default stays */ } },
};
