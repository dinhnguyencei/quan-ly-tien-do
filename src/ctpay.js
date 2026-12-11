// v5.46 – THANH TOÁN NHÀ THẦU: tải các bảng thanh toán Excel (mỗi nhà thầu một kiểu), tự quét và dựng cây hạng mục đã thanh toán theo từng cầu.
// Dữ liệu: projects/{pid}/ctpay/{id} = { bridgeId, bridgeName, dot, ngay, nhaThau, fileName, sheet, mode, check, cols, items[], total, createdBy, createdAt, deleted }
// Quyền: Quản trị và Nhập liệu của dự án (tiền thanh toán không cho người chỉ xem).
import { parseWorkbook, parseSheet, detectMeta, buildTree, norm, reconcile } from './ctpay-parse.js';
import { setHTML, insertHTML } from './ui/html';

let C = null;
const CP = { pid: null, lists: [], loaded: false, err: '', unsub: null, bridge: '', upto: '', q: '', open: new Set(), all: false, onlyLeft: false };
export function initCtpay(ctx) { C = ctx; }

const esc = s => C.esc(s);
const money = v => v == null || v === '' ? '' : Math.round(v).toLocaleString('vi-VN');
const qty = v => v == null || v === '' ? '' : (+v).toLocaleString('vi-VN', { maximumFractionDigits: 3 });
const pctTxt = p => p == null ? '' : (p * 100).toFixed(p < 0.1 && p > 0 ? 1 : 0) + '%';
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const canSee = () => !C.ONLINE() || C.isAdmin() || C.ME()?.role === 'editor';
const LSK = () => 'cau-ctpay-' + CP.pid;
const colPath = () => `projects/${CP.pid}/ctpay`;

function load() {
  const pid = C.PID();
  if (CP.pid === pid && (CP.loaded || CP.unsub)) return;
  CP.unsub?.(); CP.unsub = null; CP.pid = pid; CP.loaded = false; CP.err = ''; CP.lists = []; CP.bridge = ''; CP.open.clear();
  if (!C.ONLINE()) { try { CP.lists = Object.values(JSON.parse(localStorage.getItem(LSK()) || '{}')); } catch (e) { } CP.loaded = true; return; }
  CP.unsub = C.CLOUD().watchCol(colPath(), L => { CP.lists = L; CP.loaded = true; C.rerender('ctpay'); }, e => { CP.err = e.message; CP.loaded = true; C.rerender('ctpay'); });
}
async function put(id, doc) {
  const me = C.ME() || {}; doc = { ...doc, updatedAt: new Date().toISOString(), updatedBy: me.email || 'local' }; delete doc.id;
  if (!C.ONLINE()) { let db = {}; try { db = JSON.parse(localStorage.getItem(LSK()) || '{}'); } catch (e) { } db[id] = { id, ...doc }; localStorage.setItem(LSK(), JSON.stringify(db)); CP.lists = Object.values(db); return; }
  await C.CLOUD().set(colPath() + '/' + id, doc);
  try { await C.CLOUD().addLogs([{ bridge: doc.bridgeId || '', kind: 'ctpay', code: id, before: '', after: `${doc.deleted ? 'Xóa' : 'Lưu'} bảng thanh toán đợt ${doc.dot} – ${doc.bridgeName} (${doc.fileName || ''})`, uid: me.uid, email: me.email, name: me.name || me.email }], C.logsPath()); } catch (e) { }
}

// ---------------------------------------------------------------- cầu
const bridges = () => C.bridges();
const bKey = l => l.bridgeId || 'x:' + norm(l.bridgeName);
const bName = k => { const b = bridges().find(x => x.id === k); if (b) return b.name + (b.km && !b.name.includes(b.km) ? ' · ' + b.km : ''); const l = CP.lists.find(x => bKey(x) === k); return l ? l.bridgeName : k; };
function guessBridge(meta, fileName) {
  const B = bridges(), txt = norm(fileName + ' ' + (meta.side || ''));
  if (meta.km) {
    const k = norm(meta.km).replace(/\s/g, ''), hits = B.filter(b => norm(b.km + ' ' + b.name).replace(/\s/g, '').includes(k));
    if (hits.length === 1) return hits[0].id;
    if (hits.length > 1) { const side = /trai/.test(txt) ? 'trai' : /phai/.test(txt) ? 'phai' : ''; const h = hits.find(b => side && norm(b.name).includes(side)); return (h || hits[0]).id; }
  }
  const byName = B.find(b => norm(b.name).length > 4 && txt.includes(norm(b.name).replace(/^cau /, '')));
  return byName ? byName.id : '';
}

