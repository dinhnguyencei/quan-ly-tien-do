// ============================================================================
//  FILE MẪU EXCEL: xuất thông tin dự án + các cầu ra .xlsx, đọc lại file người dùng điền
//  Sheet: 1_DU_AN · 2_CAU · 3_MO_TRU · HUONG_DAN
// ============================================================================
import { toXLSX } from './io.js';
import { pileNames, saSecOf, defaultBridge } from './data.js';

const GT = { I: 'I', box: 'hộp', slab: 'bản', superT: 'Super T' };
const GT_IN = v => { const t = String(v || '').toLowerCase(); return /super|supper|sup t|supt/.test(t) ? 'superT' : /hộp|hop|box/.test(t) ? 'box' : /bản|ban|slab/.test(t) ? 'slab' : 'I'; };

export const PROJ_FIELDS = [
  ['projectName', 'Tên dự án', 'Hiện ở đầu trang ứng dụng'],
  ['shortName', 'Tên ngắn (tiêu đề báo cáo)', 'VD: CAO TỐC QUY NHƠN – PLEIKU'],
  ['orgHeader', 'Đơn vị (dòng trên tên dự án)', 'VD: LAS-XD 58.042 · Công ty CP TVXD Hoàng Long'],
  ['orgReport', 'Đơn vị (đầu báo cáo in)', 'VD: PHÒNG THÍ NGHIỆM LAS-XD 58.042 – CÔNG TY CP TVXD HOÀNG LONG'],
  ['signers', 'Các ô ký báo cáo', 'Cách nhau bằng dấu ;'],
  ['saDays', 'Hạn siêu âm sau cọc cuối của mố/trụ (ngày)', 'Mặc định 6'],
  ['pdaDays', 'Hạn PDA tính từ cọc đầu tiên (ngày)', 'Mặc định 21'],
];
const CAU_HEAD = ['STT', 'Mã cầu (*)', 'Tên cầu (*)', 'Lý trình', 'Loại dầm (I / hộp / bản)', 'Số dầm/nhịp (cả cầu hoặc đơn nguyên TRÁI) (*)', 'Số dầm/nhịp đơn nguyên PHẢI', 'Bề rộng mặt cầu / 1 đơn nguyên (m)', 'Chiều dài nhịp (m) – 1 số hoặc từng nhịp cách nhau ;', 'Số cọc khoan mùn', 'Ghi chú số dầm'];
const MT_HEAD = ['Mã cầu (*)', 'Mố/trụ (*)', 'Số cọc (*)', 'Tên cọc đầu tiên (*)', 'Đường kính cọc (m)', 'Chiều dài cọc (m)', 'Chiều cao mố/trụ (m)', 'Số mặt cắt siêu âm/cọc', 'Cọc thử PDA (x)', 'Số đốt thân'];
const GUIDE = [
  ['HƯỚNG DẪN ĐIỀN FILE MẪU'],
  ['1. Sheet 1_DU_AN: thông tin chung, chỉ sửa cột "Giá trị".'],
  ['2. Sheet 2_CAU: mỗi dòng 1 cầu. Mã cầu viết liền, không dấu, không trùng (VD: CAU1, SB, GR1). Thứ tự dòng = thứ tự cầu trong ứng dụng.'],
  ['   Cầu tách 2 đơn nguyên: ghi số dầm đơn nguyên trái ở cột F, phải ở cột G, và đặt tên mố/trụ có hậu tố -T / -P ở sheet 3 (VD: M1-T, T1-P).'],
  ['   Chiều dài nhịp: 1 số (áp dụng mọi nhịp) hoặc từng nhịp "39,1; 40; 40". Bỏ trống → minh họa.'],
  ['3. Sheet 3_MO_TRU: mỗi dòng 1 mố/trụ. Mố đặt tên M1, M2; trụ T1, T2, … (đơn nguyên: M1-T, T1-P …).'],
  ['   Tên cọc đầu tiên: số (VD 15 → cọc C15, C16, … đánh số liên tục), tiền tố (VD "CM1-" → CM1-1, CM1-2 …) hoặc tên đầy đủ có số thứ tự (VD "T1-C01" → T1-C01, T1-C02 …).'],
  ['   Số đốt thân (không bắt buộc): số đợt đổ bê tông thân mố/trụ, mặc định 3.'],
  ['   Số mặt cắt siêu âm/cọc: thường 6 (cọc D1,2 m+) hoặc 3. Bỏ trống → 6.'],
  ['   Cọc thử PDA: ghi x ở mố/trụ được chỉ định thí nghiệm PDA (1 cọc/mố-trụ, mặc định cọc thi công đầu tiên).'],
  ['4. Lưu file .xlsx → Ứng dụng → Cài đặt → "Nhập dự án từ file mẫu" → chọn file → xem trước → Áp dụng.'],
  ['   Cầu trùng mã với cầu đang có: giữ nguyên số liệu tiến độ đã nhập (nếu tên cọc không đổi). Cầu không còn trong file: bị xóa khỏi ứng dụng.'],
  ['Không đổi tên các sheet và hàng tiêu đề. Cột có dấu (*) là bắt buộc.'],
];

