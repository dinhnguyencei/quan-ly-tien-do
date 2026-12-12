// ================================================================ 6.8 – TRỢ GIÚP THEO VAI TRÒ, TOUR LẦN ĐẦU, THUẬT NGỮ (hạng mục C)
import { setHTML } from './ui/html';

let E = null;
export function initHelp(env) { E = env; }
const esc = s => E.esc(s);
const TOUR_KEY = 'cau-tour-v1';

// thuật ngữ – dùng cho bảng trong trợ giúp và chú thích khi rê chuột lên tiêu đề cột (termTips)
export const TERMS = {
  'Siêu âm': 'Siêu âm truyền qua (CSL) kiểm tra độ đồng nhất bê tông cọc khoan nhồi qua các ống đặt sẵn; mỗi cặp ống là một mặt cắt.',
  'Mặt cắt': 'Một cặp ống siêu âm trong cọc. Cọc 3 ống có 3 mặt cắt, 4 ống có 6 mặt cắt.',
  'PDA': 'Thử động biến dạng lớn (Pile Driving Analyzer) – xác định sức chịu tải cọc bằng búa thả và đầu đo.',
  'Khoan mùn': 'Khoan lõi tại mũi cọc để kiểm tra lớp mùn (cặn lắng) giữa bê tông và đất nền.',
  'Bệ': 'Bệ cọc (bệ móng) liên kết đầu các cọc của một mố / trụ.',
  'Thân trụ': 'Phần thân mố / trụ trên bệ, đổ bê tông theo đốt (đốt 1 ở dưới).',
  'Xà mũ': 'Dầm ngang đỉnh trụ đỡ gối cầu và dầm chủ.',
  'Đúc dầm': 'Đúc dầm tại bãi đúc. Dầm đã đúc chưa lắp hiện màu cam ở bãi đúc.',
  'Lắp dầm': 'Cẩu lắp dầm đã đúc lên nhịp.',
  'Bản mặt cầu': 'Bản bê tông trên dầm chủ, đổ theo nhịp.',
  'Lý trình': 'Vị trí dọc tuyến, ghi Km + mét (VD: Km43+834,54).',
  'Hiệu chuẩn': 'So sánh thiết bị đo với chuẩn để xác định sai số; hết hạn thì kết quả đo không được dùng.',
  'Kiểm định': 'Kiểm tra theo quy định bắt buộc của nhà nước (thiết bị đo, thiết bị nâng…).',
  'Phép thử': 'Một lần thí nghiệm một chỉ tiêu trên mẫu (VD: cường độ nén mẫu bê tông 28 ngày).',
  'Block': 'Đoạn vỏ hầm đổ bê tông một lần (thường 9–12 m).',
  'Phun bê tông': 'Lớp bê tông phun gia cố vách hầm ngay sau khi đào.',
  'Lớp phòng nước': 'Màng chống thấm giữa lớp phun và vỏ hầm bê tông.',
  'K95': 'Lớp đắp nền đường đầm chặt đạt hệ số K ≥ 0,95.',
  'K98': 'Lớp đắp trên cùng nền đường, đầm chặt K ≥ 0,98.',
  'CPĐD': 'Cấp phối đá dăm – lớp móng mặt đường.',
  'TVGS': 'Tư vấn giám sát.',
};
const TERM_KEYS = Object.keys(TERMS).sort((a, b) => b.length - a.length);
// gắn chú thích cho tiêu đề cột trùng thuật ngữ (chỉ khi chưa có title) – gọi sau mỗi lần vẽ trang
export function termTips(root) {
  if (!root) return;
  for (const th of root.querySelectorAll('th:not([title]), .kpi span:not([title])')) {
    const t = th.textContent.trim(); if (!t || t.length > 40) continue;
    const k = TERM_KEYS.find(x => t.toLowerCase().startsWith(x.toLowerCase()) || t.toLowerCase() === x.toLowerCase());
    if (k) { th.title = `${k}: ${TERMS[k]}`; th.classList.add('has-term'); }
  }
}

