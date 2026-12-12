// ================================================================ 6.12 – BẢNG ĐIỀU KHIỂN CÔNG TY (hạng mục E)
// Chỉ đọc 2 tài liệu tóm tắt (2 lượt đọc mỗi lần mở, giữ 2 phút):
//   dashboards/company – mỗi dự án: % tổng, % theo loại (cầu / hầm / đường), số cảnh báo quá hạn, lịch sử % theo tháng
//                        (người nhập liệu dự án cập nhật khi lưu – dashPush ở main.js)
//   dashboards/ptn     – thiết bị sắp / quá hạn hiệu chuẩn, chứng chỉ sắp / hết hạn, phép thử theo tháng × trạm, giá trị chờ thanh toán
//                        (người trong PTN cập nhật khi dữ liệu PTN trên máy thay đổi – ptnDashPush; mỗi phần chỉ do người xem được phần đó ghi)
import { setHTML } from './ui/html';
let E = null;
const K = { dash: null, ptn: null, at: 0, busy: false, err: '', sort: 'overall', dir: -1 };
export function initCompany(env) { E = env; }
const esc = s => E.esc(s ?? '');
const ym = d => (d || '').slice(0, 7);
const KIND_N = { bridge: 'Cầu', tunnel: 'Hầm', road: 'Đường' };
const money = n => Math.round(+n || 0).toLocaleString('vi-VN');
const ago = iso => { if (!iso) return '–'; const t = Date.parse(iso); if (!t) return '–'; const m = Math.round((Date.now() - t) / 6e4); return m < 60 ? `${Math.max(1, m)} phút trước` : m < 1440 ? `${Math.round(m / 60)} giờ trước` : E.fmtDate(new Date(t).toISOString().slice(0, 10)); };
const tsISO = v => v?.toDate ? v.toDate().toISOString() : typeof v === 'string' ? v : v?.seconds ? new Date(v.seconds * 1000).toISOString() : '';

async function load(force) {
  if (K.busy || (!force && K.dash && Date.now() - K.at < 120000)) return;
  K.busy = true; K.err = '';
  try {
    const [d, p] = await Promise.all([E.CLOUD().get('dashboards/company').catch(e => { throw e; }), E.CLOUD().get('dashboards/ptn').catch(() => null)]);
    K.dash = d || { projects: {} }; K.ptn = p; K.at = Date.now();
  } catch (e) { K.err = e.message; }
  finally { K.busy = false; E.rerender(); }
}

