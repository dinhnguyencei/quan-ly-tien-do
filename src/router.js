// ================================================================ 6.6 – ĐỊA CHỈ RIÊNG CHO MỖI TRANG (hạng mục C)
// #/du-an/{dự án}/{trang}[/{hạng mục}][?ngay=YYYY-MM-DD]   – trang theo dự án (tổng quan, tiến độ, 3D, thí nghiệm cọc…)
// #/ptn/{trang}                                           – phòng thí nghiệm
// #/quan-tri/{trang} · #/bao-cao                          – quản trị, báo cáo
// ?ngay= chỉ có khi đang xem ngày cũ (gửi link là người nhận xem đúng ngày đó).
export const SLUG = {
  home: 'viec-cua-toi', summary: 'tong-quan', overview: 'tong-quan-cau', tover: 'tong-quan-ham', model: '3d', t3d: '3d-ham', route: '3d-tuyen',
  table: 'tien-do', tinput: 'tien-do-ham', quick: 'nhap-nhanh', tests: 'thi-nghiem-coc', tasks: 'cong-viec', yard: 'bai-duc-dam', daily: 'thi-nghiem-hang-ngay',
  ctpay: 'thanh-toan-nha-thau',
  ptnhome: 'tong-quan', staff: 'nhan-su', equip: 'thiet-bi', catalog: 'danh-muc-phep-thu', samples: 'phep-thu', pay: 'thanh-toan',
  report: 'bao-cao', company: 'cong-ty', users: 'nguoi-dung', logs: 'nhat-ky', settings: 'cai-dat',
};
const PTN = new Set(['ptnhome', 'staff', 'equip', 'catalog', 'samples', 'pay']);
const ADM = new Set(['users', 'logs', 'settings']);
// trang gắn với một hạng mục (cầu / ống hầm / đoạn đường) đang chọn
export const ITEM_TABS = new Set(['overview', 'model', 'table', 'tests', 'tover', 't3d', 'tinput', 'yard', 'quick']);
const PROJ_TABS = Object.keys(SLUG).filter(t => !PTN.has(t) && !ADM.has(t) && t !== 'report' && t !== 'company' && t !== 'home');
const rev = (L) => Object.fromEntries(L.map(t => [SLUG[t], t]));
const BY_PROJ = rev(PROJ_TABS), BY_PTN = rev([...PTN]), BY_ADM = rev([...ADM]);
const enc = s => encodeURIComponent(String(s));
const dec = s => { try { return decodeURIComponent(s); } catch (e) { return s; } };
const ISO = /^\d{4}-\d{2}-\d{2}$/;

export function buildHash({ pid, tab, item, d } = {}) {
  let h;
  if (PTN.has(tab)) h = `#/ptn/${SLUG[tab]}`;
  else if (ADM.has(tab)) h = `#/quan-tri/${SLUG[tab]}`;
  else if (tab === 'report') h = '#/bao-cao';
  else if (tab === 'company') h = '#/bao-cao/cong-ty';
  else if (tab === 'home') h = '#/viec-cua-toi';
  else h = `#/du-an/${enc(pid || 'main')}/${SLUG[tab] || SLUG.summary}` + (ITEM_TABS.has(tab) && item ? '/' + enc(item) : '');
  return d && ISO.test(d) ? `${h}?ngay=${d}` : h;
}

// trả về { pid?, tab?, item?, d? } – thiếu / sai thì bỏ phần đó (không ném lỗi)
export function parseHash(h) {
  const out = {};
  if (!h || !h.startsWith('#/')) return out;
  const [path, qs] = h.slice(2).split('?');
  const seg = path.split('/').filter(Boolean).map(dec);
  if (qs) { const u = new URLSearchParams(qs), d = u.get('ngay'), m = u.get('ma'); if (d && ISO.test(d)) out.d = d; if (m) out.code = m.slice(0, 60); }
  if (seg[0] === 'du-an') {
    if (seg[1]) out.pid = seg[1];
    if (seg[2] && BY_PROJ[seg[2]]) out.tab = BY_PROJ[seg[2]];
    if (seg[3] && out.tab && ITEM_TABS.has(out.tab)) out.item = seg[3];
  } else if (seg[0] === 'ptn') { out.tab = BY_PTN[seg[1] || 'tong-quan']; }
  else if (seg[0] === 'quan-tri') { if (BY_ADM[seg[1]]) out.tab = BY_ADM[seg[1]]; }
  else if (seg[0] === 'bao-cao') out.tab = seg[1] === 'cong-ty' ? 'company' : 'report';
  else if (seg[0] === 'viec-cua-toi') out.tab = 'home';
  return out;
}