// ---------------------------------------------------------------- trợ giúp theo vai trò
function roleSections() {
  const R = E.roles(), out = [];
  const sec = (title, items) => out.push(`<section class="hp-sec"><h4>${title}</h4><ol>${items.map(x => `<li>${x}</li>`).join('')}</ol></section>`);
  if (R.edit) sec('Nhập tiến độ (cầu, hầm, đường)', [
    'Menu <b>Dự án → Nhập tiến độ</b>; chọn cầu / ống hầm / đoạn đường ở ô trên thanh đầu.',
    'Mỗi dòng chọn <b>Đã thi công</b> và <b>ngày thi công</b>; nhiều dòng cùng ngày: tích ô đầu dòng → chọn ngày → <b>✔ Đã thi công</b>.',
    'Trên <b>Mô hình 3D</b>: chạm cấu kiện → <b>✔ Đã thi công ngày …</b>. Màu đỏ = đã thi công.',
    'Nhập sai: nút <b>↶ Hoàn tác</b> trên thanh đầu, hoặc sửa lại dòng đó. Mọi thay đổi ghi vào Nhật ký.',
    'Mất mạng vẫn nhập được: số liệu lưu tạm trong máy và tự gửi khi có mạng (chấm xanh cạnh chuông = đã đồng bộ).']);
  if (R.pm) sec('Phụ trách dự án', [
    '<b>Cài đặt → Thành viên dự án</b>: mời Nhập liệu hiện trường (tích công trình được nhập) hoặc Chỉ xem bằng email Google.',
    'Sửa thông tin dự án, cấu hình cầu / hầm (cọc, nhịp, đốt thân…) ở Cài đặt.',
    'Không xóa được dự án / công trình và không sao lưu – khôi phục (việc của Quản trị).']);
  if (R.ptn) sec('Phòng thí nghiệm', [
    '<b>Phép thử</b>: nhận mẫu → nhập kết quả theo tuổi mẫu → <b>Gửi kiểm tra</b> → người khác <b>Kiểm tra</b> → Trưởng PTN <b>Duyệt – phát hành</b> (người duyệt phải khác người nhập kết quả; trả lại phải ghi lý do).',
    '<b>Thiết bị</b>: theo dõi hạn hiệu chuẩn / kiểm định, điều chuyển giữa trạm (tích nhiều thiết bị → Điều chuyển), in mã QR.',
    '<b>Nhân sự</b>: chứng chỉ và hạn chứng chỉ, điều động (kéo thẻ ở chế độ Bảng phân công).',
    'Cảnh báo đến hạn tự hiện ở <b>Việc của tôi hôm nay</b> và chuông trên thanh đầu.']);
  if (R.bgd) sec('Ban giám đốc', ['Xem mọi dự án và dữ liệu phòng thí nghiệm (kể cả thanh toán); không sửa được số liệu.', '<b>Báo cáo → 🗂 Các dự án</b>: báo cáo nhiều dự án, lọc / tổng hợp theo trạm, xuất Excel / in.']);
  if (R.admin) sec('Quản trị', [
    '<b>Cài đặt → Tạo dự án mới</b>: từ mẫu, nhân bản hoặc file Excel; trạng thái dự án (Lưu trữ = chỉ đọc).',
    '<b>Người dùng và phân quyền</b>: duyệt người đăng ký, vai trò, Ban giám đốc, vai trò phòng thí nghiệm.',
    '<b>Cài đặt → Hạn mức sử dụng Firestore</b>: lượt đọc / ghi cả hệ thống hôm nay, lỗi trình duyệt; <b>Sao lưu máy chủ</b> / khôi phục.',
    '<b>Cài đặt → Khóa kỳ</b>: khóa tháng đã nghiệm thu thanh toán (mẫu, thanh toán của tháng đó không sửa được); mở khóa phải ghi lý do.',
    '<b>Quản trị → Nhật ký thay đổi</b>: lọc theo ngày, dự án, nguồn PTN; xem trước / sau; sao lưu rồi dọn nhật ký cũ hơn 12 tháng.']);
  if (!out.length) sec('Xem số liệu', ['Tài khoản của bạn chỉ xem. Muốn nhập số liệu, nhờ Phụ trách dự án hoặc Quản trị cấp quyền.']);
  return out.join('');
}
export function openHelp() {
  const dlg = E.$('#dlgHelp');
  setHTML(dlg, `<div class="dlg-h"><h3>Trợ giúp</h3><button class="btn ghost sm" data-close>✕</button></div>
  <div class="help hp">
    <p class="small muted">Vai trò của bạn: ${E.roleChips().map(r => `<span class="stag">${esc(r)}</span>`).join(' ')}</p>
    ${roleSections()}
    <section class="hp-sec"><h4>Dùng chung</h4><ul>
      <li><b>Việc của tôi hôm nay</b> (trang đầu): việc quá hạn, sắp đến hạn theo quyền của bạn.</li>
      <li><b>Tìm nhanh</b>: <kbd>Ctrl</kbd> + <kbd>K</kbd> hoặc nút kính lúp – trang, dự án, cầu, cọc, thiết bị, nhân sự, phép thử (gõ không dấu được).</li>
      <li><b>Gửi link</b>: địa chỉ trên thanh trình duyệt mở đúng dự án, trang, cầu và ngày đang xem; nút Quay lại của trình duyệt dùng được.</li>
      <li><b>Xem đến ngày</b>: xem số liệu tại một ngày trong quá khứ (dải cam ở đầu trang nhắc đang xem ngày cũ).</li>
      <li>Bảng dữ liệu: bấm tiêu đề cột để sắp xếp, ô dưới tiêu đề để lọc, nút <b>Cột</b> chọn cột hiện, <b>⬇ Excel</b> xuất phần đang lọc.</li>
      <li>Menu bên: bấm tên nhóm để thu gọn. Giao diện tối, màu cảnh báo: Cài đặt → Giao diện.</li></ul>
      <button class="btn sm ghost" data-act="tourStart">▶ Xem lại hướng dẫn từng bước</button></section>
    <section class="hp-sec"><h4>Thuật ngữ</h4><dl class="hp-terms">${Object.entries(TERMS).map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('')}</dl></section>
  </div>`);
  dlg.querySelector('[data-close]').onclick = () => dlg.close();
  dlg.showModal();
}