// ---------------------------------------------------------------- giao diện chính
export function renderCtpay() {
  const host = C.$('#tab-ctpay'); if (!host) return;
  if (!canSee()) { setHTML(host, '<div class="card"><p class="muted">Mục Thanh toán nhà thầu chỉ dành cho Quản trị và người Nhập liệu của dự án.</p></div>'); return; }
  load();
  if (!CP.loaded) { setHTML(host, '<div class="card"><p class="muted">Đang tải…</p></div>'); return; }
  if (CP.err) { setHTML(host, `<div class="card"><p class="muted">Không đọc được dữ liệu: ${esc(CP.err)}</p><p class="small muted">Nếu báo thiếu quyền: quy tắc bảo mật Firestore chưa có mục <code>ctpay</code> – Quản trị cần cập nhật quy tắc (file firestore.rules mới).</p></div>`); return; }
  const live = CP.lists.filter(l => !l.deleted);
  const keys = [...new Set(live.map(bKey))];
  if (!keys.includes(CP.bridge)) CP.bridge = keys.includes(C.active()) ? C.active() : keys[0] || '';
  const mine = live.filter(l => bKey(l) === CP.bridge).sort((a, b) => (+b.dot || 0) - (+a.dot || 0));
  const dots = [...new Set(mine.map(l => +l.dot || 0))].sort((a, b) => a - b);
  const upto = CP.upto && dots.includes(+CP.upto) ? +CP.upto : Infinity;
  const T = buildTree(mine, upto);
  const pTot = T.thd > 0 ? T.ttLK / T.thd : null;
  const latest = mine.find(l => (+l.dot || 0) <= upto);
  setHTML(host, `
  <div class="filters ctp-bar">
    <select id="ctpBridge" title="Cầu / hạng mục">${keys.length ? keys.map(k => `<option value="${esc(k)}" ${k === CP.bridge ? 'selected' : ''}>${esc(bName(k))}</option>`).join('') : '<option value="">Chưa có bảng thanh toán nào</option>'}</select>
    ${dots.length > 1 ? `<select id="ctpUpto" title="Xem lũy kế đến đợt"><option value="">Lũy kế đến đợt mới nhất</option>${dots.map(d => `<option value="${d}" ${+CP.upto === d ? 'selected' : ''}>Lũy kế đến đợt ${d}</option>`).join('')}</select>` : ''}
    <input type="search" id="ctpQ" placeholder="Tìm hạng mục…" value="${esc(CP.q)}">
    <label class="chk small"><input type="checkbox" id="ctpLeft" ${CP.onlyLeft ? 'checked' : ''}> Chỉ hạng mục chưa thanh toán đủ</label>
    <span class="grow"></span>
    <button class="btn sm" data-ct="imp">📥 Tải bảng thanh toán (Excel)</button>
    ${mine.length ? '<button class="btn sm ghost" data-ct="exp">⬇ Xuất cây (Excel)</button>' : ''}
  </div>
  ${!mine.length ? `<div class="card ctp-empty"><h3>Chưa có bảng thanh toán</h3><p>Bấm <b>📥 Tải bảng thanh toán</b> và chọn một hoặc nhiều file Excel nhà thầu gửi (mỗi file một đợt, kiểu bảng nào cũng được). Ứng dụng tự tìm dòng tiêu đề, các cột STT – Nội dung – ĐVT – Khối lượng – Đơn giá – Thành tiền, nhận cấp hạng mục theo cách đánh số (A, I, 1, 1.1, a, -…) và dựng cây đã thanh toán của từng cầu.</p><p class="small muted">Trước khi lưu luôn có bước xem trước để chỉnh cột, cấp hạng mục và chọn cầu.</p></div>` : `
  <div class="kpis ctp-kpis">
    <div class="kpi"><b>${money(T.thd) || '—'}</b><span>giá trị hợp đồng / dự toán (đ)</span></div>
    <div class="kpi"><b>${money(T.ttLK)}</b><span>đã thanh toán lũy kế đến đợt ${T.latestDot ?? ''} (đ)</span></div>
    <div class="kpi"><b>${pctTxt(pTot) || '—'}</b><span>tỷ lệ đã thanh toán</span><i class="ctp-bar-i"><i style="width:${Math.min(100, (pTot || 0) * 100)}%"></i></i></div>
    <div class="kpi"><b>${money(T.ttKy)}</b><span>riêng đợt ${T.latestDot ?? ''} (đ)</span></div>
    <div class="kpi"><b>${mine.length}</b><span>bảng đã tải · ${dots.length} đợt</span></div>
  </div>
  <div class="card ctp-tree-card">
    <div class="ctp-tools"><button class="btn sm ghost" data-ct="openAll">⊞ Mở hết</button><button class="btn sm ghost" data-ct="closeAll">⊟ Thu gọn</button>
      <span class="small muted">${latest?.check ? (latest.check.match ? `✔ Tổng cây khớp dòng tổng cộng trong file đợt ${latest.dot}` : `⚠ Đợt ${latest.dot}: tổng đọc được ${money(latest.mode === 'add' ? latest.check.all : latest.check.own)} ≠ tổng trong file ${money(latest.check.file)} – kiểm tra lại cấp hạng mục`) : ''}${T.cumDot != null && mine.some(l => (+l.dot || 0) < T.cumDot) ? ` · Lũy kế lấy theo bảng đợt ${T.cumDot}; hạng mục chỉ có ở đợt cũ hiện mờ, không cộng vào tổng` : ''}</span></div>
    <div class="ctp-tree" role="tree">
      <div class="ctp-row ctp-head"><span>Hạng mục</span><span>ĐVT</span><span class="num">KL hợp đồng</span><span class="num">KL đã TT</span><span>Tỷ lệ</span><span class="num">Giá trị đã TT (đ)</span><span class="num">Đợt ${T.latestDot ?? ''} (đ)</span></div>
      ${treeHTML(T)}
    </div>
  </div>`}
  ${mine.length ? listHTML(mine) : ''}`);
  bind(host);
}
function match(nd, q) { return !q || norm(nd.n + ' ' + (nd.c || '')).includes(q) || nd.kids.some(k => match(k, q)); }
function left(nd) { if (nd.stale) return false; const own = (nd.hd > 0 || nd.thd > 0) && (nd.pct == null || nd.pct < 0.995); return nd.kids.length ? own || nd.kids.some(left) : nd.pct == null || nd.pct < 0.995; }
function treeHTML(T) {
  const q = norm(CP.q), out = [];
  const walk = (nd, d, path) => {
    const id = path; if (!match(nd, q) || (CP.onlyLeft && !left(nd))) return;
    const has = nd.kids.length > 0, open = CP.all || CP.open.has(id) || (q && has) || CP.onlyLeft || d < 1;
    const p = nd.pct, cls = nd.stale ? 'stale' : p == null ? '' : p >= 0.995 ? 'full' : p > 0 ? 'part' : 'none';
    out.push(`<div class="ctp-row lv${Math.min(d, 6)} ${cls}" role="treeitem" ${has ? `aria-expanded="${open}"` : ''} title="${esc((nd.c ? nd.c + ' ' : '') + nd.n)}${nd.stale ? ' – chỉ có ở bảng đợt cũ (' + nd.lastDot + ')' : ''}${nd.own_ttLK != null ? ' – riêng dòng này ' + money(nd.own_ttLK) + ' đ' : ''}">
      <span class="ctp-n" style="padding-left:${d * 18}px">${has ? `<button class="ctp-tg" data-ct="tg" data-id="${esc(id)}" aria-label="${open ? 'Thu gọn' : 'Mở'}">${open ? '▾' : '▸'}</button><span class="ctp-ic">📁</span>` : '<span class="ctp-tg"></span><span class="ctp-ic">📄</span>'}${nd.c ? `<b class="ctp-c">${esc(nd.c)}</b> ` : ''}${esc(nd.n)}</span>
      <span>${esc(nd.u || '')}</span><span class="num">${qty(nd.hd)}</span><span class="num">${qty(nd.klLK)}</span>
      <span>${p == null ? '' : `<i class="ctp-pb"><i style="width:${Math.min(100, p * 100)}%"></i></i><small>${pctTxt(p)}</small>`}</span>
      <span class="num">${money(nd.ttLK)}</span><span class="num muted">${money(nd.ttKy)}</span></div>`);
    if (has && open) nd.kids.forEach((k, i) => walk(k, d + 1, path + '/' + i));
  };
  T.kids.forEach((k, i) => walk(k, 0, String(i)));
  return out.join('') || '<p class="muted small" style="padding:10px">Không có hạng mục phù hợp.</p>';
}
function listHTML(mine) {
  return `<div class="card"><h3>Các bảng đã tải – ${esc(bName(CP.bridge))}</h3><div class="tbl-wrap"><table class="grid compact"><thead><tr><th>Đợt</th><th>Ngày</th><th>File / sheet</th><th>Nhà thầu</th><th class="num">Số dòng</th><th class="num">Tổng cộng trong file (đ)</th><th>Đối chiếu</th><th>Người tải</th><th></th></tr></thead><tbody>
  ${mine.map(l => `<tr><td><b>${esc(l.dot)}</b></td><td class="nowrap">${l.ngay ? C.fmtDate(l.ngay) : ''}</td><td class="small">${esc(l.fileName || '')}${l.sheet ? ' · ' + esc(l.sheet) : ''}</td><td class="small">${esc(l.nhaThau || '')}</td><td class="num">${(l.items || []).length}</td>
    <td class="num">${money(l.total?.tlk ?? l.total?.tky)}</td><td>${l.check ? (l.check.match ? '<span class="ok-t">✔ khớp</span>' : '<span class="warn-t">⚠ lệch</span>') : '<span class="muted small">không có dòng tổng</span>'}</td>
    <td class="small">${esc((l.createdBy || '').split('@')[0])}</td><td class="nowrap"><button class="btn sm ghost" data-ct="edit" data-id="${esc(l.id)}">Sửa</button> <button class="btn sm ghost" data-ct="del" data-id="${esc(l.id)}">Xóa</button></td></tr>`).join('')}
  </tbody></table></div><p class="tiny muted">Mỗi bảng là một đợt. Nếu bảng có cột lũy kế, cây lấy lũy kế của bảng mới nhất; nếu chỉ có cột "kỳ này", cây cộng dồn các đợt.</p></div>`;
}
function bind(host) {
  const g = s => host.querySelector(s);
  g('#ctpBridge') && (g('#ctpBridge').onchange = e => { CP.bridge = e.target.value; CP.upto = ''; CP.open.clear(); renderCtpay(); });
  g('#ctpUpto') && (g('#ctpUpto').onchange = e => { CP.upto = e.target.value; renderCtpay(); });
  g('#ctpLeft') && (g('#ctpLeft').onchange = e => { CP.onlyLeft = e.target.checked; renderCtpay(); });
  const q = g('#ctpQ'); if (q) q.oninput = () => { CP.q = q.value; clearTimeout(q._t); q._t = setTimeout(() => { const pos = q.selectionStart; renderCtpay(); const n = C.$('#ctpQ'); if (n) { n.focus(); n.setSelectionRange(pos, pos); } }, 250); };
  host.onclick = e => {
    const a = e.target.closest('[data-ct]'); if (!a) return;
    const k = a.dataset.ct, id = a.dataset.id;
    if (k === 'tg') { CP.all = false; CP.open.has(id) ? CP.open.delete(id) : CP.open.add(id); renderCtpay(); }
    else if (k === 'openAll') { CP.all = true; renderCtpay(); }
    else if (k === 'closeAll') { CP.all = false; CP.open.clear(); renderCtpay(); }
    else if (k === 'imp') pickFiles();
    else if (k === 'exp') exportTree();
    else if (k === 'edit') { const l = CP.lists.find(x => x.id === id); if (l) openPreview([{ saved: l }], 0); }
    else if (k === 'del') delList(id);
  };
}
async function delList(id) {
  const l = CP.lists.find(x => x.id === id); if (!l) return;
  if (!confirm(`Xóa bảng thanh toán đợt ${l.dot} (${l.fileName || ''}) khỏi cây? Bảng được giữ lại trong dữ liệu (xóa mềm) và có thể khôi phục.`)) return;
  try { await put(id, { ...l, deleted: true }); C.toast('Đã xóa bảng đợt ' + l.dot); renderCtpay(); } catch (e) { C.toast('Không xóa được: ' + e.message, 5000); }
}

