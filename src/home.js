// ================================================================ 6.7 – "VIỆC CỦA TÔI HÔM NAY" (hạng mục C)
// Trang chủ theo vai trò: gom việc cần làm từ các nguồn sẵn có, chỉ những nguồn người dùng được xem.
//  · cọc đến hạn / quá hạn siêu âm, PDA, khoan mùn, cọc không đạt (dự án đang mở – ai xem dự án cũng thấy)
//  · phép thử đến hạn nhập kết quả / chờ duyệt / không đạt chưa xử lý (smp.r)
//  · thiết bị sắp hết / quá hạn hiệu chuẩn, đang hỏng (equip.r)
//  · chứng chỉ nhân sự sắp hết / hết hạn (staff.r)
//  · cảnh báo được giao cho tôi (tasks.r; "tôi" = hồ sơ nhân sự chọn 1 lần, lưu trên máy này)
// Không đọc thêm dữ liệu riêng: dùng dữ liệu các trang đã nạp (PTN nạp theo quyền) + tóm tắt công ty (1 lượt đọc).
import { setHTML } from './ui/html';

let E = null;
const H = { proj: null, busy: false, show: 12 };
export function initHome(env) { E = env; }
const esc = s => E.esc(s);
const LS_ME = 'cau-me-staff';
// 6.14 – mỗi người tự bật / tắt loại thông báo (lưu trên thiết bị này) · gửi tóm tắt qua Zalo bằng nút chia sẻ (0 đồng)
const LS_NT = 'cau-notif-off';
const NT = { pile: 'Cọc cần siêu âm / PDA / khoan mùn', flask: 'Phép thử', gauge: 'Thiết bị, hiệu chuẩn', badge: 'Chứng chỉ nhân sự', user: 'Việc được giao cho tôi' };
const ntOff = () => { try { return new Set(JSON.parse(localStorage.getItem(LS_NT) || '[]')); } catch (e) { return new Set(); } };
const myStaff = () => { try { return localStorage.getItem(LS_ME) || ''; } catch (e) { return ''; } };
const LV = { late: ['bad', 'Quá hạn'], soon: ['warn', 'Sắp đến hạn'], due: ['warn', 'Đến hạn'], info: ['info', 'Cần bổ sung'] };
const ICON = {
  pile: '<path d="M12 2v20M8 6h8M8 18h8"/>', flask: '<path d="M9 3h6M10 3v6L4 20h16L14 9V3"/>', gauge: '<circle cx="12" cy="12" r="9"/><path d="M12 12l4-4"/>',
  badge: '<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 8h8M8 12h8M8 16h5"/>', user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 4-6 8-6s8 2 8 6"/>',
  check: '<path d="M4 12l5 5L20 6"/>', send: '<path d="M22 2 11 13"/><path d="M22 2 15 22l-4-9-9-4Z"/>', arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
};
const ic = (k, sz = 16) => `<svg viewBox="0 0 24 24" width="${sz}" height="${sz}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON[k]}</svg>`;

