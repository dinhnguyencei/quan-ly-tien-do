// ================================================================ 6.10 – NHẬP NHANH TẠI HIỆN TRƯỜNG (hạng mục D)
// Một tay, tối đa 3 chạm: quét QR dán ở cấu kiện (hoặc gõ mã C15, T1-BE, N1-D3) → Đã thi công (ngày mặc định hôm nay) → Lưu.
// Tem QR chứa đường dẫn #/du-an/{dự án}/nhap-nhanh/{cầu}?ma={mã} – camera điện thoại (iPhone / Android) quét là mở đúng cấu kiện.
// Trong ứng dụng: nút "Quét QR" dùng BarcodeDetector (Chrome Android); máy không hỗ trợ → dùng camera điện thoại.
// Ghi bằng đúng hàm của bảng nhập tiến độ (setEntry) → có Hoàn tác, Nhật ký, đồng bộ / hàng đợi khi mất mạng như cũ.
import { attPanel } from './ui/attach-panel.js';
import { setHTML } from './ui/html';
import { qrSvgAsync, loadQR } from './ui/qr.js';

let E = null;
const Q = { q: '', pick: null, date: '', note: '', scan: null };
const LS_RECENT = 'cau-quick-recent';
export function initQuick(env) { E = env; }
const esc = s => E.esc(s);
const ND = s => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[đĐ]/g, 'D').toUpperCase().replace(/\s+/g, '');
const recent = () => { try { return JSON.parse(localStorage.getItem(LS_RECENT) || '[]'); } catch (e) { return []; } };

// tìm cấu kiện cầu trong dự án đang mở – khớp đúng mã trước, rồi mã bắt đầu bằng, rồi chứa
function find(q) {
  const k = ND(q); if (!k) return [];
  const out = [];
  for (const id of E.bridgeIds()) for (const c of E.comps(id)) {
    const code = ND(c.code), score = code === k ? 3 : code.startsWith(k) ? 2 : code.includes(k) ? 1 : 0;
    if (score) out.push({ id, c, score });
  }
  return out.sort((a, b) => b.score - a.score || a.c.code.length - b.c.code.length || a.c.code.localeCompare(b.c.code, 'vi', { numeric: true })).slice(0, 12);
}
export function quickOpen(bridge, code) {
  Q.q = code || ''; Q.pick = null; Q.note = ''; Q.date = '';
  if (code) { const L = find(code).filter(x => !bridge || x.id === bridge); const ex = L.find(x => ND(x.c.code) === ND(code)); if (ex) Q.pick = { id: ex.id, code: ex.c.code }; }
}