// ---------------------------------------------------------------- biểu đồ SVG nhỏ (một trục, nét mảnh, có nhãn và bảng số liệu bên dưới)
function lineChart(pts, unit = '%') {
  if (pts.length < 2) return '<p class="small muted">Chưa đủ số liệu theo tháng (số liệu được ghi từ tháng có người cập nhật tiến độ).</p>';
  const W = 560, H = 180, L = 38, R = 24, T = 22, B = 28, max = Math.max(10, Math.ceil(Math.max(...pts.map(p => p.v)) / 10) * 10);
  const x = i => L + i * (W - L - R) / (pts.length - 1), y = v => T + (H - T - B) * (1 - v / max);
  const grid = [0, max / 2, max].map(v => `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" class="cd-grid"/><text x="${L - 6}" y="${y(v) + 4}" text-anchor="end" class="cd-ax">${v}${unit}</text>`).join('');
  const path = pts.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.v).toFixed(1)}`).join('');
  const lab = pts.map((p, i) => (pts.length <= 8 || i % Math.ceil(pts.length / 8) === 0 || i === pts.length - 1) ? `<text x="${x(i)}" y="${H - 8}" text-anchor="middle" class="cd-ax">${p.l}</text>` : '').join('');
  const dots = pts.map((p, i) => `<circle cx="${x(i)}" cy="${y(p.v)}" r="4" class="cd-dot"><title>${p.l}: ${p.v.toFixed(1)}${unit}</title></circle>`).join('');
  const last = pts[pts.length - 1];
  return `<svg viewBox="0 0 ${W} ${H}" class="cd-svg" role="img" aria-label="Tiến độ trung bình theo tháng">${grid}<path d="${path}" class="cd-line"/>${dots}${lab}
    <text x="${x(pts.length - 1) - 8}" y="${Math.max(14, y(last.v) - 10)}" text-anchor="end" class="cd-val">${last.v.toFixed(1)}${unit}</text></svg>`;
}
function barChart(rows) {
  if (!rows.length) return '<p class="small muted">Chưa có phép thử trong tháng.</p>';
  const max = Math.max(...rows.map(r => r.v), 1);
  return `<div class="cd-bars" role="img" aria-label="Phép thử theo trạm">${rows.map(r => `<div class="cd-br" title="${esc(r.l)}: ${r.v}"><span class="cd-bl">${esc(r.l)}</span><span class="cd-bt"><i style="width:${(r.v / max * 100).toFixed(1)}%"></i></span><b>${r.v}</b></div>`).join('')}</div>`;
}

export function renderCompany() {
  const host = E.$('#tab-company'); if (!host) return;
  if (!E.ONLINE()) { setHTML(host, '<div class="card"><p class="muted">Bảng điều khiển công ty cần chế độ trực tuyến.</p></div>'); return; }
  load();
  if (!K.dash) { setHTML(host, `<div class="card"><p class="muted">${K.err ? 'Không đọc được: ' + esc(K.err) : 'Đang tải tóm tắt công ty…'}</p></div>`); return; }
  const reg = E.regList().filter(p => p.status !== 'archived'), D = K.dash.projects || {}, today = E.todayISO(), m0 = ym(today);
  const rows = reg.map(p => { const s = D[p.id] || {}; return { id: p.id, code: p.code || E.projShort(p.id), name: s.name || p.name || p.id, station: p.station || '', type: s.type || '', overall: typeof s.overall === 'number' ? s.overall : null, kinds: s.kinds || {}, warn: s.warn || 0, at: tsISO(s.at), by: s.by || '', hist: s.hist || {} }; });
  const withP = rows.filter(r => r.overall != null), avg = withP.length ? withP.reduce((a, r) => a + r.overall, 0) / withP.length : 0, warn = rows.reduce((a, r) => a + r.warn, 0);
  // lịch sử: trung bình các dự án có số liệu tháng đó (12 tháng gần nhất)
  const months = [...new Set(rows.flatMap(r => Object.keys(r.hist)))].sort().slice(-12);
  const hist = months.map(m => { const v = rows.map(r => r.hist[m]).filter(x => typeof x === 'number'); return { l: m.slice(5) + '/' + m.slice(2, 4), v: v.reduce((a, b) => a + b, 0) / (v.length || 1) }; });
  const P = K.ptn || {}, eq = P.eq, cert = P.cert, tests = P.tests?.m || {}, pay = P.pay;
  const tMonth = Object.values(tests[m0] || {}).reduce((a, b) => a + b, 0);
  const byStation = Object.entries(tests[m0] || {}).map(([l, v]) => ({ l, v })).sort((a, b) => b.v - a.v);
  const tile = (lab, v, sub, cls = '', go = '') => `<div class="ph-tile ${cls}" ${go ? `data-act="cdGo" data-k="${go}"` : ''}><span>${lab}</span><b>${v}</b><small>${sub}</small></div>`;
  const tiles = `<div class="ph-tiles cd-tiles">
    ${tile('Dự án đang chạy', reg.length, `${withP.length} dự án có số liệu tiến độ`)}
    ${tile('Tiến độ trung bình', avg.toFixed(1) + '%', 'trung bình % hoàn thành các dự án')}
    ${tile('Cảnh báo quá hạn', warn, 'siêu âm / PDA / thí nghiệm cọc quá hạn', warn ? 'bad' : '')}
    ${eq ? tile('Thiết bị cần hiệu chuẩn', eq.expired + eq.soon, `${eq.expired} quá hạn · ${eq.soon} sắp đến hạn · ${eq.unknown || 0} chưa có ngày`, eq.expired ? 'bad' : eq.soon ? 'warn' : '', E.canTab('equip') ? 'equip' : '') : ''}
    ${cert ? tile('Chứng chỉ sắp hết hạn', cert.expired + cert.soon, `${cert.expired} đã hết hạn · ${cert.soon} sắp hết hạn`, cert.expired ? 'bad' : cert.soon ? 'warn' : '', E.canTab('staff') ? 'staff' : '') : ''}
    ${P.tests ? tile('Phép thử trong tháng', tMonth, `tháng ${m0.slice(5)}/${m0.slice(0, 4)} · ${byStation.length} trạm`, '', E.canTab('samples') ? 'samples' : '') : ''}
    ${pay ? tile('Chờ thanh toán', money(pay.pending) + ' đ', `${pay.n} đợt đã trình / đã duyệt, chưa thanh toán`, '', E.canTab('pay') ? 'pay' : '') : ''}
  </div>`;
  const srt = (a, b) => { const k = K.sort, va = k === 'name' ? a.code : k === 'at' ? a.at : k === 'warn' ? a.warn : k === 'station' ? a.station : a.overall ?? -1, vb = k === 'name' ? b.code : k === 'at' ? b.at : k === 'warn' ? b.warn : k === 'station' ? b.station : b.overall ?? -1; return (va > vb ? 1 : va < vb ? -1 : 0) * K.dir; };
  const th = (k, l, cls = '') => `<th class="${cls}"><button class="th-s" data-act="cdSort" data-k="${k}">${l}${K.sort === k ? (K.dir > 0 ? ' ▲' : ' ▼') : ''}</button></th>`;
  const kinds = ['bridge', 'tunnel', 'road'].filter(k => rows.some(r => typeof r.kinds[k] === 'number'));
  const table = `<table class="grid compact cd-tbl"><thead><tr>${th('name', 'Dự án')}${th('station', 'Trạm')}${th('overall', '% tổng', 'num')}${kinds.map(k => `<th class="num">${KIND_N[k]}</th>`).join('')}${th('warn', 'Cảnh báo', 'num')}${th('at', 'Cập nhật lần cuối')}<th></th></tr></thead><tbody>
    ${rows.sort(srt).slice(0, 20).map(r => `<tr><td data-label="Dự án"><b>${esc(r.code)}</b><br><span class="small muted">${esc(r.name)}</span></td><td data-label="Trạm">${esc(r.station || '–')}</td>
      <td data-label="% tổng" class="num">${r.overall == null ? '<span class="muted">chưa có</span>' : `<span class="cd-pct"><i style="width:${Math.min(100, r.overall).toFixed(1)}%"></i></span> <b>${r.overall.toFixed(1)}%</b>`}</td>
      ${kinds.map(k => `<td data-label="${KIND_N[k]}" class="num">${typeof r.kinds[k] === 'number' ? r.kinds[k].toFixed(1) + '%' : '–'}</td>`).join('')}
      <td data-label="Cảnh báo" class="num">${r.warn ? `<b class="tk-late">${r.warn}</b>` : '0'}</td>
      <td data-label="Cập nhật lần cuối" class="small">${esc(ago(r.at))}${r.by ? `<br><span class="muted">${esc(r.by.split('@')[0])}</span>` : ''}</td>
      <td><button class="btn xs ghost" data-act="cdProj" data-id="${esc(r.id)}">Mở</button></td></tr>`).join('')}</tbody></table>
    ${rows.length > 20 ? `<p class="small muted">Hiện 20 / ${rows.length} dự án – bấm tiêu đề cột để sắp xếp.</p>` : ''}`;
  setHTML(host, `<div class="cd-head"><div><h2>Bảng điều khiển công ty</h2><span class="small muted">Tóm tắt từ các dự án và phòng thí nghiệm · đọc lúc ${new Date(K.at).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}${P.at ? ' · số liệu PTN ' + esc(ago(tsISO(P.at))) : ''}</span></div>
    <button class="btn sm ghost" data-act="cdReload">↻ Cập nhật</button></div>
    ${tiles}
    <div class="ph-grid2"><section class="card"><h3>Tiến độ trung bình theo tháng</h3>${lineChart(hist)}</section>
    ${P.tests ? `<section class="card"><h3>Phép thử theo trạm – tháng ${m0.slice(5)}/${m0.slice(0, 4)}</h3>${barChart(byStation)}</section>` : `<section class="card"><h3>Phép thử theo trạm</h3><p class="small muted">Chưa có số liệu – số liệu được ghi khi người trong phòng thí nghiệm mở ứng dụng.</p></section>`}</div>
    <section class="card"><h3>Các dự án</h3>${rows.length ? table : '<p class="muted">Chưa có dự án.</p>'}</section>
    <p class="tiny muted">Số liệu dự án do người nhập liệu dự án cập nhật khi lưu tiến độ; số liệu phòng thí nghiệm do người trong phòng thí nghiệm cập nhật khi dữ liệu thay đổi. Trang này chỉ đọc 2 tài liệu tóm tắt.</p>`);
}
export function companyClick(a) {
  const k = a.dataset.act; if (!/^cd/.test(k)) return false;
  if (k === 'cdReload') { load(true); return true; }
  if (k === 'cdSort') { const s = a.dataset.k; K.dir = K.sort === s ? -K.dir : (s === 'name' || s === 'station' ? 1 : -1); K.sort = s; renderCompany(); return true; }
  if (k === 'cdProj') { E.switchProject(a.dataset.id); return true; }
  if (k === 'cdGo') { E.setTab(a.dataset.k); return true; }
  return false;
}

// ---------------------------------------------------------------- tóm tắt PTN (chạy trên máy người trong PTN, chỉ phần họ xem được)
export function ptnSummary(PT, can, reg) {
  const out = {}, today = E.todayISO();
  try {
    const EQ = PT.equipData(); if (can('equip.r') && EQ.loaded) {
      const L = EQ.list.filter(e => e.tinhTrang !== 'Thanh lý').map(PT.calStatus);
      out.eq = { n: L.filter(x => x !== 'na' && x !== 'tool').length, expired: L.filter(x => x === 'expired').length, soon: L.filter(x => x === 'soon').length, unknown: L.filter(x => x === 'unknown').length };
    }
    const ST = PT.staffData(); if (can('staff.r') && ST.loaded) {
      const C = ST.list.filter(s => s.trangThai !== 'left').flatMap(s => (s.certs || []).map(PT.certStatus));
      out.cert = { n: C.filter(x => x !== 'na').length, expired: C.filter(x => x === 'expired').length, soon: C.filter(x => x === 'soon').length };
    }
    const SM = PT.samplesData(); if (can('smp.r') && SM.loaded) {
      const st = Object.fromEntries(reg.map(p => [p.id, p.station || 'Khác'])), from = (() => { const d = new Date(today); d.setMonth(d.getMonth() - 11); return d.toISOString().slice(0, 7); })(), m = {};
      for (const s of SM.list) { if (s.deleted) continue; const k = ym(s.ngayLay); if (!k || k < from || k > ym(today)) continue; const t = String(st[s.projectId] || 'Khác').slice(0, 40); (m[k] ||= {})[t] = (m[k][t] || 0) + Math.max(1, (s.chiTieu || []).length); }
      out.tests = { m };
    }
    const PM = PT.paymentsData(); if (can('pay.r') && PM.loaded) {
      const L = PM.pays.filter(p => !p.deleted && (p.status === 'submitted' || p.status === 'approved'));
      const num = v => +String(v ?? '').replace(/\./g, '').replace(',', '.') || 0;
      const tot = p => { const t = (p.rows || []).reduce((s, x) => s + num(x.kl) * num(x.donGia), 0); return t + Math.round(t * (+p.vat || 0) / 100); };
      out.pay = { n: L.length, pending: Math.round(L.reduce((a, p) => a + tot(p), 0)) };
    }
  } catch (e) { }
  return out;
}
