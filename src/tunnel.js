// ============================================================================
//  DỰ ÁN HẦM: lý trình, phân chia block vỏ hầm, thống kê tiến độ, đọc file Excel
//  Hạng mục theo dõi: lớp phòng nước (theo block), bê tông vỏ hầm (theo block),
//  CTB và bê tông mặt đường (theo ngày – đoạn lý trình thi công được)
// ============================================================================
import { toXLSX } from './io.js';

export const TITEMS = [
  ['exc', 'Đào hầm', 'seg'],
  ['shot', 'Phun bê tông', 'seg'],
  ['wp', 'Lớp phòng nước', 'block'],
  ['lining', 'Bê tông vỏ hầm', 'block'],
  ['ctb', 'Cấp phối đá dăm gia cố xi măng', 'seg'],
  ['btmd', 'Bê tông mặt đường', 'seg'],
  // hạng mục đường – thứ tự kết cấu từ dưới lên
  ['hco', 'Cào bóc hữu cơ', 'seg'],
  ['k90', 'Lớp K90', 'seg'],
  ['k95', 'Lớp K95', 'seg'],
  ['k98', 'Lớp K98', 'seg'],
  ['cpdd', 'Cấp phối đá dăm', 'seg'],
  ['btn', 'Bê tông nhựa', 'seg'],
];
export const TNAME = Object.fromEntries(TITEMS.map(([k, n]) => [k, n]));
export const ROAD_KEYS = ['hco', 'k90', 'k95', 'k98', 'cpdd', 'ctb', 'btn'];
export const SEG_KEYS = TITEMS.filter(x => x[2] === 'seg').map(x => x[0]);
const TDEF = ['wp', 'lining', 'ctb', 'btmd'];
// danh sách hạng mục của 1 ống hầm / tuyến đường: [[key, tên, kiểu]] theo thứ tự cấu hình
export function itemsOf(cfg) {
  const keys = cfg?.items?.length ? cfg.items : cfg?.type === 'road' ? ROAD_KEYS : TDEF;
  return keys.map(k => [k, TNAME[k] || k, TITEMS.find(x => x[0] === k)?.[2] || 'seg']);
}
export const isBlockItem = k => k === 'wp' || k === 'lining';
// trình tự: hạng mục trên chỉ thi công trên đoạn đã có hạng mục dưới
export function seqPairs(cfg) {
  const ks = itemsOf(cfg).map(x => x[0]).filter(k => !isBlockItem(k));
  if (cfg?.type === 'road') return ks.slice(1).map((k, i) => [k, ks[i]]);
  return [['shot', 'exc'], ['btmd', 'ctb']].filter(([a, b]) => ks.includes(a) && ks.includes(b));
}
// các đoạn không tính khối lượng (cầu, hầm trên tuyến đường)
// EXT_EXCL[id]: đoạn bị loại thêm khỏi khối lượng (VD đoạn tuyến do nhà thầu không theo dõi thi công)
export const EXT_EXCL = {};
export const exclOf = cfg => mergeSegs([...(cfg?.excl || []).map(x => [x.from, x.to]), ...(EXT_EXCL[cfg?.id] || [])], cfg.ch0, cfg.ch1);
export function minusSegs(segs, ex) {
  if (!ex.length) return segs;
  const out = [];
  for (const [s, e] of segs) { let c = s; for (const [a, b] of ex) { if (b <= c || a >= e) continue; if (a > c) out.push([c, a]); c = Math.max(c, b); } if (c < e) out.push([c, e]); }
  return out;
}

