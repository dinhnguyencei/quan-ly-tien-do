// ================================================================ DANH MỤC PHÉP THỬ (v5.39 – đợt 12/2026, mục riêng, tách khỏi Thiết bị)
// Dữ liệu: collection testCatalog/{Mã phép thử} như cũ – { id, chiTieu (tên), tieuChuan, nhom, thietBi (năng lực công bố) }
//   + trường bổ sung: dvt, ghiChu, thietBiIds [mã thiết bị dùng cho phép thử]. Liên kết cũ thiết bị → chỉ tiêu (equipment.chiTieu) vẫn đọc.
// Nhập Excel: (a) Thay thế toàn bộ – tự sao lưu JSON, hỏi xác nhận lần 2, mục không còn trong file được đánh dấu deleted (không xóa hẳn);
//             (b) Cập nhật / bổ sung – khớp theo Mã phép thử, không xóa mục nào. Chỉ quản trị được nhập file.
import { ptnRole } from './perms.ts';
import { equipData, equipEnsure } from './equipment.js';
let C = null;
const CT = { q: '', grp: '' };
const LS = 'ptn-db';
const COLS = ['Mã phép thử', 'Tên phép thử', 'Tiêu chuẩn áp dụng', 'Nhóm vật liệu', 'Đơn vị tính', 'Ghi chú'];
const esc = s => C.esc(s ?? '');
const norm = s => String(s ?? '').normalize('NFC').trim();
const keyOf = h => norm(h).toLowerCase().replace(/\s+/g, ' ');
export function initCatalog(ctx) { C = ctx; }
const canView = () => ptnRole() !== 'none';
const canImport = () => !C.ONLINE() || C.isAdmin();
const canLink = () => ['admin', 'truong'].includes(ptnRole()); // khớp Firestore Rules: testCatalog ghi = quản trị hoặc trưởng phòng
const list = () => equipData().cat.filter(c => !c.deleted);
const sortId = (a, b) => String(a.id).localeCompare(String(b.id), 'vi', { numeric: true });
async function put(o) {
  const me = C.ME() || {}, doc = { ...o, updatedAt: new Date().toISOString(), updatedBy: me.email || 'local' }; delete doc.id;
  const EQ = equipData(), before = EQ.cat.find(x => x.id === o.id);
  if (!C.ONLINE()) {
    let db = {}; try { db = JSON.parse(localStorage.getItem(LS) || '{}'); } catch (e) { }
    (db.testCatalog ||= {})[o.id] = { id: o.id, ...doc }; localStorage.setItem(LS, JSON.stringify(db));
    EQ.cat = Object.values(db.testCatalog); return;
  }
  await C.CLOUD().set('testCatalog/' + o.id, doc);
  const i = EQ.cat.findIndex(x => x.id === o.id); if (i >= 0) EQ.cat[i] = { id: o.id, ...doc }; else EQ.cat.push({ id: o.id, ...doc });
  try { await C.CLOUD().addLogs([{ uid: me.uid, email: me.email || '', name: me.name || '', col: 'testCatalog', docId: o.id, before: JSON.stringify(before ?? null).slice(0, 2000), after: JSON.stringify(doc).slice(0, 2000) }], 'auditLogs'); } catch (e) { }
}
// thiết bị gắn với phép thử: chọn trực tiếp (thietBiIds) + liên kết cũ từ phía thiết bị (equipment.chiTieu)
const devicesOf = c => { const L = equipData().list, set = new Set(c.thietBiIds || []); for (const e of L) if ((e.chiTieu || []).map(String).includes(String(c.id))) set.add(e.id); return [...set].map(id => L.find(e => e.id === id) || { id, ten: '' }); };

