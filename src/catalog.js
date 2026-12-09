// ================================================================ DANH MỤC PHÉP THỬ – CÔNG BỐ NĂNG LỰC (v5.40)
// Dữ liệu: collection testCatalog như cũ.
//   • Phép thử: { id, stt, chiTieu, tieuChuan, nhom, nhomSo, thietBi, dot, deleted }
//       id = số đợt × 1000 + STT (vd đợt 2, STT 15 → 2015) – vẫn là số nên Sổ nhận mẫu, Thanh toán đọc như cũ.
//       Phép thử cũ (trước khi có đợt) giữ nguyên id, không gắn đợt → xem ở "Danh mục cũ".
//   • Tài liệu '__congbo': { dots: [{ id, so, ten, soHieu, noiTiepNhan, ngayCongBo, hieuLucTu, hieuLucDen, ghiChu }], current }
// Mẫu Excel = đúng mẫu file công bố năng lực: STT | Tên chỉ tiêu thí nghiệm | Tiêu chuẩn kỹ thuật | Máy móc, thiết bị,
//   dòng nhóm "I. XI MĂNG", dòng tiêu đề lặp lại và dòng nối tiếp (STT trống) được xử lý tự động.
// Nhập Excel: Cập nhật / bổ sung (khớp STT trong đợt) hoặc Thay thế toàn bộ đợt (sao lưu JSON, xác nhận 2 lần, mục cũ chỉ đánh dấu gỡ).
// Chỉ quản trị được nhập file và mở đợt công bố mới; Trưởng phòng thí nghiệm sửa được thông tin đợt (khớp Firestore Rules).
import { ptnRole } from './perms.ts';
import { equipData, equipEnsure, catMeta } from './equipment.js';
let C = null;
const CT = { q: '', grp: '', dot: '' };
const LS = 'ptn-db';
const esc = s => C.esc(s ?? '');
const norm = s => String(s ?? '').normalize('NFC').replace(/\s+/g, ' ').trim();
const keyOf = h => norm(h).toLowerCase();
const ROMAN = /^([IVXLC]+)\.\s*(.+)$/;
export function initCatalog(ctx) { C = ctx; }
const canView = () => ptnRole() !== 'none';
const canImport = () => !C.ONLINE() || C.isAdmin();
const canEditDot = () => ['admin', 'truong'].includes(ptnRole());
const meta = () => catMeta() || { dots: [], current: '' };
const dots = () => (meta().dots || []).slice().sort((a, b) => (b.so || 0) - (a.so || 0));
const dotOf = id => (meta().dots || []).find(d => d.id === id);
const viewDot = () => CT.dot || meta().current || (dots()[0]?.id) || '';
const itemsOf = dot => equipData().cat.filter(c => !c.deleted && (dot === '__old' ? !c.dot : c.dot === dot));
const sortStt = (a, b) => (a.stt ?? +a.id) - (b.stt ?? +b.id);
const daysTo = d => Math.round((Date.parse(d) - Date.parse(C.todayISO())) / 864e5);
const grpName = c => (c.nhomSo ? c.nhomSo + '. ' : '') + (c.nhom || 'Khác');
// ---------------------------------------------------------------- ghi dữ liệu
function lsDb() { try { return JSON.parse(localStorage.getItem(LS) || '{}'); } catch (e) { return {}; } }
async function putMany(list) {
  const me = C.ME() || {}, now = new Date().toISOString(), EQ = equipData();
  const docs = list.map(o => { const d = { ...o, updatedAt: now, updatedBy: me.email || 'local' }; delete d.id; return [String(o.id), d]; });
  if (!C.ONLINE()) {
    const db = lsDb(); db.testCatalog ||= {};
    for (const [id, d] of docs) db.testCatalog[id] = { id, ...d };
    localStorage.setItem(LS, JSON.stringify(db));
    const all = Object.values(db.testCatalog); EQ.catMeta = all.find(x => x.id === '__congbo') || null; EQ.cat = all.filter(x => !String(x.id).startsWith('__'));
    return;
  }
  const cl = C.CLOUD(); if (cl.setMany) await cl.setMany(docs.map(([id, d]) => ['testCatalog/' + id, d])); else for (let i = 0; i < docs.length; i += 40) await Promise.all(docs.slice(i, i + 40).map(([id, d]) => cl.set('testCatalog/' + id, d)));
  for (const [id, d] of docs) { if (id.startsWith('__')) { EQ.catMeta = { id, ...d }; continue; } const k = EQ.cat.findIndex(x => String(x.id) === id); if (k >= 0) EQ.cat[k] = { id, ...d }; else EQ.cat.push({ id, ...d }); }
}
async function audit(text, detail) {
  if (!C.ONLINE()) return; const me = C.ME() || {};
  try { await C.CLOUD().addLogs([{ uid: me.uid, email: me.email || '', name: me.name || '', col: 'testCatalog', docId: '__congbo', before: '', after: (text + ' ' + JSON.stringify(detail || {})).slice(0, 2000) }], 'auditLogs'); } catch (e) { }
}
const saveMeta = m => putMany([{ id: '__congbo', ...m }]);
// ---------------------------------------------------------------- giao diện
function dotStatus(d) {
  if (!d?.hieuLucDen) return ['unk', 'chưa nhập thời hạn hiệu lực'];
  const n = daysTo(d.hieuLucDen);
  return n < 0 ? ['exp', `hết hiệu lực ${-n} ngày`] : n <= 90 ? ['soon', `còn ${n} ngày hiệu lực`] : ['ok', `còn hiệu lực đến ${C.fmtDate(d.hieuLucDen)}`];
}
export function renderCatalog() {
  const host = C.$('#tab-catalog'); if (!host) return;
  if (!canView()) { host.innerHTML = '<div class="card"><p class="muted">Bạn chưa được cấp quyền xem Danh mục phép thử.</p></div>'; return; }
  equipEnsure();
  const D = dots(), vd = viewDot(), cur = meta().current, hasOld = equipData().cat.some(c => !c.deleted && !c.dot);
  const shown = D.length && CT.dot !== '__old' ? vd : '__old', d = dotOf(shown), all = itemsOf(shown).sort(sortStt);
  const groups = [...new Map(all.map(c => [grpName(c), 1])).keys()];
  const q = CT.q.toLowerCase(), L = all.filter(c => (!CT.grp || grpName(c) === CT.grp) && (!q || `${c.stt} ${c.chiTieu} ${c.tieuChuan} ${c.nhom}`.toLowerCase().includes(q)));
  const [sc, st] = dotStatus(d);
  const actions = `${d && canEditDot() ? `<button class="btn sm ghost" data-act="ctDotEdit" data-id="${esc(d.id)}">Sửa thông tin đợt</button>` : ''}${d && canImport() ? '<button class="btn sm ghost" data-act="ctImport">Nhập / cập nhật từ Excel</button>' : ''}${canImport() ? '<button class="btn sm" data-act="ctDotNew">Cập nhật công bố đợt tiếp theo</button>' : ''}`;
  const info = d ? `<section class="card cb-card">
    <div class="cb-h"><div><div class="cb-k">Công bố năng lực phép thử ${d.id === cur ? '<span class="ps-b ps-ok">đang áp dụng</span>' : '<span class="ps-b ps-unk">đợt trước</span>'}</div>
      <h3>${esc(d.ten || 'Đợt ' + d.so)}</h3></div><div class="cb-act">${actions}</div></div>
    <div class="cb-grid">
      <div><span>Nơi tiếp nhận công bố</span><b>${esc(d.noiTiepNhan) || '<i class="muted">chưa nhập</i>'}</b></div>
      <div><span>Số hiệu văn bản / mã số</span><b>${esc(d.soHieu) || '<i class="muted">chưa nhập</i>'}</b></div>
      <div><span>Ngày công bố</span><b>${d.ngayCongBo ? C.fmtDate(d.ngayCongBo) : '<i class="muted">chưa nhập</i>'}</b></div>
      <div><span>Thời gian hiệu lực</span><b>${d.hieuLucTu ? C.fmtDate(d.hieuLucTu) : '…'} – ${d.hieuLucDen ? C.fmtDate(d.hieuLucDen) : '…'}</b><span class="ps-b ps-${sc}">${st}</span></div>
      <div><span>Số chỉ tiêu</span><b>${all.length} chỉ tiêu · ${groups.length} nhóm</b></div>
    </div>${d.ghiChu ? `<p class="small muted">${esc(d.ghiChu)}</p>` : ''}</section>`
    : `<section class="card cb-card"><div class="cb-h"><div><div class="cb-k">Công bố năng lực phép thử</div><h3>${D.length ? 'Danh mục cũ (trước khi ghi nhận đợt công bố)' : 'Chưa có đợt công bố nào được ghi nhận'}</h3>
      <p class="small muted">Bấm "Cập nhật công bố đợt tiếp theo" để nhập thông tin đợt (nơi tiếp nhận, thời gian hiệu lực) và nạp danh mục từ file Excel theo mẫu công bố.${hasOld ? ' Danh mục cũ vẫn được giữ cho các phiếu đã lập.' : ''}</p></div>
      <div class="cb-act">${actions}</div></div></section>`;
  const sel = D.length && (D.length > 1 || hasOld) ? `<select id="ctDot">${D.map(x => `<option value="${esc(x.id)}" ${x.id === shown ? 'selected' : ''}>${esc(x.ten || 'Đợt ' + x.so)}${x.id === cur ? ' (đang áp dụng)' : ''}</option>`).join('')}${hasOld ? `<option value="__old" ${shown === '__old' ? 'selected' : ''}>Danh mục cũ (trước khi ghi đợt)</option>` : ''}</select>` : '';
  let lastG = '';
  host.innerHTML = info + `
  <section class="card"><div class="filters">
    <input type="search" id="ctQ" placeholder="Tìm tên chỉ tiêu, tiêu chuẩn…" value="${esc(CT.q)}">
    <select id="ctGrp"><option value="">Mọi nhóm vật liệu (${groups.length})</option>${groups.map(g => `<option ${CT.grp === g ? 'selected' : ''}>${esc(g)}</option>`).join('')}</select>
    ${sel}<span class="grow"></span>
    <button class="btn sm ghost" data-act="ctTpl">Tải file mẫu Excel</button>
    <button class="btn sm ghost" data-act="ctXlsx">Xuất Excel</button>
  </div>
  <div class="tbl-wrap cb-tbl"><table class="grid compact nosort"><thead><tr><th class="c" style="width:64px">STT</th><th>Tên chỉ tiêu thí nghiệm</th><th style="width:34%">Tiêu chuẩn kỹ thuật</th></tr></thead><tbody>
  ${L.map(c => { const g = grpName(c), h = g !== lastG ? `<tr class="cb-g"><td colspan="3">${esc(g)} <span class="muted small">· ${all.filter(x => grpName(x) === g).length} chỉ tiêu</span></td></tr>` : ''; lastG = g;
    return h + `<tr><td class="c">${esc(c.stt ?? c.id)}</td><td>${esc(c.chiTieu)}</td><td class="small">${esc(c.tieuChuan)}</td></tr>`; }).join('') || '<tr><td colspan="3" class="muted center">Không có chỉ tiêu phù hợp.</td></tr>'}
  </tbody></table></div></section>`;
}
// ---------------------------------------------------------------- hộp thoại đợt công bố
function dotForm(d, isNew, then) {
  const dlg = C.$('#dlgHelp'), f = (k, lab, type = 'text', ph = '') => `<label>${lab}<input type="${type}" data-df="${k}" value="${esc(d[k] || '')}" placeholder="${ph}"></label>`;
  dlg.innerHTML = `<div class="dlg-h"><h3>${isNew ? 'Cập nhật công bố năng lực – đợt tiếp theo' : 'Thông tin đợt công bố'}</h3><button class="btn ghost sm" data-close>✕</button></div>
  <div class="imp-prev"><div class="pf-grid">
    ${f('ten', 'Tên đợt', 'text', 'Ví dụ: Đợt 2 – năm 2026')}${f('soHieu', 'Số hiệu văn bản / mã số công bố', 'text', 'Ví dụ: LAS-XD 58.042')}
    <label style="grid-column:1/-1">Nơi tiếp nhận công bố<input type="text" data-df="noiTiepNhan" value="${esc(d.noiTiepNhan || '')}" placeholder="Ví dụ: Sở Xây dựng Thành phố Hồ Chí Minh"></label>
    ${f('ngayCongBo', 'Ngày công bố', 'date')}<span></span>${f('hieuLucTu', 'Hiệu lực từ ngày', 'date')}${f('hieuLucDen', 'Hiệu lực đến ngày', 'date')}
    <label style="grid-column:1/-1">Ghi chú<input type="text" data-df="ghiChu" value="${esc(d.ghiChu || '')}"></label></div>
    ${isNew ? '<p class="small muted">Bước tiếp theo: chọn file Excel danh mục theo mẫu công bố (STT, Tên chỉ tiêu thí nghiệm, Tiêu chuẩn kỹ thuật, Máy móc thiết bị). Đợt hiện tại được giữ lại làm lịch sử; đợt mới trở thành đợt đang áp dụng.</p>' : ''}
    <div class="btns"><button class="btn ok" id="dfSave">${isNew ? 'Tiếp tục – chọn file Excel' : 'Lưu'}</button></div></div>`;
  dlg.querySelector('[data-close]').onclick = () => dlg.close();
  C.$('#dfSave').onclick = () => { const v = { ...d }; dlg.querySelectorAll('[data-df]').forEach(i => v[i.dataset.df] = i.value.trim()); if (v.hieuLucTu && v.hieuLucDen && v.hieuLucDen < v.hieuLucTu) { C.toast('Ngày hết hiệu lực phải sau ngày bắt đầu'); return; } then(v, dlg); };
  dlg.showModal();
}
function newDot() {
  if (!canImport()) { C.toast('Chỉ quản trị được cập nhật đợt công bố.'); return; }
  const L = meta().dots || [], n = L.length ? Math.max(...L.map(x => +x.so || 1)) + 1 : 2; // danh mục cũ coi như đợt 1
  dotForm({ id: 'D' + n, so: n, ten: `Đợt ${n}` }, true, (v, dlg) => { dlg.close(); pickFile(P => preview(P, v, true)); });
}
function editDot(id) {
  const d = dotOf(id); if (!d) return;
  dotForm(d, false, async (v, dlg) => {
    const m = { ...meta() }; m.dots = (m.dots || []).map(x => x.id === id ? v : x); delete m.id;
    try { await saveMeta(m); await audit('Sửa thông tin đợt công bố', v); C.toast('Đã lưu thông tin đợt công bố'); dlg.close(); C.rerender('catalog'); } catch (e) { C.toast('Không lưu được: ' + e.message, 5000); }
  });
}
// ---------------------------------------------------------------- Excel theo mẫu công bố
const HEAD = ['STT', 'Tên chỉ tiêu thí nghiệm', 'Tiêu chuẩn kỹ thuật', 'Máy móc, thiết bị'];
function sheetRows(list, title) {
  const rows = [[title], HEAD, ['(1)', '(2)', '(3)', '(4)']]; let g = '';
  for (const c of list) { const n = grpName(c); if (n !== g) { rows.push([n.toUpperCase()]); g = n; } rows.push([c.stt ?? c.id, c.chiTieu, c.tieuChuan, c.thietBi || '']); }
  return rows;
}
function template() {
  const ex = [{ stt: 1, nhomSo: 'I', nhom: 'Xi măng', chiTieu: 'Lấy mẫu và chuẩn bị mẫu thử xi măng', tieuChuan: 'TCVN 4787:2009', thietBi: 'Dao lấy mẫu; xẻng; ống lấy mẫu; khay trộn' },
    { stt: 2, nhomSo: 'I', nhom: 'Xi măng', chiTieu: 'Độ mịn và khối lượng riêng của xi măng', tieuChuan: 'TCVN 4030:2003', thietBi: 'Sàng 0,045 mm; bộ Blaine' },
    { stt: 3, nhomSo: 'II', nhom: 'Hỗn hợp bê tông và bê tông nặng', chiTieu: 'Xác định cường độ nén của bê tông', tieuChuan: 'TCVN 3118:2022', thietBi: 'Máy nén bê tông' }];
  const rows = sheetRows(ex, '2.1. Danh mục các chỉ tiêu thí nghiệm; tiêu chuẩn kỹ thuật; máy móc, thiết bị');
  rows.push([], ['Hướng dẫn: giữ dòng tiêu đề cột. Dòng nhóm ghi số La Mã và tên nhóm (ví dụ "III. CỐT LIỆU CHO BÊ TÔNG VÀ VỮA"). STT là số, không trùng. Dòng có STT trống được nối vào chỉ tiêu phía trên. Có thể dùng thẳng file công bố năng lực.']);
  C.download('mau-danh-muc-chi-tieu-thi-nghiem.xlsx', C.toXLSX([{ name: 'Danh muc chi tieu', rows, widths: [8, 60, 40, 50] }]));
}
function exportXlsx() {
  const vd = dots().length && CT.dot !== '__old' ? viewDot() : '__old', d = dotOf(vd), L = itemsOf(vd).sort(sortStt);
  const rows = sheetRows(L, `Danh mục các chỉ tiêu thí nghiệm – Phòng thí nghiệm LAS-XD 58.042${d ? ` – ${d.ten || 'Đợt ' + d.so}` : ''}`);
  if (d) rows.splice(1, 0, [`Nơi tiếp nhận: ${d.noiTiepNhan || '…'} · Hiệu lực: ${d.hieuLucTu ? C.fmtDate(d.hieuLucTu) : '…'} – ${d.hieuLucDen ? C.fmtDate(d.hieuLucDen) : '…'}`]);
  C.download(`danh-muc-phep-thu_${C.todayISO().replace(/-/g, '')}.xlsx`, C.toXLSX([{ name: 'Danh muc chi tieu', rows, widths: [8, 60, 40, 50] }]));
}
const cap = s => { s = s.toLocaleLowerCase('vi'); return s.charAt(0).toLocaleUpperCase('vi') + s.slice(1); };
/** Đọc bảng theo mẫu công bố → { rows: [{ line, stt, chiTieu, tieuChuan, thietBi, nhom, nhomSo }], errors } */
export function parseCatalogRows(sheet) {
  const hi = sheet.findIndex(r => (r || []).some(x => /tên chỉ tiêu/.test(keyOf(x))));
  if (hi < 0) return { fatal: 'Không tìm thấy dòng tiêu đề có cột "Tên chỉ tiêu thí nghiệm". Hãy dùng file công bố năng lực hoặc "Tải file mẫu Excel".' };
  const H = sheet[hi].map(keyOf), find = re => H.findIndex(h => re.test(h));
  const ix = { stt: Math.max(0, find(/^stt$/)), ten: find(/tên chỉ tiêu/), tc: find(/tiêu chuẩn/), tb: find(/máy móc|thiết bị/) };
  const isNo = x => /^[-(]?\d{1,2}[)]?$/.test(x);
  const rows = [], errors = [], seen = new Map(); let g = { so: '', ten: 'Khác' }, last = null;
  sheet.slice(hi + 1).forEach((r, k) => {
    const line = hi + 2 + k; if (!r) return;
    const v = i => i >= 0 ? norm(r[i]) : '', a = v(ix.stt), ten = v(ix.ten), tc = v(ix.tc), tb = v(ix.tb);
    if (!a && !ten && !tc && !tb) return;
    if (/^stt$/i.test(a) || /tên chỉ tiêu/i.test(ten) || (isNo(a) && isNo(ten))) return; // tiêu đề lặp lại, dòng (1)(2)(3)(4)
    const m = a.match(ROMAN); if (m && !tc) { g = { so: m[1], ten: m[2].trim() }; last = null; return; }
    if (/^hướng dẫn/i.test(a)) return;
    if (!a) { if (last) { if (ten) last.chiTieu = norm(last.chiTieu + ' ' + ten); if (tc) last.tieuChuan = norm(last.tieuChuan + ' ' + tc); if (tb) last.thietBi = norm(last.thietBi + ' ' + tb); } else errors.push({ line, stt: '', reason: 'Thiếu STT' }); return; }
    const stt = +a;
    if (!Number.isInteger(stt) || stt <= 0 || stt >= 1000) { errors.push({ line, stt: a, reason: 'STT phải là số nguyên từ 1 đến 999' }); last = null; return; }
    if (seen.has(stt)) { errors.push({ line, stt: a, reason: `Trùng STT với dòng ${seen.get(stt)}` }); last = null; return; }
    if (!ten) { errors.push({ line, stt: a, reason: 'Thiếu tên chỉ tiêu thí nghiệm' }); last = null; return; }
    seen.set(stt, line);
    last = { line, stt, chiTieu: ten, tieuChuan: tc, thietBi: tb, nhom: cap(g.ten), nhomSo: g.so }; rows.push(last);
  });
  return { rows, errors };
}
function pickFile(cb) {
  const inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.xlsx';
  inp.onchange = async () => {
    const f = inp.files[0]; if (!f) return;
    let wb; try { wb = await C.readXLSX(f); } catch (e) { C.toast('Không đọc được file: ' + e.message, 5000); return; }
    const sh = Object.values(wb).find(s => (s || []).some(r => (r || []).some(x => /tên chỉ tiêu/i.test(String(x ?? ''))))) || Object.values(wb)[0] || [];
    const P = parseCatalogRows(sh); if (P.fatal) { C.toast(P.fatal, 6000); return; }
    P.fname = f.name; cb(P);
  };
  inp.click();
}
function importXlsx() {
  if (!canImport()) { C.toast('Chỉ quản trị được nhập file danh mục.'); return; }
  const d = dotOf(viewDot()); if (!d) { newDot(); return; }
  pickFile(P => preview(P, d, false));
}
function preview(P, dot, isNew) {
  const id = n => dot.so * 1000 + n, curItems = isNew ? [] : itemsOf(dot.id), cur = new Map(curItems.map(c => [+c.stt, c])), dlg = C.$('#dlgHelp');
  let mode = isNew ? 'replace' : 'merge';
  const draw = () => {
    const add = P.rows.filter(r => !cur.has(r.stt)), upd = P.rows.filter(r => cur.has(r.stt)), drop = mode === 'replace' ? curItems.filter(c => !P.rows.some(r => r.stt === +c.stt)) : [];
    const grp = [...new Set(P.rows.map(r => r.nhomSo + '. ' + r.nhom))];
    dlg.innerHTML = `<div class="dlg-h"><h3>${isNew ? 'Nạp danh mục cho ' : 'Cập nhật danh mục – '}${esc(dot.ten || 'Đợt ' + dot.so)}</h3><button class="btn ghost sm" data-close>✕</button></div><div class="imp-prev">
      <p class="small">File: <b>${esc(P.fname)}</b> · ${grp.length} nhóm vật liệu</p>
      ${isNew ? '' : `<div class="ct-mode"><label class="chk"><input type="radio" name="ctMode" value="merge" ${mode === 'merge' ? 'checked' : ''}> <span><b>Cập nhật / bổ sung</b> – khớp theo STT: STT đã có thì cập nhật, STT chưa có thì thêm mới, không xóa mục nào.</span></label>
      <label class="chk"><input type="radio" name="ctMode" value="replace" ${mode === 'replace' ? 'checked' : ''}> <span><b>Thay thế toàn bộ đợt này</b> – sau khi nhập chỉ còn các dòng trong file. Tự động sao lưu bản cũ ra JSON trước khi ghi.</span></label></div>`}
      <div class="kpis"><div class="kpi"><b>${add.length}</b><span>dòng thêm mới</span></div><div class="kpi"><b>${upd.length}</b><span>dòng cập nhật</span></div><div class="kpi ${P.errors.length ? 'bad' : ''}"><b>${P.errors.length}</b><span>dòng lỗi (bỏ qua)</span></div>${drop.length ? `<div class="kpi warn"><b>${drop.length}</b><span>mục cũ bị gỡ</span></div>` : ''}</div>
      ${P.errors.length ? `<h4>Dòng lỗi</h4><table class="grid compact"><thead><tr><th>Dòng</th><th>STT</th><th>Lý do</th></tr></thead><tbody>${P.errors.map(e => `<tr class="row-err"><td>${e.line}</td><td>${esc(e.stt)}</td><td>${esc(e.reason)}</td></tr>`).join('')}</tbody></table>` : ''}
      ${P.rows.length ? `<h4>Xem trước (${P.rows.length} dòng hợp lệ)</h4><div class="tbl-wrap" style="max-height:280px"><table class="grid compact"><thead><tr><th></th><th>STT</th><th>Nhóm</th><th>Tên chỉ tiêu thí nghiệm</th><th>Tiêu chuẩn kỹ thuật</th></tr></thead><tbody>${P.rows.map(r => `<tr><td>${cur.has(r.stt) ? '<span class="ps-b ps-soon">cập nhật</span>' : '<span class="ps-b ps-ok">mới</span>'}</td><td>${r.stt}</td><td class="small">${esc(r.nhomSo)}</td><td>${esc(r.chiTieu)}</td><td class="small">${esc(r.tieuChuan)}</td></tr>`).join('')}</tbody></table></div>` : ''}
      <div class="btns"><span class="small muted" id="ctProg"></span><button class="btn ok" id="ctGo" ${P.rows.length ? '' : 'disabled'}>${isNew ? 'Ghi đợt mới và đặt làm đợt đang áp dụng' : 'Ghi vào danh mục'}</button></div></div>`;
    dlg.querySelector('[data-close]').onclick = () => dlg.close();
    dlg.querySelectorAll('[name=ctMode]').forEach(r => r.onchange = () => { mode = r.value; draw(); });
    C.$('#ctGo').onclick = async () => {
      if (mode === 'replace' && !isNew && curItems.length) {
        if (!confirm(`THAY THẾ TOÀN BỘ danh mục ${dot.ten || 'đợt ' + dot.so}?\n\n• ${add.length} thêm mới, ${upd.length} cập nhật\n• ${drop.length} mục không có trong file sẽ bị gỡ khỏi danh mục\n\nBản sao lưu JSON sẽ được tải về trước khi ghi.`)) return;
      }
      if (mode === 'replace' || isNew) {
        C.download(`sao-luu-danh-muc-phep-thu_${new Date().toISOString().slice(0, 19).replace(/[-:T]/g, '')}.json`, JSON.stringify({ app: 'cau-tien-do', kind: 'testCatalog', exportedAt: new Date().toISOString(), meta: catMeta(), items: equipData().cat }, null, 1), 'application/json');
        if (!isNew && curItems.length && !confirm('Đã tải bản sao lưu. Xác nhận lần 2: ghi đè danh mục ngay bây giờ?')) return;
        if (isNew && !confirm(`Đã tải bản sao lưu danh mục hiện tại.\nGhi ${P.rows.length} chỉ tiêu cho ${dot.ten || 'đợt ' + dot.so} và đặt làm đợt đang áp dụng?`)) return;
      }
      const btn = C.$('#ctGo'); btn.disabled = true; C.$('#ctProg').textContent = 'Đang ghi…';
      try {
        const now = new Date().toISOString();
        const list = P.rows.map(r => { const old = cur.get(r.stt) || {}; const { line, ...v } = r; return { ...old, ...v, id: id(r.stt), dot: dot.id, deleted: false }; });
        for (const c of drop) list.push({ ...c, deleted: true, deletedAt: now });
        await putMany(list);
        if (isNew) { const m = { ...meta() }; delete m.id; m.dots = [...(m.dots || []).filter(x => x.id !== dot.id), dot]; m.current = dot.id; await saveMeta(m); CT.dot = ''; }
        await audit(isNew ? 'Cập nhật công bố đợt mới' : 'Nhập danh mục phép thử', { dot: dot.id, them: add.length, capNhat: upd.length, go: drop.length, file: P.fname });
        C.toast(`Đã ghi ${P.rows.length} chỉ tiêu${drop.length ? `, gỡ ${drop.length} mục cũ` : ''}`, 4000); dlg.close(); C.rerender('catalog');
      } catch (e) { C.toast('Lỗi khi ghi: ' + e.message, 6000); btn.disabled = false; C.$('#ctProg').textContent = ''; }
    };
  };
  draw(); dlg.showModal();
}
export function catalogClick(a) {
  const k = a.dataset.act; if (!/^ct/.test(k)) return false;
  if (k === 'ctTpl') template(); else if (k === 'ctXlsx') exportXlsx(); else if (k === 'ctImport') importXlsx(); else if (k === 'ctDotNew') newDot(); else if (k === 'ctDotEdit') editDot(a.dataset.id); else return false;
  return true;
}
export function catalogInput(t) { if (t.id !== 'ctQ') return false; CT.q = t.value; const p = t.selectionStart; C.rerender('catalog'); const n = C.$('#ctQ'); if (n) { n.focus(); n.setSelectionRange(p, p); } return true; }
export function catalogChange(t) { if (t.id === 'ctGrp') { CT.grp = t.value; C.rerender('catalog'); return true; } if (t.id === 'ctDot') { CT.dot = t.value; CT.grp = ''; C.rerender('catalog'); return true; } return false; }
// thông tin cho Tổng quan phòng thí nghiệm
export function catalogSummary() { const d = dotOf(meta().current); return { dot: d, n: d ? itemsOf(d.id).length : equipData().cat.filter(c => !c.deleted).length, status: dotStatus(d) }; }
