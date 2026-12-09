// ============================================================================
//  DỮ LIỆU 9 CẦU – DỰ ÁN CAO TỐC QUY NHƠN – PLEIKU
//  Nguồn: "I. Bảng Tổng hợp các cầu trên tuyến" (tệp 9 cầu QN-PLK): tên cầu, lý trình,
//  số lượng dầm, bệ trụ (1), thân trụ (3 đốt), xà mũ (2), số mố/trụ, số cọc, tên cọc,
//  cọc thử PDA, số lượng cọc khoan mùn.
//  Riêng Cầu Sông Ba: chiều dài cọc dự kiến + số liệu PDA theo bảng đã cung cấp trước đó.
//  Kích thước hình học (chiều dài nhịp, chiều cao, bề rộng…) là MINH HỌA – cần cập nhật,
//  trừ khi có ghi nguồn. src: bang | banve | minhhoa | nguoidung
// ============================================================================
export const APP_VERSION = '5.42.0';

export const CATS = [
  { key: 'pile',    name: 'Cọc khoan nhồi' },
  { key: 'cap',     name: 'Bệ' },
  { key: 'body',    name: 'Thân trụ (đốt)' },
  { key: 'capbeam', name: 'Xà mũ' },
  { key: 'girder',  name: 'Dầm' },
  { key: 'deck',    name: 'Bản mặt cầu' },
];
export const CAT_NAME = Object.fromEntries(CATS.map(c => [c.key, c.name]));
export const STATUS = { done: 'Đã thi công', none: 'Chưa thi công', cast: 'Đã đúc – nằm tại bãi' };
export const SRC_LABEL = { bang: 'Theo bảng tổng hợp', banve: 'Đọc sơ bộ từ bản vẽ', minhhoa: 'Minh họa – cần cập nhật', nguoidung: 'Người dùng cập nhật' };
export const DOC_STATUS = ['Chưa có hồ sơ', 'Đang lập', 'Đã nộp TVGS', 'Đã duyệt', 'Cần bổ sung'];

export function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 8); }

