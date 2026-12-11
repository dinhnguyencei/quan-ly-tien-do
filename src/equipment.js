import { can } from './perms.ts';
// ================================================================ QUẢN LÝ THIẾT BỊ (v5.26) – module PTN LAS-XD 58.042
// Collection mới:
//   equipment/{maTB}            – lý lịch thiết bị + hiệu chuẩn gần nhất (ngày hết hạn tự tính) + vị trí hiện tại
//   calibrations/{id}           – lịch sử hiệu chuẩn / kiểm định / bảo trì / sửa chữa
//   equipmentTransfers/{id}     – phiếu điều chuyển: Đang vận chuyển → Đã nhận
//   testCatalog/{stt}           – danh mục 185 chỉ tiêu (liên kết thiết bị ↔ chỉ tiêu)
import { qrSvg, loadQR } from './ui/qr.js';
import { staffData } from './staff.js';
import { setHTML, insertHTML } from './ui/html';
import { attPanel } from './ui/attach-panel.js';
import { dataTable } from './ui/table.js';
import { syncCol, idbGet, idbSet } from './data/sync';
let C = null;
const EQ = { list: [], cal: [], tr: [], cat: [], loaded: false, loading: false, view: 'table', q: '', loc: '', st: '', cs: '', sel: new Set(), unsub: [] };
const LS = 'ptn-db';
const TT = ['Đang sử dụng', 'Hỏng', 'Đang sửa', 'Chờ hiệu chuẩn', 'Thanh lý'];
// v5.45: tình trạng hiển thị 3 lựa chọn – Bình thường / Sửa chữa / Hỏng (giá trị lưu trong dữ liệu không đổi)
const TT3 = [['Đang sử dụng', 'Bình thường'], ['Đang sửa', 'Sửa chữa'], ['Hỏng', 'Hỏng']];
const ttName = t => ({ 'Đang sử dụng': 'Bình thường', 'Đang sửa': 'Sửa chữa', 'Hỏng': 'Hỏng', 'Chờ hiệu chuẩn': 'Bình thường', 'Thanh lý': 'Thanh lý' })[t] || t || 'Bình thường';
const ttOpts = cur => [...TT3, ...(cur === 'Thanh lý' ? [['Thanh lý', 'Thanh lý']] : [])].map(([v, n]) => `<option value="${v}" ${(cur === 'Chờ hiệu chuẩn' ? 'Đang sử dụng' : cur || 'Đang sử dụng') === v ? 'selected' : ''}>${n}</option>`).join('');
const CAL_T = () => +(C.settings().calDays || 30);
const today = () => C.todayISO();
const daysTo = d => Math.round((Date.parse(d) - Date.parse(today())) / 864e5);
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const esc = s => C.esc(s ?? '');
const nfc = v => typeof v === 'string' ? v.normalize('NFC').trim() : v;
const lsGet = () => { try { return JSON.parse(localStorage.getItem(LS) || '{}'); } catch (e) { return {}; } };
const lsSet = db => { try { localStorage.setItem(LS, JSON.stringify(db)); } catch (e) { C.toast('Không lưu được trên trình duyệt: ' + e.message); } };
export function initEquip(ctx) { C = ctx; }

// ---------------------------------------------------------------- vị trí: dự án (projectId) · PTN chính ('ptn') · trạm ('tram:<tên>')
const TRAM = ['Quảng Ngãi', 'Gia Lai', 'Khánh Hòa', 'Vĩnh Long', 'Tây Ninh'];
const projShort = pid => { const p = C.regList().find(x => x.id === pid), n = (p?.name || pid || '').replace(/^Dự án\s*/i, ''); return /quy nhơn/i.test(n) ? 'QN–PLK' : /hoài nhơn/i.test(n) ? 'QN–HN' : /cù mông/i.test(n) ? 'Hầm Cù Mông' : n.slice(0, 24); };
const locs = () => [['ptn', 'Phòng thí nghiệm chính'], ...C.regList().map(p => [p.id, projShort(p.id)]), ...[...new Set([...EQ.list.map(e => e.viTri), ...EQ.tr.map(t => t.to)].filter(v => String(v || '').startsWith('ext:')))].map(v => [v, v.slice(4)]), ...TRAM.map(t => ['tram:' + t, 'Trạm ' + t])];
const locName = v => !v ? '–' : v === 'ptn' ? 'Phòng thí nghiệm chính' : String(v).startsWith('ext:') ? v.slice(4) : v.startsWith('tram:') ? 'Trạm ' + v.slice(5) : projShort(v);
function locParse(s) {
  const t = nfc(String(s || '')); if (!t) return '';
  if (/ptn/i.test(t)) return 'ptn';
  const tr = TRAM.find(x => t.toLowerCase().includes(x.toLowerCase())); if (tr && /trạm/i.test(t)) return 'tram:' + tr;
  const L = C.regList(), u = t.toUpperCase();
  if (u === 'QN-PLK' || u === 'MAIN') return (L.find(p => p.id === 'main') || {}).id || '';
  if (/CU-MONG|CÙ MÔNG/i.test(t)) return (L.find(p => p.id === 'ham-cu-mong' || /cù mông/i.test(p.name || '')) || {}).id || '';
  if (u === 'QN-HN' || /hoài nhơn/i.test(t)) return (L.find(p => /hoài nhơn/i.test(p.name || '')) || {}).id || '';
  return (L.find(p => p.id === t || (p.name || '').toLowerCase() === t.toLowerCase()) || {}).id || (tr ? 'tram:' + tr : '');
}

// ---------------------------------------------------------------- tải / ghi
function load() {
  if (EQ.loaded || EQ.loading) return;
  if (EQ.catOnly) { EQ.unsub.forEach(f => { try { f(); } catch (e) { } }); EQ.unsub = []; EQ.catOnly = false; }
  if (!C.ONLINE()) { const db = lsGet(); EQ.list = Object.values(db.equipment || {}); EQ.cal = Object.values(db.calibrations || {}); EQ.tr = Object.values(db.equipmentTransfers || {}); setCat(Object.values(db.testCatalog || {})); EQ.loaded = true; return; }
  EQ.loading = true; const cl = C.CLOUD();
  EQ.unsub.push(syncCol(cl, 'equipment', L => { EQ.list = L; EQ.loaded = true; EQ.loading = false; C.rerender('equip'); }, e => { EQ.loading = false; EQ.err = e.message; C.rerender('equip'); }));
  EQ.unsub.push(syncCol(cl, 'calibrations', L => { EQ.cal = L; C.rerender('equip'); }, () => { }));
  EQ.unsub.push(syncCol(cl, 'equipmentTransfers', L => { EQ.tr = L; C.rerender('equip'); }, () => { }));
  EQ.unsub.push(syncCol(cl, 'testCatalog', L => { setCat(L); clearTimeout(EQ.catT); EQ.catT = setTimeout(() => C.rerender('equip'), 400); }, () => { }));
}
async function audit(col, id, before, after) {
  if (!C.ONLINE()) return; const me = C.ME() || {};
  try { await C.CLOUD().addLogs([{ uid: me.uid, email: me.email || '', name: me.name || '', col, docId: id, before: JSON.stringify(before ?? null).slice(0, 4000), after: JSON.stringify(after ?? null).slice(0, 4000) }], 'auditLogs'); } catch (e) { }
}
const KEY = { equipment: 'list', calibrations: 'cal', equipmentTransfers: 'tr', testCatalog: 'cat' };
async function put(col, o) {
  const doc = { ...o, updatedAt: new Date().toISOString(), updatedBy: (C.ME() || {}).email || 'local' }; delete doc.id;
  const before = EQ[KEY[col]].find(x => x.id === o.id);
  if (!C.ONLINE()) { const db = lsGet(); (db[col] ||= {})[o.id] = { id: o.id, ...doc }; lsSet(db); EQ[KEY[col]] = Object.values(db[col]); return; }
  await C.CLOUD().set(`${col}/${o.id}`, doc);
  if (col !== 'testCatalog') audit(col, o.id, before, doc);
}

