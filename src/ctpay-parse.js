// v5.46 – Đọc bảng thanh toán của nhà thầu (không theo một mẫu cố định) và dựng cây hạng mục.
// Hàm thuần, không đụng giao diện – kiểm thử được bằng Node.

export const norm = s => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D')
  .toLowerCase().replace(/[\r\n\t]+/g, ' ').replace(/\s+/g, ' ').trim();
const str = v => String(v ?? '').replace(/\s+/g, ' ').trim();
// số kiểu Việt Nam "1.234,5" và kiểu Anh "1,234.5"; ô trống / chữ → null
export function num(v) {
  if (typeof v === 'number') return isFinite(v) ? v : null;
  let t = str(v).replace(/\s/g, ''); if (!t || t === '-' || t === '–') return null;
  let neg = false; if (/^\(.*\)$/.test(t)) { neg = true; t = t.slice(1, -1); }
  t = t.replace(/[đd₫%]$/i, '');
  if (/^-?\d{1,3}(\.\d{3})+(,\d+)?$/.test(t)) t = t.replace(/\./g, '').replace(',', '.');
  else if (/^-?\d{1,3}(,\d{3})+(\.\d+)?$/.test(t)) t = t.replace(/,/g, '');
  else if (/^-?\d+,\d+$/.test(t)) t = t.replace(',', '.');
  if (!/^-?\d+(\.\d+)?(e-?\d+)?$/i.test(t)) return null;
  return neg ? -t : +t;
}

// ---------------------------------------------------------------- nhận dạng cột
const RX = {
  stt: /^(stt|tt|so tt|so thu tu|thu tu|s\.?tt)$/,
  code: /^(ma hieu|ma so|ma cv|ma cong viec|ma hieu don gia|ma dg|ma hieu dm|ma)$/,
  name: /(noi dung|hang muc|ten cong viec|cong viec|dien giai|danh muc|ten cong tac|cong tac|ten vat tu|^ten\b)/,
  dvt: /(^dvt$|don vi tinh|^don vi$|^d\.v\.t)/,
  dg: /don gia/,
  qty: /(khoi luong|\bkl\b|so luong)/,
  money: /(thanh tien|gia tri|so tien|\btien\b|\bgt\b)/,
  note: /(ghi chu|^%|ty le|phan tram|con lai|chenh lech|tang giam|vuot)/,
};
const PER = [
  ['tr', /(ky truoc|dot truoc|lan truoc|den ky truoc|den dot truoc|da thanh toan truoc|da nghiem thu truoc)/],
  ['lk', /(luy ke|den nay|cong don|den ky nay|den dot nay|tong da)/],
  ['ky', /(ky nay|dot nay|lan nay|trong ky|trong dot|thuc hien ky|de nghi thanh toan|de nghi tt|nghiem thu ky)/],
  ['hd', /(hop dong|\bhd\b|thiet ke|du toan|phe duyet|theo hs|ho so)/],
];
function classify(label) {
  const L = norm(label);
  if (!L) return null;
  if (RX.stt.test(L)) return 'stt';
  if (RX.code.test(L)) return 'code';
  if (RX.dvt.test(L)) return 'dvt';
  if (RX.dg.test(L)) return 'dg';
  // nhãn ghép "Khối lượng | Hợp đồng"; lấy phần cuối cho kỳ, phần đầu cho loại
  if (RX.note.test(L.split('|').pop().trim()) && !/luy ke|ky nay|dot nay/.test(L.split('|').pop())) return 'note';
  const kind = RX.money.test(L) ? 't' : RX.qty.test(L) ? 'q' : null;
  if (!kind) return RX.name.test(L) ? 'name' : null;
  const p = (PER.find(([, r]) => r.test(L)) || [])[0] || '';
  return kind + ':' + p;
}

const hdrCellScore = v => { const c = classify(v); return c && c !== 'note' ? 1 : 0; };
function findHeader(rows) {
  let best = -1, bs = 0;
  for (let r = 0; r < Math.min(rows.length, 45); r++) {
    const row = rows[r] || [];
    const s = row.reduce((a, v) => a + (typeof v === 'string' ? hdrCellScore(v) : 0), 0);
    const hasName = row.some(v => typeof v === 'string' && classify(v) === 'name');
    const sc = s + (hasName ? 2 : 0);
    if (sc > bs) { bs = sc; best = r; }
  }
  return bs >= 3 ? best : -1;
}
const isNumbering = row => { const c = (row || []).filter(v => str(v) !== ''); return c.length >= 3 && c.filter(v => /^\(?\d{1,2}\)?$|^\(?\d+\s*[=+x*\-]\s*\d+.*\)?$/.test(str(v))).length >= c.length * 0.7; };

