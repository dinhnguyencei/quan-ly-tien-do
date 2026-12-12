import { can } from './perms.ts';
// ================================================================ HỒ SƠ NGHIỆM THU – THANH TOÁN (v5.29) – module PTN LAS-XD 58.042
// prices/{projectId}: { items: { <STT danh mục>: { donGia, dvt } }, vat }  – đơn giá theo hợp đồng từng dự án (chỉ Quản trị)
// payments/{id}: đợt nghiệm thu – thanh toán: projectId, soDot, tuNgay, denNgay, rows [{catId, chiTieu, tieuChuan, dvt, kl, donGia, samples[]}],
//   vat, status draft → submitted → approved → paid, ngayDeNghi, ngayDuyet, ngayTT, soTienTT, ghiChu; xóa mềm (deleted)
// Mẫu biểu là mẫu chung – thay bằng mẫu công ty khi có.
import { samplesData, samplesEnsure } from './samples.js';
import { catCurrent, equipData, equipEnsure } from './equipment.js';
import { initLocks, locksEnsure, isLocked } from './ptnlocks.js';
import { setHTML, insertHTML } from './ui/html';
import { syncCol, idbGet, idbSet } from './data/sync';
let C = null;
const PM = { pays: [], prices: {}, loaded: false, loading: false, view: 'dots', proj: null, gq: '', err: '' };
const LS = 'ptn-db';
const today = () => C.todayISO();
const esc = s => C.esc(s ?? '');
const money = n => Math.round(+n || 0).toLocaleString('vi-VN');
const num = v => +String(v ?? '').replace(/\./g, '').replace(',', '.') || 0;
export const ST_PAY = { draft: ['unk', 'Đang lập'], submitted: ['soon', 'Đã trình'], approved: ['ok', 'Đã duyệt'], paid: ['ok', 'Đã thanh toán'] };
export function initPayments(ctx) { C = ctx; initLocks(ctx); }
function load() {
  if (PM.loaded || PM.loading) return;
  if (!C.ONLINE()) { try { const db = JSON.parse(localStorage.getItem(LS) || '{}'); PM.pays = Object.values(db.payments || {}); PM.prices = db.prices || {}; } catch (e) { } PM.loaded = true; return; }
  PM.loading = true; let a = 0; const done = () => { if (++a >= 2) { PM.loaded = true; PM.loading = false; } C.rerender('pay'); C.badge(); };
  syncCol(C.CLOUD(), 'payments', L => { PM.pays = L; if (!PM.loaded) done(); else { C.rerender('pay'); C.badge(); } }, e => { PM.err = e.message; PM.loading = false; C.rerender('pay'); });
  syncCol(C.CLOUD(), 'prices', L => { PM.prices = Object.fromEntries(L.map(x => [x.id, x])); if (!PM.loaded) done(); else C.rerender('pay'); }, e => { PM.err = e.message; PM.loading = false; C.rerender('pay'); });
}
export const paymentsEnsure = () => { if (C && can('pay.r')) load(); };
async function put(col, id, o, audit = true) {
  const me = C.ME() || {}, doc = { ...o, updatedAt: new Date().toISOString(), updatedBy: me.email || 'local' }; delete doc.id;
  const before = col === 'payments' ? PM.pays.find(x => x.id === id) : PM.prices[id];
  if (!C.ONLINE()) { let db = {}; try { db = JSON.parse(localStorage.getItem(LS) || '{}'); } catch (e) { } (db[col] ||= {})[id] = { id, ...doc }; localStorage.setItem(LS, JSON.stringify(db)); PM.pays = Object.values(db.payments || {}); PM.prices = db.prices || {}; return; }
  await C.CLOUD().set(col + '/' + id, doc);
  if (audit) try { await C.CLOUD().addLogs([{ uid: me.uid, email: me.email || '', name: me.name || '', col, docId: id, before: JSON.stringify(before ?? null).slice(0, 3000), after: JSON.stringify(doc).slice(0, 3000) }], 'auditLogs'); } catch (e) { }
}
const cat = () => equipData().cat;
const catOf = id => cat().find(c => +c.id === +id);
const priceOf = (pid, id) => PM.prices[pid]?.items?.[id] || {};
const vatOf = pid => PM.prices[pid]?.vat ?? 8;
const sum = r => (r.rows || []).reduce((s, x) => s + num(x.kl) * num(x.donGia), 0);
const totals = p => { const t = sum(p), v = Math.round(t * (+p.vat || 0) / 100); return { t, v, all: t + v }; };
// mẫu đã đưa vào một đợt (chưa xóa)
const paidSet = (except = '') => new Set(PM.pays.filter(p => !p.deleted && p.id !== except).flatMap(p => (p.rows || []).flatMap(r => r.samples || [])));
const sampleDate = s => s.ngayPhatHanh || s.ngayLay || '';
function candidates(pid, from, to, withReview, except = '') {
  const used = paidSet(except);
  return samplesData().list.filter(s => !s.deleted && s.projectId === pid && (s.status === 'issued' || (withReview && s.status === 'review')) && !used.has(s.id) && (!from || sampleDate(s) >= from) && (!to || sampleDate(s) <= to));
}
function group(pid, L) {
  const G = {};
  for (const s of L) for (const id of s.chiTieu || []) {
    const c = catOf(id), pr = priceOf(pid, id);
    const g = G[id] ||= { catId: +id, chiTieu: c?.chiTieu || '#' + id, tieuChuan: (c?.tieuChuan || '').split(';')[0], dvt: pr.dvt || 'mẫu', kl: 0, donGia: +pr.donGia || 0, samples: [] };
    g.kl++; g.samples.push(s.id);
  }
  return Object.values(G).sort((a, b) => a.catId - b.catId);
}
// ---------------------------------------------------------------- cảnh báo
export function paymentWarnings() {
  const out = [];
  for (const p of PM.pays) {
    if (p.deleted) continue;
    if (p.status === 'submitted' && p.ngayDeNghi) { const d = Math.round((Date.parse(today()) - Date.parse(p.ngayDeNghi)) / 864e5); if (d >= 30) out.push({ id: p.id, proj: p.projectId, kind: 'wait', level: d >= 60 ? 'late' : 'soon', days: 3, text: `Đợt ${p.soDot} (${C.projShort(p.projectId)}): đã trình ${d} ngày, chưa được duyệt` }); }
    if (p.status === 'approved' && !p.ngayTT) out.push({ id: p.id, proj: p.projectId, kind: 'unpaid', level: 'soon', days: 7, text: `Đợt ${p.soDot} (${C.projShort(p.projectId)}): đã duyệt, chưa ghi nhận thanh toán` });
  }
  if (samplesData().loaded) {
    const used = paidSet(), cut = new Date(Date.parse(today()) - 60 * 864e5).toISOString().slice(0, 10), by = {};
    for (const s of samplesData().list) if (!s.deleted && s.status === 'issued' && !used.has(s.id) && sampleDate(s) && sampleDate(s) < cut) by[s.projectId] = (by[s.projectId] || 0) + 1;
    for (const [pid, n] of Object.entries(by)) out.push({ id: 'mau-' + pid, proj: pid, kind: 'pending', level: 'soon', days: 7, text: `${C.projShort(pid)}: ${n} mẫu đã phát hành trên 60 ngày chưa đưa vào đợt nghiệm thu – thanh toán` });
  }
  return out;
}
// ---------------------------------------------------------------- giao diện
const badge = st => `<span class="ps-b ps-${ST_PAY[st]?.[0] || 'unk'}">${ST_PAY[st]?.[1] || st}</span>`;
export function renderPayments() {
  const host = C.$('#tab-pay'); if (!host) return;
  if (!can('pay.r')) { setHTML(host, '<div class="card"><p class="muted">Bạn chưa được cấp quyền xem Nghiệm thu – thanh toán.</p></div>'); return; }
  const W = can('pay.w');
  load(); samplesEnsure(); equipEnsure();
  if (!PM.loaded) { setHTML(host, `<div class="card"><p class="muted">${PM.err ? 'Không đọc được dữ liệu: ' + esc(PM.err) : 'Đang tải…'}</p></div>`); return; }
  if (PM.proj == null) PM.proj = C.PID();
  const pid = PM.proj, P = PM.pays.filter(p => !p.deleted && p.projectId === pid).sort((a, b) => b.soDot - a.soDot);
  const tot = k => P.filter(p => k(p)).reduce((s, p) => s + totals(p).all, 0);
  const waiting = candidates(pid, '', '', false);
  setHTML(host, `
  <div class="filters">
    <select id="pyProj">${C.regList().map(p => `<option value="${esc(p.id)}" ${pid === p.id ? 'selected' : ''}>${esc(C.projShort(p.id))}</option>`).join('')}</select>
    <div class="seg"><button class="btn sm ${PM.view === 'dots' ? '' : 'ghost'}" data-act="pyView" data-k="dots">📑 Đợt nghiệm thu – thanh toán</button><button class="btn sm ${PM.view === 'gia' ? '' : 'ghost'}" data-act="pyView" data-k="gia">💲 Đơn giá hợp đồng</button></div>
    <span class="grow"></span>
    ${PM.view === 'dots' ? (W ? '<button class="btn sm" data-act="pyNew">＋ Lập đợt mới</button>' : '') + '<button class="btn sm ghost" data-act="pyXlsxAll">⬇ Excel</button>' : '<button class="btn sm ghost" data-act="pyGiaTpl">⬇ Xuất bảng giá (Excel)</button>' + (W ? '<button class="btn sm ghost" data-act="pyGiaImp">📥 Nhập bảng giá</button>' : '')}
  </div>
  ${PM.view === 'dots' ? `
  <div class="kpis">
    <div class="kpi"><b>${P.length}</b><span>đợt</span></div>
    <div class="kpi"><b>${money(tot(() => true))}</b><span>tổng giá trị đề nghị (đ)</span></div>
    <div class="kpi"><b>${money(tot(p => p.status === 'approved' || p.status === 'paid'))}</b><span>đã duyệt (đ)</span></div>
    <div class="kpi"><b>${money(P.reduce((s, p) => s + (p.status === 'paid' ? num(p.soTienTT) || totals(p).all : 0), 0))}</b><span>đã thanh toán (đ)</span></div>
    <div class="kpi ${waiting.length ? 'warn' : ''}"><b>${waiting.length}</b><span>mẫu đã phát hành chưa vào đợt</span></div>
  </div>
  <div class="tbl-wrap"><table class="grid compact"><thead><tr><th>Đợt</th><th>Kỳ</th><th>Số mẫu</th><th class="num">Giá trị trước thuế</th><th class="num">VAT</th><th class="num">Tổng cộng</th><th>Ngày trình</th><th>Trạng thái</th></tr></thead><tbody>
  ${P.map(p => { const t = totals(p), n = new Set((p.rows || []).flatMap(r => r.samples || [])).size; return `<tr><td><a href="#" data-act="pyOpen" data-id="${esc(p.id)}"><b>Đợt ${p.soDot}</b></a></td><td class="nowrap">${C.fmtDate(p.tuNgay)} – ${C.fmtDate(p.denNgay)}</td><td>${n}</td><td class="num">${money(t.t)}</td><td class="num">${money(t.v)}</td><td class="num"><b>${money(t.all)}</b></td><td>${C.fmtDate(p.ngayDeNghi)}</td><td>${badge(p.status)}</td></tr>`; }).join('') || '<tr><td colspan="8" class="muted center">Chưa có đợt – bấm "＋ Lập đợt mới". Nên nhập đơn giá hợp đồng trước.</td></tr>'}</tbody></table></div>
  <p class="tiny muted">Khối lượng lấy từ sổ nhận mẫu: mỗi mẫu đã phát hành × mỗi chỉ tiêu = 1 đơn vị (sửa được trong đợt). Mỗi mẫu chỉ vào một đợt.</p>` : renderGia(pid)}`);
}
function renderGia(pid) {
  const pr = PM.prices[pid]?.items || {}, q = PM.gq.toLowerCase();
  const L = catCurrent().slice().sort((a, b) => +a.id - +b.id).filter(c => !q || `${c.id} ${c.chiTieu} ${c.tieuChuan}`.toLowerCase().includes(q));
  const n = Object.values(pr).filter(x => +x.donGia > 0).length;
  if (!cat().length) return '<div class="imp-warn">Chưa có danh mục phép thử – nhập ở tab Thiết bị → 🧪 Danh mục phép thử.</div>';
  return `<div class="filters"><input type="search" id="pyGq" placeholder="Tìm chỉ tiêu…" value="${esc(PM.gq)}"><label class="small">VAT (%) <input id="pyVat" type="number" min="0" max="20" step="0.5" value="${vatOf(pid)}" style="width:70px"></label><span class="muted small">Đã có giá ${n}/${cat().length} chỉ tiêu – sửa trực tiếp, tự lưu khi rời ô.</span></div>
  <div class="tbl-wrap"><table class="grid compact"><thead><tr><th>STT</th><th>Nhóm</th><th>Chỉ tiêu</th><th>Tiêu chuẩn</th><th>ĐVT</th><th class="num">Đơn giá (đ)</th></tr></thead><tbody>
  ${L.map(c => `<tr><td>${c.stt ?? c.id}</td><td class="small">${esc((c.nhom || '').replace(/^[IVX]+\.\s*/, ''))}</td><td>${esc(c.chiTieu)}</td><td class="small">${esc(c.tieuChuan.slice(0, 50))}</td><td><input class="py-dvt" data-g="${c.id}" value="${esc(pr[c.id]?.dvt || 'mẫu')}" style="width:70px"></td><td class="num"><input class="py-gia" data-g="${c.id}" value="${pr[c.id]?.donGia ? money(pr[c.id].donGia) : ''}" style="width:110px;text-align:right" inputmode="numeric"></td></tr>`).join('')}</tbody></table></div>`;
}
async function savePrice(pid, id, patch) {
  const cur = PM.prices[pid] || { items: {}, vat: 8 }, items = { ...(cur.items || {}) };
  if (id != null) items[id] = { ...(items[id] || { dvt: 'mẫu' }), ...patch };
  const vat = patch.vat != null ? patch.vat : cur.vat ?? 8;
  await put('prices', pid, { items, vat });
}
// ---------------------------------------------------------------- đợt nghiệm thu – thanh toán
function openPay(id) {
  locksEnsure();
  const isNew = !id, pid = PM.proj || C.PID();
  const base = isNew ? { id: '', projectId: pid, soDot: Math.max(0, ...PM.pays.filter(p => !p.deleted && p.projectId === pid).map(p => +p.soDot || 0)) + 1, tuNgay: '', denNgay: today(), rows: [], vat: vatOf(pid), status: 'draft', ngayDeNghi: '', ghiChu: '', withReview: false } : PM.pays.find(p => p.id === id);
  if (!base) return;
  const p = JSON.parse(JSON.stringify(base)), dlg = C.$('#dlgHelp');
  if (isNew) p.rows = group(pid, candidates(pid, p.tuNgay, p.denNgay, p.withReview));
  const draw = () => {
    const PL = !isNew && isLocked(base.projectId, base.ngayDeNghi) && !C.isAdmin?.();   // 6.16: tháng đã khóa sổ → chỉ xem
    const t = totals(p), RO = !can('pay.w') || PL, lock = RO || p.status === 'approved' || p.status === 'paid', noPrice = p.rows.filter(r => !num(r.donGia)).length;
    setHTML(dlg, `<div class="dlg-h"><h3>💰 Đợt ${p.soDot} – ${esc(C.projShort(p.projectId))}</h3><button class="btn ghost sm" data-close>✕</button></div>
    <div class="imp-prev ps-prof">
      <div class="row3">
        <label>Số đợt<input id="pyN" type="number" min="1" value="${p.soDot}" ${lock ? 'disabled' : ''}></label>
        <label>Từ ngày (phát hành phiếu)<input type="date" id="pyF" value="${esc(p.tuNgay)}" ${lock ? 'disabled' : ''}></label>
        <label>Đến ngày<input type="date" id="pyT" value="${esc(p.denNgay)}" ${lock ? 'disabled' : ''}></label>
        <label>VAT (%)<input id="pyV" type="number" step="0.5" value="${p.vat}" ${lock ? 'disabled' : ''}></label>
        <label>Trạng thái<select id="pyS">${Object.entries(ST_PAY).map(([k, v]) => `<option value="${k}" ${p.status === k ? 'selected' : ''}>${v[1]}</option>`).join('')}</select></label>
        <label>Ngày trình<input type="date" id="pyD" value="${esc(p.ngayDeNghi)}"></label>
        <label>Ngày duyệt<input type="date" id="pyA" value="${esc(p.ngayDuyet || '')}"></label>
        <label>Ngày thanh toán<input type="date" id="pyP" value="${esc(p.ngayTT || '')}"></label>
        <label>Số tiền thực nhận (đ)<input id="pyM" value="${p.soTienTT ? money(p.soTienTT) : ''}" placeholder="${money(t.all)}"></label>
      </div>
      ${lock ? '' : `<label class="small" style="display:inline-flex;align-items:center;gap:6px;flex-direction:row"><input type="checkbox" id="pyR" style="width:auto" ${p.withReview ? 'checked' : ''}> Gồm cả mẫu "Chờ duyệt"</label> <button class="btn sm ghost" style="width:auto" id="pyRe" title="Lấy lại khối lượng từ sổ nhận mẫu theo kỳ (mất các sửa tay)">↻ Lấy lại khối lượng từ sổ mẫu</button>`}
      ${noPrice ? `<div class="imp-warn">${noPrice} chỉ tiêu chưa có đơn giá – nhập ở mục 💲 Đơn giá hợp đồng hoặc sửa ngay trong bảng.</div>` : ''}
      <table class="grid compact"><thead><tr><th>STT</th><th>Chỉ tiêu</th><th>ĐVT</th><th class="num">Khối lượng</th><th class="num">Đơn giá</th><th class="num">Thành tiền</th><th>Mẫu</th></tr></thead><tbody>
      ${p.rows.map((r, i) => `<tr><td>${i + 1}</td><td>${esc(r.chiTieu)}<div class="tiny muted">${esc(r.tieuChuan)}</div></td><td>${esc(r.dvt)}</td><td class="num"><input data-pk="${i}" value="${r.kl}" style="width:55px;text-align:right" ${lock ? 'disabled' : ''}></td><td class="num"><input data-pg="${i}" value="${num(r.donGia) ? money(r.donGia) : ''}" style="width:95px;text-align:right" ${lock ? 'disabled' : ''}></td><td class="num">${money(num(r.kl) * num(r.donGia))}</td><td class="tiny">${(r.samples || []).length}</td></tr>`).join('') || '<tr><td colspan="7" class="muted center">Không có mẫu đã phát hành nào trong kỳ (chưa vào đợt khác).</td></tr>'}
      </tbody><tfoot><tr><td colspan="5" class="num">Cộng trước thuế</td><td class="num"><b>${money(t.t)}</b></td><td></td></tr><tr><td colspan="5" class="num">Thuế VAT ${p.vat}%</td><td class="num">${money(t.v)}</td><td></td></tr><tr><td colspan="5" class="num"><b>TỔNG CỘNG</b></td><td class="num"><b>${money(t.all)}</b></td><td></td></tr></tfoot></table>
      <p class="small"><i>Bằng chữ: ${esc(docSo(t.all))}</i></p>
      <label class="full">Ghi chú<input id="pyG" value="${esc(p.ghiChu || '')}"></label>
      ${PL ? `<div class="sm-ret">🔒 Tháng ${esc((base.ngayDeNghi || '').slice(5, 7) + '/' + (base.ngayDeNghi || '').slice(0, 4))} đã khóa sổ – đợt này chỉ xem. Cần sửa: nhờ Quản trị mở khóa (bắt buộc ghi lý do).</div>` : ''}
      <div class="btns">${RO ? '' : '<button class="btn ok" id="pySave">💾 Lưu</button>'}${isNew ? '' : `<button class="btn ghost" data-act="pyPrint" data-id="${esc(p.id)}" data-k="bth">🖨 Bảng tổng hợp đề nghị TT</button><button class="btn ghost" data-act="pyPrint" data-id="${esc(p.id)}" data-k="bb">🖨 Biên bản nghiệm thu khối lượng</button><button class="btn ghost" data-act="pyXlsx" data-id="${esc(p.id)}">⬇ Excel (kèm danh sách mẫu)</button>${lock ? '' : '<button class="btn ghost danger" id="pyDel">🗑 Xóa</button>'}`}</div>
    </div>`);
    dlg.querySelector('[data-close]').onclick = () => dlg.close();
    const read = () => {
      if (!lock) { p.soDot = +C.$('#pyN').value || p.soDot; p.tuNgay = C.$('#pyF').value; p.denNgay = C.$('#pyT').value; p.vat = +C.$('#pyV').value || 0; p.withReview = !!C.$('#pyR')?.checked;
        dlg.querySelectorAll('[data-pk]').forEach(i => p.rows[+i.dataset.pk].kl = num(i.value)); dlg.querySelectorAll('[data-pg]').forEach(i => p.rows[+i.dataset.pg].donGia = num(i.value)); }
      p.status = C.$('#pyS').value; p.ngayDeNghi = C.$('#pyD').value; p.ngayDuyet = C.$('#pyA').value; p.ngayTT = C.$('#pyP').value; p.soTienTT = num(C.$('#pyM').value); p.ghiChu = C.$('#pyG').value.trim();
    };
    dlg.querySelectorAll('[data-pk],[data-pg],#pyV').forEach(i => i.onchange = () => { read(); draw(); });
    const regroup = () => { read(); p.rows = group(p.projectId, candidates(p.projectId, p.tuNgay, p.denNgay, p.withReview, p.id)); draw(); };
    if (!lock) { C.$('#pyF').onchange = regroup; C.$('#pyT').onchange = regroup; C.$('#pyR').onchange = regroup; C.$('#pyRe').onclick = regroup; }
    if (C.$('#pySave')) C.$('#pySave').onclick = async () => {
      read();
      if (!p.rows.length) { C.toast('Đợt chưa có khối lượng.'); return; }
      if (PM.pays.some(x => !x.deleted && x.id !== p.id && x.projectId === p.projectId && +x.soDot === +p.soDot)) { C.toast(`Đã có đợt ${p.soDot} của dự án này.`); return; }
      if (p.status === 'submitted' && !p.ngayDeNghi) p.ngayDeNghi = today();
      if (p.status === 'approved' && !p.ngayDuyet) p.ngayDuyet = today();
      if (p.status === 'paid' && !p.ngayTT) p.ngayTT = today();
      if (!p.id) { p.id = `${p.projectId}-TT-${String(p.soDot).padStart(2, '0')}-${Date.now().toString(36)}`; p.createdAt = new Date().toISOString(); }
      const t = totals(p); p.tong = t.t; p.tongVat = t.all;
      try { await put('payments', p.id, p); C.toast('Đã lưu đợt ' + p.soDot, 3000); dlg.close(); C.rerender('pay'); C.badge(); } catch (e) { C.toast('Không lưu được: ' + e.message, 5000); }
    };
    const dl = C.$('#pyDel'); if (dl) dl.onclick = async () => { if (!confirm(`Xóa đợt ${p.soDot}? (Vào thùng rác 30 ngày; các mẫu được trả lại để đưa vào đợt khác.)`)) return; await put('payments', base.id, { ...base, deleted: true, deletedAt: new Date().toISOString() }); dlg.close(); C.rerender('pay'); C.toastUndo(`Đã xóa đợt ${p.soDot}`, async () => { await put('payments', base.id, { ...base, deleted: false, deletedAt: '' }); C.rerender('pay'); }); };
  };
  draw(); dlg.showModal();
}
// ---------------------------------------------------------------- đọc số thành chữ
export function docSo(n) {
  n = Math.round(+n || 0); if (!n) return 'Không đồng.';
  const cs = ['không', 'một', 'hai', 'ba', 'bốn', 'năm', 'sáu', 'bảy', 'tám', 'chín'];
  const ba = (x, full) => { const tr = Math.floor(x / 100), ch = Math.floor(x % 100 / 10), dv = x % 10, o = [];
    if (full || tr) o.push(cs[tr] + ' trăm');
    if (ch > 1) { o.push(cs[ch] + ' mươi'); if (dv === 1) o.push('mốt'); else if (dv === 5) o.push('lăm'); else if (dv) o.push(cs[dv]); }
    else if (ch === 1) { o.push('mười'); if (dv === 5) o.push('lăm'); else if (dv) o.push(cs[dv]); }
    else if (dv) { if (full || tr) o.push('linh'); o.push(cs[dv]); }
    return o.join(' '); };
  const u = ['', ' nghìn', ' triệu', ' tỷ', ' nghìn tỷ', ' triệu tỷ'], parts = []; let i = 0, x = n;
  while (x > 0) { const g = x % 1000; x = Math.floor(x / 1000); if (g) parts.unshift(ba(g, x > 0) + u[i]); i++; }
  const s = parts.join(' ').replace(/\s+/g, ' ').trim();
  return s[0].toUpperCase() + s.slice(1) + ' đồng.';
}
// ---------------------------------------------------------------- in ấn / xuất
function printPay(id, kind) {
  const p = PM.pays.find(x => x.id === id); if (!p) return; const t = totals(p);
  const w = window.open('', '_blank'); if (!w) { C.toast('Trình duyệt chặn cửa sổ in.'); return; }
  const head = `<div class="hd"><div><b>CÔNG TY CP TVXD HOÀNG LONG</b><br><b>PHÒNG THÍ NGHIỆM LAS-XD 58.042</b></div><div style="text-align:center"><b>CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM</b><br><b><u>Độc lập – Tự do – Hạnh phúc</u></b></div></div>`;
  const tbl = `<table><tr><th>STT</th><th>Chỉ tiêu thí nghiệm</th><th>Tiêu chuẩn</th><th>ĐVT</th><th>Khối lượng</th><th>Đơn giá (đ)</th><th>Thành tiền (đ)</th></tr>${p.rows.map((r, i) => `<tr><td class="c">${i + 1}</td><td>${esc(r.chiTieu)}</td><td>${esc(r.tieuChuan)}</td><td class="c">${esc(r.dvt)}</td><td class="r">${r.kl}</td><td class="r">${money(r.donGia)}</td><td class="r">${money(num(r.kl) * num(r.donGia))}</td></tr>`).join('')}
    <tr><td colspan="6" class="r">Cộng trước thuế</td><td class="r"><b>${money(t.t)}</b></td></tr><tr><td colspan="6" class="r">Thuế VAT ${p.vat}%</td><td class="r">${money(t.v)}</td></tr><tr><td colspan="6" class="r"><b>TỔNG CỘNG</b></td><td class="r"><b>${money(t.all)}</b></td></tr></table><p><i>Bằng chữ: ${esc(docSo(t.all))}</i></p>`;
  const sign = kind === 'bb' ? ['ĐẠI DIỆN CHỦ ĐẦU TƯ / BAN QLDA', 'ĐẠI DIỆN TƯ VẤN GIÁM SÁT', 'ĐẠI DIỆN ĐƠN VỊ THÍ NGHIỆM'] : ['NGƯỜI LẬP', 'PHỤ TRÁCH PTN', 'GIÁM ĐỐC CÔNG TY'];
  const body = kind === 'bb'
    ? `<h2>BIÊN BẢN NGHIỆM THU KHỐI LƯỢNG CÔNG TÁC THÍ NGHIỆM</h2><p class="c">Đợt ${p.soDot} – từ ngày ${C.fmtDate(p.tuNgay) || '…'} đến ngày ${C.fmtDate(p.denNgay)}</p><p><b>Dự án:</b> ${esc(C.projName(p.projectId))}</p><p>Hôm nay, ngày … tháng … năm …, tại ……………, chúng tôi gồm:</p><p>1. Đại diện Chủ đầu tư / Ban QLDA: ……………………………………</p><p>2. Đại diện Tư vấn giám sát: ……………………………………</p><p>3. Đại diện đơn vị thí nghiệm – Phòng thí nghiệm LAS-XD 58.042: ……………………………………</p><p>Đã cùng nhau kiểm tra, nghiệm thu khối lượng công tác thí nghiệm đã thực hiện như sau:</p>${tbl}<p><b>Kết luận:</b> Khối lượng trên đã được thực hiện đúng quy trình, tiêu chuẩn; các phiếu kết quả thí nghiệm kèm theo (${new Set(p.rows.flatMap(r => r.samples || [])).size} mẫu) đầy đủ. Đồng ý nghiệm thu để làm cơ sở thanh toán.</p>`
    : `<h2>BẢNG TỔNG HỢP KHỐI LƯỢNG VÀ GIÁ TRỊ ĐỀ NGHỊ THANH TOÁN</h2><p class="c">Đợt ${p.soDot} – từ ngày ${C.fmtDate(p.tuNgay) || '…'} đến ngày ${C.fmtDate(p.denNgay)}</p><p><b>Dự án:</b> ${esc(C.projName(p.projectId))}</p>${tbl}${p.ghiChu ? '<p>Ghi chú: ' + esc(p.ghiChu) + '</p>' : ''}<p style="text-align:right"><i>……, ngày … tháng … năm …</i></p>`;
  w.document.write(`<!doctype html><html lang="vi"><head><meta charset="utf-8"><title>Đợt ${p.soDot}</title><style>body{font-family:'Times New Roman',serif;margin:15mm;font-size:12.5pt}h2{text-align:center;margin:14px 0 2px;font-size:14pt}table{border-collapse:collapse;width:100%;margin:8px 0}td,th{border:1px solid #000;padding:4px 6px}.hd{display:flex;justify-content:space-between}.c{text-align:center}.r{text-align:right}.sg{display:grid;grid-template-columns:1fr 1fr 1fr;text-align:center;margin-top:20px;font-weight:bold}.sg div{min-height:90px}@page{size:A4}</style></head><body>${head}${body}<div class="sg">${sign.map(x => `<div>${x}</div>`).join('')}</div></body></html>`);
  w.document.close(); printLater(w);
}
function xlsxPay(id) {
  const p = PM.pays.find(x => x.id === id); if (!p) return; const t = totals(p), S = samplesData().list;
  const r1 = [['BẢNG TỔNG HỢP KHỐI LƯỢNG VÀ GIÁ TRỊ ĐỀ NGHỊ THANH TOÁN – ĐỢT ' + p.soDot], [C.projName(p.projectId)], [`Từ ${C.fmtDate(p.tuNgay)} đến ${C.fmtDate(p.denNgay)}`], [], ['STT', 'Chỉ tiêu', 'Tiêu chuẩn', 'ĐVT', 'Khối lượng', 'Đơn giá', 'Thành tiền'],
    ...p.rows.map((r, i) => [i + 1, r.chiTieu, r.tieuChuan, r.dvt, num(r.kl), num(r.donGia), num(r.kl) * num(r.donGia)]), ['', 'Cộng trước thuế', '', '', '', '', t.t], ['', `VAT ${p.vat}%`, '', '', '', '', t.v], ['', 'TỔNG CỘNG', '', '', '', '', t.all], ['', 'Bằng chữ: ' + docSo(t.all)]];
  const r2 = [['DANH SÁCH MẪU KÈM THEO – ĐỢT ' + p.soDot], [], ['Mã mẫu / số phiếu', 'Hạng mục', 'Cấu kiện', 'Chỉ tiêu', 'Ngày lấy', 'Ngày phát hành', 'Kết luận'],
    ...[...new Set(p.rows.flatMap(r => r.samples || []))].sort().map(sid => { const s = S.find(x => x.id === sid) || { id: sid }; return [s.soPhieu || s.id, C.bname(s.hangMuc), s.maCK || '', (s.chiTieu || []).map(i => catOf(i)?.chiTieu || i).join('; '), C.fmtDate(s.ngayLay), C.fmtDate(s.ngayPhatHanh), s.ketLuan === 'dat' ? 'Đạt' : s.ketLuan === 'kd' ? 'Không đạt' : '']; })];
  C.download(`dot-${p.soDot}_${C.projShort(p.projectId).replace(/\W+/g, '')}.xlsx`, C.toXLSX([{ name: 'Tong hop', rows: r1, widths: [6, 46, 20, 8, 11, 13, 16] }, { name: 'Danh sach mau', rows: r2, widths: [22, 18, 14, 40, 12, 14, 11] }]));
}
function xlsxAll() {
  const rows = [['TỔNG HỢP CÁC ĐỢT NGHIỆM THU – THANH TOÁN'], [`Ngày xuất ${C.fmtDate(today())}`], [], ['Dự án', 'Đợt', 'Từ ngày', 'Đến ngày', 'Trước thuế', 'VAT', 'Tổng cộng', 'Trạng thái', 'Ngày trình', 'Ngày duyệt', 'Ngày TT', 'Thực nhận'],
    ...PM.pays.filter(p => !p.deleted).sort((a, b) => a.projectId.localeCompare(b.projectId) || a.soDot - b.soDot).map(p => { const t = totals(p); return [C.projShort(p.projectId), p.soDot, C.fmtDate(p.tuNgay), C.fmtDate(p.denNgay), t.t, t.v, t.all, ST_PAY[p.status]?.[1], C.fmtDate(p.ngayDeNghi), C.fmtDate(p.ngayDuyet), C.fmtDate(p.ngayTT), num(p.soTienTT) || '']; })];
  C.download(`thanh-toan_${today().replace(/-/g, '')}.xlsx`, C.toXLSX([{ name: 'Cac dot', rows, widths: [12, 6, 11, 11, 14, 12, 14, 14, 11, 11, 11, 14] }]));
}
function giaExport() {
  const pid = PM.proj, pr = PM.prices[pid]?.items || {};
  const rows = [['BẢNG ĐƠN GIÁ THÍ NGHIỆM – ' + C.projShort(pid)], ['Điền cột "Đơn giá (đ)" rồi dùng nút 📥 Nhập bảng giá. Không đổi cột STT.'], [], ['STT', 'Nhóm', 'Chỉ tiêu', 'Tiêu chuẩn', 'ĐVT', 'Đơn giá (đ)'], ...cat().slice().sort((a, b) => +a.id - +b.id).map(c => [+c.id, c.nhom, c.chiTieu, c.tieuChuan, pr[c.id]?.dvt || 'mẫu', +pr[c.id]?.donGia || ''])];
  C.download(`don-gia_${C.projShort(pid).replace(/\W+/g, '')}.xlsx`, C.toXLSX([{ name: 'Don gia', rows, widths: [6, 18, 50, 30, 8, 14] }]));
}
function giaImport() {
  const inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.xlsx';
  inp.onchange = async () => {
    const f = inp.files[0]; if (!f) return; let wb; try { wb = await C.readXLSX(f); } catch (e) { C.toast('Không đọc được file: ' + e.message); return; }
    const rows = Object.values(wb)[0] || [], hi = rows.findIndex(r => (r || []).some(x => /^stt$/i.test(String(x ?? '').trim())));
    if (hi < 0) { C.toast('Không thấy dòng tiêu đề có cột "STT" – dùng file xuất từ nút ⬇ Xuất bảng giá.', 5000); return; }
    const H = rows[hi].map(x => String(x ?? '').normalize('NFC').toLowerCase()), iS = H.findIndex(h => h.trim() === 'stt'), iG = H.findIndex(h => /đơn giá/.test(h)), iD = H.findIndex(h => /đvt/.test(h));
    if (iG < 0) { C.toast('Không thấy cột "Đơn giá".'); return; }
    const items = { ...(PM.prices[PM.proj]?.items || {}) }; let n = 0, bad = 0;
    for (const r of rows.slice(hi + 1)) { const id = +r?.[iS]; if (!id) continue; if (!catOf(id)) { bad++; continue; } const g = num(r[iG]); if (!g) continue; items[id] = { dvt: (iD >= 0 && String(r[iD] ?? '').trim()) || items[id]?.dvt || 'mẫu', donGia: g }; n++; }
    if (!confirm(`Cập nhật đơn giá ${n} chỉ tiêu cho ${C.projShort(PM.proj)}?${bad ? `\n(${bad} dòng có STT không có trong danh mục – bỏ qua)` : ''}`)) return;
    await put('prices', PM.proj, { items, vat: vatOf(PM.proj) }); C.toast(`Đã cập nhật ${n} đơn giá`, 3000); C.rerender('pay');
  };
  inp.click();
}
export function paymentsClick(a) {
  const k = a.dataset.act; if (!/^py/.test(k)) return false;
  switch (k) {
    case 'pyView': PM.view = a.dataset.k; break;
    case 'pyNew': if (can('pay.w')) openPay(''); return true;
    case 'pyOpen': openPay(a.dataset.id); return true;
    case 'pyPrint': printPay(a.dataset.id, a.dataset.k); return true;
    case 'pyXlsx': xlsxPay(a.dataset.id); return true;
    case 'pyXlsxAll': xlsxAll(); return true;
    case 'pyGiaTpl': giaExport(); return true;
    case 'pyGiaImp': if (can('pay.w')) giaImport(); return true;
    default: return false;
  }
  C.rerender('pay'); return true;
}
export function paymentsChange(t) {
  if (t.closest('#dlgHelp')) return false;
  if (t.id === 'pyProj') { PM.proj = t.value; C.rerender('pay'); return true; }
  if ((t.id === 'pyVat' || t.classList?.contains('py-gia') || t.classList?.contains('py-dvt')) && !can('pay.w')) { C.toast('Bạn chỉ có quyền xem.'); C.rerender('pay'); return true; }
  if (t.id === 'pyVat') { savePrice(PM.proj, null, { vat: +t.value || 0 }).then(() => C.toast('Đã lưu VAT')); return true; }
  if (t.classList?.contains('py-gia')) { const g = num(t.value); savePrice(PM.proj, +t.dataset.g, { donGia: g }).then(() => { t.value = g ? money(g) : ''; }); return true; }
  if (t.classList?.contains('py-dvt')) { savePrice(PM.proj, +t.dataset.g, { dvt: t.value.trim() || 'mẫu' }); return true; }
  return false;
}
export function paymentsInput(t) { if (t.id !== 'pyGq') return false; PM.gq = t.value; const p = t.selectionStart; C.rerender('pay'); const n = C.$('#pyGq'); if (n) { n.focus(); n.setSelectionRange(p, p); } return true; }
export const paymentsData = () => PM;
export { openPay };
// in sau khi trang in đã dựng xong – gọi từ trang mẹ để tương thích Content-Security-Policy (không dùng script nội tuyến)
function printLater(w) { setTimeout(() => { try { w.focus(); w.print(); } catch (e) { } }, 350); }
