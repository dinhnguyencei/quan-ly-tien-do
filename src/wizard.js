// ================================================================ 6.4 – TRÌNH TẠO DỰ ÁN MỚI (tải khi cần)
// 5 bước: Loại & cách tạo → Thông tin chung → Hạng mục → Phụ trách → Xem lại & tạo.
// Từ mẫu: dựng dữ liệu theo ĐÚNG định dạng file mẫu Excel rồi chạy qua bộ đọc sẵn có (parseTemplate / parseTunnelWorkbook)
// → cùng một bộ kiểm tra lỗi với đường nhập Excel. Nhân bản: chép cấu hình hạng mục, KHÔNG chép số liệu tiến độ.
import { setHTML } from './ui/html';
import { parseTemplate, PROJ_FIELDS } from './template.js';
import { parseTunnelWorkbook, parseKm, fmtKm, ROAD_KEYS } from './tunnel.js';
import { AK } from './route.js';

let E = null;
export const STATIONS = ['Văn phòng TP.HCM', 'Quảng Ngãi', 'Gia Lai', 'Khánh Hòa', 'Vĩnh Long', 'Tây Ninh'];
export const PSTATUS = { active: 'Đang thi công', paused: 'Tạm dừng', done: 'Hoàn thành', archived: 'Lưu trữ (chỉ đọc)' };
const KINDS = { bridge: 'Dự án cầu', tunnel: 'Dự án hầm', mixed: 'Dự án hỗn hợp (cầu + hầm + đường)' };
// mẫu cầu: loại dầm, nhịp, số dầm/nhịp, bề rộng, số cọc mố/trụ, đường kính & chiều dài cọc
const BR_TPL = {
  superT: { label: 'Cầu dầm Super T', gt: 'superT', spans: 3, L: 38.3, gl: 6, width: 12, pa: 10, pp: 8, d: 1.2, pileL: 35 },
  I: { label: 'Cầu dầm I', gt: 'I', spans: 3, L: 33, gl: 5, width: 12, pa: 8, pp: 6, d: 1.2, pileL: 30 },
  slab: { label: 'Cầu dầm bản', gt: 'slab', spans: 2, L: 18, gl: 10, width: 12, pa: 6, pp: 6, d: 1.0, pileL: 25 },
};
const GT_LABEL = { superT: 'Super T', I: 'I', slab: 'bản', box: 'hộp' };
let W = null;

export function initWizard(env) { E = env; }
const esc = s => E.esc(s);
const $ = s => document.querySelector(s);
const v = id => ($('#' + id)?.value ?? '').trim();

function fresh() {
  return {
    step: 0, kind: 'bridge', src: 'tpl', clone: '',
    info: { name: '', short: '', code: '', owner: '', pkg: '', station: STATIONS[1], status: 'active', start: '', end: '', saDays: 6, pdaDays: 21 },
    bridges: [], tunnels: [], roads: [], pm: { email: '', name: '' }, res: null,
  };
}
export function openWizard() {
  W = fresh();
  addBridge('superT');
  render();
  $('#dlgHelp').showModal();
}

// ---------------------------------------------------------------- dòng hạng mục
const nextId = (L, pre) => { let k = L.length + 1; while (L.some(x => x.id === pre + k)) k++; return pre + k; };
function addBridge(t) { const p = BR_TPL[t]; W.bridges.push({ id: nextId(W.bridges, 'C'), name: '', km: '', ...p, label: undefined }); }
function addTunnel() { W.tunnels.push({ id: nextId(W.tunnels, 'H'), name: '', km0: '', km1: '', blockL: 12, t: 40 }); }
function addRoad() { W.roads.push({ id: nextId(W.roads, 'D'), name: '', km0: '', km1: '', width: 24.75 }); }