// ---------------------------------------------------------------- hiệu chuẩn
export function addMonths(d, m) { if (!d || !m) return ''; const [y, mo, da] = d.split('-').map(Number), t = new Date(Date.UTC(y, mo - 1 + +m, 1)); const last = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() + 1, 0)).getUTCDate(); t.setUTCDate(Math.min(da, last)); t.setUTCDate(t.getUTCDate() - 1); return t.toISOString().slice(0, 10); }
// v5.44: loại thiết bị – Hiệu chuẩn / Kiểm định / Công cụ (không cần hiệu chuẩn). Chưa ghi loại = Hiệu chuẩn.
export const LOAI_TB = ['Hiệu chuẩn', 'Kiểm định', 'Công cụ'];
export const loaiTB = e => LOAI_TB.includes(e?.loaiTB) ? e.loaiTB : 'Hiệu chuẩn';
const isTool = e => loaiTB(e) === 'Công cụ';
const CK_DEF = 12; // chu kỳ mặc định (tháng) khi chưa nhập
const ckOf = e => +e?.chuKy || CK_DEF;
/** hạn hiệu chuẩn / kiểm định tiếp theo = ngày hiệu chuẩn gần nhất + chu kỳ (mặc định 12 tháng) */
export const nextCal = e => isTool(e) ? '' : e?.ngayHC ? addMonths(e.ngayHC, ckOf(e)) : (e?.ngayHetHan || '');
const hcWord = e => loaiTB(e) === 'Kiểm định' ? 'kiểm định' : 'hiệu chuẩn';
export function calStatus(e) {
  if (e.tinhTrang === 'Thanh lý') return 'na';
  if (isTool(e)) return 'tool';
  e = { ...e, ngayHetHan: nextCal(e) };
  if (!e.ngayHetHan) return 'unknown';
  const d = daysTo(e.ngayHetHan); return d < 0 ? 'expired' : d <= CAL_T() ? 'soon' : 'ok';
}
const CS = { ok: ['ok', 'Còn hạn'], soon: ['soon', 'Sắp đến hạn'], expired: ['exp', 'Quá hạn'], unknown: ['unk', 'Chưa hiệu chuẩn'], na: ['na', 'Thanh lý'], tool: ['tool', 'Không hiệu chuẩn'] };
const badge = (st, e) => `<span class="ps-b ps-${CS[st][0]}">${e && st === 'unknown' && loaiTB(e) === 'Kiểm định' ? 'Chưa kiểm định' : CS[st][1]}</span>`;
const TTC = { 'Đang sử dụng': 'ok', 'Hỏng': 'exp', 'Đang sửa': 'soon', 'Chờ hiệu chuẩn': 'ok', 'Thanh lý': 'unk' };
const ttBadge = t => `<span class="ps-b ps-${TTC[t] || 'unk'}">${esc(ttName(t))}</span>`;
const transitOf = e => EQ.tr.find(t => t.status === 'transit' && (t.items || []).some(i => i.maTB === e.id));
export function equipWarnings() {
  const out = [];
  for (const e of EQ.list) {
    const st = calStatus(e);
    const nx = nextCal(e); if (st === 'expired' || st === 'soon') out.push({ kind: 'cal', id: e.id, proj: e.viTri || '', due: nx, days: daysTo(nx), level: st === 'expired' ? 'late' : 'soon', text: `${e.id} ${e.ten}: ${st === 'expired' ? 'quá hạn ' + hcWord(e) + ' ' + C.fmtDate(nx) : 'đến hạn ' + hcWord(e) + ' ' + C.fmtDate(nx) + ` (còn ${daysTo(nx)} ngày)`} · ${locName(e.viTri)}` });
    if (e.tinhTrang === 'Hỏng') out.push({ kind: 'broken', id: e.id, proj: e.viTri || '', level: 'late', text: `${e.id} ${e.ten}: đang hỏng, chưa xử lý · ${locName(e.viTri)}` });
  }
  for (const t of EQ.tr) if (t.status === 'transit') out.push({ kind: 'transfer', id: t.soPhieu, proj: t.to, due: t.ngay, level: daysTo(t.ngay) < -3 ? 'late' : 'soon', text: `Phiếu ${t.soPhieu}: ${t.items.length} thiết bị → ${locName(t.to)} chưa xác nhận nhận (gửi ${C.fmtDate(t.ngay)})` });
  return out;
}

