// Tự tách từ main.js (v5.38 – GĐ4) bằng công cụ split.mjs: chỉ tải khi mở tab tương ứng.
// Tham chiếu tới biến / hàm còn ở main.js đi qua đối tượng E (getter/setter), giữ nguyên hành vi.
import { isBlockItem, layoutBlocks, fmtKm, segLen, mergeSegs, TNAME, stripSVG, tunnelState, EXT_EXCL, minusSegs, itemsOf } from './tunnel.js';
import { addDays, fmtDate, daysBetween } from './logic.js';
import { BRIDGE_IDS, APP_VERSION } from './data.js';
import { TCOL, RCOL, STATE_COL } from './viz-consts.js';
import { M3, load3d } from './lazy3d.ts';
import { CTR } from './route.js';
import { download, toXLSX } from './io.js';
import { setHTML, insertHTML } from './ui/html';
let E = null;
export function init(env) { E = env; }
function tKpiHTML(st) {
  const Q = st.Q,
    k = (key, extra) => `<div class="ovx-k"><b>${st.pct(key).toFixed(1)}%</b><span>${E.NM(key)} · ${E.fmtM(Q[key].doneLen)}/${E.fmtM(Q[key].len, 0)} m${extra || ''}</span><i class="kb t" style="--c:${E.TCOLS()[key]}"><i style="width:${st.pct(key)}%"></i></i></div>`;
  return `<div class="ovx-k main"><b>${st.project.toFixed(1)}%</b><span>hoàn thành TB ${st.items.length} hạng mục</span><i class="kb"><i style="width:${st.project}%"></i></i></div>
    ${st.items.map(key => k(key, isBlockItem(key) ? ` · ${Q[key].done}/${Q[key].total} block` : '')).join('')}`;
}
// chuỗi sự kiện thi công (ngày, hạng mục, khối lượng m, vị trí)
// chuỗi sự kiện thi công (ngày, hạng mục, khối lượng m, vị trí)
function tEvents(id = E.S.active) {
  const b = E.S.bridges[id],
    cfg = b.config,
    ev = [];
  const ks = E.TK(cfg);
  if (cfg.type !== 'road') for (const bl of layoutBlocks(cfg)) for (const [k, store] of [['lining', b.prog], ['wp', b.wp || {}]]) {
    if (!ks.includes(k)) continue;
    const e = store[bl.code];
    if (e?.done && e.date) ev.push({
      d: e.date,
      k,
      m: bl.e - bl.s,
      where: bl.name,
      code: bl.code
    });
  }
  for (const k of ks.filter(k => !isBlockItem(k))) for (const [eid, e] of Object.entries(b[k] || {})) ev.push({
    d: e.date,
    k,
    m: Math.abs(e.to - e.from),
    where: `${fmtKm(Math.min(e.from, e.to), 0)} – ${fmtKm(Math.max(e.from, e.to), 0)}`,
    id: eid
  });
  return ev.filter(e => e.d && e.d <= E.D).sort((a, b) => b.d.localeCompare(a.d));
}
function renderTOver() {
  // hầm nhiều ống (Hầm An Khê: trái + phải) → 1 hạng mục, khối lượng cộng dồn
  const tubes = E.TUBES(E.S.active),
    sts = tubes.map(id => id === E.S.active ? E.TST : E.tubeState(id)),
    st = E.combState(sts),
    cfg = E.S.bridges[tubes[0]].config;
  const tn = id => E.S.bridges[id].config.tubeName || E.S.bridges[id].config.name;
  const ev = tubes.flatMap(id => tEvents(id).map(e => tubes.length > 1 ? {
    ...e,
    where: tn(id) + ' · ' + e.where
  } : e));
  const warns = tubes.flatMap((id, i) => E.tunnelWarnings(E.S.bridges[id].config, sts[i]).map(w => tubes.length > 1 ? {
    ...w,
    text: tn(id) + ': ' + w.text
  } : w));
  const last7 = ev.filter(e => e.d >= addDays(E.D, -6));
  // sản lượng 14 ngày gần nhất (m/ngày) – cột nhóm
  const days = Array.from({
    length: 14
  }, (_, i) => addDays(E.D, i - 13));
  const TIT = E.TI(cfg);
  const per = days.map(d => Object.fromEntries(TIT.map(([k]) => [k, ev.filter(e => e.d === d && e.k === k).reduce((a, e) => a + e.m, 0)])));
  const mx = Math.max(12, ...per.flatMap(o => Object.values(o)));
  const CW = 560,
    CH = 200,
    L = 34,
    Bt = 22,
    Tp = 8,
    cw = (CW - L - 6) / 14,
    bw = (cw - 6) / TIT.length;
  const Y = v => Tp + (1 - v / mx) * (CH - Tp - Bt);
  const c1 = `<svg viewBox="0 0 ${CW} ${CH}" class="sc-svg">${[0, mx / 2, mx].map(t => `<line x1="${L}" x2="${CW - 4}" y1="${Y(t)}" y2="${Y(t)}" class="gl"/><text x="${L - 4}" y="${Y(t) + 4}" text-anchor="end" class="ax">${Math.round(t)}</text>`).join('')}
    ${per.map((o, i) => `<g class="hov"><title>${fmtDate(days[i])}\n${TIT.map(([k, n]) => `${n}: ${E.fmtM(o[k])} m`).join('\n')}</title>${TIT.map(([k], j) => o[k] ? `<rect x="${L + i * cw + 3 + j * bw}" y="${Y(o[k])}" width="${bw - 1}" height="${CH - Bt - Y(o[k])}" fill="${E.TCOLS()[k]}"/>` : '').join('')}<rect x="${L + i * cw}" y="${Tp}" width="${cw}" height="${CH - Tp - Bt}" fill="transparent"/>${i % 2 ? '' : `<text x="${L + i * cw + cw / 2}" y="${CH - 6}" text-anchor="middle" class="ax">${fmtDate(days[i]).slice(0, 5)}</text>`}</g>`).join('')}</svg>`;
  // lũy kế (%) theo thời gian
  const evA = ev.slice().sort((a, b) => a.d.localeCompare(b.d));
  let c2 = '<p class="muted small">Chưa có số liệu thi công có ngày.</p>';
  if (evA.length) {
    const a = addDays(evA[0].d, -1),
      n = Math.max(1, daysBetween(a, E.D)),
      step = Math.max(1, Math.ceil(n / 60));
    const ds = [];
    for (let i = 0; i <= n; i += step) ds.push(addDays(a, i));
    if (ds[ds.length - 1] !== E.D) ds.push(E.D);
    const pre = Object.fromEntries(TIT.map(([k]) => [k, isBlockItem(k) ? st.blocks.filter(b => b.pre && st[k].get(b.code)).reduce((x, b) => x + b.e - b.s, 0) : 0]));
    const ser = TIT.map(([k]) => ({
      k,
      v: ds.map(d => {
        if (!isBlockItem(k)) return 100 * tubes.reduce((x, id) => x + segLen(mergeSegs(Object.values(E.S.bridges[id][k] || {}).filter(e => e.date <= d).map(e => [e.from, e.to]), cfg.ch0, cfg.ch1)), 0) / st.len;
        return 100 * (pre[k] + evA.filter(e => e.k === k && e.d <= d).reduce((x, e) => x + e.m, 0)) / st.len;
      })
    }));
    const m3 = Math.max(10, Math.ceil(Math.max(...ser.flatMap(x => x.v)) / 10) * 10);
    const X = i => L + i / (ds.length - 1 || 1) * (CW - L - 8),
      Y2 = v => Tp + (1 - v / m3) * (CH - Tp - Bt);
    c2 = `<svg viewBox="0 0 ${CW} ${CH}" class="sc-svg">${[0, m3 / 2, m3].map(t => `<line x1="${L}" x2="${CW - 4}" y1="${Y2(t)}" y2="${Y2(t)}" class="gl"/><text x="${L - 4}" y="${Y2(t) + 4}" text-anchor="end" class="ax">${t}%</text>`).join('')}
      ${[0, ds.length - 1].map(i => `<text x="${X(i)}" y="${CH - 6}" text-anchor="${i ? 'end' : 'start'}" class="ax">${fmtDate(ds[i])}</text>`).join('')}
      ${ser.map(x => `<path d="${x.v.map((v, i) => (i ? 'L' : 'M') + X(i).toFixed(1) + ',' + Y2(v).toFixed(1)).join('')}" fill="none" stroke="${E.TCOLS()[x.k]}" stroke-width="2"/><circle cx="${X(ds.length - 1)}" cy="${Y2(x.v[x.v.length - 1])}" r="4" fill="${E.TCOLS()[x.k]}" stroke="#fff" stroke-width="2"><title>${TNAME[x.k]}: ${x.v[x.v.length - 1].toFixed(1)}%</title></circle>`).join('')}</svg>`;
  }
  const leg = `<div class="chart-legend">${TIT.map(([k, n]) => `<span><i style="background:${E.TCOLS()[k]}"></i>${n.replace(/ \(.*\)/, '')}</span>`).join('')}</div>`;
  const byDay = [];
  for (const r of ev.slice(0, 60)) {
    const g = byDay.find(x => x.d === r.d);
    if (g) g.l.push(r);else byDay.push({
      d: r.d,
      l: [r]
    });
  }
  const multi = E.TUNP() && BRIDGE_IDS.length > 1;
  const C = E.TCOLS(),
    rd = cfg.type === 'road',
    u = v => rd ? E.fmtM(v / 1000, 2) : E.fmtM(v, 0),
    U = rd ? 'km' : 'm';
  const info = rd ? `<table class="grid compact kv"><tbody><tr><td>Lý trình</td><td>${E.esc(cfg.km)}</td></tr><tr><td>Chiều dài tuyến</td><td>${E.fmtM((cfg.ch1 - cfg.ch0) / 1000, 2)} km</td></tr><tr><td>Tính khối lượng</td><td><b>${E.fmtM(st.len / 1000, 2)} km</b></td></tr></tbody></table>
      <div class="small"><b>Không tính (${(cfg.excl || []).length} công trình):</b></div><div class="ex-list">${(cfg.excl || []).map(x => `<span>${x.kind === 'tunnel' ? '🚇' : '🌉'} ${E.esc(x.name)} <small class="muted">${fmtKm(x.from, 0)}–${fmtKm(x.to, 0)}</small></span>`).join('')}</div>` : `<table class="grid compact kv"><tbody><tr><td>Lý trình</td><td>${E.esc(cfg.km)}</td></tr><tr><td>Chiều dài</td><td><b>${tubes.length > 1 ? `${tubes.length} ống × ${E.fmtM(cfg.ch1 - cfg.ch0, 0)} m` : E.fmtM(st.len, 2) + ' m'}</b></td></tr><tr><td>Block vỏ hầm</td><td>${st.blocks.filter(b => !b.pre).length} block${E.preLen(cfg) ? ` + ${E.fmtM(E.preLen(cfg), 2)} m đã TC trước` : ''}</td></tr>
      <tr><td>Vỏ hầm đã đổ</td><td>${st.Q.lining ? `${st.Q.lining.done}/${st.Q.lining.total} block` : '–'}</td></tr>${tubes.map((id, i) => `<tr><td>Mặt đào${tubes.length > 1 ? ' – ' + E.esc(tn(id)) : ''}</td><td>${sts[i].exc?.length ? sts[i].exc.map(x => fmtKm(x[1], 0)).join(', ') : 'chưa đào'}</td></tr>`).join('')}${tubes.length > 1 ? `<tr><td>Ngách ngang</td><td>${(cfg.cross || []).length} ngách</td></tr>` : ''}</tbody></table>${cfg.blocksNote ? `<p class="tiny muted">${E.esc(cfg.blocksNote)}</p>` : ''}`;
  setHTML(E.$('#tab-tover'), `
  <div class="lov-head">
    <div class="lov-t"><div class="tiny muted">${E.esc(E.S.project.shortName || E.S.project.projectName)}</div><h2>${rd ? '🛣️' : '🚇'} ${E.esc(cfg.name)}</h2><div class="muted small">${E.esc(cfg.km)} · ${rd ? `${E.fmtM(st.len / 1000, 2)} km tính khối lượng` : tubes.length > 1 ? `${tubes.length} ống × ${E.fmtM(cfg.ch1 - cfg.ch0, 0)} m, ${(cfg.cross || []).length} ngách ngang` : `${E.fmtM(st.len, 0)} m`} · đến <b>${fmtDate(E.D)}</b></div></div>
    <div class="lov-main"><b>${st.project.toFixed(1)}%</b><span>hoàn thành trung bình ${st.items.length} hạng mục</span><i class="kb"><i style="width:${st.project}%"></i></i></div>
  </div>
  <div class="lov-kpis" style="--n:${st.items.length}">${TIT.map(([k]) => `<div class="lk" style="--c:${C[k]}"><span class="lk-n">${E.NM(k)}</span><b>${st.pct(k).toFixed(1)}<small>%</small></b><span class="lk-v">${u(st.Q[k].doneLen)} / ${u(st.Q[k].len)} ${U}${isBlockItem(k) ? ` · ${st.Q[k].done}/${st.Q[k].total} block` : ''}</span><i class="lk-b"><i style="width:${st.pct(k)}%"></i></i></div>`).join('')}</div>
  <section class="card tstrip-card"><h3>Sơ đồ tiến độ dọc ${E.LNAME()} <span class="muted small">· ${rd ? 'lớp trên cùng ở hàng trên; vùng xám = cầu, hầm (không tính)' : 'duỗi thẳng theo lý trình'} · rê chuột để xem đoạn</span></h3>${tubes.map((id, i) => (tubes.length > 1 ? `<div class="tube-h">${E.esc(tn(id))}</div>` : '') + stripSVG(E.S.bridges[id].config, sts[i], C, {
    w: 1500,
    rowH: tubes.length > 1 ? 16 : 20,
    labelW: 150
  })).join('')}</section>
  <div class="lov-grid">
    <section class="card ovm"><h3>Khối lượng hạng mục <span class="muted small">(${U})</span></h3><div class="bd">
      <table class="grid compact lq"><thead><tr><th>Hạng mục</th><th class="r">Đã thi công</th><th class="r">Còn lại</th><th class="r">${rd ? 'Ngày thi công' : 'Ngày / block'}</th></tr></thead><tbody>
      ${TIT.map(([k]) => `<tr><td><i class="sw" style="background:${C[k]}"></i>${E.NM(k)}</td><td class="r"><b>${u(st.Q[k].doneLen)}</b></td><td class="r">${u(st.Q[k].len - st.Q[k].doneLen)}</td><td class="r">${!isBlockItem(k) ? st.Q[k].days : st.Q[k].done + '/' + st.Q[k].total}</td></tr>`).join('')}</tbody></table></div></section>
    <section class="card ovm"><h3>Sản lượng 14 ngày gần nhất <span class="muted small">(m/ngày)</span></h3>${leg}<div class="bd">${c1}</div></section>
    <section class="card ovm"><h3>Lũy kế theo thời gian <span class="muted small">(%)</span></h3>${leg}<div class="bd">${c2}</div></section>
    <section class="card ovm"><h3>Cảnh báo trình tự <span class="cnt ${warns.some(w => w.level === 'late') ? 'bad' : ''}">${warns.length}</span></h3><div class="bd">${warns.length ? `<div class="warns">${warns.map(w => `<div class="warn-item ${w.level}"><span class="wi-tag pda">TRÌNH TỰ</span><div><b>${E.esc(w.text)}</b><div class="small">${E.esc(w.sub)}</div></div></div>`).join('')}</div>` : '<div class="ok-box">✔ Không có cảnh báo trình tự thi công.</div>'}
      <p class="small muted">${cfg.type === 'road' ? 'Kiểm tra: mỗi lớp chỉ thi công trên đoạn đã có lớp ngay bên dưới (cào bóc → K90 → K95 → K98 → CPĐD → CTB → BTN).' : `Kiểm tra: vỏ hầm phải có lớp phòng nước trước${E.TK(cfg).includes('shot') ? '; phun bê tông trên đoạn đã đào' : ''}; bê tông mặt đường phải trên đoạn đã có CTB.`}</p></div></section>
    <section class="card ovm"><h3>Thi công gần đây <span class="muted small">· 7 ngày: ${E.fmtM(last7.reduce((a, e) => a + e.m, 0))} m</span></h3><div class="bd">${byDay.length ? byDay.map(g => `<div class="rday"><div class="rd">${fmtDate(g.d)}</div>${g.l.map(r => `<div class="rc" ${r.code ? `data-act="tGo" data-code="${r.code}"` : ''}><span class="sw" style="background:${E.TCOLS()[r.k]}"></span><b>${E.esc(r.where)}</b><span class="muted">${TNAME[r.k].replace(/ \(.*\)/, '')} · ${E.fmtM(r.m)} m</span></div>`).join('')}</div>`).join('') : '<p class="muted">Chưa có số liệu.</p>'}</div></section>
    ${multi ? '' : `<section class="card ovm"><h3>Thông tin ${rd ? 'tuyến' : 'hầm'}</h3><div class="bd">${info}</div></section>`}
    ${multi ? `<section class="card ovm"><h3>Các ống hầm</h3><div class="bd"><table class="grid compact"><thead><tr><th>Ống hầm</th>${TIT.map(([, n]) => `<th class="r">${n.replace(/ \(.*\)/, '')}</th>`).join('')}</tr></thead><tbody>${BRIDGE_IDS.map(id => {
    const s2 = tunnelState(E.S.bridges[id].config, E.S.bridges[id], E.D);
    return `<tr class="click" data-act="openBridge" data-id="${id}"><td><b>${E.esc(E.S.bridges[id].config.name)}</b></td>${TIT.map(([k]) => `<td class="r">${s2.pct(k).toFixed(1)}%</td>`).join('')}</tr>`;
  }).join('')}</tbody></table></div></section>` : ''}
  </div>`);
}
// ---- 3D
function renderT3DSide() {
  const el = E.$('#t3dSide');
  if (!el || !E.TST) return;
  const st = E.TST,
    road = E.ROADK(),
    b = !road && E.TSEL && st.blocks.find(x => x.code === E.TSEL),
    BR = E.S.bridges[E.S.active],
    ed = E.canEdit(E.S.active),
    keys = E.TK();
  const sg = E.CF.twin && E.S.bridges[E.CF.twin] ? E.groupState(E.S.active) : st; // khối lượng cả hạng mục (2 ống)
  const lay = [...E.TI().map(([k, n]) => [k, E.NM(k), E.TCOLS()[k]]), ['none', 'Chưa thi công', TCOL.none], ['other', road ? 'Cầu, hầm' : keys.includes('shot') ? 'Lề, đắp trả' : 'BT phun, lề', road ? '#7f93a8' : TCOL.walk], ['labels', 'Nhãn lý trình', '#0b3b66'], ...(!road && (E.CF.twin || E.CF.mountain) ? [['mountain', 'Khối núi (mặt cắt)', '#6d8f3a']] : [])];
  const dIn = (k, code) => {
    const e = (k === 'lining' ? BR.prog : BR.wp || {})[code];
    return `<input type="date" data-tb="${k}" data-code="${code}" value="${e?.date || ''}" ${ed ? '' : 'disabled'}>${e?.done && !e.date ? ' <span class="small muted">(đã TC)</span>' : ''}`;
  };
  const at = (k, x) => (st[k] || []).some(([s, e]) => x >= s && x <= e);
  let pickCard;
  if (road) {
    const P = E.TSEL && typeof E.TSEL === 'object' ? E.TSEL : null,
      ex = P && (E.CF.excl || []).find(x => P.ch >= x.from && P.ch <= x.to);
    pickCard = `<div class="card"><h3>${P ? 'Tại ' + fmtKm(P.ch, 0) : 'Chọn vị trí'}</h3>${P ? `${ex ? `<p class="small"><b>${E.esc(ex.name)}</b> – không tính khối lượng đường</p>` : ''}
      <table class="grid compact kv"><tbody>${E.TI().slice().reverse().map(([k]) => `<tr><td><i class="sw" style="background:${E.TCOLS()[k]}"></i>${E.NM(k)}</td><td class="${at(k, P.ch) ? 'okc' : 'muted'}">${at(k, P.ch) ? '✓ đã thi công' : 'chưa'}</td></tr>`).join('')}</tbody></table>
      <div class="btns"><button class="btn sm ghost" data-act="tGoKm" data-v="${P.ch}">🔍 Xem cận 150 m</button>${ed ? `<button class="btn sm ghost" data-act="rAddAt" data-k="${P.k}" data-v="${P.ch}">＋ Nhập ${E.NM(P.k)} tại đây</button>` : ''}</div>` : '<p class="small muted">Chạm vào một lớp kết cấu trên mô hình để xem tình trạng các lớp tại lý trình đó.</p>'}</div>`;
  } else pickCard = `<div class="card"><h3>${b ? E.esc(b.name) : 'Chọn block'}</h3>
      <select id="tBlockSel"><option value="">— chọn block —</option>${st.blocks.map(x => `<option value="${x.code}" ${x.code === E.TSEL ? 'selected' : ''}>${E.esc(x.name)} · ${fmtKm(x.s, 0)}</option>`).join('')}</select>
      ${b ? `<table class="grid compact kv"><tbody><tr><td>Lý trình</td><td>${fmtKm(b.s)} – ${fmtKm(b.e)}</td></tr><tr><td>Chiều dài</td><td>${E.fmtM(b.e - b.s, 2)} m</td></tr><tr><td>Chiều dày vỏ</td><td>${b.t} cm</td></tr>
        ${keys.filter(k => !isBlockItem(k) && !['ctb', 'btmd'].includes(k)).map(k => `<tr><td>${E.NM(k)} tại block</td><td>${E.fmtM(segLen(mergeSegs(st[k], b.s, b.e)))} / ${E.fmtM(b.e - b.s)} m</td></tr>`).join('')}
        <tr><td>Lớp phòng nước</td><td>${dIn('wp', b.code)}</td></tr><tr><td>Bê tông vỏ hầm</td><td>${dIn('lining', b.code)}</td></tr>
        <tr><td>CTB tại đoạn</td><td>${E.fmtM(segLen(mergeSegs(st.ctb, b.s, b.e)))} / ${E.fmtM(b.e - b.s)} m</td></tr><tr><td>BT mặt đường</td><td>${E.fmtM(segLen(mergeSegs(st.btmd, b.s, b.e)))} / ${E.fmtM(b.e - b.s)} m</td></tr></tbody></table>
        <div class="btns"><button class="btn sm ghost" data-act="tFocus">🔍 Xem cận block này</button></div>` : '<p class="small muted">Chạm vào vỏ hầm trên mô hình hoặc chọn trong danh sách.</p>'}</div>`;
  setHTML(el, `
    <div class="card"><h3>Chú giải & lớp hiển thị</h3><div class="lay2">${lay.map(([k, n, c]) => `<label class="lay-c ${keys.includes(k) ? '' : 'aux'}"><input type="checkbox" data-tlayer="${k}" ${E.TV?.layers[k] !== false ? 'checked' : ''}><i class="sw" style="background:${c}"></i><span>${n}</span>${keys.includes(k) ? `<b>${sg.pct(k).toFixed(0)}%</b>` : ''}</label>`).join('')}</div>
      <p class="tiny muted">${road ? 'Màu = lớp đã thi công · mờ = chưa thi công · toàn tuyến được phóng đại bề rộng, chiều cao.' : `${E.CF.twin ? '2 ống song song cách tim 30 m, tuyến cong dần sang phải (minh họa), nối bằng 9 ngách ngang; ống đang chọn ở phía trước. Khối núi cắt dọc theo tim ống phía sau – bỏ tích "Khối núi" để ẩn. Cửa hầm: mái taluy giật cấp có cơ (bóng mờ) – thuộc lớp "Lề, đắp trả". ' : ''}${keys.includes('exc') ? 'Khối đá xám mờ = phần chưa đào; ⛏ = gương đào. ' : ''}Bỏ tích để ẩn lớp.`}</p></div>
    <div class="card tsum"><h3>Khối lượng đã thi công <span class="muted small">${sg !== st ? 'cả 2 ống · ' : ''}đến ${fmtDate(E.D)}</span></h3>
      <table class="grid compact"><thead><tr><th>Hạng mục</th><th class="r">Đã thi công</th><th class="r">Tổng</th><th class="r">%</th></tr></thead><tbody>
      ${E.TI().map(([k]) => `<tr><td><i class="sw" style="background:${E.TCOLS()[k]}"></i>${E.NM(k)}</td><td class="r"><b>${E.fmtM(sg.Q[k].doneLen)}</b> m${isBlockItem(k) ? `<div class="tiny muted">${sg.Q[k].done}/${sg.Q[k].total} block</div>` : ''}</td><td class="r">${E.fmtM(sg.Q[k].len, 0)} m</td><td class="r"><b>${sg.pct(k).toFixed(1)}</b></td></tr>`).join('')}
      </tbody><tfoot><tr><td><b>Trung bình</b></td><td></td><td></td><td class="r"><b>${sg.project.toFixed(1)}</b></td></tr></tfoot></table></div>
    ${pickCard}`);
}
// ---- ô chọn hạng mục 3D (dự án cầu kèm hầm, đường): Toàn tuyến | Hầm | Cầu | Đường
function renderRoute() {
  if (!M3.road) {
    const h = E.$('#host-route');
    if (h && !h.querySelector('canvas')) setHTML(h, '<p class="muted" style="padding:24px">Đang tải mô hình 3D…</p>');
    load3d('road').then(() => {
      if (h) setHTML(h, '');
      if (E.tab === 'route') E.render();
    }).catch(() => E.toast('Không tải được mô hình 3D – kiểm tra kết nối mạng.'));
    return;
  }
  const fresh = !E.RV;
  E.routeAttach();
  const d = E.routeData();
  const sig = JSON.stringify([E.D, d.road && d.road.st.items.map(k => d.road.st[k]), d.tunnels.map(t => [t.st.project, t.st.items.map(k => isBlockItem(k) ? t.st.Q[k].done : t.st[k])]), d.bridges.map(b => [b.id, b.pct]), E.RV.layers]);
  if (fresh) {
    E.RSIG = sig;
    E.RV._ctrDirty = false;
  } else if (sig !== E.RSIG || E.RV._ctrDirty) {
    E.RSIG = sig;
    E.RV._ctrDirty = false;
    E.RV.update(d);
  }
  const VIEWS = [['iso', '🧊 Phối cảnh 3D'], ['top', '⬇ Mặt bằng (bình đồ)']];
  setHTML(E.$('#routeBar'), `<div class="tb3">${E.cat3dHTML()}
    <div class="tg"><span class="tl">Góc nhìn</span><select id="rViewSel">${VIEWS.map(([v, n]) => `<option value="${v}" ${E.RW.view === v ? 'selected' : ''}>${n}</option>`).join('')}</select></div>
    ${E.CTR_ON() ? `<div class="tg"><span class="tl">Tô màu</span><select id="rCtrMode"><option value="mix" ${E.RW.cm === 'mix' ? 'selected' : ''}>Kết hợp (tiến độ + dải nhà thầu)</option><option value="prog" ${E.RW.cm === 'prog' ? 'selected' : ''}>Theo tiến độ</option><option value="ctr" ${E.RW.cm === 'ctr' ? 'selected' : ''}>Theo nhà thầu</option></select></div>
    <div class="tg"><span class="tl">Nhà thầu</span><select id="rCtrF"><option value="">Tất cả</option>${E.ctrMain().map(k => `<option value="${k}" ${E.RW.cf === k ? 'selected' : ''}>${E.esc(CTR[k].n)}</option>`).join('')}</select></div>` : ''}
    <div class="tg"><span class="tl">Chế độ xem</span><select id="rBaseSel"><option value="terrain" ${E.RW.base !== 'grid' ? 'selected' : ''}>⛰ Phối cảnh đồi núi</option><option value="grid" ${E.RW.base === 'grid' ? 'selected' : ''}>▦ Chỉ công trình (nền lưới)</option></select></div>
    <div class="tg"><span class="tl">&nbsp;</span><button class="fs-btn" data-fs="host-route">${E.fsBtnTxt()}</button></div>
    <div class="tg"><span class="tl">&nbsp;</span><button class="fs-btn ghost2" data-act="rSide" title="Bật / tắt bảng tiến độ các hạng mục">${E.RW.side ? 'Ẩn bảng tiến độ' : 'Bảng tiến độ'}</button></div>
    <div class="tg r-min"><span class="tl">&nbsp;</span><button class="btn xs ghost" data-act="rTbMin" title="Thu gọn thanh điều khiển">${E.$('#host-route').classList.contains('tb-min') || (!E.RW.tbInit && innerWidth < 720) ? 'Hiện điều khiển' : 'Ẩn'}</button></div></div>`);
  if (!E.RW.tbInit) { E.RW.tbInit = 1; if (innerWidth < 720) E.$('#host-route').classList.add('tb-min'); }
  E.$('#tab-route .split').classList.toggle('noside', !E.RW.side);
  if (!E.$('#rNav')) {
    insertHTML(E.$('#host-route'), 'beforeend', E.navHTML('rNav'));
    E.$$('#rNav .v-mode button').forEach(b => b.classList.toggle('on', b.dataset.tnav === 'pan'));
    insertHTML(E.$('#host-route'), 'beforeend', '<div class="r-help">Kéo: di chuyển · cuộn / chụm: phóng to · chuột phải / 2 ngón: xoay · nhấp đúp: phóng tới điểm</div>');
  }
  renderRouteSide();
}
function renderRouteSide() {
  const el = E.$('#routeSide');
  if (!el) return;
  const d = E.routeData(),
    r = d.road;
  const pRow = (id, name, sub, p, c, km, span = 650) => `<tr><td class="click" data-act="routeOpen" data-id="${id}"><b>${E.esc(name)}</b><div class="tiny muted">${sub}</div></td><td class="rbar">${E.bar(p, c)}<b>${p.toFixed(1)}%</b></td><td>${km ? `<button class="btn xs ghost" data-act="routeGo" data-v="${km}" data-s="${span}" title="Phóng tới cầu trên mô hình">🔍</button>` : ''}</td></tr>`;
  const bOrder = d.bridges.slice().sort((a, b) => a.km - b.km);
  const cb = (k, n) => `<label class="chk lay"><input type="checkbox" data-rlayer="${k}" ${E.RV?.layers[k] !== false ? 'checked' : ''}>${n}</label>`;
  setHTML(el, `
    ${E.RSEL ? routeCardHTML(E.RSEL) : ''}
    <div class="card"><h3>Toàn tuyến <span class="muted small">Km39+740 – Km60+000 · đến ${fmtDate(E.D)}</span></h3>
      <table class="grid compact rt-list"><tbody>
      ${d.tgroups.map(t => pRow(t.id, t.cfg.name, E.esc(t.cfg.km) + (t.n > 1 ? ` · ${t.n} ống` : ''), t.st.project, TCOL.lining)).join('')}
      ${r ? pRow(r.cfg.id, r.cfg.name, `${E.fmtM(r.st.len / 1000, 2)} km tính khối lượng`, r.st.project, RCOL.k98) : ''}
      ${bOrder.map(b => pRow(b.id, b.name, fmtKm(b.km) + (b.over ? ' · cầu vượt' : ''), b.pct, E.col('done'), b.km, Math.round(Math.max(550, (b.to - b.from) * 2.3)))).join('')}
      </tbody></table><p class="tiny muted">Chạm vào một dòng hoặc công trình trên mô hình để xem chi tiết.</p></div>
    <div class="card rt-ov" id="rLeg"></div>`);
  renderRouteLegend(d);
}
// thẻ thông tin khi bấm công trình / đoạn đường trên 3D toàn tuyến
// thẻ thông tin khi bấm công trình / đoạn đường trên 3D toàn tuyến
function routeCardHTML(u) {
  if (u.kind === 'ctrseg') return ctrSegCardHTML(u);
  const mid = u.a != null ? (u.a + u.b) / 2 : null,
    rows = [];
  if (u.a != null) rows.push(['Lý trình', `${fmtKm(u.a, 0)} – ${fmtKm(u.b, 0)}${u.kind === 'road' ? ` (${E.fmtM(u.b - u.a, 0)} m)` : ''}`]);
  if (u.kind === 'road') {
    rows.push(['Làn', u.lane === 'T' ? 'Trái tuyến' : u.lane === 'P' ? 'Phải tuyến' : 'Cả 2 làn']);
    rows.push(['Hiện trạng', u.layer ? 'Đã thi công đến lớp ' + E.NM(u.layer) : 'Chưa thi công']);
  } else if (u.info) rows.push(['Hiện trạng', u.info]);
  if (E.CTR_ON() && mid != null && u.kind !== 'hc') {
    const iv = E.ctrIntervalsAt(mid, u);
    if (iv) rows.push(['Nhà thầu', iv]);
  }
  return `<div class="card rt-card"><h3>${E.esc(u.name)}</h3><table class="grid compact kv"><tbody>${rows.map(([k, v]) => `<tr><td>${k}</td><td>${E.esc(v)}</td></tr>`).join('')}</tbody></table>
    <div class="btns">${E.S.bridges[u.id] ? `<button class="btn sm" data-act="routeInput" data-id="${u.id}" data-v="${u.kind === 'road' ? Math.round(u.a) : ''}" data-lane="${u.lane || ''}">✏ Mở trang nhập</button><button class="btn sm ghost" data-act="routeOpen" data-id="${u.id}">🧊 3D chi tiết</button>` : ''}${mid != null ? `<button class="btn sm ghost" data-act="routeGo" data-v="${mid}" data-s="${BRIDGE_IDS.includes(u.id) ? 650 : u.kind === 'hc' ? 400 : 0}">🔍 Phóng tới</button>` : ''}</div></div>`;
}
// thẻ phân đoạn nhà thầu: phạm vi, liên hệ, % từng lớp đường trên đoạn đó (theo làn)
// thẻ phân đoạn nhà thầu: phạm vi, liên hệ, % từng lớp đường trên đoạn đó (theo làn)
function ctrSegCardHTML(u) {
  const r = E.routeData().road,
    rows = [['Phạm vi', `${fmtKm(u.a, 0)} – ${fmtKm(u.b, 0)} (${E.fmtM(u.b - u.a, 0)} m) · ${u.lane === 'T' ? 'làn trái' : 'làn phải'}`]];
  if (u.code) rows.push(['Hạng mục', u.code]);
  for (const k of [...new Set(u.list.map(x => CTR[x]?.partner || x))]) {
    const c = CTR[k];
    if (c && (c.contact || c.phone)) rows.push([`Liên hệ ${c.n}`, [c.contact, c.phone].filter(Boolean).join(' · ')]);
  }
  let pk = '';
  if (u.seg === 'road' && r) {
    const base = [[u.a, u.b]],
      ex = mergeSegs((r.cfg.excl || []).map(x => [x.from, x.to]).concat(EXT_EXCL.ROAD || []), r.cfg.ch0, r.cfg.ch1),
      bl = minusSegs(base, ex),
      L = segLen(bl);
    const segs = k => r.st.lane?.[u.lane]?.[k] || r.st[k] || [];
    pk = L ? `<h4>Tiến độ trên đoạn (${E.fmtM(L, 0)} m tính khối lượng)</h4><table class="grid compact rt-list"><tbody>${r.st.items.map(k => {
      const p = 100 * segLen(minusSegs(bl, minusSegs(bl, segs(k)))) / L;
      return `<tr><td>${E.esc(E.NM(k))}</td><td class="rbar">${E.bar(p, E.TCOLS()[k])}<b>${p.toFixed(1)}%</b></td></tr>`;
    }).join('')}</tbody></table>` : '<p class="small muted">Đoạn này nằm trong cầu / hầm – không tính khối lượng đường.</p>';
  }
  return `<div class="card rt-card"><h3>👷 ${E.esc(u.name)}</h3><table class="grid compact kv"><tbody>${rows.map(([k, v]) => `<tr><td>${k}</td><td>${E.esc(v)}</td></tr>`).join('')}</tbody></table>${pk}
    <div class="btns">${u.seg === 'road' && E.S.bridges.ROAD ? `<button class="btn sm" data-act="routeInput" data-id="ROAD" data-v="${Math.round(u.a)}" data-lane="${u.lane}">✏ Mở trang nhập</button>` : ''}<button class="btn sm ghost" data-act="routeGo" data-v="${(u.a + u.b) / 2}" data-s="0">🔍 Phóng tới</button></div></div>`;
}
// ---- DANH MỤC & PHÂN ĐOẠN NHÀ THẦU (Cài đặt) – sửa trên bản nháp CW, bấm Lưu mới kiểm tra & ghi
// chú giải gọn ở bảng bên phải, dưới danh sách % thi công (thu gọn được)
function renderRouteLegend(d) {
  const el = E.$('#rLeg');
  if (!el) return;
  const r = d.road,
    cb = (k, n) => `<label class="chk"><input type="checkbox" data-rlayer="${k}" ${E.RV?.layers[k] !== false ? 'checked' : ''}>${n}</label>`;
  const sw = (c, n, o = 1) => `<span><i class="sw" style="background:${c};opacity:${o}"></i>${n}</span>`;
  el.classList.toggle('min', !E.RW.leg);
  setHTML(el, `<div class="rt-ov-h" data-act="rLeg"><b>Chú giải</b><span>${E.RW.leg ? '▾' : '▸'}</span></div>${E.RW.leg ? `
    <div class="rt-ov-b"><div class="rt-g"><b>Đường</b>${r ? r.st.items.map(k => sw(E.TCOLS()[k], E.NM(k))).join('') : ''}${sw('#e4e9ef', 'Chưa thi công')}</div>
    <div class="rt-g"><b>Hầm</b>${(d.tunnels[0]?.st.items || []).map(k => sw(STATE_COL[k === 'shot' ? 'shot' : k], E.NM(k))).join('')}${sw('#9aa1a8', 'Chưa đào')}</div>
    <div class="rt-g"><b>Cầu</b>${sw(E.col('done'), 'Đã thi công')}${sw('#a9bccf', 'Cọc chưa thi công', .5)}</div>
    ${E.CTR_ON() ? `<div class="rt-g"><b>Nhà thầu (dải màu 2 bên tuyến)</b>${Object.entries(CTR).filter(([, c]) => !c.partner).map(([k, c]) => `<span><i class="sw" style="background:${c.c};opacity:${c.ext ? .55 : 1}"></i>${E.esc(c.n)}${c.ext ? ' (không theo dõi)' : ''}</span>`).join('')}</div>` : ''}
    <div class="rt-g lay">${cb('road', 'Đường')}${cb('tunnel', 'Hầm')}${cb('bridge', 'Cầu')}${cb('hc', 'Hầm chui')}${E.CTR_ON() ? cb('ctr', 'Nhà thầu') : ''}${cb('labels', 'Nhãn')}</div>
    <p class="tiny muted">Đường: 2 đơn nguyên trái / phải tuyến (theo chiều lý trình tăng), màu theo lớp cao nhất đã thi công của từng làn. Bề rộng, chiều cao phóng đại (chỉnh ở Cài đặt → 3D). Kéo thanh lý trình hoặc bấm bản đồ thu nhỏ ở góc phải để di chuyển.</p></div>` : ''}`);
}
// ---- nhập tiến độ
// ---- nhập tiến độ hầm: 4 hạng mục tách riêng
// bảng ô block (như file Excel) – tô màu block đã thi công
function blockGridHTML(k, activeSeg) {
  const st = E.TST,
    segs = E.tSegs();
  const cell = b => {
    const w = st.wp.get(b.code),
      l = st.lining.get(b.code);
    const on = k === 'wp' ? w : l;
    return `<i class="bc ${on ? 'on ' + k : ''} ${b.t >= 40 ? 'thick' : ''}" title="${E.esc(b.name)} · ${fmtKm(b.s, 0)} · ${E.fmtM(b.e - b.s, 2)} m · dày ${b.t} cm\nLớp phòng nước: ${w ? 'đã thi công' : 'chưa'} · Vỏ hầm: ${l ? 'đã thi công' : 'chưa'}" data-act="tSegGo" data-code="${b.code}"></i>`;
  };
  return `<div class="bgrid">${segs.map((g, i) => `<div class="bseg ${i === activeSeg ? 'cur' : ''}" data-act="tSeg" data-v="${i}" title="Phân đoạn ${i + 1}"><span>${i + 1}</span>${g.map(cell).join('')}</div>`).join('')}</div>
    <div class="bgrid-leg"><span><i class="bc on ${k}"></i>Đã thi công</span><span><i class="bc"></i>Chưa thi công</span><span><i class="bc thick"></i>Block dày 40 cm</span><span class="muted">Mỗi hàng = 1 phân đoạn ${E.TSEG} block · chạm ô để mở phân đoạn</span></div>`;
}
function renderTInput() {
  const st = E.TST,
    BR = E.S.bridges[E.S.active],
    ed = E.canEdit(E.S.active);
  const keys = E.TK();
  if (!keys.includes(E.TF.sub)) E.TF.sub = keys.includes('lining') ? 'lining' : keys[0];
  const sub = E.TF.sub,
    segs = E.tSegs();
  if (E.TF.seg == null || E.TF.seg >= segs.length) E.TF.seg = Math.max(0, segs.findIndex(g => g.some(b => !st[sub === 'wp' ? 'wp' : 'lining'].get(b.code))));
  const tabs = E.TI().map(([k]) => [k, E.NM(k)]);
  const head = (E.CF.twin && E.S.bridges[E.CF.twin] ? `<div class="tube-sw"><b>Nhập cho:</b>${E.TUBES(E.S.active).map(id => `<button data-act="tube" data-v="${id}" class="btn sm ${id === E.S.active ? '' : 'ghost'}">🚇 ${E.esc(E.S.bridges[id].config.tubeName)}</button>`).join('')}<span class="muted small">Hầm An Khê gồm 2 ống, tiến độ nhập riêng từng ống</span></div>` : '') + `<div class="tin-tabs">${tabs.map(([k, n]) => `<button data-act="tSub" data-k="${k}" class="${sub === k ? 'on' : ''}"><i class="sw" style="background:${E.TCOLS()[k]}"></i>${n}<small>${st.pct(k).toFixed(1)}%</small></button>`).join('')}</div>`;
  let body = '';
  if (sub === 'wp' || sub === 'lining') {
    const k = sub,
      store = k === 'lining' ? BR.prog : BR.wp || {},
      L = E.tIdxBlocks();
    const runs = E.tRuns(k);
    const runTxt = runs.length ? runs.map(r => `<b>${E.esc(r[0].name)}</b> → <b>${E.esc(r[r.length - 1].name)}</b> <span class="muted">(${r.length} block · ${E.fmtM(r.reduce((a, b) => a + b.e - b.s, 0))} m)</span>`).join('<br>') : '<span class="muted">Chưa có block nào.</span>';
    const g = segs[E.TF.seg] || [];
    const opt = sel => L.map(b => `<option value="${b.code}" ${b.code === sel ? 'selected' : ''}>${E.esc(b.name)}</option>`).join('');
    const lastDone = [...L].reverse().find(b => st[k].get(b.code));
    body = `
    <div class="tin2">
      <section class="card">
        <h3>${k === 'wp' ? 'Lớp phòng nước – phạm vi đã thi công' : 'Bê tông vỏ hầm – tình trạng các block'}</h3>
        <div class="tin-kpi"><div><b>${st.Q[k].done}</b>/${st.Q[k].total}<span>block</span></div><div><b>${E.fmtM(st.Q[k].doneLen)}</b>/${E.fmtM(st.Q[k].len, 0)}<span>m</span></div><div><b>${st.pct(k).toFixed(1)}%</b><span>hoàn thành</span></div></div>
        <div class="tin-runs"><div class="small muted">Hiện tại đã thi công:</div>${runTxt}</div>
        ${ed ? `<div class="tin-range">
          <div class="small"><b>${k === 'wp' ? 'Cập nhật: tính đến hiện tại đã thi công' : 'Ghi nhanh nhiều block cùng ngày'}</b></div>
          <label>Từ block<select id="tR1">${opt(k === 'wp' ? (runs[0]?.find(b => !b.pre) || L[0]).code : (lastDone ? L[L.indexOf(lastDone) + 1] || lastDone : L[0]).code)}</select></label>
          <label>Đến block<select id="tR2">${opt(k === 'wp' ? (lastDone || L[0]).code : (lastDone ? L[L.indexOf(lastDone) + 1] || lastDone : L[0]).code)}</select></label>
          <label>Ngày thi công<input type="date" id="tRd" value="${E.D}"></label>
          ${k === 'wp' ? '<label class="chk"><input type="checkbox" id="tRx"> Đây là toàn bộ phạm vi đã làm (bỏ ghi nhận các block ngoài phạm vi)</label>' : ''}
          <button class="btn" data-act="tRange" data-k="${k}">✔ ${k === 'wp' ? 'Cập nhật phạm vi' : 'Ghi nhận đã thi công'}</button>
          <p class="tiny muted">Block đã có ngày giữ nguyên ngày cũ; block mới được ghi theo ngày chọn.</p></div>` : ''}
      </section>
      <section class="card">
        <h3>Bảng block ${k === 'wp' ? 'lớp phòng nước' : 'vỏ hầm'} <span class="muted small">· ${L.length} block chia ${segs.length} phân đoạn</span></h3>
        ${blockGridHTML(k, E.TF.seg)}
      </section>
    </div>
    <section class="card">
      <div class="seg-bar"><button class="btn sm ghost" data-act="tSeg" data-v="${E.TF.seg - 1}" ${E.TF.seg ? '' : 'disabled'}>◀</button>
        <select id="tSegSel">${segs.map((gg, i) => `<option value="${i}" ${i === E.TF.seg ? 'selected' : ''}>Phân đoạn ${i + 1}: ${E.esc(gg[0].name)} – ${E.esc(gg[gg.length - 1].name)} · ${fmtKm(gg[0].s, 0)} – ${fmtKm(gg[gg.length - 1].e, 0)} · ${gg.filter(b => st[k].get(b.code)).length}/${gg.length} đã TC</option>`).join('')}</select>
        <button class="btn sm ghost" data-act="tSeg" data-v="${E.TF.seg + 1}" ${E.TF.seg < segs.length - 1 ? '' : 'disabled'}>▶</button>
        ${ed ? `<span class="grow"></span><button class="btn sm ghost" data-act="tSegAll" data-k="${k}" data-v="1">Cả phân đoạn: đã thi công (ngày ${fmtDate(E.D).slice(0, 5)})</button><button class="btn sm ghost danger" data-act="tSegAll" data-k="${k}" data-v="0">Cả phân đoạn: chưa</button>` : ''}</div>
      <div class="tbl-wrap"><table class="grid compact tseg"><thead><tr><th>Block</th><th>Lý trình</th><th class="r">Dài (m)</th><th class="r">Dày (cm)</th><th>${k === 'wp' ? 'Lớp phòng nước' : 'Bê tông vỏ hầm'}</th><th>Ngày thi công</th><th>${k === 'wp' ? 'Vỏ hầm' : 'Lớp phòng nước'}</th><th></th></tr></thead><tbody>
      ${g.map(b => {
      const e = store[b.code],
        on = !!e?.done,
        o = k === 'wp' ? st.lining.get(b.code) : st.wp.get(b.code);
      return `<tr class="${on ? 'dn ' + k : ''}"><td><b>${E.esc(b.name)}</b></td><td class="nowrap small">${fmtKm(b.s)} – ${fmtKm(b.e)}</td><td class="r">${E.fmtM(b.e - b.s, 2)}</td><td class="r">${b.t}</td>
        <td><select data-tst="${k}" data-code="${b.code}" ${ed ? '' : 'disabled'} class="${on ? 'on' : ''}"><option value="0">Chưa thi công</option><option value="1" ${on ? 'selected' : ''}>Đã thi công</option></select></td>
        <td><input type="date" data-tb="${k}" data-code="${b.code}" value="${e?.date || ''}" ${ed ? '' : 'disabled'}></td>
        <td class="small ${o ? 'okc' : 'muted'}">${o ? '✓ đã thi công' : 'chưa'}</td><td><button class="btn xs ghost" data-act="tGo" data-code="${b.code}" title="Xem trên mô hình 3D">🧊</button></td></tr>`;
    }).join('')}</tbody></table></div>
    </section>`;
  } else {
    const k = sub,
      ents = Object.entries(BR[k] || {}).map(([id, e]) => ({
        id,
        ...e
      })).sort((a, b) => b.date.localeCompare(a.date) || b.from - a.from);
    const lastTo = ents.length ? Math.max(...ents.filter(e => e.date === ents[0].date).map(e => Math.max(e.from, e.to))) : E.CF.ch0;
    const days = new Set(ents.map(e => e.date)).size,
      tot = ents.reduce((a, e) => a + Math.abs(e.to - e.from), 0);
    body = `<div class="tin2">
      <section class="card"><h3>${TNAME[k]} – nhập theo ngày thi công</h3>
        <div class="tin-kpi"><div><b>${E.fmtM(st.Q[k].doneLen)}</b>/${E.fmtM(st.Q[k].len, 0)}<span>m lũy kế</span></div><div><b>${st.pct(k).toFixed(1)}%</b><span>hoàn thành</span></div><div><b>${days}</b><span>ngày thi công</span></div><div><b>${days ? E.fmtM(tot / days) : 0}</b><span>m / ngày TB</span></div></div>
        ${ed ? `<div class="tin-form">
          <label>Ngày thi công<input type="date" id="tD" value="${E.D}"></label>
          <label>Km đầu<input id="tFrom" value="${fmtKm(E.TF.at ?? lastTo)}" placeholder="${fmtKm(E.CF.ch0 + 60)}"></label>
          <label>Km cuối<input id="tTo" placeholder="${fmtKm(E.CF.ch0 + 110)}"></label>
          <label>hoặc chiều dài (m)<input id="tLen" type="number" step="0.01" min="0" placeholder="50"></label>
          ${E.CF.type === 'road' ? `<label>Làn<select id="tLane"><option value="">Cả 2 làn</option><option value="T" ${E.TF.lane === 'T' ? 'selected' : ''}>Trái tuyến</option><option value="P" ${E.TF.lane === 'P' ? 'selected' : ''}>Phải tuyến</option></select></label>` : ''}
          <label class="w2">Ghi chú<input id="tNote" placeholder="VD: ca đêm…"></label>
          <button class="btn" data-act="tAdd" data-k="${k}">＋ Thêm ngày thi công</button></div>
          ${E.ctrRange() ? `<p class="small" style="color:#9333ea">👷 Phạm vi nhập của ${E.esc(CTR[E.ME.ctr]?.n || E.ME.ctr)}: ${E.ctrRange().map(([x, y]) => fmtKm(x, 0) + '–' + fmtKm(y, 0)).join(', ')}</p>` : ''}
          <p class="tiny muted">Km đầu tự điền theo Km cuối của ngày gần nhất. Nhập Km dạng ${fmtKm(E.CF.ch0 + 110)} hoặc ${fmtKm(E.CF.ch0 + 110).replace('Km', '').replace(/,.*/, '')} hoặc ${Math.round(E.CF.ch0 + 110)}.${E.CF.type === 'road' ? ' Đoạn qua cầu, hầm tự động không tính khối lượng.' : ''}</p>` : ''}
      </section>
      <section class="card"><h3>Đoạn đã thi công dọc ${E.LNAME()}</h3>${stripSVG(E.CF, st, E.TCOLS(), {
      w: 900,
      rowH: 26,
      labelW: 10,
      only: k
    }).replace(/<text[^>]*class="lb"[^>]*>[^<]*<\/text>/g, '')}
        <p class="tiny muted">${st[k].length} đoạn liên tục: ${st[k].slice(0, 6).map(([a, b]) => fmtKm(a, 0) + '–' + fmtKm(b, 0)).join(', ')}${st[k].length > 6 ? '…' : ''}</p></section>
    </div>
    <section class="card"><h3>Bảng theo dõi ${TNAME[k]} <span class="muted small">(${ents.length} lượt)</span></h3>
      <div class="tbl-wrap tin-tbl"><table class="grid compact"><thead><tr><th>Ngày thi công</th><th>Km đầu</th><th>Km cuối</th>${E.CF.type === 'road' ? '<th>Làn</th>' : ''}<th class="r">Khối lượng (m)</th><th>Ghi chú</th><th></th></tr></thead><tbody>
      ${ents.map(e => `<tr><td><input type="date" data-tseg="${e.id}" data-k="${k}" data-f="date" value="${e.date}" ${ed ? '' : 'disabled'}></td>
        <td><input class="km" data-tseg="${e.id}" data-k="${k}" data-f="from" value="${fmtKm(Math.min(e.from, e.to))}" ${ed ? '' : 'disabled'}></td>
        <td><input class="km" data-tseg="${e.id}" data-k="${k}" data-f="to" value="${fmtKm(Math.max(e.from, e.to))}" ${ed ? '' : 'disabled'}></td>
        ${E.CF.type === 'road' ? `<td><select data-tseg="${e.id}" data-k="${k}" data-f="lane" ${ed ? '' : 'disabled'}>${[['', 'Cả 2'], ['T', 'Trái'], ['P', 'Phải']].map(([v, n]) => `<option value="${v}" ${(e.lane || '') === v ? 'selected' : ''}>${n}</option>`).join('')}</select></td>` : ''}
        <td class="r"><b>${E.fmtM(Math.abs(e.to - e.from), 2)}</b></td><td><input data-tseg="${e.id}" data-k="${k}" data-f="note" value="${E.esc(e.note || '')}" ${ed ? '' : 'disabled'}></td>
        <td class="nowrap"><button class="btn xs ghost" data-act="tGoKm" data-v="${(e.from + e.to) / 2}" title="Xem 3D">🧊</button>${ed ? `<button class="btn xs ghost danger" data-act="tDel" data-k="${k}" data-id="${e.id}">🗑</button>` : ''}</td></tr>`).join('') || '<tr><td colspan="6" class="muted">Chưa có ngày thi công nào.</td></tr>'}</tbody>
      ${ents.length ? `<tfoot><tr><td><b>Cộng</b></td><td></td><td></td><td class="r"><b>${E.fmtM(tot, 2)}</b></td><td colspan="2" class="small muted">lũy kế không trùng lặp: ${E.fmtM(st.Q[k].doneLen, 2)} m</td></tr></tfoot>` : ''}</table></div></section>`;
  }
  setHTML(E.$('#tab-tinput'), head + body);
}
// ---- BÁO CÁO TỔNG THỂ: hầm, cầu, đường (dự án QN-PLK)
function renderTotalReport(bar_) {
  const d = E.routeData(),
    sg = (E.S.project.signers || '').split(';').map(x => x.trim()).filter(Boolean);
  const per = (cfg, from = E.RP.from, to = E.RP.to) => tunnelState(cfg, E.S.bridges[cfg.id], E.D, from, to);
  const tuns = d.tgroups.map(t => ({
      ...t,
      p: E.groupState(t.id, E.RP.from, E.RP.to)
    })),
    road = d.road && {
      ...d.road,
      p: per(d.road.cfg)
    };
  const brows = BRIDGE_IDS.map(id => ({
    id,
    c: E.S.bridges[id].config,
    s: E.bridgeStats(id),
    Q: E.buildQty(id),
    w: E.warningsFor(id)
  }));
  const bPct = brows.reduce((a, r) => a + r.s.project, 0) / (brows.length || 1);
  const TT = Object.fromEntries(['pile', 'cap', 'body', 'capbeam', 'cast', 'girder', 'deck'].map(k => [k, brows.reduce((a, r) => ({
    total: a.total + r.Q[k].total,
    done: a.done + r.Q[k].done,
    period: a.period + r.Q[k].period
  }), {
    total: 0,
    done: 0,
    period: 0
  })]));
  const linPer = x => itemsOf(x.cfg).filter(([k]) => x.p.Q[k].periodLen > 0.05).map(([k]) => `${E.NM(k)} +${E.fmtM(x.p.Q[k].periodLen, 0)} m`).join('; ') || '–';
  const brPer = [['pile', 'cọc'], ['cap', 'bệ'], ['body', 'đốt thân'], ['capbeam', 'xà mũ'], ['cast', 'dầm đúc'], ['girder', 'dầm lắp'], ['deck', 'BMC']].filter(([k]) => TT[k]?.period).map(([k, n]) => `+${TT[k].period} ${n}`).join('; ') || '–';
  const wN = (c, st) => E.tunnelWarnings(c, st).length;
  const twarn = t => (t.st.tubes || [t.st]).flatMap((s2, i) => {
    const id = E.TUBES(t.id)[i],
      c = E.S.bridges[id].config;
    return E.tunnelWarnings(c, s2).map(w => ({
      ...w,
      text: (t.n > 1 ? (c.tubeName || '') + ': ' : '') + w.text
    }));
  });
  const cats = [...tuns.map(t => ['🚇 ' + E.esc(t.cfg.name), `${t.n > 1 ? t.n + ' ống × ' : ''}${E.fmtM((t.cfg.ch1 - t.cfg.ch0) / 1000, 2)} km`, t.st.project, linPer(t), twarn(t).length]), ['🌉 Cầu (' + E.NB() + ' cầu)', `${TT.pile.total} cọc · ${TT.girder.total} dầm`, bPct, brPer, brows.reduce((a, r) => a + r.w.filter(w => w.level === 'late').length, 0)], ...(road ? [['🛣️ ' + E.esc(road.cfg.name), `${E.fmtM(road.st.len / 1000, 2)} km`, road.st.project, linPer(road), wN(road.cfg, road.st)]] : [])];
  const tP = tuns.length ? tuns.reduce((a, t) => a + t.st.project, 0) / tuns.length : null,
    mainP = [...(tP != null ? [tP] : []), bPct, ...(road ? [road.st.project] : [])],
    tot = mainP.reduce((a, x) => a + x, 0) / mainP.length;
  const linTable = x => `<table class="grid compact rpt"><thead><tr><th>Hạng mục</th><th class="r">Tổng (m)</th><th class="r">Trong kỳ</th><th class="r">Lũy kế</th><th class="r">Còn lại</th><th>% lũy kế</th></tr></thead><tbody>
    ${itemsOf(x.cfg).map(([k]) => {
    const Q = x.p.Q[k],
      pc = x.p.pct(k);
    return `<tr><td><i class="sw" style="background:${E.COLS(x.cfg)[k]}"></i>${E.NM(k)}</td><td class="r">${E.fmtM(Q.len, 0)}</td><td class="r">${Q.periodLen ? '+' + E.fmtM(Q.periodLen, 1) : '–'}</td><td class="r"><b>${E.fmtM(Q.doneLen, 1)}</b></td><td class="r">${E.fmtM(Q.len - Q.doneLen, 1)}</td><td class="rbar">${E.bar(pc, E.COLS(x.cfg)[k])}<b>${pc.toFixed(1)}%</b></td></tr>`;
  }).join('')}</tbody></table>`;
  const f = o => `${o.done}/${o.total}`;
  let n = 0,
    m = 0;
  const H = t => {
      m = 0;
      return `<h3>${['I', 'II', 'III', 'IV', 'V', 'VI'][n++]}. ${t}</h3>`;
    },
    H2 = t => `<h4 class="rp-h4">${n}.${++m}. ${t}</h4>`;
  // cảnh báo gộp theo nhóm (không lặp lại số liệu đã có ở các bảng)
  const WG = [...tuns.map(t => ['🚇 ' + t.cfg.name, twarn(t).map(w => w.text)]), ...(road ? [['🛣️ ' + road.cfg.name, E.tunnelWarnings(road.cfg, road.st).map(w => w.text)]] : []), ['🌉 Cầu – siêu âm, PDA, khoan mùn quá hạn', brows.flatMap(r => r.w.filter(w => w.level === 'late').map(w => `${r.c.name}: ${w.text}`))], ...(E.CTR_ON() ? [['👷 Nhà thầu chậm tiến độ', E.ctrWarnings().map(w => w.text)]] : [])].filter(g => g[1].length);
  const nW = WG.reduce((a, g) => a + g[1].length, 0);
  setHTML(E.$('#rpBody'), bar_ + `<div id="report" class="report">
   ${E.reportHead(`BÁO CÁO TIẾN ĐỘ TỔNG THỂ${E.PTX()}`, E.esc(E.S.project.projectName) + ' · Km39+740 – Km60+000')}
   ${H('Tổng hợp chung')}
   <p class="rp-lead">Đến ngày <b>${fmtDate(E.D)}</b>, toàn dự án đạt <b>${tot.toFixed(1)}%</b> (trung bình ${mainP.length} hạng mục chính)${E.RP.from ? `; kỳ báo cáo ${fmtDate(E.RP.from)} – ${fmtDate(E.RP.to)}` : ''}. ${nW ? `Có <b class="late">${nW} cảnh báo</b> cần xử lý (mục ${['I', 'II', 'III', 'IV', 'V'][E.CTR_ON() ? 3 : 2]}).` : 'Không có cảnh báo quá hạn.'}</p>
   <table class="grid compact rpt"><thead><tr><th>Hạng mục chính</th><th>Quy mô</th><th>% lũy kế</th><th>Thi công trong kỳ</th><th class="c">Cảnh báo</th></tr></thead><tbody>
   ${cats.map(c => `<tr><td><b>${c[0]}</b></td><td class="small">${c[1]}</td><td class="rbar">${E.bar(c[2])}<b>${c[2].toFixed(1)}%</b></td><td class="small">${c[3]}</td><td class="c">${c[4] ? `<b class="late">${c[4]}</b>` : '✓'}</td></tr>`).join('')}
   <tr class="tot"><td><b>Toàn dự án</b></td><td></td><td class="rbar">${E.bar(tot)}<b>${tot.toFixed(1)}%</b></td><td></td><td></td></tr></tbody></table>
   <div class="rp-strip">${E.routeStripSVG(d)}</div>
   ${H('Chi tiết theo hạng mục')}
   ${tuns.map(t => H2(E.esc(t.cfg.name) + ` <span class="muted small">· ${E.esc(t.cfg.km)}${t.n > 1 ? ' · ' + t.n + ' ống' : ''}</span>`) + linTable(t)).join('')}
   ${H2(`Cầu – ${E.NB()} cầu <span class="muted small">· đã làm/tổng, <em class="inper">+</em> trong kỳ</span>`)}
   <table class="grid compact rpt"><thead><tr><th>Cầu</th><th class="c">Cọc</th><th class="c">Bệ</th><th class="c">Thân (đốt)</th><th class="c">Xà mũ</th><th class="c">Đúc dầm</th><th class="c">Lắp dầm</th><th class="c">Bản mặt cầu</th><th>% hoàn thành</th></tr></thead><tbody>
   ${brows.map(r => `<tr><td><b>${E.esc(r.c.name)}</b></td>${['pile', 'cap', 'body', 'capbeam', 'cast', 'girder', 'deck'].map(k => `<td class="c">${f(r.Q[k])}${r.Q[k].period ? ` <em class="inper">+${r.Q[k].period}</em>` : ''}</td>`).join('')}<td class="rbar">${E.bar(r.s.project)}<b>${r.s.project.toFixed(1)}%</b></td></tr>`).join('')}
   <tr class="tot"><td><b>Cộng</b></td>${['pile', 'cap', 'body', 'capbeam', 'cast', 'girder', 'deck'].map(k => `<td class="c"><b>${f(TT[k])}</b>${TT[k].period ? ` <em class="inper">+${TT[k].period}</em>` : ''}</td>`).join('')}<td class="rbar">${E.bar(bPct)}<b>${bPct.toFixed(1)}%</b></td></tr></tbody></table>
   ${road ? H2(E.esc(road.cfg.name) + ` <span class="muted small">· ${E.esc(road.cfg.km)} · tính ${E.fmtM(road.st.len / 1000, 2)} km${E.CTR_ON() ? ' (không gồm đoạn NBM, Dacinco)' : ''}</span>`) + linTable(road) : ''}
   ${E.CTR_ON() ? H('Tiến độ theo nhà thầu') + E.ctrHTML(false) : ''}
   ${H('Cảnh báo và kiến nghị')}
   ${nW ? WG.map(([g, L]) => `<div class="rp-wg"><b>${E.esc(g)}</b> <span class="muted small">(${L.length})</span><ul class="rp-warn">${L.slice(0, 8).map(x => `<li>${E.esc(x)}</li>`).join('')}${L.length > 8 ? `<li class="muted">… và ${L.length - 8} cảnh báo khác</li>` : ''}</ul></div>`).join('') : '<p>Không có cảnh báo quá hạn tại ngày báo cáo.</p>'}
   ${(() => {
    const K = [];
    if (E.CTR_ON()) for (const w of E.ctrWarnings()) K.push(`Đề nghị ${CTR[w.k].full} bổ sung nhân lực, thiết bị, lập biện pháp đẩy nhanh tiến độ${w.level === 'late' ? ' (chậm tiến độ)' : ''}.`);
    const lb = brows.filter(r => r.w.some(w => w.level === 'late'));
    if (lb.length) K.push(`Hoàn thành thí nghiệm kiểm tra cọc (siêu âm, PDA, khoan mùn) quá hạn tại: ${lb.map(r => r.c.name).join(', ')}.`);
    if (tuns.some(t => twarn(t).length) || road && E.tunnelWarnings(road.cfg, road.st).length) K.push('Rà soát trình tự thi công các đoạn có cảnh báo trình tự (hầm, đường); bổ sung nghiệm thu lớp dưới trước khi thi công lớp trên.');
    return K.length ? `<p class="rp-k"><b>Kiến nghị:</b></p><ol class="rp-warn">${K.map(x => `<li>${E.esc(x)}</li>`).join('')}</ol>` : '';
  })()}
   ${sg.length ? `<div class="sign" style="grid-template-columns:repeat(${sg.length},1fr)">${sg.map(x => `<div>${E.esc(x)}<br><br><br></div>`).join('')}</div>` : ''}</div>`);
}
// ---- báo cáo hầm
// ---- báo cáo hầm
function renderTunnelReport(bar_, ids = BRIDGE_IDS) {
  const rows = ids.map(id => ({
    id,
    c: E.S.bridges[id].config,
    s: tunnelState(E.S.bridges[id].config, E.S.bridges[id], E.D, E.RP.from, E.RP.to)
  }));
  const sg = (E.S.project.signers || '').split(';').map(x => x.trim()).filter(Boolean);
  const twin = rows.length > 1 && !E.TUNP(),
    tnm = r => twin ? r.c.tubeName || r.c.name : r.c.name;
  const det = rows.flatMap(r => tEvents(r.id).filter(e => e.d >= E.RP.from && e.d <= E.RP.to).map(e => ({
    ...e,
    tube: tnm(r)
  }))).sort((a, b) => a.d.localeCompare(b.d) || a.k.localeCompare(b.k));
  setHTML(E.$('#rpBody'), bar_ + `<div id="report" class="report">
   ${E.reportHead(`BÁO CÁO TIẾN ĐỘ${E.PTX()} – ${E.esc((E.TUNP() ? E.S.project.shortName || E.S.project.projectName : rows[0].c.name).toUpperCase())}`, E.esc(E.S.project.projectName) + (E.TUNP() ? '' : ' · ' + E.esc(rows[0].c.km)))}
   ${twin ? (() => {
    const all = E.combState(rows.map(r => r.s)),
      its = E.TI(rows[0].c),
      C = E.COLS(rows[0].c);
    const cell = (Q, p) => `<td class="r">${Q.periodLen ? '+' + E.fmtM(Q.periodLen, 1) : '–'}</td><td class="r"><b>${E.fmtM(Q.doneLen, 1)}</b></td><td class="r">${p.toFixed(1)}%</td>`;
    return `<h3>Khối lượng theo ống hầm <span class="muted small">· đơn vị m · mỗi ống ${E.fmtM(rows[0].s.len, 0)} m</span></h3>
      <table class="grid compact rpt tube-cmp"><thead><tr><th rowspan="2">Hạng mục</th>${rows.map(r => `<th colspan="3" class="c">${E.esc(tnm(r))}</th>`).join('')}<th colspan="4" class="c">Cả hầm (${rows.length} ống)</th></tr>
        <tr>${rows.map(() => '<th class="r">Trong kỳ</th><th class="r">Lũy kế</th><th class="r">%</th>').join('')}<th class="r">Tổng</th><th class="r">Trong kỳ</th><th class="r">Lũy kế</th><th>%</th></tr></thead><tbody>
      ${its.map(([k, n]) => `<tr><td><i class="sw" style="background:${C[k]}"></i>${n}</td>${rows.map(r => cell(r.s.Q[k], r.s.pct(k))).join('')}<td class="r">${E.fmtM(all.Q[k].len, 0)}</td><td class="r">${all.Q[k].periodLen ? '+' + E.fmtM(all.Q[k].periodLen, 1) : '–'}</td><td class="r"><b>${E.fmtM(all.Q[k].doneLen, 1)}</b></td><td class="rbar">${E.bar(all.pct(k), C[k])}<b>${all.pct(k).toFixed(1)}%</b></td></tr>`).join('')}
      <tr class="tot"><td><b>Trung bình</b></td>${rows.map(r => `<td></td><td></td><td class="r"><b>${r.s.project.toFixed(1)}%</b></td>`).join('')}<td></td><td></td><td></td><td class="rbar">${E.bar(all.project)}<b>${all.project.toFixed(1)}%</b></td></tr></tbody></table>`;
  })() : ''}
   ${rows.map(r => `<h3>${E.esc(tnm(r))} <span class="muted small">· ${E.esc(r.c.km)} · ${E.fmtM(r.s.len, 2)} m</span></h3>
    <div class="rp-kpis lin" style="--n:${E.TI(r.c).length}"><div class="rk-main"><b>${r.s.project.toFixed(1)}%</b><span>trung bình ${E.TI(r.c).length} hạng mục</span><em>+${E.fmtM(E.TI(r.c).reduce((a, [k]) => a + r.s.Q[k].periodLen, 0))} m trong kỳ</em></div>${E.TI(r.c).map(([k]) => `<div style="--c:${E.COLS(r.c)[k]}"><span>${E.NM(k)}</span><b>${r.s.pct(k).toFixed(1)}%</b>${r.s.Q[k].periodLen ? `<em>+${E.fmtM(r.s.Q[k].periodLen)} m</em>` : '<em class="muted">–</em>'}</div>`).join('')}</div>
    <table class="grid compact rpt"><thead><tr><th>Hạng mục</th><th>ĐVT</th><th class="r">Tổng</th><th class="r">Trong kỳ</th><th class="r">Lũy kế</th><th class="r">Còn lại</th><th>% lũy kế</th><th class="r">${r.c.type === 'road' ? 'Ngày thi công' : 'Block / ngày thi công'}</th></tr></thead><tbody>
    ${E.TI(r.c).map(([k, n]) => {
    const Q = r.s.Q[k],
      p = r.s.pct(k);
    return `<tr><td><i class="sw" style="background:${E.COLS(r.c)[k]}"></i>${n}</td><td>m</td><td class="r">${E.fmtM(Q.len, 2)}</td><td class="r">${Q.periodLen ? '+' + E.fmtM(Q.periodLen, 2) : '–'}</td><td class="r"><b>${E.fmtM(Q.doneLen, 2)}</b></td><td class="r">${E.fmtM(Q.len - Q.doneLen, 2)}</td><td class="rbar">${E.bar(p, E.COLS(r.c)[k])}<b>${p.toFixed(1)}%</b></td><td class="r">${!isBlockItem(k) ? Q.days + ' ngày' : `${Q.done}/${Q.total}${Q.period ? ` (+${Q.period})` : ''}`}</td></tr>`;
  }).join('')}</tbody></table>
    <div class="rp-strip">${stripSVG(r.c, r.s, E.COLS(r.c))}</div>`).join('')}
   <h3>Chi tiết thi công trong kỳ (${det.length})</h3>
   ${det.length ? `<table class="grid compact small"><thead><tr><th>Ngày</th>${rows.length > 1 ? '<th>Ống hầm</th>' : ''}<th>Hạng mục</th><th>Vị trí</th><th class="r">Khối lượng (m)</th></tr></thead><tbody>${det.map(e => `<tr><td>${fmtDate(e.d)}</td>${rows.length > 1 ? `<td>${E.esc(e.tube)}</td>` : ''}<td>${TNAME[e.k]}</td><td>${E.esc(e.where)}</td><td class="r">${E.fmtM(e.m, 2)}</td></tr>`).join('')}</tbody></table>` : '<p class="muted">Không có khối lượng thi công trong kỳ.</p>'}
   ${rows.flatMap(r => E.tunnelWarnings(r.c, r.s)).length ? `<h3>Cảnh báo trình tự</h3>${rows.flatMap(r => E.tunnelWarnings(r.c, r.s).map(w => `<p class="${w.level === 'late' ? 'late' : ''}">⚠ ${E.esc(tnm(r))}: ${E.esc(w.text)} – <span class="small">${E.esc(w.sub)}</span></p>`)).join('')}` : ''}
   ${sg.length ? `<div class="sign" style="grid-template-columns:repeat(${sg.length},1fr)">${sg.map(x => `<div>${E.esc(x)}<br><br><br></div>`).join('')}</div>` : ''}</div>`);
}
// ---- cài đặt dự án hầm
// ---- cài đặt dự án hầm
function renderTunnelSettings() {
  const c = E.CF,
    ad = !E.ONLINE || E.isAdmin(),
    road = E.ROADK(),
    mixed = E.MIXED();
  const exTxt = (c.excl || []).map(x => `${fmtKm(x.from)} - ${fmtKm(x.to)} ${x.name}`).join('\n');
  const itemCard = road ? `<div class="card"><h3>Tuyến đường đang chọn</h3>
    <label class="full">Tên<input data-tcfg="name" value="${E.esc(c.name)}" ${ad ? '' : 'disabled'}></label>
    <table class="grid compact kv"><tbody><tr><td>Lý trình</td><td>${E.esc(c.km)}</td></tr><tr><td>Chiều dài tuyến</td><td>${E.fmtM(c.ch1 - c.ch0, 2)} m</td></tr>
    <tr><td>Tính khối lượng</td><td>${E.fmtM(E.TST?.len || 0, 2)} m (đã trừ cầu, hầm)</td></tr>
    <tr><td>Kết cấu (dưới → trên)</td><td>${E.TI().map(([k]) => E.NM(k)).join(' → ')}</td></tr></tbody></table>
    <label class="full">Đoạn không tính khối lượng đường (cầu, hầm) – mỗi dòng: Km đầu - Km cuối Tên
      <textarea id="rExcl" rows="${Math.min(12, (c.excl || []).length + 2)}" ${ad ? '' : 'disabled'}>${E.esc(exTxt)}</textarea></label>
    <p class="small muted">Lý trình cầu lấy theo lý trình tim cầu ± ½ tổng chiều dài nhịp + 8 m mỗi đầu (ước tính). Cầu Gròi 2 (Km45+882,55), Gròi 3 (Km48+047,78) chưa có trong danh sách theo dõi – thêm dòng nếu cần trừ.</p></div>` : `<div class="card"><h3>${mixed ? 'Hầm đang chọn' : 'Ống hầm đang chọn'}</h3>
    <label class="full">Tên ${mixed ? 'hầm' : 'ống hầm'}<input data-tcfg="name" value="${E.esc(c.name)}" ${ad ? '' : 'disabled'}></label>
    <table class="grid compact kv"><tbody><tr><td>Lý trình</td><td>${E.esc(c.km)}</td></tr><tr><td>Chiều dài</td><td>${E.fmtM(c.ch1 - c.ch0, 2)} m</td></tr>
    <tr><td>Hạng mục theo dõi</td><td>${E.TI().map(([k]) => E.NM(k)).join(', ')}</td></tr>
    <tr><td>Số block vỏ hầm</td><td>${c.blocks.length} block (dày ${[...new Set(c.blocks.map(b => b.t))].join(' / ')} cm)${c.blocksNote ? `<div class="small muted">${E.esc(c.blocksNote)}</div>` : ''}</td></tr>
    <tr><td>Đoạn vỏ đã thi công trước</td><td>${E.preLen(c) ? `${E.fmtM(E.preLen(c), 2)} m: ${E.esc(E.preTxt(c))}` : 'không'}</td></tr></tbody></table>
    ${mixed && ad ? `<label>Chia lại block đều, dài (m)<input type="number" id="akBlockL" min="4" max="30" step="0.5" value="${(+(c.blocks[0]?.L || 12)).toFixed(1)}"></label><p class="tiny muted">Tiến độ block giữ theo mã B1, B2… Khi có bảng block thiết kế, gửi file để cập nhật chính xác.</p>` : ''}
    ${E.TUNP() ? '<p class="small muted">Muốn đổi lý trình, danh sách block hoặc vị trí đoạn đã thi công: tải "File mẫu của dự án đang mở", sửa rồi chọn "Cập nhật dự án đang mở" (tiến độ các block giữ nguyên mã được giữ lại).</p>' : ''}</div>`;
  setHTML(E.$('#tab-settings'), `<div class="set-grid">${E.onlineSettingsHTML()}
  ${ad ? E.importCardHTML() + E.projectCardHTML() + '</div>' : ''}
  ${itemCard}
  <div class="card wide"><h3>Dữ liệu</h3><div class="btns">
    <button class="btn" data-act="backup">💾 Sao lưu (JSON)</button>${ad ? '<button class="btn ghost" data-act="restore">📂 Khôi phục từ JSON</button>' : ''}
    <button class="btn ghost" data-act="xlsx">⬇ Xuất Excel tiến độ ${road ? 'đường' : 'hầm'}</button></div>
    ${mixed ? '<p class="small muted">Cài đặt riêng của từng cầu (mố trụ, nhịp, dầm, quy tắc siêu âm / PDA): chọn cầu ở ô "Hạng mục" đầu trang.</p>' : ''}</div>
  </div><p class="small muted center">Phiên bản ${APP_VERSION} · ${mixed ? 'dự án cầu – hầm – đường' : 'dự án hầm'}</p>`);
}
function tunnelXlsx(ids = BRIDGE_IDS) {
  const cfg0 = E.S.bridges[ids[0]].config,
    items = E.TI(cfg0),
    road = cfg0.type === 'road';
  const sheets = [],
    sum = [[road ? 'Tuyến' : 'Ống hầm', 'Lý trình', 'Chiều dài tính KL (m)', ...items.flatMap(([, n]) => [n + ' đã TC (m)', '%'])]];
  sheets.push({
    name: 'Tong hop',
    rows: sum,
    widths: [24, 30, 14, ...Array(items.length * 2).fill(14)]
  });
  for (const id of ids) {
    const b = E.S.bridges[id],
      c = b.config,
      s2 = tunnelState(c, b, E.D),
      its = E.TI(c);
    sum.push([c.name, c.km, +s2.len.toFixed(2), ...its.flatMap(([k]) => [+s2.Q[k].doneLen.toFixed(2), +s2.pct(k).toFixed(1)])]);
    if (its.some(([k]) => isBlockItem(k))) {
      const bl = [['Block', 'Từ lý trình', 'Đến lý trình', 'Dài (m)', 'Dày (cm)', 'Lớp phòng nước – ngày', 'BT vỏ hầm – ngày']];
      for (const x of s2.blocks) bl.push([x.name, fmtKm(x.s), fmtKm(x.e), +(x.e - x.s).toFixed(2), x.t, b.wp?.[x.code]?.done ? fmtDate(b.wp[x.code].date) || 'Đã thi công' : '', b.prog[x.code]?.done ? fmtDate(b.prog[x.code].date) || 'Đã thi công' : '']);
      sheets.push({
        name: E.sheetName(c.name + ' - block'),
        rows: bl,
        widths: [16, 14, 14, 9, 9, 18, 18]
      });
    }
    const sg = [['Ngày', 'Hạng mục', 'Từ lý trình', 'Đến lý trình', 'Dài (m)', 'Ghi chú']];
    for (const [k] of its.filter(([k]) => !isBlockItem(k))) for (const e of Object.values(b[k] || {}).sort((x, y) => x.date.localeCompare(y.date))) sg.push([fmtDate(e.date), TNAME[k], fmtKm(Math.min(e.from, e.to)), fmtKm(Math.max(e.from, e.to)), +Math.abs(e.to - e.from).toFixed(2), e.note || '']);
    sheets.push({
      name: E.sheetName(c.name + ' - theo ngay'),
      rows: sg,
      widths: [12, 30, 14, 14, 10, 30]
    });
  }
  download(`tien-do-${road ? 'duong' : 'ham'}_${E.D.replace(/-/g, '')}.xlsx`, toXLSX(sheets));
}

// ================================================================ BÁO CÁO

// dòng có thanh tiến độ: hạng mục | ĐVT | tổng | trong kỳ | lũy kế | còn lại | % + thanh

// khối lượng thi công của 1 cầu, có số trong kỳ
export { renderTOver, renderT3DSide, renderRoute, renderRouteSide, renderRouteLegend, renderTInput, renderTotalReport, renderTunnelReport, renderTunnelSettings, tunnelXlsx };
