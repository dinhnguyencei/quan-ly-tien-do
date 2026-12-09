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
export function renderPtnHome() {
  const host = C.$('#tab-ptnhome'); if (!host) return;
  load();
  const i = ptnInfo(), role = ptnRole(), exp = i.ngayHetHan ? daysTo(i.ngayHetHan) : null;
  if (can('staff.r')) staffEnsure(); if (can('equip.r')) equipEnsure();
  const head = `<div class="ph-strip"><div><b>${esc(i.ten)}</b> <span class="muted">· ${esc(i.ma)} · ${esc(i.congTy)}</span></div>
    <div class="ph-strip-r">${exp == null ? '' : `<span class="ps-b ps-${exp < 0 ? 'exp' : exp <= 180 ? 'soon' : 'ok'}">Công nhận ${exp < 0 ? 'đã hết hạn' : 'đến ' + C.fmtDate(i.ngayHetHan)}</span>`}
    ${C.isAdmin() || !C.ONLINE() ? '<button class="btn xs ghost" data-act="phEdit">Sửa thông tin phòng thí nghiệm</button>' : ''}</div></div>`;
  if (role === 'none') { host.innerHTML = head + '<div class="card"><p class="muted">Bạn chưa được cấp vai trò trong phòng thí nghiệm. Liên hệ quản trị để được cấp (Quản trị → Người dùng và phân quyền).</p></div>'; return; }
  const grid = [];
  // (1) cảnh báo: thí nghiệm cọc + hiệu chuẩn
  if (can('tasks.r')) {
    let T = []; try { T = collectTasks().filter(x => x.state === 'open'); } catch (e) { }
    const n = k => T.filter(x => x.src === k).length, late = T.filter(x => x.level === 'red').length;
    T.sort((a, b) => (a.days ?? 0) - (b.days ?? 0));
    grid.push(card('Cảnh báo', 'tasks', `<div class="kpis">${kpi(late, 'quá hạn / khẩn', late ? 'bad' : '', 'tasks')}${Object.keys(SRC_N).map(k => kpi(n(k), SRC_N[k].charAt(0).toLowerCase() + SRC_N[k].slice(1), '', 'tasks')).join('')}</div>
      <ul class="ph-list">${T.slice(0, 6).map(x => `<li class="ph-w ph-w-${x.level}"><span>${esc(x.title)}</span><span class="small muted">${esc(x.projN)}${x.days != null ? ' · ' + (x.days < 0 ? 'quá hạn ' + -x.days + ' ngày' : 'còn ' + x.days + ' ngày') : ''}</span></li>`).join('') || '<li class="muted">Không có cảnh báo đang mở.</li>'}</ul>`, 'ph-wide'));
  }
  // (2) thiết bị
  if (can('equip.r')) {
    const E = equipData(), L = E.list.filter(e => e.tinhTrang !== 'Thanh lý'), cs = L.map(calStatus);
    const ov = cs.filter(x => x === 'expired' || x === 'unknown').length, so = cs.filter(x => x === 'soon').length, br = L.filter(e => /hỏng/i.test(e.tinhTrang || '')).length;
    grid.push(card('Thiết bị', 'equip', `<div class="kpis">${kpi(L.length, 'thiết bị đang quản lý', '', 'equip')}${kpi(ov, 'quá hạn / chưa hiệu chuẩn', ov ? 'bad' : '', 'equip')}${kpi(so, 'sắp đến hạn hiệu chuẩn', so ? 'warn' : '', 'equip')}${kpi(br, 'đang hỏng', br ? 'warn' : '', 'equip')}</div>`));
  }
  // (3) nhân sự
  if (can('staff.r')) {
    const S = staffData(), L = S.list.filter(s => s.trangThai !== 'left');
    const cc = L.flatMap(s => (s.certs || []).map(c => certStatus(c))), ex = cc.filter(x => x === 'expired').length, so = cc.filter(x => x === 'soon').length;
    const byP = C.regList().map(p => [C.projShort(p.id), L.filter(s => s.duAn === p.id).length]);
    grid.push(card('Nhân sự', 'staff', S.loaded ? `<div class="kpis">${kpi(L.length, 'đang làm việc', '', 'staff')}${kpi(ex, 'chứng chỉ quá hạn', ex ? 'bad' : '', 'staff')}${kpi(so, 'chứng chỉ sắp hết hạn', so ? 'warn' : '', 'staff')}</div>
      <div class="ph-chips">${byP.map(([n, k]) => `<span>${esc(n)}: <b>${k}</b></span>`).join('')}<span>Phòng thí nghiệm chính / chưa phân công: <b>${L.filter(s => !C.regList().some(p => p.id === s.duAn)).length}</b></span></div>` : '<p class="muted">Đang tải…</p>'));
  }
  // (4) tiến độ tóm tắt các dự án
  if (!H.proj && !H.projBusy && C.projSummaries) { H.projBusy = true; C.projSummaries().then(L => { H.proj = L; }).catch(e => { H.proj = [{ id: '', name: 'Không đọc được', err: e.message }]; }).finally(() => { H.projBusy = false; C.rerender('ptnhome'); }); }
  grid.push(card('Tiến độ các dự án', 'summary', H.proj ? `<table class="grid compact ph-proj"><thead><tr><th>Dự án</th><th>Loại</th><th>Hạng mục</th><th style="width:38%">Hoàn thành</th><th>Cảnh báo quá hạn</th></tr></thead><tbody>${H.proj.map(p => p.err
    ? `<tr><td>${esc(p.name)}</td><td colspan="4" class="muted">${esc(p.err)}</td></tr>`
    : `<tr ${p.id === C.PID() ? 'class="ph-cur"' : ''}><td><b>${esc(p.name)}</b></td><td>${esc(p.type)}</td><td class="num">${p.n}</td><td><div class="ph-pb"><i style="width:${Math.min(100, p.overall).toFixed(1)}%"></i></div><span class="ph-pv">${p.overall.toFixed(1)}%</span></td><td class="num ${p.warn ? 'tk-late' : ''}">${p.warn}</td></tr>`).join('')}</tbody></table>
    <div class="btns"><button class="btn xs ghost" data-act="phProjReload">Cập nhật số liệu</button></div>` : '<p class="muted">Đang tính tiến độ các dự án…</p>', 'ph-wide'));
  host.innerHTML = head + `<div class="ph-grid ph-4">${grid.join('')}</div>`;
}
function editInfo() {
  const i = JSON.parse(JSON.stringify(ptnInfo())), dlg = C.$('#dlgHelp');
  const f = (k, l, t = 'text') => `<label>${l}<input type="${t}" data-pi="${k}" value="${esc(i[k] || '')}"></label>`;
  dlg.innerHTML = `<div class="dlg-h"><h3>🏛 Thông tin phòng thí nghiệm</h3><button class="btn ghost sm" data-close>✕</button></div><div class="imp-prev ps-prof">
    <div class="row3">${f('ma', 'Mã số LAS-XD')}${f('ten', 'Tên phòng thí nghiệm')}${f('congTy', 'Công ty chủ quản')}${f('diaChi', 'Địa chỉ PTN chính')}${f('soQD', 'Số quyết định công nhận')}${f('coQuan', 'Cơ quan cấp')}${f('ngayQD', 'Ngày quyết định', 'date')}${f('ngayHetHan', 'Hiệu lực đến', 'date')}${f('truongPTN', 'Trưởng phòng thí nghiệm')}${f('dienThoai', 'Điện thoại')}${f('email', 'Email')}</div>
    <h4>Trạm thí nghiệm hiện trường</h4><table class="grid compact"><thead><tr><th>Trạm</th><th>Địa chỉ</th><th>Phụ trách</th></tr></thead><tbody>${i.tram.map((t, k) => `<tr><td><input data-tt="${k}" data-f="ten" value="${esc(t.ten)}"></td><td><input data-tt="${k}" data-f="diaChi" value="${esc(t.diaChi)}"></td><td><input data-tt="${k}" data-f="phuTrach" value="${esc(t.phuTrach)}"></td></tr>`).join('')}</tbody></table>
    <p class="tiny muted">Tên trạm dùng để đặt vị trí thiết bị – đổi tên trạm thì thiết bị đang ở trạm cũ vẫn giữ tên cũ.</p>
    <div class="btns"><button class="btn ok" id="piSave">💾 Lưu</button></div></div>`;
  dlg.querySelector('[data-close]').onclick = () => dlg.close();
  C.$('#piSave').onclick = async () => {
    dlg.querySelectorAll('[data-pi]').forEach(x => i[x.dataset.pi] = x.value.trim());
    dlg.querySelectorAll('[data-tt]').forEach(x => i.tram[+x.dataset.tt][x.dataset.f] = x.value.trim());
    if (!i.ma) { C.toast('Nhập mã số LAS-XD.'); return; }
    try { await saveInfo(i); C.toast('Đã lưu thông tin PTN'); dlg.close(); C.rerender('ptnhome'); C.badge(); } catch (e) { C.toast('Không lưu được: ' + e.message, 5000); }
  };
  dlg.showModal();
}
// báo cáo tháng phòng thí nghiệm – chuyển sang mục Báo cáo (v5.39)
export function ptnRepCardHTML() {
  if (ptnRole() === 'none') return '';
  if (!H.rm) { const d = new Date(today()); d.setDate(1); if (+today().slice(8) <= 10) d.setMonth(d.getMonth() - 1); H.rm = d.toISOString().slice(0, 7); }
  return `<section class="card" id="ptnRepCard"><h3>Báo cáo tháng phòng thí nghiệm</h3><div class="filters"><label class="small">Tháng <input type="month" id="phRm" value="${H.rm}"></label><select id="phRp"><option value="">Toàn phòng thí nghiệm</option>${C.regList().map(p => `<option value="${esc(p.id)}" ${H.rp === p.id ? 'selected' : ''}>${esc(C.projShort(p.id))}</option>`).join('')}</select>
    <button class="btn sm" data-act="phRep" data-k="print">Xem / In (PDF)</button><button class="btn sm ghost" data-act="phRep" data-k="word">Tải Word</button><button class="btn sm ghost" data-act="phRep" data-k="xlsx">Tải Excel</button></div>
    <p class="tiny muted">Gồm: mẫu nhận theo dự án và nhóm vật liệu, hiệu chuẩn, thiết bị sắp đến hạn, điều chuyển, chứng chỉ nhân sự, thanh toán – chỉ những mục bạn có quyền xem.</p></section>`;
}
export function ptnHomeClick(a) {
  const k = a.dataset.act; if (!/^ph/.test(k)) return false;
  if (k === 'phGo') { C.setTab(a.dataset.k); return true; }
  if (k === 'phProjReload') { H.proj = null; C.rerender('ptnhome'); return true; }
  if (k === 'phEdit') { if (C.isAdmin() || !C.ONLINE()) editInfo(); return true; }
  if (k === 'phRep') { const m = C.$('#phRm')?.value || H.rm, p = C.$('#phRp')?.value || ''; H.rm = m; H.rp = p; if (!m) { C.toast('Chọn tháng.'); return true; } (a.dataset.k === 'word' ? reportWord : a.dataset.k === 'xlsx' ? reportXlsx : reportPrint)(m, p); return true; }
  return false;
}