// ---------------------------------------------------------------- XUẤT
export function templateXLSX(S, ids, blank = false) {
  const P = S.project;
  const du = [['Thông tin', 'Giá trị', 'Ghi chú'], ...PROJ_FIELDS.map(([k, n, g]) => [n, blank ? '' : (k === 'saDays' || k === 'pdaDays' ? +(P.rules?.[k] ?? (k === 'saDays' ? 6 : 21)) : P[k] || ''), g])];
  const cau = [CAU_HEAD], mt = [MT_HEAD];
  if (blank) {
    cau.push([1, 'CAU1', 'Cầu ví dụ 1', 'Km10+000', 'I', 10, '', 24.5, '33', 2, '10 phiến dầm/nhịp']);
    mt.push(['CAU1', 'M1', 12, 1, 1.2, 30, 6, 6, 'x'], ['CAU1', 'T1', 8, 13, 1.2, 28, 8, 6, ''], ['CAU1', 'M2', 12, 21, 1.2, 30, 6, 6, '']);
  } else ids.forEach((id, i) => {
    const c = S.bridges[id].config, sides = Object.keys(c.girders);
    const left = c.girders[sides.includes('T') ? 'T' : ''] ?? Object.values(c.girders)[0], right = sides.includes('P') ? c.girders.P : '';
    const Ls = c.spans.map(s => s.L), allSame = Ls.every(x => x === Ls[0]);
    cau.push([i + 1, id, c.name, c.km || '', GT[c.girderType] || 'I', left, right, c.lineWidth, Ls.length ? (allSame ? String(Ls[0]).replace('.', ',') : Ls.map(x => String(x).replace('.', ',')).join('; ')) : '', +c.khoanMun?.total || 0, c.girderNote || '']);
    const pdaSet = new Set((c.pda || []).flatMap(p => [p, p.replace(/-(T|P)$/, '')]));
    for (const s of c.supports) mt.push([id, s.id, s.piles, s.pileFmt || s.pileStart, s.d, s.L, s.H, saSecOf(id, s), pdaSet.has(s.id) ? 'x' : '', +s.segs || 3]);
  });
  return toXLSX([
    { name: '1_DU_AN', rows: du, widths: [44, 70, 50] },
    { name: '2_CAU', rows: cau, widths: [6, 12, 26, 18, 12, 18, 14, 14, 26, 12, 40] },
    { name: '3_MO_TRU', rows: mt, widths: [12, 10, 9, 14, 12, 12, 12, 14, 12] },
    { name: 'HUONG_DAN', rows: GUIDE, widths: [140] },
  ]);
}