// "Km1+546,29" | "1+546.29" | "1546.29" → 1546.29 (m)
export function parseKm(v) {
  if (typeof v === 'number') return v;
  const t = String(v ?? '').trim().replace(/\s/g, '').replace(/^km/i, '').replace(',', '.');
  if (!t) return null;
  const m = t.match(/^(\d+)\+(\d+(?:\.\d+)?)$/);
  if (m) return +m[1] * 1000 + +m[2];
  return isNaN(t) ? null : +t;
}
export function fmtKm(m, dec = 2) {
  if (m == null || isNaN(m)) return '';
  const r = Math.round(m * 100) / 100, k = Math.floor(r / 1000 + 1e-9), rest = r - k * 1000;
  const s = rest.toFixed(dec).split('.'); s[0] = s[0].padStart(3, '0');
  return `Km${k}+${dec ? s.join(',') : s[0]}`;
}
export const blockCode = name => 'B' + String(name).replace(/^\s*block\s*/i, '').replace(/\s+/g, '');

// vị trí các block theo lý trình (nối tiếp nhau; đoạn đã thi công trước ở đầu hoặc cuối hầm)
export function layoutBlocks(cfg) {
  // nhiều đoạn đã thi công trước theo lý trình: block lấp đầy khoảng giữa các đoạn
  if (cfg.pres?.length) {
    const P = [...cfg.pres].sort((a, b) => a.from - b.from).map((p, i) => ({ code: 'P' + (i + 1), name: `Đoạn đã TC ${i + 1}`, L: p.to - p.from, t: p.t || 30, pre: true, s: p.from, e: p.to }));
    const out = []; let x = cfg.ch0, j = 0;
    const takePre = () => { while (j < P.length && P[j].s <= x + 0.02) { out.push(P[j]); x = Math.max(x, P[j].e); j++; } };
    takePre();
    for (const b of cfg.blocks) { let e = x + +b.L; out.push({ ...b, s: x, e }); x = e; takePre(); }
    while (j < P.length) { out.push(P[j]); j++; }
    return out.sort((a, b) => a.s - b.s);
  }
  const out = []; let s = cfg.ch0;
  const pre = cfg.pre && cfg.pre.len > 0 ? { code: 'B0', name: 'Đoạn đã TC trước', L: +cfg.pre.len, t: 30, pre: true } : null;
  const list = [...(pre && cfg.pre.at !== 'end' ? [pre] : []), ...cfg.blocks, ...(pre && cfg.pre.at === 'end' ? [pre] : [])];
  for (const b of list) { out.push({ ...b, s, e: s + +b.L }); s += +b.L; }
  return out;
}
export function mergeSegs(list, a = -Infinity, b = Infinity) {
  const s = list.map(([x, y]) => [Math.max(a, Math.min(x, y)), Math.min(b, Math.max(x, y))]).filter(([x, y]) => y > x).sort((p, q) => p[0] - q[0]);
  const out = [];
  for (const [x, y] of s) { const l = out[out.length - 1]; if (l && x <= l[1] + 1e-6) l[1] = Math.max(l[1], y); else out.push([x, y]); }
  return out;
}
export const segLen = segs => segs.reduce((a, [x, y]) => a + (y - x), 0);
const done = (e, D) => !!(e && (e.done !== false) && (!e.date || e.date <= D));