// ---------------------------------------------------------------------------
// Bảng tổng hợp (giữ nguyên theo nguồn)
//   sup: [tên mố/trụ, số cọc, kiểu tên cọc]  – kiểu tên: số nguyên = đánh số liên tục "C<n>"
//        hoặc chuỗi tiền tố, ví dụ 'CM1-' → CM1-1…CM1-n
//   girders: số phiến dầm mỗi nhịp theo đơn nguyên ('' = toàn cầu, T = trái, P = phải)
// ---------------------------------------------------------------------------
const seq = (pre, from, to, n, start, step) => Array.from({ length: to - from + 1 }, (_, i) => [`${pre}${from + i}`, n, start + i * step]);
const SPEC = [
  {
    id: 'CT1', stt: 1, name: 'Cầu Cửa Tây 1', km: 'Km42+652,00',
    girderNote: 'Đơn nguyên trái: 7 phiến dầm; đơn nguyên phải: 5 phiến dầm',
    sup: [['M1-T', 6, 1], ['M2-T', 7, 7], ['M1-P', 6, 14], ['M2-P', 6, 20]],
    pda: ['M1-P'], khoanMun: 4, girders: { T: 7, P: 5 },
  },
  {
    id: 'GR1', stt: 2, name: 'Cầu Gròi 1', km: 'Km43+834,54',
    girderNote: '10 phiến dầm/nhịp; 10×9 = 90 phiến dầm',
    sup: [['M1', 14, 1], ...seq('T', 1, 8, 6, 15, 6).map(([t, n, s]) => [t + '-T', n, s]), ...seq('T', 1, 8, 6, 63, 6).map(([t, n, s]) => [t + '-P', n, s]), ['M2', 14, 111]],
    pda: ['M2'], khoanMun: 10, girders: { T: 5, P: 5 },
  },
  {
    id: 'AP1', stt: 3, name: 'Cầu An Phong 1', km: 'Km48+936,50',
    girderNote: '10 phiến dầm/nhịp; 10×4 = 40 phiến dầm',
    sup: [['M1', 14, 1], ...seq('T', 1, 3, 6, 15, 6).map(([t, n, s]) => [t + '-T', n, s]), ...seq('T', 1, 3, 6, 33, 6).map(([t, n, s]) => [t + '-P', n, s]), ['M2', 14, 51]],
    pda: [], khoanMun: 8, girders: { T: 5, P: 5 },
  },
  {
    id: 'AH', stt: 4, name: 'Cầu vượt An Hòa', km: 'Km52+357',
    girderNote: '24 dầm', sup: [['M1', 16, 'CM1-'], ['M2', 16, 'CM2-']],
    pda: ['M1-P'], khoanMun: 2, saSec: 3, girders: { '': 24 }, width: 25, girderType: 'slab',
  },
  {
    id: 'AQ', stt: 5, name: 'Cầu vượt An Quý', km: 'Km53+915',
    girderNote: '24 dầm', sup: [['M1', 14, 'CM1-'], ['M2', 14, 'CM2-']],
    pda: ['M1-P'], khoanMun: 2, saSec: 3, girders: { '': 24 }, width: 25, girderType: 'slab',
  },
  {
    id: 'SB', stt: 6, name: 'Cầu Sông Ba', km: 'Km55+004,00',
    girderNote: '10 phiến dầm/nhịp; 17×10 = 170 phiến dầm',
    sup: [['M1', 16, 1], ['T1', 12, 17], ['T2', 12, 29], ['T3', 12, 41], ['T4', 12, 53], ['T5', 12, 65], ['T6', 12, 77], ['T7', 12, 89], ['T8', 12, 101], ['T9', 12, 113],
      ['T10', 16, 125], ['T11', 16, 141], ['T12', 16, 157], ['T13', 16, 173], ['T14', 12, 189], ['T15', 12, 201], ['T16', 10, 213], ['M2', 12, 223]],
    pda: ['M1', 'T13', 'M2'], khoanMun: 18, girders: { '': 10 }, width: 24.6,
    pileL: { M1: 9, T1: 6, T2: 9, T3: 6, T4: 10, T5: 9.5, T6: 8.5, T7: 13, T8: 10, T9: 11, T10: 6, T11: 6, T12: 6, T13: 6, T14: 6, T15: 11, T16: 12.5, M2: 15 },
    spanL: [39.1, 40, 40], spanLsrc: 'banve',
    H: { T10: 16, T11: 16, T12: 16, T13: 16 },
  },
  {
    id: 'TD', stt: 7, name: 'Cầu Tầu Dầu', km: 'Km57+781',
    girderNote: '10 phiến dầm/nhịp; 6×10 = 60 phiến dầm',
    sup: [['M1', 16, 1], ['T1', 12, 17], ['T2', 12, 29], ['T3', 12, 41], ['T4', 12, 53], ['T5', 12, 65], ['M2', 16, 77]],
    pda: ['M2'], khoanMun: 7, saSec: { M2: 3 }, girders: { '': 10 }, width: 24.6,
  },
  {
    id: 'AP2', stt: 8, name: 'Cầu An Phong 2', km: 'Km50+322,90',
    girderNote: '1 dầm hộp bản rỗng dài 46,6 m', sup: [['M1', 6, 'CM1-'], ['M2', 6, 'CM2-']],
    pda: ['M1'], khoanMun: 2, saSec: 3, girders: { '': 1 }, width: 12, girderType: 'box', spanL: [46.6], spanLsrc: 'bang',
  },
  {
    id: 'DT667', stt: 9, name: 'Cầu ĐT.667', km: 'Km4+422 – ĐT.667',
    girderNote: '1×15 (số phiến dầm chưa có trong bảng – cần cập nhật)', sup: [['M1', 6, 'CM1-'], ['M2', 6, 'CM2-']],
    pda: ['M1'], khoanMun: 2, saSec: 3, girders: { '': 1 }, girdersSrc: 'minhhoa', width: 12, girderType: 'box', spanL: [15], spanLsrc: 'bang',
  },
];
export const DEFAULT_IDS = SPEC.map(b => b.id);
// danh sách cầu của dự án đang mở – mảng "sống" (thay đổi tại chỗ khi nhập dự án mới)
export const BRIDGE_IDS = [...DEFAULT_IDS];
export function setBridgeIds(list) { BRIDGE_IDS.splice(0, BRIDGE_IDS.length, ...list); }
// số mặt cắt siêu âm / 1 cọc theo "Bảng tổng hợp các cầu trên tuyến" (mặc định 6)
export function saSecOf(bridgeId, sup) {
  if (sup.saSec) return +sup.saSec;
  const sp = SPEC.find(x => x.id === bridgeId)?.saSec;
  return typeof sp === 'number' ? sp : (sp?.[sup.id] ?? sp?.[sup.base] ?? 6);
}