// ---------------------------------------------------------------- gom việc
function collect() {
  const out = [], PT = E.PT(), can = E.can;
  const bw = E.bridgeWarnings();
  for (const w of bw) {
    if (!['sa', 'pda', 'km', 'kd'].includes(w.type)) continue;
    out.push({ src: 'pile', level: w.level === 'late' ? 'late' : 'soon', due: w.due || '', text: w.text, where: `${E.bname(w.bridge)}${w.loc ? ' · ' + w.loc : ''}`, go: { k: 'bridge', id: w.bridge } });
  }
  if (PT) {
    if (can('smp.r')) { PT.samplesEnsure?.(); for (const w of PT.sampleWarnings?.() || []) out.push({ src: 'flask', level: w.level, due: w.due || '', text: w.text, where: 'Phép thử · ' + E.projShort(w.proj), go: { k: 'sample', id: w.id } }); }
    if (can('equip.r')) {
      PT.equipEnsure?.();
      for (const w of PT.equipWarnings?.() || []) out.push({ src: 'gauge', level: w.level, due: w.due || '', text: w.text, where: 'Thiết bị', go: { k: 'equip', id: w.id } });
      // chưa nhập ngày hiệu chuẩn (Tổng quan PTN tính vào "quá hạn") → cần bổ sung hồ sơ
      for (const e of PT.equipData?.().list || []) if (e.tinhTrang !== 'Thanh lý' && PT.calStatus?.(e) === 'unknown')
        out.push({ src: 'gauge', level: 'info', due: '', text: `${e.id} ${e.ten}: chưa nhập ngày hiệu chuẩn`, where: 'Thiết bị · cần bổ sung hồ sơ', go: { k: 'equip', id: e.id } });
    }
    if (can('staff.r')) { PT.staffEnsure?.(); for (const w of PT.staffWarnings?.() || []) out.push({ src: 'badge', level: w.level === 'late' ? 'late' : 'soon', due: w.due || '', text: w.text, where: 'Chứng chỉ nhân sự', go: { k: 'staff', id: w.maNV } }); }
    const me = myStaff();
    if (me && can('tasks.r')) for (const x of PT.collectTasks?.() || []) if (x.state === 'open' && x.rec?.assignee === me)
      out.push({ src: 'user', level: x.level === 'red' ? 'late' : 'soon', due: x.due || '', text: x.title, where: 'Được giao cho tôi · ' + (x.projN || ''), mine: true, go: { k: 'tab', id: 'tasks' } });
  }
  const R = { late: 0, due: 1, soon: 2, info: 3 };
  const off = ntOff();
  return out.filter(x => !off.has(x.src)).sort((a, b) => (b.mine ? 1 : 0) - (a.mine ? 1 : 0) || R[a.level] - R[b.level] || (a.due || '9').localeCompare(b.due || '9'));
}