// trạng thái tại ngày D (và khối lượng trong kỳ from–to)
export function tunnelState(cfg, br, D, from = '', to = '') {
  const items = itemsOf(cfg), keys = items.map(x => x[0]);
  const blocks = cfg.type === 'road' ? [] : layoutBlocks(cfg), ex = exclOf(cfg);
  const len = cfg.ch1 - cfg.ch0 - segLen(ex);
  const inP = e => !!(e && e.date && from && e.date >= from && e.date <= to);
  const st = { blocks, len, items: keys, excl: ex, lining: new Map(), wp: new Map() };
  const Q = {};
  for (const k of ['lining', 'wp']) {
    const store = k === 'lining' ? br.prog || {} : br.wp || {};
    const q = { total: blocks.length, done: 0, period: 0, len, doneLen: 0, periodLen: 0 };
    for (const b of blocks) {
      const e = store[b.code], d = done(e, D) && !!e;
      st[k].set(b.code, d);
      if (d) { q.done++; q.doneLen += b.e - b.s; }
      if (inP(e)) { q.period++; q.periodLen += b.e - b.s; }
    }
    if (keys.includes(k)) Q[k] = q;
  }
  // đường 2 đơn nguyên: lượt thi công có lane = 'T' (trái tuyến) / 'P' (phải tuyến); không có lane = cả 2 làn
  // % = trung bình 2 làn; st[k] = đoạn có ít nhất 1 làn đã thi công (tương thích bản cũ); st.lane.T / st.lane.P = từng làn
  const road = cfg.type === 'road';
  if (road) st.lane = { T: {}, P: {} };
  for (const k of keys.filter(k => !isBlockItem(k))) {
    const all = Object.values(br[k] || {}), ents = all.filter(e => e.date && e.date <= D);
    const segOf = (L, f) => minusSegs(mergeSegs(L.filter(f).map(e => [e.from, e.to]), cfg.ch0, cfg.ch1), ex);
    st[k] = segOf(ents, () => true);
    let doneLen = segLen(st[k]), periodLen = segLen(segOf(all, inP));
    if (road) {
      for (const L of ['T', 'P']) st.lane[L][k] = segOf(ents, e => !e.lane || e.lane === L);
      if (ents.some(e => e.lane)) {
        doneLen = (segLen(st.lane.T[k]) + segLen(st.lane.P[k])) / 2;
        periodLen = ['T', 'P'].reduce((a, L) => a + segLen(segOf(all, e => inP(e) && (!e.lane || e.lane === L))), 0) / 2;
      }
    }
    Q[k] = { total: len, len, doneLen, periodLen, days: new Set(ents.map(e => e.date)).size, n: ents.length };
  }
  for (const k of ['ctb', 'btmd']) st[k] ||= [];
  st.Q = Q;
  st.pct = k => (Q[k]?.len ? 100 * Q[k].doneLen / Q[k].len : 0);
  st.project = keys.reduce((a, k) => a + st.pct(k), 0) / (keys.length || 1);
  return st;
}
// cảnh báo trình tự: vỏ hầm khi chưa có lớp phòng nước; BTMĐ trên đoạn chưa có CTB
export function tunnelWarnings(cfg, st) {
  const out = [];
  if (st.items.includes('lining') && st.items.includes('wp')) {
    const miss = st.blocks.filter(b => st.lining.get(b.code) && !st.wp.get(b.code) && !b.pre);
    if (miss.length) out.push({ level: 'due', type: 'seq', text: `${miss.length} block vỏ hầm đã đổ nhưng chưa ghi nhận lớp phòng nước`, sub: miss.slice(0, 8).map(b => b.name).join(', ') + (miss.length > 8 ? '…' : '') });
  }
  for (const [up, low] of seqPairs(cfg)) {
    const bad = minusSegs(st[up] || [], st[low] || []), L = segLen(bad);
    if (L > 0.5) out.push({ level: 'late', type: 'seq', text: `${TNAME[up].replace(/ \(.*\)/, '')} ${L.toFixed(1)} m thi công trên đoạn chưa ghi nhận ${TNAME[low].replace(/ \(.*\)/, '')}`, sub: bad.slice(0, 4).map(([a, b]) => fmtKm(a, 0) + '–' + fmtKm(b, 0)).join(', ') });
  }
  return out;
}

