// Tự tách từ main.js (v5.38 – GĐ4) bằng công cụ split.mjs: chỉ tải khi mở tab tương ứng.
// Tham chiếu tới biến / hàm còn ở main.js đi qua đối tượng E (getter/setter), giữ nguyên hành vi.
import { fmtDate, addDays, todayISO, doneAt, evaluate, daysBetween } from './logic.js';
import { BRIDGE_IDS, pileNames, CAT_NAME, DEFAULT_IDS, defaultProject, defaultBridges, setBridgeIds } from './data.js';
import { tunnelState, itemsOf } from './tunnel.js';
import { CTR } from './route.js';
import { download, toXLSX, loadState } from './io.js';
import { setHTML, insertHTML } from './ui/html';
let E = null;
export function init(env) { E = env; }
// ================================================================ BÁO CÁO
// 6.15: chữ ký mặc định Lập / Kiểm tra / Duyệt khi dự án chưa khai (Cài đặt → Dự án → Người ký); người lập = người đang đăng nhập
function signers() {
  const L = (E.S.project.signers || '').split(';').map(x => x.trim()).filter(Boolean);
  return L.length ? L : [`NGƯỜI LẬP\n\n\n\n${E.ME?.()?.name || ''}`, 'NGƯỜI KIỂM TRA', 'NGƯỜI DUYỆT'];
}
function reportHead(title, sub) {
  return `<div class="rp-head"><img class="rp-logo" src="${E.LOGO_SQ}" alt="Hoàng Long – Kiến giá trị, Tạo tương lai"><div class="grow"><div class="rp-lab">${E.esc(E.S.project.orgReport || '')}</div><h2>${title}</h2><div>${sub}</div></div><div class="r">${E.RP.period && E.RP.period !== 'custom' ? `<b class="rp-plh">${periodLabel()}</b><br>` : ''}Kỳ báo cáo: <b>${fmtDate(E.RP.from)} – ${fmtDate(E.RP.to)}</b><br>Lũy kế đến ngày: <b>${fmtDate(E.D)}</b></div></div>`;
}
// dòng có thanh tiến độ: hạng mục | ĐVT | tổng | trong kỳ | lũy kế | còn lại | % + thanh
// dòng có thanh tiến độ: hạng mục | ĐVT | tổng | trong kỳ | lũy kế | còn lại | % + thanh
const qRow = (n, u, o, c) => `<tr><td>${n}</td><td>${u}</td><td class="r">${o.total.toLocaleString('vi-VN')}</td><td class="r">${o.period ? '+' + o.period.toLocaleString('vi-VN') : '–'}</td><td class="r"><b>${o.done.toLocaleString('vi-VN')}</b></td><td class="r">${(o.total - o.done).toLocaleString('vi-VN')}</td><td class="rbar">${E.bar(E.pct(o.done, o.total), c)}<b>${E.pct(o.done, o.total).toFixed(0)}%</b></td></tr>`;
const qHead = '<thead><tr><th>Hạng mục</th><th>ĐVT</th><th class="r">Tổng</th><th class="r">Trong kỳ</th><th class="r">Lũy kế</th><th class="r">Còn lại</th><th>% lũy kế</th></tr></thead>';
// khối lượng thi công của 1 cầu, có số trong kỳ
const BROWS = [['pile', 'Cọc khoan nhồi', 'cọc'], ['cap', 'Bệ mố/trụ', 'bệ'], ['body', 'Thân mố/trụ', 'đốt'], ['capbeam', 'Xà mũ', 'phần'], ['cast', 'Đúc dầm tại bãi', 'phiến'], ['girder', 'Lắp dầm', 'phiến'], ['deck', 'Bản mặt cầu', 'nhịp']];
// kỳ báo cáo: ngày / tuần (thứ Hai – Chủ nhật) / tháng; lũy kế tính đến cuối kỳ (không quá hôm nay)
// kỳ báo cáo: ngày / tuần (thứ Hai – Chủ nhật) / tháng; lũy kế tính đến cuối kỳ (không quá hôm nay)
const monday = d => addDays(d, -((new Date(d + 'T00:00:00Z').getUTCDay() + 6) % 7));
const isoWeek = d => {
  const t = new Date(d + 'T00:00:00Z');
  t.setUTCDate(t.getUTCDate() + 3 - (t.getUTCDay() + 6) % 7);
  const y = t.getUTCFullYear(),
    w1 = new Date(Date.UTC(y, 0, 4));
  return [1 + Math.round(((t - w1) / 864e5 - 3 + (w1.getUTCDay() + 6) % 7) / 7), y];
};
function periodLabel() {
  if (E.RP.period === 'day') return 'Ngày ' + fmtDate(E.RP.from);
  if (E.RP.period === 'week') {
    const [w, y] = isoWeek(E.RP.from);
    return `Tuần ${w}/${y} (${fmtDate(E.RP.from).slice(0, 5)} – ${fmtDate(E.RP.to).slice(0, 5)})`;
  }
  if (E.RP.period === 'month') return 'Tháng ' + E.RP.from.slice(5, 7) + '/' + E.RP.from.slice(0, 4);
  return `${fmtDate(E.RP.from)} – ${fmtDate(E.RP.to)}`;
}
function setPeriod(kind, anchor = E.D) {
  E.RP.period = kind;
  if (kind === 'day') E.RP.from = E.RP.to = anchor;else if (kind === 'week') {
    E.RP.from = monday(anchor);
    E.RP.to = addDays(E.RP.from, 6);
  } else if (kind === 'month') {
    E.RP.from = anchor.slice(0, 8) + '01';
    const n = new Date(Date.UTC(+anchor.slice(0, 4), +anchor.slice(5, 7), 0)).getUTCDate();
    E.RP.to = anchor.slice(0, 8) + String(n).padStart(2, '0');
  }
  if (kind !== 'custom') {
    const t = todayISO(),
      nd = E.RP.to < t ? E.RP.to : t;
    if (nd !== E.D) {
      E.D = nd;
      E.$('#viewDate').value = E.D;
      E.recompute(false);
    }
  }
  renderReport();
}
function renderReport() {
  renderReport0();
  try {
    reportExtras();
  } catch (e) {
    console.warn(e);
  }
}
function renderReport0() {
  if (!E.RP.period) {
    E.RP.period = 'month';
    E.RP.from = E.D.slice(0, 8) + '01';
    const n = new Date(Date.UTC(+E.D.slice(0, 4), +E.D.slice(5, 7), 0)).getUTCDate();
    E.RP.to = E.D.slice(0, 8) + String(n).padStart(2, '0');
  }
  if (!E.RP.to) E.RP.to = E.D;
  if (!E.RP.from) E.RP.from = E.D.slice(0, 8) + '01';
  if (!E.RP.mode) E.RP.mode = E.MIXED() ? 'total' : 'all';
  if (E.RP.mode === 'total' && !E.MIXED()) E.RP.mode = 'all';
  if (E.RP.mode === 'multi' && !E.canMulti()) E.RP.mode = '';
  if (!E.RP.mode) E.RP.mode = E.MIXED() ? 'total' : 'all';
  if (E.RP.mode.startsWith('x:') && !E.XIDS.includes(E.RP.mode.slice(2))) E.RP.mode = 'all';
  if (E.RP.mode === 'one' && E.MIXED() && E.LIN()) E.RP.mode = 'x:' + E.PRIM(E.S.active);
  if (E.RP.mode.startsWith('x:') && E.isSec(E.RP.mode.slice(2))) E.RP.mode = 'x:' + E.PRIM(E.RP.mode.slice(2));
  const bar_ = `<div class="no-print tbl-actions rp-bar">
    ${E.TUNP() ? '' : `<select id="rpMode">${E.MIXED() ? `<option value="total" ${E.RP.mode === 'total' ? 'selected' : ''}>📋 Báo cáo tổng thể (hầm, cầu, đường)</option>` : ''}<option value="all" ${E.RP.mode === 'all' ? 'selected' : ''}>📊 Báo cáo ${E.NB()} cầu</option><option value="one" ${E.RP.mode === 'one' ? 'selected' : ''}>🌉 Báo cáo từng cầu</option>${E.XIDS.filter(id => !E.isSec(id)).map(id => `<option value="x:${id}" ${E.RP.mode === 'x:' + id ? 'selected' : ''}>${E.KIND(E.S.bridges[id].config) === 'road' ? '🛣️' : '🚇'} Báo cáo ${E.esc(E.S.bridges[id].config.name)}</option>`).join('')}</select>`}
    ${E.RP.mode === 'one' && !E.TUNP() ? `<select id="rpBridge">${BRIDGE_IDS.map(id => `<option value="${id}" ${id === E.S.active ? 'selected' : ''}>${E.esc(E.S.bridges[id].config.name)}</option>`).join('')}</select>` : ''}
    <span class="rp-period"><span class="seg">${[['day', 'Ngày'], ['week', 'Tuần'], ['month', 'Tháng'], ['custom', 'Tùy chọn']].map(([k, n]) => `<button data-act="rpPer" data-k="${k}" class="${E.RP.period === k ? 'on' : ''}">${n}</button>`).join('')}</span>
      ${E.RP.period !== 'custom' ? `<button class="btn ghost sm" data-act="rpPrev" title="Kỳ trước">◀</button><span class="rp-pl">${periodLabel()}</span><button class="btn ghost sm" data-act="rpNext" title="Kỳ sau">▶</button>` : ''}</span>
    ${E.RP.period === 'custom' ? `<label class="dt">Từ <input type="date" id="rpFrom" value="${E.RP.from}"></label><label class="dt">đến <input type="date" id="rpTo" value="${E.RP.to}"></label>` : ''}
    <button class="btn" data-act="print" title="In hoặc lưu PDF (A4 ngang)">🖨️ In / PDF</button><button class="btn ghost" data-act="${E.RP.mode === 'multi' ? 'mpXlsx' : 'rpXlsx'}">⬇ Excel báo cáo</button>${E.RP.mode === 'one' && !E.TUNP() ? '<button class="btn ghost" data-act="snap">📷 Chụp hình mô hình</button>' : ''}
    ${E.RP.mode !== 'multi' ? `<label class="chk sm"><input type="checkbox" id="rpCharts" ${E.RP.charts !== false ? 'checked' : ''}> Biểu đồ</label><button class="btn ghost sm" data-act="rpSnap3d" title="Chèn ảnh đang hiện ở tab Mô hình 3D vào báo cáo">📷 ${E.RP.img3d ? 'Chụp lại' : 'Chèn'} ảnh 3D</button>${E.RP.img3d ? '<button class="btn ghost sm" data-act="rpNo3d">✕ Bỏ ảnh 3D</button>' : ''}` : ''}
    ${E.canMulti() && E.ONLINE !== null && E.regList().length > 1 ? `<button class="btn ${E.RP.mode === 'multi' ? '' : 'ghost'} sm" data-act="rpMulti">🗂 ${E.RP.mode === 'multi' ? 'Về báo cáo dự án đang mở' : 'Báo cáo nhiều dự án'}</button>` : ''}</div>`;
  if (E.RP.mode === 'multi') {
    renderMultiReport(bar_);
    return;
  }
  if (E.TUNP()) {
    E.renderTunnelReport(bar_);
    return;
  }
  if (E.RP.mode.startsWith('x:') && E.S.bridges[E.RP.mode.slice(2)]) {
    E.renderTunnelReport(bar_, E.TUBES(E.RP.mode.slice(2)));
    return;
  }
  if (E.RP.mode === 'total') {
    E.renderTotalReport(bar_);
    return;
  }
  const sg = signers();
  const sign = sg.length ? `<div class="sign" style="grid-template-columns:repeat(${sg.length},1fr)">${sg.map(x => `<div>${E.esc(x).replace(/\n/g, '<br>')}${x.includes('\n') ? '' : '<br><br><br>'}</div>`).join('')}</div>` : '';
  if (E.RP.mode === 'all') {
    const rows = BRIDGE_IDS.map(id => ({
      id,
      c: E.S.bridges[id].config,
      s: E.bridgeStats(id),
      Q: E.buildQty(id),
      q: E.testQty(id, E.RP.from, E.RP.to),
      w: E.warningsFor(id)
    }));
    const TT = E.qtyTotals(BRIDGE_IDS, E.RP.from, E.RP.to);
    const sumQ = k => rows.reduce((a, r) => ({
      total: a.total + r.Q[k].total,
      done: a.done + r.Q[k].done,
      period: a.period + r.Q[k].period
    }), {
      total: 0,
      done: 0,
      period: 0
    });
    const allW = rows.flatMap(r => r.w),
      late = allW.filter(w => w.level === 'late');
    const projPct = rows.reduce((a, r) => a + r.s.project, 0) / rows.length;
    const cellQ = (o, c) => `${E.cellP(o.done, o.total, c)}${o.period ? `<div class="tiny inper">+${o.period} trong kỳ</div>` : ''}`;
    setHTML(E.$('#rpBody'), bar_ + `<div id="report" class="report">
     ${reportHead(`BÁO CÁO TIẾN ĐỘ${E.PTX()} ${E.NB()} CẦU${E.S.project.shortName ? ' – ' + E.esc(E.S.project.shortName.toUpperCase()) : ''}`, E.esc(E.S.project.projectName))}
     <div class="rp-kpis"><div><b>${projPct.toFixed(1)}%</b><span>hoàn thành TB ${E.NB()} cầu</span></div><div><b>${sumQ('pile').done}/${sumQ('pile').total}</b><span>cọc khoan nhồi</span></div><div><b>${sumQ('girder').done}/${sumQ('girder').total}</b><span>dầm đã lắp</span></div>
       <div><b>${TT.sec.done}/${TT.sec.total}</b><span>mặt cắt siêu âm</span></div><div><b>${TT.pda.done}/${TT.pda.total}</b><span>cọc PDA</span></div><div class="${late.length ? 'bad' : 'good'}"><b>${late.length}</b><span>cảnh báo quá hạn</span></div></div>
     <h3>1. Tiến độ thi công các hạng mục</h3>
     <table class="grid compact rpt"><thead><tr><th>Cầu</th><th>% HT</th>${BROWS.map(([, n]) => `<th>${n}</th>`).join('')}</tr></thead><tbody>
     ${rows.map(r => `<tr><td><b>${E.esc(r.c.name)}</b></td><td class="rbar">${E.bar(r.s.project)}<b>${r.s.project.toFixed(0)}%</b></td>${BROWS.map(([k]) => `<td>${cellQ(r.Q[k], k === 'cast' ? E.col('cast') : '')}</td>`).join('')}</tr>`).join('')}</tbody>
     <tfoot><tr><td><b>Cộng</b></td><td class="rbar"><b>${projPct.toFixed(0)}%</b></td>${BROWS.map(([k]) => `<td>${cellQ(sumQ(k), k === 'cast' ? E.col('cast') : '')}</td>`).join('')}</tr></tfoot></table>
     <h3>2. Tiến độ thí nghiệm cọc</h3>
     <table class="grid compact rpt"><thead><tr><th>Cầu</th><th>Cọc đã thi công</th><th>Siêu âm (cọc)</th><th>Siêu âm (mặt cắt)</th><th>PDA (cọc)</th><th>Khoan mùn (cọc)</th><th>Cảnh báo</th></tr></thead><tbody>
     ${rows.map(r => {
      const wl = r.w.filter(x => x.level === 'late').length;
      return `<tr><td><b>${E.esc(r.c.name)}</b></td>${['built', 'sa', 'sec', 'pda', 'km'].map(k => `<td>${cellQ(r.q[k], k === 'built' ? '' : E.BLUE)}</td>`).join('')}<td class="c">${r.w.length ? `<span class="wbadge ${wl ? 'late' : 'due'}">${wl ? '⚠ ' + wl : '⏳ ' + r.w.length}</span>` : '<span class="okmark">✔</span>'}</td></tr>`;
    }).join('')}</tbody>
     <tfoot><tr><td><b>Cộng</b></td>${['built', 'sa', 'sec', 'pda', 'km'].map(k => `<td>${cellQ(TT[k], k === 'built' ? '' : E.BLUE)}</td>`).join('')}<td class="c"><b>${late.length}</b></td></tr></tfoot></table>
     <h3>3. Cảnh báo chậm (${allW.length}: quá hạn ${late.length}, sắp đến hạn ${allW.length - late.length})</h3>
     ${E.warnListHTML(allW, true)}
     <p class="small muted">Quy tắc cảnh báo: siêu âm ${E.CHECK_RULES.saDays} ngày sau khi hoàn thiện cọc cuối của mố/trụ; PDA ${E.CHECK_RULES.pdaDays} ngày tính từ cọc đầu tiên của mố/trụ chỉ định (cọc PDA mặc định là cọc thi công đầu tiên); khoan mùn phải theo kịp tỷ lệ cọc đã thi công.</p>
     ${sign}</div>`);
    return;
  }
  const id = E.S.active,
    q = E.testQty(id, E.RP.from, E.RP.to),
    Q = E.buildQty(id),
    w = E.warningsFor(id),
    s = E.stats();
  const late = w.filter(x => x.level === 'late').length,
    sm = (st, d) => `${d}`;
  const inPeriod = [];
  for (const c of E.comps) {
    const p = E.PROG[c.code],
      k = E.CAST[c.code];
    if (E.inP(p, E.RP.from, E.RP.to)) inPeriod.push({
      c,
      date: p.date,
      what: c.type === 'girder' ? 'Lắp dầm' : 'Thi công'
    });
    if (c.type === 'girder' && E.inP(k, E.RP.from, E.RP.to)) inPeriod.push({
      c,
      date: k.date,
      what: 'Đúc dầm'
    });
  }
  inPeriod.sort((a, b) => a.date.localeCompare(b.date) || a.c.code.localeCompare(b.c.code, 'vi', {
    numeric: true
  }));
  const two = rr => {
    const h = Math.ceil(rr.length / 2);
    return rr.slice(0, h).map((r, i) => `<tr>${r}${rr[i + h] || `<td colspan=${(r.match(/<td/g) || []).length}></td>`}</tr>`).join('');
  };
  const f = a => a[1] ? `${a[0]}/${a[1]}` : '–';
  const BR = E.S.bridges[id];
  const saSup = sp => {
    const n = pileNames(sp);
    const d = n.filter(p => doneAt(BR.sa?.[p], E.D)).length;
    return [d, n.length];
  };
  setHTML(E.$('#rpBody'), bar_ + `<div id="report" class="report">
   ${reportHead('BÁO CÁO TIẾN ĐỘ' + E.PTX() + ' – ' + E.esc(E.CF.name.toUpperCase()), E.esc(E.S.project.projectName) + ' · Lý trình ' + E.esc(E.CF.km))}
   <div class="rp-kpis"><div><b>${s.project.toFixed(1)}%</b><span>hoàn thành cầu</span></div><div><b>${Q.pile.done}/${Q.pile.total}</b><span>cọc khoan nhồi</span></div><div><b>${Q.girder.done}/${Q.girder.total}</b><span>dầm đã lắp${Q.yard ? ` · ${Q.yard} tại bãi` : ''}</span></div>
     <div><b>${q.sec.done}/${q.sec.total}</b><span>mặt cắt siêu âm</span></div><div><b>${q.pda.done}/${q.pda.total}</b><span>cọc PDA</span></div><div class="${late ? 'bad' : 'good'}"><b>${late}</b><span>cảnh báo quá hạn</span></div></div>
   <div class="rp-2col"><div><h3>1. Tiến độ thi công các hạng mục</h3><table class="grid compact rpt">${qHead}<tbody>${BROWS.map(([k, n, u]) => qRow(n, u, Q[k], k === 'cast' ? E.col('cast') : '')).join('')}</tbody></table></div>
   <div><h3>2. Tiến độ thí nghiệm cọc</h3><table class="grid compact rpt">${qHead}<tbody>${qRow('Cọc đã thi công', 'cọc', q.built)}${E.QROWS.map(([k, n, u]) => qRow(n, u, q[k], E.BLUE)).join('')}</tbody></table>
     <h4>Cọc PDA</h4>${E.pdaRowsHTML([id], true)}</div></div>
   <h3>3. Cảnh báo chậm (${w.length})</h3>${E.warnListHTML(w, false)}
   ${E.reportImg ? `<img class="rp-img" src="${E.reportImg}" alt="Hình mô hình 3D">` : ''}
   <h3>4. Tình hình theo mố, trụ (thực hiện / tổng)</h3>
   <table class="grid compact"><thead><tr><th>Mố/trụ</th><th>Cọc</th><th>Siêu âm</th><th>Bệ</th><th>Thân</th><th>Xà mũ</th><th>Mố/trụ</th><th>Cọc</th><th>Siêu âm</th><th>Bệ</th><th>Thân</th><th>Xà mũ</th></tr></thead><tbody>
   ${two(E.sortedSupports(E.CF).map(sp => `<td><b>${sp.id}</b></td><td>${f(E.cnt(sp.id, 'pile'))}</td><td>${f(saSup(sp))}</td><td>${f(E.cnt(sp.id, 'cap'))}</td><td>${f(E.cnt(sp.id, 'body'))}</td><td>${f(E.cnt(sp.id, 'capbeam'))}</td>`))}</tbody></table>
   <h3>5. Dầm và bản mặt cầu theo nhịp</h3>
   <table class="grid compact"><thead><tr><th>Nhịp</th>${E.CF.spans.map(sp => `<th class="c">${sp.id}</th>`).join('')}</tr></thead><tbody>
   <tr><td>Dầm đã đúc</td>${E.CF.spans.map(sp => {
    const gs = E.comps.filter(c => c.loc === sp.id && c.type === 'girder');
    return `<td class="c">${gs.filter(c => E.stOf(c.code) !== 'none').length}/${gs.length}</td>`;
  }).join('')}</tr>
   <tr><td>Dầm đã lắp</td>${E.CF.spans.map(sp => {
    const gs = E.comps.filter(c => c.loc === sp.id && c.type === 'girder');
    return `<td class="c">${gs.filter(c => E.stOf(c.code) === 'done').length}/${gs.length}</td>`;
  }).join('')}</tr>
   <tr><td>Bản mặt cầu</td>${E.CF.spans.map(sp => `<td class="c">${f(E.cnt(sp.id, 'deck'))}</td>`).join('')}</tr></tbody></table>
   <h3>6. Cấu kiện thi công trong kỳ (${inPeriod.length})</h3>
   ${inPeriod.length ? `<table class="grid compact small"><thead><tr><th>Ngày</th><th>Mã</th><th>Công việc</th><th>Ngày</th><th>Mã</th><th>Công việc</th></tr></thead><tbody>
     ${two(inPeriod.map(r => `<td>${fmtDate(r.date)}</td><td>${r.c.code}</td><td>${r.what} ${E.esc(CAT_NAME[r.c.cat].toLowerCase())}</td>`))}</tbody></table>` : '<p class="muted">Không có cấu kiện thi công trong kỳ.</p>'}
   ${sign}</div>`);
}

