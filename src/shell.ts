// ================================================================ KHUNG GIAO DIỆN (v5.35 → v5.39 đợt 12/2026)
// Thanh tiêu đề một hàng (logo Hoàng Long, ô chọn, trạng thái đồng bộ, chuông, chế độ tối, ảnh đại diện + menu người dùng),
// menu bên nhóm theo chức năng (không icon), đường dẫn mục trên đầu nội dung, điện thoại: ngăn kéo + thanh điều hướng dưới.
// Không đổi logic các tab: vẫn dùng nút #tabs button[data-tab]. Giao diện cũ: Cài đặt → Giao diện, hoặc ?ui=classic.
import { PENDING } from './cloud.js';
import { setHTML, insertHTML } from './ui/html';
import { icon, hasIcon } from './ui/icons';
export interface ShellUser { name?: string; email?: string; role?: string; photo?: string }
type Ctx = {
  setTab: (t: string) => void; tab: () => string; redCount: () => number; canTasks: () => boolean;
  user: () => ShellUser | null; online: () => boolean; openFind?: () => void;
};
let C: Ctx;
const LS = { shell: 'ui-shell', theme: 'ui-theme', hide: 'ui-sb-hide', fold: 'ui-sb-fold', late: 'ui-c-late', soon: 'ui-c-soon' };
// 6.7: nhóm menu thu gọn (lưu trên máy) – nhóm chứa trang đang mở luôn mở
const folded = (): string[] => { try { return JSON.parse(get(LS.fold) || '[]'); } catch { return []; } };
const get = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
const set = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* chế độ riêng tư */ } };
const $ = (s: string, r: ParentNode = document) => r.querySelector(s) as HTMLElement | null;
const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' } as any)[c]);
export const shellOn = () => !/[?&]ui=classic/.test(location.search) && get(LS.shell) !== '0';
// Thanh điều hướng dưới (điện thoại): 4 mục hay dùng + "Menu" mở ngăn kéo
// 6.10 (prompt D): Trang chủ · Nhập nhanh · Cảnh báo · Tìm · Tôi; menu đầy đủ ở ☰ (ngăn kéo) góc trên trái
const BOTTOM = ['home', 'quick', 'tasks'];
const BICON: Record<string, string> = { home: '✓', summary: '▦', model: '◩', t3d: '◩', table: '✎', tinput: '✎', tasks: '!' };
const BSHORT: Record<string, string> = { home: 'Trang chủ', quick: 'Nhập nhanh', summary: 'Tổng thể', model: 'Mô hình 3D', t3d: 'Mô hình 3D', table: 'Nhập liệu', tinput: 'Nhập liệu', tasks: 'Cảnh báo' };
const ROLE: Record<string, string> = { admin: 'Quản trị', bgd: 'Ban giám đốc', editor: 'Nhập liệu', viewer: 'Chỉ xem', pending: 'Chờ duyệt' };

/** Bọc nhãn nút menu vào <span class="lb"> (bỏ biểu tượng đầu nhãn nếu còn), giữ huy hiệu số việc. */
function decorate(b: HTMLElement) {
  if (b.querySelector(':scope > .lb')) return;
  const badge = b.querySelector('.tk-badge'); badge?.remove();
  const t = (b.textContent || '').trim().replace(/^[\p{Extended_Pictographic}️‍\s]+/u, '');
  b.textContent = ''; b.title = t;
  const s = document.createElement('span'); s.className = 'lb'; s.textContent = t; b.append(s); if (badge) b.append(badge);
  const k = b.dataset.tab || ''; if (hasIcon(k)) insertHTML(b, 'afterbegin', icon(k));   // 6.8: biểu tượng SVG
}
const label = (t: string) => ($(`#tabs button[data-tab="${t}"] .lb`)?.textContent || $(`#tabs button[data-tab="${t}"]`)?.textContent || '').trim();

