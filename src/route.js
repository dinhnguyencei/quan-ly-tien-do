// ============================================================================
//  TOÀN TUYẾN (gói XL-02 Km39+740 – Km60+000, cao tốc Quy Nhơn – Pleiku)
//  Hình dạng tuyến số hóa từ bình đồ hướng tuyến (15.10.2026), mỗi điểm cách 50 m lý trình.
//  Hạng mục bổ sung cho dự án QN-PLK: Hầm An Khê, đường (tuyến chính).
// ============================================================================
import { parseKm, ROAD_KEYS } from './tunnel.js';

export const ROUTE_CH0 = 39740, ROUTE_CH1 = 60000;
const P = [[0,0],[26,11],[58,26],[97,44],[142,66],[186,89],[230,113],[274,136],[318,160],[362,184],[406,208],[450,231],[494,255],[538,279],[582,302],[626,326],[670,350],[715,373],[759,397],[803,421],[847,444],[891,468],[935,492],[979,515],[1023,539],[1067,563],[1111,587],[1155,610],[1199,634],[1243,658],[1287,682],[1331,705],[1375,729],[1419,753],[1463,776],[1507,800],[1551,823],[1595,847],[1639,871],[1683,894],[1727,918],[1771,942],[1815,965],[1859,989],[1903,1013],[1947,1037],[1991,1060],[2036,1084],[2080,1108],[2124,1132],[2168,1155],[2212,1179],[2256,1203],[2300,1226],[2344,1250],[2388,1274],[2432,1297],[2476,1321],[2520,1345],[2564,1369],[2608,1392],[2652,1416],[2696,1440],[2740,1464],[2784,1487],[2828,1511],[2872,1534],[2916,1558],[2961,1580],[3006,1602],[3051,1624],[3096,1644],[3142,1663],[3189,1682],[3236,1699],[3283,1715],[3331,1729],[3379,1742],[3428,1753],[3477,1762],[3526,1771],[3575,1777],[3625,1784],[3675,1790],[3724,1796],[3774,1802],[3823,1809],[3873,1815],[3923,1820],[3972,1824],[4022,1826],[4072,1826],[4122,1825],[4172,1822],[4221,1817],[4271,1811],[4320,1804],[4370,1796],[4419,1786],[4467,1776],[4516,1764],[4564,1751],[4612,1736],[4659,1721],[4706,1703],[4753,1685],[4798,1665],[4844,1645],[4889,1623],[4933,1600],[4978,1577],[5021,1553],[5064,1527],[5107,1501],[5149,1474],[5190,1446],[5231,1417],[5270,1386],[5309,1355],[5347,1322],[5384,1289],[5420,1255],[5456,1220],[5491,1184],[5525,1148],[5559,1111],[5593,1074],[5626,1037],[5659,999],[5692,962],[5726,925],[5759,887],[5792,850],[5826,813],[5859,776],[5893,738],[5926,701],[5959,664],[5992,626],[6025,589],[6059,552],[6093,515],[6127,478],[6161,442],[6196,406],[6231,371],[6267,336],[6304,302],[6340,268],[6378,235],[6416,202],[6454,171],[6494,140],[6534,111],[6575,82],[6616,54],[6659,28],[6701,2],[6745,-23],[6788,-48],[6832,-71],[6877,-94],[6922,-116],[6967,-137],[7013,-156],[7059,-175],[7106,-193],[7153,-210],[7200,-226],[7248,-242],[7296,-256],[7344,-269],[7392,-280],[7441,-291],[7490,-301],[7539,-310],[7589,-318],[7638,-325],[7688,-332],[7737,-337],[7787,-343],[7837,-347],[7887,-352],[7936,-356],[7986,-360],[8036,-364],[8086,-368],[8136,-372],[8186,-375],[8236,-379],[8285,-382],[8335,-385],[8385,-388],[8435,-391],[8485,-394],[8535,-397],[8585,-401],[8635,-404],[8685,-407],[8734,-411],[8784,-414],[8834,-418],[8884,-422],[8934,-425],[8984,-429],[9034,-432],[9083,-436],[9133,-439],[9183,-442],[9233,-446],[9283,-450],[9333,-455],[9382,-460],[9432,-465],[9482,-471],[9531,-477],[9581,-484],[9630,-491],[9680,-498],[9729,-505],[9779,-513],[9828,-521],[9878,-529],[9927,-538],[9976,-547],[10025,-556],[10074,-566],[10123,-576],[10172,-587],[10221,-598],[10269,-609],[10318,-620],[10367,-631],[10415,-643],[10464,-655],[10512,-667],[10561,-680],[10609,-693],[10657,-706],[10705,-720],[10753,-734],[10801,-748],[10849,-762],[10897,-776],[10945,-790],[10993,-804],[11041,-818],[11089,-833],[11136,-848],[11184,-864],[11231,-880],[11278,-897],[11325,-914],[11372,-930],[11420,-946],[11467,-961],[11515,-976],[11563,-990],[11611,-1003],[11660,-1015],[11709,-1026],[11757,-1036],[11806,-1046],[11855,-1055],[11905,-1065],[11954,-1074],[12003,-1084],[12052,-1094],[12101,-1103],[12150,-1112],[12199,-1120],[12249,-1128],[12298,-1134],[12348,-1139],[12398,-1144],[12447,-1148],[12497,-1151],[12547,-1153],[12597,-1154],[12647,-1153],[12697,-1151],[12747,-1148],[12796,-1145],[12846,-1143],[12896,-1141],[12946,-1140],[12996,-1141],[13046,-1142],[13095,-1143],[13145,-1144],[13195,-1145],[13245,-1145],[13295,-1145],[13345,-1145],[13395,-1145],[13445,-1146],[13495,-1147],[13545,-1146],[13595,-1145],[13645,-1143],[13695,-1140],[13744,-1138],[13794,-1138],[13843,-1140],[13892,-1144],[13941,-1152],[13989,-1161],[14038,-1171],[14087,-1180],[14136,-1186],[14186,-1190],[14235,-1192],[14285,-1191],[14335,-1188],[14384,-1183],[14434,-1176],[14483,-1168],[14532,-1161],[14582,-1153],[14631,-1146],[14680,-1141],[14730,-1139],[14780,-1138],[14830,-1137],[14880,-1137],[14930,-1137],[14980,-1135],[15029,-1133],[15079,-1130],[15129,-1129],[15179,-1128],[15229,-1129],[15279,-1131],[15328,-1133],[15378,-1136],[15428,-1139],[15478,-1141],[15528,-1143],[15578,-1145],[15628,-1146],[15678,-1148],[15728,-1150],[15778,-1151],[15828,-1153],[15878,-1155],[15928,-1157],[15978,-1160],[16028,-1163],[16078,-1166],[16127,-1169],[16177,-1172],[16227,-1175],[16277,-1178],[16327,-1180],[16377,-1183],[16427,-1185],[16477,-1187],[16527,-1189],[16577,-1190],[16627,-1192],[16677,-1193],[16727,-1196],[16777,-1198],[16826,-1201],[16876,-1204],[16926,-1207],[16976,-1211],[17026,-1214],[17076,-1217],[17126,-1219],[17176,-1222],[17226,-1224],[17276,-1226],[17326,-1228],[17376,-1229],[17426,-1230],[17476,-1232],[17526,-1234],[17575,-1236],[17625,-1239],[17675,-1242],[17725,-1245],[17775,-1249],[17825,-1252],[17875,-1255],[17925,-1258],[17975,-1260],[18025,-1263],[18075,-1265],[18124,-1267],[18174,-1268],[18224,-1270],[18274,-1271],[18324,-1274],[18374,-1277],[18424,-1280],[18474,-1285],[18523,-1291],[18573,-1297],[18622,-1305],[18671,-1314],[18721,-1323],[18769,-1333],[18811,-1342],[18846,-1351],[18874,-1357],[18880,-1358]];
const CH = P.map((_, i) => (i < P.length - 1 ? ROUTE_CH0 + 50 * i : ROUTE_CH1));
// vị trí mặt bằng (m; x về phía Đông, y về phía Bắc) tại lý trình ch
export function routeXY(ch) {
  const c = Math.max(ROUTE_CH0, Math.min(ROUTE_CH1, ch));
  let i = Math.min(P.length - 2, Math.floor((c - ROUTE_CH0) / 50));
  while (i > 0 && CH[i] > c) i--;
  while (i < P.length - 2 && CH[i + 1] < c) i++;
  const t = (c - CH[i]) / ((CH[i + 1] - CH[i]) || 1);
  return [P[i][0] + (P[i + 1][0] - P[i][0]) * t, P[i][1] + (P[i + 1][1] - P[i][1]) * t];
}
// các lý trình lấy mẫu trong [a, b] (gồm 2 đầu và các điểm tuyến ở giữa)
export function routeSamples(a, b) {
  const out = [a];
  for (const c of CH) if (c > a + 1 && c < b - 1) out.push(c);
  out.push(b);
  return out;
}

