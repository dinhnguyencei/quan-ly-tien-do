// ================================================================ BẢNG DỮ LIỆU DÙNG CHUNG (v5.36) – GĐ3
// Bổ sung cho MỌI bảng .grid trong ứng dụng (không sửa mã từng phân hệ):
//   • bấm tiêu đề cột để sắp xếp tăng / giảm / bỏ (nhận số, %, "26/124", ngày dd/mm/yyyy, tiền 1.134.000)
//   • giữ cách sắp xếp khi bảng được vẽ lại (lọc, tìm kiếm, cập nhật dữ liệu)
//   • đếm số dòng đang hiển thị; phím "/" đưa con trỏ vào ô tìm kiếm của trang đang mở
// Bỏ qua bảng có ô gộp (rowspan/colspan) trong thân bảng, bảng < 3 dòng, bảng có data-nosort.
type Dir = 1 | -1;
const STATE = new Map<string, { col: number; dir: Dir }>();
let busy = false;
const keyOf = (t: HTMLTableElement) => {
  const sec = t.closest('section.tab, dialog') as HTMLElement | null;
  const all = sec ? [...sec.querySelectorAll('table.grid')] : [];
  const head = [...t.tHead?.rows[0]?.cells || []].map(c => (c.textContent || '').trim()).join('|');
  return `${sec?.id || 'x'}#${all.indexOf(t)}#${head.slice(0, 80)}`;
};
const sortable = (t: HTMLTableElement) => !!t.tHead && t.tBodies.length === 1 && !t.dataset.nosort && t.tBodies[0].rows.length >= 3 && !t.tBodies[0].querySelector('td[rowspan],td[colspan],th[rowspan]');
/** Giá trị so sánh của một ô: số nếu đọc được, nếu không thì chuỗi. */
export function cellValue(td: Element | undefined): number | string {
  if (!td) return '';
  const inp = td.querySelector('input,select') as HTMLInputElement | null;
  let s = (inp ? (inp.tagName === 'SELECT' ? (inp as any).selectedOptions?.[0]?.textContent : inp.value) : td.textContent) || '';
  s = s.trim();
  if (!s || s === '–' || s === '-') return '';
  let m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/); if (m) return +`${m[3]}${m[2].padStart(2, '0')}${m[1].padStart(2, '0')}`;
  m = s.match(/^(\d{4})-(\d{2})-(\d{2})/); if (m) return +`${m[1]}${m[2]}${m[3]}`;
  if (/^-?\d{1,3}(\.\d{3})+(\s*đ)?$/.test(s)) return +s.replace(/[.\sđ]/g, '');
  m = s.match(/^-?\d+(?:[.,]\d+)?/); if (m && /^[-\d.,\s/%]+$|^[-\d.,]+\s*(%|m|MPa|ngày|người|mẫu)?\b/.test(s)) return +m[0].replace(',', '.');
  return s.toLocaleLowerCase('vi');
}
function apply(t: HTMLTableElement, col: number, dir: Dir) {
  const tb = t.tBodies[0]; const rows = [...tb.rows];
  // giữ thứ tự gốc để "bỏ sắp xếp" và để sắp xếp ổn định
  rows.forEach((r, i) => { if (r.dataset.ord == null) r.dataset.ord = String(i); });
  rows.sort((a, b) => {
    const x = cellValue(a.cells[col]), y = cellValue(b.cells[col]);
    if (x === '' && y !== '') return 1; if (y === '' && x !== '') return -1;
    const c = typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y), 'vi', { numeric: true });
    return c * dir || +a.dataset.ord! - +b.dataset.ord!;
  });
  busy = true; tb.append(...rows); busy = false;
  [...t.tHead!.rows[0].cells].forEach((h, i) => { h.classList.toggle('dt-asc', i === col && dir === 1); h.classList.toggle('dt-desc', i === col && dir === -1); });
}
function unsort(t: HTMLTableElement) {
  const tb = t.tBodies[0]; const rows = [...tb.rows].sort((a, b) => +(a.dataset.ord ?? 0) - +(b.dataset.ord ?? 0));
  busy = true; tb.append(...rows); busy = false;
  t.tHead!.querySelectorAll('th').forEach(h => h.classList.remove('dt-asc', 'dt-desc'));
}
function prep(t: HTMLTableElement) {
  if (!sortable(t)) return;
  t.classList.add('dt');
  [...t.tHead!.rows[0].cells].forEach(h => { if (!h.querySelector('input,select,button') && (h.textContent || '').trim()) { h.classList.add('dt-th'); h.title ||= 'Bấm để sắp xếp'; } });
  const st = STATE.get(keyOf(t)); if (st) apply(t, st.col, st.dir);
  count(t);
}
function count(t: HTMLTableElement) {
  const wrap = t.closest('.tbl-wrap') || t; let f = wrap.nextElementSibling as HTMLElement | null;
  const n = t.tBodies[0]?.rows.length || 0; if (n < 3) return;
  if (!f || !f.classList.contains('dt-count')) { f = document.createElement('div'); f.className = 'dt-count'; wrap.after(f); }
  f.textContent = `${n} dòng` + (STATE.get(keyOf(t)) ? ' · đang sắp xếp – bấm lại tiêu đề cột để đổi chiều / bỏ' : '');
}
export function initDataTables(root: HTMLElement = document.querySelector('main') || document.body) {
  root.addEventListener('click', e => {
    const h = (e.target as HTMLElement).closest('th.dt-th') as HTMLTableCellElement | null; if (!h) return;
    const t = h.closest('table') as HTMLTableElement; if (!t || !sortable(t)) return;
    const k = keyOf(t), col = h.cellIndex, st = STATE.get(k);
    if (st && st.col === col && st.dir === -1) { STATE.delete(k); unsort(t); count(t); return; }
    const dir: Dir = st && st.col === col ? -1 : 1; STATE.set(k, { col, dir }); apply(t, col, dir); count(t);
  });
  let q = 0;
  new MutationObserver(() => { if (busy) return; cancelAnimationFrame(q); q = requestAnimationFrame(() => root.querySelectorAll<HTMLTableElement>('table.grid').forEach(prep)); })
    .observe(root, { childList: true, subtree: true });
  root.querySelectorAll<HTMLTableElement>('table.grid').forEach(prep);
  // phím "/" → ô tìm kiếm của tab đang mở (khi không gõ trong ô nhập)
  document.addEventListener('keydown', e => {
    if (e.key !== '/' || e.ctrlKey || e.metaKey) return;
    const a = document.activeElement as HTMLElement | null; if (a && /INPUT|TEXTAREA|SELECT/.test(a.tagName)) return;
    const s = document.querySelector<HTMLInputElement>('section.tab.on input[type=search]'); if (s) { e.preventDefault(); s.focus(); s.select(); }
  });
}
