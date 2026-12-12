// ================================================================ 6.13 – NHẬT KÝ (hạng mục E)
// Nguồn: (1) nhật ký tiến độ từng dự án – projects/{p}/logs (hoặc logs cho dự án gốc), ai xem được dự án thì xem được;
//        (2) nhật ký phòng thí nghiệm & quản trị – auditLogs (chỉ Quản trị).
// Mặc định: 200 thay đổi gần nhất của dự án đang mở (nghe trực tiếp – như trước). Chọn khoảng ngày / dự án khác / nguồn khác
// → đọc 1 lần theo khoảng (tối đa 2.000 dòng), không nghe liên tục. Lọc theo người, hạng mục / chức năng, loại; xem trước / sau.
// Giữ 12 tháng trên máy chủ: Quản trị tải tệp sao lưu (Excel) phần cũ hơn 12 tháng rồi mới xóa được (luật chỉ cho xóa nhật ký > 365 ngày).
import { setHTML } from './ui/html';
import { dataTable } from './ui/table.js';
let E = null;
const L = { src: 'proj', pid: null, from: '', to: '', rows: null, busy: false, err: '', key: '', old: null, oldBusy: false };
let T_P = null, T_A = null;
export function initLogs(env) { E = env; }
const esc = s => E.esc(s ?? '');
const ts = t => { const d = t?.toDate ? t.toDate() : t?.seconds ? new Date(t.seconds * 1000) : t ? new Date(t) : null; return d && !isNaN(d) ? d : null; };
const fmtT = t => { const d = ts(t); return d ? d.toLocaleString('vi-VN') : '…'; };
const COL_N = { samples: 'Phép thử (mẫu)', payments: 'Thanh toán', prices: 'Đơn giá', equipment: 'Thiết bị', calibrations: 'Hiệu chuẩn', equipmentTransfers: 'Điều chuyển thiết bị', staff: 'Nhân sự', staffPrivate: 'Nhân sự (riêng tư)', assignments: 'Phân công', ptnInfo: 'Thông tin PTN', testCatalog: 'Danh mục phép thử', locks: 'Khóa kỳ', users: 'Người dùng', invites: 'Lời mời' };
const dayStart = d => d ? new Date(d + 'T00:00:00') : null;
const dayAfter = d => { if (!d) return null; const x = new Date(d + 'T00:00:00'); x.setDate(x.getDate() + 1); return x; };
const cutoff = () => { const d = new Date(); d.setDate(d.getDate() - 366); return d; };   // thêm 1 ngày dự phòng lệch giờ so với luật (365 ngày)

// ---------------------------------------------------------------- dữ liệu
const live = () => L.src === 'proj' && (L.pid || E.PID()) === E.PID() && !L.from && !L.to;
const colName = () => L.src === 'audit' ? 'auditLogs' : E.logsPath(L.pid || E.PID());
async function load() {
  const key = [L.src, L.pid, L.from, L.to].join('|');
  if (live() || L.busy || L.key === key) return;
  L.busy = true; L.err = ''; L.key = key; L.rows = null;
  try { L.rows = await E.CLOUD().queryRange(colName(), 't', dayStart(L.from), dayAfter(L.to), 2000); }
  catch (e) { L.err = /permission/i.test(e.message) ? 'Bạn không có quyền xem nhật ký này.' : e.message; L.rows = []; }
  finally { L.busy = false; E.rerender(); }
}