// ---------------------------------------------------------------- ĐỌC .xlsx (không cần thư viện ngoài)
async function unzip(buf) {
  const dv = new DataView(buf), u8 = new Uint8Array(buf), out = {};
  let eocd = -1;
  for (let i = u8.length - 22; i >= Math.max(0, u8.length - 70000); i--) if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) throw new Error('Không phải file Excel .xlsx hợp lệ');
  const n = dv.getUint16(eocd + 10, true); let p = dv.getUint32(eocd + 16, true);
  const dec = new TextDecoder();
  for (let k = 0; k < n; k++) {
    const method = dv.getUint16(p + 10, true), csize = dv.getUint32(p + 20, true);
    const nl = dv.getUint16(p + 28, true), el = dv.getUint16(p + 30, true), cl = dv.getUint16(p + 32, true), lho = dv.getUint32(p + 42, true);
    const name = dec.decode(u8.subarray(p + 46, p + 46 + nl));
    p += 46 + nl + el + cl;
    if (!/\.xml$|\.rels$/.test(name)) continue;
    const start = lho + 30 + dv.getUint16(lho + 26, true) + dv.getUint16(lho + 28, true);
    const data = u8.subarray(start, start + csize);
    let raw = data;
    if (method === 8) raw = new Uint8Array(await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());
    out[name] = dec.decode(raw);
  }
  return out;
}
const colIdx = ref => { let n = 0; for (const ch of ref.replace(/\d+/g, '')) n = n * 26 + ch.charCodeAt(0) - 64; return n - 1; };
export async function readXLSX(file) {
  const files = await unzip(await file.arrayBuffer());
  const X = s => new DOMParser().parseFromString(s, 'application/xml');
  const txt = el => [...el.getElementsByTagName('t')].map(t => t.textContent).join('');
  const shared = files['xl/sharedStrings.xml'] ? [...X(files['xl/sharedStrings.xml']).getElementsByTagName('si')].map(txt) : [];
  const rels = {}; if (files['xl/_rels/workbook.xml.rels']) for (const r of X(files['xl/_rels/workbook.xml.rels']).getElementsByTagName('Relationship')) rels[r.getAttribute('Id')] = r.getAttribute('Target');
  const out = {};
  for (const sh of X(files['xl/workbook.xml'] || '<x/>').getElementsByTagName('sheet')) {
    const rid = sh.getAttribute('r:id') || sh.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id');
    let path = (rels[rid] || '').replace(/^\/?(xl\/)?/, 'xl/');
    const xml = files[path]; if (!xml) continue;
    const rows = [];
    for (const r of X(xml).getElementsByTagName('row')) {
      const ri = +r.getAttribute('r') - 1, row = [];
      for (const c of r.getElementsByTagName('c')) {
        const t = c.getAttribute('t'), v = c.getElementsByTagName('v')[0]?.textContent;
        let val = t === 's' ? shared[+v] : t === 'inlineStr' ? txt(c) : t === 'b' ? v === '1' : t === 'str' || t === 'e' ? v : v != null && v !== '' ? +v : '';
        row[colIdx(c.getAttribute('r'))] = val ?? '';
      }
      rows[ri] = row;
    }
    out[sh.getAttribute('name')] = Array.from(rows, r => Array.from(r || [], x => x ?? ''));
  }
  return out;
}