// ---------------------------------------------------------------- sơ đồ duỗi thẳng (SVG)
export function stripSVG(cfg, st, colors, { w = 1000, rowH = 20, labelW = 150, only = null } = {}) {
  const L = cfg.ch1 - cfg.ch0, X = ch => labelW + (ch - cfg.ch0) / L * (w - labelW - 10);
  let keys = only ? [only] : itemsOf(cfg).map(x => x[0]);
  if (cfg.type === 'road' && !only) keys = keys.slice().reverse();        // lớp trên cùng vẽ ở hàng trên
  const rows = keys.map(k => [k, isBlockItem(k) ? st.blocks.filter(b => st[k].get(b.code)).map(b => [b.s, b.e]) : st[k] || []]);
  const H = rows.length * (rowH + 8) + 26;
  // 6.4: bước vạch theo khoảng trống thực tế (nhãn "Km10+200" cần ~95 đơn vị, "Km40" ~55) – tuyến ngắn không chồng nhãn
  const pxPer = (w - labelW - 10) / L, step = [50, 100, 200, 500, 1000, 2000, 5000].find(s => s * pxPer >= (s >= 1000 ? 55 : 95)) || 10000;
  const tot = st.len || L;
  let svg = `<svg viewBox="0 0 ${w} ${H}" class="tstrip">`;
  for (let k = Math.ceil(cfg.ch0 / step) * step; k <= cfg.ch1; k += step) svg += `<line x1="${X(k)}" x2="${X(k)}" y1="4" y2="${H - 18}" class="tk"/><text x="${X(k)}" y="${H - 5}" text-anchor="middle" class="ax">${step >= 1000 ? 'Km' + k / 1000 : fmtKm(k, 0)}</text>`;
  rows.forEach(([k, segs], i) => {
    const y = 6 + i * (rowH + 8), m = mergeSegs(segs), pc = 100 * segLen(m) / tot;
    svg += `<text x="${labelW - 8}" y="${y + rowH / 2 + 4}" text-anchor="end" class="lb">${TNAME[k].replace(/ \(.*\)/, '')}</text><rect x="${X(cfg.ch0)}" y="${y}" width="${X(cfg.ch1) - X(cfg.ch0)}" height="${rowH}" rx="3" class="bg"/>`;
    for (const [a, b] of m) svg += `<rect x="${X(a)}" y="${y}" width="${Math.max(1.2, X(b) - X(a))}" height="${rowH}" fill="${colors[k]}"><title>${TNAME[k]}: ${fmtKm(a)} – ${fmtKm(b)} (${(b - a).toFixed(1)} m)</title></rect>`;
    for (const x of cfg.excl || []) svg += `<rect x="${X(Math.max(cfg.ch0, x.from))}" y="${y}" width="${Math.max(1.5, X(Math.min(cfg.ch1, x.to)) - X(Math.max(cfg.ch0, x.from)))}" height="${rowH}" class="ex"><title>${x.name}: ${fmtKm(x.from, 0)} – ${fmtKm(x.to, 0)} (không tính)</title></rect>`;
    svg += `<text x="${X(cfg.ch1) - 4}" y="${y + rowH / 2 + 4}" text-anchor="end" class="pc">${pc.toFixed(1)}%</text>`;
  });
  return svg + '</svg>';
}