// cầu nằm trên tuyến chính (không tính cầu vượt, cầu ngoài phạm vi gói thầu)
export function bridgeSpan(cfg) {
  const km = parseKm(String(cfg.km || '').split(/[–-]/)[0].replace(/[^\d+,.]/g, ''));
  if (km == null) return null;
  const L = (cfg.spans || []).reduce((a, s) => a + (+s.L || 0), 0) || 30;
  const over = /vượt/i.test(cfg.name || '');
  if (km < ROUTE_CH0 || km > ROUTE_CH1) return null;
  return { km, L, from: +(km - L / 2 - 8).toFixed(2), to: +(km + L / 2 + 8).toFixed(2), over };
}

// Hầm An Khê: 2 ống (hầm trái, hầm phải) Km39+800 – Km42+540, tim 2 ống cách 30 m, 9 ngách ngang cứu hỏa
// Mặt cắt theo bản vẽ "Hầm ngang cứu hỏa": vòm R5,6 m, mặt đường rộng ~11,25 m, đỉnh vòm cao ~8,07 m trên mặt đường
export const AK = { ch0: 39800, ch1: 42540, blockL: 12, gap: 30,
  cross: [39980, 40280, 40580, 40880, 41180, 41480, 41780, 42080, 42380],
  sec: { R1: 5.6, R2: 16, YB: -3.05, ctb: 0.19, bt: 0.28, roadHW: 4.5, walk: 0.85 } };