// ================================================================ CÀI ĐẶT
// ================================================================ BÁO CÁO NÂNG CAO (v5.22): biểu đồ, đường cong S, ảnh 3D, Excel, nhiều dự án
// % hoàn thành 1 hạng mục (cầu / hầm – gộp các ống / đường) tại ngày d
function itemPct(id, d = E.D) {
  const c = E.S.bridges[id].config;
  if (E.KIND(c) === 'bridge') {
    const b = E.S.bridges[id],
      m = E.modelOf(id);
    return E.statsFor(m.comps, evaluate(m.comps, b.prog, b.cast, d).st).project;
  }
  return E.combState(E.TUBES(id).map(t => tunnelState(E.S.bridges[t].config, E.S.bridges[t], d))).project;
}
// danh sách hạng mục + % chung của dự án đang mở: hầm từng hầm, cầu trung bình các cầu, đường; dự án hầm: trung bình các hầm
// danh sách hạng mục + % chung của dự án đang mở: hầm từng hầm, cầu trung bình các cầu, đường; dự án hầm: trung bình các hầm
function projItems(d = E.D) {
  const ids = E.TUNP() ? BRIDGE_IDS.filter(id => !E.isSec(id)) : [...E.XOF('tunnel'), ...BRIDGE_IDS, ...E.XOF('road')];
  const items = ids.map(id => {
    const c = E.S.bridges[id].config;
    return {
      id,
      name: c.name,
      kind: E.TUNP() ? 'tunnel' : E.KIND(c),
      pct: itemPct(id, d)
    };
  });
  const br = items.filter(i => i.kind === 'bridge'),
    groups = [...items.filter(i => i.kind === 'tunnel'), ...(br.length ? [{
      pct: br.reduce((a, i) => a + i.pct, 0) / br.length
    }] : []), ...items.filter(i => i.kind === 'road')];
  return {
    items,
    overall: groups.length ? groups.reduce((a, g) => a + g.pct, 0) / groups.length : 0
  };
}
// đường cong S: % chung cuối mỗi tháng (thực tế) + kế hoạch dạng chữ S theo ngày khởi công – hoàn thành (Cài đặt → Dự án)
// đường cong S: % chung cuối mỗi tháng (thực tế) + kế hoạch dạng chữ S theo ngày khởi công – hoàn thành (Cài đặt → Dự án)
function sCurveData() {
  let first = '';
  for (const id of E.ALLIDS()) for (const kd of E.KINDS) for (const e of Object.values(E.S.bridges[id][kd] || {})) if (e?.date && e.date <= E.D && (!first || e.date < first)) first = e.date;
  const ps = E.S.project.planStart || '',
    pe = E.S.project.planEnd || '';
  let st = [first, ps].filter(Boolean).sort()[0];
  if (!st) return null;
  const pts = [];
  let y = +st.slice(0, 4),
    m = +st.slice(5, 7);
  const endD = pe && pe > E.D ? pe : E.D;
  while (pts.length < 60) {
    const last = new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10),
      d = last > endD ? endD : last;
    pts.push({
      d,
      act: d <= E.D ? projItems(d).overall : null
    });
    if (d >= endD) break;
    if (++m > 12) {
      m = 1;
      y++;
    }
  }
  if (E.D < endD && !pts.some(p => p.d === E.D)) {
    pts.push({
      d: E.D,
      act: projItems(E.D).overall
    });
    pts.sort((a, b) => a.d.localeCompare(b.d));
  }
  if (ps && pe && pe > ps) {
    const T = daysBetween(ps, pe),
      sg = x => 1 / (1 + Math.exp(-10 * (x - 0.5))),
      a0 = sg(0),
      a1 = sg(1);
    for (const p of pts) {
      const x = Math.max(0, Math.min(1, daysBetween(ps, p.d) / T));
      p.plan = 100 * (sg(x) - a0) / (a1 - a0);
    }
  }
  return pts;
}
const SVGW = 640;
function barSVG(rows, title) {
  // rows: [{ name, pct, c?, mark? }] – thanh ngang 0–100 %
  const H = 22,
    lw = 190,
    w = SVGW - lw - 60,
    h = rows.length * H + 30;
  return `<svg class="rp-svg" viewBox="0 0 ${SVGW} ${h}" width="100%" style="max-width:${SVGW}px"><text x="0" y="13" font-size="12" font-weight="700" fill="#0b3b66">${E.esc(title)}</text>
    ${[0, 25, 50, 75, 100].map(v => `<line x1="${lw + w * v / 100}" y1="20" x2="${lw + w * v / 100}" y2="${h - 6}" stroke="#e2e8f0"/><text x="${lw + w * v / 100}" y="${h}" font-size="9" fill="#64748b" text-anchor="middle">${v}%</text>`).join('')}
    ${rows.map((r, i) => {
    const y0 = 22 + i * H;
    return `<text x="${lw - 6}" y="${y0 + 13}" font-size="11" fill="#1e293b" text-anchor="end">${E.esc(r.name.length > 30 ? r.name.slice(0, 29) + '…' : r.name)}</text>
      <rect x="${lw}" y="${y0 + 3}" width="${Math.max(0, w * Math.min(100, r.pct) / 100)}" height="${H - 8}" rx="3" fill="${r.c || '#2563eb'}"/>
      ${r.mark != null ? `<line x1="${lw + w * r.mark / 100}" y1="${y0}" x2="${lw + w * r.mark / 100}" y2="${y0 + H - 2}" stroke="#111827" stroke-width="2"/>` : ''}
      <text x="${lw + w * Math.min(100, r.pct) / 100 + 4}" y="${y0 + 13}" font-size="11" font-weight="700" fill="#1e293b">${r.pct.toFixed(1)}%</text>`;
  }).join('')}</svg>`;
}
function sCurveSVG(pts) {
  const W = SVGW,
    H = 260,
    L = 40,
    R = 16,
    T = 28,
    B = 38,
    n = pts.length,
    t0 = pts[0].d,
    span = Math.max(1, daysBetween(t0, pts[n - 1].d)),
    x = i => L + (W - L - R) * (n > 1 ? daysBetween(t0, pts[i].d) / span : 0.5),
    y = v => T + (H - T - B) * (1 - v / 100);
  const path = k => pts.map((p, i) => p[k] == null ? null : [x(i), y(p[k])]).filter(Boolean).map((q, i) => (i ? 'L' : 'M') + q[0].toFixed(1) + ' ' + q[1].toFixed(1)).join(' ');
  const hasPlan = pts.some(p => p.plan != null),
    last = [...pts].reverse().find(p => p.act != null),
    step = Math.ceil(n / 12);
  return `<svg class="rp-svg" viewBox="0 0 ${W} ${H}" width="100%" style="max-width:${W}px"><text x="0" y="13" font-size="12" font-weight="700" fill="#0b3b66">Đường cong S – % hoàn thành chung lũy kế theo tháng</text>
    ${[0, 25, 50, 75, 100].map(v => `<line x1="${L}" y1="${y(v)}" x2="${W - R}" y2="${y(v)}" stroke="#e2e8f0"/><text x="${L - 5}" y="${y(v) + 3}" font-size="9" fill="#64748b" text-anchor="end">${v}%</text>`).join('')}
    ${pts.map((p, i) => i % step && i !== n - 1 || i === n - 2 && daysBetween(p.d, pts[n - 1].d) < 20 ? '' : `<text x="${x(i)}" y="${H - B + 14}" font-size="9" fill="#64748b" text-anchor="middle">${p.d.slice(5, 7)}/${p.d.slice(2, 4)}</text>`).join('')}
    ${hasPlan ? `<path d="${path('plan')}" fill="none" stroke="#64748b" stroke-width="2" stroke-dasharray="6 4"/>` : ''}
    <path d="${path('act')}" fill="none" stroke="#d62828" stroke-width="2.5"/>
    ${last ? `<circle cx="${x(pts.indexOf(last))}" cy="${y(last.act)}" r="4" fill="#d62828"/><text x="${x(pts.indexOf(last)) - 6}" y="${y(last.act) - 8}" font-size="11" font-weight="700" fill="#d62828" text-anchor="end">${last.act.toFixed(1)}%${last.plan != null ? ` (KH ${last.plan.toFixed(1)}%)` : ''}</text>` : ''}
    <g font-size="10" fill="#1e293b"><line x1="${L}" y1="${H - 8}" x2="${L + 22}" y2="${H - 8}" stroke="#d62828" stroke-width="2.5"/><text x="${L + 26}" y="${H - 5}">Thực tế</text>
    ${hasPlan ? `<line x1="${L + 90}" y1="${H - 8}" x2="${L + 112}" y2="${H - 8}" stroke="#64748b" stroke-width="2" stroke-dasharray="6 4"/><text x="${L + 116}" y="${H - 5}">Kế hoạch (${fmtDate(E.S.project.planStart)} – ${fmtDate(E.S.project.planEnd)})</text>` : `<text x="${L + 90}" y="${H - 5}" fill="#64748b">Chưa có đường kế hoạch – nhập ngày khởi công / hoàn thành ở Cài đặt → Dự án</text>`}</g></svg>`;
}
const KIND_IC = {
  bridge: '🌉',
  tunnel: '🚇',
  road: '🛣️'
};
function reportExtras() {
  const rp = E.$('#report');
  if (!rp || E.RP.mode === 'multi') return;
  let html = '';
  if (E.RP.charts !== false) {
    const P_ = projItems(),
      sc = sCurveData();
    html += `<h3 class="rp-x">Phụ lục – Biểu đồ tiến độ (đến ${fmtDate(E.D)}: hoàn thành chung ${P_.overall.toFixed(1)}%)</h3><div class="rp-charts">
      ${barSVG(P_.items.map(i => ({
      name: (KIND_IC[i.kind] || '') + ' ' + i.name,
      pct: i.pct,
      c: i.kind === 'bridge' ? '#d62828' : i.kind === 'tunnel' ? '#7c3aed' : '#0f766e'
    })), '% hoàn thành từng hạng mục')}
      ${sc ? sCurveSVG(sc) : ''}
      ${E.CTR_ON() ? (rows => rows.length ? barSVG(rows.map(r => ({
      name: CTR[r.k].n,
      pct: r.p ?? 0,
      c: CTR[r.k].c,
      mark: r.exp ?? null
    })), '% hoàn thành theo nhà thầu (vạch đen = phải đạt theo kế hoạch)') : '')(E.ctrStats()) : ''}</div>`;
  }
  if (E.RP.img3d) html += `<h3 class="rp-x">Ảnh mô hình 3D (${fmtDate(E.D)})</h3><img class="rp-img" src="${E.RP.img3d}" alt="Mô hình 3D">`;
  if (!html) return;
  const box = document.createElement('div');
  box.className = 'rp-extra';
  setHTML(box, html);
  const sign = rp.querySelector('.sign');
  if (sign) rp.insertBefore(box, sign);else rp.appendChild(box);
}
function snap3D() {
  const v = E.MIXED() && E.RV ? E.RV : E.LIN() ? E.TV : E.viewer;
  if (!v?.renderer) {
    E.toast('Mở tab Mô hình 3D (Toàn tuyến), chọn góc nhìn rồi bấm lại.', 4500);
    return;
  }
  try {
    v.renderer.render(v.scene, v.camera);
    E.RP.img3d = v.renderer.domElement.toDataURL('image/jpeg', 0.88);
    renderReport();
    E.toast('Đã chèn ảnh 3D vào báo cáo');
  } catch (e) {
    E.toast('Không chụp được: ' + e.message);
  }
}
// ---- Excel báo cáo (nhiều sheet)
// ---- Excel báo cáo (nhiều sheet)
function reportXLSX() {
  const P_ = projItems(),
    sc = sCurveData() || [],
    stamp = E.D.replace(/-/g, '');
  const head = t => [[E.S.project.orgReport || ''], [t], [E.S.project.projectName], [`Đến ngày ${fmtDate(E.D)} · kỳ báo cáo ${fmtDate(E.RP.from)} – ${fmtDate(E.RP.to)}`], []];
  const sheets = [{
    name: 'Tong hop',
    rows: [...head('BÁO CÁO TIẾN ĐỘ TỔNG HỢP'), ['STT', 'Hạng mục', 'Loại', '% hoàn thành'], ...P_.items.map((i, k) => [k + 1, i.name, {
      bridge: 'Cầu',
      tunnel: 'Hầm',
      road: 'Đường'
    }[i.kind], +i.pct.toFixed(2)]), ['', 'HOÀN THÀNH CHUNG', '', +P_.overall.toFixed(2)]],
    widths: [6, 40, 10, 14]
  }];
  if (sc.length) sheets.push({
    name: 'Duong cong S',
    rows: [...head('ĐƯỜNG CONG S'), ['Ngày (cuối tháng)', '% thực tế lũy kế', '% kế hoạch'], ...sc.map(p => [fmtDate(p.d), p.act == null ? '' : +p.act.toFixed(2), p.plan == null ? '' : +p.plan.toFixed(2)])],
    widths: [16, 18, 14]
  });
  if (!E.TUNP()) {
    const rows = BRIDGE_IDS.map(id => {
      const c = E.S.bridges[id].config,
        Q = E.buildQty(id);
      return [c.name, c.km, ...['pile', 'cap', 'body', 'capbeam', 'cast', 'girder', 'deck'].flatMap(k => [Q[k].done, Q[k].total, Q[k].period]), +itemPct(id).toFixed(2)];
    });
    if (rows.length) sheets.push({
      name: 'Cau',
      rows: [...head('TIẾN ĐỘ CẦU'), ['Cầu', 'Lý trình', ...['Cọc', 'Bệ', 'Thân (đốt)', 'Xà mũ', 'Dầm đúc', 'Dầm lắp', 'BMC'].flatMap(n => [n + ' – đã TC', n + ' – tổng', n + ' – trong kỳ']), '% HT'], ...rows],
      widths: [22, 16, ...Array(21).fill(9), 9]
    });
  }
  const lin = [...(E.TUNP() ? BRIDGE_IDS : [...E.XOF('tunnel'), ...E.XOF('road')])].flatMap(id => E.TUBES(id).map(t => {
    const c = E.S.bridges[t].config,
      st = tunnelState(c, E.S.bridges[t], E.D, E.RP.from, E.RP.to);
    return itemsOf(c).map(([k]) => [c.name + (c.tubeName && E.TUBES(id).length > 1 ? ' – ' + c.tubeName : ''), E.NM(k), +(st.Q[k].doneLen || 0).toFixed(2), +(st.Q[k].len || 0).toFixed(2), +(st.Q[k].periodLen || 0).toFixed(2), +st.pct(k).toFixed(2)]);
  }).flat());
  if (lin.length) sheets.push({
    name: 'Ham - Duong',
    rows: [...head('TIẾN ĐỘ HẦM / ĐƯỜNG'), ['Hạng mục', 'Công việc', 'Đã thi công (m)', 'Tổng (m)', 'Trong kỳ (m)', '% HT'], ...lin],
    widths: [30, 28, 14, 12, 12, 9]
  });
  const W = [...(E.TUNP() ? [] : BRIDGE_IDS.flatMap(id => E.warningsFor(id).map(w => [E.S.bridges[id].config.name, E.WTAG[w.type] || w.type, w.level === 'late' ? 'Quá hạn' : 'Sắp đến hạn', w.text, w.sub]))), ...[...(E.TUNP() ? BRIDGE_IDS : [...E.XOF('tunnel'), ...E.XOF('road')])].flatMap(id => E.TUBES(id).flatMap(t => {
    const c = E.S.bridges[t].config;
    return E.tunnelWarnings(c, tunnelState(c, E.S.bridges[t], E.D)).map(w => [c.name, 'TRÌNH TỰ', w.level === 'late' ? 'Quá hạn' : 'Lưu ý', w.text, w.sub]);
  })), ...(E.CTR_ON() ? E.ctrWarnings().map(w => ['Nhà thầu', 'CHẬM TIẾN ĐỘ', w.level === 'late' ? 'Chậm' : 'Chậm nhẹ', w.text, '']) : [])];
  sheets.push({
    name: 'Canh bao',
    rows: [...head('CẢNH BÁO'), ['Hạng mục', 'Loại', 'Mức', 'Nội dung', 'Chi tiết'], ...(W.length ? W : [['Không có cảnh báo']])],
    widths: [22, 14, 12, 70, 50]
  });
  if (E.CTR_ON()) sheets.push({
    name: 'Nha thau',
    rows: [...head('TIẾN ĐỘ THEO NHÀ THẦU'), ['Nhà thầu', 'Phạm vi', '% hoàn thành', 'Bắt đầu KH', 'Hoàn thành KH', '% phải đạt', 'Chênh lệch', 'Đánh giá'], ...E.ctrStats().map(r => [CTR[r.k].full, E.ctrScope(r), r.p == null ? '' : +r.p.toFixed(2), fmtDate(r.start), fmtDate(r.end), r.exp == null ? '' : +r.exp.toFixed(2), r.gap == null ? '' : +r.gap.toFixed(2), E.CTR_LV[r.level]?.[1] || ''])],
    widths: [24, 60, 12, 12, 12, 12, 12, 18]
  });
  download(`bao-cao-tien-do_${E.slug(E.S.project.shortName || E.S.project.projectName)}_${stamp}.xlsx`, toXLSX(sheets));
}
// ---- BÁO CÁO NHIỀU DỰ ÁN (chỉ quản trị): đọc dữ liệu từng dự án, tính % bằng cùng công thức
async function loadProjState(pid) {
  if (pid === E.PID) return {
    ...E.S,
    _ids: [...BRIDGE_IDS],
    _xids: [...E.XIDS]
  };
  if (!E.ONLINE) {
    const {
      state
    } = await loadState(E.LKEY(pid)).catch(() => ({}));
    if (!state?.bridges) return null;
    const ids = state.project?.bridgeIds || Object.keys(state.bridges);
    return {
      ...state,
      active: '__none',
      _ids: ids,
      _xids: (state.project?.extraIds || []).filter(x => state.bridges[x] && !ids.includes(x))
    };
  }
  const d = await E.CLOUD.get(E.P.proj(pid));
  if (!d) return null;
  const ids = Array.isArray(d.bridgeIds) && d.bridgeIds.length ? d.bridgeIds : pid === 'main' ? DEFAULT_IDS : [],
    xids = (d.extraIds || []).filter(x => !ids.includes(x));
  const docs = await Promise.all([...ids, ...xids].flatMap(id => [E.CLOUD.get(E.P.br(id, pid)).catch(() => null), E.CLOUD.get(E.P.pg(id, pid)).catch(() => null)]));
  const p = defaultProject(),
    project = {
      ...p,
      ...Object.fromEntries(E.PKEYS.filter(k => d[k] != null && d[k] !== '').map(k => [k, d[k]])),
      rules: {
        ...p.rules,
        ...(d.rules || {})
      }
    };
  const bridges = {},
    def = defaultBridges();
  [...ids, ...xids].forEach((id, i) => {
    const cfg = docs[2 * i]?.config ? E.decCfg(docs[2 * i].config) : def[id]?.config;
    if (!cfg) return;
    bridges[id] = {
      config: cfg
    };
    for (const k of E.KINDS) bridges[id][k] = docs[2 * i + 1]?.[k] || {};
  });
  return {
    project,
    bridges,
    tests: [],
    weights: {
      ...E.DEFAULT_WEIGHTS,
      ...(d.weights || {})
    },
    active: '__none',
    _ids: ids.filter(x => bridges[x]),
    _xids: xids.filter(x => bridges[x])
  };
}
function withState(st, pid, fn) {
  const sv = {
    S: E.S,
    PID: E.PID,
    ids: [...BRIDGE_IDS],
    xids: [...E.XIDS],
    cache: new Map(E.compCache)
  };
  try {
    E.S = st;
    E.PID = pid;
    setBridgeIds(st._ids);
    E.setXIDS(st._xids);
    E.compCache.clear();
    E.CTR_KEY = null;
    E.ctrApply();
    return fn();
  } finally {
    E.S = sv.S;
    E.PID = sv.PID;
    setBridgeIds(sv.ids);
    E.setXIDS(sv.xids);
    E.compCache.clear();
    for (const [k, v] of sv.cache) E.compCache.set(k, v);
    E.CTR_KEY = null;
    E.ctrApply();
  }
}
async function loadMulti() {
  if (E.MP.busy) return;
  E.MP.busy = true;
  renderReport();
  const out = [];
  for (const p of E.regList()) {
    try {
      const st = await loadProjState(p.id);
      if (!st) {
        out.push({
          id: p.id,
          name: p.name || p.id,
          err: 'không đọc được dữ liệu'
        });
        continue;
      }
      const r = withState(st, p.id, () => {
        const P_ = projItems(),
          Pf = projItems(addDays(E.RP.from, -1));
        const warn = (E.TUNP() ? 0 : BRIDGE_IDS.reduce((a, id) => a + E.warningsFor(id).filter(w => w.level === 'late').length, 0)) + (E.CTR_ON() ? E.ctrWarnings().filter(w => w.level === 'late').length : 0);
        return {
          id: p.id,
          name: E.S.project.projectName || p.name,
          short: E.S.project.shortName || '',
          type: E.TUNP() ? 'Hầm' : E.MIXED() ? 'Cầu, hầm, đường' : 'Cầu',
          overall: P_.overall,
          delta: P_.overall - Pf.overall,
          items: P_.items,
          warn
        };
      });
      out.push(r);
    } catch (e) {
      out.push({
        id: p.id,
        name: p.name || p.id,
        err: e.message
      });
    }
  }
  E.MP.data = out;
  E.MP.busy = false;
  E.MP.sel ||= new Set(out.map(x => x.id));
  renderReport();
}
function renderMultiReport(bar_) {
  if (!E.canMulti()) {
    E.RP.mode = '';
    renderReport();
    return;
  }
  if (!E.MP.data && !E.MP.busy) {
    loadMulti();
  }
  // 6.15: lọc / tổng hợp theo trạm phụ trách (Thông tin dự án → Trạm)
  const stOf = id => E.regList().find(p => p.id === id)?.station || 'Chưa gán trạm', tr = E.MP.tram || '';
  const L = (E.MP.data || []).filter(x => E.MP.sel?.has(x.id) && !x.err && (!tr || stOf(x.id) === tr)),
    sg = signers();
  const STS = [...new Set((E.MP.data || []).filter(x => !x.err).map(x => stOf(x.id)))].sort((a, b) => a.localeCompare(b, 'vi'));
  const byST = STS.map(t => { const G = L.filter(x => stOf(x.id) === t); return { t, n: G.length, avg: G.length ? G.reduce((a, x) => a + x.overall, 0) / G.length : 0, d: G.reduce((a, x) => a + x.delta, 0) / (G.length || 1), w: G.reduce((a, x) => a + x.warn, 0) }; }).filter(x => x.n);
  setHTML(E.$('#rpBody'), bar_ + `<div class="no-print mp-sel">${E.MP.busy ? 'Đang tải dữ liệu các dự án…' : (E.MP.data || []).map(x => `<label class="chk"><input type="checkbox" data-mpsel="${E.esc(x.id)}" ${E.MP.sel?.has(x.id) ? 'checked' : ''} ${x.err ? 'disabled' : ''}> ${E.esc(x.name)}${x.err ? ` <span class="late small">(${E.esc(x.err)})</span>` : ''}</label>`).join('') + ' <button class="btn xs ghost" data-act="mpReload">↻ Tải lại</button>'}<label class="small mp-tram">Trạm <select id="mpTram"><option value="">Tất cả trạm</option>${STS.map(t => `<option ${tr === t ? 'selected' : ''}>${E.esc(t)}</option>`).join('')}</select></label></div>
    <div id="report" class="report">${reportHead(tr ? 'BÁO CÁO TIẾN ĐỘ CÁC DỰ ÁN – TRẠM ' + tr.toUpperCase() : 'BÁO CÁO TIẾN ĐỘ CÁC DỰ ÁN', `${L.length} dự án · đến ngày ${fmtDate(E.D)} · kỳ ${fmtDate(E.RP.from)} – ${fmtDate(E.RP.to)}`)}
    ${L.length ? `<h3>1. Tổng hợp</h3><table class="grid compact rpt"><thead><tr><th>#</th><th>Dự án</th><th>Trạm</th><th>Loại</th><th>Số hạng mục</th><th>% hoàn thành</th><th>Tăng trong kỳ</th><th>Cảnh báo quá hạn</th></tr></thead><tbody>
      ${L.map((x, i) => `<tr><td>${i + 1}</td><td><b>${E.esc(x.name)}</b></td><td>${E.esc(stOf(x.id))}</td><td>${x.type}</td><td class="c">${x.items.length}</td><td class="rbar">${E.bar(x.overall)}<b>${x.overall.toFixed(1)}%</b></td><td class="c">${x.delta > 0.05 ? '+' + x.delta.toFixed(1) + '%' : '–'}</td><td class="c ${x.warn ? 'late' : ''}">${x.warn}</td></tr>`).join('')}</tbody></table>
      ${!tr && byST.length > 1 ? `<h4>Tổng hợp theo trạm</h4><table class="grid compact rpt"><thead><tr><th>Trạm</th><th>Số dự án</th><th>% hoàn thành trung bình</th><th>Tăng trong kỳ (trung bình)</th><th>Cảnh báo quá hạn</th></tr></thead><tbody>${byST.map(x => `<tr><td><b>${E.esc(x.t)}</b></td><td class="c">${x.n}</td><td class="rbar">${E.bar(x.avg)}<b>${x.avg.toFixed(1)}%</b></td><td class="c">${x.d > 0.05 ? '+' + x.d.toFixed(1) + '%' : '–'}</td><td class="c ${x.w ? 'late' : ''}">${x.w}</td></tr>`).join('')}</tbody></table>` : ''}
      ${barSVG(L.map(x => ({
    name: x.short || x.name,
    pct: x.overall,
    c: '#2563eb'
  })), '% hoàn thành chung từng dự án')}
      <h3>2. Chi tiết hạng mục</h3>${L.map(x => `<h4>${E.esc(x.name)} – ${x.overall.toFixed(1)}%</h4><table class="grid compact rpt"><thead><tr><th>Hạng mục</th><th>Loại</th><th>% hoàn thành</th></tr></thead><tbody>${x.items.map(i => `<tr><td>${E.esc(i.name)}</td><td>${{
    bridge: 'Cầu',
    tunnel: 'Hầm',
    road: 'Đường'
  }[i.kind]}</td><td class="rbar">${E.bar(i.pct)}<b>${i.pct.toFixed(1)}%</b></td></tr>`).join('')}</tbody></table>`).join('')}` : E.MP.busy ? '' : '<p class="muted">Chọn ít nhất 1 dự án.</p>'}
    ${sg.length ? `<div class="sign" style="grid-template-columns:repeat(${sg.length},1fr)">${sg.map(x => `<div>${E.esc(x).replace(/\n/g, '<br>')}${x.includes('\n') ? '' : '<br><br><br>'}</div>`).join('')}</div>` : ''}</div>`);
}
function multiXLSX() {
  const stOf = id => E.regList().find(p => p.id === id)?.station || 'Chưa gán trạm', tr = E.MP.tram || '';
  const L = (E.MP.data || []).filter(x => E.MP.sel?.has(x.id) && !x.err && (!tr || stOf(x.id) === tr));
  const rows = [[E.S.project.orgReport || ''], [tr ? 'BÁO CÁO TIẾN ĐỘ CÁC DỰ ÁN – TRẠM ' + tr.toUpperCase() : 'BÁO CÁO TIẾN ĐỘ CÁC DỰ ÁN'], [`Đến ngày ${fmtDate(E.D)}`], [], ['STT', 'Dự án', 'Trạm', 'Loại', 'Số hạng mục', '% hoàn thành', 'Tăng trong kỳ (%)', 'Cảnh báo quá hạn'], ...L.map((x, i) => [i + 1, x.name, stOf(x.id), x.type, x.items.length, +x.overall.toFixed(2), +x.delta.toFixed(2), x.warn])];
  const det = [['Dự án', 'Hạng mục', 'Loại', '% hoàn thành'], ...L.flatMap(x => x.items.map(i => [x.name, i.name, {
    bridge: 'Cầu',
    tunnel: 'Hầm',
    road: 'Đường'
  }[i.kind], +i.pct.toFixed(2)]))];
  download(`bao-cao-cac-du-an_${E.D.replace(/-/g, '')}.xlsx`, toXLSX([{
    name: 'Tong hop',
    rows,
    widths: [6, 50, 16, 16, 12, 14, 16, 16]
  }, {
    name: 'Chi tiet',
    rows: det,
    widths: [40, 36, 10, 14]
  }]));
}