// ---------------------------------------------------------------- dựng dữ liệu theo định dạng file mẫu
function projRows() {
  const i = W.info, map = { projectName: i.name, shortName: i.short || i.name.toUpperCase(), saDays: i.saDays, pdaDays: i.pdaDays };
  return [['Mục', 'Giá trị'], ...PROJ_FIELDS.filter(([k]) => map[k] !== undefined && map[k] !== '').map(([k, n]) => [n, map[k]])];
}
// mố/trụ: M1, T1…T(n-1), M2; cọc đánh số liên tục C1, C2… qua các mố/trụ
function bridgeWorkbook() {
  const cau = [['STT', 'Mã', 'Tên', 'Lý trình', 'Loại dầm', 'Dầm/nhịp', '', 'Bề rộng', 'Nhịp', 'Khoan mùn', 'Ghi chú']], mt = [['Mã cầu', 'Mố/trụ', 'Số cọc', 'Cọc đầu', 'D', 'L', 'H', 'SA', 'PDA', 'Đốt']];
  W.bridges.forEach((b, k) => {
    cau.push([k + 1, b.id, b.name || b.id, b.km, GT_LABEL[b.gt] || 'I', +b.gl, '', +b.width, String(b.L), 0, '']);
    const n = Math.max(1, Math.round(+b.spans || 1)), sups = ['M1', ...Array.from({ length: n - 1 }, (_, j) => 'T' + (j + 1)), 'M2'];
    let c = 1;
    for (const s of sups) { const piles = Math.max(0, Math.round(+(s[0] === 'M' ? b.pa : b.pp) || 0)); mt.push([b.id, s, piles, piles ? c : '', +b.d, +b.pileL, '', '', '', '']); c += piles; }
  });
  return { '1_DU_AN': projRows(), '2_CAU': cau, '3_MO_TRU': mt };
}
function tunnelWorkbook(list) {
  const ham = [['Mã', 'Tên', 'Km đầu', 'Km cuối', 'Đã TC', 'Vị trí', '', 'Đoạn']], bl = [['Mã', 'Tên', 'L', 'Số', 'Dày']];
  for (const t of list) {
    ham.push([t.id, t.name || t.id, t.km0, t.km1, 0, 'Đầu hầm', '', '']);
    const a = parseKm(t.km0), b = parseKm(t.km1), L0 = Math.max(4, +t.blockL || 12);
    if (a != null && b != null && b > a) { const n = Math.max(1, Math.round((b - a) / L0)); bl.push([t.id, 'Block', +((b - a) / n).toFixed(4), n, +t.t || 40]); }
  }
  return { '1_DU_AN': projRows(), '2_HAM': ham, '3_BLOCK': bl };
}
// ống hầm / đoạn đường đi kèm dự án cầu (giống Hầm An Khê, tuyến chính QN–PLK)
function tunnelExtra(c, k) {
  return { ...c, type: 'tunnel', stt: 'H' + (k + 1), tubeName: c.name, side: 'T', gap: AK.gap, cross: [], sec: { ...AK.sec },
    items: ['exc', 'shot', 'wp', 'lining', 'ctb', 'btmd'], pres: c.pres || [], blocksNote: `${c.blocks.length} block vỏ hầm` };
}
function roadExtra(r, k, others) {
  const ch0 = parseKm(r.km0), ch1 = parseKm(r.km1);
  // đoạn không tính khối lượng đường: hầm và cầu nằm trên đoạn (cầu: lý trình tim ± nửa chiều dài + 8 m mỗi đầu)
  const excl = [];
  for (const o of others) {
    if (o.type === 'tunnel' && o.ch0 < ch1 && o.ch1 > ch0) excl.push({ from: Math.max(o.ch0, ch0), to: Math.min(o.ch1, ch1), name: o.name, kind: 'tunnel' });
    if (!o.type) { const km = parseKm(String(o.km || '').split(/[–-]/)[0]); const L = (o.spans || []).reduce((a, s) => a + (+s.L || 0), 0);
      if (km != null && L > 0 && km > ch0 && km < ch1) excl.push({ from: +(km - L / 2 - 8).toFixed(2), to: +(km + L / 2 + 8).toFixed(2), name: o.name, kind: 'bridge', ref: o.id }); }
  }
  return { supports: [], spans: [], pda: [], khoanMun: { total: 0, done: 0, note: '' }, girders: {}, pileOverrides: {},
    type: 'road', geo: 'none', id: r.id, stt: 'Đ' + (k + 1), name: r.name || 'Đường – đoạn ' + (k + 1), km: `${fmtKm(ch0)} – ${fmtKm(ch1)}`, ch0, ch1,
    items: [...ROAD_KEYS], excl: excl.sort((a, b) => a.from - b.from), width: +r.width || 24.75, blocks: [] };
}

