// ================================================================ KHUNG GIAO DIỆN MỚI (v5.35) – GĐ2 nâng cấp
// Sidebar tối bên trái (nhóm menu, thu gọn được), header sạch (tiêu đề trang, chuông thông báo, chế độ tối),
// điện thoại: ngăn kéo menu + thanh điều hướng dưới. Không đổi logic các tab: vẫn dùng nút #tabs button[data-tab].
// Tắt khung mới (về giao diện cũ): Cài đặt → Giao diện, hoặc ?ui=classic.
type Ctx = { setTab: (t: string) => void; tab: () => string; redCount: () => number; canTasks: () => boolean };
let C: Ctx;
const LS = { shell: 'ui-shell', theme: 'ui-theme', mini: 'ui-sb-mini' };
const get = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
const set = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* chế độ riêng tư */ } };
const $ = (s: string, r: ParentNode = document) => r.querySelector(s) as HTMLElement | null;
export const shellOn = () => !/[?&]ui=classic/.test(location.search) && get(LS.shell) !== '0';
// Nhóm menu: chèn nhãn nhóm trước nút đầu tiên của nhóm (các nút giữ nguyên thứ tự, ẩn/hiện như cũ)
const GROUPS: [string, string][] = [['summary', 'TIẾN ĐỘ'], ['report', 'BÁO CÁO & HỆ THỐNG']];
// Thanh điều hướng dưới (điện thoại): 4 mục hay dùng + nút "Thêm" mở ngăn kéo
const BOTTOM = ['summary', 'model', 'table', 'tasks'];

/** Tách nhãn nút "🧊 Mô hình 3D" → <i class="ic">🧊</i><span class="lb">Mô hình 3D</span> (để thu gọn sidebar còn biểu tượng). */
function decorate(b: HTMLElement) {
  if (b.querySelector(':scope > .lb')) return;
  const badge = b.querySelector('.tk-badge'); badge?.remove();
  const t = (b.textContent || '').trim(), sp = t.indexOf(' ');
  const ic = sp > 0 ? t.slice(0, sp) : '•', lb = sp > 0 ? t.slice(sp + 1) : t;
  b.textContent = ''; b.title = lb;
  const i = document.createElement('i'); i.className = 'ic'; i.textContent = ic;
  const s = document.createElement('span'); s.className = 'lb'; s.textContent = lb;
  b.append(i, s); if (badge) b.append(badge);
}
const label = (t: string) => ($(`#tabs button[data-tab="${t}"] .lb`)?.textContent || $(`#tabs button[data-tab="${t}"]`)?.textContent || '').trim();

