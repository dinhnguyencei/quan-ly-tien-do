import { can } from './perms.ts';
import { attPanel } from './ui/attach-panel.js';
import { setHTML, insertHTML } from './ui/html';
import { dataTable } from './ui/table.js';
import { syncCol, idbGet, idbSet } from './data/sync';
// ================================================================ QUẢN LÝ NHÂN SỰ (v5.25) – module PTN LAS-XD 58.042
// Dữ liệu (collection mới, không đụng dữ liệu tiến độ cũ):
//   staff/{maNV}               – hồ sơ: họ tên, chức vụ, trình độ, ngày vào, dự án hiện tại, trạng thái, bằng cấp – chứng chỉ (không kèm số hiệu)
//   staff/{maNV}/private/info  – dữ liệu nhạy cảm: mã hệ thống, năm sinh, số hiệu / nơi cấp từng bằng – chứng chỉ
//   assignments/{id}           – phân công / điều động: maNV, projectId, vai trò, từ ngày, đến ngày, hạng mục
//   auditLogs/{auto}           – nhật ký thay đổi (chỉ thêm)
// Bản máy đơn (không đăng nhập): lưu trong localStorage 'ptn-db'.
let C = null;                       // ngữ cảnh từ main.js
const ST = { exp: new Set(), list: [], priv: {}, asg: [], loaded: false, loading: false, view: 'table', q: '', proj: '', role: '', cert: '', showLeft: false, unsub: [] };
const LS = 'ptn-db';
const today = () => C.todayISO();
const daysTo = d => Math.round((Date.parse(d) - Date.parse(today())) / 864e5);
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const esc = s => C.esc(s ?? '');
const lsGet = () => { try { return JSON.parse(localStorage.getItem(LS) || '{}'); } catch (e) { return {}; } };
const lsSet = db => { try { localStorage.setItem(LS, JSON.stringify(db)); } catch (e) { C.toast('Không lưu được trên trình duyệt: ' + e.message); } };

export function initStaff(ctx) { C = ctx; }
export function staffReset() { ST.unsub.forEach(f => f && f()); ST.unsub = []; ST.loaded = false; ST.list = []; ST.priv = {}; ST.asg = []; }

// ---------------------------------------------------------------- tải / ghi
function load() {
  if (ST.loaded || ST.loading) return;
  if (!C.ONLINE()) { const db = lsGet(); ST.list = Object.values(db.staff || {}); ST.priv = db.private || {}; ST.asg = Object.values(db.assignments || {}); ST.loaded = true; return; }
  ST.loading = true;
  const cl = C.CLOUD();
  ST.unsub.push(syncCol(cl, 'staff', L => { ST.list = L; ST.loaded = true; ST.loading = false; C.rerender('staff'); loadPriv(); }, e => { ST.loading = false; ST.err = e.message; C.rerender('staff'); }, { onChange: ids => { ids.forEach(id => delete ST.priv[id]); loadPriv(); } }));
  ST.unsub.push(syncCol(cl, 'assignments', L => { ST.asg = L; C.rerender('staff'); }, () => { }, { dropDeleted: true }));
}
// 6.1: thông tin riêng lưu bộ đệm trên máy (IndexedDB); chỉ đọc lại người vừa được sửa hoặc chưa có trong bộ đệm
let privLoaded = false;
async function loadPriv() {
  const cl = C.CLOUD(); if (!cl || !can('staff.priv')) return;
  const pk = `${cl.projectId}|${cl.auth?.currentUser?.uid || 'anon'}|staff-private`;
  if (!privLoaded && cl.kind === 'firebase') { privLoaded = true; const c = await idbGet(pk); if (c && Date.now() - (c.at || 0) < 7 * 864e5) for (const [k, v] of Object.entries(c.d || {})) if (!(k in ST.priv)) ST.priv[k] = v; }
  const miss = ST.list.filter(s => !ST.priv[s.id]);
  const got = await Promise.all(miss.map(s => cl.get(`staff/${s.id}/private/info`).catch(() => null)));
  miss.forEach((s, i) => { ST.priv[s.id] = got[i] || {}; });
  if (miss.length) { C.rerender('staff'); if (cl.kind === 'firebase') { const c = (await idbGet(pk)) || {}; idbSet(pk, { at: c.at && Date.now() - c.at < 7 * 864e5 ? c.at : Date.now(), d: { ...(c.d || {}), ...Object.fromEntries(miss.map(s => [s.id, ST.priv[s.id]])) } }); } }
}
async function audit(col, id, before, after) {
  if (!C.ONLINE()) return;
  const me = C.ME() || {};
  try { await C.CLOUD().addLogs([{ uid: me.uid, email: me.email || '', name: me.name || '', col, docId: id, before: JSON.stringify(before ?? null).slice(0, 4000), after: JSON.stringify(after ?? null).slice(0, 4000) }], 'auditLogs'); } catch (e) { }
}
async function saveStaff(s, priv) {
  const me = C.ME() || {}, before = ST.list.find(x => x.id === s.id);
  const doc = { ...s, updatedAt: new Date().toISOString(), updatedBy: me.email || 'local' }; delete doc.id;
  if (!C.ONLINE()) {
    const db = lsGet(); (db.staff ||= {})[s.id] = { id: s.id, ...doc }; if (priv) (db.private ||= {})[s.id] = priv; lsSet(db);
    ST.list = Object.values(db.staff); ST.priv = db.private || {}; return;
  }
  await C.CLOUD().set('staff/' + s.id, doc);
  if (priv) { await C.CLOUD().set(`staff/${s.id}/private/info`, priv); ST.priv[s.id] = priv; }
  audit('staff', s.id, before, doc);
}
async function saveAsg(a) {
  const doc = { ...a }; delete doc.id;
  if (!C.ONLINE()) { const db = lsGet(); (db.assignments ||= {})[a.id] = { id: a.id, ...doc }; lsSet(db); ST.asg = Object.values(db.assignments); return; }
  await C.CLOUD().set('assignments/' + a.id, doc); audit('assignments', a.id, null, doc);
}
async function delAsg(id) {
  if (!C.ONLINE()) { const db = lsGet(); delete (db.assignments || {})[id]; lsSet(db); ST.asg = Object.values(db.assignments || {}); return; }
  const a0 = ST.asg.find(a => a.id === id); if (!a0) return;
  const d = { ...a0, deleted: true, updatedAt: new Date().toISOString(), updatedBy: (C.ME() || {}).email || 'local' }; delete d.id; delete d._ts;
  await C.CLOUD().set('assignments/' + id, d); audit('assignments', id, a0, null);   // 6.1: xóa mềm để máy khác đồng bộ được
}