export function detectColumns(rows) {
  const h = findHeader(rows); if (h < 0) return null;
  // khối tiêu đề: dòng h và tối đa 3 dòng dưới còn là chữ (ô gộp nhiều tầng)
  let end = h;
  for (let r = h + 1; r <= h + 3 && r < rows.length; r++) {
    const row = rows[r] || [], cells = row.filter(v => str(v) !== '');
    if (!cells.length || isNumbering(row)) break;
    if (cells.some(v => typeof v === 'number')) break;
    if (cells.filter(v => classify(v) || PER.some(([, x]) => x.test(norm(v)))).length >= Math.max(1, cells.length * 0.5)) end = r; else break;
  }
  const width = Math.max(...rows.slice(h, end + 1).map(r => (r || []).length), 0);
  // nhãn cột = nối các tầng; tầng trên điền tiếp sang phải (ô gộp ngang chỉ lưu ở ô đầu)
  const parts = Array.from({ length: width }, () => []);
  for (let r = h; r <= end; r++) {
    const row = rows[r] || []; let carry = '';
    for (let c = 0; c < width; c++) {
      const v = str(row[c]);
      if (v) { parts[c].push(v); carry = r < end ? v : ''; }
      else if (carry && r < end) {
        // chỉ điền sang phải khi ô cùng cột ở tầng dưới có nội dung (cột thuộc nhóm)
        const below = rows.slice(r + 1, end + 1).some(x => str((x || [])[c]));
        if (below) parts[c].push(carry); else carry = '';
      }
    }
  }
  const cols = {}, labels = parts.map(p => p.join(' | '));
  labels.forEach((L, c) => {
    if (!L) return;
    let k = classify(L);
    if (!k) for (const p of parts[c]) { k = classify(p); if (k) break; }
    if (!k || k === 'note') return;
    if (k === 'q:' || k === 't:') k += '?';
    if (!(k in cols)) cols[k] = c;
  });
  // cột chưa rõ kỳ: nếu chỉ có 1 cột KL / tiền thì coi là kỳ này; nếu đã có kỳ này thì coi là hợp đồng
  for (const t of ['q', 't']) {
    if (cols[t + ':?'] == null) continue;
    const c = cols[t + ':?']; delete cols[t + ':?'];
    const slot = cols[t + ':ky'] == null ? 'ky' : cols[t + ':hd'] == null ? 'hd' : null;
    if (slot) cols[t + ':' + slot] = c;
  }
  if (cols.name == null) {   // không thấy cột nội dung: lấy cột chữ dài nhất trong dữ liệu
    let bc = -1, bl = 0; for (let c = 0; c < width; c++) { const l = rows.slice(end + 1, end + 60).reduce((a, r) => a + (typeof (r || [])[c] === 'string' ? str(r[c]).length : 0), 0); if (l > bl) { bl = l; bc = c; } }
    if (bc >= 0) cols.name = bc;
  }
  let start = end + 1; while (start < rows.length && (isNumbering(rows[start]) || !(rows[start] || []).some(v => str(v) !== ''))) start++;
  const score = Object.keys(cols).filter(k => /^[qt]:/.test(k)).length;
  return { header: h, headerEnd: end, start, cols, labels, score };
}

// ---------------------------------------------------------------- cấp của STT
const ROMAN = /^(?=[ivxlc]+$)c{0,3}(xc|xl|l?x{0,3})(ix|iv|v?i{0,3})$/i;
export function sttStyle(code, prevUpper) {
  let t = str(code).replace(/[.:)]+$/, '').replace(/^\(/, '');
  if (!t) return null;
  if (/^[-–—+*•·>]$/.test(t)) return 'B' + t.replace(/[–—]/, '-');
  if (/^(phan|muc|hang muc|chuong)\s+/i.test(norm(t))) return 'H' + norm(t).split(' ')[0];
  if (/^\d+$/.test(t)) return /^\(/.test(str(code)) || /\)$/.test(str(code)) ? 'P' : 'N1';
  if (/^\d+(\.\d+)+$/.test(t)) return 'N' + t.split('.').length;
  if (/^[A-Z]$/.test(t) && !(ROMAN.test(t) && !(prevUpper && prevUpper.charCodeAt(0) + 1 === t.charCodeAt(0)))) return 'U';
  if (ROMAN.test(t) && t === t.toUpperCase()) return 'R';
  if (/^[a-zđ]$/.test(t)) return 'L';
  if (/^[A-Z]\d*(\.\d+)+$/.test(t)) return 'M' + t.split('.').length;   // A.1, A.1.2
  return 'X';    // mã định mức, mã cấu kiện… → dòng chi tiết
}
const SUM_RX = /^(tong cong|tong so|cong\b|tong\b|tong gia tri|gia tri (de nghi|sau|truoc|con)|thue|vat|lam tron|bang chu|so tien bang chu|cong (ky|dot|luy ke|truoc thue|sau thue))/;
const STOP_RX = /^(dai dien|nguoi lap|ky ten|xac nhan|ky, ghi ro|tu van giam sat|chu dau tu|ban quan ly|nha thau|giam doc|ke toan|can bo)\b/;
const GROUP_RX = /^(mo|tru|nhip|ket cau|phan|hang muc|cau|duong|ham|goi|dam|ban mat|lan can|khe co gian|be|than|xa mu|coc|don nguyen|dau cau|vuot|cong|tuong|mong)\b/;
const isCaps = s => { const l = s.replace(/[^A-Za-zÀ-ỹĐđ]/g, ''); return l.length >= 4 && l === l.toUpperCase() && l !== l.toLowerCase(); };