// ---------------------------------------------------------------- CHUYỂN file → dự án
const str = v => String(v ?? '').trim();
const numv = v => { if (typeof v === 'number') return v; const t = str(v).replace(/\s/g, '').replace(',', '.'); return t === '' || isNaN(t) ? null : +t; };
const findSheet = (wb, key) => wb[Object.keys(wb).find(n => n.toUpperCase().replace(/\s/g, '').includes(key)) || ''];
const BASE_RE = /^(M\d+|T\d+)(-(T|P))?$/;
export function parseTemplate(wb) {
  const errors = [], warns = [];
  const du = findSheet(wb, 'DU_AN'), cau = findSheet(wb, '2_CAU') || findSheet(wb, 'CAU'), mt = findSheet(wb, 'MO_TRU');
  if (!cau || !mt) { errors.push('Không thấy sheet "2_CAU" hoặc "3_MO_TRU" – hãy dùng đúng file mẫu tải từ ứng dụng.'); return { errors, warns }; }
  const project = { rules: {} };
  if (du) for (const r of du.slice(1)) {
    const f = PROJ_FIELDS.find(([, n]) => n === str(r[0])); if (!f || str(r[1]) === '') continue;
    if (f[0] === 'saDays' || f[0] === 'pdaDays') { const v = numv(r[1]); if (v > 0) project.rules[f[0]] = v; } else project[f[0]] = str(r[1]);
  }
  const specs = [], byId = {};
  cau.slice(1).forEach((r, i) => {
    const id = str(r[1]).toUpperCase().replace(/\s+/g, ''), name = str(r[2]);
    if (!id && !name) return;
    const at = `Sheet 2_CAU dòng ${i + 2}`;
    if (!id) { errors.push(`${at}: thiếu mã cầu`); return; }
    if (!/^[A-Z0-9_.-]{1,20}$/.test(id)) { errors.push(`${at}: mã cầu "${id}" chỉ dùng chữ không dấu, số, dấu - _ .`); return; }
    if (byId[id]) { errors.push(`${at}: trùng mã cầu ${id}`); return; }
    const gl = numv(r[5]), gr = numv(r[6]);
    if (!(gl > 0)) errors.push(`${at} (${id}): thiếu số dầm/nhịp`);
    const spanL = str(r[8]) ? str(r[8]).split(/[;\/]/).map(numv).filter(x => x > 0) : [];
    const w = numv(r[7]);
    const sp = { id, stt: specs.length + 1, name: name || id, km: str(r[3]), girderType: GT_IN(r[4]), gl: gl || 1, gr: gr > 0 ? gr : 0,
      width: w > 0 ? w : undefined, widthSrc: w > 0 ? 'bang' : 'minhhoa', spanL: spanL.length ? spanL : undefined, spanLsrc: 'bang', khoanMun: Math.max(0, Math.round(numv(r[9]) || 0)), girderNote: str(r[10]), sup: [], pda: [] };
    specs.push(sp); byId[id] = sp;
  });
  mt.slice(1).forEach((r, i) => {
    const bid = str(r[0]).toUpperCase().replace(/\s+/g, ''), sid = str(r[1]).toUpperCase().replace(/\s+/g, '');
    if (!bid && !sid) return;
    const at = `Sheet 3_MO_TRU dòng ${i + 2}`;
    const sp = byId[bid]; if (!sp) { errors.push(`${at}: mã cầu "${bid}" không có ở sheet 2_CAU`); return; }
    if (!BASE_RE.test(sid)) { errors.push(`${at}: tên mố/trụ "${sid}" phải dạng M1, M2, T1… hoặc M1-T, T3-P`); return; }
    if (sp.sup.some(x => x[0] === sid)) { errors.push(`${at}: trùng ${sid} trong cầu ${bid}`); return; }
    const piles = Math.round(numv(r[2]) ?? -1);
    if (!(piles >= 0)) { errors.push(`${at}: số cọc không hợp lệ`); return; }
    let st = r[3]; const sn = typeof st === 'number' ? st : (str(st).match(/^C?(\d+)$/i) || [])[1];
    st = sn != null && sn !== '' ? Math.round(+sn) : str(st);
    if (piles > 0 && (st === '' || st === 0)) { errors.push(`${at}: thiếu tên cọc đầu tiên`); return; }
    const x = {}; const d = numv(r[4]), L = numv(r[5]), H = numv(r[6]), sec = numv(r[7]);
    if (d > 0) x.d = d; if (L > 0) x.L = L; if (H > 0) x.H = H; if (sec > 0) x.saSec = Math.round(sec);
    const sg = numv(r[9]); if (sg >= 1 && sg <= 12) x.segs = Math.round(sg);
    if (typeof st === 'string' && /\d\D*$/.test(st)) x.pileFmt = st.toUpperCase();   // VD "T1-C01", "C1-T": cụm số cuối là số thứ tự
    sp.sup.push([sid, piles, st || 1, x]);
    if (/^(x|có|co|1|true|yes)$/i.test(str(r[8]) || (r[8] === true ? 'x' : ''))) sp.pda.push(sid);
  });
  const ord = n => { const b = n.replace(/-(T|P)$/, ''); return (b === 'M1' ? 0 : b[0] === 'M' ? 1e4 : +b.slice(1)) * 3 + ({ '': 0, T: 1, P: 2 }[(n.match(/-(T|P)$/) || [, ''])[1]]); };
  const cfgs = [];
  for (const sp of specs) {
    if (!sp.sup.length) { errors.push(`Cầu ${sp.id}: chưa có mố/trụ ở sheet 3_MO_TRU`); continue; }
    sp.sup.sort((a, b) => ord(a[0]) - ord(b[0]));
    const bases = new Set(sp.sup.map(s => s[0].replace(/-(T|P)$/, '')));
    if (bases.size < 2) { errors.push(`Cầu ${sp.id}: cần ít nhất 2 mố/trụ để tạo nhịp`); continue; }
    const split = sp.sup.some(s => /-(T|P)$/.test(s[0]));
    sp.girders = split ? { T: sp.gl, P: sp.gr || sp.gl } : { '': sp.gl };
    if (!split && sp.gr) warns.push(`Cầu ${sp.id}: có số dầm đơn nguyên phải nhưng mố/trụ không có hậu tố -T/-P → coi là 1 đơn nguyên.`);
    if (sp.spanL && sp.spanL.length > 1 && sp.spanL.length !== bases.size - 1) warns.push(`Cầu ${sp.id}: ${sp.spanL.length} chiều dài nhịp nhưng có ${bases.size - 1} nhịp → nhịp thiếu lấy theo giá trị cuối.`);
    const cfg = defaultBridge(sp);
    cfg.girderNote = sp.girderNote || `${sp.gl}${split ? ' + ' + (sp.gr || sp.gl) : ''} phiến dầm/nhịp`;
    const names = cfg.supports.flatMap(s => pileNames(s)), dup = names.filter((n, i) => names.indexOf(n) !== i);
    if (dup.length) errors.push(`Cầu ${sp.id}: trùng tên cọc ${[...new Set(dup)].slice(0, 6).join(', ')} – kiểm tra cột "Tên cọc đầu tiên".`);
    if (sp.khoanMun > names.length) warns.push(`Cầu ${sp.id}: số cọc khoan mùn (${sp.khoanMun}) lớn hơn tổng số cọc (${names.length}).`);
    cfg.custom = true;
    cfgs.push(cfg);
  }
  if (!specs.length) errors.push('Sheet 2_CAU chưa có cầu nào.');
  return { project, cfgs, errors, warns };
}