// kết quả: { project, cfgs (cầu / ống hầm chính), extras, errors, warns }
async function build() {
  const errors = [], warns = [], i = W.info;
  if (!i.name) errors.push('Chưa nhập tên dự án.');
  if (E.regList().some(p => (p.name || '').trim().toLowerCase() === i.name.toLowerCase())) errors.push(`Đã có dự án tên "${i.name}".`);
  if (i.code && E.regList().some(p => (p.code || '').toLowerCase() === i.code.toLowerCase())) errors.push(`Mã dự án "${i.code}" đã dùng.`);
  if (W.src === 'clone') return cloneBuild(errors, warns);
  let project = { rules: { saDays: +i.saDays || 6, pdaDays: +i.pdaDays || 21 } }, cfgs = [], extras = [];
  if (W.kind === 'tunnel') {
    if (!W.tunnels.length) errors.push('Chưa có ống hầm nào.');
    const r = parseTunnelWorkbook(tunnelWorkbook(W.tunnels), PROJ_FIELDS);
    errors.push(...r.errors); warns.push(...r.warns); cfgs = r.cfgs || []; project = { ...project, ...r.project, type: 'tunnel' };
  } else {
    if (!W.bridges.length && W.kind === 'bridge') errors.push('Chưa có cầu nào.');
    if (W.kind === 'mixed' && !W.bridges.length && !W.tunnels.length && !W.roads.length) errors.push('Chưa có hạng mục nào.');
    if (W.bridges.length) {
      const r = parseTemplate(bridgeWorkbook());
      errors.push(...r.errors); warns.push(...r.warns); cfgs = r.cfgs || [];
      project = { ...project, ...r.project, rules: { ...project.rules, ...(r.project?.rules || {}) } };
    }
    if (W.kind === 'mixed') {
      if (W.tunnels.length) {
        const r = parseTunnelWorkbook(tunnelWorkbook(W.tunnels), PROJ_FIELDS);
        errors.push(...r.errors.map(e => 'Hầm: ' + e)); warns.push(...r.warns.map(e => 'Hầm: ' + e));
        extras.push(...(r.cfgs || []).map(tunnelExtra));
      }
      W.roads.forEach((r, k) => {
        const a = parseKm(r.km0), b = parseKm(r.km1);
        if (a == null || b == null || b <= a) { errors.push(`Đường ${r.id}: lý trình đầu/cuối không hợp lệ (VD: Km10+000 – Km15+500).`); return; }
        extras.push(roadExtra(r, k, [...cfgs, ...extras]));
      });
      const all = [...cfgs, ...extras].map(c => c.id), dup = all.filter((x, k) => all.indexOf(x) !== k);
      if (dup.length) errors.push('Trùng mã hạng mục: ' + [...new Set(dup)].join(', '));
    }
  }
  project.projectName = i.name; project.shortName = i.short || i.name.toUpperCase();
  return { project, cfgs, extras, errors, warns };
}
async function cloneBuild(errors, warns) {
  const pid = W.clone; if (!pid) { errors.push('Chọn dự án để nhân bản.'); return { errors, warns, cfgs: [], extras: [] }; }
  let src;
  try { src = await E.readProjectConfigs(pid); } catch (e) { errors.push('Không đọc được dự án nguồn: ' + e.message); return { errors, warns, cfgs: [], extras: [] }; }
  const strip = c => { const x = JSON.parse(JSON.stringify(c)); if (x.khoanMun) x.khoanMun = { ...x.khoanMun, done: 0, note: '' }; return x; };
  const project = { ...src.project, projectName: W.info.name, shortName: W.info.short || W.info.name.toUpperCase(), planStart: W.info.start || '', planEnd: W.info.end || '' };
  W.kind = project.type === 'tunnel' ? 'tunnel' : src.extraIds.length ? 'mixed' : 'bridge';
  warns.push(`Nhân bản cấu hình ${src.bridgeIds.length + src.extraIds.length} hạng mục từ "${E.REG()[pid]?.name || pid}" – không chép số liệu thi công, thí nghiệm.`);
  return { project, cfgs: src.bridgeIds.map(id => strip(src.cfg[id])), extras: src.extraIds.map(id => strip(src.cfg[id])), errors, warns };
}