// rows: mảng 2 chiều của 1 sheet. Trả { meta, cols, items[], total }
export function parseSheet(rows, opt = {}) {
  const det = opt.cols ? { ...detectColumns(rows), cols: opt.cols } : detectColumns(rows);
  if (!det) return { error: 'Không tìm thấy dòng tiêu đề (cần có cột Nội dung / Hạng mục và cột Khối lượng hoặc Thành tiền).' };
  const C = det.cols, g = (r, k) => C[k] == null ? null : r[C[k]];
  const items = []; let total = null, stack = [], lastUpper = null, seen = false;
  for (let r = opt.start ?? det.start; r < rows.length; r++) {
    const row = rows[r] || [];
    const name = str(g(row, 'name')), code = str(g(row, 'stt'));
    const v = {
      hd: num(g(row, 'q:hd')), tr: num(g(row, 'q:tr')), ky: num(g(row, 'q:ky')), lk: num(g(row, 'q:lk')), dg: num(g(row, 'dg')),
      thd: num(g(row, 't:hd')), ttr: num(g(row, 't:tr')), tky: num(g(row, 't:ky')), tlk: num(g(row, 't:lk')),
    };
    const hasNum = Object.values(v).some(x => x != null && x !== 0);
    const N = norm(name);
    if (!name && !code) continue;
    if (!name) { if (!hasNum) continue; }
    if (seen && STOP_RX.test(N) && !hasNum) break;
    if (SUM_RX.test(N) && (!code || /^[-–]?$/.test(code))) {
      if (!total && /^(tong cong|tong so|cong\b|tong gia tri|cong (ky|dot|luy ke|truoc thue))/.test(N)) total = { name, ...v };
      continue;
    }
    // cấp
    let st = sttStyle(code, lastUpper), lv;
    if (!st && !hasNum && (isCaps(name) || GROUP_RX.test(N))) st = 'G' + (isCaps(name) ? 'c' : 'k');
    if (st && st !== 'X') {
      const i = stack.indexOf(st);
      if (i >= 0) stack = stack.slice(0, i + 1); else stack.push(st);
      lv = stack.length - 1;
      if (st === 'U') lastUpper = str(code).replace(/[.:)]+$/, '');
    } else lv = stack.length;
    // giá trị suy ra
    // lũy kế = kỳ trước + kỳ này (chỉ khi bảng có cột kỳ trước; bảng chỉ có "kỳ này" thì không tự coi là lũy kế)
    if (v.lk == null && C['q:tr'] != null && C['q:lk'] == null) v.lk = (v.tr || 0) + (v.ky || 0);
    if (v.tlk == null && C['t:tr'] != null && C['t:lk'] == null) v.tlk = (v.ttr || 0) + (v.tky || 0);
    if (v.dg != null) {
      if (v.tky == null && v.ky != null) v.tky = Math.round(v.ky * v.dg);
      if (v.tlk == null && v.lk != null && (C['q:lk'] != null || C['q:tr'] != null)) v.tlk = Math.round(v.lk * v.dg);
      if (v.thd == null && v.hd != null) v.thd = Math.round(v.hd * v.dg);
    }
    const it = { c: code, n: name || '(không tên)', u: str(g(row, 'dvt')), lv, r: r + 1 };
    for (const [k, x] of Object.entries(v)) if (x != null) it[k] = x;
    items.push(it); seen = true;
  }
  const { mode, check } = reconcile(items, total);
  return { mode, check, cols: C, labels: det.labels, header: det.header + 1, start: (opt.start ?? det.start) + 1, items, total, score: det.score };
}