// ---------------------------------------------------------------- tour lần đầu
function steps() {
  const R = E.roles();
  return [
    { sel: '#tabs button[data-tab=home]', t: 'Việc của tôi hôm nay', d: 'Trang đầu: việc quá hạn, sắp đến hạn và tiến độ các dự án – theo đúng quyền của bạn.' },
    { sel: '#grpProj', t: 'Menu theo nhóm', d: 'Dự án · Phòng thí nghiệm · Báo cáo · Quản trị. Bấm tên nhóm để thu gọn / mở.' },
    { sel: '#projSel', t: 'Chọn dự án và hạng mục', d: 'Đổi dự án, cầu / ống hầm / đoạn đường ở đây. Dự án yêu thích (★ ở Cài đặt) lên đầu.' },
    R.edit ? { sel: '#tabs button[data-tab=table]', t: 'Nhập tiến độ', d: 'Chọn trạng thái và ngày thi công từng cấu kiện; nhiều dòng một lúc bằng ô tích đầu dòng.' } : null,
    { sel: '#findBtn', t: 'Tìm nhanh (Ctrl + K)', d: 'Tìm trang, dự án, cầu, cọc, thiết bị, nhân sự… gõ không dấu cũng được.' },
    { sel: '#bellBtn', t: 'Cảnh báo', d: 'Số cảnh báo quá hạn / đến hạn trong 7 ngày. Bấm để mở Công việc và cảnh báo.' },
    { sel: '#avatarBtn', t: 'Tài khoản và trợ giúp', d: 'Đăng xuất, mã QR mở ứng dụng trên điện thoại, Trợ giúp (xem lại hướng dẫn này).' },
  ].filter(Boolean);
}
let TS = null;
export function maybeTour() { try { if (localStorage.getItem(TOUR_KEY)) return; } catch (e) { return; } setTimeout(() => startTour(), 1200); }
export function startTour() {
  E.$('#dlgHelp')?.open && E.$('#dlgHelp').close();
  const L = steps().filter(s => { const el = E.$(s.sel); return el && el.offsetParent !== null && el.getBoundingClientRect().width > 0; });
  if (!L.length) return;
  TS = { L, i: 0 };
  let ov = E.$('#tourOv'); if (!ov) { ov = document.createElement('div'); ov.id = 'tourOv'; ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-modal', 'true'); ov.setAttribute('aria-label', 'Hướng dẫn từng bước'); document.body.append(ov); }
  ov.onclick = e => { const b = e.target.closest('[data-tour]'); if (!b) return; const k = b.dataset.tour; if (k === 'next') go(TS.i + 1); else if (k === 'prev') go(TS.i - 1); else end(); };
  document.addEventListener('keydown', key);
  go(0);
}
function key(e) { if (!TS) return; if (e.key === 'Escape') end(); else if (e.key === 'ArrowRight' || e.key === 'Enter') { e.preventDefault(); go(TS.i + 1); } else if (e.key === 'ArrowLeft') go(TS.i - 1); }
function go(i) {
  if (!TS) return; if (i >= TS.L.length) { end(); return; } if (i < 0) i = 0;
  TS.i = i; const s = TS.L[i], el = E.$(s.sel), ov = E.$('#tourOv'); if (!el || !ov) { end(); return; }
  el.scrollIntoView({ block: 'nearest' });
  const r = el.getBoundingClientRect(), pad = 6, W = innerWidth, H = innerHeight;
  const box = { x: Math.max(4, r.left - pad), y: Math.max(4, r.top - pad), w: Math.min(W - 8, r.width + pad * 2), h: r.height + pad * 2 };
  const below = box.y + box.h + 200 < H, left = Math.min(Math.max(12, box.x), W - 332);
  setHTML(ov, `<div class="tour-hole" style="left:${box.x}px;top:${box.y}px;width:${box.w}px;height:${box.h}px"></div>
    <div class="tour-pop" style="left:${left}px;${below ? `top:${box.y + box.h + 10}px` : `top:${Math.max(12, box.y - 190)}px`}">
      <div class="small muted">Bước ${i + 1} / ${TS.L.length}</div><h4>${esc(s.t)}</h4><p>${esc(s.d)}</p>
      <div class="btns"><button class="btn xs ghost" data-tour="end">Bỏ qua</button><span class="grow"></span>${i ? '<button class="btn xs ghost" data-tour="prev">◀</button>' : ''}<button class="btn xs" data-tour="next">${i === TS.L.length - 1 ? 'Xong' : 'Tiếp ▶'}</button></div></div>`);
  ov.querySelector('[data-tour=next]')?.focus();
}
function end() {
  TS = null; E.$('#tourOv')?.remove(); document.removeEventListener('keydown', key);
  try { localStorage.setItem(TOUR_KEY, new Date().toISOString()); } catch (e) { }
}