// ---------------------------------------------------------------- trạng thái chứng chỉ
const CERT_T = () => +(C.settings().certDays || 30); // v5.39: cam khi còn dưới 30 ngày
const nfc = v => typeof v === 'string' ? v.normalize('NFC') : v;
const isCC = c => c.loai ? c.loai === 'cc' : /chứng chỉ|chứng nhận/i.test(nfc(c.ten || ''));
export function certStatus(c) {
  if (!isCC(c)) return 'na';
  if (c.khongThoiHan || !c.ngayHetHan) return 'ok'; // v5.39: để trống ngày hết hạn = không thời hạn
  const d = daysTo(c.ngayHetHan);
  return d < 0 ? 'expired' : d <= CERT_T() ? 'soon' : 'ok';
}
const RANK = { expired: 4, soon: 3, unknown: 2, none: 1, ok: 0, na: -1 };
function personStatus(s) {
  const L = (s.certs || []).filter(isCC); if (!L.length) return 'none';
  return L.map(certStatus).sort((a, b) => RANK[b] - RANK[a])[0];
}
const ST_LB = { ok: ['ok', 'Còn hạn'], soon: ['soon', 'Sắp hết hạn'], expired: ['exp', 'Quá hạn'], unknown: ['unk', 'Chưa rõ hạn'], none: ['unk', 'Chưa có chứng chỉ'], na: ['na', 'Không thời hạn'] };
const badge = st => `<span class="ps-b ps-${ST_LB[st][0]}">${ST_LB[st][1]}</span>`;
// cảnh báo chứng chỉ cho Tổng quan / thông báo (dùng sau ở "Công việc cần xử lý")
export function staffWarnings() {
  const out = [];
  for (const s of ST.list) if (s.trangThai !== 'left') for (const c of s.certs || []) {
    const st = certStatus(c); if (st !== 'expired' && st !== 'soon' && st !== 'unknown') continue;
    out.push({ maNV: s.id, proj: s.duAn || '', due: c.ngayHetHan || '', days: c.ngayHetHan ? daysTo(c.ngayHetHan) : null, level: st === 'expired' ? 'late' : 'soon', text: `${s.hoTen} (${s.id}): ${c.ten} – ${st === 'unknown' ? 'chưa có ngày hết hạn' : st === 'expired' ? 'đã hết hạn ' + C.fmtDate(c.ngayHetHan) : 'hết hạn ' + C.fmtDate(c.ngayHetHan) + ` (còn ${daysTo(c.ngayHetHan)} ngày)`}` });
  }
  return out;
}

// ---------------------------------------------------------------- tên dự án
const projName = pid => { if (!pid) return 'Chưa phân công'; if (String(pid).startsWith('ext:')) return pid.slice(4); const p = C.regList().find(x => x.id === pid); return p ? (p.name || pid).replace(/^Dự án\s*/i, '') : pid; };
const projShort = pid => { if (String(pid || '').startsWith('ext:')) return pid.slice(4); const n = projName(pid); return /quy nhơn/i.test(n) ? 'QN–PLK' : /hoài nhơn/i.test(n) ? 'QN–HN' : /cù mông/i.test(n) ? 'Hầm Cù Mông' : n.slice(0, 22); };
const curAsg = maNV => ST.asg.filter(a => a.maNV === maNV && !a.denNgay).sort((a, b) => (b.tuNgay || '').localeCompare(a.tuNgay || ''))[0];