// ---------------------------------------------------------------- giao diện
const canEd = () => can('equip.w');
export function renderEquip() {
  const host = C.$('#tab-equip'); if (!host) return;
  loadQR().catch(() => { });   // tem QR trong hồ sơ thiết bị
  if (!can('equip.r')) { setHTML(host, '<div class="card"><p class="muted">Bạn chưa được cấp quyền xem Thiết bị.</p></div>'); return; }
  load();
  if (!EQ.loaded) { setHTML(host, `<div class="card"><p class="muted">${EQ.err ? 'Không đọc được dữ liệu thiết bị: ' + esc(EQ.err) : 'Đang tải dữ liệu thiết bị…'}</p></div>`); return; }
  const act = EQ.list.filter(e => e.tinhTrang !== 'Thanh lý');
  const L = EQ.list.filter(e => (!EQ.loai || loaiTB(e) === EQ.loai) && (!EQ.loc || (e.viTri || '') === EQ.loc) && (!EQ.st || e.tinhTrang === EQ.st || (EQ.st === 'Đang sử dụng' && e.tinhTrang === 'Chờ hiệu chuẩn')) && (!EQ.cs || calStatus(e) === EQ.cs || (EQ.cs === 'warn' && ['expired', 'soon', 'unknown'].includes(calStatus(e))))
    && (!EQ.q || `${e.id} ${e.ten} ${e.model} ${e.serial} ${e.hang}`.toLowerCase().includes(EQ.q.toLowerCase()))).sort((a, b) => a.id.localeCompare(b.id, 'vi', { numeric: true }));
  const n = k => act.filter(e => calStatus(e) === k).length, pend = EQ.tr.filter(t => t.status === 'transit').length;
  setHTML(host, `
  <div class="eq-sum">
    <div class="ps-sb"><div class="ps-sb-h"><b>${act.length}</b><span>thiết bị</span></div><div class="ps-sb-l">
      ${LOAI_TB.map(t => `<button class="ps-chip ${EQ.loai === t ? 'on' : ''}" data-act="eqF" data-k="loai" data-v="${t}"><span>${t === 'Công cụ' ? 'Công cụ (không hiệu chuẩn)' : t}</span><b>${act.filter(e => loaiTB(e) === t).length}</b></button>`).join('')}</div></div>
    <div class="ps-sb"><div class="ps-sb-h"><b>${act.length - n('tool')}</b><span>cần hiệu chuẩn / kiểm định</span></div><div class="ps-sb-l">
      <button class="ps-chip ${EQ.cs === 'ok' ? 'on' : ''}" data-act="eqF" data-k="cs" data-v="ok"><span>Còn hạn</span><b>${n('ok')}</b></button>
      <button class="ps-chip ${n('soon') ? 'warn' : ''} ${EQ.cs === 'soon' ? 'on' : ''}" data-act="eqF" data-k="cs" data-v="soon"><span>Sắp đến hạn (≤ ${CAL_T()} ngày)</span><b>${n('soon')}</b></button>
      <button class="ps-chip ${n('expired') ? 'bad' : ''} ${EQ.cs === 'expired' ? 'on' : ''}" data-act="eqF" data-k="cs" data-v="expired"><span>Quá hạn</span><b>${n('expired')}</b></button>
      <button class="ps-chip ${EQ.cs === 'unknown' ? 'on' : ''}" data-act="eqF" data-k="cs" data-v="unknown"><span>Chưa hiệu chuẩn</span><b>${n('unknown')}</b></button></div></div>
    <div class="ps-sb"><div class="ps-sb-l">
      <button class="ps-chip ${EQ.st === 'Đang sửa' ? 'on' : ''}" data-act="eqF" data-k="st" data-v="Đang sửa"><span>Sửa chữa</span><b>${act.filter(e => e.tinhTrang === 'Đang sửa').length}</b></button>
      <button class="ps-chip ${act.some(e => e.tinhTrang === 'Hỏng') ? 'bad' : ''} ${EQ.st === 'Hỏng' ? 'on' : ''}" data-act="eqF" data-k="st" data-v="Hỏng"><span>Hỏng</span><b>${act.filter(e => e.tinhTrang === 'Hỏng').length}</b></button>
      <button class="ps-chip ${pend ? 'warn' : ''}" data-act="eqView" data-k="transfers"><span>Phiếu chờ nhận</span><b>${pend}</b></button></div></div>
  </div>
  <div class="filters">
    <span class="seg">${[['table', 'Danh sách'], ['transfers', 'Phiếu điều chuyển'], ['calendar', 'Lịch hiệu chuẩn']].map(([k, t]) => `<button class="btn sm ${EQ.view === k ? '' : 'ghost'}" data-act="eqView" data-k="${k}">${t}</button>`).join('')}</span>
    <span class="grow"></span>
    ${canEd() ? `<button class="btn sm" data-act="eqNew">Thêm thiết bị</button><button class="btn sm ghost" data-act="eqImport">Nhập Excel</button>` : ''}<button class="btn sm ghost" data-act="eqTpl">File mẫu</button><button class="btn sm ghost" data-act="eqXlsx">Xuất Excel</button>
  </div>
  ${EQ.view === 'transfers' ? transfersHTML() : EQ.view === 'calendar' ? calendarHTML() : EQ.view === 'catalog' ? catalogHTML() : listHTML(L)}`);
  if (!EQ.view || EQ.view === 'table') eqTable().render(C.$('#eqTbl'), L);
}
// 6.8: danh sách thiết bị dùng bảng chung – giữ bộ lọc / tìm / chọn ở trên, thêm sắp xếp cột, chọn cột, phân trang, Excel phần đang lọc
let EQ_TBL = null;
function eqTable() {
  return EQ_TBL ||= dataTable({
    id: 'equip', exportName: 'thiet-bi-dang-loc', sheet: 'Thiet bi', toXLSX: C.toXLSX, download: C.download, sort: 'id', pageSize: 100,
    empty: 'Chưa có thiết bị – bấm "File mẫu" để điền danh sách rồi "Nhập Excel", hoặc "Thêm thiết bị".',
    rowAttr: e => e.tinhTrang === 'Thanh lý' ? 'class="ps-left"' : '',
    columns: [
      { key: 'sel', label: 'Chọn', get: () => '', sort: false, filter: false, export: false,
        head: () => { const V = EQ_TBL?.view || []; return `<input type="checkbox" data-act="eqSelAll" aria-label="Chọn tất cả" ${V.length && V.every(e => EQ.sel.has(e.id)) ? 'checked' : ''}>`; },
        html: e => `<input type="checkbox" data-eqsel="${esc(e.id)}" aria-label="Chọn ${esc(e.id)}" ${EQ.sel.has(e.id) ? 'checked' : ''}>` },
      { key: 'id', label: 'Mã', get: e => e.id, filter: false, html: e => `<a href="#" data-act="eqOpen" data-id="${esc(e.id)}"><b>${esc(e.id)}</b></a>`, xw: 10 },
      { key: 'ten', label: 'Tên thiết bị', get: e => e.ten, filter: false, xw: 40,
        html: e => `<a href="#" data-act="eqOpen" data-id="${esc(e.id)}">${esc(e.ten)}</a>${e.model || e.serial ? `<div class="ps-dd">${esc([e.model, e.serial].filter(Boolean).join(' · '))}</div>` : ''}` },
      { key: 'model', label: 'Model', get: e => e.model || '', filter: false, hide: true },
      { key: 'serial', label: 'Số serial', get: e => e.serial || '', filter: false, hide: true },
      { key: 'hang', label: 'Hãng / nước', get: e => e.hang || '', filter: false, hide: true },
      { key: 'loai', label: 'Loại', get: e => loaiTB(e), filter: false, html: e => `<span class="small">${esc(loaiTB(e))}</span>` },
      { key: 'vt', label: 'Vị trí', get: e => locName(e.viTri), filter: false, html: e => `<span class="small">${esc(locName(e.viTri))}</span>`, xw: 24 },
      { key: 'tr', label: 'Điều chuyển', get: e => { const t = lastTr(e); return t ? `${locName(t.to)} ${C.fmtDate(t.ngay)}`.trim() : ''; }, filter: false, sort: false, html: e => trCell(e) },
      { key: 'hc', label: 'Ngày hiệu chuẩn', get: e => isTool(e) ? '' : C.fmtDate(e.ngayHC) || '', sortVal: e => e.ngayHC || '', filter: false,
        html: e => `${isTool(e) ? '<span class="muted">–</span>' : C.fmtDate(e.ngayHC) || '<span class="muted">chưa nhập</span>'}${!isTool(e) && e.ngayHC ? `<div class="ps-dd">chu kỳ ${ckOf(e)} tháng</div>` : ''}`, nowrap: true },
      { key: 'nx', label: 'Hiệu chuẩn tiếp theo', get: e => C.fmtDate(nextCal(e)) || '', sortVal: e => nextCal(e) || '9999', filter: false, nowrap: true,
        html: e => { const st = calStatus(e), nx = nextCal(e), d = nx ? daysTo(nx) : null; return nx ? `<b class="${st === 'expired' ? 'tk-late' : st === 'soon' ? 'ps-t-soon' : ''}">${C.fmtDate(nx)}</b><div class="ps-dd">${d < 0 ? 'quá ' + -d + ' ngày' : 'còn ' + d + ' ngày'}</div>` : '<span class="muted">–</span>'; } },
      { key: 'cs', label: 'Trạng thái', get: e => CS[calStatus(e)]?.[1] || '', filter: false, html: e => badge(calStatus(e), e) },
      { key: 'tt', label: 'Tình trạng', get: e => ttName(e.tinhTrang), filter: false, html: e => ttBadge(e.tinhTrang) },
    ],
  });
}
function listHTML(L) {
  return `<div class="filters">
    <input type="search" id="eqQ" placeholder="Tìm mã, tên, model, serial…" value="${esc(EQ.q)}">
    <select id="eqLoc"><option value="">Mọi vị trí</option>${locs().map(([v, n]) => `<option value="${esc(v)}" ${EQ.loc === v ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select>
    <select id="eqSt"><option value="">Mọi tình trạng</option>${[...TT3, ['Thanh lý', 'Thanh lý']].map(([v, n]) => `<option value="${v}" ${EQ.st === v ? 'selected' : ''}>${n}</option>`).join('')}</select>
    <select id="eqCs"><option value="">Mọi trạng thái hiệu chuẩn</option><option value="warn" ${EQ.cs === 'warn' ? 'selected' : ''}>Cần chú ý</option>${['ok', 'soon', 'expired', 'unknown', 'tool'].map(k => `<option value="${k}" ${EQ.cs === k ? 'selected' : ''}>${CS[k][1]}</option>`).join('')}</select>
    <select id="eqLoai"><option value="">Mọi loại thiết bị</option>${LOAI_TB.map(t => `<option ${EQ.loai === t ? 'selected' : ''}>${t}</option>`).join('')}</select>
    ${EQ.sel.size ? `<b>${EQ.sel.size} đã chọn</b><button class="btn sm" data-act="eqTransfer">Điều chuyển các thiết bị đã chọn</button>${canEd() ? `<select id="eqSetLoai" title="Đặt loại cho các thiết bị đã chọn"><option value="">Đặt loại…</option>${[['Kiểm định', 'Kiểm định'], ['Hiệu chuẩn', 'Hiệu chuẩn'], ['Công cụ', 'Công cụ (không hiệu chuẩn)']].map(([v, n]) => `<option value="${v}">${n}</option>`).join('')}</select>` : ''}<button class="btn sm ghost" data-act="eqQR">▦ In tem QR</button><button class="btn sm ghost" data-act="eqSelNone">Bỏ chọn</button>` : '<span class="muted small">Tích ô để chọn nhiều thiết bị → điều chuyển, đặt loại, in tem QR.</span>'}
  </div>
  <div id="eqTbl" class="eq-tbl"></div>
  <p class="tiny muted">Hiệu chuẩn tiếp theo = ngày hiệu chuẩn (kiểm định) gần nhất + chu kỳ; chưa nhập chu kỳ thì tính 12 tháng. Công cụ không cần hiệu chuẩn thì không cảnh báo. Cảnh báo trước ${CAL_T()} ngày (Cài đặt → Cảnh báo).</p>`;
}
// cột "Điều chuyển": thiết bị đã điều chuyển → nơi đến và ngày; chưa điều chuyển → trống (bấm vào ô để điều chuyển)
const lastTr = e => EQ.tr.filter(t => (t.items || []).some(i => i.maTB === e.id)).sort((a, b) => (b.ngay || '').localeCompare(a.ngay || ''))[0];
function trCell(e) {
  const t = lastTr(e), ed = canEd() && e.tinhTrang !== 'Thanh lý';
  const info = t ? `<b>${esc(locName(t.to))}</b><div class="ps-dd">${t.status === 'transit' ? 'đang chuyển · gửi ' : 'từ '}${C.fmtDate(t.ngay)}</div>` : '';
  return ed ? `<button type="button" class="ps-mv ${t ? '' : 'empty eq-mv'}" data-act="eqMove" data-id="${esc(e.id)}" title="Bấm để điều chuyển ${esc(e.id)}">${info}</button>` : info;
}
function transfersHTML() {
  const L = [...EQ.tr].sort((a, b) => (b.ngay || '').localeCompare(a.ngay || ''));
  return `<div class="tbl-wrap"><table class="grid compact"><thead><tr><th>Số phiếu</th><th>Ngày</th><th>Thiết bị</th><th>Từ → Đến</th><th>Người giao</th><th>Người nhận</th><th>Lý do</th><th>Trạng thái</th><th></th></tr></thead><tbody>
  ${L.map(t => `<tr><td><b>${esc(t.soPhieu)}</b></td><td>${C.fmtDate(t.ngay)}</td><td class="small">${t.items.map(i => esc(i.maTB)).join(', ')}</td><td class="small">${esc([...new Set(t.items.map(i => locName(i.from)))].join(', '))} → <b>${esc(locName(t.to))}</b></td><td class="small">${esc(t.nguoiGiao)}</td><td class="small">${esc(t.nguoiNhan)}</td><td class="small">${esc(t.lyDo)}</td>
    <td>${t.status === 'received' ? `<span class="ps-b ps-ok">Đã nhận ${C.fmtDate(t.ngayNhan)}</span>` : '<span class="ps-b ps-soon">Đang vận chuyển</span>'}</td>
    <td class="nowrap">${t.status === 'transit' && canEd() ? `<button class="btn xs" data-act="eqRecv" data-id="${esc(t.id)}">✔ Xác nhận đã nhận</button> ` : ''}<button class="btn xs ghost" data-act="eqPrintTr" data-id="${esc(t.id)}">🖨 Phiếu</button></td></tr>`).join('') || '<tr><td colspan="9" class="muted center">Chưa có phiếu điều chuyển. Ở Danh sách, tích chọn thiết bị → "Điều chuyển các thiết bị đã chọn".</td></tr>'}</tbody></table></div>`;
}
function calendarHTML() {
  const [y, m] = (EQ.month || today().slice(0, 7)).split('-').map(Number), first = new Date(Date.UTC(y, m - 1, 1)), days = new Date(Date.UTC(y, m, 0)).getUTCDate(), off = (first.getUTCDay() + 6) % 7;
  const key = d => `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  const ev = {}; for (const e of EQ.list) { const nx = nextCal(e); if (nx && e.tinhTrang !== 'Thanh lý') (ev[nx] ||= []).push(e); }
  const cells = []; for (let i = 0; i < off; i++) cells.push('<div class="cal-d na"></div>');
  for (let d = 1; d <= days; d++) { const k = key(d), E = ev[k] || []; cells.push(`<div class="cal-d ${k === today() ? 'today' : ''}"><span>${d}</span>${E.map(e => `<a href="#" data-act="eqOpen" data-id="${esc(e.id)}" class="cal-e ps-${CS[calStatus(e)][0]}">${esc(e.id)}</a>`).join('')}</div>`); }
  const mon = n => { const t = new Date(Date.UTC(y, m - 1 + n, 1)); return t.toISOString().slice(0, 7); };
  const up = EQ.list.filter(e => nextCal(e) && e.tinhTrang !== 'Thanh lý' && daysTo(nextCal(e)) <= 90).map(e => ({ ...e, ngayHetHan: nextCal(e) })).sort((a, b) => a.ngayHetHan.localeCompare(b.ngayHetHan));
  return `<div class="cal-h"><button class="btn sm ghost" data-act="eqMonth" data-k="${mon(-1)}">◀</button><b>Tháng ${m}/${y} – ngày hết hạn hiệu chuẩn</b><button class="btn sm ghost" data-act="eqMonth" data-k="${mon(1)}">▶</button><button class="btn sm ghost" data-act="eqMonth" data-k="${today().slice(0, 7)}">Tháng này</button></div>
  <div class="cal">${['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'].map(x => `<div class="cal-w">${x}</div>`).join('')}${cells.join('')}</div>
  <h4>Hết hạn trong 90 ngày tới / đã quá hạn (${up.length})</h4><table class="grid compact"><tbody>${up.map(e => `<tr><td><a href="#" data-act="eqOpen" data-id="${esc(e.id)}"><b>${esc(e.id)}</b></a> ${esc(e.ten)}</td><td>${esc(locName(e.viTri))}</td><td>${C.fmtDate(e.ngayHetHan)}</td><td>${badge(calStatus(e))}</td></tr>`).join('') || '<tr><td class="muted">Không có.</td></tr>'}</tbody></table>`;
}
function catalogHTML() {
  const q = (EQ.cq || '').toLowerCase(), L = EQ.cat.filter(c => !q || `${c.id} ${c.chiTieu} ${c.tieuChuan} ${c.nhom}`.toLowerCase().includes(q)).sort((a, b) => +a.id - +b.id);
  const groups = [...new Set(L.map(c => c.nhom))];
  return `<div class="filters"><input type="search" id="eqCq" placeholder="Tìm chỉ tiêu, tiêu chuẩn…" value="${esc(EQ.cq || '')}">${canEd() ? '<button class="btn sm ghost" data-act="catImport">📥 Nhập danh mục (JSON)</button>' : ''}<span class="muted small">${EQ.cat.length} chỉ tiêu · dùng để gắn thiết bị ↔ chỉ tiêu; sổ nhận mẫu ở module Phép thử.</span></div>
  ${groups.map(g => `<h4>${esc(g)}</h4><table class="grid compact"><thead><tr><th>STT</th><th>Chỉ tiêu</th><th>Tiêu chuẩn</th><th>Thiết bị (theo năng lực công bố)</th><th>Thiết bị đã gắn</th></tr></thead><tbody>${L.filter(c => c.nhom === g).map(c => { const eqs = EQ.list.filter(e => (e.chiTieu || []).includes(+c.id)); return `<tr><td>${c.id}</td><td>${esc(c.chiTieu)}</td><td class="small">${esc(c.tieuChuan)}</td><td class="small muted">${esc(c.thietBi)}</td><td class="small">${eqs.map(e => `<a href="#" data-act="eqOpen" data-id="${esc(e.id)}">${esc(e.id)}</a>`).join(', ') || '–'}</td></tr>`; }).join('')}</tbody></table>`).join('') || '<p class="muted">Chưa có danh mục – bấm "📥 Nhập danh mục (JSON)" và chọn file seed_danh_muc_phep_thu.json.</p>'}`;
}

// ---------------------------------------------------------------- lý lịch thiết bị (xem / sửa / hiệu chuẩn / lịch sử)
function openEquip(id, isNew = false) {
  const e0 = isNew ? { id: '', ten: '', tinhTrang: 'Đang sử dụng', viTri: 'ptn', chiTieu: [] } : EQ.list.find(x => x.id === id); if (!e0) return;
  const e = JSON.parse(JSON.stringify(e0)), ed = canEd(), dlg = C.$('#dlgHelp');
  const cals = EQ.cal.filter(c => c.maTB === e.id).sort((a, b) => (b.ngay || '').localeCompare(a.ngay || ''));
  const trs = EQ.tr.filter(t => t.items.some(i => i.maTB === e.id)).sort((a, b) => (b.ngay || '').localeCompare(a.ngay || ''));
  const F = (k, lab, t = 'text', extra = '') => `<label>${lab}<input data-ef="${k}" type="${t}" value="${esc(e[k] ?? '')}" ${extra}></label>`;
  const staffOpts = staffData().list.filter(s => s.trangThai !== 'left').sort((a, b) => a.hoTen.localeCompare(b.hoTen, 'vi'));
  setHTML(dlg, `<div class="dlg-h"><h3>🧰 ${isNew ? 'Thêm thiết bị' : esc(e.id) + ' – ' + esc(e.ten)}</h3><button class="btn ghost sm" data-close>✕</button></div>
  <div class="imp-prev ps-prof">
    <div class="eq-top"><div class="row3">
      ${F('id', 'Mã thiết bị *', 'text', isNew ? '' : 'disabled')}${F('ten', 'Tên thiết bị *')}${F('model', 'Model')}${F('serial', 'Số serial')}${F('hang', 'Hãng sản xuất')}${F('nuoc', 'Nước sản xuất')}${F('namSD', 'Năm đưa vào sử dụng', 'number')}${F('phamVi', 'Phạm vi đo')}${F('doChinhXac', 'Độ chính xác')}
      <label>Vị trí hiện tại<select data-ef="viTri" ${isNew ? '' : 'disabled title="Đổi bằng phiếu điều chuyển"'}>${locs().map(([v, n]) => `<option value="${esc(v)}" ${e.viTri === v ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select></label>
      <label>Người phụ trách<select data-ef="nguoiPT"><option value="">–</option>${staffOpts.map(s => `<option value="${esc(s.id)}" ${e.nguoiPT === s.id ? 'selected' : ''}>${esc(s.hoTen)} (${esc(s.id)})</option>`).join('')}</select></label>
    </div>${isNew ? '' : `<div class="eq-qr">${qrSVG(e.id, 3)}<span class="tiny muted">Quét để mở lý lịch</span></div>`}</div>
    <label class="full">Chỉ tiêu liên quan (STT, cách nhau dấu ;)<input data-ef="chiTieu" value="${esc((e.chiTieu || []).join('; '))}" placeholder="VD 22; 23; 26"></label>
    <label class="full">Ghi chú<input data-ef="ghiChu" value="${esc(e.ghiChu || '')}"></label>
    <h4>Hiệu chuẩn / kiểm định và tình trạng</h4>
    <div class="row3 eq-kind"><label>Loại<select data-ef="loaiTB">${[['Kiểm định', 'Kiểm định'], ['Hiệu chuẩn', 'Hiệu chuẩn'], ['Công cụ', 'Công cụ (không hiệu chuẩn)']].map(([v, n]) => `<option value="${v}" ${loaiTB(e) === v ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
      <label>Tình trạng<select data-ef="tinhTrang">${ttOpts(e.tinhTrang)}</select></label>
      <label>Trạng thái hiệu chuẩn<span id="eqStB">${badge(calStatus(e), e)}</span></label></div>
    <div id="eqHcBox" ${isTool(e) ? 'hidden' : ''}>
    <div class="row3">${F('donViHC', 'Đơn vị hiệu chuẩn / kiểm định')}${F('soGCN', 'Số giấy chứng nhận')}${F('ngayHC', 'Ngày hiệu chuẩn / kiểm định gần nhất', 'date')}${F('chuKy', 'Chu kỳ (tháng) – để trống = 12', 'number', 'min="1" max="120" placeholder="12"')}<label>Hiệu chuẩn tiếp theo (tự tính)<input id="eqExp" value="${C.fmtDate(nextCal(e)) || '–'}" disabled></label></div>
    ${isNew ? '' : `<h4>Lịch sử hiệu chuẩn / kiểm định</h4>
    ${ed ? `<div class="row3 eq-cal"><label>Ngày<input type="date" id="cNgay" value="${today()}"></label><label>Đơn vị<input id="cDv" value="${esc(e.donViHC || '')}"></label><label>Số giấy chứng nhận / biên bản<input id="cSo"></label><label>Chu kỳ (tháng)<input type="number" id="cCk" value="${esc(e.chuKy || 12)}"></label><label>Kết quả / nội dung<input id="cKq" placeholder="Đạt…"></label></div><div class="btns"><button class="btn sm" id="cAdd">＋ Ghi nhận <span id="cAddK">${hcWord(e)}</span></button><span class="tiny muted">Ghi nhận xong thì ngày hiệu chuẩn và hạn tiếp theo của thiết bị tự cập nhật.</span></div>` : ''}`}
    </div>
    <p class="small muted" id="eqToolNote" ${isTool(e) ? '' : 'hidden'}>Công cụ không hiệu chuẩn – không theo dõi ngày hiệu chuẩn, không cảnh báo.</p>
    ${isNew ? '' : `    <table class="grid compact"><thead><tr><th>Ngày</th><th>Loại</th><th>Đơn vị</th><th>Số GCN</th><th>Hết hạn</th><th>Kết quả</th></tr></thead><tbody>${cals.map(c => `<tr><td>${C.fmtDate(c.ngay)}</td><td>${esc(c.loai)}</td><td>${esc(c.donVi)}</td><td>${esc(c.soGCN)}</td><td>${C.fmtDate(c.ngayHetHan) || '–'}</td><td>${esc(c.ketQua)}</td></tr>`).join('') || '<tr><td colspan="6" class="muted">Chưa có.</td></tr>'}</tbody></table>
    <h4>Lịch sử điều chuyển</h4><ul class="eq-tl">${trs.map(t => `<li><b>${C.fmtDate(t.ngay)}</b> · ${esc(t.soPhieu)}: ${esc(locName(t.items.find(i => i.maTB === e.id)?.from))} → <b>${esc(locName(t.to))}</b> ${t.status === 'received' ? `(nhận ${C.fmtDate(t.ngayNhan)})` : '<span class="ps-b ps-soon">đang vận chuyển</span>'}</li>`).join('') || '<li class="muted">Chưa điều chuyển.</li>'}</ul>`}
    ${isNew ? '' : attPanel({ pid: 'ptn', projectName: 'Phòng thí nghiệm', kind: 'equip', ref: e.id, itemName: e.ten }, can('smp.w'), 'Giấy chứng nhận hiệu chuẩn, ảnh thiết bị')}
    <div class="btns">${ed ? '<button class="btn ok" id="eqSave">💾 Lưu</button>' : ''}${isNew ? '' : `<button class="btn ghost" data-act="eqQROne" data-id="${esc(e.id)}">▦ In tem QR</button>`}</div>
  </div>`);
  dlg.querySelector('[data-close]').onclick = () => dlg.close();
  const read = () => { dlg.querySelectorAll('[data-ef]').forEach(el => { const k = el.dataset.ef; let v = el.value.trim(); if (k === 'chiTieu') v = v.split(/[;,\s]+/).map(Number).filter(x => x > 0); else if (k === 'chuKy' || k === 'namSD') v = v ? +v : null; e[k] = v; }); e.id = (e.id || '').toUpperCase(); e.ngayHetHan = nextCal(e) || ''; };
  const upd = () => { read(); C.$('#eqExp').value = C.fmtDate(nextCal(e)) || '–'; setHTML(C.$('#eqStB'), badge(calStatus(e), e)); C.$('#eqHcBox').hidden = isTool(e); C.$('#eqToolNote').hidden = !isTool(e); const k = C.$('#cAddK'); if (k) k.textContent = hcWord(e); };
  dlg.querySelectorAll('[data-ef="ngayHC"],[data-ef="chuKy"],[data-ef="loaiTB"],[data-ef="tinhTrang"]').forEach(el => el.oninput = el.onchange = upd);
  const sv = C.$('#eqSave'); if (sv) sv.onclick = async () => {
    read();
    if (!/^[A-Z0-9][A-Z0-9\-_.]*$/.test(e.id)) { C.toast('Mã thiết bị chỉ gồm chữ, số, dấu - (VD TB-001).'); return; }
    if (isNew && EQ.list.some(x => x.id === e.id)) { C.toast('Mã thiết bị đã có.'); return; }
    if (!e.ten) { C.toast('Nhập tên thiết bị.'); return; }
    try { await put('equipment', e); C.toast('Đã lưu ' + e.id); dlg.close(); C.rerender('equip'); } catch (er) { C.toast('Không lưu được: ' + er.message, 5000); }
  };
  const ca = C.$('#cAdd'); if (ca) ca.onclick = async () => {
    read();
    const c = { id: uid(), maTB: e.id, loai: loaiTB(e) === 'Kiểm định' ? 'Kiểm định' : 'Hiệu chuẩn', ngay: C.$('#cNgay').value, donVi: C.$('#cDv').value.trim(), soGCN: C.$('#cSo').value.trim(), chuKy: +C.$('#cCk').value || CK_DEF, ketQua: C.$('#cKq').value.trim() };
    if (!c.ngay) { C.toast('Chọn ngày.'); return; }
    if (/Hiệu chuẩn|Kiểm định/.test(c.loai)) { c.ngayHetHan = addMonths(c.ngay, c.chuKy); Object.assign(e, { ngayHC: c.ngay, chuKy: c.chuKy, donViHC: c.donVi || e.donViHC, soGCN: c.soGCN || e.soGCN, ngayHetHan: c.ngayHetHan }); if (e.tinhTrang === 'Chờ hiệu chuẩn') e.tinhTrang = 'Đang sử dụng'; }
    if (c.loai === 'Sửa chữa' && e.tinhTrang !== 'Thanh lý' && /xong|đạt|ok/i.test(c.ketQua)) e.tinhTrang = 'Đang sử dụng';
    await put('calibrations', c); await put('equipment', e); C.toast('Đã ghi nhận ' + c.loai.toLowerCase()); openEquip(e.id);
  };
  dlg.showModal();
}

// ---------------------------------------------------------------- điều chuyển
function nextNo() { const y = today().slice(0, 4), n = EQ.tr.filter(t => (t.soPhieu || '').includes('-' + y + '-')).length + 1; return `ĐC-${y}-${String(n).padStart(3, '0')}`; }
// nơi đến: khớp tên nơi có sẵn, nếu không thì là dự án mới (lưu 'ext:<tên>')
function locOf(txt) {
  const t = nfc(txt || ''); if (!t) return '';
  const k = t.toLowerCase(), hit = locs().find(([v, n]) => n.toLowerCase() === k || v.toLowerCase() === k);
  return hit ? hit[0] : (locParse(t) || 'ext:' + t.replace(/\s+/g, ' '));
}
function transferDialog(ids) {
  const items = ids.map(i => EQ.list.find(e => e.id === i)).filter(Boolean);
  const busy = items.filter(transitOf); if (busy.length) { C.toast(`${busy.map(e => e.id).join(', ')} đang trên phiếu điều chuyển chưa nhận.`, 5000); return; }
  const staffOpts = staffData().list.filter(s => s.trangThai !== 'left').map(s => `<option value="${esc(s.hoTen)} (${esc(s.id)})">`).join('');
  const dlg = C.$('#dlgHelp');
  setHTML(dlg, `<div class="dlg-h"><h3>🚚 Phiếu điều chuyển ${nextNo()}</h3><button class="btn ghost sm" data-close>✕</button></div><div class="imp-prev">
    <table class="grid compact"><thead><tr><th>Mã</th><th>Tên thiết bị</th><th>Từ</th><th>Trạng thái HC</th></tr></thead><tbody>${items.map(e => `<tr><td><b>${esc(e.id)}</b></td><td>${esc(e.ten)}</td><td>${esc(locName(e.viTri))}</td><td>${badge(calStatus(e))}</td></tr>`).join('')}</tbody></table>
    <div class="row3"><label>Chuyển đến dự án / nơi<input id="trTo" list="trToL" placeholder="Chọn nơi có sẵn hoặc gõ tên dự án mới" autocomplete="off"><datalist id="trToL">${locs().map(([, n]) => `<option value="${esc(n)}">`).join('')}</datalist></label><label>Ngày giao<input type="date" id="trNgay" value="${today()}"></label><label>Người giao<input id="trGiao" list="trStaff"></label><label>Người nhận<input id="trNhan" list="trStaff"></label></div><datalist id="trStaff">${staffOpts}</datalist>
    <label class="full">Lý do<input id="trLyDo" placeholder="VD: phục vụ thí nghiệm cọc khoan nhồi cầu Sông Ba"></label>
    <label class="chk"><input type="checkbox" id="trDone" checked> Đã giao đến nơi – cập nhật vị trí ngay (bỏ tích nếu còn đang vận chuyển, chờ người nhận xác nhận)</label>
    <div class="btns"><button class="btn ok" id="trGo">Ghi điều chuyển</button></div></div>`);
  dlg.querySelector('[data-close]').onclick = () => dlg.close();
  C.$('#trGo').onclick = async () => {
    const to = locOf(C.$('#trTo').value); if (!to) { C.toast('Chọn hoặc gõ nơi chuyển đến.'); return; } if (items.every(e => e.viTri === to)) { C.toast('Thiết bị đã ở vị trí này.'); return; }
    const done = C.$('#trDone').checked;
    const t = { id: uid(), soPhieu: nextNo(), ngay: C.$('#trNgay').value || today(), to, nguoiGiao: C.$('#trGiao').value.trim(), nguoiNhan: C.$('#trNhan').value.trim(), lyDo: C.$('#trLyDo').value.trim(), items: items.map(e => ({ maTB: e.id, ten: e.ten, from: e.viTri || '' })), status: done ? 'received' : 'transit', by: (C.ME() || {}).email || 'local' };
    if (done) { t.ngayNhan = t.ngay; t.xacNhanBoi = t.by; }
    await put('equipmentTransfers', t); if (done) for (const e of items) await put('equipment', { ...e, viTri: to });
    EQ.sel.clear(); dlg.close(); C.rerender('equip'); C.toast(`Đã ghi điều chuyển ${t.soPhieu}: ${items.length} thiết bị → ${locName(to)}`);
  };
  dlg.showModal();
}
async function receive(id) {
  const t = EQ.tr.find(x => x.id === id); if (!t) return;
  if (!confirm(`Xác nhận đã nhận ${t.items.length} thiết bị tại ${locName(t.to)} (phiếu ${t.soPhieu})?`)) return;
  const day = today();
  for (const i of t.items) { const e = EQ.list.find(x => x.id === i.maTB); if (e) await put('equipment', { ...e, viTri: t.to }); }
  await put('equipmentTransfers', { ...t, status: 'received', ngayNhan: day, xacNhanBoi: (C.ME() || {}).email || 'local' });
  C.toast('Đã xác nhận nhận thiết bị'); C.rerender('equip');
}
function printWin(title, body) {
  const w = window.open('', '_blank'); if (!w) { C.toast('Trình duyệt chặn cửa sổ in – cho phép cửa sổ bật lên.'); return; }
  w.document.write(`<!doctype html><html lang="vi"><head><meta charset="utf-8"><title>${esc(title)}</title><style>body{font-family:'Times New Roman',serif;margin:18mm;font-size:13pt;color:#000}h2{text-align:center;margin:6px 0}table{border-collapse:collapse;width:100%;margin:10px 0}td,th{border:1px solid #000;padding:4px 6px;font-size:12pt}.hd{display:flex;justify-content:space-between;font-size:12pt}.sg{display:grid;grid-template-columns:1fr 1fr 1fr;text-align:center;margin-top:24px}.sg div{min-height:90px}.qrs{display:grid;grid-template-columns:repeat(3,1fr);gap:8mm}.qr{border:1px dashed #555;padding:4mm;text-align:center;font-family:Arial,sans-serif;font-size:10pt;break-inside:avoid}.qr b{display:block;font-size:12pt}@page{size:A4}</style></head><body>${body}</body></html>`);
  w.document.close(); printLater(w);
}
function printTransfer(t) {
  const org = C.org();
  printWin('Phiếu điều chuyển ' + t.soPhieu, `<div class="hd"><div><b>${esc(org.company)}</b><br>${esc(org.lab)}</div><div style="text-align:right">Số: <b>${esc(t.soPhieu)}</b><br>Ngày ${C.fmtDate(t.ngay)}</div></div>
    <h2>PHIẾU ĐIỀU CHUYỂN THIẾT BỊ</h2><p>Đến: <b>${esc(locName(t.to))}</b> · Lý do: ${esc(t.lyDo || '')}</p>
    <table><tr><th>STT</th><th>Mã thiết bị</th><th>Tên thiết bị</th><th>Từ</th><th>Tình trạng khi giao</th><th>Ghi chú</th></tr>${t.items.map((i, k) => { const e = EQ.list.find(x => x.id === i.maTB) || {}; return `<tr><td>${k + 1}</td><td>${esc(i.maTB)}</td><td>${esc(i.ten)}</td><td>${esc(locName(i.from))}</td><td>${esc(e.tinhTrang || '')}</td><td></td></tr>`; }).join('')}</table>
    <div class="sg"><div><b>Người giao</b><br><i>(ký, ghi rõ họ tên)</i><br><br><br>${esc(t.nguoiGiao)}</div><div><b>Người nhận</b><br><i>(ký, ghi rõ họ tên)</i><br><br><br>${esc(t.nguoiNhan)}</div><div><b>Phụ trách PTN</b><br><i>(ký, ghi rõ họ tên)</i></div></div>`);
}
// ---------------------------------------------------------------- mã QR: mở ứng dụng ở lý lịch thiết bị (?tb=MÃ)
const qrURL = id => location.origin + location.pathname + '?tb=' + encodeURIComponent(id);
function qrSVG(id, cell = 4) { return qrSvg(qrURL(id), cell); }
async function printQR(ids) {
  await loadQR().catch(() => { });
  const L = ids.map(i => EQ.list.find(e => e.id === i)).filter(Boolean);
  printWin('Tem QR thiết bị', `<div class="qrs">${L.map(e => `<div class="qr"><div style="width:32mm;margin:auto">${qrSVG(e.id, 4)}</div><b>${esc(e.id)}</b>${esc(e.ten)}<br>${esc(C.org().lab)}</div>`).join('')}</div>`);
}
export function equipDeepLink() { const id = new URLSearchParams(location.search).get('tb'); if (!id) return false; load(); const go = () => { if (!EQ.loaded) return setTimeout(go, 400); openEquip(id); }; go(); return true; }

// ---------------------------------------------------------------- nhập Excel thiết bị (xem trước + báo lỗi từng dòng)
const HMAP = [['loaiTB', /^loại/i], ['id', /mã thiết bị/i], ['ten', /tên thiết bị/i], ['model', /^model/i], ['serial', /serial/i], ['hang', /hãng/i], ['nuoc', /nước/i], ['namSD', /năm/i], ['phamVi', /phạm vi/i], ['doChinhXac', /chính xác/i], ['donViHC', /đơn vị hiệu chuẩn/i], ['soGCN', /giấy chứng nhận/i], ['ngayHC', /ngày hiệu chuẩn/i], ['chuKy', /chu kỳ/i], ['tinhTrang', /tình trạng/i], ['viTri', /vị trí/i], ['nguoiPT', /phụ trách/i], ['chiTieu', /chỉ tiêu/i], ['ghiChu', /ghi chú/i]];
const xlDate = v => { if (v === '' || v == null) return ''; if (typeof v === 'number') return new Date(Math.round((v - 25569) * 864e5)).toISOString().slice(0, 10); const m = String(v).match(/(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{4})/); if (m) return `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`; const n = String(v).match(/(\d{4})-(\d{2})-(\d{2})/); return n ? n[0] : null; };
function importExcel() {
  const inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.xlsx';
  inp.onchange = async () => {
    const f = inp.files[0]; if (!f) return;
    let wb; try { wb = await C.readXLSX(f); } catch (e) { C.toast('Không đọc được file: ' + e.message); return; }
    const rows = wb['Thiet bi'] || Object.values(wb)[0] || [];
    const hi = rows.findIndex(r => (r || []).some(x => /mã thiết bị/i.test(nfc(String(x ?? ''))))); if (hi < 0) { C.toast('Không thấy dòng tiêu đề "Mã thiết bị" – dùng file mẫu.', 5000); return; }
    const map = {}; rows[hi].forEach((h, j) => { const t = nfc(String(h ?? '')); const k = HMAP.find(([, re]) => re.test(t)); if (k && map[k[0]] == null) map[k[0]] = j; });
    const staffIds = new Set(staffData().list.map(s => s.id)), seen = new Set(), out = [];
    rows.slice(hi + 1).forEach((r, i) => {
      if (!r || !r.some(x => String(x ?? '').trim())) return;
      const g = k => map[k] == null ? '' : nfc(String(r[map[k]] ?? '')), errs = [];
      const e = { id: g('id').toUpperCase(), ten: g('ten'), model: g('model'), serial: g('serial'), hang: g('hang'), nuoc: g('nuoc'), namSD: g('namSD') ? +g('namSD') || null : null, phamVi: g('phamVi'), doChinhXac: g('doChinhXac'), donViHC: g('donViHC'), soGCN: g('soGCN'), chuKy: g('chuKy') ? +g('chuKy') : null, tinhTrang: g('tinhTrang') || 'Đang sử dụng', nguoiPT: g('nguoiPT').toUpperCase(), chiTieu: g('chiTieu').split(/[;,\s]+/).map(Number).filter(x => x > 0), ghiChu: g('ghiChu') };
      if (/dòng ví dụ/i.test(e.ghiChu) && e.id === 'TB-001') return;
      const dh = map.ngayHC == null ? '' : xlDate(r[map.ngayHC]); if (dh === null) errs.push('ngày hiệu chuẩn sai'); else e.ngayHC = dh;
      { const l = g('loaiTB'); e.loaiTB = /công cụ|không cần/i.test(l) ? 'Công cụ' : /kiểm định/i.test(l) ? 'Kiểm định' : l ? 'Hiệu chuẩn' : ''; }
      e.ngayHetHan = nextCal(e);
      const vt = g('viTri'); e.viTri = locParse(vt) || (vt ? null : 'ptn'); if (e.viTri === null) errs.push(`vị trí "${vt}" không có`);
      if (!e.id) errs.push('thiếu mã'); else if (!/^[A-Z0-9][A-Z0-9\-_.]*$/.test(e.id)) errs.push('mã có ký tự lạ'); else if (seen.has(e.id)) errs.push('trùng mã trong file');
      if (!e.ten) errs.push('thiếu tên');
      e.tinhTrang = ({ 'bình thường': 'Đang sử dụng', 'sửa chữa': 'Đang sửa', 'đang sửa chữa': 'Đang sửa' })[e.tinhTrang.toLowerCase()] || e.tinhTrang;
      if (!TT.includes(e.tinhTrang)) errs.push(`tình trạng "${e.tinhTrang}" không hợp lệ`);
      if (e.chuKy != null && !(e.chuKy >= 1 && e.chuKy <= 120)) errs.push('chu kỳ phải 1–120 tháng');
      if (e.nguoiPT && staffIds.size && !staffIds.has(e.nguoiPT)) errs.push(`mã NV ${e.nguoiPT} không có trong nhân sự`);
      seen.add(e.id); out.push({ row: hi + i + 2, e, errs, exist: EQ.list.some(x => x.id === e.id) });
    });
    const ok = out.filter(x => !x.errs.length), dlg = C.$('#dlgHelp');
    setHTML(dlg, `<div class="dlg-h"><h3>📥 Nhập thiết bị – ${esc(f.name)}</h3><button class="btn ghost sm" data-close>✕</button></div><div class="imp-prev">
      <p><b>${out.length}</b> dòng · <b>${ok.length}</b> hợp lệ (${ok.filter(x => x.exist).length} cập nhật, ${ok.filter(x => !x.exist).length} mới) · <span class="${out.length - ok.length ? 'late' : ''}">${out.length - ok.length} dòng lỗi (bỏ qua)</span>. Vị trí của thiết bị đã có không bị đổi (dùng phiếu điều chuyển).</p>
      <div class="tbl-wrap" style="max-height:380px"><table class="grid compact"><thead><tr><th>Dòng</th><th>Mã</th><th>Tên</th><th>Vị trí</th><th>HC đến</th><th>Kiểm tra</th></tr></thead><tbody>${out.map(x => `<tr class="${x.errs.length ? 'row-err' : ''}"><td>${x.row}</td><td>${esc(x.e.id)}</td><td>${esc(x.e.ten)}</td><td>${esc(locName(x.e.viTri))}</td><td>${C.fmtDate(x.e.ngayHetHan) || '–'}</td><td class="small">${x.errs.length ? esc(x.errs.join('; ')) : x.exist ? 'cập nhật' : 'mới'}</td></tr>`).join('')}</tbody></table></div>
      <div class="btns"><button class="btn ok" id="eqImpGo" ${ok.length ? '' : 'disabled'}>✔ Nhập ${ok.length} thiết bị</button></div></div>`);
    dlg.querySelector('[data-close]').onclick = () => dlg.close();
    C.$('#eqImpGo').onclick = async () => {
      C.$('#eqImpGo').disabled = true; let n = 0;
      try { for (const x of ok) { const cur = EQ.list.find(z => z.id === x.e.id), m = { ...(cur || {}) }; for (const [k, v] of Object.entries(x.e)) if (v !== '' && v != null && !(Array.isArray(v) && !v.length)) m[k] = v; if (cur) m.viTri = cur.viTri; m.ngayHetHan = nextCal(m); await put('equipment', m); n++; } dlg.close(); C.toast(`Đã nhập ${n} thiết bị`, 4000); C.rerender('equip'); }
      catch (e) { C.toast(`Dừng ở thiết bị thứ ${n + 1}: ${e.message}`, 6000); C.$('#eqImpGo').disabled = false; }
    };
    dlg.showModal();
  };
  inp.click();
}
// danh mục phép thử: nhập seed JSON (sửa 5 lỗi chính tả đã phát hiện, tùy chọn)
const FIX = [[41, /khối lượng riêng của bê tông/i, 'khối lượng riêng'], [156, /khối lượng riêng của bê tông/i, 'khối lượng riêng của nhựa bitum'], [184, /khối lượng riêng của bê tông/i, 'khối lượng riêng của dung dịch']];
function importCatalog() {
  const inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.json';
  inp.onchange = async () => {
    let arr; try { arr = JSON.parse((await inp.files[0].text()).normalize('NFC')); } catch (e) { C.toast('File không phải JSON hợp lệ.'); return; }
    if (!Array.isArray(arr) || !arr.every(x => x.stt && x.chiTieu)) { C.toast('Không đúng mẫu seed_danh_muc_phep_thu.json.'); return; }
    const fix = confirm(`Nhập ${arr.length} chỉ tiêu.\n\nSửa luôn 5 lỗi đã phát hiện (STT 41, 156, 184: "khối lượng riêng của bê tông"; STT 135, 150: AASHTO)?\nOK = sửa, Cancel = giữ nguyên như file.`);
    let n = 0;
    for (const x of arr) {
      const c = { id: String(x.stt), nhom: x.nhom, chiTieu: x.chiTieu, tieuChuan: x.tieuChuan, thietBi: x.thietBi };
      if (fix) { for (const [s, re, to] of FIX) if (+x.stt === s) c.chiTieu = c.chiTieu.replace(re, to); c.tieuChuan = c.tieuChuan.replace(/AASTHO/g, 'AASHTO').replace(/(^|[^A])ASHTO/g, '$1AASHTO'); }
      const cur = EQ.cat.find(z => z.id === c.id); await put('testCatalog', { ...(cur || {}), ...c }); n++;
    }
    C.toast(`Đã nhập ${n} chỉ tiêu`, 3500); C.rerender('equip');
  };
  inp.click();
}
function exportXlsx() {
  const rows = [['DANH SÁCH THIẾT BỊ – PHÒNG THÍ NGHIỆM LAS-XD 58.042'], [`Ngày xuất ${C.fmtDate(today())}`], [], ['Loại', 'Mã thiết bị', 'Tên thiết bị', 'Model', 'Số serial', 'Hãng', 'Nước', 'Năm sử dụng', 'Phạm vi đo', 'Độ chính xác', 'Đơn vị hiệu chuẩn', 'Số giấy chứng nhận', 'Ngày hiệu chuẩn', 'Chu kỳ (tháng)', 'Hiệu chuẩn tiếp theo', 'Trạng thái hiệu chuẩn', 'Tình trạng', 'Vị trí', 'Người phụ trách', 'Chỉ tiêu', 'Ghi chú'],
    ...[...EQ.list].sort((a, b) => a.id.localeCompare(b.id, 'vi', { numeric: true })).map(e => [loaiTB(e), e.id, e.ten, e.model, e.serial, e.hang, e.nuoc, e.namSD, e.phamVi, e.doChinhXac, e.donViHC, e.soGCN, C.fmtDate(e.ngayHC), isTool(e) ? '' : ckOf(e), C.fmtDate(nextCal(e)), CS[calStatus(e)][1], ttName(e.tinhTrang), locName(e.viTri), e.nguoiPT, (e.chiTieu || []).join('; '), e.ghiChu])];
  C.download(`thiet-bi_${today().replace(/-/g, '')}.xlsx`, C.toXLSX([{ name: 'Thiet bi', rows, widths: [12, 12, 34, 14, 14, 14, 10, 8, 16, 14, 22, 16, 11, 9, 13, 20, 14, 16, 12, 16, 24] }]));
}

// ---------------------------------------------------------------- sự kiện
export function equipClick(a) {
  const k = a.dataset.act;
  if (!/^(eq|cat)/.test(k)) return false;
  switch (k) {
    case 'eqView': EQ.view = a.dataset.k; break;
    case 'eqOpen': openEquip(a.dataset.id); return true;
    case 'eqNew': if (canEd()) openEquip('', true); return true;
    case 'eqImport': if (canEd()) importExcel(); return true;
    case 'catImport': if (canEd()) importCatalog(); return true;
    case 'eqTpl': C.downloadUrl('mau-nhap-thiet-bi.xlsx'); return true;
    case 'eqXlsx': exportXlsx(); return true;
    case 'eqSelAll': { const on = a.checked, ids = EQ_TBL ? EQ_TBL.view.map(e => e.id) : [...C.$$('[data-eqsel]')].map(x => x.dataset.eqsel); ids.forEach(i => on ? EQ.sel.add(i) : EQ.sel.delete(i)); break; }
    case 'eqSelNone': EQ.sel.clear(); break;
    case 'eqTransfer': if (canEd()) transferDialog([...EQ.sel]); return true;
    case 'eqF': { const k = a.dataset.k; EQ[k] = EQ[k] === a.dataset.v ? '' : a.dataset.v; EQ.view = 'table'; C.rerender('equip'); return true; }
    case 'eqMove': if (canEd()) transferDialog([a.dataset.id]); return true;
    case 'eqQR': printQR([...EQ.sel]); return true;
    case 'eqQROne': printQR([a.dataset.id]); return true;
    case 'eqRecv': if (canEd()) receive(a.dataset.id); return true;
    case 'eqPrintTr': { const t = EQ.tr.find(x => x.id === a.dataset.id); if (t) printTransfer(t); return true; }
    case 'eqMonth': EQ.month = a.dataset.k; break;
    default: return false;
  }
  C.rerender('equip'); return true;
}
export function equipInput(t) {
  const m = { eqQ: 'q', eqCq: 'cq' }[t.id]; if (!m) return false;
  EQ[m] = t.value; const p = t.selectionStart; C.rerender('equip'); const n = C.$('#' + t.id); if (n) { n.focus(); n.setSelectionRange(p, p); } return true;
}
export function equipChange(t) {
  if (t.id === 'eqSetLoai') { const v = t.value; t.value = ''; if (v && canEd()) setLoaiMany([...EQ.sel], v); return true; }
  if (t.dataset.eqsel) { t.checked ? EQ.sel.add(t.dataset.eqsel) : EQ.sel.delete(t.dataset.eqsel); C.rerender('equip'); return true; }
  const m = { eqLoc: 'loc', eqSt: 'st', eqCs: 'cs', eqLoai: 'loai' }[t.id]; if (!m) return false;
  EQ[m] = t.value; C.rerender('equip'); return true;
}
async function setLoaiMany(ids, v) {
  const L = ids.map(i => EQ.list.find(e => e.id === i)).filter(e => e && loaiTB(e) !== v);
  if (!L.length) { C.toast('Các thiết bị đã chọn đều đã là loại này.'); return; }
  if (!confirm(`Đặt loại "${v === 'Công cụ' ? 'Công cụ (không hiệu chuẩn)' : v}" cho ${L.length} thiết bị?`)) return;
  let n = 0; try { for (const e of L) { await put('equipment', { ...e, loaiTB: v, ngayHetHan: nextCal({ ...e, loaiTB: v }) || '' }); n++; } } catch (er) { C.toast('Dừng ở thiết bị thứ ' + (n + 1) + ': ' + er.message, 5000); }
  EQ.sel.clear(); C.toast(`Đã đặt loại cho ${n} thiết bị`); C.rerender('equip');
}
export const equipData = () => EQ;
// v5.40: tài liệu '__congbo' trong testCatalog lưu thông tin các đợt công bố năng lực (không phải phép thử)
function setCat(L) { EQ.catMeta = L.find(x => x.id === '__congbo') || null; EQ.cat = L.filter(x => !String(x.id).startsWith('__')); }
export const catMeta = () => EQ.catMeta || null;
/** phép thử của đợt công bố đang hiệu lực (chưa có đợt nào → toàn bộ danh mục cũ) */
export const catCurrent = () => { const m = EQ.catMeta, cur = m?.current; return EQ.cat.filter(c => !c.deleted && (cur ? c.dot === cur : true)); };
export const equipEnsure = () => { if (!C) return; if (can('equip.r')) load(); else if (C.ONLINE() && !EQ.catOnly && !EQ.loaded) { EQ.catOnly = true; EQ.unsub.push(syncCol(C.CLOUD(), 'testCatalog', L => { setCat(L); C.rerender('pay'); C.rerender('samples'); C.rerender('catalog'); }, () => { })); } };
export const equipShowTransfers = () => { EQ.view = 'transfers'; };
export { locName };
export { openEquip };
// in sau khi trang in đã dựng xong – gọi từ trang mẹ để tương thích Content-Security-Policy (không dùng script nội tuyến)
function printLater(w) { setTimeout(() => { try { w.focus(); w.print(); } catch (e) { } }, 350); }