// 6.8: màu cảnh báo (quá hạn / sắp đến hạn) người dùng chọn – lưu trên máy, ghi đè biến --c-late / --c-soon
export function applyWarnColors() {
  const r = document.documentElement.style;
  for (const [k, v] of [['--c-late', get(LS.late)], ['--c-soon', get(LS.soon)]] as const) if (v && /^#[0-9a-f]{6}$/i.test(v)) r.setProperty(k, v); else r.removeProperty(k);
}
export function applyTheme(v = get(LS.theme) || 'light') {
  const dark = v === 'dark' || (v === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  const b = $('#themeBtn'); if (b) { setHTML(b, dark ? '☀' : '☾'); b.title = dark ? 'Chuyển sang giao diện sáng' : 'Chuyển sang giao diện tối'; }
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', dark ? '#0b1220' : '#2E3192');
}
const initials = (u: ShellUser | null) => { const n = (u?.name || u?.email || '').trim(); if (!n) return '?'; const p = n.split(/[\s@._]+/).filter(Boolean); return ((p.length > 1 ? p[0][0] + p[p.length - 1][0] : n.slice(0, 2)) || '?').toUpperCase(); };

export function initShell(ctx: Ctx) {
  C = ctx;
  applyTheme(); applyWarnColors();
  if (!shellOn()) return;
  document.body.classList.add('shell');
  if (get(LS.hide) === '1') document.body.classList.add('sb-hide');
  const nav = $('#tabs')!, top = $('header.top')!;
  nav.querySelectorAll<HTMLElement>('button[data-tab]').forEach(decorate);
  new MutationObserver(ms => { for (const m of ms) { const b = (m.target as HTMLElement).closest?.('button[data-tab]') as HTMLElement | null; if (b && !b.querySelector(':scope > .lb')) decorate(b); } })
    .observe(nav, { childList: true, subtree: true, characterData: true });
  // ---- thanh tiêu đề một hàng: [☰ logo + tên] [ô chọn] [đồng bộ · chuông · tối · ảnh đại diện]
  const logo = ($('#hdrLogo') as HTMLImageElement | null)?.src || '';
  const lead = document.createElement('div'); lead.className = 'hd-lead';
  setHTML(lead, `<button class="hd-ic" id="drawerBtn" aria-label="Mở / ẩn menu" title="Mở / ẩn menu">☰</button>
    <a class="hd-brand" href="#" data-hd-home title="Về Việc của tôi hôm nay"><span class="hd-logo"><img src="${logo}" alt="Hoàng Long"></span><span class="hd-name"><b>Quản lý tiến độ</b><small>Phòng thí nghiệm LAS-XD 58.042</small></span></a>`);
  top.prepend(lead);
  const ctrl = $('.top-ctrl', top)!; ctrl.classList.add('hd-mid');
  const tools = document.createElement('div'); tools.className = 'hd-tools';
  setHTML(tools, `<span class="sync" id="syncDot" tabindex="0"><i></i><span class="sync-t"></span></span>
    <button class="hd-ic" id="hdMore" title="Dự án, hạng mục, ngày xem" aria-label="Bộ chọn">⋯</button>
    <button class="hd-ic" id="findBtn" title="Tìm nhanh (Ctrl+K)" aria-label="Tìm nhanh"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/></svg></button>
    <button class="hd-ic" id="bellBtn" title="Công việc và cảnh báo" aria-label="Thông báo"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.7 21a2 2 0 0 1-3.4 0"/></svg><span class="bell-n" hidden></span></button>
    <button class="hd-ic" id="themeBtn"></button>
    <span class="av-wrap"><button class="avatar" id="avatarBtn" aria-haspopup="menu" aria-expanded="false"></button><div class="av-menu" id="avatarMenu" role="menu" hidden></div></span>`);
  top.append(tools);
  applyTheme();
  // ---- đường dẫn mục: nhỏ gọn, trên đầu vùng nội dung
  const crumb = document.createElement('div'); crumb.className = 'crumb-bar';
  setHTML(crumb, `<small id="crumb">TỔNG QUAN</small><span class="crumb-sep">›</span><h2 id="pageTitle"></h2>`);
  $('main')?.prepend(crumb);
  // ---- điện thoại: thanh dưới + lớp phủ
  const bot = document.createElement('nav'); bot.className = 'bnav'; bot.id = 'bnav';
  setHTML(bot, BOTTOM.map(t => `<button data-bt="${t}"></button>`).join('') + `<button data-bt="__find">${icon('find', 20)}<span class="lb">Tìm</span></button><button data-bt="__me">${icon('me', 20)}<span class="lb">Tôi</span></button>`);
  document.body.append(bot);
  const ov = document.createElement('div'); ov.className = 'sb-ov'; ov.id = 'sbOv'; document.body.append(ov);
  const drawer = (on: boolean) => document.body.classList.toggle('drawer-on', on);
  const mobile = () => matchMedia('(max-width:900px)').matches;
  const menu = (on: boolean) => { const m = $('#avatarMenu')!; m.hidden = !on; $('#avatarBtn')!.setAttribute('aria-expanded', String(on)); if (on) renderUser(); };
  document.addEventListener('click', e => {
    const el = e.target as HTMLElement;
    if (!el.closest('.av-wrap')) menu(false);
    if (el.closest('[data-hd-home]')) { e.preventDefault(); C.setTab('home'); return; }
    if (el.closest('#drawerBtn')) { if (mobile()) drawer(true); else { const h = !document.body.classList.contains('sb-hide'); document.body.classList.toggle('sb-hide', h); set(LS.hide, h ? '1' : '0'); setTimeout(() => dispatchEvent(new Event('resize')), 220); } return; }
    if (el.closest('#sbOv')) { drawer(false); return; }
    if (el.closest('#themeBtn')) { const cur = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'; set(LS.theme, cur); applyTheme(cur); return; }
    if (el.closest('#findBtn')) { C.openFind?.(); return; }
    const gr = el.closest('#tabs .sb-grp') as HTMLElement | null;
    if (gr?.id) { const F = folded(), on = F.includes(gr.id); set(LS.fold, JSON.stringify(on ? F.filter(x => x !== gr.id) : [...F, gr.id])); shellSync(C.tab()); return; }
    if (el.closest('#bellBtn')) { C.setTab('tasks'); return; }
    if (el.closest('#hdMore')) { document.body.classList.toggle('hd-open'); return; }
    if (el.closest('#avatarBtn')) { menu($('#avatarMenu')!.hidden); return; }
    if (el.closest('[data-am=help]')) { menu(false); ($('#btnHelp') as HTMLButtonElement | null)?.click(); return; }
    if (el.closest('.av-menu [data-act]')) setTimeout(() => menu(false), 0);
    const bt = el.closest('[data-bt]') as HTMLElement | null;
    if (bt) { const t = bt.dataset.bt!; if (t === '__more') drawer(true); else if (t === '__find') C.openFind?.(); else if (t === '__me') menu($('#avatarMenu')!.hidden); else { const b = $(`#tabs button[data-tab="${t}"]`); if (b && !b.hidden) b.click(); else C.setTab(t); } return; }
    if (el.closest('#tabs button[data-tab]')) drawer(false);
  });
  addEventListener('keydown', e => { if (e.key === 'Escape') { drawer(false); menu(false); } });
  matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', () => applyTheme());
  // ---- trạng thái đồng bộ (thay dải thông báo vàng)
  const si = $('#saveInfo'); if (si) new MutationObserver(syncUpdate).observe(si, { childList: true, subtree: true, characterData: true });
  addEventListener('online', syncUpdate); addEventListener('offline', syncUpdate); addEventListener('cloud-pending', syncUpdate);
  syncUpdate(); renderUser();
}
/** Chấm xanh "Đã đồng bộ hh:mm" · cam "Đang chờ gửi (n)" · xám "Ngoại tuyến"; rê chuột xem giải thích. */
export function syncUpdate() {
  const el = $('#syncDot'); if (!el) return;
  const txt = ($('#saveInfo')?.textContent || '').trim(), n = PENDING.n, online = C?.online();
  const tm = (txt.match(/(\d{1,2}:\d{2})(:\d{2})?/) || [])[1] || '';
  let cls = 'ok', short = '', tip = '';
  if (navigator.onLine === false || /Mất mạng/.test(txt)) { cls = 'off'; short = n ? `Mất mạng · ${n} thay đổi chưa đồng bộ` : 'Mất mạng'; tip = 'Mất mạng. Vẫn xem và nhập được; thay đổi lưu tạm trên máy và tự gửi lên máy chủ khi có mạng.' + (n ? ` Đang chờ gửi ${n} thay đổi.` : ''); }
  else if (n || /Đang gửi/.test(txt)) { cls = 'wait'; short = n ? `${n} thay đổi chưa đồng bộ` : 'Đang gửi…'; tip = 'Đang gửi các thay đổi lên máy chủ.'; }
  else if (/Chưa lưu/.test(txt)) { cls = 'err'; short = 'Chưa lưu được'; tip = txt; }
  else if (online) { short = tm ? `Đã đồng bộ lúc ${tm}` : 'Đã đồng bộ'; tip = 'Trực tuyến: dữ liệu đã đồng bộ với máy chủ Firebase, mọi người cùng thấy số liệu mới nhất.' + (tm ? ` Lần cuối lúc ${tm}.` : ''); }
  else { short = tm ? `Đã lưu ${tm}` : 'Lưu trên máy'; tip = 'Chế độ không dùng máy chủ: dữ liệu chỉ lưu trên trình duyệt của thiết bị này. Hãy sao lưu JSON định kỳ (menu ảnh đại diện → Sao lưu JSON).'; }
  el.className = 'sync ' + cls; el.title = tip; (el.querySelector('.sync-t') as HTMLElement).textContent = short;
}
function renderUser() {
  const b = $('#avatarBtn'), m = $('#avatarMenu'); if (!b || !m || !C) return;
  const u = C.user(), on = C.online();
  setHTML(b, u?.photo ? `<img src="${esc(u.photo)}" alt="" referrerpolicy="no-referrer">` : `<span>${esc(initials(u))}</span>`);
  b.title = u ? `${u.name || ''} – ${u.email || ''}` : 'Tùy chọn';
  setHTML(m, `${u ? `<div class="am-id"><b>${esc(u.name || (u.email || '').split('@')[0])}</b><small>${esc(u.email || '')}</small><span class="am-role">${esc(ROLE[u.role || ''] || u.role || '')}</span></div>` : '<div class="am-id"><b>Chế độ không dùng máy chủ</b><small>Dữ liệu lưu trên trình duyệt này</small></div>'}
    ${on ? '<button role="menuitem" data-act="qr">Mã QR mở ứng dụng</button>' : ''}
    <button role="menuitem" data-am="help">Hướng dẫn sử dụng</button>
    <button role="menuitem" data-act="backup">Sao lưu JSON</button>
    ${on ? '<button role="menuitem" class="am-out" data-act="logout">Đăng xuất</button>' : ''}`);
}
export const shellUser = () => { if (C) renderUser(); };
/** Gọi sau mỗi lần chuyển tab: tiêu đề, nhóm, ẩn nhóm trống, thanh dưới. */
export function shellSync(t: string) {
  if (!shellOn() || !C) return;
  const h = $('#pageTitle'); if (h) h.textContent = label(t);
  const b = $(`#tabs button[data-tab="${t}"]`);
  let g: Element | null = b; while (g && !(g as HTMLElement).classList?.contains('sb-grp')) g = g.previousElementSibling;
  const cr = $('#crumb'); if (cr) cr.textContent = g ? (g.textContent || '').trim() : '';
  const F = folded();
  document.querySelectorAll<HTMLElement>('#tabs .sb-grp').forEach(gr => {
    let x = gr.nextElementSibling as HTMLElement | null, any = false, cur = false;
    const L: HTMLElement[] = [];
    while (x && !x.classList.contains('sb-grp')) { if (x.matches('button[data-tab]')) { L.push(x); if (!x.hidden) any = true; if (x.dataset.tab === t) cur = true; } x = x.nextElementSibling as HTMLElement | null; }
    gr.hidden = !any;
    const off = !!gr.id && F.includes(gr.id) && !cur;
    gr.classList.toggle('fold', off); gr.setAttribute('role', 'button'); gr.tabIndex = 0; gr.setAttribute('aria-expanded', String(!off));
    L.forEach(b => b.classList.toggle('g-off', off));
  });
  const ALT: Record<string, string> = { model: 't3d', table: 'tinput' };
  const vis = (k: string) => { const x = $(`#tabs button[data-tab="${k}"]`); return x && !x.hidden ? x : null; };
  document.querySelectorAll<HTMLElement>('#bnav [data-bt]').forEach((x, i) => {
    if (x.dataset.bt?.startsWith('__')) return;
    const base = BOTTOM[i], k = vis(base) ? base : ALT[base] && vis(ALT[base]) ? ALT[base] : base;
    x.dataset.bt = k; x.hidden = !vis(k);
    setHTML(x, `${hasIcon(k) ? icon(k, 20) : `<i class="ic">${BICON[k] || '•'}</i>`}<span class="lb">${BSHORT[k] || label(k)}</span>`);
    x.classList.toggle('on', k === t);
  });
  shellBell(); syncUpdate();
}
export function shellBell(n?: number) {
  const el = $('#bellBtn'); if (!el || !C) return;
  el.hidden = !C.canTasks();
  const c = n ?? C.redCount(), s = el.querySelector('.bell-n') as HTMLElement;
  s.hidden = !c; s.textContent = c > 99 ? '99+' : String(c);
  el.setAttribute('aria-label', c ? `Thông báo: ${s.textContent} cảnh báo` : 'Thông báo');   // tên đọc chứa số đang hiện
}
applyTheme();
/** Thẻ "Giao diện" trong Cài đặt. */
export function uiCardHTML(): string {
  const th = get(LS.theme) || 'light', sh = get(LS.shell) !== '0';
  return `<div class="card"><h3>Giao diện</h3>
    <label class="small">Khung giao diện <select id="uiShell"><option value="1" ${sh ? 'selected' : ''}>Mới – menu bên trái</option><option value="0" ${sh ? '' : 'selected'}>Cũ – thanh tab ngang</option></select></label>
    <label class="small">Màu <select id="uiTheme"><option value="light" ${th === 'light' ? 'selected' : ''}>Sáng</option><option value="dark" ${th === 'dark' ? 'selected' : ''}>Tối</option><option value="auto" ${th === 'auto' ? 'selected' : ''}>Theo thiết bị</option></select></label>
    <div class="ui-warn"><label class="small">Màu quá hạn <input type="color" id="uiCLate" value="${get(LS.late) || '#7c3aed'}"></label>
      <label class="small">Màu sắp đến hạn <input type="color" id="uiCSoon" value="${get(LS.soon) || '#c2410c'}"></label>
      <button class="btn xs ghost" id="uiCReset" type="button">Màu mặc định</button></div>
    <p class="tiny muted">Đỏ luôn dành cho "đã thi công" trên 3D và bảng tiến độ; cảnh báo dùng màu riêng ở trên và luôn kèm chữ. Chỉ áp dụng trên thiết bị này. Đổi khung giao diện thì trang tự tải lại.</p></div>`;
}
document.addEventListener('click', e => {
  if ((e.target as HTMLElement).id !== 'uiCReset') return;
  try { localStorage.removeItem(LS.late); localStorage.removeItem(LS.soon); } catch { /* */ }
  applyWarnColors(); const a = $('#uiCLate') as HTMLInputElement | null, b = $('#uiCSoon') as HTMLInputElement | null; if (a) a.value = '#7c3aed'; if (b) b.value = '#c2410c';
});
document.addEventListener('change', e => {
  const t = e.target as HTMLSelectElement;
  if (t.id === 'uiTheme') { set(LS.theme, t.value); applyTheme(t.value); }
  if (t.id === 'uiShell') { set(LS.shell, t.value); location.reload(); }
  if (t.id === 'uiCLate' || t.id === 'uiCSoon') { set(t.id === 'uiCLate' ? LS.late : LS.soon, t.value); applyWarnColors(); }
});