// ---------------------------------------------------------------- giao diện
export function renderStaff() {
  const host = C.$('#tab-staff'); if (!host) return;
  if (!can('staff.r')) { setHTML(host, '<div class="card"><p class="muted">Bạn chưa được cấp quyền xem Nhân sự (Quản trị cấp ở Cài đặt → Người dùng → Vai trò PTN). Phân quyền chi tiết theo vai trò sẽ có ở giai đoạn Phân quyền.</p></div>'); return; }
  load();
  if (!ST.loaded) { setHTML(host, `<div class="card"><p class="muted">${ST.err ? 'Không đọc được dữ liệu nhân sự: ' + esc(ST.err) : 'Đang tải dữ liệu nhân sự…'}</p></div>`); return; }
  const active = ST.list.filter(s => s.trangThai !== 'left');
  const L = ST.list.filter(s => (ST.showLeft || s.trangThai !== 'left') && (!ST.proj || (ST.proj === '_none' ? !s.duAn || !(C.regList().some(p => p.id === s.duAn) || String(s.duAn).startsWith('ext:')) : s.duAn === ST.proj)) && (!ST.role || (s.chucVu || '') === ST.role)
    && (!ST.cert || personStatus(s) === ST.cert || (ST.cert === 'warn' && ['expired', 'soon', 'unknown', 'none'].includes(personStatus(s))))
    && (!ST.q || `${s.id} ${s.hoTen} ${s.chucVu} ${(s.certs || []).map(c => c.ten).join(' ')}`.toLowerCase().includes(ST.q.toLowerCase())))
    .sort((a, b) => (+a.stt || 999) - (+b.stt || 999) || a.hoTen.localeCompare(b.hoTen, 'vi'));
  const cnt = k => active.filter(s => personStatus(s) === k).length;
  const roles = [...new Set(ST.list.map(s => s.chucVu).filter(Boolean))].sort();
  const projs = C.regList(), places = [...projs.map(p => p.id), ...new Set(ST.list.map(x => x.duAn).filter(v => String(v || '').startsWith('ext:')))];
  setHTML(host, `
  <div class="ps-sum">
    <div class="ps-sb"><div class="ps-sb-h"><b>${active.length}</b><span>nhân sự đang làm việc</span></div><div class="ps-sb-l">${places.map(pid => `<button class="ps-chip ${ST.proj === pid ? 'on' : ''}" data-act="psProjF" data-id="${esc(pid)}"><span>${esc(projShort(pid))}</span><b>${active.filter(s => s.duAn === pid).length}</b></button>`).join('')}<button class="ps-chip ${ST.proj === '_none' ? 'on' : ''}" data-act="psProjF" data-id="_none"><span>Chưa phân công</span><b>${active.filter(s => !places.includes(s.duAn)).length}</b></button></div></div>
    <div class="ps-sb"><div class="ps-sb-h"><b>${active.reduce((a, s) => a + (s.certs || []).filter(isCC).length, 0)}</b><span>chứng chỉ</span></div><div class="ps-sb-l">
      <button class="ps-chip ${cnt('expired') ? 'bad' : ''}" data-act="psCertF" data-id="expired"><span>Người có chứng chỉ quá hạn</span><b>${cnt('expired')}</b></button>
      <button class="ps-chip ${cnt('soon') ? 'warn' : ''}" data-act="psCertF" data-id="soon"><span>Sắp hết hạn (≤ ${CERT_T()} ngày)</span><b>${cnt('soon')}</b></button>
      <button class="ps-chip" data-act="psCertF" data-id="none"><span>Chưa có chứng chỉ</span><b>${cnt('unknown') + cnt('none')}</b></button></div></div>
  </div>
  <div class="filters">
    <input type="search" id="psQ" placeholder="Tìm tên, mã nhân viên, chứng chỉ…" value="${esc(ST.q)}">
    <select id="psProj"><option value="">Tất cả dự án</option>${places.map(pid => `<option value="${esc(pid)}" ${ST.proj === pid ? 'selected' : ''}>${esc(projShort(pid))}</option>`).join('')}<option value="_none" ${ST.proj === '_none' ? 'selected' : ''}>Chưa phân công</option></select>
    <select id="psRole"><option value="">Mọi chức vụ</option>${roles.map(r => `<option ${ST.role === r ? 'selected' : ''}>${esc(r)}</option>`).join('')}</select>
    <select id="psCert"><option value="">Mọi trạng thái chứng chỉ</option><option value="warn" ${ST.cert === 'warn' ? 'selected' : ''}>Cần chú ý (quá hạn, sắp hết hạn)</option>${['ok', 'soon', 'expired', 'none'].map(k => `<option value="${k}" ${ST.cert === k ? 'selected' : ''}>${ST_LB[k][1]}</option>`).join('')}</select>
    <label class="chk sm"><input type="checkbox" id="psLeft" ${ST.showLeft ? 'checked' : ''}> Hiện người đã nghỉ</label>
    <span class="seg"><button class="btn sm ${ST.view === 'table' ? '' : 'ghost'}" data-act="psView" data-k="table">Bảng</button><button class="btn sm ${ST.view === 'cards' ? '' : 'ghost'}" data-act="psView" data-k="cards">Thẻ</button><button class="btn sm ${ST.view === 'board' ? '' : 'ghost'}" data-act="psView" data-k="board" title="Nhân sự × Dự án – kéo thẻ để điều động">⇄ Điều động</button></span>
    <span class="grow"></span>
    <button class="btn sm" data-act="psNew">Thêm nhân sự</button>
    <button class="btn sm ghost" data-act="psImport" title="Nhập từ file seed_nhan_su.json – chạy lại nhiều lần không bị trùng (theo mã NV)">Nhập JSON</button>
    <button class="btn sm ghost" data-act="psXlsx">Xuất Excel</button>
  </div>
  ${ST.view === 'board' ? boardHTML(L, projs) : ST.view === 'cards' ? cardsHTML(L) : tableHTML()}
  <p class="tiny muted">Trạng thái chứng chỉ: xanh còn hạn hoặc không thời hạn · cam còn dưới ${CERT_T()} ngày · đỏ quá hạn. Để trống ngày hết hạn nghĩa là không thời hạn. Năm sinh, mã hệ thống và số hiệu chứng chỉ chỉ Quản trị xem được.</p>`);
  if (ST.view !== 'board' && ST.view !== 'cards') staffTable().render(C.$('#psTbl'), L);
}
const certItem = c => { const st = certStatus(c); return `<div class="ps-c"><span class="ps-dot ps-${ST_LB[st][0]}"></span>${esc(c.ten)} · ${c.ngayHetHan ? `<span class="ps-due ps-t-${ST_LB[st][0]}">hết hạn ${C.fmtDate(c.ngayHetHan)}</span>` : '<span class="muted">không thời hạn</span>'}</div>`; };
const shortName = t => { t = (t || '').replace(/^(chứng chỉ|chứng nhận)\s*/i, ''); return t.length > 26 ? t.slice(0, 25) + '…' : t; };
// v5.39: cột chứng chỉ thu gọn – "n chứng chỉ" + 1–2 thẻ nhỏ (ưu tiên chứng chỉ quá hạn / sắp hết hạn), bấm để mở rộng
function certLine(s) {
  const L = (s.certs || []).filter(isCC).sort((a, b) => RANK[certStatus(b)] - RANK[certStatus(a)]);
  if (!L.length) return '<span class="muted small">Chưa có chứng chỉ</span>';
  const open = ST.exp?.has(s.id);
  return `<button type="button" class="ps-cc" data-act="psExp" data-id="${esc(s.id)}" aria-expanded="${open}"><b>${L.length} chứng chỉ</b> ${L.slice(0, 2).map(c => `<span class="ps-tag ps-${ST_LB[certStatus(c)][0]}" title="${esc(c.ten)}${c.ngayHetHan ? ' – hết hạn ' + C.fmtDate(c.ngayHetHan) : ' – không thời hạn'}">${esc(shortName(c.ten))}</span>`).join('')}${L.length > 2 ? `<span class="ps-more">+${L.length - 2}</span>` : ''}<span class="ps-car">${open ? '▴' : '▾'}</span></button>${open ? `<div class="ps-exp-l">${L.map(certItem).join('')}</div>` : ''}`;
}
// v5.40: nơi làm việc hiện tại + thời gian điều động (từ ngày – đến ngày dự kiến)
function asgCell(s) { return `<b class="ps-where">${esc(projShort(s.duAn) || 'Chưa phân công')}</b>`; }
// cột "Điều động": đã điều đi → dự án và ngày điều động; chưa điều động → để trống (bấm vào ô để điều động)
function moveCell(s) {
  const a0 = s.duAn ? curAsg(s.id) : null, a = a0?.tuNgay ? a0 : null, dk = a?.denNgayDuKien, n = dk ? daysTo(dk) : null, ed = can('staff.w') && s.trangThai !== 'left';
  const info = a ? `<b>${esc(projShort(a.projectId || s.duAn))}</b><div class="ps-dd">từ ${C.fmtDate(a.tuNgay) || '…'}${dk ? ` đến ${C.fmtDate(dk)}` : ''}${n != null && n < 0 ? ` <b class="tk-late">(quá ${-n} ngày)</b>` : n != null && n <= 15 ? ` <b class="ps-t-soon">(còn ${n} ngày)</b>` : ''}</div>` : '';
  return ed ? `<button type="button" class="ps-mv ${a ? '' : 'empty'}" data-act="psMove" data-id="${esc(s.id)}" title="Bấm để điều động ${esc(s.hoTen)}">${info}</button>` : info;
}
// 6.8: bảng nhân sự dùng bảng chung (sắp xếp, chọn cột, phân trang, Excel phần đang lọc); bộ lọc / tìm ở trên giữ nguyên
let ST_TBL = null;
function tableHTML() { return '<div id="psTbl"></div>'; }
function staffTable() {
  return ST_TBL ||= dataTable({
    id: 'staff', exportName: 'nhan-su-dang-loc', sheet: 'Nhan su', toXLSX: C.toXLSX, download: C.download, pageSize: 100,
    empty: 'Không có nhân sự phù hợp.', rowAttr: s => s.trangThai === 'left' ? 'class="ps-left"' : '',
    columns: [
      { key: 'stt', label: '#', get: s => +s.stt || '', filter: false, num: true, xw: 6 },
      { key: 'id', label: 'Mã nhân viên', get: s => s.id, filter: false, html: s => `<a href="#" data-act="psOpen" data-id="${esc(s.id)}"><b>${esc(s.id)}</b></a>`, xw: 12 },
      { key: 'ten', label: 'Họ và tên', get: s => s.hoTen, filter: false, xw: 28,
        html: s => `<a href="#" data-act="psOpen" data-id="${esc(s.id)}">${esc(s.hoTen)}</a>${(s.canCheck || []).length ? ' <span title="' + esc(s.canCheck.join('\n')) + '">⚑</span>' : ''}` },
      { key: 'cv', label: 'Chức vụ', get: s => s.chucVu || '', filter: false, xw: 20 },
      { key: 'noi', label: 'Nơi làm việc', get: s => projShort(s.duAn) || 'Chưa phân công', filter: false, html: s => asgCell(s), xw: 20 },
      { key: 'dd', label: 'Điều động', get: () => '', filter: false, sort: false, export: false, html: s => moveCell(s) },
      { key: 'vao', label: 'Ngày vào', get: s => C.fmtDate(s.ngayVao) || '', sortVal: s => s.ngayVao || '', filter: false, nowrap: true, xw: 12 },
      { key: 'cc', label: 'Chứng chỉ', get: s => (s.certs || []).length, filter: false, html: s => certLine(s), xw: 10 },
      { key: 'tt', label: 'Trạng thái', get: s => s.trangThai === 'left' ? 'Đã nghỉ' : ST_LB[personStatus(s)]?.[1] || '', filter: false,
        html: s => s.trangThai === 'left' ? '<span class="ps-b ps-unk">Đã nghỉ</span>' : badge(personStatus(s)), xw: 14 },
    ],
  });
}
const initials = n => (n || '?').trim().split(/\s+/).slice(-2).map(w => w[0]).join('').toUpperCase();
const card = (s, drag) => { const st = personStatus(s), n = (s.certs || []).filter(isCC).length; return `<div class="ps-card ${s.trangThai === 'left' ? 'ps-left' : ''} ps-st-${ST_LB[st][0]}" ${drag ? `draggable="true" data-drag="${esc(s.id)}"` : ''} data-act="psOpen" data-id="${esc(s.id)}">
  <div class="ps-av">${esc(initials(s.hoTen))}</div><div class="ps-cb"><b>${esc(s.hoTen)}</b><span>${esc(s.chucVu)} · ${esc(s.id)}</span>
  <span class="ps-proj">${esc(projShort(s.duAn) || 'Chưa phân công')}</span>
  <span class="ps-meta">${n ? n + ' chứng chỉ' : 'Chưa có chứng chỉ'} ${s.trangThai === 'left' ? '<span class="ps-b ps-unk">Đã nghỉ</span>' : badge(st)}</span></div></div>`; };
