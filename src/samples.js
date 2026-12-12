import { can } from './perms.ts';
// ================================================================ QUẢN LÝ PHÉP THỬ – SỔ NHẬN MẪU (v5.28) – module PTN LAS-XD 58.042
// samples/{maMau}: mẫu / phiếu yêu cầu thí nghiệm
//   maMau tự sinh <DỰ ÁN>-<NHÓM>-<NĂM>-<STT 4 số>, VD QNPLK-BT-2026-0001
//   projectId, hangMuc (mã cầu / hầm / đường hiện có), maCK (mã cấu kiện C15, T3-BE, B12 hoặc lý trình), viTri, loaiMau, chiTieu [STT danh mục],
//   ngayLay, tuoi [3,7,28] (mẫu bê tông) → lịch thử tự tính, tnv (maNV), thietBi [maTB],
//   status: received → testing → review → issued; kq {tuổi|'_': {giaTri, dat}}, ketLuan 'dat' | 'kd', xuLy (biện pháp khi không đạt)
import { qrSvgAsync } from './ui/qr.js';
import { staffData, certStatus, staffEnsure } from './staff.js';
import { catCurrent, equipData, calStatus, equipEnsure, locName } from './equipment.js';
import { attPanel } from './ui/attach-panel.js';
import { initLocks, locksEnsure, isLocked } from './ptnlocks.js';
import { setHTML, insertHTML } from './ui/html';
import { syncCol, idbGet, idbSet } from './data/sync';
let C = null;
const SM = { list: [], loaded: false, loading: false, q: '', proj: null, grp: '', st: '', unsub: null };
const LS = 'ptn-db';
const today = () => C.todayISO();
const daysTo = d => Math.round((Date.parse(d) - Date.parse(today())) / 864e5);
const addD = (d, n) => new Date(Date.parse(d) + n * 864e5).toISOString().slice(0, 10);
const esc = s => C.esc(s ?? '');
export const ST_SM = { received: ['unk', 'Đã nhận mẫu'], testing: ['soon', 'Đang thí nghiệm'], review: ['soon', 'Đã gửi – chờ kiểm tra'], checked: ['soon', 'Đã kiểm tra – chờ duyệt'], issued: ['ok', 'Đã duyệt – phát hành'] };
const GRP = [['I.', 'XM', 'Xi măng'], ['II.', 'BT', 'Bê tông'], ['III.', 'CL', 'Cốt liệu'], ['IV.', 'DAT', 'Đất, CPĐD'], ['V.', 'THEP', 'Thép'], ['VI.', 'BTN', 'Bê tông nhựa'], ['VII.', 'BK', 'Bột khoáng'], ['VIII.', 'NHUA', 'Nhựa đường'], ['IX.', 'HT', 'Hiện trường'], ['X.', 'BEN', 'Bentonite'], ['XI.', 'VUA', 'Vữa']];
const grpOf = nhom => (GRP.find(g => (nhom || '').startsWith(g[0])) || ['', 'KH', 'Khác'])[1];
const isCompress = c => c && /cường độ (chịu )?nén/i.test(c.chiTieu) && grpOf(c.nhom) === 'BT';
export function initSamples(ctx) { C = ctx; initLocks(ctx); }
function load() {
  if (SM.loaded || SM.loading) return;
  if (!C.ONLINE()) { try { SM.list = Object.values(JSON.parse(localStorage.getItem(LS) || '{}').samples || {}); } catch (e) { SM.list = []; } SM.loaded = true; return; }
  SM.loading = true;
  SM.unsub = syncCol(C.CLOUD(), 'samples', L => { SM.list = L; SM.loaded = true; SM.loading = false; C.rerender('samples'); C.badge(); }, e => { SM.loading = false; SM.err = e.message; C.rerender('samples'); });
}
export const samplesEnsure = () => { if (C && can('smp.r')) load(); };
// so sánh kết quả không phụ thuộc thứ tự khóa (Firestore trả map không giữ thứ tự)
const stab = v => JSON.stringify(v, (k, x) => x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.keys(x).sort().map(i => [i, x[i]])) : x);
const myMail = () => String((C.ME() || {}).email || 'local').toLowerCase();
async function put(o) {
  const me = C.ME() || {}, before = SM.list.find(x => x.id === o.id), doc = { ...o, updatedAt: new Date().toISOString(), updatedBy: me.email || 'local' }; delete doc.id;
  // 6.12: người nhập kết quả = người lưu lần thay đổi kết quả gần nhất (luật kiểm kqBy; người duyệt phải khác người này)
  if (stab(o.kq || {}) !== stab(before?.kq || {}) || (!before && o.kq && Object.keys(o.kq).length)) { doc.kqBy = myMail(); doc.kqAt = new Date().toISOString(); }
  if (!C.ONLINE()) { let db = {}; try { db = JSON.parse(localStorage.getItem(LS) || '{}'); } catch (e) { } (db.samples ||= {})[o.id] = { id: o.id, ...doc }; localStorage.setItem(LS, JSON.stringify(db)); SM.list = Object.values(db.samples); return; }
  await C.CLOUD().set('samples/' + o.id, doc);
  try { await C.CLOUD().addLogs([{ uid: me.uid, email: me.email || '', name: me.name || '', col: 'samples', docId: o.id, before: JSON.stringify(before ?? null).slice(0, 3000), after: JSON.stringify(doc).slice(0, 3000) }], 'auditLogs'); } catch (e) { }
}
const projCode = pid => { const n = C.projShort(pid); return n === 'QN–PLK' ? 'QNPLK' : n === 'QN–HN' ? 'QNHN' : n === 'Hầm Cù Mông' ? 'HCM' : (pid || 'PTN').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8); };
function nextCode(pid, grp, year) {
  const pre = `${projCode(pid)}-${grp}-${year}-`;
  const n = Math.max(0, ...SM.list.filter(s => s.id.startsWith(pre)).map(s => +s.id.slice(pre.length) || 0)) + 1;
  return pre + String(n).padStart(4, '0');
}
const cat = () => equipData().cat;
const catOf = id => cat().find(c => +c.id === +id);
// lịch thử: mẫu bê tông nén theo tuổi; chỉ tiêu khác thử trong 7 ngày (mặc định, sửa được)
const planOf = s => (s.tuoi?.length ? s.tuoi.map(a => [String(a), addD(s.ngayLay, +a)]) : [['_', s.ngayThu || addD(s.ngayLay, 7)]]).filter(x => x[1]);
const pending = s => s.status === 'issued' ? [] : planOf(s).filter(([a]) => !s.kq?.[a] || s.kq[a].giaTri === '' || s.kq[a].giaTri == null);
// ---------------------------------------------------------------- cảnh báo cho "Công việc cần xử lý"
export function sampleWarnings() {
  const out = [];
  for (const s of SM.list) {
    if (s.deleted) continue;
    const pd = pending(s).slice(0, 1); // mỗi mẫu chỉ báo lần thử sớm nhất chưa có kết quả
    for (const [a, d] of pd) { const n = daysTo(d); if (n > 7) continue; out.push({ id: s.id, proj: s.projectId, kind: 'due', due: d, days: n, level: n < 0 ? 'late' : 'soon', text: `${s.id} (${s.maCK || s.viTri || ''}): ${a === '_' ? 'thí nghiệm' : 'nén mẫu ' + a + ' ngày'} ${n < 0 ? 'quá hạn ' + -n + ' ngày, chưa có kết quả' : n === 0 ? 'hôm nay' : 'ngày ' + C.fmtDate(d)}` }); }
    if (s.ketLuan === 'kd' && !s.xuLy) out.push({ id: s.id, proj: s.projectId, kind: 'kd', level: 'late', text: `${s.id} (${s.maCK || ''}): mẫu KHÔNG ĐẠT chưa có biện pháp xử lý` });
    if (s.status === 'review') out.push({ id: s.id, proj: s.projectId, kind: 'review', level: 'soon', days: 3, text: `${s.id}: kết quả đã gửi – chờ kiểm tra` });
    if (s.status === 'checked') out.push({ id: s.id, proj: s.projectId, kind: 'review', level: 'soon', days: 3, text: `${s.id}: đã kiểm tra – chờ Trưởng PTN duyệt phát hành` });
    if (s.traLai && (s.status === 'testing' || s.status === 'received') && s.traLai.at >= addD(today(), -30)) out.push({ id: s.id, proj: s.projectId, kind: 'review', level: 'late', text: `${s.id}: bị trả lại – ${s.traLai.lyDo}` });
  }
  return out;
}
export const sampledCodes = pid => new Set(SM.list.filter(s => s.projectId === pid && s.maCK).map(s => s.hangMuc + '|' + s.maCK));