// ---------------------------------------------------------------- bảng
function projTable() {
  return T_P ||= dataTable({
    id: 'logs', exportName: 'nhat-ky-tien-do', sheet: 'Nhat ky', toXLSX: E.toXLSX, download: E.download, sort: 't', dir: -1, empty: 'Không có thay đổi nào trong khoảng đã chọn.',
    columns: [
      { key: 't', label: 'Thời gian nhập', get: l => fmtT(l.t), sortVal: l => ts(l.t)?.getTime() || 0, nowrap: true, xw: 20 },
      { key: 'who', label: 'Người nhập', get: l => l.name || l.email || '', filter: 'select', xw: 24 },
      { key: 'br', label: 'Hạng mục', get: l => E.bname(l.bridge, L.pid || E.PID()) || l.bridge || '', filter: 'select', xw: 22 },
      { key: 'kind', label: 'Loại', get: l => E.kindLabel(l.kind) || l.kind || '', filter: 'select', xw: 16 },
      { key: 'code', label: 'Mã', get: l => l.code || '', html: l => `<span class="code">${esc(l.code || '')}</span>`, xw: 14 },
      { key: 'before', label: 'Trước', get: l => l.before || '', html: l => `<span class="muted">${esc(l.before || '')}</span>`, xw: 30 },
      { key: 'after', label: 'Sau', get: l => l.after || '', html: l => `<b>${esc(l.after || '')}</b>`, xw: 30 },
      { key: 'email', label: 'Email', get: l => l.email || '', hide: true, xw: 26 },
    ],
  });
}
// trường thay đổi giữa 2 bản JSON (trước / sau) của nhật ký PTN – so sánh cấp 1, bỏ trường kỹ thuật
const SKIP = new Set(['id', 'updatedAt', 'updatedBy', '_ts']);   // id: bản "trước" có kèm mã tài liệu, bản "sau" không
const parse = s => { try { return JSON.parse(s || 'null'); } catch (e) { return s ? { '(nội dung)': String(s) } : null; } };
const show = v => v === undefined ? '' : typeof v === 'string' ? v : JSON.stringify(v);
export function diffOf(before, after) {
  const a = parse(before) || {}, b = parse(after) || {};
  if (typeof a !== 'object' || typeof b !== 'object') return [{ k: '(nội dung)', a: show(a), b: show(b) }];
  return [...new Set([...Object.keys(a), ...Object.keys(b)])].filter(k => !SKIP.has(k) && JSON.stringify(a[k]) !== JSON.stringify(b[k])).sort().map(k => ({ k, a: show(a[k]), b: show(b[k]) }));
}
function auditTable() {
  return T_A ||= dataTable({
    id: 'audit', exportName: 'nhat-ky-ptn-quan-tri', sheet: 'Nhat ky PTN', toXLSX: E.toXLSX, download: E.download, sort: 't', dir: -1, empty: 'Không có thay đổi nào trong khoảng đã chọn.',
    columns: [
      { key: 't', label: 'Thời gian', get: l => fmtT(l.t), sortVal: l => ts(l.t)?.getTime() || 0, nowrap: true, xw: 20 },
      { key: 'who', label: 'Người thực hiện', get: l => l.name || l.email || '', filter: 'select', xw: 24 },
      { key: 'col', label: 'Chức năng', get: l => COL_N[l.col] || l.col || '', filter: 'select', xw: 22 },
      { key: 'doc', label: 'Mã tài liệu', get: l => l.docId || '', html: l => `<span class="code">${esc(l.docId || '')}</span>`, xw: 22 },
      { key: 'act', label: 'Thao tác', get: l => !parse(l.before) ? 'Tạo mới' : parse(l.after)?.deleted && !parse(l.before)?.deleted ? 'Xóa' : 'Sửa', filter: 'select', xw: 10 },
      { key: 'chg', label: 'Trường thay đổi', get: l => diffOf(l.before, l.after).map(x => x.k).join(', '), xw: 40 },
      { key: 'reason', label: 'Lý do', get: l => l.reason || '', xw: 30 },
      { key: 'view', label: '', get: () => '', export: false, html: l => `<button class="btn xs ghost" data-act="lgView" data-id="${esc(l.id)}">Trước / sau</button>` },
    ],
  });
}