export function renderQuick() {
  const host = E.$('#tab-quick'); if (!host) return;
  if (E.isTunnelProject()) { setHTML(host, '<div class="card"><p>Nhập nhanh hiện dành cho cấu kiện cầu (cọc, bệ, thân trụ, xà mũ, dầm, bản mặt cầu). Hầm và đường nhập theo đoạn ở <b>Nhập tiến độ</b>.</p></div>'); return; }
  Q.date ||= E.today();
  const L = Q.pick ? [] : find(Q.q), P = Q.pick, c = P && E.comp(P.id, P.code), ed = P && E.canEdit(P.id);
  const st = P ? E.status(P.id, P.code) : null;
  const scanOK = 'BarcodeDetector' in window && !!navigator.mediaDevices?.getUserMedia;
  const R = recent().filter(r => r.pid === E.PID()).slice(0, 6);
  setHTML(host, `<div class="qk">
    <div class="card qk-find">
      <label class="qk-lb" for="qkCode">Mã cấu kiện</label>
      <div class="qk-row"><input id="qkCode" inputmode="text" autocomplete="off" autocapitalize="characters" placeholder="VD: C15, T1-BE, N1-D3" value="${esc(P ? P.code : Q.q)}">
        ${scanOK ? '<button class="btn qk-big" data-act="qkScan" aria-label="Quét mã QR">📷 Quét QR</button>' : ''}</div>
      ${scanOK ? '' : '<p class="tiny muted">Quét tem QR bằng ứng dụng Camera của điện thoại – tem mở thẳng cấu kiện ở trang này.</p>'}
      ${Q.scan ? '<div class="qk-cam"><video id="qkVid" playsinline muted></video><button class="btn ghost" data-act="qkScanStop">Đóng camera</button></div>' : ''}
      ${!P && Q.q ? (L.length ? `<div class="qk-list">${L.map(x => `<button class="qk-item" data-act="qkPick" data-id="${esc(x.id)}" data-code="${esc(x.c.code)}"><b>${esc(x.c.code)}</b><span>${esc(x.c.name)}</span><em>${esc(E.bname(x.id))}</em></button>`).join('')}</div>`
      : '<p class="muted">Không tìm thấy cấu kiện trong dự án đang mở.</p>') : ''}
    </div>
    ${P && c ? `<div class="card qk-card">
      <div class="qk-h"><div><b class="qk-code">${esc(P.code)}</b><div>${esc(c.name)}</div><div class="small muted">${esc(E.bname(P.id))}${c.info ? ' · ' + esc(c.info) : ''}</div></div>
        <button class="btn ghost sm" data-act="qkClear" aria-label="Chọn cấu kiện khác">✕</button></div>
      <p class="qk-st ${st.done ? 'ok' : ''}">${st.done ? `✔ ${c.type === 'girder' ? 'Đã lắp' : 'Đã thi công'} ngày ${esc(E.fmtDate(st.date))}` : st.cast ? `Đã đúc ngày ${esc(E.fmtDate(st.castDate))} – chưa lắp` : 'Chưa thi công'}${st.note ? ` · <i>${esc(st.note)}</i>` : ''}</p>
      ${ed ? `<label class="qk-lb">Ngày <input type="date" id="qkDate" value="${esc(Q.date)}" max="${esc(E.today())}"></label>
      <label class="qk-lb">Ghi chú <input id="qkNote" value="${esc(Q.note)}" placeholder="không bắt buộc"></label>
      <div class="qk-acts">${c.type === 'girder' && !st.cast ? '<button class="btn qk-big alt" data-act="qkSave" data-k="cast">Đã đúc dầm</button>' : ''}
        <button class="btn qk-big" data-act="qkSave" data-k="done">✔ ${c.type === 'girder' ? 'Đã lắp dầm' : 'Đã thi công'}</button>
        ${st.done || st.cast ? '<button class="btn ghost qk-big" data-act="qkSave" data-k="undo">Chưa thi công</button>' : ''}</div>`
      : `<p class="muted">Bạn chỉ xem được cấu kiện này${E.isArchived() ? ' (dự án đã lưu trữ)' : ''}.</p>`}
      ${attPanel({ pid: E.PID(), projectName: E.projShort(), kind: 'comp', ref: P.code, item: P.id, itemName: E.bname(P.id) }, ed)}
    </div>` : ''}
    ${R.length ? `<div class="card"><h4>Vừa nhập trên máy này</h4>${R.map(r => `<button class="qk-item" data-act="qkPick" data-id="${esc(r.id)}" data-code="${esc(r.code)}"><b>${esc(r.code)}</b><span>${esc(r.what)}</span><em>${esc(r.at)}</em></button>`).join('')}</div>` : ''}
    <div class="card"><h4>Tem QR cấu kiện</h4><p class="small muted">In tem khổ A4 (3 × 8 tem / trang) cho một cầu, cắt và dán tại cấu kiện. Quét tem là mở thẳng cấu kiện ở trang này.</p>
      <div class="qk-row"><select id="qkLabBr">${E.bridgeIds().map(id => `<option value="${esc(id)}" ${P?.id === id ? 'selected' : ''}>${esc(E.bname(id))}</option>`).join('')}</select>
      <select id="qkLabType"><option value="">Mọi cấu kiện</option><option value="pile">Cọc</option><option value="cap">Bệ</option><option value="body">Thân trụ</option><option value="beam">Xà mũ</option><option value="girder">Dầm</option><option value="deck">Bản mặt cầu</option></select>
      <button class="btn" data-act="qkLabels">🖨 In tem</button></div></div>
  </div>`);
  if (Q.scan) startCam();
  const i = E.$('#qkCode'); if (i && !P && !E.isTouch()) i.focus();
}

// ---------------------------------------------------------------- camera
async function startCam() {
  const v = E.$('#qkVid'); if (!v || Q.scan.stream) return;
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
    Q.scan.stream = stream; v.srcObject = stream; await v.play();
    const det = new window.BarcodeDetector({ formats: ['qr_code'] });
    const tick = async () => {
      if (!Q.scan) return;
      try { const r = await det.detect(v); if (r[0]?.rawValue) { onScan(r[0].rawValue); return; } } catch (e) { }
      Q.scan.t = setTimeout(tick, 250);
    };
    tick();
  } catch (e) { stopCam(); E.toast('Không mở được camera: ' + (e.name === 'NotAllowedError' ? 'chưa cho phép dùng camera' : e.message), 5000); E.rerender(); }
}
function stopCam() { if (!Q.scan) return; clearTimeout(Q.scan.t); Q.scan.stream?.getTracks().forEach(t => t.stop()); Q.scan = null; }
function onScan(txt) {
  stopCam();
  // tem của ứng dụng: …#/du-an/{pid}/nhap-nhanh/{cầu}?ma={mã}; mã trơn cũng được
  const m = /#\/du-an\/([^/]+)\/nhap-nhanh\/([^/?]+)\?ma=([^&]+)/.exec(txt);
  if (m) {
    const pid = decodeURIComponent(m[1]), br = decodeURIComponent(m[2]), code = decodeURIComponent(m[3]);
    if (pid !== E.PID()) { E.toast('Tem thuộc dự án khác – đang chuyển dự án…'); location.hash = txt.slice(txt.indexOf('#')); location.reload(); return; }
    quickOpen(br, code);
  } else quickOpen('', txt.trim());
  if (navigator.vibrate) navigator.vibrate(60);
  E.rerender();
}