// ---------------------------------------------------------------- giao diện
const canEd = () => can('smp.w');
const badge = st => `<span class="ps-b ps-${ST_SM[st]?.[0] || 'unk'}">${ST_SM[st]?.[1] || st}</span>`;
export function renderSamples() {
  const host = C.$('#tab-samples'); if (!host) return;
  if (!can('smp.r')) { setHTML(host, '<div class="card"><p class="muted">Bạn chưa được cấp quyền xem Sổ nhận mẫu.</p></div>'); return; }
  load(); staffEnsure(); equipEnsure();
  if (!SM.loaded) { setHTML(host, `<div class="card"><p class="muted">${SM.err ? 'Không đọc được dữ liệu: ' + esc(SM.err) : 'Đang tải sổ nhận mẫu…'}</p></div>`); return; }
  if (SM.proj == null) SM.proj = C.PID();
  const L = SM.list.filter(s => !s.deleted && (!SM.proj || s.projectId === SM.proj) && (!SM.grp || s.id.split('-')[1] === SM.grp) && (!SM.st || s.status === SM.st || (SM.st === 'late' && pending(s).some(([, d]) => d < today())) || (SM.st === 'kd' && s.ketLuan === 'kd'))
    && (!SM.q || `${s.id} ${s.maCK} ${s.viTri} ${s.loaiMau} ${(s.chiTieu || []).map(i => catOf(i)?.chiTieu || '').join(' ')}`.toLowerCase().includes(SM.q.toLowerCase())))
    .sort((a, b) => (b.ngayLay || '').localeCompare(a.ngayLay || '') || b.id.localeCompare(a.id));
  const P = SM.list.filter(s => !s.deleted && (!SM.proj || s.projectId === SM.proj));
  const late = P.filter(s => pending(s).some(([, d]) => d < today())).length;
  setHTML(host, `
  <div class="kpis">
    <div class="kpi"><b>${P.length}</b><span>mẫu trong sổ</span></div>
    ${Object.entries(ST_SM).map(([k, v]) => `<div class="kpi" data-act="smSt" data-k="${k}" style="cursor:pointer"><b>${P.filter(s => s.status === k).length}</b><span>${v[1]}</span></div>`).join('')}
    <div class="kpi ${late ? 'bad' : ''}" data-act="smSt" data-k="late" style="cursor:pointer"><b>${late}</b><span>quá hạn chưa có kết quả</span></div>
    <div class="kpi ${P.some(s => s.ketLuan === 'kd') ? 'bad' : ''}" data-act="smSt" data-k="kd" style="cursor:pointer"><b>${P.filter(s => s.ketLuan === 'kd').length}</b><span>không đạt</span></div>
  </div>
  <div class="filters">
    <input type="search" id="smQ" placeholder="Tìm mã mẫu, cấu kiện, chỉ tiêu…" value="${esc(SM.q)}">
    <select id="smProj"><option value="">Mọi dự án</option>${C.regList().map(p => `<option value="${esc(p.id)}" ${SM.proj === p.id ? 'selected' : ''}>${esc(C.projShort(p.id))}</option>`).join('')}</select>
    <select id="smGrp"><option value="">Mọi nhóm</option>${GRP.map(g => `<option value="${g[1]}" ${SM.grp === g[1] ? 'selected' : ''}>${g[2]}</option>`).join('')}</select>
    <select id="smSt"><option value="">Mọi trạng thái</option>${Object.entries(ST_SM).map(([k, v]) => `<option value="${k}" ${SM.st === k ? 'selected' : ''}>${v[1]}</option>`).join('')}<option value="late" ${SM.st === 'late' ? 'selected' : ''}>Quá hạn chưa có kết quả</option><option value="kd" ${SM.st === 'kd' ? 'selected' : ''}>Không đạt</option></select>
    <span class="grow"></span>
    ${canEd() ? `<button class="btn sm" data-act="smNew">＋ Nhận mẫu</button><button class="btn sm ghost" data-act="smFromPour" title="Tạo mẫu nén bê tông cho các cấu kiện đã đổ (dự án đang mở) chưa có trong sổ">🧱 Tạo từ lịch đổ bê tông</button>` : ''}<button class="btn sm ghost" data-act="smXlsx">⬇ Excel</button>
  </div>
  ${cat().length ? '' : '<div class="imp-warn">Chưa có danh mục phép thử – vào tab Thiết bị → 🧪 Danh mục phép thử → 📥 Nhập danh mục (JSON) trước.</div>'}
  <div class="tbl-wrap"><table class="grid compact"><thead><tr><th>Mã mẫu</th><th>Dự án · hạng mục</th><th>Cấu kiện / vị trí</th><th>Chỉ tiêu</th><th>Ngày lấy</th><th>Lịch thử</th><th>TNV</th><th>Trạng thái</th><th>Kết luận</th></tr></thead><tbody>
  ${L.map(s => { const pd = pending(s); return `<tr><td><a href="#" data-act="smOpen" data-id="${esc(s.id)}"><b>${esc(s.id)}</b></a></td><td class="small">${esc(C.projShort(s.projectId))}${s.hangMuc ? ' · ' + esc(C.bname(s.hangMuc)) : ''}</td><td>${esc(s.maCK || '')}${s.viTri ? ' <span class="muted small">' + esc(s.viTri) + '</span>' : ''}</td>
    <td class="small">${(s.chiTieu || []).map(i => esc(catOf(i)?.chiTieu || '#' + i)).join('; ')}</td><td class="nowrap">${C.fmtDate(s.ngayLay)}</td>
    <td class="small nowrap">${planOf(s).map(([a, d]) => { const done = !pd.some(x => x[0] === a), late = !done && d < today(); return `<span class="sm-age ${done ? 'ok' : late ? 'late' : d === today() ? 'due' : ''}" title="${a === '_' ? 'Thí nghiệm' : 'Tuổi ' + a + ' ngày'}: ${C.fmtDate(d)}">${a === '_' ? 'TN' : a + 'd'}</span>`; }).join(' ')}</td>
    <td class="small">${esc(staffData().list.find(x => x.id === s.tnv)?.hoTen || s.tnv || '')}</td><td>${badge(s.status)}</td><td>${s.ketLuan === 'dat' ? '<span class="ps-b ps-ok">Đạt</span>' : s.ketLuan === 'kd' ? '<span class="ps-b ps-exp">Không đạt</span>' : ''}</td></tr>`; }).join('') || '<tr><td colspan="9" class="muted center">Chưa có mẫu – bấm "＋ Nhận mẫu" hoặc "🧱 Tạo từ lịch đổ bê tông".</td></tr>'}</tbody></table></div>
  <p class="tiny muted">Lịch thử: ô xanh đã có kết quả, đỏ quá hạn, cam hôm nay. Chỉ chọn được TNV có chứng chỉ còn hạn đang ở dự án và thiết bị còn hạn hiệu chuẩn đang ở dự án (hoặc PTN chính).</p>`);
}