export function renderLogs() {
  const el = E.$('#tab-logs'); if (!el) return;
  L.pid ||= E.PID();
  load();
  const rows = live() ? E.LOGS() : L.rows, adm = E.isAdmin(), projs = E.regList().filter(p => E.canSeeProj(p.id));
  const head = `<div class="page-h"><div><h2>Nhật ký thay đổi</h2><div class="muted">${live() ? '200 thay đổi gần nhất của dự án đang mở (cập nhật trực tiếp).' : 'Đọc theo khoảng đã chọn, tối đa 2.000 dòng.'} Lọc theo cột ở ô dưới tiêu đề · bấm tiêu đề để sắp xếp · Xuất Excel theo đúng bộ lọc.</div></div></div>
    <div class="filters lg-f">
      <label class="small">Nguồn<select id="lgSrc"><option value="proj" ${L.src === 'proj' ? 'selected' : ''}>Tiến độ dự án</option>${adm ? `<option value="audit" ${L.src === 'audit' ? 'selected' : ''}>Phòng thí nghiệm &amp; quản trị</option>` : ''}</select></label>
      ${L.src === 'proj' ? `<label class="small">Dự án<select id="lgPid">${projs.map(p => `<option value="${esc(p.id)}" ${p.id === L.pid ? 'selected' : ''}>${esc(E.projShort(p.id))}</option>`).join('')}</select></label>` : ''}
      <label class="small">Từ ngày<input type="date" id="lgFrom" value="${esc(L.from)}"></label>
      <label class="small">Đến ngày<input type="date" id="lgTo" value="${esc(L.to)}"></label>
      <span class="lg-q">${[['7', '7 ngày'], ['30', '30 ngày'], ['m', 'Tháng này'], ['', 'Gần nhất']].map(([k, n]) => `<button class="btn xs ghost" data-act="lgQuick" data-k="${k}">${n}</button>`).join('')}</span>
    </div>`;
  const body = L.busy || rows == null ? '<p class="muted">Đang tải nhật ký…</p>' : L.err ? `<p class="muted">${esc(L.err)}</p>` : '<div id="logTbl"></div>';
  setHTML(el, `<div class="card">${head}${body}</div>${adm ? retentionHTML() : ''}`);
  if (!L.busy && rows && !L.err) (L.src === 'audit' ? auditTable() : projTable()).render(E.$('#logTbl'), rows);
}
function view(id) {
  const l = (L.rows || []).find(x => x.id === id); if (!l) return;
  const D = diffOf(l.before, l.after), dlg = E.$('#dlgHelp');
  setHTML(dlg, `<div class="dlg-h"><h3>${esc(COL_N[l.col] || l.col)} · ${esc(l.docId || '')}</h3><button class="btn ghost sm" data-close>✕</button></div>
    <div class="imp-prev"><p class="small muted">${esc(fmtT(l.t))} · ${esc(l.name || l.email || '')}${l.reason ? ' · Lý do: ' + esc(l.reason) : ''}</p>
    ${D.length ? `<table class="grid compact lg-diff"><thead><tr><th>Trường</th><th>Trước</th><th>Sau</th></tr></thead><tbody>${D.map(x => `<tr><td><b>${esc(x.k)}</b></td><td class="muted">${esc(x.a.slice(0, 600))}</td><td>${esc(x.b.slice(0, 600))}</td></tr>`).join('')}</tbody></table>` : '<p class="muted">Không có trường nào thay đổi (chỉ cập nhật thời gian).</p>'}
    <p class="tiny muted">Nội dung trước / sau được lưu tối đa 3.000 ký tự mỗi bên.</p></div>`);
  dlg.querySelector('[data-close]').onclick = () => dlg.close(); dlg.showModal();
}