export function akTubeConfig(side) {
  const n = Math.round((AK.ch1 - AK.ch0) / AK.blockL), L = +((AK.ch1 - AK.ch0) / n).toFixed(4), T = side === 'T';
  return {
    supports: [], spans: [], pda: [], khoanMun: { total: 0, done: 0, note: '' }, girders: {}, pileOverrides: {},
    type: 'tunnel', id: T ? 'AK' : 'AK2', stt: T ? 'H1' : 'H2', name: T ? 'Hầm An Khê' : 'Hầm An Khê – hầm phải', tubeName: T ? 'Hầm trái' : 'Hầm phải',
    km: 'Km39+800 – Km42+540', ch0: AK.ch0, ch1: AK.ch1, side, twin: T ? 'AK2' : 'AK', gap: AK.gap, cross: [...AK.cross], sec: { ...AK.sec },
    items: ['exc', 'shot', 'wp', 'lining', 'ctb', 'btmd'], pres: [],
    blocks: Array.from({ length: n }, (_, i) => ({ name: 'Block ' + (i + 1), code: 'B' + (i + 1), L, t: 40 })),
    blocksNote: `Chia tạm ${n} block × ${L.toFixed(2)} m, vỏ dày 40 cm (chưa có bảng block thiết kế)`,
  };
}
export function qnplkExtras(bridgeCfgs) {
  const dummy = { supports: [], spans: [], pda: [], khoanMun: { total: 0, done: 0, note: '' }, girders: {}, pileOverrides: {} };
  const ak = akTubeConfig('T'), ak2 = akTubeConfig('P');
  const excl = [{ from: AK.ch0, to: AK.ch1, name: 'Hầm An Khê', kind: 'tunnel' }];
  for (const c of bridgeCfgs) { const b = bridgeSpan(c); if (b && !b.over) excl.push({ from: b.from, to: b.to, name: c.name, kind: 'bridge', ref: c.id }); }
  excl.sort((a, b) => a.from - b.from);
  const road = {
    ...dummy, type: 'road', id: 'ROAD', stt: 'Đ1', name: 'Đường cao tốc – tuyến chính', km: 'Km39+740 – Km60+000', ch0: ROUTE_CH0, ch1: ROUTE_CH1,
    items: [...ROAD_KEYS], excl, width: 24.75, blocks: [],
  };
  const blank = () => ({ prog: {}, cast: {}, sa: {}, pda: {}, km: {}, wp: {} });
  return { AK: { config: ak, ...blank() }, AK2: { config: ak2, ...blank() }, ROAD: { config: road, ...blank() } };
}