// Sông Ba: số liệu PDA theo bảng đã cung cấp
const PDA_SB = { M1: [6464.90, 9697.35, 8968.50], M2: [5344.90, 8017.35, 7088.90], T13: [4318.00, 6477.00, 7592.00] };

const baseOf = n => n.replace(/-(T|P)$/, '');
const sideOf = n => (n.match(/-(T|P)$/) || [, ''])[1];
const posOrder = b => (b === 'M1' ? 0 : b === 'M2' ? 1000 : Number(b.slice(1)));

export function defaultBridge(spec) {
  const split = spec.sup.some(([n]) => sideOf(n));
  const supports = spec.sup.map(([name, piles, start, x = {}]) => {
    const isAb = name.startsWith('M');
    const sup = {
      id: name, base: baseOf(name), side: sideOf(name), kind: isAb ? 'abutment' : 'pier',
      piles, pileStart: start, d: x.d ?? 1.2,
      L: x.L ?? spec.pileL?.[baseOf(name)] ?? 10,
      H: x.H ?? (isAb ? 6 : (spec.H?.[name] ?? 8)),
      ...(x.pileFmt ? { pileFmt: x.pileFmt } : {}), ...(x.segs ? { segs: x.segs } : {}),
      src: { piles: 'bang', names: 'bang', L: x.L != null || spec.pileL ? 'bang' : 'minhhoa', H: x.H != null ? 'bang' : 'minhhoa', d: x.d != null || spec.pileL ? 'bang' : 'minhhoa' },
    };
    const sec = x.saSec ?? (typeof spec.saSec === 'number' ? spec.saSec : spec.saSec?.[name]);
    if (sec) sup.saSec = +sec;
    return sup;
  });
  const bases = [...new Set(supports.map(s => s.base))].sort((a, b) => posOrder(a) - posOrder(b));
  const spans = [];
  for (let i = 0; i < bases.length - 1; i++) {
    const known = spec.spanL?.[i];
    const L = known ?? spec.spanL?.[spec.spanL.length - 1] ?? (spec.id === 'SB' ? 40 : spec.width >= 25 ? 30 : 33);
    spans.push({ id: 'N' + (i + 1), from: bases[i], to: bases[i + 1], L, src: known != null ? (spec.spanLsrc || 'banve') : 'minhhoa' });
  }
  return {
    id: spec.id, stt: spec.stt, name: spec.name, km: spec.km, girderNote: spec.girderNote,
    split, supports, spans,
    girders: { ...spec.girders }, girdersSrc: spec.girdersSrc || 'bang',
    girderType: spec.girderType || 'I',
    lineWidth: spec.width || 12, widthSrc: spec.widthSrc || 'minhhoa', lineGap: 0.6,
    pda: spec.pda, khoanMun: { total: spec.khoanMun, done: 0, note: '' },
    pileOverrides: {},
  };
}
export function defaultProject() {
  return {
    projectName: 'Dự án đường bộ cao tốc Quy Nhơn – Pleiku – theo dõi tiến độ 9 cầu',
    shortName: 'CAO TỐC QUY NHƠN – PLEIKU',
    orgHeader: 'LAS-XD 58.042 · Công ty CP TVXD Hoàng Long',
    orgReport: 'PHÒNG THÍ NGHIỆM LAS-XD 58.042 – CÔNG TY CP TVXD HOÀNG LONG',
    signers: 'Người lập; Cán bộ kỹ thuật; Tư vấn giám sát',
    rules: { saDays: 6, pdaDays: 21 },
    logo: '',
    colors: { done: '#d62828', none: '#b8c1cb', cast: '#f0a020', tested: '#2fa84f' },
    global: { girderH: 1.75, capBeamH: 2.7, capBeamL: 3.3, pileCapH: 2.0, topLevel: 22 },
  };
}
export function defaultBridges() { return Object.fromEntries(SPEC.map(s => [s.id, { config: defaultBridge(s), prog: {}, cast: {}, sa: {}, pda: {}, km: {} }])); }

