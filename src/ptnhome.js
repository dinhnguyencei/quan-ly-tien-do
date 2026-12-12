// ================================================================ TỔNG QUAN PHÒNG THÍ NGHIỆM + THÔNG TIN PTN (v5.31) – GĐ2
// ptnInfo/main: { ten, ma, congTy, diaChi, soQD, coQuan, ngayQD, ngayHetHan, truongPTN, dienThoai, email, tram: [{ten, diaChi, phuTrach}] }
// Chỉ đọc dữ liệu các module khác; mỗi khối chỉ hiện khi người dùng có quyền xem module đó.
import { can, ptnRole, PTN_ROLES } from './perms.ts';
import { staffData, staffEnsure, certStatus } from './staff.js';
import { equipData, equipEnsure, calStatus } from './equipment.js';
import { samplesData, samplesEnsure } from './samples.js';
import { paymentsData, paymentsEnsure } from './payments.js';
import { collectTasks } from './tasks.js';
import { reportPrint, reportWord, reportXlsx } from './ptnreport.js';
import { catalogSummary } from './catalog.js';
import { setHTML, insertHTML } from './ui/html';
let C = null;
const H = { info: null, loaded: false, loading: false, rm: '', rp: '' };
const LS = 'ptn-db';
export const DEFAULT_INFO = { ten: 'Phòng thí nghiệm chuyên ngành xây dựng', ma: 'LAS-XD 58.042', congTy: 'Công ty CP TVXD Hoàng Long', diaChi: '', soQD: '', coQuan: 'Sở Xây dựng TP.HCM', ngayQD: '', ngayHetHan: '', truongPTN: '', dienThoai: '', email: '',
  tram: ['Quảng Ngãi', 'Gia Lai', 'Khánh Hòa', 'Vĩnh Long', 'Tây Ninh'].map(t => ({ ten: t, diaChi: '', phuTrach: '' })) };