export function applyTheme(v = get(LS.theme) || 'light') {
  const dark = v === 'dark' || (v === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  const b = $('#themeBtn'); if (b) { b.textContent = dark ? '☀️' : '🌙'; b.title = dark ? 'Chuyển sang giao diện sáng' : 'Chuyển sang giao diện tối (Dark Mode)'; }
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', dark ? '#0b1220' : '#0b3b66');
}
export function initShell(ctx: Ctx) {
  C = ctx;
  applyTheme();
  if (!shellOn()) return;
  document.body.classList.add('shell');
  if (get(LS.mini) === '1') document.body.classList.add('sb-mini');
  const nav = $('#tabs')!, top = $('header.top')!;
  // đầu sidebar: logo + nút thu gọn
  const head = document.createElement('div'); head.className = 'sb-head';
  head.innerHTML = `<span class="sb-logo">HL</span><span class="sb-name"><b>Quản lý tiến độ</b><small>LAS-XD 58.042</small></span><button class="sb-tog" id="sbTog" title="Thu gọn / mở rộng menu" aria-label="Thu gọn menu">«</button>`;
  nav.prepend(head);
  for (const [t, name] of GROUPS) { const b = $(`#tabs button[data-tab="${t}"]`); if (b) { const g = document.createElement('span'); g.className = 'tab-sep sb-grp'; g.textContent = name; b.before(g); } }
  nav.querySelectorAll<HTMLElement>('button[data-tab]').forEach(decorate);
  // nhãn nhóm PTN đã có sẵn (#ptnSep) – dùng chung kiểu
  $('#ptnSep')?.classList.add('sb-grp');
  new MutationObserver(ms => { for (const m of ms) { const b = (m.target as HTMLElement).closest?.('button[data-tab]') as HTMLElement | null; if (b && !b.querySelector(':scope > .lb')) decorate(b); } })
    .observe(nav, { childList: true, subtree: true, characterData: true });
  // header: nút menu (điện thoại), tiêu đề trang, chuông, chế độ tối
  const lead = document.createElement('div'); lead.className = 'hd-lead';
  lead.innerHTML = `<button class="hd-ic" id="drawerBtn" aria-label="Mở menu" title="Menu">☰</button><div class="hd-title"><small id="crumb">Tiến độ</small><h2 id="pageTitle"></h2></div>`;
  top.prepend(lead);
  const ctrl = $('.top-ctrl', top)!;
  const tools = document.createElement('span'); tools.className = 'hd-tools';
  tools.innerHTML = `<button class="hd-ic" id="hdMore" title="Dự án, hạng mục, ngày xem…" aria-label="Bộ lọc">⚙️</button><button class="hd-ic" id="bellBtn" title="Công việc cần xử lý" aria-label="Thông báo">🔔<span class="bell-n" hidden></span></button><button class="hd-ic" id="themeBtn"></button>`;
  ctrl.append(tools);
  applyTheme();
  // điện thoại: thanh điều hướng dưới + lớp phủ ngăn kéo
  const bot = document.createElement('nav'); bot.className = 'bnav'; bot.id = 'bnav';
  bot.innerHTML = BOTTOM.map(t => `<button data-bt="${t}"></button>`).join('') + '<button data-bt="__more"><i class="ic">☰</i><span class="lb">Thêm</span></button>';
  document.body.append(bot);
  const ov = document.createElement('div'); ov.className = 'sb-ov'; ov.id = 'sbOv'; document.body.append(ov);
  const drawer = (on: boolean) => document.body.classList.toggle('drawer-on', on);
  document.addEventListener('click', e => {
    const el = e.target as HTMLElement;
    if (el.closest('#sbTog')) { const m = !document.body.classList.contains('sb-mini'); document.body.classList.toggle('sb-mini', m); set(LS.mini, m ? '1' : '0'); setTimeout(() => dispatchEvent(new Event('resize')), 220); return; }
    if (el.closest('#drawerBtn')) { drawer(true); return; }
    if (el.closest('#sbOv')) { drawer(false); return; }
    if (el.closest('#themeBtn')) { const cur = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'; set(LS.theme, cur); applyTheme(cur); return; }
    if (el.closest('#bellBtn')) { C.setTab('tasks'); return; }
    if (el.closest('#hdMore')) { document.body.classList.toggle('hd-open'); return; }
    const bt = el.closest('[data-bt]') as HTMLElement | null;
    if (bt) { const t = bt.dataset.bt!; if (t === '__more') drawer(true); else { const b = $(`#tabs button[data-tab="${t}"]`); if (b && !b.hidden) b.click(); else C.setTab(t); } return; }
    if (el.closest('#tabs button[data-tab]')) drawer(false);
  });
  addEventListener('keydown', e => { if (e.key === 'Escape') drawer(false); });
  matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', () => applyTheme());
}
/** Gọi sau mỗi lần chuyển tab: tiêu đề trang, nhóm (breadcrumb), mục đang chọn ở thanh dưới. */
export function shellSync(t: string) {
  if (!shellOn()) return;
  const h = $('#pageTitle'); if (h) h.textContent = label(t);
  const b = $(`#tabs button[data-tab="${t}"]`);
  let g: Element | null = b; while (g && !(g as HTMLElement).classList?.contains('sb-grp')) g = g.previousElementSibling;
  const cr = $('#crumb'); if (cr) cr.textContent = g ? (g.textContent || '').trim() : 'TIẾN ĐỘ';
  const SHORT: Record<string, string> = { summary: 'Tổng thể', model: '3D', t3d: '3D', table: 'Nhập', tinput: 'Nhập', tasks: 'Công việc' };
  const ALT: Record<string, string> = { model: 't3d', table: 'tinput' };   // dự án hầm / đường dùng tab tương ứng
  const vis = (k: string) => { const b = $(`#tabs button[data-tab="${k}"]`); return b && !b.hidden ? b : null; };
  document.querySelectorAll<HTMLElement>('#bnav [data-bt]').forEach((x, i) => {
    if (x.dataset.bt === '__more') return;
    const base = BOTTOM[i], k = vis(base) ? base : ALT[base] && vis(ALT[base]) ? ALT[base] : base, src = vis(k);
    x.dataset.bt = k; x.hidden = !src;
    if (src) x.innerHTML = `<i class="ic">${src.querySelector('.ic')?.textContent || '•'}</i><span class="lb">${SHORT[k] || src.querySelector('.lb')?.textContent || ''}</span>`;
    x.classList.toggle('on', k === t);
  });
  shellBell();
}
export function shellBell(n?: number) {
  const el = $('#bellBtn'); if (!el) return;
  el.hidden = !C.canTasks();
  const c = n ?? C.redCount(), s = el.querySelector('.bell-n') as HTMLElement;
  s.hidden = !c; s.textContent = c > 99 ? '99+' : String(c);
}
applyTheme();
/** Thẻ "Giao diện" trong Cài đặt. */
export function uiCardHTML(): string {
  const th = get(LS.theme) || 'light', sh = get(LS.shell) !== '0';
  return `<div class="card"><h3>🎨 Giao diện</h3>
    <label class="small">Khung giao diện <select id="uiShell"><option value="1" ${sh ? 'selected' : ''}>Mới – menu bên trái</option><option value="0" ${sh ? '' : 'selected'}>Cũ – thanh tab ngang</option></select></label>
    <label class="small">Màu <select id="uiTheme"><option value="light" ${th === 'light' ? 'selected' : ''}>Sáng</option><option value="dark" ${th === 'dark' ? 'selected' : ''}>Tối (Dark Mode)</option><option value="auto" ${th === 'auto' ? 'selected' : ''}>Theo thiết bị</option></select></label>
    <p class="tiny muted">Chỉ áp dụng trên thiết bị này. Đổi khung giao diện thì trang tự tải lại.</p></div>`;
}
document.addEventListener('change', e => {
  const t = e.target as HTMLSelectElement;
  if (t.id === 'uiTheme') { set(LS.theme, t.value); applyTheme(t.value); }
  if (t.id === 'uiShell') { set(LS.shell, t.value); location.reload(); }
});