// ---------------------------------------------------------------- ĐỌC FILE EXCEL
const str = v => String(v ?? '').trim();
const numv = v => { if (typeof v === 'number') return v; const t = str(v).replace(/\s/g, '').replace(',', '.'); return t === '' || isNaN(t) ? null : +t; };
const norm = s => str(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd');
// "Km1+546,29 - Km1+603,29; Km1+828,29 - Km1+840,69" → [{from,to}]
export function parseSegs(txt) {
  return String(txt || '').split(/[;\n]+/).map(x => x.trim()).filter(Boolean).map(x => x.split(/\s*[-–]\s*(?=km|\d)/i).map(parseKm)).filter(([a, b]) => a != null && b != null && b !== a).map(([a, b]) => ({ from: Math.min(a, b), to: Math.max(a, b) }));
}
// nhận dạng: (a) file mẫu hầm của ứng dụng (sheet 2_HAM + 3_BLOCK) hoặc (b) bảng khối lượng BT vỏ hầm (cột "Mã hiệu Block")
export function isTunnelWorkbook(wb) {
  return Object.keys(wb).some(n => /2_HAM/i.test(n)) || Object.values(wb).some(rows => rows.some(r => r?.some(c => norm(c) === 'ma hieu block')));
}
export function parseTunnelWorkbook(wb, PROJ_FIELDS) {
  const errors = [], warns = [], project = { rules: {}, type: 'tunnel' }, cfgs = [];
  const shHam = Object.keys(wb).find(n => /2_HAM/i.test(n)), shBl = Object.keys(wb).find(n => /3_BLOCK/i.test(n));
  if (shHam && shBl) {
    const du = wb[Object.keys(wb).find(n => /DU_AN/i.test(n)) || ''];
    if (du) for (const r of du.slice(1)) {
      const f = PROJ_FIELDS.find(([, n]) => n === str(r[0])); if (!f || str(r[1]) === '') continue;
      if (f[0] === 'saDays' || f[0] === 'pdaDays') continue; project[f[0]] = str(r[1]);
    }
    const byId = {};
    wb[shHam].slice(1).forEach((r, i) => {
      const id = str(r[0]).toUpperCase().replace(/\s+/g, ''); if (!id && !str(r[1])) return;
      const at = `Sheet 2_HAM dòng ${i + 2}`;
      if (!/^[A-Z0-9_.-]{1,20}$/.test(id)) { errors.push(`${at}: mã hầm "${id}" không hợp lệ`); return; }
      if (byId[id]) { errors.push(`${at}: trùng mã hầm ${id}`); return; }
      const ch0 = parseKm(r[2]), ch1 = parseKm(r[3]);
      if (ch0 == null || ch1 == null || ch1 <= ch0) { errors.push(`${at}: lý trình đầu/cuối không hợp lệ (VD: Km1+546,29)`); return; }
      const cfg = { id, name: str(r[1]) || id, ch0, ch1, pre: { len: numv(r[4]) || 0, at: /cuoi/.test(norm(r[5])) ? 'end' : 'start' }, blocks: [] };
      const segTxt = str(r[7]);
      if (segTxt) { cfg.pres = parseSegs(segTxt); if (!cfg.pres.length) errors.push(`${at}: không đọc được "Các đoạn đã thi công" (VD: Km1+546,29 - Km1+603,29; Km3+356,53 - Km3+381,53)`); cfg.pre = { len: 0, at: 'start' }; }
      byId[id] = cfg; cfgs.push(cfg);
    });
    wb[shBl].slice(1).forEach((r, i) => {
      const id = str(r[0]).toUpperCase().replace(/\s+/g, ''), nm = str(r[1]); if (!id && !nm) return;
      const at = `Sheet 3_BLOCK dòng ${i + 2}`, cfg = byId[id];
      if (!cfg) { errors.push(`${at}: mã hầm "${id}" không có ở sheet 2_HAM`); return; }
      const L = numv(r[2]), n = Math.max(1, Math.round(numv(r[3]) || 1)), t = numv(r[4]) || 30;
      if (!(L > 0)) { errors.push(`${at}: chiều dài khối đổ không hợp lệ`); return; }
      for (let k = 1; k <= n; k++) cfg.blocks.push({ name: n > 1 ? `${nm} (${k}/${n})` : nm, L, t });
    });
  } else {
    // bảng khối lượng BT vỏ hầm: mỗi sheet có cột "Mã hiệu Block" = 1 ống hầm
    for (const [sn, rows] of Object.entries(wb)) {
      const hr = rows.findIndex(r => r?.some(c => norm(c) === 'ma hieu block')); if (hr < 0) continue;
      const H = rows[hr].map(norm), ci = re => H.findIndex(h => re.test(h));
      const cName = ci(/^ma hieu block/), cL = ci(/chieu dai khoi/), cN = ci(/so khoi/), cT = ci(/chieu day/);
      const title = str(rows.slice(0, hr).flat().find(v => str(v)));
      let kmTxt = '', pre = 0;
      for (const r of rows) for (let j = 0; j < (r || []).length; j++) {
        const h = norm(r[j]);
        if (h === 'ly trinh ham' && !kmTxt) kmTxt = str(r[j + 1]);
        if (/chieu dai.*(da thi cong|da tc)/.test(h) && !pre) pre = numv(r[j + 1]) || 0;
      }
      const [k0, k1] = kmTxt.split(/\s*[-–]\s*(?=km)/i).map(parseKm);
      if (k0 == null || k1 == null) { errors.push(`Sheet ${sn}: không đọc được "Lý trình hầm" (VD: Km1+546,29 - Km4+152,15)`); continue; }
      const nt = norm(title), side = /ham trai/.test(nt) ? 'Hầm trái' : /ham phai/.test(nt) ? 'Hầm phải' : 'Hầm';
      const id = side === 'Hầm trái' ? 'HT' : side === 'Hầm phải' ? 'HP' : 'H' + (cfgs.length + 1);
      const m = title.match(/H[ẦA]M\s+([^\-–]+)$/i);
      if (!project.projectName) { const pn = title.split(/\s[-–]\s/).pop(); project.projectName = 'Dự án ' + pn.replace(/\s+/g, ' ').toLowerCase().replace(/(^|\s)\S/g, x => x.toUpperCase()); project.shortName = pn.toUpperCase(); }
      const cfg = { id, name: side, ch0: k0, ch1: k1, pre: { len: pre, at: 'start' }, blocks: [] };
      for (const r of rows.slice(hr + 1)) {
        const nm = str(r?.[cName]), L = numv(r?.[cL]); if (!nm || !(L > 0)) continue;
        const n = Math.max(1, Math.round(numv(r[cN]) || 1)), t = numv(r[cT]) || 30;
        for (let k = 1; k <= n; k++) cfg.blocks.push({ name: n > 1 ? `${nm} (${k}/${n})` : nm, L, t });
      }
      if (cfgs.some(c => c.id === id)) cfg.id = id + (cfgs.length + 1);
      cfgs.push(cfg);
    }
  }
  if (!cfgs.length) errors.push('Không tìm thấy ống hầm nào trong file.');
  cfgs.forEach((c, i) => {
    c.stt = i + 1; c.type = 'tunnel'; c.custom = true;
    c.km = `${fmtKm(c.ch0)} – ${fmtKm(c.ch1)}`;
    // các trường của cầu để phần chung của ứng dụng không lỗi
    Object.assign(c, { supports: [], spans: [], pda: [], khoanMun: { total: 0 }, girders: {}, girderNote: `${c.blocks.length} block vỏ hầm` });
    const codes = new Set();
    c.blocks.forEach(b => { let code = blockCode(b.name); while (codes.has(code)) code += '_'; codes.add(code); b.code = code; });
    if (!c.blocks.length) errors.push(`${c.name}: chưa có block vỏ hầm`);
    const sum = c.blocks.reduce((a, b) => a + b.L, 0) + (c.pres ? c.pres.reduce((a, p) => a + p.to - p.from, 0) : c.pre.len || 0), L = c.ch1 - c.ch0;
    if (Math.abs(sum - L) > 0.5) warns.push(`${c.name}: tổng chiều dài các block (${sum.toFixed(2)} m, kể cả đoạn đã thi công trước) khác chiều dài theo lý trình (${L.toFixed(2)} m) – vị trí block cuối sẽ lệch.`);
    if (c.pres) warns.push(`${c.name}: ${c.pres.length} đoạn vỏ hầm đã thi công trước (${c.pres.map(p => fmtKm(p.from) + ' – ' + fmtKm(p.to)).join('; ')}) – các block lấp vào khoảng giữa các đoạn này.`);
    else if (c.pre.len) warns.push(`${c.name}: đoạn vỏ hầm đã thi công trước ${c.pre.len} m được đặt ở ${c.pre.at === 'end' ? 'CUỐI' : 'ĐẦU'} hầm (${c.pre.at === 'end' ? fmtKm(c.ch1 - c.pre.len) + ' – ' + fmtKm(c.ch1) : fmtKm(c.ch0) + ' – ' + fmtKm(c.ch0 + c.pre.len)}) và ghi nhận "đã thi công" vỏ hầm + lớp phòng nước. Nếu khác thực tế, sửa ở sheet 2_HAM của file mẫu hầm.`);
  });
  if (project.projectName && !project.shortName) project.shortName = project.projectName.toUpperCase();
  return { project, cfgs, errors, warns, tunnel: true };
}

// ---------------------------------------------------------------- FILE MẪU HẦM
export function tunnelTemplateXLSX(S, ids, PROJ_FIELDS, blank = false) {
  const P = S.project;
  const du = [['Thông tin', 'Giá trị', 'Ghi chú'], ...PROJ_FIELDS.filter(([k]) => k !== 'saDays' && k !== 'pdaDays').map(([k, n, g]) => [n, blank ? '' : P[k] || '', g])];
  const ham = [['Mã hầm (*)', 'Tên hầm (*)', 'Lý trình đầu (*)', 'Lý trình cuối (*)', 'Chiều dài vỏ hầm đã thi công trước (m)', 'Vị trí đoạn đã thi công (Đầu hầm / Cuối hầm)', 'Ghi chú', 'Các đoạn vỏ đã thi công theo lý trình (thay cho cột E, F) – VD: Km1+546,29 - Km1+603,29; Km3+356,53 - Km3+381,53']];
  const bl = [['Mã hầm (*)', 'Mã hiệu block (*)', 'Chiều dài khối đổ (m) (*)', 'Số khối đổ', 'Chiều dày BT vỏ hầm (cm)']];
  if (blank) {
    ham.push(['HT', 'Hầm trái', 'Km1+000,00', 'Km1+120,00', 0, 'Đầu hầm', '']);
    for (let i = 1; i <= 10; i++) bl.push(['HT', 'Block ' + i, 12, 1, 30]);
  } else for (const id of ids) {
    const c = S.bridges[id].config;
    ham.push([id, c.name, fmtKm(c.ch0), fmtKm(c.ch1), c.pres ? 0 : c.pre?.len || 0, c.pre?.at === 'end' ? 'Cuối hầm' : 'Đầu hầm', '', (c.pres || []).map(p => fmtKm(p.from) + ' - ' + fmtKm(p.to)).join('; ')]);
    for (const b of c.blocks) bl.push([id, b.name, b.L, 1, b.t]);
  }
  const guide = [['HƯỚNG DẪN – FILE MẪU DỰ ÁN HẦM'], ['1_DU_AN: thông tin chung.'], ['2_HAM: mỗi dòng 1 ống hầm (hầm trái, hầm phải…). Lý trình dạng Km1+546,29.'],
    ['   Đoạn vỏ hầm đã thi công trước (nếu có) được đặt ở đầu hoặc cuối hầm và tự ghi nhận đã thi công.'],
    ['3_BLOCK: các block bê tông vỏ hầm theo thứ tự từ đầu hầm; chiều dài khối đổ (m), chiều dày (cm). Số khối đổ > 1 sẽ tách thành nhiều block.'],
    ['Có thể nhập trực tiếp bảng "KL bê tông vỏ hầm" (có cột "Mã hiệu Block", ô "Lý trình hầm", "Chiều dài bê tông vỏ đã thi công").'],
    ['Cấp phối đá dăm gia cố xi măng và bê tông mặt đường nhập theo ngày ở tab Nhập tiến độ (từ lý trình – đến lý trình).']];
  return toXLSX([{ name: '1_DU_AN', rows: du, widths: [44, 70, 50] }, { name: '2_HAM', rows: ham, widths: [10, 18, 16, 16, 18, 22, 20, 90] }, { name: '3_BLOCK', rows: bl, widths: [10, 18, 14, 10, 14] }, { name: 'HUONG_DAN', rows: guide, widths: [130] }]);
}