// ================================================================ BỔ SUNG (v5.23): tìm cấu kiện · cảnh báo mới · khóa phạm vi nhà thầu
// ---- tìm mã cấu kiện ở mọi cầu / hầm của dự án đang mở
// v5.39: tiến độ tóm tắt các dự án cho Tổng quan phòng thí nghiệm – cùng công thức %, không phụ thuộc kỳ báo cáo
// 6.5: tóm tắt cả công ty – dashboards/company (1 lượt đọc). Mỗi dự án do người nhập liệu dự án đó cập nhật khi lưu (dashPush ở main.js).
//      Dự án đang mở tính ngay trong máy; dự án chưa có tóm tắt mới đọc toàn bộ (chỉ lần đầu, tới khi có người lưu).
function summaryNow() {
  const P_ = projItems(), late = (E.TUNP() ? 0 : BRIDGE_IDS.reduce((a, id) => a + E.warningsFor(id).filter(w => w.level === 'late').length, 0));
  return { name: E.S.project.projectName || '', type: E.TUNP() ? 'Hầm' : E.MIXED() ? 'Cầu, hầm, đường' : 'Cầu', overall: +P_.overall.toFixed(2), n: P_.items.length, warn: late };
}
async function projSummaries() {
  const out = [];
  let dash = null;
  if (E.ONLINE) dash = await E.CLOUD.get('dashboards/company').catch(() => null);
  const D = dash?.projects || {};
  for (const p of E.regList()) {
    if (p.status === 'archived') continue;
    try {
      if (p.id === E.PID) { out.push({ id: p.id, ...summaryNow(), name: E.S.project.projectName || p.name, live: true }); continue; }
      if (D[p.id] && typeof D[p.id].overall === 'number') { out.push({ id: p.id, ...D[p.id], name: D[p.id].name || p.name || p.id, at: D[p.id].at || dash.at || null }); continue; }
      const st = await loadProjState(p.id);
      if (!st) { out.push({ id: p.id, name: p.name || p.id, err: 'không đọc được dữ liệu' }); continue; }
      out.push(withState(st, p.id, () => ({ id: p.id, ...summaryNow(), name: E.S.project.projectName || p.name })));
    } catch (e) { out.push({ id: p.id, name: p.name || p.id, err: /permission/i.test(e.message) ? 'không có quyền xem' : e.message }); }
  }
  return out;
}
export { reportHead, setPeriod, renderReport, snap3D, reportXLSX, multiXLSX, projSummaries, summaryNow };