function cardsHTML(L) { return `<div class="ps-cards">${L.map(s => card(s, false)).join('') || '<p class="muted">Không có nhân sự phù hợp.</p>'}</div>`; }
function boardHTML(L, projs) {
  const cols = [...projs.map(p => [p.id, projShort(p.id)]), ...[...new Set(ST.list.map(x => x.duAn).filter(v => String(v || '').startsWith('ext:')))].map(v => [v, v.slice(4)]), ['', 'Chưa phân công']];
  return `<p class="small muted">Kéo thẻ sang cột dự án khác để điều động (ghi lịch sử phân công, hoàn tác được trong 10 giây). Trên điện thoại: mở hồ sơ → "Điều động".</p>
  <div class="ps-board">${cols.map(([pid, n]) => { const M = L.filter(s => (s.duAn || '') === pid && s.trangThai !== 'left'); return `<div class="ps-col" data-drop="${esc(pid)}"><h4>${esc(n)} <span class="muted">(${M.length})</span></h4>${M.map(s => card(s, true)).join('')}</div>`; }).join('')}</div>`;
}

// ---------------------------------------------------------------- hồ sơ (xem / sửa)
function openProfile(id, isNew = false) {
  const s0 = isNew ? { id: '', hoTen: '', chucVu: 'Thí nghiệm viên', duAn: '', ngayVao: today(), certs: [], trangThai: 'active' } : ST.list.find(x => x.id === id);
  if (!s0) return;
  const s = JSON.parse(JSON.stringify(s0)), pv = { ...(ST.priv[s.id] || {}) }, ed = can('staff.w');
  pv.certNo ||= {};
  const dlg = C.$('#dlgHelp');
  const hist = ST.asg.filter(a => a.maNV === s.id).sort((a, b) => (b.tuNgay || '').localeCompare(a.tuNgay || ''));
  const certRow = (c, i) => `<tr data-ci="${i}"><td><input data-cf="ten" value="${esc(c.ten)}" style="width:230px"></td><td><input data-cf="maHieu" value="${esc(pv.certNo[c.id] || '')}" style="width:190px"></td><td><select data-cf="loai"><option value="bang" ${!isCC(c) ? 'selected' : ''}>Bằng cấp</option><option value="cc" ${isCC(c) ? 'selected' : ''}>Chứng chỉ</option></select></td><td><input type="date" data-cf="ngayCap" value="${esc(c.ngayCap || '')}"></td><td><input type="date" data-cf="ngayHetHan" value="${esc(c.ngayHetHan || '')}" title="Để trống nếu không thời hạn"></td><td>${badge(certStatus(c))}</td><td><button class="btn xs ghost danger" data-crm="${i}">✕</button></td></tr>`;
  const draw = () => {
    setHTML(dlg, `<div class="dlg-h"><h3>${isNew ? 'Thêm nhân sự' : esc(s.hoTen) + ' – ' + esc(s.id)}</h3><button class="btn ghost sm" data-close>✕</button></div>
    <div class="imp-prev ps-prof">
      ${(s.canCheck || []).length ? `<div class="imp-warn"><b>⚑ Cần kiểm tra:</b><ul>${s.canCheck.map(x => `<li>${esc(x)}</li>`).join('')}</ul><label class="chk sm"><input type="checkbox" id="pfClr"> Đã kiểm tra xong – bỏ cờ</label></div>` : ''}
      <div class="pf-grid">
        <label>Mã nhân viên<input id="pfId" value="${esc(s.id)}" ${isNew ? '' : 'disabled'} placeholder="HL-xxx"></label>
        <label>Họ và tên<input id="pfTen" value="${esc(s.hoTen)}"></label>
        <label>Chức vụ<input id="pfCv" value="${esc(s.chucVu)}" list="pfCvL"><datalist id="pfCvL">${[...new Set(['Trưởng phòng thí nghiệm', 'Phó phòng thí nghiệm', 'Trưởng trạm TNHT', 'Thí nghiệm viên', 'Học việc', ...ST.list.map(x => x.chucVu)])].map(x => `<option value="${esc(x)}">`).join('')}</datalist></label>
        <label>Mã hệ thống<input id="pfHt" value="${esc(pv.maHeThong || '')}"></label>
        <label>Ngày sinh<input type="date" id="pfNs" value="${esc(pv.namSinh || '')}"></label>
        <label>Ngày vào hệ thống<input type="date" id="pfNv" value="${esc(s.ngayVao || '')}"></label>
        <label>Điện thoại<input id="pfDt" value="${esc(s.dienThoai || '')}"></label>
        <label>Email<input id="pfEm" value="${esc(s.email || '')}"></label>
      </div>
      <label class="full">Ghi chú<input id="pfGc" value="${esc(s.ghiChu || '')}"></label>
      <h4>Bằng cấp – chứng chỉ</h4>
      <div class="tbl-wrap"><table class="grid compact"><thead><tr><th>Tên</th><th>Số hiệu / nơi cấp</th><th>Loại</th><th>Ngày cấp</th><th>Ngày hết hạn <span class="muted small">(trống = không thời hạn)</span></th><th>Trạng thái</th><th></th></tr></thead><tbody id="pfCerts">${s.certs.map(certRow).join('')}</tbody></table></div>
      <div class="btns"><button class="btn sm ghost" id="pfAddC">＋ Thêm bằng cấp / chứng chỉ</button></div>
      <h4>Điều động – phân công</h4>
      <div class="pf-grid"><label>Điều động đến dự án${destHTML('pfTo', s.duAn)}</label>
      <label>Vai trò tại dự án<input id="pfVt" value="${esc(curAsg(s.id)?.vaiTro || s.chucVu || '')}"></label>
      <label>Từ ngày<input type="date" id="pfTu" value="${esc(curAsg(s.id)?.tuNgay || today())}"></label>
      <label>Đến ngày (dự kiến)<input type="date" id="pfDen" value="${esc(curAsg(s.id)?.denNgayDuKien || '')}" title="Để trống nếu chưa xác định"></label>
      <label style="grid-column:1/-1">Hạng mục phụ trách<input id="pfHm" value="${esc(curAsg(s.id)?.hangMuc || '')}" placeholder="Ví dụ: Cầu Sông Ba, Hầm An Khê, đường Km48–Km52"></label></div>
      ${isNew ? '<p class="small muted">Điều động được ghi cùng lúc khi bấm Lưu.</p>' : `<div class="btns"><button class="btn sm" id="pfMove">Ghi điều động / cập nhật phân công</button></div>`}
      <table class="grid compact"><thead><tr><th>Dự án</th><th>Vai trò</th><th>Hạng mục</th><th>Từ ngày</th><th>Đến ngày dự kiến</th><th>Kết thúc thực tế</th></tr></thead><tbody>${hist.map(a => `<tr><td>${esc(projShort(a.projectId))}</td><td>${esc(a.vaiTro)}</td><td>${esc(a.hangMuc || '')}</td><td>${C.fmtDate(a.tuNgay) || '–'}</td><td>${a.denNgayDuKien ? C.fmtDate(a.denNgayDuKien) : '–'}</td><td>${a.denNgay ? C.fmtDate(a.denNgay) : '<b>đang làm</b>'}</td></tr>`).join('') || '<tr><td colspan="6" class="muted">Chưa có lịch sử phân công.</td></tr>'}</tbody></table>
      ${isNew || !can('staff.priv') ? '' : attPanel({ pid: 'ptn', projectName: 'Phòng thí nghiệm', kind: 'staff', ref: s.id, itemName: s.hoTen }, can('staff.priv'), 'Bằng cấp, chứng chỉ (bản chụp)')}
      <div class="btns">${ed ? `<button class="btn ok" id="pfSave">💾 Lưu</button>${isNew ? '' : `<button class="btn ghost" id="pfLeft">${s.trangThai === 'left' ? '↺ Làm việc trở lại' : 'Đánh dấu đã nghỉ việc'}</button>`}` : ''}</div>
    </div>`);
    dlg.querySelector('[data-close]').onclick = () => dlg.close();
    const asgForm = () => ({ vaiTro: C.$('#pfVt').value.trim(), tuNgay: C.$('#pfTu').value || today(), denNgayDuKien: C.$('#pfDen').value || '', hangMuc: C.$('#pfHm').value.trim() });
    const certsFromForm = () => { C.$$('#pfCerts tr').forEach(tr => { const c = s.certs[+tr.dataset.ci]; tr.querySelectorAll('[data-cf]').forEach(el => { const f = el.dataset.cf; if (f === 'maHieu') pv.certNo[c.id] = el.value.trim(); else c[f] = el.value.trim() || null; }); c.khongThoiHan = !c.ngayHetHan; }); };
    const head = () => { s.hoTen = C.$('#pfTen').value.trim(); s.chucVu = C.$('#pfCv').value.trim(); s.ngayVao = C.$('#pfNv').value; s.dienThoai = C.$('#pfDt').value.trim(); s.email = C.$('#pfEm').value.trim(); s.ghiChu = C.$('#pfGc').value.trim(); pv.maHeThong = C.$('#pfHt').value.trim(); pv.namSinh = C.$('#pfNs').value; if (isNew) s.id = C.$('#pfId').value.trim().toUpperCase(); };
    C.$('#pfAddC').onclick = () => { head(); certsFromForm(); s.certs.push({ id: uid(), ten: '', loai: 'cc', ngayCap: null, ngayHetHan: null, khongThoiHan: false }); draw(); };
    C.$$('[data-crm]').forEach(b => b.onclick = () => { head(); certsFromForm(); const c = s.certs.splice(+b.dataset.crm, 1)[0]; delete pv.certNo[c.id]; draw(); });
    const save = C.$('#pfSave'); if (save) save.onclick = async () => {
      head(); certsFromForm();
      if (!s.id || !/^[A-Z0-9][A-Z0-9\-_.]*$/.test(s.id)) { C.toast('Mã nhân viên chỉ gồm chữ, số, dấu - (VD HL-146).'); return; }
      if (isNew && ST.list.some(x => x.id === s.id)) { C.toast('Mã nhân viên đã có.'); return; }
      if (!s.hoTen) { C.toast('Nhập họ và tên.'); return; }
      if (C.$('#pfClr')?.checked) s.canCheck = [];
      s.certs = s.certs.filter(c => c.ten);
      try { const to = C.$('#pfTo') ? destOf(C.$('#pfTo')) : '', o = asgForm(); await saveStaff(s, pv); if (isNew && to) { ST.list.some(x => x.id === s.id) || ST.list.push({ ...s }); await moveStaff(s.id, to, o, true); } C.toast('Đã lưu hồ sơ ' + s.hoTen); dlg.close(); C.rerender('staff'); } catch (e) { C.toast('Không lưu được: ' + e.message, 5000); }
    };
    const lf = C.$('#pfLeft'); if (lf) lf.onclick = async () => { if (s.trangThai !== 'left' && !confirm(`Đánh dấu ${s.hoTen} đã nghỉ việc? (Hồ sơ vẫn được giữ, không xóa.)`)) return; head(); certsFromForm(); s.trangThai = s.trangThai === 'left' ? 'active' : 'left'; s.ngayNghi = s.trangThai === 'left' ? today() : null; await saveStaff(s, pv); if (s.trangThai === 'left') { const a = curAsg(s.id); if (a) await saveAsg({ ...a, denNgay: today() }); } dlg.close(); C.rerender('staff'); };
    const mv = C.$('#pfMove'); if (mv) mv.onclick = async () => { head(); certsFromForm(); await moveStaff(s.id, destOf(C.$('#pfTo')), asgForm()); dlg.close(); };
  };
  draw(); dlg.showModal();
}