// ---------------------------------------------------------------- phiếu nhận mẫu / nhập kết quả
function eligible(pid) {
  const staff = staffData().list.filter(s => s.trangThai !== 'left').map(s => { const cc = (s.certs || []).filter(c => certStatus(c) !== 'na'), ok = cc.some(c => ['ok', 'soon'].includes(certStatus(c))), here = s.duAn === pid; return { s, ok: ok && here, why: !ok ? 'chứng chỉ hết hạn / chưa có' : !here ? 'không ở dự án này' : '' }; });
  const eq = equipData().list.filter(e => e.tinhTrang !== 'Thanh lý').map(e => { const cs = calStatus(e), okc = ['ok', 'soon'].includes(cs), use = e.tinhTrang === 'Đang sử dụng', here = e.viTri === pid || e.viTri === 'ptn'; return { e, ok: okc && use && here, why: !okc ? 'hết / chưa hiệu chuẩn' : !use ? e.tinhTrang.toLowerCase() : !here ? 'đang ở ' + locName(e.viTri) : '' }; });
  return { staff, eq };
}
function openSample(id, preset = null) {
  const isNew = !id, s0 = isNew ? { id: '', projectId: C.PID(), hangMuc: '', maCK: '', viTri: '', loaiMau: '', chiTieu: [], ngayLay: today(), tuoi: [], tnv: '', thietBi: [], status: 'received', kq: {}, ...(preset || {}) } : SM.list.find(x => x.id === id);
  if (!s0) return;
  const s = JSON.parse(JSON.stringify(s0)); s.kq ||= {};
  locksEnsure().then(() => { if (!isNew && isLocked(s0.projectId, s0.ngayLay) && C.$('#dlgHelp')?.open && !C.$('#smLock')) openSample(id, preset); });
  const lk = !isNew && isLocked(s0.projectId, s0.ngayLay) && !C.isAdmin?.();   // 6.16: tháng đã khóa → chỉ xem (Quản trị vẫn sửa được)
  const dlg = C.$('#dlgHelp'), ed = !lk && canEd() && (s0.status !== 'issued' || can('smp.issue'));
  const draw = () => {
    const el = eligible(s.projectId), comps = C.compsOf(s.hangMuc), items = C.itemsOf(s.projectId);
    const cats = [...new Map([...catCurrent(), ...(s.chiTieu || []).map(catOf).filter(Boolean)].map(c => [c.id, c])).values()].sort((a, b) => +a.id - +b.id), compress = (s.chiTieu || []).some(i => isCompress(catOf(i)));
    setHTML(dlg, `<div class="dlg-h"><h3>🧪 ${isNew ? 'Nhận mẫu mới' : esc(s.id)}</h3><button class="btn ghost sm" data-close>✕</button></div>
    <div class="imp-prev ps-prof">
      <div class="row3">
        <label>Dự án<select id="smP" ${isNew ? '' : 'disabled'}>${C.regList().map(p => `<option value="${esc(p.id)}" ${s.projectId === p.id ? 'selected' : ''}>${esc(C.projShort(p.id))}</option>`).join('')}</select></label>
        <label>Hạng mục<select id="smH"><option value="">– Chung / khác –</option>${items.map(([v, n]) => `<option value="${esc(v)}" ${s.hangMuc === v ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select></label>
        <label>Cấu kiện / lý trình<input id="smC" value="${esc(s.maCK)}" list="smCL" placeholder="C15, T3-BE, B12, Km45+200"><datalist id="smCL">${comps.slice(0, 1500).map(c => `<option value="${esc(c)}">`).join('')}</datalist></label>
        <label>Vị trí / mô tả<input id="smV" value="${esc(s.viTri)}"></label>
        <label>Loại mẫu<input id="smL" value="${esc(s.loaiMau)}" list="smLL" placeholder="Mẫu lập phương 15×15×15"><datalist id="smLL">${['Mẫu lập phương 15×15×15 cm', 'Mẫu trụ 15×30 cm', 'Mẫu dầm 15×15×60 cm', 'Xi măng', 'Cát', 'Đá dăm', 'Đất', 'Cấp phối đá dăm', 'Thép thanh', 'Bê tông nhựa', 'Nhựa đường', 'Mẫu khoan lõi'].map(x => `<option value="${x}">`).join('')}</datalist></label>
        <label>Ngày lấy mẫu<input type="date" id="smD" value="${esc(s.ngayLay)}"></label>
      </div>
      <label class="full">Chỉ tiêu thí nghiệm<select id="smT" multiple size="5">${cats.map(c => `<option value="${c.id}" ${(s.chiTieu || []).map(Number).includes(+c.id) ? 'selected' : ''}>${c.id}. ${esc(c.chiTieu)} – ${esc(c.tieuChuan.slice(0, 40))}</option>`).join('')}</select><span class="tiny muted">Giữ Ctrl để chọn nhiều.</span></label>
      <div class="row3">
        <label>Tuổi nén (ngày)<input id="smA" value="${esc((s.tuoi || []).join(', '))}" placeholder="${compress ? '7, 28' : 'để trống nếu không phải nén bê tông'}"></label>
        ${!s.tuoi?.length ? `<label>Ngày thí nghiệm dự kiến<input type="date" id="smTD" value="${esc(s.ngayThu || addD(s.ngayLay || today(), 7))}"></label>` : '<label>Lịch nén<span class="small">' + planOf(s).map(([a, d]) => `${a}d: ${C.fmtDate(d)}`).join(' · ') + '</span></label>'}
        <label>TNV thực hiện<select id="smN"><option value="">–</option>${el.staff.map(x => `<option value="${esc(x.s.id)}" ${s.tnv === x.s.id ? 'selected' : ''} ${x.ok || s.tnv === x.s.id ? '' : 'disabled'}>${esc(x.s.hoTen)}${x.why ? ' – ' + x.why : ''}</option>`).join('')}</select></label>
      </div>
      <label class="full">Thiết bị sử dụng<select id="smE" multiple size="4">${el.eq.map(x => `<option value="${esc(x.e.id)}" ${(s.thietBi || []).includes(x.e.id) ? 'selected' : ''} ${x.ok || (s.thietBi || []).includes(x.e.id) ? '' : 'disabled'}>${esc(x.e.id)} ${esc(x.e.ten)}${x.why ? ' – ' + x.why : ''}</option>`).join('')}</select></label>
      ${isNew ? '' : `<h4>Kết quả</h4>
      <table class="grid compact"><thead><tr><th>Lần thử</th><th>Ngày dự kiến</th><th>Kết quả (giá trị, đơn vị)</th><th>Đạt?</th></tr></thead><tbody>${planOf(s).map(([a, d]) => `<tr><td>${a === '_' ? 'Thí nghiệm' : 'Tuổi ' + a + ' ngày'}</td><td>${C.fmtDate(d)}</td><td><input data-kq="${a}" value="${esc(s.kq[a]?.giaTri ?? '')}" placeholder="VD 32,5 MPa"></td><td><select data-kqd="${a}"><option value="">–</option><option value="1" ${s.kq[a]?.dat === true ? 'selected' : ''}>Đạt</option><option value="0" ${s.kq[a]?.dat === false ? 'selected' : ''}>Không đạt</option></select></td></tr>`).join('')}</tbody></table>
      ${lk ? `<div class="sm-ret" id="smLock">🔒 Tháng ${esc((s0.ngayLay || '').slice(5, 7) + '/' + (s0.ngayLay || '').slice(0, 4))} của dự án này đã khóa sổ (sau nghiệm thu thanh toán) – chỉ xem. Cần sửa: nhờ Quản trị mở khóa (bắt buộc ghi lý do).</div>` : flowHTML(s0)}
      <div class="row3"><label>Trạng thái<select id="smS">${Object.entries(ST_SM).map(([k, v]) => `<option value="${k}" ${s.status === k ? 'selected' : ''} ${(k === 'checked' || k === 'issued') && s.status !== k ? 'disabled' : ''}>${v[1]}${(k === 'checked' || k === 'issued') && s.status !== k ? ' (dùng nút bên trên)' : ''}</option>`).join('')}</select></label><label>Kết luận<select id="smK"><option value="">–</option><option value="dat" ${s.ketLuan === 'dat' ? 'selected' : ''}>Đạt</option><option value="kd" ${s.ketLuan === 'kd' ? 'selected' : ''}>Không đạt</option></select></label><label>Số phiếu kết quả<input id="smSP" value="${esc(s.soPhieu || '')}" placeholder="tự đặt = mã mẫu"></label></div>
      <label class="full">Biện pháp xử lý (khi không đạt)<input id="smX" value="${esc(s.xuLy || '')}" placeholder="VD: khoan lõi kiểm tra, siêu âm bổ sung…"></label>`}
      ${isNew ? '' : attPanel({ pid: 'ptn', projectName: 'Phòng thí nghiệm', kind: 'sample', ref: s.id, itemName: C.projShort(s.projectId) }, can('smp.w'), 'Ảnh mẫu, biên bản lấy mẫu')}
      <div class="btns">${ed ? `<button class="btn ok" id="smSave">💾 ${isNew ? 'Lưu – cấp mã mẫu' : 'Lưu'}</button>` : ''}${isNew ? '' : `<button class="btn ghost" data-act="smPrint" data-id="${esc(s.id)}">🖨 Phiếu kết quả</button>${ed && can('smp.issue') ? `<button class="btn ghost danger" id="smDel">🗑 Xóa (vào thùng rác)</button>` : ''}`}</div>
    </div>`);
    dlg.querySelector('[data-close]').onclick = () => dlg.close();
    const read = () => {
      s.projectId = C.$('#smP').value; s.hangMuc = C.$('#smH').value; s.maCK = C.$('#smC').value.trim(); s.viTri = C.$('#smV').value.trim(); s.loaiMau = C.$('#smL').value.trim(); s.ngayLay = C.$('#smD').value;
      s.chiTieu = [...C.$('#smT').selectedOptions].map(o => +o.value); s.tuoi = C.$('#smA').value.split(/[,;\s]+/).map(Number).filter(x => x > 0 && x <= 365);
      if (!s.tuoi.length && C.$('#smTD')) s.ngayThu = C.$('#smTD').value;
      s.tnv = C.$('#smN').value; s.thietBi = [...C.$('#smE').selectedOptions].map(o => o.value);
      dlg.querySelectorAll('[data-kq]').forEach(i => { const a = i.dataset.kq; (s.kq[a] ||= {}).giaTri = i.value.trim(); }); dlg.querySelectorAll('[data-kqd]').forEach(i => { const a = i.dataset.kqd; (s.kq[a] ||= {}).dat = i.value === '' ? null : i.value === '1'; });
      if (C.$('#smS')) { s.status = C.$('#smS').value; s.ketLuan = C.$('#smK').value; s.soPhieu = C.$('#smSP').value.trim(); s.xuLy = C.$('#smX').value.trim(); }
    };
    C.$('#smP').onchange = () => { read(); s.hangMuc = ''; draw(); };
    C.$('#smH').onchange = () => { read(); draw(); };
    C.$('#smT').onchange = () => { read(); if (!s.tuoi.length && s.chiTieu.some(i => isCompress(catOf(i)))) s.tuoi = /dầm/i.test(C.bname(s.hangMuc) + s.maCK) ? [3, 7, 28] : [7, 28]; draw(); };
    C.$('#smA').onchange = () => { read(); draw(); }; C.$('#smD').onchange = () => { read(); draw(); };
    const sv = C.$('#smSave'); if (sv) sv.onclick = async () => {
      read();
      if (!s.ngayLay) { C.toast('Nhập ngày lấy mẫu.'); return; }
      if (!s.chiTieu.length) { C.toast('Chọn ít nhất 1 chỉ tiêu.'); return; }
      const el2 = eligible(s.projectId), bt = el2.staff.find(x => x.s.id === s.tnv), be = s.thietBi.map(i => el2.eq.find(x => x.e.id === i)).filter(x => x && !x.ok);
      if (bt && !bt.ok && isNew) { C.toast(`Không chọn được ${bt.s.hoTen}: ${bt.why}.`, 5000); return; }
      if (be.length && isNew) { C.toast(`Thiết bị không dùng được: ${be.map(x => x.e.id + ' (' + x.why + ')').join(', ')}`, 6000); return; }
      // kết luận tự động: có lần thử Không đạt → không đạt; tất cả đạt → đạt
      const ds = planOf(s).map(([a]) => s.kq[a]?.dat).filter(v => v != null);
      if (!s.ketLuan && ds.length) s.ketLuan = ds.includes(false) ? 'kd' : ds.length === planOf(s).length ? 'dat' : '';
      if (s.status === 'received' && ds.length) s.status = 'testing';
      if (s.status === 'testing' && !pending(s).length) s.status = 'review';
      // 6.12: sửa kết quả sau khi đã kiểm tra / phát hành → phải kiểm tra, duyệt lại
      if (!isNew && ['checked', 'issued'].includes(s0.status) && (stab(s.kq) !== stab(s0.kq || {}) || s.ketLuan !== s0.ketLuan)) { s.status = 'review'; delete s.checkBy; delete s.duyetBy; C.toast('Kết quả thay đổi – mẫu chuyển về "Đã gửi – chờ kiểm tra" để kiểm tra, duyệt lại.', 6000); }
      if (isNew) { const g = grpOf(catOf(s.chiTieu[0])?.nhom); s.id = nextCode(s.projectId, g, s.ngayLay.slice(0, 4)); s.createdAt = new Date().toISOString(); }
      try { await put(s); C.toast(isNew ? 'Đã nhận mẫu ' + s.id : 'Đã lưu ' + s.id, 3500); dlg.close(); C.rerender('samples'); C.badge(); } catch (e) { C.toast('Không lưu được: ' + e.message, 5000); }
    };
    // 6.12 – nút quy trình duyệt
    dlg.querySelectorAll('[data-flow]').forEach(b => b.onclick = async () => {
      const f = b.dataset.flow, now = new Date().toISOString(), me = myMail(), nm = (C.ME() || {}).name || me;
      if (stab((read(), s.kq)) !== stab(s0.kq || {})) { C.toast('Bạn vừa sửa kết quả – bấm Lưu trước, rồi mới gửi / kiểm tra / duyệt.', 5000); return; }
      const o = JSON.parse(JSON.stringify(s0));
      if (f === 'send') { if (pending(o).length && !confirm('Còn lần thử chưa có kết quả. Vẫn gửi kiểm tra?')) return; o.status = 'review'; o.guiBy = me; o.guiAt = now; }
      if (f === 'check') { o.status = 'checked'; o.checkBy = me; o.checkAt = now; o.nguoiKiemTra = nm; }
      if (f === 'issue') { o.status = 'issued'; o.duyetBy = me; o.duyetAt = now; o.ngayPhatHanh = o.ngayPhatHanh || today(); o.nguoiDuyet = nm; }
      if (f === 'back') {
        const ly = (C.$('#smRet')?.value || '').trim(); if (ly.length < 5) { C.toast('Ghi lý do trả lại (ít nhất 5 ký tự).'); C.$('#smRet')?.focus(); return; }
        o.traLai = { lyDo: ly.slice(0, 300), by: me, ten: nm, at: now, tu: o.status }; o.status = 'testing'; delete o.checkBy; delete o.duyetBy; delete o.ngayPhatHanh;
      }
      try { await put(o); C.toast({ send: 'Đã gửi kiểm tra ', check: 'Đã kiểm tra ', issue: 'Đã duyệt – phát hành ', back: 'Đã trả lại ' }[f] + o.id, 3500); dlg.close(); C.rerender('samples'); C.badge(); }
      catch (e) { C.toast('Không thực hiện được: ' + (/permission/i.test(e.message) ? 'không đúng quy trình hoặc không đủ quyền (người duyệt phải khác người nhập kết quả).' : e.message), 6000); }
    });
    const dl = C.$('#smDel'); if (dl) dl.onclick = async () => { if (!confirm(`Xóa mẫu ${s.id}? (Đưa vào thùng rác 30 ngày, không xóa hẳn.)`)) return; await put({ ...s0, deleted: true, deletedAt: new Date().toISOString() }); dlg.close(); C.rerender('samples'); C.toastUndo(`Đã xóa ${s.id}`, async () => { await put({ ...s0, deleted: false, deletedAt: '' }); C.rerender('samples'); }); };
  };
  draw(); dlg.showModal();
}
// 6.12 – khung quy trình duyệt: Nháp (nhận mẫu / đang thí nghiệm) → Đã gửi → Đã kiểm tra → Đã duyệt – phát hành
function flowHTML(s) {
  const me = myMail(), st = s.status || 'received', who = e => esc(staffData().list.find(x => (x.email || '').toLowerCase() === e)?.hoTen || String(e || '').split('@')[0] || '–');
  const steps = [['draft', 'Nháp'], ['review', 'Đã gửi'], ['checked', 'Đã kiểm tra'], ['issued', 'Đã duyệt']], cur = st === 'received' || st === 'testing' ? 'draft' : st;
  const ix = steps.findIndex(x => x[0] === cur), self = s.kqBy && s.kqBy === me;
  const btn = [];
  if (cur === 'draft' && canEd()) btn.push('<button class="btn sm" data-flow="send">📤 Gửi kiểm tra</button>');
  if (st === 'review' && canEd()) btn.push(self ? '<span class="small muted">Bạn nhập kết quả – người khác kiểm tra.</span>' : '<button class="btn sm ok" data-flow="check">✔ Đã kiểm tra</button>');
  if (st === 'checked' && can('smp.issue')) btn.push(self ? '<span class="small muted">Bạn nhập kết quả – Trưởng PTN khác duyệt.</span>' : '<button class="btn sm ok" data-flow="issue">✔ Duyệt – phát hành</button>');
  const canBack = (st === 'review' || st === 'checked') ? canEd() : st === 'issued' ? can('smp.issue') : false;
  return `<div class="sm-flow"><ol class="sm-steps">${steps.map(([k, n], i) => `<li class="${i < ix ? 'done' : i === ix ? 'cur' : ''}">${n}</li>`).join('')}</ol>
    <div class="small sm-who">${s.kqBy ? `Nhập kết quả: <b>${who(s.kqBy)}</b>` : ''}${s.checkBy ? ` · Kiểm tra: <b>${who(s.checkBy)}</b>` : ''}${s.duyetBy ? ` · Duyệt: <b>${who(s.duyetBy)}</b>` : ''}</div>
    ${s.traLai && cur === 'draft' ? `<div class="sm-ret">↩ Bị trả lại (${esc(C.fmtDate((s.traLai.at || '').slice(0, 10)))}, ${esc(s.traLai.ten || who(s.traLai.by))}): <b>${esc(s.traLai.lyDo)}</b></div>` : ''}
    <div class="btns">${btn.join('')}${canBack ? `<input id="smRet" placeholder="Lý do trả lại (bắt buộc)" maxlength="300"><button class="btn sm ghost danger" data-flow="back">↩ Trả lại</button>` : ''}</div></div>`;
}
// tạo hàng loạt mẫu nén bê tông từ cấu kiện đã đổ (dự án đang mở) chưa có trong sổ
async function fromPour() {
  const pid = C.PID(), have = sampledCodes(pid), cut = addD(today(), -35);
  let L = C.pours().filter(r => !have.has(r.hangMuc + '|' + r.code));
  const comp = cat().find(c => isCompress(c));
  if (!comp) { C.toast('Chưa có danh mục phép thử (cần chỉ tiêu "cường độ chịu nén của bê tông").', 5000); return; }
  if (!L.length) { C.toast('Mọi cấu kiện đã đổ đều đã có mẫu trong sổ.'); return; }
  const old = L.filter(r => r.d < cut);
  if (old.length && !confirm(`Có ${old.length} cấu kiện đổ trước ${C.fmtDate(cut)} (đã qua tuổi 28 ngày).\nOK = tạo cả các mẫu cũ này (sẽ cần nhập bù kết quả)\nHủy = chỉ tạo cho cấu kiện đổ trong 35 ngày gần đây (${L.length - old.length}).`)) L = L.filter(r => r.d >= cut);
  if (!L.length) { C.toast('Không có cấu kiện đổ trong 35 ngày gần đây cần tạo mẫu.'); return; }
  if (!confirm(`Tạo ${L.length} mẫu nén bê tông (chỉ tiêu ${comp.id}) cho các cấu kiện đã đổ của ${C.projShort(pid)} chưa có trong sổ?\nNgày lấy mẫu = ngày đổ; tuổi 7 và 28 ngày (dầm: 3, 7, 28).`)) return;
  let n = 0;
  for (const r of L.sort((a, b) => a.d.localeCompare(b.d))) {
    const id = nextCode(pid, 'BT', r.d.slice(0, 4));
    await put({ id, projectId: pid, hangMuc: r.hangMuc, maCK: r.code, viTri: r.item, loaiMau: 'Mẫu lập phương 15×15×15 cm', chiTieu: [+comp.id], ngayLay: r.d, tuoi: r.girder ? [3, 7, 28] : [7, 28], tnv: '', thietBi: [], status: 'received', kq: {}, nguon: 'lịch đổ bê tông', createdAt: new Date().toISOString() }); n++;
  }
  C.toast(`Đã tạo ${n} mẫu`, 3500); C.rerender('samples'); C.badge();
}
// phiếu kết quả (mẫu chung theo ISO/IEC 17025 – thay bằng mẫu công ty khi có)
async function printResult(id) {
  const s = SM.list.find(x => x.id === id); if (!s) return;
  const w = window.open('', '_blank'); if (!w) { C.toast('Trình duyệt chặn cửa sổ in.'); return; }   // mở trước khi chờ (tránh bị chặn cửa sổ)
  const qrTag = await qrSvgAsync(location.origin + location.pathname + '?mau=' + encodeURIComponent(s.id), 3, 1).catch(() => '');
  const tnv = staffData().list.find(x => x.id === s.tnv), eqs = (s.thietBi || []).map(i => equipData().list.find(e => e.id === i)).filter(Boolean);
  w.document.write(`<!doctype html><html lang="vi"><head><meta charset="utf-8"><title>Phiếu kết quả ${esc(s.id)}</title><style>body{font-family:'Times New Roman',serif;margin:15mm;font-size:12.5pt}h2{text-align:center;margin:8px 0 2px}table{border-collapse:collapse;width:100%;margin:8px 0}td,th{border:1px solid #000;padding:4px 6px}.hd{display:flex;justify-content:space-between;align-items:flex-start}.qr svg{width:28mm;height:28mm}.sg{display:grid;grid-template-columns:1fr 1fr 1fr;text-align:center;margin-top:20px}.sg div{min-height:85px}.kv td:first-child{width:32%;font-weight:bold}@page{size:A4}</style></head><body>
  <div class="hd"><div><b>CÔNG TY CP TVXD HOÀNG LONG</b><br><b>PHÒNG THÍ NGHIỆM LAS-XD 58.042</b></div><div class="qr">${qrTag}</div></div>
  <h2>PHIẾU KẾT QUẢ THÍ NGHIỆM</h2><p style="text-align:center">Số: <b>${esc(s.soPhieu || s.id)}</b> · ${s.ngayPhatHanh ? 'Ngày phát hành: ' + C.fmtDate(s.ngayPhatHanh) : '<i>(bản nháp – chưa phát hành)</i>'}</p>
  <table class="kv"><tr><td>Dự án</td><td>${esc(C.projName(s.projectId))}</td></tr><tr><td>Hạng mục / cấu kiện</td><td>${esc([C.bname(s.hangMuc), s.maCK, s.viTri].filter(Boolean).join(' · '))}</td></tr><tr><td>Mã mẫu · loại mẫu</td><td>${esc(s.id)} · ${esc(s.loaiMau)}</td></tr><tr><td>Ngày lấy mẫu</td><td>${C.fmtDate(s.ngayLay)}</td></tr><tr><td>Thí nghiệm viên</td><td>${esc(tnv?.hoTen || '')}</td></tr><tr><td>Thiết bị</td><td>${esc(eqs.map(e => e.id + ' ' + e.ten + (e.ngayHetHan ? ' (HC đến ' + C.fmtDate(e.ngayHetHan) + ')' : '')).join('; '))}</td></tr></table>
  <table><tr><th>Chỉ tiêu</th><th>Tiêu chuẩn</th><th>Lần thử</th><th>Ngày thử</th><th>Kết quả</th><th>Đánh giá</th></tr>${(s.chiTieu || []).map(i => catOf(i)).filter(Boolean).flatMap(c => planOf(s).map(([a, d], k) => `<tr>${k ? '' : `<td rowspan="${planOf(s).length}">${esc(c.chiTieu)}</td><td rowspan="${planOf(s).length}">${esc(c.tieuChuan.split(';')[0])}</td>`}<td>${a === '_' ? '' : a + ' ngày'}</td><td>${C.fmtDate(d)}</td><td>${esc(s.kq?.[a]?.giaTri || '')}</td><td>${s.kq?.[a]?.dat === true ? 'Đạt' : s.kq?.[a]?.dat === false ? 'Không đạt' : ''}</td></tr>`)).join('')}</table>
  <p><b>Kết luận:</b> ${s.ketLuan === 'dat' ? 'Mẫu ĐẠT yêu cầu.' : s.ketLuan === 'kd' ? 'Mẫu KHÔNG ĐẠT yêu cầu.' + (s.xuLy ? ' Biện pháp xử lý: ' + esc(s.xuLy) : '') : '…'}</p>
  <p style="font-size:10.5pt"><i>Kết quả chỉ có giá trị trên mẫu thử. Quét mã QR để tra cứu phiếu trên hệ thống.</i></p>
  <div class="sg"><div><b>Thí nghiệm viên</b><br><br><br><br>${esc(tnv?.hoTen || '')}</div><div><b>Kiểm tra</b><br><br><br><br>${esc(s.nguoiKiemTra || '')}</div><div><b>Phụ trách PTN</b><br><br><br><br>${esc(s.nguoiDuyet || '')}</div></div></body></html>`);
  w.document.close(); printLater(w);
}
function exportXlsx() {
  const rows = [['SỔ NHẬN MẪU – PHÒNG THÍ NGHIỆM LAS-XD 58.042'], [`Ngày xuất ${C.fmtDate(today())}`], [], ['Mã mẫu', 'Dự án', 'Hạng mục', 'Cấu kiện', 'Vị trí', 'Loại mẫu', 'Chỉ tiêu', 'Ngày lấy', 'Lịch thử', 'Kết quả', 'TNV', 'Thiết bị', 'Trạng thái', 'Kết luận', 'Biện pháp xử lý'],
    ...SM.list.filter(s => !s.deleted).sort((a, b) => a.id.localeCompare(b.id)).map(s => [s.id, C.projShort(s.projectId), C.bname(s.hangMuc), s.maCK, s.viTri, s.loaiMau, (s.chiTieu || []).map(i => catOf(i)?.chiTieu || i).join('; '), C.fmtDate(s.ngayLay), planOf(s).map(([a, d]) => (a === '_' ? 'TN' : a + 'd') + ' ' + C.fmtDate(d)).join('; '), planOf(s).map(([a]) => s.kq?.[a]?.giaTri ? (a === '_' ? '' : a + 'd: ') + s.kq[a].giaTri : '').filter(Boolean).join('; '), staffData().list.find(x => x.id === s.tnv)?.hoTen || s.tnv, (s.thietBi || []).join('; '), ST_SM[s.status]?.[1], s.ketLuan === 'dat' ? 'Đạt' : s.ketLuan === 'kd' ? 'Không đạt' : '', s.xuLy || ''])];
  C.download(`so-nhan-mau_${today().replace(/-/g, '')}.xlsx`, C.toXLSX([{ name: 'So nhan mau', rows, widths: [20, 10, 18, 12, 18, 20, 36, 11, 30, 26, 18, 16, 14, 11, 26] }]));
}
export function sampleDeepLink() { const id = new URLSearchParams(location.search).get('mau'); if (!id) return false; load(); const go = () => { if (!SM.loaded) return setTimeout(go, 400); openSample(id); }; go(); return true; }
export function samplesClick(a) {
  const k = a.dataset.act; if (!/^sm/.test(k)) return false;
  switch (k) {
    case 'smOpen': openSample(a.dataset.id); return true;
    case 'smNew': if (canEd()) openSample(''); return true;
    case 'smFromPour': if (canEd()) fromPour(); return true;
    case 'smPrint': printResult(a.dataset.id); return true;
    case 'smXlsx': exportXlsx(); return true;
    case 'smSt': SM.st = SM.st === a.dataset.k ? '' : a.dataset.k; break;
    default: return false;
  }
  C.rerender('samples'); return true;
}
export function samplesChange(t) { const m = { smProj: 'proj', smGrp: 'grp', smSt: 'st' }[t.id]; if (!m || t.closest('#dlgHelp')) return false; SM[m] = t.value; C.rerender('samples'); return true; }
export function samplesInput(t) { if (t.id !== 'smQ') return false; SM.q = t.value; const p = t.selectionStart; C.rerender('samples'); const n = C.$('#smQ'); if (n) { n.focus(); n.setSelectionRange(p, p); } return true; }
export const samplesData = () => SM;
export { openSample };
// in sau khi trang in đã dựng xong – gọi từ trang mẹ để tương thích Content-Security-Policy (không dùng script nội tuyến)
function printLater(w) { setTimeout(() => { try { w.focus(); w.print(); } catch (e) { } }, 350); }