// dòng thí nghiệm PDA cho các cầu (theo danh sách vị trí PDA trong cấu hình cầu)
export function pileTestsFor(cfgs) {
  return cfgs.flatMap(c => (c.pda || []).map(loc => ({ id: uid(), bridge: c.id, loc, dia: 'D' + String(c.supports.find(s => s.id === loc)?.d ?? 1.2).replace('.', ',') + 'm', count: 1, noiLuc: '', taiTrongTN: '', sucChiuTai: '', method: 'PDA', pileCode: '', testDate: '', unitOrg: '', result: '', docStatus: DOC_STATUS[0], note: '' })));
}
export function defaultPileTests() {
  const out = [];
  for (const s of SPEC) for (const loc of s.pda) {
    const v = s.id === 'SB' ? PDA_SB[loc] : null;
    out.push({
      id: uid(), bridge: s.id, loc, dia: 'D1,2m', count: 1, noiLuc: v ? v[0] : '', taiTrongTN: v ? v[1] : '', sucChiuTai: v ? v[2] : '', method: 'PDA',
      pileCode: '', testDate: '', unitOrg: '', result: '', docStatus: DOC_STATUS[0], note: v ? '' : 'Chỉ tiêu chưa có trong bảng tổng hợp – nhập bổ sung',
    });
  }
  return out;
}

// ---------------------------------------------------------------------------
// Sinh cấu kiện + hình học (sơ đồ minh họa)
// ---------------------------------------------------------------------------
// Tên cọc: mặc định theo bảng (pileStart: số → C15, C16…; chuỗi → CM1-1, CM1-2…).
// Người dùng đặt lại (pileFmt): cụm số CUỐI trong mẫu là số thứ tự tăng dần, giữ số chữ số 0 đứng đầu
//   "C15" → C15, C16 … · "T1-C01" → T1-C01, T1-C02 … · "C1-T" → C1-T, C2-T … · "CM1-" (không có số) → CM1-1, CM1-2 …
export function pileFmtNames(fmt, n) {
  const f = String(fmt || '').trim(), m = f.match(/^(.*?)(\d+)(\D*)$/);
  return Array.from({ length: n }, (_, i) => m ? m[1] + String(+m[2] + i).padStart(m[2].length, '0') + m[3] : f + (i + 1));
}
export function pileNames(s) {
  if (s.pileFmt) return pileFmtNames(s.pileFmt, s.piles);
  return Array.from({ length: s.piles }, (_, i) => typeof s.pileStart === 'number' ? `C${s.pileStart + i}` : `${s.pileStart}${i + 1}`);
}
export const bodySegs = s => Math.max(1, Math.min(12, Math.round(+s.segs || 3)));
export function pileRangeText(s) { const n = pileNames(s); return n.length ? `${n[0]} đến ${n[n.length - 1]}` : ''; }