// ---------------------------------------------------------------- hộp điều động nhanh (từ bảng nhân sự)
// v5.42: nơi điều động – chọn dự án có sẵn hoặc gõ tên dự án mới (lưu dạng 'ext:<tên>', không cần tạo dự án trong ứng dụng)
const NONE_TXT = 'Chưa phân công / phòng thí nghiệm chính';
const destOpts = () => [...new Set([...C.regList().map(p => projShort(p.id)), ...ST.list.map(x => x.duAn).filter(v => String(v || '').startsWith('ext:')).map(v => v.slice(4)), ...ST.asg.map(a => a.projectId).filter(v => String(v || '').startsWith('ext:')).map(v => v.slice(4)), NONE_TXT])];
const destHTML = (id, cur) => `<input id="${id}" list="${id}L" value="" data-cur="${esc(cur || '')}" placeholder="${esc(cur ? 'Đang ở ' + projShort(cur) + ' – chọn hoặc gõ dự án mới' : 'Chọn dự án có sẵn hoặc gõ tên dự án mới')}" autocomplete="off"><datalist id="${id}L">${destOpts().map(n => `<option value="${esc(n)}">`).join('')}</datalist>`;
function destOf(el) {
  const t = (el?.value || '').trim(); if (!t) return el?.dataset.cur || ''; if (t === NONE_TXT || /^chưa phân công/i.test(t)) return '';
  const k = t.toLowerCase(), p = C.regList().find(x => projShort(x.id).toLowerCase() === k || projName(x.id).toLowerCase() === k || (x.name || '').toLowerCase() === k || x.id.toLowerCase() === k);
  return p ? p.id : 'ext:' + t.replace(/\s+/g, ' ');
}
function quickMove(id, preset) {
  const s = ST.list.find(x => x.id === id); if (!s) return;
  const a = curAsg(id) || {}, dlg = C.$('#dlgHelp');
  setHTML(dlg, `<div class="dlg-h"><h3>Điều động – ${esc(s.hoTen)} (${esc(s.id)})</h3><button class="btn ghost sm" data-close>✕</button></div>
  <div class="imp-prev"><p class="small">Đang ở: <b>${esc(projShort(s.duAn) || 'Chưa phân công')}</b>${a.tuNgay ? ` từ ${C.fmtDate(a.tuNgay)}` : ''}${a.denNgayDuKien ? ` đến ${C.fmtDate(a.denNgayDuKien)} (dự kiến)` : ''}</p>
  <div class="pf-grid"><label>Điều động đến dự án${destHTML('qmTo', preset && preset !== '_none' ? preset : s.duAn)}</label>
  <label>Vai trò tại dự án<input id="qmVt" value="${esc(a.vaiTro || s.chucVu || '')}"></label>
  <label>Từ ngày<input type="date" id="qmTu" value="${esc(today())}"></label><label>Đến ngày (dự kiến)<input type="date" id="qmDen" value=""></label>
  <label style="grid-column:1/-1">Hạng mục phụ trách<input id="qmHm" value="${esc(a.hangMuc || '')}"></label></div>
  <div class="btns"><button class="btn ok" id="qmGo">Ghi điều động</button></div></div>`);
  dlg.querySelector('[data-close]').onclick = () => dlg.close();
  C.$('#qmTo').oninput = C.$('#qmTo').onchange = e => { if (destOf(e.target) === (s.duAn || '')) { C.$('#qmTu').value = a.tuNgay || today(); C.$('#qmDen').value = a.denNgayDuKien || ''; } else { C.$('#qmTu').value = today(); C.$('#qmDen').value = ''; } };
  if (preset && preset !== '_none') C.$('#qmTo').value = projShort(preset);
  C.$('#qmTo').dispatchEvent(new Event('change'));
  C.$('#qmGo').onclick = async () => {
    const tu = C.$('#qmTu').value || today(), den = C.$('#qmDen').value;
    if (den && den < tu) { C.toast('Đến ngày phải sau từ ngày.'); return; }
    dlg.close(); await moveStaff(id, destOf(C.$('#qmTo')), { vaiTro: C.$('#qmVt').value.trim(), tuNgay: tu, denNgayDuKien: den, hangMuc: C.$('#qmHm').value.trim() });
  };
  dlg.showModal();
}
// ---------------------------------------------------------------- điều động (kéo – thả / hồ sơ) + hoàn tác 10 giây
async function moveStaff(maNV, pid, o = {}, quiet = false) {
  const s = ST.list.find(x => x.id === maNV); if (!s) return;
  if (!can('staff.w')) { C.toast('Bạn không có quyền điều động.'); return; }
  const old = curAsg(maNV), from = s.duAn || '', day = o.tuNgay || today();
  const same = from === pid;
  const na = { id: uid(), maNV, projectId: pid, vaiTro: o.vaiTro || old?.vaiTro || s.chucVu || '', hangMuc: o.hangMuc ?? old?.hangMuc ?? '', tuNgay: day, denNgay: '', denNgayDuKien: o.denNgayDuKien ?? '', by: (C.ME() || {}).email || 'local', at: new Date().toISOString() };
  if (same && old) { // cùng dự án: chỉ cập nhật vai trò, hạng mục, thời gian của lần điều động đang hiệu lực
    try { await saveAsg({ ...old, vaiTro: na.vaiTro, hangMuc: na.hangMuc, tuNgay: o.tuNgay || old.tuNgay, denNgayDuKien: na.denNgayDuKien }); } catch (e) { C.toast('Không cập nhật được: ' + e.message, 5000); return; }
    C.rerender('staff'); if (!quiet) C.toast('Đã cập nhật phân công ' + s.hoTen); return;
  }
  try {
    if (old) await saveAsg({ ...old, denNgay: day });
    if (pid) await saveAsg(na);
    await saveStaff({ ...s, duAn: pid });
  } catch (e) { C.toast('Không điều động được: ' + e.message, 5000); return; }
  C.rerender('staff'); if (quiet) return;
  C.toastUndo(same ? `Đã cập nhật phân công ${s.hoTen}` : `Đã điều động ${s.hoTen}: ${projShort(from)} → ${projShort(pid)}`, async () => {
    if (pid) await delAsg(na.id);
    if (old) await saveAsg({ ...old, denNgay: '' });
    await saveStaff({ ...ST.list.find(x => x.id === maNV), duAn: from });
    C.rerender('staff'); C.toast('Đã hoàn tác điều động');
  });
}