// dòng con dưới dòng có giá trị: là chi tiết (đã gồm trong dòng cha – 'own') hay cộng thêm ('add')?
// đối chiếu với dòng Tổng cộng của file; không có tổng thì coi là chi tiết
export function reconcile(items, total) {
  let mode = 'own', check = null;
  const key = total && total.tlk != null ? 'tlk' : total && total.tky != null ? 'tky' : null;
  if (key) {
    const all = items.reduce((a, it) => a + (it[key] || 0), 0);
    let own = 0; const anc = [];
    for (const it of items) { anc.length = it.lv; if (!anc.some(Boolean)) own += it[key] || 0; anc[it.lv] = it[key] != null && it[key] !== 0; }
    const T = total[key], ok = x => Math.abs(x - T) <= Math.max(1000, Math.abs(T) * 0.002);
    if (ok(all) && !ok(own)) mode = 'add';
    check = { key, file: T, own, all, match: ok(mode === 'add' ? all : own) };
  }
  return { mode, check };
}

// chọn sheet có nhiều dòng dữ liệu nhất
export function parseWorkbook(wb) {
  const res = [];
  for (const [sheet, rows] of Object.entries(wb)) {
    const p = parseSheet(rows); if (p.error) continue;
    res.push({ sheet, ...p, meta: detectMeta(rows, p.header - 1) });
  }
  res.sort((a, b) => (b.score > 0) - (a.score > 0) || b.items.length - a.items.length);
  return res;
}

// ---------------------------------------------------------------- thông tin chung trên đầu bảng / tên file
export const KM_RX = /km\s*(\d+)\s*\+\s*(\d+(?:[.,]\d+)?)/i;
export function detectMeta(rows, headerRow, fileName = '') {
  const text = [fileName, ...rows.slice(0, Math.max(0, headerRow)).map(r => (r || []).map(str).filter(Boolean).join(' '))].join(' \n ');
  const m = {}, km = text.match(KM_RX); if (km) m.km = `Km${km[1]}+${km[2].replace(',', '.')}`;
  const dot = norm(text).match(/(?:dot|lan|ky)\s*(?:thanh toan|nghiem thu|so)?\s*(?:so|thu)?\s*[:.]?\s*(\d{1,3})\b/); if (dot) m.dot = +dot[1];
  const d = text.match(/(\d{1,2})[\/.-](\d{1,2})[\/.-](20\d{2})/); if (d) m.ngay = `${d[3]}-${d[2].padStart(2, '0')}-${d[1].padStart(2, '0')}`;
  const nt = rows.slice(0, Math.max(0, headerRow)).map(r => (r || []).map(str).filter(Boolean).join(' ')).find(s => /^nha thau|don vi thi cong/.test(norm(s)));
  if (nt) m.nhaThau = nt.replace(/^[^:]*:\s*/, '').slice(0, 120);
  if (/trai tuyen/.test(norm(text))) m.side = 'Trái tuyến'; else if (/phai tuyen/.test(norm(text))) m.side = 'Phải tuyến';
  return m;
}