// Hầm chui dân sinh 6,5×4,5 m và nút giao liên thông trên tuyến (theo bảng vị trí)
export const UNDERPASSES = [45157.97, 46244.50, 46829.60, 47310.46, 47950.00, 48750.00, 51189.50, 51941.52, 52650.00, 53468.56, 56816.46, 57404.65, 58409.54, 59520.00, 60074.53].map(km => ({ km, w: 6.5, h: 4.5, name: 'Hầm chui dân sinh 6,5×4,5', ctr: [km < 49000 ? 'NBM' : km < 54000 ? '568' : 'DAC'] }));
export const INTERCHANGES = [{ km: 54300, name: 'Nút giao liên thông ĐT.667', road: 'ĐT.667' }];

// ---------------------------------------------------------------------------
// PHÂN KHAI NHÀ THẦU – gói XL02 (theo "Theo dõi chi tiết tình trạng hồ sơ TKBVTC")
// ext: true = nhà thầu KHÔNG theo dõi (NBM, Dacinco) – hạng mục chỉ do các nhà thầu này làm không tính vào % khối lượng
export const CTR = {
  DCG: { n: 'DCG', full: 'DCG', c: '#2563eb' },
  TH: { n: 'TH', full: 'TH', c: '#0891b2', partner: 'DCG' },          // liên danh cùng DCG đoạn I.1.1 → gộp vào DCG khi báo cáo
  '568': { n: '568', full: 'Nhà thầu 568', c: '#9333ea' },
  QK68: { n: 'QK68', full: 'Quốc Khánh 68', c: '#ea580c' },
  LSNS: { n: 'Liên Sơn – Newsky', full: 'Liên Sơn – Newsky', c: '#16a34a' },
  NBM: { n: 'NBM', full: 'Nắng Ban Mai (NBM)', c: '#94a3b8', ext: true },
  DAC: { n: 'Dacinco', full: 'Dacinco', c: '#a8a29e', ext: true },
};
// [từ, đến, nhà thầu, TVGS, mã hạng mục]
export const CTR_ROAD = [
  [39740, 43500, ['DCG', 'TH'], 'Thăng Long', 'I.1.1'], [43500, 45800, ['DCG'], 'Tedi North', 'I.1.2'], [45800, 48000, ['NBM'], 'Tedi North', 'I.1.3'],
  [48000, 50000, ['NBM', '568'], 'Tedi North', 'I.1.4'], [50000, 52000, ['NBM', '568'], 'Minh Vũ', 'I.1.5'], [52000, 54000, ['568'], 'Minh Vũ', 'I.1.6'],
  [54000, 56000, ['DAC'], 'Minh Vũ', 'I.1.7'], [56000, 58000, ['DAC'], 'Minh Vũ', 'I.1.8'], [58000, 60990.26, ['DAC'], 'Minh Vũ', 'I.1.9'],
];
export const CTR_BRIDGE = { CT1: ['DCG'], GR1: ['QK68'], AP1: ['568'], AP2: ['568'], AH: ['568'], AQ: ['568'], DT667: ['DCG'], SB: ['LSNS'], TD: ['568'] };
export const CTR_TVGS = { CT1: 'Thăng Long', GR1: 'Tedi North', AP1: 'Tedi North', AP2: 'Minh Vũ', AH: 'Minh Vũ', AQ: 'Minh Vũ', DT667: 'Minh Vũ', SB: 'Thăng Long', TD: 'Minh Vũ' };
export const CTR_TUNNEL = { AK: ['DCG'] };
export const ctrOwner = k => CTR[k]?.partner || k;
export const ctrTracked = list => (list || []).some(k => !CTR[k]?.ext);
export const ctrName = list => [...new Set((list || []).map(ctrOwner))].map(k => CTR[k]?.n || k).join(' + ');
// phân đoạn nhà thầu chính xác trên [a, b]: đoạn đường theo CTR_ROAD, ghi đè bằng phạm vi cầu / hầm (structs: [[từ, đến, list]])
// lane: 'T' | 'P' → chỉ lấy đoạn đường của làn đó (đoạn không ghi làn = cả 2 làn)
export function ctrIntervals(a, b, structs = [], lane = '') {
  let iv = CTR_ROAD.filter(x => !lane || !x[5] || x[5] === lane).map(([s, e, list, , code]) => [Math.max(s, a), Math.min(e, b), [...new Set(list.map(ctrOwner))], 'road', code]).filter(x => x[1] - x[0] > 0.5);
  for (const [s0, e0, list, kind] of structs) { const s = Math.max(s0, a), e = Math.min(e0, b); if (e - s < 0.5) continue; const nx = [];
    for (const x of iv) { if (x[1] <= s || x[0] >= e) { nx.push(x); continue; } if (x[0] < s) nx.push([x[0], s, x[2], x[3], x[4]]); if (x[1] > e) nx.push([e, x[1], x[2], x[3], x[4]]); }
    nx.push([s, e, [...new Set(list.map(ctrOwner))], kind]); iv = nx.sort((p, q) => p[0] - q[0]); }
  return iv;
}
// đoạn tuyến chỉ do nhà thầu không theo dõi thi công → loại khỏi khối lượng đường
export const CTR_EXCL_ROAD = CTR_ROAD.filter(s => !ctrTracked(s[2])).map(s => [s[0], s[1]]);