// ---------------------------------------------------------------- nhập seed JSON (chạy lại không trùng – theo maNV)
function mapProject(code) {
  const L = C.regList(), by = re => L.find(p => re.test(p.name || '') || re.test(p.id));
  const c = String(code || '').toUpperCase();
  if (c === 'QN-PLK' || c === 'MAIN') return (L.find(p => p.id === 'main') || by(/quy nhơn|pleiku/i))?.id || '';
  if (/CU-MONG|CÙ MÔNG/i.test(c)) return (L.find(p => p.id === 'ham-cu-mong') || by(/cù mông/i))?.id || '';
  if (c === 'QN-HN') return by(/hoài nhơn/i)?.id || '';
  return L.find(p => p.id === code)?.id || '';
}
function importDialog() {
  const inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.json';
  inp.onchange = async () => {
    const f = inp.files[0]; if (!f) return;
    let arr; try { arr = JSON.parse((await f.text()).normalize('NFC')); } catch (e) { C.toast('File không phải JSON hợp lệ.'); return; }
    if (!Array.isArray(arr) || !arr.every(x => x && x.maNV && x.hoTen)) { C.toast('Không đúng mẫu seed_nhan_su.json (cần mảng có maNV, hoTen).', 5000); return; }
    const codes = [...new Set(arr.map(x => x.duAnHienTai || ''))];
    const map = Object.fromEntries(codes.map(c => [c, mapProject(c)]));
    // dò dữ liệu bất thường: trùng số hiệu chứng chỉ, chứng chỉ thiếu số / ngày
    const byNo = {}; for (const x of arr) for (const c of x.bangCapChungChi || []) if (c.maHieu && /chứng chỉ|chứng nhận/i.test(c.ten)) (byNo[c.maHieu.split(',')[0].trim()] ||= []).push(x.maNV);
    const flags = {}; for (const [no, L] of Object.entries(byNo)) if (L.length > 1) for (const m of L) (flags[m] ||= []).push(`Số chứng chỉ ${no} trùng với ${L.filter(z => z !== m).join(', ')}`);
    for (const x of arr) for (const c of x.bangCapChungChi || []) if (/chứng chỉ/i.test(c.ten) && !c.khongThoiHan && !c.ngayHetHan) (flags[x.maNV] ||= []).push(`${c.ten.replace(/\.$/, '')}: chưa có số hiệu / ngày cấp / ngày hết hạn`);
    const exist = new Set(ST.list.map(s => s.id));
    const dlg = C.$('#dlgHelp');
    setHTML(dlg, `<div class="dlg-h"><h3>📥 Nhập nhân sự – ${esc(f.name)}</h3><button class="btn ghost sm" data-close>✕</button></div><div class="imp-prev">
      <p><b>${arr.length}</b> nhân sự (${arr.filter(x => exist.has(x.maNV)).length} đã có → cập nhật, ${arr.filter(x => !exist.has(x.maNV)).length} mới) · <b>${arr.reduce((a, x) => a + (x.bangCapChungChi || []).length, 0)}</b> bằng cấp – chứng chỉ. Chạy lại nhiều lần không sinh trùng; ô để trống trong file không xóa dữ liệu đã có.</p>
      <h4>Ánh xạ dự án</h4><table class="grid compact"><thead><tr><th>Mã trong file</th><th>Số người</th><th>Dự án trong ứng dụng</th></tr></thead><tbody>${codes.map(c => `<tr><td><b>${esc(c || '(trống)')}</b></td><td class="c">${arr.filter(x => (x.duAnHienTai || '') === c).length}</td><td><select data-map="${esc(c)}"><option value="">– Chưa phân công –</option>${C.regList().map(p => `<option value="${esc(p.id)}" ${map[c] === p.id ? 'selected' : ''}>${esc(projName(p.id))}</option>`).join('')}</select>${map[c] ? '' : ' <span class="late small">chưa khớp – chọn tay</span>'}</td></tr>`).join('')}</tbody></table>
      ${Object.keys(flags).length ? `<div class="imp-warn"><b>⚑ ${Object.keys(flags).length} nhân sự sẽ được gắn cờ "cần kiểm tra":</b><ul>${Object.entries(flags).map(([m, L]) => `<li>${esc(m)} ${esc(arr.find(x => x.maNV === m).hoTen)}: ${esc(L.join('; '))}</li>`).join('')}</ul></div>` : ''}
      <div class="btns"><button class="btn ok" id="impGo">✔ Nhập ${arr.length} nhân sự</button><span class="small muted">Nên bấm "Sao lưu TẤT CẢ" ở Cài đặt → Dữ liệu trước khi nhập lần đầu.</span></div></div>`);
    dlg.querySelector('[data-close]').onclick = () => dlg.close();
    C.$('#impGo').onclick = async () => {
      C.$$('[data-map]').forEach(el => { map[el.dataset.map] = el.value; });
      C.$('#impGo').disabled = true; C.$('#impGo').textContent = 'Đang ghi…';
      let n = 0;
      try {
        for (const x of arr) {
          const cur = ST.list.find(s => s.id === x.maNV), pv0 = { ...(ST.priv[x.maNV] || {}) }; pv0.certNo = { ...(pv0.certNo || {}) };
          const lines = String(x.chucVu || '').split('\n').map(z => z.replace(/^\s*-\s*/, '').trim()).filter(Boolean);
          const certs = [...(cur?.certs || [])];
          for (const c of x.bangCapChungChi || []) {
            const k = (c.ten || '').trim().toLowerCase() + '|' + (c.ngayCap || '');
            let e = certs.find(z => (z.ten || '').trim().toLowerCase() + '|' + (z.ngayCap || '') === k);
            if (!e) { e = { id: uid() }; certs.push(e); }
            Object.assign(e, { ten: (c.ten || '').trim().replace(/;$/, ''), loai: /chứng chỉ|chứng nhận/i.test(c.ten) ? 'cc' : 'bang', ngayCap: c.ngayCap || e.ngayCap || null, ngayHetHan: c.ngayHetHan || e.ngayHetHan || null, khongThoiHan: !!c.khongThoiHan });
            if (c.maHieu) pv0.certNo[e.id] = c.maHieu;
          }
          const pid = map[x.duAnHienTai || ''] ?? '';
          const s = { ...(cur || {}), id: x.maNV, stt: x.stt ?? cur?.stt, hoTen: x.hoTen || cur?.hoTen, chucVu: lines[0] || cur?.chucVu || '', ghiChu: cur?.ghiChu || lines.slice(1).join('; '), ngayVao: x.ngayVao || cur?.ngayVao || '', duAn: cur?.duAn ?? pid, trangThai: cur?.trangThai || 'active', certs, canCheck: [...new Set([...(cur?.canCheck || []), ...(flags[x.maNV] || [])])] };
          if (x.maHeThong) pv0.maHeThong = x.maHeThong; if (x.namSinh) pv0.namSinh = x.namSinh;
          await saveStaff(s, pv0);
          if (!cur && pid && !ST.asg.some(a => a.maNV === x.maNV)) await saveAsg({ id: uid(), maNV: x.maNV, projectId: pid, vaiTro: lines[0] || '', hangMuc: lines.slice(1).join('; '), tuNgay: '', denNgay: '', by: 'nhập dữ liệu ban đầu', at: new Date().toISOString() });
          n++;
        }
        dlg.close(); C.toast(`Đã nhập ${n} nhân sự`, 4000); C.rerender('staff');
      } catch (e) { C.toast(`Dừng ở người thứ ${n + 1}: ${e.message}`, 6000); C.$('#impGo').disabled = false; C.$('#impGo').textContent = 'Thử lại'; }
    };
    dlg.showModal();
  };
  inp.click();
}