// đường kính cột trụ tròn theo bề rộng đơn nguyên (cân đối với xà mũ, bệ)
const pierD = W => Math.min(3.4, Math.max(2.0, W * 0.2));
export function buildComponents(cfg, G) {
  const comps = [], labels = [];
  const lw = Number(cfg.lineWidth) || 12, gap = cfg.lineGap ?? 0.6;
  const totalW = cfg.split ? 2 * lw + gap : lw;
  const sideZ = side => (side === 'T' ? -(lw + gap) / 2 : side === 'P' ? (lw + gap) / 2 : 0);
  const sideW = side => (side ? lw : totalW);
  // vị trí dọc cầu
  const xs = {}; let x = 0;
  const bases = [...new Set(cfg.supports.map(s => s.base))].sort((a, b) => posOrder(a) - posOrder(b));
  bases.forEach((b, i) => { xs[b] = x; if (i < cfg.spans.length) x += Number(cfg.spans[i].L) || 30; });
  const first = bases[0], last = bases[bases.length - 1];

  const gzOf = side => Object.entries(cfg.girders).filter(([sd]) => !side || !sd || sd === side).flatMap(([sd, nG]) => { const Wl = sideW(sd), z0 = sideZ(sd), spc = Wl / nG; return Array.from({ length: nG }, (_, k) => z0 + (k - (nG - 1) / 2) * spc); });
  for (const s of cfg.supports) {
    const sx = xs[s.base], zc = sideZ(s.side), W = sideW(s.side);
    const isAb = s.kind === 'abutment';
    const H = Number(s.H) || 8;
    const capTop = isAb ? G.topLevel - H : G.topLevel - G.capBeamH - H;
    const loc = s.id, sideTxt = s.side === 'T' ? ' (đơn nguyên trái)' : s.side === 'P' ? ' (đơn nguyên phải)' : '';
    const kindTxt = isAb ? 'mố' : 'trụ';
    // bố trí cọc: 2 hàng theo dọc cầu (3 hàng nếu > 24 cọc), rải theo bề rộng
    const n = Math.max(0, Number(s.piles) || 0);
    const rows = n <= 3 ? 1 : n > 24 ? 3 : 2;
    const cols = Math.ceil(n / rows) || 1;
    const sz = cols > 1 ? Math.min(3.6, (W - 2.4) / (cols - 1)) : 0, sxp = 3.0;
    const capL = (rows - 1) * sxp + 2.6, capW = Math.max((cols - 1) * sz + 2.6, Math.min(W, 6));
    const names = pileNames(s);
    names.forEach((pn, i) => {
      const r = Math.floor(i / cols), c = i % cols;
      const ov = cfg.pileOverrides[pn] || {};
      const L = Number(ov.L ?? s.L) || 0, d = Number(ov.d ?? s.d) || 1.2;
      const px = sx + (r - (rows - 1) / 2) * sxp * (isAb && s.base === first ? -1 : 1);
      const pz = zc + (c - (Math.min(cols, n - r * cols) - 1) / 2) * sz;
      comps.push({ code: pn, type: 'pile', cat: 'pile', loc, name: `Cọc ${pn} – ${kindTxt} ${loc}`, info: `D${String(d).replace('.', ',')} m · L=${String(L).replace('.', ',')} m`, cyl: [px, capTop - G.pileCapH - L / 2, pz, d, L], src: ov.L != null ? 'nguoidung' : s.src.L });
    });
    comps.push({ code: `${loc}-BE`, type: 'cap', cat: 'cap', loc, name: `Bệ ${kindTxt} ${loc}${sideTxt}`, boxes: [[sx, capTop - G.pileCapH / 2, zc, capL, G.pileCapH, capW]] });
    // thân: số đốt theo cấu hình (mặc định 3)
    const NS = bodySegs(s);
    for (let k = 1; k <= NS; k++) {
      const h = H / NS, y = capTop + h * (k - 0.5);
      let boxes;
      if (isAb) {
        const dir = s.base === first ? -1 : 1;
        boxes = [[sx, y, zc, 1.6, h, W]];
        // tường cánh (minh họa)
        for (const sg of [-1, 1]) boxes.push([sx + dir * 2.9, y, zc + sg * (W / 2 - 0.22), 4.2, h, 0.45]);
      } else {
        // thân trụ: 1 cột tròn đặc (đường kính theo bề rộng đơn nguyên), đốt nối tiếp theo chiều cao
        const D = pierD(W);
        comps.push({ code: `${loc}-TD${k}`, type: 'body', cat: 'body', loc, name: `Thân ${kindTxt} ${loc}${sideTxt} – đốt ${k}`, boxes: [], cols: [[sx, y, zc, D, h - 0.03]] });
        continue;
      }
      comps.push({ code: `${loc}-TD${k}`, type: 'body', cat: 'body', loc, name: `Thân ${kindTxt} ${loc}${sideTxt} – đốt ${k}`, boxes });
    }
    // xà mũ: 2 phần (đợt 1 dưới, đợt 2 trên). Trụ: xà mũ dạng "đầu búa" (phần 1 vát hình thang trên cột tròn).
    // Gối cầu (tấm cao su) dưới từng dầm + khối chống động đất ở 2 đầu xà mũ – minh họa.
    const gz = gzOf(s.side).filter(z => Math.abs(z - zc) <= W / 2 + 0.01), pad = (x, z) => [x, G.topLevel + 0.15, z, 0.55, 0.28, 0.55];
    for (let k = 1; k <= 2; k++) {
      let boxes, prisms, rbox;
      if (isAb) {
        const dir = s.base === first ? -1 : 1;
        boxes = k === 1 ? [[sx + dir * 0.2, G.topLevel - 0.6, zc, 2.4, 1.2, W], ...gz.map(z => pad(sx - dir * 0.55, z))] : [[sx + dir * 1.15, G.topLevel + 0.3 + G.girderH / 2, zc, 0.5, G.girderH + 0.6, W]];
      } else {
        const h = G.capBeamH / 2, D = pierD(W), Wt = W - 0.3, yb = G.topLevel - G.capBeamH, CL = Math.max(G.capBeamL, D + 0.6);
        if (k === 1) {
          const wb = Math.min(Wt, D + 0.8);
          prisms = [{ x: sx, t: CL, pts: [[zc - wb / 2, yb], [zc + wb / 2, yb], [zc + Wt / 2, yb + h * 0.55], [zc + Wt / 2, yb + h - 0.02], [zc - Wt / 2, yb + h - 0.02], [zc - Wt / 2, yb + h * 0.55]] }];
          boxes = []; rbox = [[sx, yb + h / 2, zc, CL, h - 0.02, Wt]];
        } else {
          boxes = [[sx, yb + h * 1.5, zc, CL, h - 0.02, Wt], ...gz.flatMap(z => [pad(sx - (CL / 2 - 0.6), z), pad(sx + (CL / 2 - 0.6), z)]),
            ...[-1, 1].map(sg => [sx, G.topLevel + 0.4, zc + sg * (Wt / 2 - 0.3), CL * 0.5, 0.8, 0.5])];
        }
      }
      comps.push({ code: `${loc}-XM${k}`, type: 'capbeam', cat: 'capbeam', loc, name: `Xà mũ ${kindTxt} ${loc}${sideTxt} – phần ${k}`, boxes, ...(prisms ? { prisms, rbox } : {}) });
    }
    labels.push({ text: loc, x: sx, z: zc, kind: isAb ? 'ab' : 'pier' });
  }

  // nhịp: dầm theo đơn nguyên + bản mặt cầu
  const lines = Object.entries(cfg.girders); // [[side, n]]
  const y0 = G.topLevel + 0.3;
  const yardZ0 = totalW / 2 + 16;
  let yardIdx = 0; const yardGap = cfg.girderType === 'slab' ? 1.5 : cfg.girderType === 'superT' ? 3.2 : 2.4;
  const totalGirders = lines.reduce((a, [, n]) => a + n, 0);
  cfg.spans.forEach((sp, i) => {
    const x0 = xs[sp.from], x1 = xs[sp.to];
    if (x0 == null || x1 == null) return;
    const a = x0 + (sp.from === first ? 1.3 : 0.5), b = x1 - (sp.to === last ? 1.3 : 0.5);
    const len = b - a, cx = (a + b) / 2;
    yardIdx = 0;
    for (const [side, nG] of lines) {
      const W = sideW(side), zc = sideZ(side), spacing = W / nG;
      const pre = side ? `${sp.id}-${side}` : sp.id;
      for (let k = 0; k < nG; k++) {
        const code = `${pre}-D${k + 1}`;
        const z = zc + (k - (nG - 1) / 2) * spacing;
        comps.push({
          code, type: 'girder', cat: 'girder', loc: sp.id, side,
          name: `Dầm ${k + 1}${side ? (side === 'T' ? ' đơn nguyên trái' : ' đơn nguyên phải') : ''} – nhịp ${sp.id} (${sp.from}–${sp.to})`,
          info: `nhịp ${String(sp.L).replace('.', ',')} m`, len,
          girder: [cx, y0 + G.girderH / 2, z, len, G.girderH, Math.min(1, spacing * 0.92), cfg.girderType],
          yard: { x: cx, z: -(yardZ0 + (yardIdx++) * (cfg.girderType === 'box' ? Math.max(spacing, 6) : yardGap)), len, label: `D${k + 1}${side}` },
        });
      }
      const yd = y0 + G.girderH + 0.22;
      comps.push({ code: `${pre}-BMC`, type: 'deck', cat: 'deck', loc: sp.id, side, name: `Bản mặt cầu nhịp ${sp.id}${side ? (side === 'T' ? ' – đơn nguyên trái' : ' – đơn nguyên phải') : ''}`,
        boxes: [[cx, y0 + G.girderH + 0.11, zc, len, 0.22, W], ...[-1, 1].map(sg => [cx, yd + 0.5, zc + sg * (W / 2 - 0.25), len, 1.0, 0.5])] });
    }
    labels.push({ text: sp.id, x: (x0 + x1) / 2, z: 0, kind: 'span' });
  });
  return { comps, labels, xs, totalW, yardZ0, yardDepth: Math.max(totalGirders * yardGap, 6), length: x, ends: [[xs[first], -1], [xs[last], 1]], roadY: y0 + G.girderH + 0.22 };
}