// ---------------------------------------------------------------- dựng cây từ nhiều đợt
// lists: [{ dot, ngay, items:[{c,n,u,lv,…}] }] của CÙNG một cầu. Trả gốc ảo { kids:[] }.
export function buildTree(lists, uptoDot = Infinity) {
  const L = lists.filter(x => !x.deleted && (+x.dot || 0) <= uptoDot).sort((a, b) => (+a.dot || 0) - (+b.dot || 0) || String(a.ngay || '').localeCompare(String(b.ngay || '')));
  const root = { key: '', n: '', kids: [], map: new Map() };
  const latestDot = L.length ? L[L.length - 1].dot : null;
  // đợt mới nhất quyết định cấu trúc cây; đợt cũ trình bày khác thì ghép vào nút cùng tên trong cùng mố / trụ / nhịp
  const idx = new Map(), tagOf = names => { for (let i = names.length - 1; i >= 0; i--) { const m = names[i].match(/\b(mo|tru|nhip|m|t)\s*(\d{1,3})\b/); if (m) return (m[1][0] === 'n' ? 'n' : m[1][0]) + m[2]; } return ''; };
  for (const lst of [...L].reverse()) {
    const path = [], names = [];
    for (const it of lst.items || []) {
      const lv = Math.max(0, Math.min(it.lv | 0, path.length));
      path.length = lv; names.length = lv;
      const parent = lv ? path[lv - 1] : root;
      const key = norm(it.n).replace(/[^a-z0-9+.,/ ]/g, '') + '|' + norm(it.u);
      const tag = tagOf([...names, norm(it.n)]);
      let nd = parent.map.get(key);
      if (!nd) { const c = (idx.get(key) || []).filter(x => x.tag === tag && x !== parent); if (c.length === 1 && c[0].src !== lst) nd = c[0]; }
      if (!nd) { nd = { key, n: it.n, c: it.c, u: it.u, kids: [], map: new Map(), dots: {}, tag, src: lst }; parent.map.set(key, nd); parent.kids.push(nd); (idx.get(key) || idx.set(key, []).get(key)).push(nd); }
      if (nd.src === lst) { nd.n = it.n; nd.c = it.c || nd.c; nd.u = it.u || nd.u; }
      for (const k of ['hd', 'thd', 'dg']) if (it[k] != null && (nd['_' + k] ?? -1) < (+lst.dot || 0)) { nd[k] = it[k]; nd['_' + k] = +lst.dot || 0; }
      const d = nd.dots[lst.dot] ||= {};
      for (const k of ['ky', 'lk', 'tky', 'tlk', 'tr', 'ttr']) if (it[k] != null) d[k] = (d[k] || 0) + it[k];
      path[lv] = nd; names[lv] = norm(it.n);
    }
  }
  // lũy kế của mỗi nút: đợt mới nhất có cột lũy kế (cum) là gốc, cộng "kỳ này" của các đợt sau nó;
  // nút chỉ có ở đợt cũ hơn đợt gốc = tên đã đổi / đã gộp → đánh dấu "cũ", không cộng vào tổng để khỏi trùng
  const isCum = l => (l.items || []).some(it => it.lk != null || it.tlk != null);
  const cumL = [...L].reverse().find(isCum), cumDot = cumL ? cumL.dot : null;
  const mode = (cumL || L[L.length - 1] || {}).mode || 'own';
  const fin = nd => {
    const ds = Object.keys(nd.dots).map(Number).sort((a, b) => a - b);
    const after = ds.filter(x => cumDot == null || x > cumDot);
    const sumK = (k, xs) => xs.reduce((a, x) => a + (nd.dots[x][k] || 0), 0);
    const base = cumDot != null ? nd.dots[cumDot] : null;
    nd.stale = cumDot != null && !base && !after.length;
    const kl = (base ? base.lk ?? null : null), tt = (base ? base.tlk ?? null : null);
    const hasKy = k => after.some(x => nd.dots[x][k] != null);
    nd.klLK = kl != null || hasKy('ky') ? (kl || 0) + sumK('ky', after) : nd.stale ? sumK('ky', ds) || null : null;
    nd.ttLK = tt != null || hasKy('tky') ? (tt || 0) + sumK('tky', after) : nd.stale ? sumK('tky', ds) || null : null;
    nd.klKy = latestDot != null ? nd.dots[latestDot]?.ky ?? null : null;
    nd.ttKy = latestDot != null ? nd.dots[latestDot]?.tky ?? null : null;
    nd.lastDot = ds.length ? ds[ds.length - 1] : null;
    nd.kids.forEach(fin);
    if (nd.kids.length) {   // nút nhóm không ghi tiền → cộng con; bảng kiểu 'add' → tiền dòng cha + con
      const s = k => nd.kids.reduce((a, x) => a + (x.stale ? 0 : x[k] || 0), 0);
      for (const k of ['ttLK', 'thd', 'ttKy']) {
        const v = s(k); if (!v) continue;
        if (nd[k] == null || nd[k] === 0) nd[k] = v;
        else if (mode === 'add') { nd['own_' + k] = nd[k]; nd[k] += v; }
      }
    }
    if (nd.kids.length && nd.kids.every(k => k.stale) && nd.stale !== false) nd.stale = nd.stale || false;
    nd.pct = nd.hd > 0 && nd.klLK != null ? nd.klLK / nd.hd : nd.thd > 0 && nd.ttLK != null ? nd.ttLK / nd.thd : null;
    delete nd.map; delete nd.src; delete nd._hd; delete nd._thd; delete nd._dg;
  };
  root.kids.forEach(fin); delete root.map;
  const rs = k => root.kids.reduce((a, x) => a + (x.stale ? 0 : x[k] || 0), 0);
  root.thd = rs('thd'); root.ttLK = rs('ttLK'); root.ttKy = rs('ttKy');
  root.latestDot = latestDot; root.nDots = L.length; root.mode = mode; root.cumDot = cumDot;
  return root;
}