// ---------------------------------------------------------------- Excel (mỗi bằng cấp / chứng chỉ 1 dòng, như file gốc)
function exportXlsx() {
  const rows = [['DANH SÁCH NHÂN SỰ – PHÒNG THÍ NGHIỆM LAS-XD 58.042'], [`Ngày xuất ${C.fmtDate(today())}`], [], ['STT', 'Mã NV', 'Mã hệ thống', 'Họ và tên', 'Chức vụ', 'Ngày sinh', 'Ngày vào hệ thống', 'Dự án hiện tại', 'Bằng cấp / chứng chỉ', 'Số hiệu / nơi cấp', 'Ngày cấp', 'Ngày hết hạn', 'Trạng thái']];
  const L = [...ST.list].sort((a, b) => (+a.stt || 999) - (+b.stt || 999));
  L.forEach((s, i) => { const pv = ST.priv[s.id] || {}, cs = s.certs?.length ? s.certs : [{}];
    cs.forEach((c, j) => rows.push(j ? ['', '', '', '', '', '', '', '', c.ten || '', pv.certNo?.[c.id] || '', C.fmtDate(c.ngayCap), c.khongThoiHan ? 'Không thời hạn' : C.fmtDate(c.ngayHetHan), ST_LB[certStatus(c)]?.[1] || '']
      : [s.stt || i + 1, s.id, pv.maHeThong || '', s.hoTen, s.chucVu, C.fmtDate(pv.namSinh), C.fmtDate(s.ngayVao), projShort(s.duAn), c.ten || '', pv.certNo?.[c.id] || '', C.fmtDate(c.ngayCap), c.khongThoiHan ? 'Không thời hạn' : C.fmtDate(c.ngayHetHan), s.trangThai === 'left' ? 'Đã nghỉ' : ST_LB[certStatus(c)]?.[1] || ''])); });
  C.download(`nhan-su_${today().replace(/-/g, '')}.xlsx`, C.toXLSX([{ name: 'Nhan su', rows, widths: [5, 11, 12, 22, 26, 11, 12, 14, 40, 36, 11, 13, 14] }]));
}