const esc = s => C.esc(s ?? '');
const today = () => C.todayISO();
const daysTo = d => Math.round((Date.parse(d) - Date.parse(today())) / 864e5);
export function initPtnHome(ctx) { C = ctx; }
function load() {
  if (H.loaded || H.loading) return;
  if (!C.ONLINE()) { try { H.info = JSON.parse(localStorage.getItem(LS) || '{}').ptnInfo || null; } catch (e) { } H.loaded = true; return; }
  H.loading = true;
  C.CLOUD().watch('ptnInfo/main', d => { H.info = d; H.loaded = true; H.loading = false; C.rerender('ptnhome'); C.badge(); }, () => { H.loaded = true; H.loading = false; C.rerender('ptnhome'); });
}
export const ptnInfo = () => ({ ...DEFAULT_INFO, ...(H.info || {}) });
export const ptnInfoEnsure = () => { if (C && C.approved()) load(); };
// cảnh báo: quyết định công nhận LAS-XD sắp hết hạn
export function ptnInfoWarnings() {
  const i = ptnInfo(); if (!i.ngayHetHan) return [];
  const n = daysTo(i.ngayHetHan); if (n > 180) return [];
  return [{ id: 'las', kind: 'las', due: i.ngayHetHan, days: n, level: n < 0 ? 'late' : n <= 60 ? 'late' : 'soon', text: `Quyết định công nhận ${i.ma} ${n < 0 ? 'đã hết hạn ' + -n + ' ngày' : 'hết hạn sau ' + n + ' ngày (' + C.fmtDate(i.ngayHetHan) + ')'} – chuẩn bị hồ sơ đánh giá lại` }];
}
async function saveInfo(o) {
  const me = C.ME() || {}, doc = { ...o, updatedAt: new Date().toISOString(), updatedBy: me.email || 'local' };
  if (!C.ONLINE()) { let db = {}; try { db = JSON.parse(localStorage.getItem(LS) || '{}'); } catch (e) { } db.ptnInfo = doc; localStorage.setItem(LS, JSON.stringify(db)); H.info = doc; return; }
  const before = H.info; await C.CLOUD().set('ptnInfo/main', doc);
  try { await C.CLOUD().addLogs([{ uid: me.uid, email: me.email || '', name: me.name || '', col: 'ptnInfo', docId: 'main', before: JSON.stringify(before ?? null).slice(0, 3000), after: JSON.stringify(doc).slice(0, 3000) }], 'auditLogs'); } catch (e) { }
}
// ---------------------------------------------------------------- giao diện
const kpi = (v, t, cls = '', go = '') => `<div class="kpi ${cls}" ${go ? `data-act="phGo" data-k="${go}" style="cursor:pointer"` : ''}><b>${v}</b><span>${t}</span></div>`;
const card = (title, go, body, cls = '') => `<section class="card ph-card ${cls}"><div class="ph-h"><h3>${title}</h3>${go ? `<button class="btn xs" data-act="phGo" data-k="${go}">Xem chi tiết</button>` : ''}</div>${body}</section>`;
const SRC_N = { sieuam: 'Cọc cần siêu âm', pda: 'Cọc cần thí nghiệm PDA', khoanmun: 'Cọc cần khoan mùn', hieuchuan: 'Hiệu chuẩn thiết bị' };
// v5.39 (đợt 12/2026): chỉ 4 khối – (1) cảnh báo, (2) thiết bị, (3) nhân sự, (4) tiến độ tóm tắt các dự án; mỗi khối có "Xem chi tiết"
// vòng tiến độ (một màu thương hiệu – độ lớn, không phải phân loại)
const ring = (p, sz = 64, sw = 7) => { const r = (sz - sw) / 2, c = 2 * Math.PI * r, v = Math.max(0, Math.min(100, p || 0)); return `<svg class="ph-ring" width="${sz}" height="${sz}" viewBox="0 0 ${sz} ${sz}" role="img" aria-label="${v.toFixed(1)}%"><circle cx="${sz / 2}" cy="${sz / 2}" r="${r}" fill="none" stroke="var(--ring-bg,#e2e8f0)" stroke-width="${sw}"/><circle cx="${sz / 2}" cy="${sz / 2}" r="${r}" fill="none" stroke="var(--brand,#2E3192)" stroke-width="${sw}" stroke-linecap="round" stroke-dasharray="${(c * v / 100).toFixed(1)} ${c.toFixed(1)}" transform="rotate(-90 ${sz / 2} ${sz / 2})"/><text x="50%" y="50%" dy=".35em" text-anchor="middle" class="ph-ring-t">${v < 10 ? v.toFixed(1) : Math.round(v)}%</text></svg>`; };
const tile = (lab, v, sub, go = '', cls = '') => `<div class="ph-tile ${cls}" ${go ? `data-act="phGo" data-k="${go}"` : ''}><span>${lab}</span><b>${v}</b><small>${sub}</small></div>`;
// v5.40: tổng quan phòng thí nghiệm – dự án đang thực hiện (% từng dự án), nhân sự và bố trí theo dự án, cảnh báo, thiết bị, công bố năng lực
// sửa thông tin PTN (khôi phục 6.0 – bị mất khi tái cấu trúc 5.40)
function editInfo() {
  const i = JSON.parse(JSON.stringify(ptnInfo())), dlg = C.$('#dlgHelp');
  i.tram ||= [];
  const f = (k, l, t = 'text') => `<label>${l}<input type="${t}" data-pi="${k}" value="${esc(i[k] || '')}"></label>`;
  setHTML(dlg, `<div class="dlg-h"><h3>Thông tin phòng thí nghiệm</h3><button class="btn ghost sm" data-close>✕</button></div><div class="imp-prev ps-prof">
    <div class="row3">${f('ma', 'Mã số LAS-XD')}${f('ten', 'Tên phòng thí nghiệm')}${f('congTy', 'Công ty chủ quản')}${f('diaChi', 'Địa chỉ PTN chính')}${f('soQD', 'Số quyết định công nhận')}${f('coQuan', 'Cơ quan cấp')}${f('ngayQD', 'Ngày quyết định', 'date')}${f('ngayHetHan', 'Hiệu lực đến', 'date')}${f('truongPTN', 'Trưởng phòng thí nghiệm')}${f('dienThoai', 'Điện thoại')}${f('email', 'Email')}</div>
    <h4>Trạm thí nghiệm hiện trường</h4><table class="grid compact"><thead><tr><th>Trạm</th><th>Địa chỉ</th><th>Phụ trách</th></tr></thead><tbody>${i.tram.map((t, k) => `<tr><td><input data-tt="${k}" data-f="ten" value="${esc(t.ten)}"></td><td><input data-tt="${k}" data-f="diaChi" value="${esc(t.diaChi)}"></td><td><input data-tt="${k}" data-f="phuTrach" value="${esc(t.phuTrach)}"></td></tr>`).join('')}</tbody></table>
    <p class="tiny muted">Tên trạm dùng để đặt vị trí thiết bị – đổi tên trạm thì thiết bị đang ở trạm cũ vẫn giữ tên cũ.</p>
    <div class="btns"><button class="btn ok" id="piSave">Lưu</button></div></div>`);
  dlg.querySelector('[data-close]').onclick = () => dlg.close();
  C.$('#piSave').onclick = async () => {
    dlg.querySelectorAll('[data-pi]').forEach(x => i[x.dataset.pi] = x.value.trim());
    dlg.querySelectorAll('[data-tt]').forEach(x => i.tram[+x.dataset.tt][x.dataset.f] = x.value.trim());
    if (!i.ma) { C.toast('Nhập mã số LAS-XD.'); return; }
    try { await saveInfo(i); C.toast('Đã lưu thông tin PTN'); dlg.close(); C.rerender('ptnhome'); C.badge(); } catch (e) { C.toast('Không lưu được: ' + e.message, 5000); }
  };
  dlg.showModal();
}
export function renderPtnHome() {
  const host = C.$('#tab-ptnhome'); if (!host) return;
  load();
  const i = ptnInfo(), role = ptnRole(), exp = i.ngayHetHan ? daysTo(i.ngayHetHan) : null;
  if (can('staff.r')) staffEnsure(); if (can('equip.r') || role !== 'none') equipEnsure();
  const head = `<div class="ph-strip"><div><b>${esc(i.ten)}</b> <span class="muted">· ${esc(i.ma)} · ${esc(i.congTy)}</span></div>
    <div class="ph-strip-r">${exp == null ? '' : `<span class="ps-b ps-${exp < 0 ? 'exp' : exp <= 180 ? 'soon' : 'ok'}">Công nhận ${exp < 0 ? 'đã hết hạn' : 'đến ' + C.fmtDate(i.ngayHetHan)}</span>`}
    ${C.isAdmin() || !C.ONLINE() ? '<button class="btn xs ghost" data-act="phEdit">Sửa thông tin phòng thí nghiệm</button>' : ''}</div></div>`;
  if (role === 'none') { setHTML(host, head + '<div class="card"><p class="muted">Bạn chưa được cấp vai trò trong phòng thí nghiệm. Liên hệ quản trị để được cấp (Quản trị → Người dùng và phân quyền).</p></div>'); return; }
  if (!H.proj && !H.projBusy && C.projSummaries) { H.projBusy = true; C.projSummaries().then(L => { H.proj = L; }).catch(e => { H.proj = [{ id: '', name: 'Không đọc được', err: e.message }]; }).finally(() => { H.projBusy = false; C.rerender('ptnhome'); }); }
  const P = (H.proj || []).filter(p => !p.err), reg = C.regList();
  const SD = can('staff.r') ? staffData() : null, staff = SD ? SD.list.filter(s => s.trangThai !== 'left') : [];
  const extP = [...new Set(staff.map(s => s.duAn).filter(v => String(v || '').startsWith('ext:')))];
  const inProj = pid => staff.filter(s => s.duAn === pid), unassigned = staff.filter(s => !reg.some(p => p.id === s.duAn) && !extP.includes(s.duAn));
  let T = []; if (can('tasks.r')) try { T = collectTasks().filter(x => x.state === 'open'); } catch (e) { }
  const EQ = can('equip.r') ? equipData().list.filter(e => e.tinhTrang !== 'Thanh lý') : null, cs = EQ ? EQ.map(calStatus) : [];
  const eqOver = cs.filter(x => x === 'expired' || x === 'unknown').length, eqSoon = cs.filter(x => x === 'soon').length;
  let CB = null; try { CB = catalogSummary(); } catch (e) { }
  const avg = P.length ? P.reduce((a, p) => a + p.overall, 0) / P.length : 0;
  // (1) hàng chỉ số
  const tiles = `<div class="ph-tiles">
    ${tile('Dự án đang thực hiện', H.proj ? P.length : '…', H.proj ? `hoàn thành trung bình ${avg.toFixed(1)}%` : 'đang tính tiến độ', 'summary')}
    ${SD ? tile('Tổng nhân sự', SD.loaded ? staff.length : '…', `${staff.length - unassigned.length} người tại dự án · ${unassigned.length} chưa phân công`, 'staff') : ''}
    ${EQ ? tile('Thiết bị', EQ.length, `${eqOver} quá hạn · ${eqSoon} sắp đến hạn hiệu chuẩn`, 'equip', eqOver ? 'bad' : '') : ''}
    ${can('tasks.r') ? tile('Cảnh báo cần xử lý', T.length, `${T.filter(x => x.level === 'red').length} quá hạn`, 'tasks', T.some(x => x.level === 'red') ? 'bad' : '') : ''}
    ${CB ? tile('Năng lực phép thử', CB.n + ' chỉ tiêu', CB.dot ? (CB.dot.hieuLucDen ? 'hiệu lực đến ' + C.fmtDate(CB.dot.hieuLucDen) : 'chưa nhập thời hạn hiệu lực') : 'chưa ghi nhận đợt công bố', 'catalog', CB.status?.[0] === 'exp' ? 'bad' : '') : ''}
  </div>`;
  // (2) dự án: % + nhân sự tại dự án
  const projCards = !H.proj ? '<p class="muted">Đang tính tiến độ các dự án…</p>' : `<div class="ph-projs">${(H.proj || []).map(p => p.err ? `<div class="ph-proj muted">${esc(p.name)}: ${esc(p.err)}</div>` : (() => {
      const M = inProj(p.id), roles = {}; M.forEach(s => roles[s.chucVu || 'Khác'] = (roles[s.chucVu || 'Khác'] || 0) + 1);
      return `<div class="ph-proj ${p.id === C.PID() ? 'cur' : ''}">${ring(p.overall, 76, 8)}<div class="ph-pi"><b title="${esc(p.name)}">${esc(C.projShort(p.id))}</b><span class="small muted ph-pn">${esc(p.name)}</span>
        <span class="small">${esc(p.type)} · ${p.n} hạng mục${p.warn ? ` · <b class="tk-late">${p.warn} cảnh báo quá hạn</b>` : ''}</span>
        ${SD ? `<span class="small"><b>${M.length}</b> nhân sự${M.length ? ': ' + Object.entries(roles).map(([r, n]) => `${n} ${esc(r)}`).join(', ') : ''}</span>` : ''}
        <span class="ph-pa">${p.id === C.PID() ? '<span class="ps-b ps-ok">đang mở</span> <button class="btn xs ghost" data-act="phGo" data-k="summary">Xem tiến độ</button>' : `<button class="btn xs ghost" data-act="phProj" data-id="${esc(p.id)}">Mở dự án</button>`}</span></div></div>`; })()).join('')}</div>`;
  // (3) bố trí nhân sự theo dự án
  const alloc = SD ? (() => {
    const cols = [...reg.map(p => [p.id, C.projShort(p.id), inProj(p.id)]), ...extP.map(pid => [pid, pid.slice(4), inProj(pid)]), ['', 'Phòng thí nghiệm chính / chưa phân công', unassigned]], mx = Math.max(1, ...cols.map(c => c[2].length));
    return `<div class="ph-alloc">${cols.map(([pid, n, M]) => `<div class="ph-ar"><span class="ph-an" title="${esc(n)}">${esc(n)}</span><span class="ph-ab"><i style="width:${(M.length / mx * 100).toFixed(1)}%"></i></span><b>${M.length}</b>
      <div class="ph-names">${M.slice().sort((a, b) => (a.chucVu || '').localeCompare(b.chucVu || '', 'vi')).map(s => `<span title="${esc(s.chucVu || '')}">${esc(s.hoTen)}</span>`).join('') || '<span class="muted">–</span>'}</div></div>`).join('')}</div>`;
  })() : '';
  // (4) cảnh báo + thiết bị
  T.sort((a, b) => (a.days ?? 0) - (b.days ?? 0));
  const warn = can('tasks.r') ? card('Cảnh báo cần xử lý', 'tasks', `<div class="ph-chips">${Object.keys(SRC_N).map(k => `<span>${SRC_N[k]}: <b>${T.filter(x => x.src === k).length}</b></span>`).join('')}</div>
      <ul class="ph-list">${T.slice(0, 6).map(x => `<li class="ph-w ph-w-${x.level}"><span>${esc(x.title)}</span><span class="small muted">${esc(x.projN)}${x.days != null ? ' · ' + (x.days < 0 ? 'quá hạn ' + -x.days + ' ngày' : 'còn ' + x.days + ' ngày') : ''}</span></li>`).join('') || '<li class="muted">Không có cảnh báo đang mở.</li>'}</ul>`) : '';
  const eq = EQ ? card('Thiết bị', 'equip', `<div class="kpis">${kpi(EQ.length, 'đang quản lý', '', 'equip')}${kpi(eqOver, 'quá hạn / chưa hiệu chuẩn', eqOver ? 'bad' : '', 'equip')}${kpi(eqSoon, 'sắp đến hạn', eqSoon ? 'warn' : '', 'equip')}${kpi(EQ.filter(e => /hỏng/i.test(e.tinhTrang || '')).length, 'đang hỏng', '', 'equip')}</div>`) : '';
  setHTML(host, head + tiles + `<div class="ph-grid2">${card(`Dự án đang thực hiện (${H.proj ? P.length : '…'})`, 'summary', projCards + (H.proj ? '<div class="btns"><button class="btn xs ghost" data-act="phProjReload">Cập nhật số liệu</button></div>' : ''), 'ph-wide')}
    ${SD ? card(`Bố trí nhân sự theo dự án (${staff.length} người)`, 'staff', SD.loaded ? alloc : '<p class="muted">Đang tải…</p>', 'ph-wide') : ''}
    ${warn}${eq}</div>`);
}
// báo cáo tháng phòng thí nghiệm – chuyển sang mục Báo cáo (v5.39)
export function ptnRepCardHTML() {
  if (ptnRole() === 'none') return '';
  if (!H.rm) { const d = new Date(today()); d.setDate(1); if (+today().slice(8) <= 10) d.setMonth(d.getMonth() - 1); H.rm = d.toISOString().slice(0, 7); }
  return `<section class="card" id="ptnRepCard"><h3>Báo cáo tháng phòng thí nghiệm</h3><div class="filters"><label class="small">Tháng <input type="month" id="phRm" value="${H.rm}"></label><select id="phRp"><option value="">Toàn phòng thí nghiệm</option><optgroup label="Theo trạm">${ptnInfo().tram.map(t => t.ten).filter(Boolean).map(t => `<option value="tram:${esc(t)}" ${H.rp === 'tram:' + t ? 'selected' : ''}>Trạm ${esc(t)}</option>`).join('')}</optgroup><optgroup label="Theo dự án">${C.regList().map(p => `<option value="${esc(p.id)}" ${H.rp === p.id ? 'selected' : ''}>${esc(C.projShort(p.id))}</option>`).join('')}</optgroup></select>
    <button class="btn sm" data-act="phRep" data-k="print">Xem / In (PDF)</button><button class="btn sm ghost" data-act="phRep" data-k="word">Tải Word</button><button class="btn sm ghost" data-act="phRep" data-k="xlsx">Tải Excel</button></div>
    <p class="tiny muted">Gồm: mẫu nhận theo dự án và nhóm vật liệu, hiệu chuẩn, thiết bị sắp đến hạn, điều chuyển, chứng chỉ nhân sự, thanh toán – chỉ những mục bạn có quyền xem.</p></section>`;
}
export function ptnHomeClick(a) {
  const k = a.dataset.act; if (!/^ph/.test(k)) return false;
  if (k === 'phGo') { C.setTab(a.dataset.k); return true; }
  if (k === 'phProj') { C.switchProject?.(a.dataset.id); return true; }
  if (k === 'phProjReload') { H.proj = null; C.rerender('ptnhome'); return true; }
  if (k === 'phEdit') { if (C.isAdmin() || !C.ONLINE()) editInfo(); return true; }
  if (k === 'phRep') { const m = C.$('#phRm')?.value || H.rm, p = C.$('#phRp')?.value || ''; H.rm = m; H.rp = p; if (!m) { C.toast('Chọn tháng.'); return true; } (a.dataset.k === 'word' ? reportWord : a.dataset.k === 'xlsx' ? reportXlsx : reportPrint)(m, p); return true; }
  return false;
}