// ---------------------------------------------------------------- nhập file
function pickFiles() {
  const inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.xlsx,.xlsm,.xls'; inp.multiple = true;
  inp.onchange = async () => {
    const jobs = [];
    for (const f of inp.files) {
      if (/\.xls$/i.test(f.name)) { C.toast(`"${f.name}" là định dạng Excel cũ (.xls) – mở bằng Excel, Lưu thành .xlsx rồi tải lại.`, 7000); continue; }
      let wb; try { wb = await C.readXLSX(f); } catch (e) { C.toast(`Không đọc được "${f.name}": ${e.message}`, 6000); continue; }
      const res = parseWorkbook(wb);
      if (!res.length) { C.toast(`"${f.name}": không tìm thấy bảng có cột Nội dung và Khối lượng / Thành tiền.`, 6000); continue; }
      jobs.push({ fileName: f.name, wb, res, pick: 0 });
    }
    if (jobs.length) openPreview(jobs, 0);
  };
  inp.click();
}
const FIELDS = [['stt', 'STT'], ['name', 'Nội dung / hạng mục'], ['dvt', 'ĐVT'], ['q:hd', 'KL hợp đồng'], ['q:tr', 'KL lũy kế kỳ trước'], ['q:ky', 'KL kỳ này'], ['q:lk', 'KL lũy kế'], ['dg', 'Đơn giá'], ['t:hd', 'Giá trị hợp đồng'], ['t:tr', 'Giá trị kỳ trước'], ['t:ky', 'Giá trị kỳ này'], ['t:lk', 'Giá trị lũy kế']];
const colName = i => { let s = '', n = i + 1; while (n) { s = String.fromCharCode(65 + (n - 1) % 26) + s; n = Math.floor((n - 1) / 26); } return s; };