// ---------------------------------------------------------------- sự kiện
export function staffClick(a, e) {
  switch (a.dataset.act) {
    case 'psExp': ST.exp.has(a.dataset.id) ? ST.exp.delete(a.dataset.id) : ST.exp.add(a.dataset.id); C.rerender('staff'); return true;
    case 'psView': ST.view = a.dataset.k; C.rerender('staff'); return true;
    case 'psProjF': ST.proj = ST.proj === a.dataset.id ? '' : a.dataset.id; C.rerender('staff'); return true;
    case 'psCertF': ST.cert = ST.cert === a.dataset.id ? '' : a.dataset.id; C.rerender('staff'); return true;
    case 'psMove': quickMove(a.dataset.id); return true;
    case 'psOpen': if (e?.target?.closest('[data-drag]') && ST.dragging) return true; openProfile(a.dataset.id); return true;
    case 'psNew': if (!can('staff.w')) return true; openProfile('', true); return true;
    case 'psImport': if (!can('staff.w')) return true; importDialog(); return true;
    case 'psXlsx': exportXlsx(); return true;
  }
  return false;
}
export function staffInput(t) {
  if (t.id === 'psQ') { ST.q = t.value; const p = t.selectionStart; C.rerender('staff'); const n = C.$('#psQ'); if (n) { n.focus(); n.setSelectionRange(p, p); } return true; }
  return false;
}
export function staffChange(t) {
  if (t.dataset?.psto) { const v = t.value; t.value = ''; if (v) quickMove(t.dataset.psto, v); return true; }
  const m = { psProj: 'proj', psRole: 'role', psCert: 'cert' }[t.id];
  if (m) { ST[m] = t.value; C.rerender('staff'); return true; }
  if (t.id === 'psLeft') { ST.showLeft = t.checked; C.rerender('staff'); return true; }
  return false;
}
// kéo – thả thẻ giữa các cột dự án
export function staffBindDrag() {
  document.addEventListener('dragstart', e => { const c = e.target.closest?.('[data-drag]'); if (!c) return; ST.dragging = c.dataset.drag; e.dataTransfer.setData('text/plain', c.dataset.drag); e.dataTransfer.effectAllowed = 'move'; c.classList.add('ps-dragging'); });
  document.addEventListener('dragend', e => { e.target.closest?.('[data-drag]')?.classList.remove('ps-dragging'); setTimeout(() => { ST.dragging = null; }, 50); C.$$('.ps-col.over').forEach(x => x.classList.remove('over')); });
  document.addEventListener('dragover', e => { const col = e.target.closest?.('[data-drop]'); if (!col || !ST.dragging) return; e.preventDefault(); C.$$('.ps-col.over').forEach(x => x !== col && x.classList.remove('over')); col.classList.add('over'); });
  document.addEventListener('drop', e => { const col = e.target.closest?.('[data-drop]'); if (!col || !ST.dragging) return; e.preventDefault(); const id = ST.dragging; ST.dragging = null; col.classList.remove('over'); const s = ST.list.find(x => x.id === id); if (s && (s.duAn || '') !== col.dataset.drop) moveStaff(id, col.dataset.drop); });
}
export const staffData = () => ST;
export const staffEnsure = () => { if (C && can('staff.r')) load(); };
export const openStaff = id => { load(); if (ST.loaded) openProfile(id); };