// ---------------------------------------------------------------- sự kiện
export function quickClick(a) {
  const k = a.dataset.act;
  if (!k?.startsWith('qk')) return false;
  if (k === 'qkPick') { Q.pick = { id: a.dataset.id, code: a.dataset.code }; Q.q = a.dataset.code; Q.note = ''; E.rerender(); return true; }
  if (k === 'qkClear') { Q.pick = null; Q.q = ''; E.rerender(); return true; }
  if (k === 'qkScan') { Q.scan = {}; E.rerender(); return true; }
  if (k === 'qkScanStop') { stopCam(); E.rerender(); return true; }
  if (k === 'qkLabels') { printLabels(E.$('#qkLabBr').value, E.$('#qkLabType').value); return true; }
  if (k === 'qkSave') {
    const P = Q.pick; if (!P) return true;
    Q.date = E.$('#qkDate')?.value || E.today(); Q.note = E.$('#qkNote')?.value.trim() || '';
    const what = E.save(P.id, P.code, a.dataset.k, Q.date, Q.note);
    if (what) {
      const L = recent().filter(r => !(r.pid === E.PID() && r.code === P.code));
      L.unshift({ pid: E.PID(), id: P.id, code: P.code, what, at: new Date().toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' }) });
      try { localStorage.setItem(LS_RECENT, JSON.stringify(L.slice(0, 30))); } catch (e) { }
      Q.pick = null; Q.q = ''; Q.note = '';
    }
    E.rerender(); return true;
  }
  return false;
}
export function quickInput(t) {
  if (t.id !== 'qkCode') return false;
  Q.q = t.value; Q.pick = null;
  const pos = t.selectionStart; E.rerender(); const n = E.$('#qkCode'); if (n) { n.focus(); try { n.setSelectionRange(pos, pos); } catch (e) { } }
  return true;
}
export function quickKey(e) {
  if (e.target.id !== 'qkCode' || e.key !== 'Enter') return false;
  const L = find(Q.q); if (L[0]) { Q.pick = { id: L[0].id, code: L[0].c.code }; E.rerender(); } return true;
}
export const quickLeave = () => stopCam();

// ---------------------------------------------------------------- in tem QR A4
async function printLabels(bid, type) {
  const w = window.open('', '_blank'); if (!w) { E.toast('Trình duyệt chặn cửa sổ in – cho phép cửa sổ bật lên.'); return; }
  w.document.write('<p style="font:16px sans-serif">Đang tạo tem…</p>');
  await loadQR().catch(() => { });
  const base = location.origin + location.pathname;
  const L = E.comps(bid).filter(c => !type || c.type === type || (type === 'beam' && /beam|cap2|xm/i.test(c.type)));
  const cells = [];
  for (const c of L) {
    const url = `${base}#/du-an/${encodeURIComponent(E.PID())}/nhap-nhanh/${encodeURIComponent(bid)}?ma=${encodeURIComponent(c.code)}`;
    cells.push(`<div class="lb"><div class="q">${await qrSvgAsync(url, 3, 1)}</div><div class="t"><b>${esc(c.code)}</b><span>${esc(c.name)}</span><small>${esc(E.bname(bid))} · ${esc(E.projShort())}</small></div></div>`);
  }
  w.document.open();
  w.document.write(`<!doctype html><html lang="vi"><head><meta charset="utf-8"><title>Tem QR – ${esc(E.bname(bid))}</title><style>
    @page{size:A4;margin:8mm 6mm} body{margin:0;font-family:Arial,sans-serif}
    .g{display:grid;grid-template-columns:repeat(3,1fr);grid-auto-rows:34.6mm;gap:0}
    .lb{border:1px dashed #bbb;display:flex;align-items:center;gap:2mm;padding:2mm;overflow:hidden;break-inside:avoid}
    .q{width:28mm;height:28mm;flex:none}.q svg{width:100%;height:100%}
    .t{display:flex;flex-direction:column;font-size:8.5pt;line-height:1.25;min-width:0}.t b{font-size:13pt}.t small{color:#555;font-size:7pt}
  </style></head><body><div class="g">${cells.join('') || '<p>Không có cấu kiện.</p>'}</div></body></html>`);
  w.document.close();
  setTimeout(() => { try { w.focus(); w.print(); } catch (e) { } }, 500);   // gọi in từ trang chính (CSP không cho script trong cửa sổ in)
}