// ---------------------------------------------------------------- giao diện
const STEPS = ['Loại & cách tạo', 'Thông tin chung', 'Hạng mục', 'Phụ trách dự án', 'Xem lại & tạo'];
function render() {
  const dlg = $('#dlgHelp'), s = W.step;
  const body = [stepKind, stepInfo, stepItems, stepPM, stepReview][s]();
  setHTML(dlg, `<div class="dlg-h"><h3>＋ Tạo dự án mới</h3><button class="btn ghost sm" data-wz="close">✕</button></div>
    <div class="wz"><ol class="wz-steps">${STEPS.map((t, k) => `<li class="${k === s ? 'on' : k < s ? 'ok' : ''}">${k + 1}. ${t}</li>`).join('')}</ol>
    <div class="wz-body">${body}</div>
    <div class="btns wz-nav">${s ? '<button class="btn ghost" data-wz="back">◀ Quay lại</button>' : ''}
    ${s < 4 ? `<button class="btn" data-wz="next">Tiếp ▶</button>` : `<button class="btn" data-wz="create" ${W.res && !W.res.errors.length ? '' : 'disabled'}>✔ Tạo dự án</button>`}</div></div>`);
  dlg.onclick = onClick; dlg.onchange = onChange; dlg.oninput = onInput;
}
function stepKind() {
  const L = E.regList().filter(p => E.canSeeProj(p.id));
  return `<p class="small muted">Dự án đang có giữ nguyên. Người tạo: Quản trị.</p>
    <h4>Loại dự án</h4>${Object.entries(KINDS).map(([k, n]) => `<label class="chk"><input type="radio" name="wzKind" value="${k}" ${W.kind === k ? 'checked' : ''} ${W.src === 'clone' ? 'disabled' : ''}> ${n}</label>`).join('')}
    <h4>Cách tạo</h4>
    <label class="chk"><input type="radio" name="wzSrc" value="tpl" ${W.src === 'tpl' ? 'checked' : ''}> <b>Từ mẫu</b> – nhập vài thông số (số nhịp, số cọc, lý trình…), ứng dụng tự dựng mố/trụ, cọc, nhịp, block</label>
    <label class="chk"><input type="radio" name="wzSrc" value="clone" ${W.src === 'clone' ? 'checked' : ''}> <b>Nhân bản dự án có sẵn</b> – chép cấu hình hạng mục, không chép số liệu</label>
    ${W.src === 'clone' ? `<div style="margin:4px 0 8px 26px"><select id="wzClone"><option value="">– Chọn dự án –</option>${L.map(p => `<option value="${esc(p.id)}" ${W.clone === p.id ? 'selected' : ''}>${esc(p.name || p.id)}</option>`).join('')}</select></div>` : ''}
    <label class="chk"><input type="radio" name="wzSrc" value="excel" ${W.src === 'excel' ? 'checked' : ''}> <b>Từ file Excel</b> – danh sách cấu kiện đầy đủ theo file mẫu (cầu, hầm)</label>
    ${W.src === 'excel' ? `<div class="btns" style="margin-left:26px"><button class="btn ghost sm" data-wz="xlBlank">⬇ Mẫu cầu</button><button class="btn ghost sm" data-wz="xlTun">⬇ Mẫu hầm</button><button class="btn sm" data-wz="xlPick">📂 Chọn file đã điền…</button></div>` : ''}`;
}
function stepInfo() {
  const i = W.info, f = (id, label, val, ph = '', type = 'text') => `<label class="wz-f"><span>${label}</span><input id="${id}" type="${type}" value="${esc(val ?? '')}" placeholder="${esc(ph)}"></label>`;
  return `<div class="wz-grid">
    ${f('wzName', 'Tên dự án (*)', i.name, 'VD: Cao tốc Quy Nhơn – Pleiku, gói XL.03')}
    ${f('wzShort', 'Tên ngắn (tiêu đề báo cáo)', i.short, 'VD: CAO TỐC QN – PLK')}
    ${f('wzCode', 'Mã dự án', i.code, 'VD: QNPLK-03')}
    ${f('wzOwner', 'Chủ đầu tư', i.owner, 'VD: Ban QLDA 2')}
    ${f('wzPkg', 'Gói thầu', i.pkg, 'VD: XL.03')}
    <label class="wz-f"><span>Trạm phụ trách</span><select id="wzStation">${STATIONS.map(t => `<option ${i.station === t ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select></label>
    <label class="wz-f"><span>Trạng thái</span><select id="wzStatus">${Object.entries(PSTATUS).filter(([k]) => k !== 'archived').map(([k, n]) => `<option value="${k}" ${i.status === k ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
    ${f('wzStart', 'Kế hoạch khởi công', i.start, '', 'date')}
    ${f('wzEnd', 'Kế hoạch hoàn thành', i.end, '', 'date')}
    ${W.kind !== 'tunnel' && W.src !== 'clone' ? f('wzSa', 'Hạn siêu âm sau cọc cuối (ngày)', i.saDays, '', 'number') + f('wzPda', 'Hạn PDA từ cọc đầu (ngày)', i.pdaDays, '', 'number') : ''}</div>`;
}
const num = (k, f, val, step = 'any', w = 70) => `<input type="number" step="${step}" min="0" data-row="${k}" data-f="${f}" value="${esc(val)}" style="width:${w}px">`;
const txt = (k, f, val, ph = '', w = 120) => `<input data-row="${k}" data-f="${f}" value="${esc(val)}" placeholder="${esc(ph)}" style="width:${w}px">`;
function stepItems() {
  if (W.src === 'clone') return `<p>Nhân bản toàn bộ hạng mục của <b>${esc(E.REG()[W.clone]?.name || W.clone)}</b>. Sửa chi tiết (cọc, nhịp, block) sau khi tạo, ở Cài đặt.</p>`;
  const B = W.kind !== 'tunnel' ? `<h4>Cầu (${W.bridges.length})</h4>
    ${W.bridges.length ? `<div class="tbl-wrap"><table class="grid compact wz-t"><thead><tr><th>Mã</th><th>Tên cầu</th><th>Lý trình tim</th><th>Loại dầm</th><th>Số nhịp</th><th>Nhịp (m)</th><th>Dầm/nhịp</th><th>Bề rộng (m)</th><th>Cọc/mố</th><th>Cọc/trụ</th><th>D cọc (m)</th><th>L cọc (m)</th><th></th></tr></thead><tbody>
    ${W.bridges.map((b, k) => `<tr><td>${txt('b' + k, 'id', b.id, '', 60)}</td><td>${txt('b' + k, 'name', b.name, 'Cầu …', 140)}</td><td>${txt('b' + k, 'km', b.km, 'Km12+345', 90)}</td>
      <td><select data-row="b${k}" data-f="gt">${Object.entries(GT_LABEL).map(([g, n]) => `<option value="${g}" ${b.gt === g ? 'selected' : ''}>${n}</option>`).join('')}</select></td>
      <td>${num('b' + k, 'spans', b.spans, '1', 50)}</td><td>${txt('b' + k, 'L', b.L, '33 hoặc 33;40;33', 90)}</td><td>${num('b' + k, 'gl', b.gl, '1', 50)}</td><td>${num('b' + k, 'width', b.width)}</td>
      <td>${num('b' + k, 'pa', b.pa, '1', 50)}</td><td>${num('b' + k, 'pp', b.pp, '1', 50)}</td><td>${num('b' + k, 'd', b.d, '0.1', 55)}</td><td>${num('b' + k, 'pileL', b.pileL, '0.5', 60)}</td>
      <td><button class="btn xs ghost danger" data-wz="del" data-k="b${k}">✕</button></td></tr>`).join('')}</tbody></table></div>` : ''}
    <div class="btns">${Object.entries(BR_TPL).map(([k, t]) => `<button class="btn xs ghost" data-wz="addB" data-t="${k}">＋ ${t.label}</button>`).join('')}</div>` : '';
  const T = W.kind !== 'bridge' ? `<h4>${W.kind === 'tunnel' ? 'Ống hầm' : 'Hầm'} (${W.tunnels.length})</h4>
    ${W.tunnels.length ? `<div class="tbl-wrap"><table class="grid compact wz-t"><thead><tr><th>Mã</th><th>Tên</th><th>Km đầu</th><th>Km cuối</th><th>Dài block (m)</th><th>Vỏ dày (cm)</th><th></th></tr></thead><tbody>
    ${W.tunnels.map((t, k) => `<tr><td>${txt('t' + k, 'id', t.id, '', 60)}</td><td>${txt('t' + k, 'name', t.name, 'Hầm … – ống trái', 160)}</td><td>${txt('t' + k, 'km0', t.km0, 'Km1+546,29', 100)}</td><td>${txt('t' + k, 'km1', t.km1, 'Km3+400', 100)}</td>
      <td>${num('t' + k, 'blockL', t.blockL, '0.5')}</td><td>${num('t' + k, 't', t.t, '1')}</td><td><button class="btn xs ghost danger" data-wz="del" data-k="t${k}">✕</button></td></tr>`).join('')}</tbody></table></div>` : ''}
    <div class="btns"><button class="btn xs ghost" data-wz="addT">＋ ${W.kind === 'tunnel' ? 'Ống hầm' : 'Hầm'}</button></div>` : '';
  const R = W.kind === 'mixed' ? `<h4>Đường (${W.roads.length})</h4>
    ${W.roads.length ? `<div class="tbl-wrap"><table class="grid compact wz-t"><thead><tr><th>Mã</th><th>Tên đoạn</th><th>Km đầu</th><th>Km cuối</th><th>Bề rộng (m)</th><th></th></tr></thead><tbody>
    ${W.roads.map((r, k) => `<tr><td>${txt('r' + k, 'id', r.id, '', 60)}</td><td>${txt('r' + k, 'name', r.name, 'Tuyến chính', 160)}</td><td>${txt('r' + k, 'km0', r.km0, 'Km10+000', 100)}</td><td>${txt('r' + k, 'km1', r.km1, 'Km25+500', 100)}</td>
      <td>${num('r' + k, 'width', r.width)}</td><td><button class="btn xs ghost danger" data-wz="del" data-k="r${k}">✕</button></td></tr>`).join('')}</tbody></table></div>` : ''}
    <div class="btns"><button class="btn xs ghost" data-wz="addR">＋ Đoạn đường</button></div>
    <p class="tiny muted">Đoạn đường tự trừ phần cầu, hầm nằm trên tuyến (không tính khối lượng nền, mặt đường).</p>` : '';
  return `<p class="small muted">Ứng dụng tự dựng mố/trụ (M1, T1…, M2), cọc đánh số liên tục C1, C2…, nhịp, block vỏ hầm. Sửa chi tiết sau khi tạo ở Cài đặt (đổi tên cọc, cọc từng mố/trụ, PDA, đơn nguyên trái/phải…). Mã: chữ không dấu, số, - _ .</p>${B}${T}${R}`;
}
function stepPM() {
  return `<p>Mời <b>Phụ trách dự án</b> (tùy chọn): người này nhập mọi hạng mục, sửa cấu hình và tự mời Nhập liệu hiện trường / Chỉ xem cho dự án.</p>
    <div class="wz-grid"><label class="wz-f"><span>Email Google</span><input id="wzPmEmail" type="email" value="${esc(W.pm.email)}" placeholder="ten@gmail.com"></label>
    <label class="wz-f"><span>Họ tên</span><input id="wzPmName" value="${esc(W.pm.name)}"></label></div>
    <p class="small muted">Có thể bỏ trống và mời sau ở Cài đặt → Thành viên dự án.</p>`;
}
function stepReview() {
  const r = W.res;
  if (!r) return '<p class="small muted">Đang kiểm tra…</p>';
  const i = W.info, all = [...r.cfgs, ...r.extras];
  const typ = c => c.type === 'road' ? 'Đường' : (c.type === 'tunnel' || r.project?.type === 'tunnel') ? 'Hầm' : 'Cầu';
  const qty = c => c.type === 'road' ? `${((c.ch1 - c.ch0) / 1000).toFixed(3)} km · trừ ${c.excl.length} đoạn cầu/hầm` : (c.type === 'tunnel' || r.project?.type === 'tunnel') ? `${((c.ch1 - c.ch0)).toFixed(1)} m · ${c.blocks.length} block`
    : `${c.supports.length} mố/trụ · ${c.supports.reduce((a, s) => a + s.piles, 0)} cọc · ${c.spans.length} nhịp × ${Object.values(c.girders).reduce((a, b) => a + b, 0)} dầm`;
  return `${r.errors.length ? `<div class="imp-err"><b>Cần sửa (${r.errors.length}):</b><ul>${r.errors.slice(0, 30).map(e => `<li>${esc(e)}</li>`).join('')}</ul></div>` : ''}
    ${r.warns.length ? `<div class="imp-warn"><b>Lưu ý:</b><ul>${r.warns.slice(0, 20).map(e => `<li>${esc(e)}</li>`).join('')}</ul></div>` : ''}
    <p><b>${esc(i.name)}</b>${i.code ? ' · mã ' + esc(i.code) : ''} · ${esc(KINDS[W.kind])}<br><span class="small muted">${[i.owner && 'CĐT: ' + i.owner, i.pkg && 'Gói thầu ' + i.pkg, 'Trạm ' + i.station, PSTATUS[i.status], i.start && 'Khởi công ' + E.fmtDate(i.start), i.end && 'Hoàn thành ' + E.fmtDate(i.end)].filter(Boolean).map(esc).join(' · ')}</span></p>
    ${all.length ? `<div class="tbl-wrap"><table class="grid compact"><thead><tr><th>Mã</th><th>Loại</th><th>Tên</th><th>Lý trình</th><th>Khối lượng theo dõi</th></tr></thead><tbody>
    ${all.map(c => `<tr><td><b>${esc(c.id)}</b></td><td>${typ(c)}</td><td>${esc(c.name)}</td><td>${esc(c.km || '')}</td><td class="small">${qty(c)}</td></tr>`).join('')}</tbody></table></div>` : ''}
    ${W.pm.email ? `<p class="small">Phụ trách dự án: <b>${esc(W.pm.name || '')}</b> ${esc(W.pm.email)}</p>` : ''}
    <p class="small muted">Sau khi tạo, ứng dụng chuyển sang dự án mới.</p>`;
}

// ---------------------------------------------------------------- sự kiện
function readStep() {
  if (W.step === 1) {
    const i = W.info; Object.assign(i, { name: v('wzName'), short: v('wzShort'), code: v('wzCode'), owner: v('wzOwner'), pkg: v('wzPkg'), station: v('wzStation'), status: v('wzStatus'), start: v('wzStart'), end: v('wzEnd') });
    if ($('#wzSa')) { i.saDays = +v('wzSa') || 6; i.pdaDays = +v('wzPda') || 21; }
  }
  if (W.step === 3) W.pm = { email: v('wzPmEmail').toLowerCase(), name: v('wzPmName') };
}
function rowOf(key) { const L = { b: W.bridges, t: W.tunnels, r: W.roads }[key[0]]; return [L, +key.slice(1)]; }
function onInput(e) {
  const t = e.target; if (!t.dataset.row) return;
  const [L, k] = rowOf(t.dataset.row), f = t.dataset.f;
  L[k][f] = f === 'id' ? t.value.toUpperCase().replace(/\s+/g, '') : t.value;
}
function onChange(e) {
  const t = e.target;
  if (t.name === 'wzKind') { W.kind = t.value; if (W.kind === 'tunnel' && !W.tunnels.length) addTunnel(); render(); }
  else if (t.name === 'wzSrc') { W.src = t.value; render(); }
  else if (t.id === 'wzClone') W.clone = t.value;
  else if (t.dataset.row) onInput(e);
}
async function onClick(e) {
  const b = e.target.closest('[data-wz]'); if (!b) return;
  const a = b.dataset.wz, dlg = $('#dlgHelp');
  if (a === 'close') { dlg.close(); return; }
  if (a === 'xlBlank') { E.dlBlank(); return; }
  if (a === 'xlTun') { E.dlTunnel(); return; }
  if (a === 'xlPick') { dlg.close(); E.pickExcel(); return; }
  if (a === 'addB') { addBridge(b.dataset.t); render(); return; }
  if (a === 'addT') { addTunnel(); render(); return; }
  if (a === 'addR') { addRoad(); render(); return; }
  if (a === 'del') { const [L, k] = rowOf(b.dataset.k); L.splice(k, 1); render(); return; }
  if (a === 'back') { readStep(); W.step--; render(); return; }
  if (a === 'next') {
    readStep();
    if (W.step === 0 && W.src === 'excel') { E.toast('Chọn file Excel đã điền ở trên.'); return; }
    if (W.step === 0 && W.src === 'clone' && !W.clone) { E.toast('Chọn dự án để nhân bản.'); return; }
    if (W.step === 1 && !W.info.name) { E.toast('Nhập tên dự án.'); $('#wzName')?.focus(); return; }
    if (W.step === 3 && W.pm.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(W.pm.email)) { E.toast('Email phụ trách không hợp lệ.'); return; }
    W.step++;
    if (W.step === 4) { W.res = null; render(); W.res = await build(); }
    render(); return;
  }
  if (a === 'create') {
    const r = W.res; if (!r || r.errors.length) return;
    b.disabled = true; b.textContent = 'Đang tạo…';
    const i = W.info;
    const meta = { code: i.code, owner: i.owner, pkg: i.pkg, station: i.station, status: i.status, kind: W.kind };
    const project = { ...r.project, planStart: i.start || r.project.planStart || '', planEnd: i.end || r.project.planEnd || '' };
    try { await E.createProject(project, r.cfgs, r.extras, meta, W.pm); dlg.close(); }
    catch (err) { E.toast('Không tạo được: ' + err.message, 6000); b.disabled = false; b.textContent = 'Thử lại'; }
  }
}