// ---------------------------------------------------------------- giao diện
export function renderHome() {
  const host = E.$('#tab-home'); if (!host) return;
  const ME = E.ME(), PT = E.PT(), L = collect(), now = new Date();
  const late = L.filter(x => x.level === 'late').length, soon = L.filter(x => x.level === 'soon' || x.level === 'due').length;
  if (!H.proj && !H.busy) { H.busy = true; E.projSummaries().then(x => { H.proj = x; }).catch(() => { H.proj = []; }).finally(() => { H.busy = false; if (E.tab() === 'home') renderHome(); }); }
  const day = now.toLocaleDateString('vi-VN', { weekday: 'long', day: '2-digit', month: '2-digit', year: 'numeric' });
  const roles = E.roleChips();
  const tile = (n, t, cls, sub = '') => `<div class="hm-tile ${cls}"><b>${n}</b><span>${t}</span>${sub ? `<em>${sub}</em>` : ''}</div>`;
  const cnt = k => L.filter(x => x.src === k).length;
  const row = x => `<button class="hm-row hm-${LV[x.level]?.[0] || 'info'}" data-act="hmGo" data-k="${x.go.k}" data-id="${esc(x.go.id)}">
      <span class="hm-ic">${ic(x.src)}</span><span class="hm-t"><b>${esc(x.text)}</b><small>${esc(x.where)}${x.due ? ' · hạn ' + esc(E.fmtDate(x.due)) : ''}</small></span>
      <span class="hm-lv">${LV[x.level]?.[1] || ''}</span></button>`;
  const shown = L.slice(0, H.show);
  // tiến độ các dự án (tóm tắt công ty – 1 lượt đọc)
  const P = (H.proj || []).filter(p => !p.err);
  const projs = !H.proj ? '<p class="muted small">Đang tính tiến độ các dự án…</p>' : P.length ? P.map(p => `<button class="hm-proj ${p.id === E.PID() ? 'cur' : ''}" data-act="hmProj" data-id="${esc(p.id)}">
      <span class="hm-pn">${esc(E.projShort(p.id))}<small>${esc(p.type || '')} · ${p.n || 0} hạng mục${p.warn ? ` · <b class="bad-t">${p.warn} quá hạn</b>` : ''}</small></span>
      <span class="hm-bar"><i style="width:${Math.min(100, Math.max(0, +p.overall || 0)).toFixed(1)}%"></i></span><b class="hm-pc">${(+p.overall || 0).toFixed(1)}%</b></button>`).join('') : '<p class="muted small">Chưa có dự án.</p>';
  // lối tắt theo quyền
  const SC = [['table', 'Nhập tiến độ'], ['tests', 'Thí nghiệm cọc'], ['samples', 'Phép thử'], ['equip', 'Thiết bị'], ['staff', 'Nhân sự'], ['report', 'Báo cáo']]
    .filter(([t]) => E.tabVisible(t));
  // chọn hồ sơ nhân sự của mình (để thấy việc được giao)
  const staff = PT && E.can('staff.r') && E.can('tasks.r') ? (PT.staffData?.().list || []).filter(s => s.trangThai !== 'left').sort((a, b) => a.hoTen.localeCompare(b.hoTen, 'vi')) : [];
  const meSel = staff.length ? `<label class="small muted hm-me">Tôi là <select id="hmMe"><option value="">– chọn hồ sơ nhân sự của bạn –</option>${staff.map(s => `<option value="${esc(s.id)}" ${myStaff() === s.id ? 'selected' : ''}>${esc(s.hoTen)} (${esc(s.id)})</option>`).join('')}</select></label>` : '';
  setHTML(host, `<div class="hm">
    <div class="hm-head"><div><h2>Chào ${esc((ME?.name || ME?.email || '').split(' ').slice(-1)[0] || 'bạn')}</h2><p class="muted">${esc(day.charAt(0).toUpperCase() + day.slice(1))}</p></div>
      <div class="hm-roles">${roles.map(r => `<span class="stag">${esc(r)}</span>`).join('')}</div></div>
    <div class="hm-tiles">${tile(late, 'Quá hạn', late ? 'bad' : 'ok')}${tile(soon, 'Sắp đến hạn (≤ 7 ngày)', soon ? 'warn' : 'ok')}
      ${tile(cnt('pile'), 'Cọc cần siêu âm / PDA / khoan mùn', '', E.projShort(E.PID()))}${PT && E.can('smp.r') ? tile(cnt('flask'), 'Phép thử cần nhập / duyệt', '') : ''}
      ${PT && E.can('equip.r') ? tile(cnt('gauge'), 'Thiết bị cần hiệu chuẩn / sửa', '') : ''}${PT && E.can('staff.r') ? tile(cnt('badge'), 'Chứng chỉ sắp hết hạn', '') : ''}</div>
    <div class="hm-grid">
      <section class="card hm-todo"><div class="hm-h"><h3>Cần làm</h3>${meSel}</div>
        <div class="hm-share">${L.length ? `<button class="btn sm hm-zalo" data-act="hmZalo">${ic('send', 16)} Gửi tóm tắt qua Zalo</button><button class="btn sm ghost" data-act="hmCopy">Sao chép</button>` : ''}
          <details class="hm-nt"><summary class="small">Loại thông báo (${Object.keys(NT).length - [...ntOff()].filter(k => NT[k]).length}/${Object.keys(NT).length})</summary>
          ${Object.entries(NT).map(([k, n]) => `<label class="chk sm"><input type="checkbox" data-nt="${k}" ${ntOff().has(k) ? '' : 'checked'}> ${esc(n)}</label>`).join('')}
          <p class="tiny muted">Chỉ áp dụng trên thiết bị này. Loại bị tắt không hiện trong "Cần làm" và không có trong tin gửi Zalo.</p></details></div>
        ${L.length ? shown.map(row).join('') + (L.length > H.show ? `<button class="btn xs ghost" data-act="hmMore">Xem thêm ${L.length - H.show} việc</button>` : '')
      : `<div class="hm-empty">${ic('check', 28)}<p><b>Không có việc quá hạn hoặc sắp đến hạn.</b><br><span class="muted small">Cọc dự án đang mở${PT ? ', phép thử, thiết bị, chứng chỉ' : ''} đều trong hạn.</span></p></div>`}
        ${!PT && E.ptnRole() !== 'none' ? '<p class="small muted">Đang nạp dữ liệu phòng thí nghiệm…</p>' : ''}</section>
      <aside class="hm-side">
        <section class="card"><h3>Tiến độ các dự án</h3>${projs}</section>
        ${SC.length ? `<section class="card"><h3>Lối tắt</h3><div class="hm-sc">${SC.map(([t, n]) => `<button class="btn ghost sm" data-act="hmTab" data-id="${t}">${n} ${ic('arrow', 14)}</button>`).join('')}</div>
          <p class="tiny muted">Tìm nhanh mọi thứ: <kbd>Ctrl</kbd> + <kbd>K</kbd></p></section>` : ''}
      </aside></div></div>`);
}
// ---------------------------------------------------------------- tóm tắt gửi Zalo
export function zaloText(L, o) {
  const pick = lv => L.filter(x => lv.includes(x.level)), line = x => `• ${x.text}${x.where ? ' – ' + x.where : ''}${x.due ? ' (hạn ' + o.fmtDate(x.due) + ')' : ''}`;
  const parts = [`[Quản lý tiến độ · ${o.org}] Việc cần làm ${o.day}${o.name ? ' – ' + o.name : ''}`], max = 20;
  let n = 0;
  for (const [lv, t] of [[['late'], 'QUÁ HẠN'], [['due', 'soon'], 'SẮP ĐẾN HẠN (≤ 7 ngày)'], [['info'], 'CẦN BỔ SUNG HỒ SƠ']]) {
    const G = pick(lv); if (!G.length) continue;
    parts.push('', `${t} (${G.length}):`);
    for (const x of G) { if (n >= max) break; parts.push(line(x)); n++; }
  }
  if (L.length > n) parts.push('', `… và ${L.length - n} việc khác.`);
  parts.push('', 'Xem chi tiết: ' + o.url);
  return parts.join('\n');
}
function zaloMsg() {
  const ME = E.ME(), now = new Date();
  return zaloText(collect(), { org: 'LAS-XD 58.042', day: now.toLocaleDateString('vi-VN'), name: ME?.name || '', fmtDate: E.fmtDate, url: location.origin + location.pathname + '#/viec-cua-toi' });
}
async function copyText(t) {
  try { await navigator.clipboard.writeText(t); return true; }
  catch (e) { const ta = document.createElement('textarea'); ta.value = t; ta.style.position = 'fixed'; ta.style.opacity = '0'; document.body.appendChild(ta); ta.select(); let ok = false; try { ok = document.execCommand('copy'); } catch (x) { } ta.remove(); return ok; }
}
async function shareZalo() {
  const text = zaloMsg();
  // điện thoại: bảng chia sẻ của máy (chọn Zalo → người / nhóm); máy tính: sao chép rồi mở Zalo Web để dán
  if (navigator.share && matchMedia('(pointer: coarse)').matches) { try { await navigator.share({ title: 'Việc cần làm hôm nay', text }); return; } catch (e) { if (e.name === 'AbortError') return; } }
  const ok = await copyText(text);
  E.toast(ok ? 'Đã sao chép tóm tắt – mở Zalo, chọn người / nhóm rồi dán (Ctrl+V).' : 'Không sao chép được – bấm "Sao chép" rồi thử lại.', 6000);
  if (ok) window.open('https://chat.zalo.me/', '_blank', 'noopener');
}
export function homeClick(a) {
  const act = a.dataset.act, id = a.dataset.id;
  if (act === 'hmZalo') { shareZalo(); return true; }
  if (act === 'hmCopy') { copyText(zaloMsg()).then(ok => E.toast(ok ? 'Đã sao chép tóm tắt.' : 'Không sao chép được.')); return true; }
  if (act === 'hmMore') { H.show += 20; renderHome(); return true; }
  if (act === 'hmTab') { E.setTab(id); return true; }
  if (act === 'hmProj') { if (id !== E.PID()) E.switchProject(id); else E.setTab('summary'); return true; }
  if (act === 'hmGo') { E.go(a.dataset.k, id); return true; }
  return false;
}
export function homeChange(t) {
  if (t.dataset?.nt) { const s = ntOff(); if (t.checked) s.delete(t.dataset.nt); else s.add(t.dataset.nt); try { localStorage.setItem(LS_NT, JSON.stringify([...s])); } catch (e) { } const op = !!E.$('.hm-nt')?.open; renderHome(); if (op) E.$('.hm-nt')?.setAttribute('open', ''); return true; }
  if (t.id !== 'hmMe') return false;
  try { localStorage.setItem(LS_ME, t.value); } catch (e) { }
  renderHome(); return true;
}
export const homeReset = () => { H.proj = null; };
