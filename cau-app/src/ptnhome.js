// ================================================================ TỔNG QUAN PHÒNG THÍ NGHIỆM + THÔNG TIN PTN (v5.31) – GĐ2
// ptnInfo/main: { ten, ma, congTy, diaChi, soQD, coQuan, ngayQD, ngayHetHan, truongPTN, dienThoai, email, tram: [{ten, diaChi, phuTrach}] }
// Chỉ đọc dữ liệu các module khác; mỗi khối chỉ hiện khi người dùng có quyền xem module đó.
import { can, ptnRole, PTN_ROLES } from './perms.js';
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
const card = (title, go, body) => `<section class="card ph-card"><div class="ph-h"><h3>${title}</h3>${go ? `<button class="btn xs ghost" data-act="phGo" data-k="${go}">Mở →</button>` : ''}</div>${body}</section>`;
export function renderPtnHome() {
  const host = C.$('#tab-ptnhome'); if (!host) return;
  load();
  const i = ptnInfo(), role = ptnRole(), out = [];
  if (can('staff.r')) staffEnsure(); if (can('equip.r') || can('smp.r') || can('pay.r')) equipEnsure(); if (can('smp.r')) samplesEnsure(); if (can('pay.r')) paymentsEnsure();
  const exp = i.ngayHetHan ? daysTo(i.ngayHetHan) : null;
  out.push(`<section class="card ph-info"><div class="ph-h"><div><div class="ph-ma">${esc(i.ma)}</div><h2>${esc(i.ten)}</h2><div class="muted small">${esc(i.congTy)}${i.diaChi ? ' · ' + esc(i.diaChi) : ''}</div></div>
    <div class="ph-r">${exp == null ? '<span class="ps-b ps-unk">Chưa nhập hạn công nhận</span>' : `<span class="ps-b ps-${exp < 0 ? 'exp' : exp <= 180 ? 'soon' : 'ok'}">Công nhận ${exp < 0 ? 'đã hết hạn' : 'đến ' + C.fmtDate(i.ngayHetHan)}</span>`}
    <div class="small muted">${i.soQD ? 'QĐ số ' + esc(i.soQD) + (i.ngayQD ? ' ngày ' + C.fmtDate(i.ngayQD) : '') + ' – ' + esc(i.coQuan) : 'Cơ quan quản lý: ' + esc(i.coQuan)}</div>
    ${i.truongPTN ? `<div class="small">Trưởng PTN: <b>${esc(i.truongPTN)}</b></div>` : ''}
    <div class="small">Vai trò của bạn: <b>${role === 'admin' ? 'Quản trị' : PTN_ROLES[role] || 'chưa được cấp'}</b></div>
    ${C.isAdmin() || !C.ONLINE() ? '<button class="btn xs ghost" data-act="phEdit">✎ Sửa thông tin PTN</button>' : ''}</div></div>
    <div class="ph-tram">${i.tram.map(t => { const ne = can('equip.r') ? equipData().list.filter(e => e.viTri === 'tram:' + t.ten && e.tinhTrang !== 'Thanh lý').length : null; return `<div class="ph-t"><b>📍 Trạm ${esc(t.ten)}</b><span class="small muted">${esc(t.diaChi || '')}</span>${t.phuTrach ? `<span class="small">Phụ trách: ${esc(t.phuTrach)}</span>` : ''}${ne != null ? `<span class="small">${ne} thiết bị</span>` : ''}</div>`; }).join('')}</div></section>`);
  if (role === 'none') { out.push('<div class="card"><p class="muted">Bạn chưa được cấp vai trò trong phòng thí nghiệm. Liên hệ Quản trị để được cấp (Cài đặt → Người dùng → Vai trò PTN).</p></div>'); host.innerHTML = out.join(''); return; }
  const grid = [];
  if (can('tasks.r')) {
    let T = []; try { T = collectTasks().filter(x => x.state === 'open'); } catch (e) { }
    const by = l => T.filter(x => x.level === l).length;
    grid.push(card('⚠️ Công việc cần xử lý', 'tasks', `<div class="kpis">${kpi(by('red'), 'khẩn (đỏ)', by('red') ? 'bad' : '', 'tasks')}${kpi(by('orange'), 'trong 7 ngày', by('orange') ? 'warn' : '', 'tasks')}${kpi(by('yellow'), 'cần lưu ý', '', 'tasks')}</div>
      <ul class="ph-list">${T.filter(x => x.level === 'red').slice(0, 5).map(x => `<li>🔴 ${esc(x.title)}</li>`).join('') || '<li class="muted">Không có việc khẩn.</li>'}</ul>`));
  }
  if (can('staff.r')) {
    const S = staffData(), L = S.list.filter(s => s.trangThai !== 'left');
    const cc = L.flatMap(s => (s.certs || []).map(c => certStatus(c))), ex = cc.filter(x => x === 'expired').length, so = cc.filter(x => x === 'soon').length;
    grid.push(card('👷 Nhân sự', 'staff', S.loaded ? `<div class="kpis">${kpi(L.length, 'đang làm việc', '', 'staff')}${kpi(ex, 'chứng chỉ hết hạn', ex ? 'bad' : '', 'staff')}${kpi(so, 'chứng chỉ sắp hết hạn', so ? 'warn' : '', 'staff')}</div>
      <table class="grid compact"><tbody>${C.regList().map(p => `<tr><td>${esc(C.projShort(p.id))}</td><td class="num">${L.filter(s => s.duAn === p.id).length} người</td></tr>`).join('')}<tr><td>PTN chính / chưa phân công</td><td class="num">${L.filter(s => !C.regList().some(p => p.id === s.duAn)).length} người</td></tr></tbody></table>` : '<p class="muted small">Đang tải…</p>'));
  }
  if (can('equip.r')) {
    const E = equipData(), L = E.list.filter(e => e.tinhTrang !== 'Thanh lý'), cs = L.map(calStatus);
    const ov = cs.filter(x => x === 'expired' || x === 'unknown').length, so = cs.filter(x => x === 'soon').length, br = L.filter(e => /hỏng/i.test(e.tinhTrang || '')).length, tr = E.tr.filter(t => t.status === 'transit').length;
    grid.push(card('🔧 Thiết bị', 'equip', `<div class="kpis">${kpi(L.length, 'thiết bị', '', 'equip')}${kpi(ov, 'quá hạn / chưa hiệu chuẩn', ov ? 'bad' : '', 'equip')}${kpi(so, 'sắp đến hạn hiệu chuẩn', so ? 'warn' : '', 'equip')}${kpi(br, 'đang hỏng', br ? 'warn' : '', 'equip')}${kpi(tr, 'đang điều chuyển', '', 'equip')}</div>`));
  }
  if (can('smp.r')) {
    const M = samplesData(), L = M.list.filter(s => !s.deleted), mon = today().slice(0, 7);
    const late = L.filter(s => s.status !== 'issued' && (s.tuoi?.length ? s.tuoi.some(a => { const d = new Date(Date.parse(s.ngayLay) + a * 864e5).toISOString().slice(0, 10); return d < today() && !(s.kq?.[a]?.giaTri); }) : false)).length;
    const months = []; for (let k = 5; k >= 0; k--) { const d = new Date(today()); d.setDate(1); d.setMonth(d.getMonth() - k); months.push(d.toISOString().slice(0, 7)); }
    const cnt = months.map(m => L.filter(s => (s.ngayLay || '').startsWith(m)).length), mx = Math.max(1, ...cnt);
    grid.push(card('🧪 Phép thử – sổ nhận mẫu', 'samples', `<div class="kpis">${kpi(L.filter(s => (s.ngayLay || '').startsWith(mon)).length, 'mẫu nhận tháng này', '', 'samples')}${kpi(L.filter(s => s.status !== 'issued').length, 'chưa phát hành', '', 'samples')}${kpi(late, 'quá hạn chưa có kết quả', late ? 'bad' : '', 'samples')}${kpi(L.filter(s => s.ketLuan === 'kd').length, 'không đạt', L.some(s => s.ketLuan === 'kd') ? 'bad' : '', 'samples')}</div>
      <div class="ph-bars" role="img" aria-label="Số mẫu nhận theo tháng">${months.map((m, k) => `<div class="ph-bar" title="Tháng ${m.slice(5)}/${m.slice(0, 4)}: ${cnt[k]} mẫu"><span class="v">${cnt[k] || ''}</span><i style="height:${Math.round(cnt[k] / mx * 100)}%"></i><span class="l">${m.slice(5)}/${m.slice(2, 4)}</span></div>`).join('')}</div><p class="tiny muted">Số mẫu nhận theo tháng (ngày lấy mẫu), 6 tháng gần nhất.</p>`));
  }
  if (can('pay.r')) {
    const P = paymentsData().pays.filter(p => !p.deleted), tot = f => P.filter(f).reduce((s, p) => s + (+p.tongVat || 0), 0), m = n => Math.round(n).toLocaleString('vi-VN');
    grid.push(card('💰 Nghiệm thu – thanh toán', 'pay', `<div class="kpis">${kpi(P.length, 'đợt', '', 'pay')}${kpi(m(tot(p => p.status === 'submitted')), 'đang chờ duyệt (đ)', '', 'pay')}${kpi(m(tot(p => p.status === 'approved')), 'đã duyệt, chưa thu (đ)', '', 'pay')}${kpi(m(P.filter(p => p.status === 'paid').reduce((s, p) => s + (+p.soTienTT || +p.tongVat || 0), 0)), 'đã thanh toán (đ)', '', 'pay')}</div>`));
  }
  if (!H.rm) { const d = new Date(today()); d.setDate(1); if (+today().slice(8) <= 10) d.setMonth(d.getMonth() - 1); H.rm = d.toISOString().slice(0, 7); }
  grid.push(card('📄 Báo cáo tháng', '', `<div class="filters"><label class="small">Tháng <input type="month" id="phRm" value="${H.rm}"></label><select id="phRp"><option value="">Toàn PTN</option>${C.regList().map(p => `<option value="${esc(p.id)}" ${H.rp === p.id ? 'selected' : ''}>${esc(C.projShort(p.id))}</option>`).join('')}</select></div>
    <div class="btns"><button class="btn sm" data-act="phRep" data-k="print">🖨 Xem / In (PDF)</button><button class="btn sm ghost" data-act="phRep" data-k="word">⬇ Word</button><button class="btn sm ghost" data-act="phRep" data-k="xlsx">⬇ Excel</button></div>
    <p class="tiny muted">Gồm: mẫu nhận theo dự án và nhóm vật liệu, mẫu không đạt, mẫu đến hạn chưa có kết quả, hiệu chuẩn, thiết bị sắp đến hạn, điều chuyển, chứng chỉ nhân sự, thanh toán – chỉ những mục bạn có quyền xem.</p>`));
  if (C.isAdmin() || !C.ONLINE()) {
    const st = [['Nhập thông tin PTN (số quyết định, hạn công nhận)', !!(H.info?.soQD && H.info?.ngayHetHan), 'phEdit'],
      ['Nhập danh sách nhân sự', staffData().list.length > 0, 'staff'], ['Nhập danh mục phép thử', equipData().cat.length > 0, 'equip'],
      ['Nhập danh sách thiết bị', equipData().list.length > 0, 'equip'], ['Nhập đơn giá hợp đồng', Object.keys(paymentsData().prices || {}).length > 0, 'pay'],
      ['Cấp vai trò PTN cho người dùng', null, 'settings']];
    const done = st.filter(x => x[1]).length;
    if (done < st.length - 1) grid.unshift(card(`🚀 Bắt đầu nhanh (${done}/${st.length - 1})`, '', `<ol class="ph-steps">${st.map(([t, ok, go]) => `<li class="${ok ? 'ok' : ''}">${ok ? '✅' : ok === null ? '👉' : '⬜'} <a href="#" data-act="${go === 'phEdit' ? 'phEdit' : 'phGo'}" data-k="${go}">${t}</a></li>`).join('')}</ol><p class="tiny muted">Khung này tự ẩn khi đã nhập đủ các bước.</p>`));
  }
  out.push(`<div class="ph-grid">${grid.join('')}</div>`);
  host.innerHTML = out.join('');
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
export function ptnHomeClick(a) {
  const k = a.dataset.act; if (!/^ph/.test(k)) return false;
  if (k === 'phGo') { C.setTab(a.dataset.k); return true; }
  if (k === 'phEdit') { if (C.isAdmin() || !C.ONLINE()) editInfo(); return true; }
  if (k === 'phRep') { const m = C.$('#phRm')?.value || H.rm, p = C.$('#phRp')?.value || ''; H.rm = m; H.rp = p; if (!m) { C.toast('Chọn tháng.'); return true; } (a.dataset.k === 'word' ? reportWord : a.dataset.k === 'xlsx' ? reportXlsx : reportPrint)(m, p); return true; }
  return false;
}