// job = { fileName, wb, res, pick } (file mới) hoặc { saved } (sửa bảng đã lưu)
function openPreview(jobs, ji) {
  const job = jobs[ji], dlg = C.$('#dlgHelp');
  let st;   // trạng thái đang xem trước
  if (job.saved) { const l = job.saved; st = { id: l.id, fileName: l.fileName, sheet: l.sheet, items: structuredClone(l.items || []), cols: l.cols || {}, labels: l.labels || [], total: l.total, mode: l.mode, check: l.check, meta: { dot: l.dot, ngay: l.ngay, nhaThau: l.nhaThau }, bridgeId: l.bridgeId, bridgeName: l.bridgeName, noFile: true, createdAt: l.createdAt, createdBy: l.createdBy }; }
  else {
    const r = job.res[job.pick], meta = { ...r.meta, ...detectMeta(job.wb[r.sheet], r.header - 1, job.fileName) };
    st = { id: uid(), fileName: job.fileName, sheet: r.sheet, items: r.items, cols: r.cols, labels: r.labels, total: r.total, mode: r.mode, check: r.check, meta, start: r.start };
    st.bridgeId = guessBridge(meta, job.fileName);
    const used = CP.lists.filter(l => !l.deleted && (l.bridgeId || '') === st.bridgeId).map(l => +l.dot || 0);
    if (!meta.dot) meta.dot = (used.length ? Math.max(...used) : 0) + 1;
  }
  const reparse = () => {
    const rows = job.wb[st.sheet], p = parseSheet(rows, { cols: st.cols, start: st.start != null ? st.start - 1 : undefined });
    if (p.error) { C.toast(p.error); return; }
    Object.assign(st, { items: p.items, total: p.total, mode: p.mode, check: p.check });
  };
  const draw = () => {
    const B = bridges(), other = !st.bridgeId;
    const hdr = st.labels || [];
    const sel = (k) => `<select data-col="${k}"><option value="">—</option>${hdr.map((L, i) => L ? `<option value="${i}" ${st.cols[k] === i ? 'selected' : ''}>${colName(i)}: ${esc(L.slice(0, 40))}</option>` : '').join('')}</select>`;
    const chk = st.check;
    setHTML(dlg, `<div class="dlg-h"><h3>📥 Bảng thanh toán ${jobs.length > 1 ? `(${ji + 1}/${jobs.length}) ` : ''}– ${esc(st.fileName || '')}</h3><button class="btn ghost sm" data-close>✕</button></div>
    <div class="imp-prev ctp-prev">
      <div class="row3">
        <label>Cầu / hạng mục<select id="cpB">${B.map(b => `<option value="${esc(b.id)}" ${b.id === st.bridgeId ? 'selected' : ''}>${esc(b.name)}${b.km && !b.name.includes(b.km) ? ' · ' + esc(b.km) : ''}</option>`).join('')}<option value="" ${other ? 'selected' : ''}>Khác (gõ tên)…</option></select></label>
        <label id="cpBnL" style="${other ? '' : 'display:none'}">Tên cầu / hạng mục<input id="cpBn" value="${esc(st.bridgeName || (st.meta.km ? 'Cầu ' + st.meta.km + (st.meta.side ? ' (' + st.meta.side + ')' : '') : ''))}" placeholder="VD: Cầu Km57+460 (Trái tuyến)"></label>
        <label>Đợt số<input id="cpDot" type="number" min="0" step="1" value="${esc(st.meta.dot ?? '')}"></label>
        <label>Ngày<input id="cpNgay" type="date" value="${esc(st.meta.ngay || '')}"></label>
        <label>Nhà thầu<input id="cpNt" value="${esc(st.meta.nhaThau || '')}"></label>
        ${!st.noFile && job.res.length > 1 ? `<label>Sheet<select id="cpSh">${job.res.map((r, i) => `<option value="${i}" ${i === job.pick ? 'selected' : ''}>${esc(r.sheet)} (${r.items.length} dòng)</option>`).join('')}</select></label>` : ''}
      </div>
      ${st.noFile ? '' : `<details class="ctp-cols" ${Object.keys(st.cols).filter(k => /^[qt]:/.test(k)).length ? '' : 'open'}><summary>Cột đã nhận dạng (bấm để chỉnh nếu sai)</summary><div class="ctp-colgrid">${FIELDS.map(([k, n]) => `<label>${n}${sel(k)}</label>`).join('')}</div></details>`}
      <p class="small ${chk ? (chk.match ? 'ok-t' : 'warn-t') : 'muted'}">${chk ? (chk.match ? `✔ Tổng các hạng mục ${money(st.mode === 'add' ? chk.all : chk.own)} đ khớp dòng tổng cộng trong file.` : `⚠ Tổng đọc được ${money(st.mode === 'add' ? chk.all : chk.own)} đ, dòng tổng cộng trong file ${money(chk.file)} đ – kiểm tra cột hoặc cấp hạng mục.`) : 'File không có dòng Tổng cộng để đối chiếu.'} ${st.items.length} dòng hạng mục. Dùng ◀ ▶ để chỉnh cấp nếu cây chưa đúng.</p>
      <div class="ctp-pv"><table class="grid compact"><thead><tr><th>Cấp</th><th>STT</th><th>Hạng mục</th><th>ĐVT</th><th class="num">KL HĐ</th><th class="num">KL kỳ này</th><th class="num">KL lũy kế</th><th class="num">Giá trị kỳ này</th><th class="num">Giá trị lũy kế</th></tr></thead><tbody>
      ${st.items.slice(0, 600).map((it, i) => `<tr class="${it.hd == null && it.tky == null && it.tlk == null ? 'grp' : ''}"><td class="nowrap"><button class="btn xs ghost" data-lv="-1" data-i="${i}" aria-label="Lên một cấp">◀</button><button class="btn xs ghost" data-lv="1" data-i="${i}" aria-label="Xuống một cấp">▶</button></td>
        <td>${esc(it.c)}</td><td style="padding-left:${6 + it.lv * 16}px">${esc(it.n)}</td><td>${esc(it.u)}</td><td class="num">${qty(it.hd)}</td><td class="num">${qty(it.ky)}</td><td class="num">${qty(it.lk)}</td><td class="num">${money(it.tky)}</td><td class="num">${money(it.tlk)}</td></tr>`).join('')}
      ${st.items.length > 600 ? `<tr><td colspan="9" class="muted small">… còn ${st.items.length - 600} dòng (vẫn được lưu)</td></tr>` : ''}</tbody></table></div>
      <div class="btns">${jobs.length > 1 && ji < jobs.length - 1 ? '<button class="btn ghost" id="cpSkip">Bỏ qua file này</button>' : ''}<button class="btn ok" id="cpSave">${job.saved ? 'Lưu thay đổi' : 'Lưu vào cây thanh toán'}</button></div>
    </div>`);
    dlg.querySelector('[data-close]').onclick = () => dlg.close();
    const $d = s => dlg.querySelector(s);
    $d('#cpB').onchange = e => { st.bridgeId = e.target.value; $d('#cpBnL').style.display = st.bridgeId ? 'none' : ''; };
    const keep = () => { st.meta.dot = $d('#cpDot').value; st.meta.ngay = $d('#cpNgay').value; st.meta.nhaThau = $d('#cpNt').value; st.bridgeName = $d('#cpBn').value; };
    $d('#cpSh') && ($d('#cpSh').onchange = e => { keep(); job.pick = +e.target.value; const r = job.res[job.pick]; Object.assign(st, { sheet: r.sheet, items: r.items, cols: r.cols, labels: r.labels, total: r.total, mode: r.mode, check: r.check, start: r.start }); draw(); });
    dlg.querySelectorAll('[data-col]').forEach(s => s.onchange = () => { keep(); const k = s.dataset.col; if (s.value === '') delete st.cols[k]; else { for (const x of Object.keys(st.cols)) if (st.cols[x] === +s.value) delete st.cols[x]; st.cols[k] = +s.value; } reparse(); draw(); });
    dlg.querySelectorAll('[data-lv]').forEach(b => b.onclick = () => { keep(); const i = +b.dataset.i, it = st.items[i], d = +b.dataset.lv, max = i ? st.items[i - 1].lv + 1 : 0; const o = it.lv, nv = Math.max(0, Math.min(max, o + d)), sh = nv - o; if (!sh) return; it.lv = nv; for (let j = i + 1; j < st.items.length && st.items[j].lv > o; j++) st.items[j].lv = Math.max(0, st.items[j].lv + sh); Object.assign(st, reconcile(st.items, st.total)); draw(); });
    $d('#cpSkip') && ($d('#cpSkip').onclick = () => openPreview(jobs, ji + 1));
    $d('#cpSave').onclick = async () => {
      keep();
      const b = B.find(x => x.id === st.bridgeId), bn = b ? b.name + (b.km && !b.name.includes(b.km) ? ' · ' + b.km : '') : st.bridgeName.trim();
      if (!bn) { C.toast('Chọn cầu hoặc gõ tên hạng mục.'); return; }
      const dot = +st.meta.dot; if (!(dot >= 0) || st.meta.dot === '') { C.toast('Nhập số đợt.'); return; }
      const dup = CP.lists.find(l => !l.deleted && l.id !== st.id && (b ? l.bridgeId === b.id : !l.bridgeId && norm(l.bridgeName) === norm(bn)) && +l.dot === dot);
      if (dup && !confirm(`Đã có bảng đợt ${dot} của ${bn} (${dup.fileName}). Vẫn lưu thêm? (Bấm Hủy rồi xóa bảng cũ nếu muốn thay thế.)`)) return;
      const me = C.ME() || {};
      const doc = { projectId: CP.pid, bridgeId: b ? b.id : '', bridgeName: bn, dot, ngay: st.meta.ngay || '', nhaThau: st.meta.nhaThau.trim(), fileName: st.fileName || '', sheet: st.sheet || '', mode: st.mode || 'own', check: st.check || null, cols: st.cols, labels: (st.labels || []).map(x => (x || '').slice(0, 80)), total: st.total || null, items: st.items, deleted: false, createdAt: st.createdAt || new Date().toISOString(), createdBy: st.createdBy || me.email || 'local' };
      const size = JSON.stringify(doc).length; if (size > 900000) { C.toast(`Bảng quá lớn (${Math.round(size / 1024)} KB) – hãy tách file theo cầu rồi tải lại.`, 7000); return; }
      const btn = $d('#cpSave'); btn.disabled = true;
      try { await put(st.id, doc); CP.bridge = doc.bridgeId || 'x:' + norm(bn); CP.upto = ''; C.toast(`Đã lưu bảng đợt ${dot} – ${bn}`, 3000); if (jobs.length > 1 && ji < jobs.length - 1) openPreview(jobs, ji + 1); else dlg.close(); renderCtpay(); }
      catch (e) { btn.disabled = false; C.toast('Không lưu được: ' + e.message, 6000); }
    };
  };
  draw();
  if (!dlg.open) dlg.showModal();
}