// ---------------------------------------------------------------------------
// DANH MỤC NHÀ THẦU SỬA ĐƯỢC (v5.21): lưu ở project.ctrCat trên máy chủ; chưa có → dùng phân khai mặc định ở trên.
// ctrCat = { list: { mã: { n, full, c, ext, partner, contact, phone } }, road: [{ from, to, list:[mã], tvgs, code, lane }],
//            bridge: { id: [mã] }, tunnel: { id: [mã] }, tvgs: { id: tên }, hc: { km: [mã] } }
const DEF = JSON.parse(JSON.stringify({ CTR, CTR_ROAD, CTR_BRIDGE, CTR_TUNNEL, CTR_TVGS, HC: UNDERPASSES.map(u => u.ctr) }));
export function ctrDefaultCat() {
  return { list: JSON.parse(JSON.stringify(DEF.CTR)), road: DEF.CTR_ROAD.map(([from, to, list, tvgs, code, lane]) => ({ from, to, list: [...list], tvgs: tvgs || '', code: code || '', lane: lane || '' })),
    bridge: JSON.parse(JSON.stringify(DEF.CTR_BRIDGE)), tunnel: JSON.parse(JSON.stringify(DEF.CTR_TUNNEL)), tvgs: { ...DEF.CTR_TVGS }, hc: Object.fromEntries(UNDERPASSES.map((u, i) => [String(u.km), [...DEF.HC[i]]])) };
}
const refill = (obj, src) => { for (const k of Object.keys(obj)) delete obj[k]; Object.assign(obj, JSON.parse(JSON.stringify(src))); };
export function ctrLoad(cat) {
  const c = cat && typeof cat === 'object' && cat.list && Object.keys(cat.list).length ? cat : null;
  refill(CTR, c ? c.list : DEF.CTR);
  CTR_ROAD.length = 0;
  if (c) for (const r of c.road || []) CTR_ROAD.push([+r.from, +r.to, (r.list || []).filter(k => CTR[k]), r.tvgs || '', r.code || '', r.lane || '']);
  else CTR_ROAD.push(...JSON.parse(JSON.stringify(DEF.CTR_ROAD)));
  CTR_ROAD.sort((x, y) => x[0] - y[0]);
  refill(CTR_BRIDGE, c ? c.bridge || {} : DEF.CTR_BRIDGE); refill(CTR_TUNNEL, c ? c.tunnel || {} : DEF.CTR_TUNNEL); refill(CTR_TVGS, c ? c.tvgs || {} : DEF.CTR_TVGS);
  UNDERPASSES.forEach((u, i) => { u.ctr = [...((c && c.hc?.[String(u.km)]) || DEF.HC[i])]; });
  CTR_EXCL_ROAD.length = 0; CTR_EXCL_ROAD.push(...CTR_ROAD.filter(s => !s[5] && s[2].length && !ctrTracked(s[2])).map(s => [s[0], s[1]]));
}
// kiểm tra phân đoạn đường: chồng lấn (lỗi – cùng làn hoặc có đoạn "cả 2 làn") và khoảng trống (lưu ý)
export function ctrCheck(road, ch0 = ROUTE_CH0, ch1 = ROUTE_CH1) {
  const errs = [], warns = [], R = road.map((r, i) => ({ ...r, i, from: +r.from, to: +r.to })).sort((a, b) => a.from - b.from);
  R.forEach(r => { if (!(r.to > r.from)) errs.push(`Dòng ${r.i + 1}: Km cuối phải lớn hơn Km đầu`); if (!r.list?.length) errs.push(`Dòng ${r.i + 1}: chưa chọn nhà thầu`); });
  for (let i = 0; i < R.length; i++) for (let j = i + 1; j < R.length; j++) {
    const a = R[i], b = R[j]; if (b.from >= a.to - 0.5) continue;
    if (a.lane && b.lane && a.lane !== b.lane) continue;
    errs.push(`Chồng lấn: dòng ${a.i + 1} (${fmtKmS(a.from)}–${fmtKmS(a.to)}${a.lane ? ' làn ' + a.lane : ''}) và dòng ${b.i + 1} (${fmtKmS(b.from)}–${fmtKmS(b.to)}${b.lane ? ' làn ' + b.lane : ''})`);
  }
  for (const L of ['T', 'P']) {
    const S = R.filter(r => !r.lane || r.lane === L).sort((a, b) => a.from - b.from); let at = ch0;
    for (const r of S) { if (r.from > at + 1) warns.push(`Khoảng trống làn ${L === 'T' ? 'trái' : 'phải'}: ${fmtKmS(at)}–${fmtKmS(r.from)} chưa giao nhà thầu`); at = Math.max(at, r.to); }
    if (at < ch1 - 1) warns.push(`Khoảng trống làn ${L === 'T' ? 'trái' : 'phải'}: ${fmtKmS(at)}–${fmtKmS(ch1)} chưa giao nhà thầu`);
  }
  return { errs, warns: [...new Set(warns)] };
}
const fmtKmS = m => { const k = Math.floor(m / 1000), r = m - k * 1000; return `Km${k}+${r.toFixed(0).padStart(3, '0')}`; };