// ---------------------------------------------------------------------------
// Dữ liệu mẫu để thử (có thể xóa trong Cài đặt)
// ---------------------------------------------------------------------------
const pad2 = n => String(n);
function addDays(iso, n) { const d = new Date(iso + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }
export function sampleData(bridges) {
  const set = (b, store, code, date) => { bridges[b][store][code] = { done: true, date, note: '' }; };
  // Cầu Sông Ba
  for (let i = 1; i <= 8; i++) set('SB', 'prog', `C${i}`, addDays('2026-11-02', i * 3));
  for (let i = 17; i <= 21; i++) set('SB', 'prog', `C${i}`, addDays('2026-11-09', (i - 17) * 3));
  for (let k = 1; k <= 10; k++) set('SB', 'cast', `N1-D${k}`, addDays('2026-10-20', k * 3));
  // Cầu Gròi 1: mố M1, trụ T1-T xong phần dưới; nhịp N1 đã lắp dầm trái, dầm phải còn ở bãi
  for (let i = 1; i <= 20; i++) set('GR1', 'prog', `C${i}`, addDays('2026-09-01', i * 2));
  for (let i = 63; i <= 68; i++) set('GR1', 'prog', `C${i}`, addDays('2026-09-20', (i - 63) * 2));
  ['M1', 'T1-T', 'T1-P'].forEach((l, j) => {
    set('GR1', 'prog', `${l}-BE`, addDays('2026-10-05', j * 4));
    for (let k = 1; k <= 3; k++) set('GR1', 'prog', `${l}-TD${k}`, addDays('2026-10-12', j * 4 + k * 3));
    for (let k = 1; k <= 2; k++) set('GR1', 'prog', `${l}-XM${k}`, addDays('2026-10-28', j * 3 + k * 3));
  });
  for (const s of ['T', 'P']) for (let k = 1; k <= 5; k++) set('GR1', 'cast', `N1-${s}-D${k}`, addDays('2026-10-01', k * 2 + (s === 'P' ? 1 : 0)));
  for (let k = 1; k <= 5; k++) set('GR1', 'prog', `N1-T-D${k}`, addDays('2026-11-20', k));
  set('GR1', 'prog', 'N1-T-BMC', '2026-11-30');
  // siêu âm / khoan mùn mẫu
  for (let i = 1; i <= 14; i++) set('GR1', 'sa', `C${i}`, '2026-10-02');
  for (let i = 63; i <= 68; i++) set('GR1', 'sa', `C${i}`, '2026-10-06');
  set('GR1', 'km', 'C1', '2026-10-02'); set('GR1', 'km', 'C14', '2026-10-02');
  // Cầu Cửa Tây 1
  for (let i = 1; i <= 13; i++) set('CT1', 'prog', `C${i}`, addDays('2026-10-01', i * 2));
  for (let i = 7; i <= 13; i++) set('CT1', 'sa', `C${i}`, '2026-11-03');
  return bridges;
}