export function renderCatalog() {
  const host = C.$('#tab-catalog'); if (!host) return;
  if (!canView()) { host.innerHTML = '<div class="card"><p class="muted">Bạn chưa được cấp quyền xem Danh mục phép thử.</p></div>'; return; }
  equipEnsure();
  const all = list().sort(sortId), groups = [...new Set(all.map(c => c.nhom || 'Khác'))];
  const q = CT.q.toLowerCase(), L = all.filter(c => (!CT.grp || (c.nhom || 'Khác') === CT.grp) && (!q || `${c.id} ${c.chiTieu} ${c.tieuChuan} ${c.nhom} ${c.ghiChu || ''}`.toLowerCase().includes(q)));
  host.innerHTML = `
  <div class="filters">
    <input type="search" id="ctQ" placeholder="Tìm mã, tên phép thử, tiêu chuẩn…" value="${esc(CT.q)}">
    <select id="ctGrp"><option value="">Mọi nhóm vật liệu (${all.length})</option>${groups.map(g => `<option ${CT.grp === g ? 'selected' : ''}>${esc(g)}</option>`).join('')}</select>
    <span class="grow"></span>
    <button class="btn sm ghost" data-act="ctTpl">Tải file mẫu Excel</button>
    <button class="btn sm ghost" data-act="ctXlsx">Xuất Excel</button>
    ${canImport() ? '<button class="btn sm" data-act="ctImport">Nhập từ Excel</button>' : ''}
  </div>
  ${all.length ? '' : '<div class="imp-warn">Danh mục đang trống. Quản trị bấm "Nhập từ Excel" (dùng file mẫu) để nạp danh mục.</div>'}
  <div class="tbl-wrap"><table class="grid compact"><thead><tr><th>Mã phép thử</th><th>Tên phép thử</th><th>Tiêu chuẩn áp dụng</th><th>Nhóm vật liệu</th><th>Đơn vị tính</th><th>Thiết bị sử dụng</th><th>Ghi chú</th></tr></thead><tbody>
  ${L.map(c => { const ds = devicesOf(c); return `<tr><td class="nowrap"><b>${esc(c.id)}</b></td><td>${esc(c.chiTieu)}</td><td class="small">${esc(c.tieuChuan)}</td><td class="small">${esc(c.nhom)}</td><td class="small">${esc(c.dvt || '')}</td>
    <td class="small">${ds.map(e => `<span class="ct-dev" title="${esc(e.ten)}">${esc(e.id)}</span>`).join(' ') || '<span class="muted">–</span>'} ${canLink() ? `<button class="btn xs ghost" data-act="ctDev" data-id="${esc(c.id)}">Chọn</button>` : ''}</td><td class="small">${esc(c.ghiChu || '')}</td></tr>`; }).join('') || '<tr><td colspan="7" class="muted center">Không có phép thử phù hợp.</td></tr>'}
  </tbody></table></div>`;
}
// ---------------------------------------------------------------- chọn thiết bị cho phép thử
function chooseDevices(id) {
  const c = list().find(x => x.id === id); if (!c) return;
  const cur = new Set(devicesOf(c).map(e => e.id)), dlg = C.$('#dlgHelp');
  const L = equipData().list.filter(e => e.tinhTrang !== 'Thanh lý').sort((a, b) => a.id.localeCompare(b.id, 'vi', { numeric: true }));
  dlg.innerHTML = `<div class="dlg-h"><h3>Thiết bị sử dụng – ${esc(c.id)}. ${esc(c.chiTieu)}</h3><button class="btn ghost sm" data-close>✕</button></div>
    <div class="imp-prev"><input type="search" id="ctDevQ" placeholder="Tìm mã / tên thiết bị…" style="width:100%;margin-bottom:8px">
    <div class="ct-devs">${L.map(e => `<label class="chk" data-txt="${esc((e.id + ' ' + e.ten).toLowerCase())}"><input type="checkbox" value="${esc(e.id)}" ${cur.has(e.id) ? 'checked' : ''}> <b>${esc(e.id)}</b> ${esc(e.ten)}</label>`).join('') || '<p class="muted">Chưa có thiết bị nào.</p>'}</div>
    <div class="btns"><button class="btn ok" id="ctDevSave">Lưu</button></div></div>`;
  dlg.querySelector('[data-close]').onclick = () => dlg.close();
  C.$('#ctDevQ').oninput = e => { const v = e.target.value.toLowerCase(); dlg.querySelectorAll('.ct-devs label').forEach(l => l.hidden = v && !l.dataset.txt.includes(v)); };
  C.$('#ctDevSave').onclick = async () => {
    const ids = [...dlg.querySelectorAll('.ct-devs input:checked')].map(i => i.value);
    try { await put({ ...c, thietBiIds: ids }); C.toast('Đã lưu thiết bị cho phép thử ' + c.id); dlg.close(); C.rerender('catalog'); } catch (e) { C.toast('Không lưu được: ' + e.message, 5000); }
  };
  dlg.showModal();
}
// ---------------------------------------------------------------- Excel: file mẫu, xuất, nhập
function template() {
  const rows = [['DANH MỤC PHÉP THỬ – PHÒNG THÍ NGHIỆM LAS-XD 58.042'], ['Điền từ dòng 5. Cột "Mã phép thử" bắt buộc và không được trùng; các cột khác có thể để trống. Không đổi tên tiêu đề cột.'], [], COLS,
    ['22', 'Xác định cường độ chịu nén của bê tông', 'TCVN 3118:2022', 'Bê tông', 'tổ mẫu', 'Ví dụ – xóa dòng này'], ['BT-01', 'Ví dụ mã dạng chữ', 'TCVN …', 'Bê tông', 'mẫu', '']];
  C.download('mau-danh-muc-phep-thu.xlsx', C.toXLSX([{ name: 'Danh muc phep thu', rows, widths: [14, 50, 30, 20, 12, 30] }]));
}
function exportXlsx() {
  const rows = [['DANH MỤC PHÉP THỬ – PHÒNG THÍ NGHIỆM LAS-XD 58.042'], [`Ngày xuất ${C.fmtDate(C.todayISO())} · ${list().length} phép thử`], [], [...COLS, 'Thiết bị sử dụng'],
    ...list().sort(sortId).map(c => [c.id, c.chiTieu, c.tieuChuan, c.nhom, c.dvt || '', c.ghiChu || '', devicesOf(c).map(e => e.id).join(', ')])];
  C.download(`danh-muc-phep-thu_${C.todayISO().replace(/-/g, '')}.xlsx`, C.toXLSX([{ name: 'Danh muc phep thu', rows, widths: [14, 50, 30, 20, 12, 30, 30] }]));
}
/** Đọc file → { rows: [{ line, id, chiTieu, … }], errors: [{ line, id, reason }] } */
export function parseCatalogRows(sheetRows) {
  const hi = sheetRows.findIndex(r => (r || []).some(x => keyOf(x) === 'mã phép thử'));
  if (hi < 0) return { fatal: 'Không tìm thấy dòng tiêu đề có cột "Mã phép thử". Hãy dùng "Tải file mẫu Excel".' };
  const H = sheetRows[hi].map(keyOf), col = n => H.indexOf(n.toLowerCase());
  const ix = { id: col('Mã phép thử'), ten: col('Tên phép thử'), tc: col('Tiêu chuẩn áp dụng'), nhom: col('Nhóm vật liệu'), dvt: col('Đơn vị tính'), gc: col('Ghi chú') };
  const rows = [], errors = [], seen = new Map();
  sheetRows.slice(hi + 1).forEach((r, k) => {
    const line = hi + 2 + k; if (!r || r.every(x => norm(x) === '')) return;
    const g = i => i >= 0 ? norm(r[i]) : '', id = g(ix.id);
    if (!id) { errors.push({ line, id: '', reason: 'Thiếu mã phép thử' }); return; }
    if (seen.has(id)) { errors.push({ line, id, reason: `Trùng mã với dòng ${seen.get(id)}` }); return; }
    if (!g(ix.ten)) { errors.push({ line, id, reason: 'Thiếu tên phép thử' }); return; }
    seen.set(id, line);
    rows.push({ line, id, chiTieu: g(ix.ten), tieuChuan: g(ix.tc), nhom: g(ix.nhom), dvt: g(ix.dvt), ghiChu: g(ix.gc) });
  });
  return { rows, errors };
}
function importXlsx() {
  if (!canImport()) { C.toast('Chỉ quản trị được nhập file danh mục.'); return; }
  const inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.xlsx';
  inp.onchange = async () => {
    const f = inp.files[0]; if (!f) return;
    let wb; try { wb = await C.readXLSX(f); } catch (e) { C.toast('Không đọc được file: ' + e.message, 5000); return; }
    const P = parseCatalogRows(Object.values(wb)[0] || []);
    if (P.fatal) { C.toast(P.fatal, 6000); return; }
    preview(P, f.name);
  };
  inp.click();
}
function preview(P, fname) {
  const cur = new Map(list().map(c => [String(c.id), c])), dlg = C.$('#dlgHelp');
  let mode = 'merge';
  const draw = () => {
    const add = P.rows.filter(r => !cur.has(r.id)), upd = P.rows.filter(r => cur.has(r.id)), drop = mode === 'replace' ? [...cur.keys()].filter(id => !P.rows.some(r => r.id === id)) : [];
    dlg.innerHTML = `<div class="dlg-h"><h3>Nhập danh mục phép thử từ Excel</h3><button class="btn ghost sm" data-close>✕</button></div><div class="imp-prev">
      <p class="small">File: <b>${esc(fname)}</b></p>
      <div class="ct-mode"><label class="chk"><input type="radio" name="ctMode" value="merge" ${mode === 'merge' ? 'checked' : ''}> <span><b>Cập nhật / bổ sung</b> – khớp theo Mã phép thử: mã đã có thì cập nhật, mã chưa có thì thêm mới, không xóa mục nào.</span></label>
      <label class="chk"><input type="radio" name="ctMode" value="replace" ${mode === 'replace' ? 'checked' : ''}> <span><b>Thay thế toàn bộ</b> – danh mục sau khi nhập chỉ còn các dòng trong file. Tự động sao lưu bản cũ ra JSON trước khi ghi.</span></label></div>
      <div class="kpis"><div class="kpi"><b>${add.length}</b><span>dòng thêm mới</span></div><div class="kpi"><b>${upd.length}</b><span>dòng cập nhật</span></div><div class="kpi ${P.errors.length ? 'bad' : ''}"><b>${P.errors.length}</b><span>dòng lỗi (bỏ qua)</span></div>${mode === 'replace' ? `<div class="kpi ${drop.length ? 'warn' : ''}"><b>${drop.length}</b><span>mục cũ bị gỡ khỏi danh mục</span></div>` : ''}</div>
      ${P.errors.length ? `<h4>Dòng lỗi</h4><table class="grid compact"><thead><tr><th>Dòng</th><th>Mã phép thử</th><th>Lý do</th></tr></thead><tbody>${P.errors.map(e => `<tr class="row-err"><td>${e.line}</td><td>${esc(e.id)}</td><td>${esc(e.reason)}</td></tr>`).join('')}</tbody></table>` : ''}
      ${P.rows.length ? `<h4>Xem trước (${P.rows.length} dòng hợp lệ)</h4><div class="tbl-wrap" style="max-height:260px"><table class="grid compact"><thead><tr><th>Dòng</th><th></th><th>Mã</th><th>Tên phép thử</th><th>Tiêu chuẩn</th><th>Nhóm</th><th>ĐVT</th></tr></thead><tbody>${P.rows.slice(0, 300).map(r => `<tr><td>${r.line}</td><td>${cur.has(r.id) ? '<span class="ps-b ps-soon">cập nhật</span>' : '<span class="ps-b ps-ok">mới</span>'}</td><td>${esc(r.id)}</td><td>${esc(r.chiTieu)}</td><td class="small">${esc(r.tieuChuan)}</td><td class="small">${esc(r.nhom)}</td><td class="small">${esc(r.dvt)}</td></tr>`).join('')}</tbody></table></div>` : ''}
      <div class="btns"><button class="btn ok" id="ctGo" ${P.rows.length ? '' : 'disabled'}>Ghi vào danh mục</button></div></div>`;
    dlg.querySelector('[data-close]').onclick = () => dlg.close();
    dlg.querySelectorAll('[name=ctMode]').forEach(r => r.onchange = () => { mode = r.value; draw(); });
    C.$('#ctGo').onclick = async () => {
      if (mode === 'replace') {
        if (!confirm(`THAY THẾ TOÀN BỘ danh mục phép thử?\n\n• ${add.length} thêm mới, ${upd.length} cập nhật\n• ${drop.length} mục cũ không có trong file sẽ bị gỡ khỏi danh mục\n\nBản sao lưu JSON của danh mục hiện tại sẽ được tải về trước khi ghi.`)) return;
        C.download(`sao-luu-danh-muc-phep-thu_${new Date().toISOString().slice(0, 19).replace(/[-:T]/g, '')}.json`, JSON.stringify({ app: 'cau-tien-do', kind: 'testCatalog', exportedAt: new Date().toISOString(), items: equipData().cat }, null, 1), 'application/json');
        if (!confirm('Đã tải bản sao lưu. Xác nhận lần 2: ghi đè danh mục ngay bây giờ?')) return;
      }
      const btn = C.$('#ctGo'); btn.disabled = true; let n = 0;
      try {
        for (const r of P.rows) { const old = cur.get(r.id) || {}; const { line, ...v } = r; await put({ ...old, ...v, id: r.id, deleted: false }); n++; }
        for (const id of drop) { await put({ ...cur.get(id), deleted: true, deletedAt: new Date().toISOString() }); }
        C.toast(`Đã ghi ${n} phép thử${drop.length ? `, gỡ ${drop.length} mục cũ` : ''}`, 4000); dlg.close(); C.rerender('catalog');
      } catch (e) { C.toast(`Dừng ở dòng thứ ${n + 1}: ${e.message}`, 6000); btn.disabled = false; }
    };
  };
  draw(); dlg.showModal();
}
export function catalogClick(a) {
  const k = a.dataset.act; if (!/^ct/.test(k)) return false;
  if (k === 'ctTpl') template(); else if (k === 'ctXlsx') exportXlsx(); else if (k === 'ctImport') importXlsx(); else if (k === 'ctDev') chooseDevices(a.dataset.id); else return false;
  return true;
}
export function catalogInput(t) { if (t.id !== 'ctQ') return false; CT.q = t.value; const p = t.selectionStart; C.rerender('catalog'); const n = C.$('#ctQ'); if (n) { n.focus(); n.setSelectionRange(p, p); } return true; }
export function catalogChange(t) { if (t.id !== 'ctGrp') return false; CT.grp = t.value; C.rerender('catalog'); return true; }