// ---------------------------------------------------------------- giữ 12 tháng: sao lưu rồi mới xóa
function retentionHTML() {
  const o = L.old;
  return `<div class="card lg-ret"><h3>Giữ nhật ký 12 tháng</h3>
    <p class="small muted">Nhật ký cũ hơn 12 tháng nên chuyển ra tệp sao lưu để máy chủ gọn. Phải <b>tải tệp sao lưu trước</b>, sau đó mới xóa được; luật máy chủ chỉ cho Quản trị xóa nhật ký cũ hơn 365 ngày. Áp dụng cho nguồn đang chọn ở trên.</p>
    <div class="btns"><button class="btn sm ghost" data-act="lgOld">Kiểm tra nhật ký cũ hơn 12 tháng</button>
    ${o ? `<span class="small">${o.list.length ? `<b>${o.list.length}</b> dòng${o.list.length >= 2000 ? ' (đợt đầu, tối đa 2.000)' : ''} trước ${E.fmtDate(cutoff().toISOString().slice(0, 10))}` : 'Không có nhật ký cũ hơn 12 tháng.'}</span>
      ${o.list.length ? `<button class="btn sm" data-act="lgOldSave">⬇ Tải tệp sao lưu (Excel)</button><button class="btn sm ghost danger" data-act="lgOldDel" ${o.saved ? '' : 'disabled title="Tải tệp sao lưu trước"'}>Xóa ${o.list.length} dòng khỏi máy chủ</button>` : ''}` : ''}</div></div>`;
}
async function oldCheck() {
  if (L.oldBusy) return; L.oldBusy = true;
  try { const col = colName(); L.old = { col, list: await E.CLOUD().queryRange(col, 't', null, cutoff(), 2000), saved: false }; }
  catch (e) { E.toast('Không đọc được: ' + e.message, 5000); }
  finally { L.oldBusy = false; E.rerender(); }
}
function oldSave() {
  const o = L.old; if (!o?.list.length) return;
  const audit = o.col === 'auditLogs';
  const head = audit ? ['Thời gian', 'Người', 'Email', 'Chức năng', 'Mã tài liệu', 'Lý do', 'Trước (JSON)', 'Sau (JSON)', 'Mã nhật ký'] : ['Thời gian', 'Người', 'Email', 'Hạng mục', 'Loại', 'Mã', 'Trước', 'Sau', 'Mã nhật ký'];
  const rows = o.list.map(l => audit ? [fmtT(l.t), l.name || '', l.email || '', l.col || '', l.docId || '', l.reason || '', l.before || '', l.after || '', l.id] : [fmtT(l.t), l.name || '', l.email || '', l.bridge || '', l.kind || '', l.code || '', l.before || '', l.after || '', l.id]);
  E.download(`sao-luu-nhat-ky_${o.col.replace(/\//g, '-')}_den-${cutoff().toISOString().slice(0, 10)}.xlsx`, E.toXLSX([{ name: 'Nhat ky', rows: [head, ...rows], widths: [20, 22, 26, 18, 18, 14, 40, 40, 24] }]));
  o.saved = true; E.rerender();
}
async function oldDel() {
  const o = L.old; if (!o?.saved || !o.list.length) return;
  if (!confirm(`Xóa vĩnh viễn ${o.list.length} dòng nhật ký cũ hơn 12 tháng khỏi máy chủ?\nBạn đã tải tệp sao lưu – hãy cất tệp đó ở nơi an toàn (Drive công ty). Không hoàn tác được.`)) return;
  try { await E.CLOUD().delMany(o.list.map(l => `${o.col}/${l.id}`)); E.toast(`Đã xóa ${o.list.length} dòng nhật ký cũ (đã có tệp sao lưu).`, 5000); L.old = null; L.key = ''; E.rerender(); }
  catch (e) { E.toast('Không xóa được: ' + (/permission/i.test(e.message) ? 'luật máy chủ chưa cho phép (cần xuất bản luật 6.13) hoặc có dòng chưa đủ 12 tháng.' : e.message), 7000); }
}

export function logsClick(a) {
  const k = a.dataset.act; if (!/^lg/.test(k)) return false;
  if (k === 'lgView') { view(a.dataset.id); return true; }
  if (k === 'lgQuick') {
    const t = E.todayISO(), d = new Date(t + 'T00:00:00');
    if (a.dataset.k === '') { L.from = ''; L.to = ''; }
    else if (a.dataset.k === 'm') { L.from = t.slice(0, 8) + '01'; L.to = t; }
    else { d.setDate(d.getDate() - (+a.dataset.k - 1)); L.from = d.toISOString().slice(0, 10); L.to = t; }
    if (!live()) L.key = ''; renderLogs(); return true;
  }
  if (k === 'lgOld') { oldCheck(); return true; }
  if (k === 'lgOldSave') { oldSave(); return true; }
  if (k === 'lgOldDel') { oldDel(); return true; }
  return false;
}
export function logsChange(t) {
  if (!['lgSrc', 'lgPid', 'lgFrom', 'lgTo'].includes(t.id)) return false;
  if (t.id === 'lgSrc') { L.src = t.value; L.old = null; }
  if (t.id === 'lgPid') { L.pid = t.value; L.old = null; }
  if (t.id === 'lgFrom') L.from = t.value;
  if (t.id === 'lgTo') L.to = t.value;
  L.key = ''; renderLogs(); return true;
}