// ---------------------------------------------------------------- xuất Excel cây đã thanh toán
function exportTree() {
  const mine = CP.lists.filter(l => !l.deleted && bKey(l) === CP.bridge), dots = [...new Set(mine.map(l => +l.dot || 0))];
  const upto = CP.upto && dots.includes(+CP.upto) ? +CP.upto : Infinity, T = buildTree(mine, upto);
  const rows = [[`CÂY HẠNG MỤC ĐÃ THANH TOÁN – ${bName(CP.bridge)}`], [`Lũy kế đến đợt ${T.latestDot ?? ''} · xuất ngày ${C.fmtDate(C.todayISO())}`], [],
    ['Mã cây', 'STT', 'Hạng mục', 'ĐVT', 'KL hợp đồng', 'KL đã thanh toán', 'Tỷ lệ (%)', 'Giá trị hợp đồng (đ)', 'Giá trị đã thanh toán (đ)', `Riêng đợt ${T.latestDot ?? ''} (đ)`, 'Ghi chú']];
  const walk = (nd, d, path) => {
    rows.push([path, nd.c || '', '    '.repeat(d) + nd.n, nd.u || '', nd.hd ?? '', nd.klLK ?? '', nd.pct == null ? '' : Math.round(nd.pct * 1000) / 10, nd.thd ?? '', nd.ttLK ?? '', nd.ttKy ?? '', nd.stale ? `chỉ có ở bảng đợt ${nd.lastDot}` : '']);
    nd.kids.forEach((k, i) => walk(k, d + 1, path + '.' + (i + 1)));
  };
  T.kids.forEach((k, i) => walk(k, 0, String(i + 1)));
  rows.push([], ['', '', 'TỔNG CỘNG', '', '', '', T.thd > 0 ? Math.round(T.ttLK / T.thd * 1000) / 10 : '', T.thd || '', T.ttLK, T.ttKy, '']);
  const f = bName(CP.bridge).replace(/[^\p{L}\p{N}+.-]+/gu, '-').slice(0, 40);
  C.download(`cay-thanh-toan_${f}_${C.todayISO().replace(/-/g, '')}.xlsx`, C.toXLSX([{ name: 'Cay thanh toan', rows, widths: [9, 8, 60, 8, 13, 13, 9, 18, 18, 16, 24] }]));
}
export const ctpayData = () => CP;
