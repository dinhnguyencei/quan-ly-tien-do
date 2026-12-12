// Tự tách từ main.js (v5.38 – GĐ4) bằng công cụ split.mjs: chỉ tải khi mở tab tương ứng.
// Tham chiếu tới biến / hàm còn ở main.js đi qua đối tượng E (getter/setter), giữ nguyên hành vi.
import { pileNames, pileRangeText, bodySegs, saSecOf, BRIDGE_IDS, APP_VERSION } from './data.js';
import { todayISO } from './logic.js';
import { AUTH_ERR } from './cloud.js';
import { uiCardHTML } from './shell.ts';
import { initLocks, locksReady, locksEnsure, lockList, lockMonth, unlockMonth } from './ptnlocks.js';
import { setHTML, insertHTML } from './ui/html';
let E = null;
export function init(env) { E = env; }
function renderSettings() {
  renderSettings0();
  settingsExtras();
}
function renderSettings0() {
  if (E.TUNP() || E.LIN()) {
    E.renderTunnelSettings();
    return;
  }
  const c = E.CF,
    G = E.S.project.global;
  const pend = [];
  if (c.widthSrc === 'minhhoa') pend.push('Bề rộng cầu / đơn nguyên');
  if (c.girdersSrc === 'minhhoa') pend.push('Số phiến dầm/nhịp');
  c.supports.forEach(s => {
    if (s.src.H === 'minhhoa') pend.push(`Chiều cao ${s.kind === 'abutment' ? 'mố' : 'trụ'} ${s.id}`);
    if (s.src.L === 'minhhoa') pend.push(`Chiều dài cọc ${s.id}`);
  });
  c.spans.forEach(s => s.src === 'minhhoa' && pend.push(`Chiều dài nhịp ${s.id}`));
  const GL = {
    girderH: 'Chiều cao dầm (m)',
    capBeamH: 'Chiều cao xà mũ trụ (m)',
    capBeamL: 'Bề rộng xà mũ theo dọc cầu (m)',
    pileCapH: 'Chiều dày bệ (m)',
    topLevel: 'Cao độ đỉnh xà mũ trong mô hình (m)'
  };
  if (E.ONLINE && !E.isAdmin()) {
    setHTML(E.$('#tab-settings'), `<div class="set-grid">${E.onlineSettingsHTML()}${E.isSys() ? E.importCardHTML() : ''}${E.membersCardHTML()}<div class="card wide"><h3>Dữ liệu</h3><p class="small muted">Chỉ quản trị được sửa cấu hình cầu, màu sắc, trọng số. Bạn có thể xuất dữ liệu:</p>
      <div class="btns"><button class="btn ghost" data-act="xlsx">⬇ Xuất Excel (${E.NB()} cầu)</button><button class="btn ghost" data-act="backup">💾 Tải bản sao JSON</button></div></div></div>`);
    return;
  }
  setHTML(E.$('#tab-settings'), `<div class="set-grid">${E.onlineSettingsHTML()}
  ${E.importCardHTML()}
  ${E.projectCardHTML()}
    <h3 style="margin-top:14px">Màu trạng thái</h3>
    <div class="colors">${[['done', 'Đã thi công'], ['tested', 'Cọc đã thí nghiệm'], ['none', 'Chưa thi công'], ['cast', 'Dầm đã đúc – tại bãi']].map(([k, n]) => `<label class="clr"><input type="color" data-color="${k}" value="${E.S.project.colors[k]}"> ${n}</label>`).join('')}</div>
    <button class="btn ghost sm" data-act="resetColors">Khôi phục màu mặc định</button></div>
  <div class="card"><h3>Trọng số tính % hoàn thành</h3>
    <div class="row3">${Object.entries(E.S.weights).map(([k, v]) => `<label>${E.WEIGHT_LABELS[k]}<input type="number" min="0" data-w="${k}" value="${v}"></label>`).join('')}</div>
    <div class="small muted">Tổng: ${Object.values(E.S.weights).reduce((a, b) => a + (+b || 0), 0)} (tự chuẩn hóa). Áp dụng cho cả ${E.NB()} cầu. <button class="btn ghost xs" data-act="resetWeights">Khôi phục mặc định</button></div>
    <h3 style="margin-top:14px">Kích thước chung (minh họa, cả ${E.NB()} cầu)</h3>
    <div class="row3">${Object.entries(G).map(([k, v]) => `<label>${GL[k]}<input type="number" step="any" data-g="${k}" value="${v}"></label>`).join('')}</div></div>
  <div class="card wide"><h3>${E.esc(c.name)} – ${E.esc(c.km)}</h3>
    <div class="row3">
      <label>Tên cầu<input data-cf="name" value="${E.esc(c.name)}"></label>
      <label>Lý trình<input data-cf="km" value="${E.esc(c.km)}"></label>
      <label>Bề rộng ${c.split ? '1 đơn nguyên' : 'mặt cầu'} (m) ${E.srcBadge(c.widthSrc)}<input type="number" step="0.1" data-cf="lineWidth" value="${c.lineWidth}"></label>
      ${Object.entries(c.girders).map(([side, n]) => `<label>Số phiến dầm/nhịp${side ? side === 'T' ? ' – đơn nguyên trái' : ' – đơn nguyên phải' : ''} ${E.srcBadge(c.girdersSrc)}<input type="number" min="1" data-gside="${side}" value="${n}"></label>`).join('')}
      <label>Loại dầm (hình minh họa)<select data-cf="girderType">${[['I', 'Dầm I'], ['superT', 'Dầm Super T'], ['box', 'Dầm hộp / bản rỗng lớn'], ['slab', 'Dầm bản (nhỏ)']].map(([k, n]) => `<option value="${k}" ${k === c.girderType ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
    </div>
    <p class="small muted">Ghi chú số dầm theo bảng: ${E.esc(c.girderNote)}. Đổi số phiến dầm sẽ tạo lại danh sách dầm của cầu.</p>
    <h4>Mố, trụ và cọc khoan nhồi</h4>
    <div class="pn-bar"><b>Cách đặt tên cọc cả cầu:</b>
      <select data-pn="mode"><option value="cont" ${E.PN.mode === 'cont' ? 'selected' : ''}>Cách 1 – Tịnh tiến (M1-C1…C5; T1-C6…C10)</option><option value="per" ${E.PN.mode === 'per' ? 'selected' : ''}>Cách 2 – Theo STT từng mố/trụ (M1-C1…C5; T1-C1…C5)</option></select>
      <label class="pn-tpl">Mẫu tiền tố <input data-pn="tpl" value="${E.esc(E.PN.tpl)}" style="width:90px" title="{MT} = tên mố/trụ (M1, T1, T1-T…). VD: {MT}-C → M1-C1; C → C1; {MT}-CKN → M1-CKN1"></label>
      <span class="small muted" id="pnPrev">Xem trước: ${E.esc(E.pileSchemePreview(c))}</span>
      <button class="btn sm" data-act="pnApply">Áp dụng cho cả cầu</button></div>
    <div class="tbl-wrap"><table class="grid compact">
    <thead><tr><th>Mố/trụ</th><th>Số cọc</th><th>Tên cọc <span class="muted small">(sửa tên cọc đầu tiên)</span></th><th>Đường kính (m)</th><th>Chiều dài cọc dự kiến (m)</th><th>Nguồn</th><th>Chiều cao thân (m)</th><th>Nguồn</th><th>Số đốt thân</th><th>Mặt cắt SA/cọc</th><th>Cọc thử PDA</th></tr></thead>
    <tbody>${c.supports.map((s, i) => `<tr><td><b>${s.id}</b></td><td>${s.piles} ${E.srcBadge(s.src.piles)}</td><td class="small pnm"><input data-pfmt="${i}" value="${E.esc(s.pileFmt || pileNames(s)[0] || '')}" title="Tên cọc đầu tiên – cụm số cuối là số thứ tự tăng dần" style="width:92px"><div class="tiny muted">${E.esc(pileRangeText(s))}</div></td>
      <td><input type="number" step="0.1" data-s="${i}" data-k="d" value="${s.d}" style="width:70px"></td>
      <td><input type="number" step="0.1" data-s="${i}" data-k="L" value="${s.L}" style="width:80px"></td><td>${E.srcBadge(s.src.L)}</td>
      <td><input type="number" step="0.1" data-s="${i}" data-k="H" value="${s.H}" style="width:80px"></td><td>${E.srcBadge(s.src.H)}</td>
      <td><input type="number" min="1" max="12" step="1" data-s="${i}" data-k="segs" value="${bodySegs(s)}" style="width:56px" title="Số đốt đổ bê tông thân ${s.kind === 'abutment' ? 'mố' : 'trụ'} (đốt 1 ở dưới)"></td>
      <td><select data-s="${i}" data-k="saSec">${[3, 4, 6].map(n => `<option ${saSecOf(E.S.active, s) === n ? 'selected' : ''}>${n}</option>`).join('')}</select></td>
      <td class="c nw">${(() => {
    const on = E.pdaSupportsOf(c).has(s.id),
      tr = on ? E.S.tests.find(t => t.bridge === E.S.active && (t.loc === s.id || (t.loc || '').replace(/-(T|P)$/, '') === s.id)) : null,
      pc = (tr?.pileCode || '').trim().toUpperCase();
    return `<input type="checkbox" data-pdasup="${s.id}" ${on ? 'checked' : ''}> <select data-pdapile="${s.id}" ${on ? '' : 'disabled'} title="Cọc thử PDA chính xác (Tự động = cọc thi công đầu tiên)" style="max-width:110px"><option value="">Tự động</option>${pileNames(s).map(n => `<option ${n === pc ? 'selected' : ''}>${n}</option>`).join('')}</select>`;
  })()}</td></tr>`).join('')}</tbody></table></div>
    <div class="row3"><label>Số cọc khoan mùn (tổng, theo hồ sơ)<input type="number" min="0" data-km="${E.S.active}" data-k="total" value="${+c.khoanMun?.total || 0}"></label></div>
    <p class="small muted"><b>Tên cọc:</b> nhập tên cọc đầu tiên của mố/trụ – cụm số cuối cùng là số thứ tự tăng dần (VD: <b>C15</b> → C15, C16…; <b>T1-C01</b> → T1-C01, T1-C02…; <b>C1-T</b> → C1-T, C2-T…; <b>CM1-</b> → CM1-1, CM1-2…). Đổi tên sẽ chuyển theo toàn bộ tiến độ, siêu âm, PDA, khoan mùn đã nhập của cọc. <b>Số đốt thân</b>: số đợt đổ bê tông thân mố/trụ (đốt 1 ở dưới). <b>Cọc thử PDA</b>: tích mố/trụ có thí nghiệm, rồi chọn chính xác cọc ở ô xổ (để "Tự động" = cọc thi công đầu tiên). Bố trí cọc trong bệ là sơ đồ minh họa.</p>
    <h4>Nhịp</h4>
    <div class="tbl-wrap"><table class="grid compact"><thead><tr><th>Nhịp</th><th>Từ – đến</th><th>Chiều dài (m)</th><th>Nguồn</th></tr></thead>
    <tbody>${c.spans.map((s, i) => `<tr><td>${s.id}</td><td>${s.from}–${s.to}</td><td><input type="number" step="0.01" data-sp="${i}" value="${s.L}" style="width:90px"></td><td>${E.srcBadge(s.src)}</td></tr>`).join('')}</tbody></table></div>
    <h4>Phần minh họa cần cập nhật (${pend.length})</h4><div class="pending">${pend.map(p => `<span class="src src-minhhoa">${E.esc(p)}</span>`).join(' ') || 'Không còn.'}</div>
    <p class="small muted">Ngoài ra: hình dạng dầm, tường cánh mố, cao độ, vị trí cọc trong bệ, vị trí bãi đúc dầm là minh họa.</p>
    ${c.custom ? '<p class="small muted">Cầu nhập từ file mẫu: muốn đổi số cọc / tên cọc / mố trụ → sửa file mẫu rồi nhập lại (số liệu tiến độ được giữ).</p>' : '<button class="btn ghost danger sm" data-act="resetBridge">Khôi phục cấu hình cầu này theo bảng tổng hợp</button>'}</div>
  <div class="card wide"><h3>Dữ liệu</h3>
    <p class="small">Nơi lưu: <b>${E.ONLINE ? 'máy chủ trực tuyến (có bản tạm trên trình duyệt khi mất mạng)' : (E.storageWhere || 'IndexedDB của trình duyệt') + '</b> trên thiết bị này<b>'}</b> · <span id="storeEst"></span> · lần lưu cuối ${E.S.savedAt ? new Date(E.S.savedAt).toLocaleString('vi-VN') : '–'}.</p>
    <div class="btns">
      <button class="btn" data-act="backup">💾 Sao lưu (JSON)</button><button class="btn ghost" data-act="restore">📂 Khôi phục từ JSON</button>
      <button class="btn ghost" data-act="xlsx">⬇ Xuất Excel (${E.NB()} cầu)</button><button class="btn ghost" data-act="csv">⬇ CSV (cầu đang chọn)</button>
      ${E.ONLINE || !['GR1', 'SB', 'CT1'].every(x => BRIDGE_IDS.includes(x)) ? '' : '<button class="btn ghost" data-act="loadSample">Nạp dữ liệu mẫu</button>'}
      <button class="btn ghost danger" data-act="clearProg">Xóa tiến độ cầu đang chọn</button></div></div>
  </div><p class="small muted center">Phiên bản ${APP_VERSION} · ${E.ONLINE ? 'chế độ trực tuyến – dữ liệu lưu trên máy chủ ' + (E.CLOUD.kind === 'mock' ? 'giả (chạy thử)' : 'Firebase') : 'chế độ máy đơn – chạy hoàn toàn trên trình duyệt, không gửi dữ liệu ra ngoài'}.</p>`);
  if (navigator.storage?.estimate) navigator.storage.estimate().then(e => {
    const el = E.$('#storeEst');
    if (el) el.textContent = `đã dùng ~${(e.usage / 1048576).toFixed(1)} MB`;
  });
}

// ================================================================ CÀI ĐẶT – NHÓM, CẢNH BÁO, 3D, SAO CHÉP CẤU HÌNH (v5.17)
function warnCardHTML() {
  const items = E.TUNP() || E.LIN() ? [['seqOn', 'Trình tự thi công (vỏ hầm khi chưa phòng nước, lớp trên khi chưa có lớp dưới)']] : [['saOn', `Siêu âm quá hạn (${E.CHECK_RULES.saDays} ngày sau cọc cuối của mố/trụ)`], ['pdaOn', `PDA quá hạn (${E.CHECK_RULES.pdaDays} ngày từ cọc đầu tiên)`], ['kmOn', 'Khoan mùn chậm so với tiến độ cọc'], ['kdOn', 'Cọc có kết quả siêu âm / PDA / khoan mùn KHÔNG ĐẠT']];
  if (E.MIXED()) items.push(['seqOn', 'Trình tự thi công hầm / đường']);
  if (E.CTR_ON()) items.push(['ctrOn', 'Nhà thầu chậm tiến độ so với kế hoạch']);
  const uniq = [...new Map(items.map(x => [x[0], x])).values()];
  return `<div class="card"><h3>⚠ Cảnh báo</h3><p class="small muted">Bỏ tích để tắt loại cảnh báo đó trên Tổng quan, Báo cáo và Tiến độ tổng thể. Số ngày hạn siêu âm / PDA sửa ở thẻ <b>Dự án</b>.</p>
    ${uniq.map(([k, n]) => `<label class="chk"><input type="checkbox" data-ruleon="${k}" ${E.RON(k) ? 'checked' : ''}> ${n}</label>`).join('')}
    <label>Báo thiết bị sắp hết hạn hiệu chuẩn trước (ngày)<input type="number" min="1" max="365" data-rule="calDays" value="${E.S.project.rules?.calDays || 30}" style="width:90px"></label>
    <label>Báo chứng chỉ nhân sự sắp hết hạn trước (ngày)<input type="number" min="1" max="365" data-rule="certDays" value="${E.S.project.rules?.certDays || 90}" style="width:90px"></label>
    <h4>Thông báo cảnh báo mới</h4><label class="chk"><input type="checkbox" data-ruleon="notifyOn" ${E.RON('notifyOn') ? 'checked' : ''}> Báo khi có cảnh báo quá hạn mới kể từ lần mở trước</label>
    ${window.Notification ? Notification.permission === 'granted' ? '<p class="small muted">🔔 Máy này đã bật thông báo trình duyệt (báo cả khi ứng dụng đang ở tab nền).</p>' : '<button class="btn ghost sm" data-act="notifyAsk">🔔 Bật thông báo trên máy này</button>' : ''}
    <div class="btns"><button class="btn ghost sm" data-act="resetRules">Khôi phục mặc định</button></div></div>`;
}
function v3dCardHTML() {
  const v = E.V3(),
    sel = (k, opts) => `<select data-v3d="${k}">${opts.map(([a, b]) => `<option value="${a}" ${v[k] === a ? 'selected' : ''}>${b}</option>`).join('')}</select>`;
  return `<div class="card"><h3>🧊 Hiển thị 3D</h3>
    <div class="row3"><label>Chất lượng hình${sel('quality', [['low', 'Thấp – máy yếu, điện thoại cũ'], ['auto', 'Tự động (mặc định)'], ['high', 'Cao – giữ nét cả khi xoay']])}</label>
    <label>Nền 3D toàn tuyến${sel('base', [['terrain', 'Địa hình'], ['grid', 'Lưới – không địa hình']])}</label>
    <label>Nhãn tên${sel('labels', [['normal', 'Bình thường'], ['few', 'Thưa – ít nhãn'], ['off', 'Ẩn (bật lại ở chú giải)']])}</label></div>
    <h4>Phóng đại – 3D toàn tuyến</h4>
    <div class="row3">${[['sw', 'Bề rộng tuyến (đường, hầm)'], ['sy', 'Chiều cao công trình'], ['sx', 'Chiều dài cầu dọc tuyến']].map(([k, n]) => `<label>${n} <b id="v3${k}">×${(+v[k]).toFixed(2)}</b><input type="range" min="0.5" max="2" step="0.05" data-v3d="${k}" value="${v[k]}"></label>`).join('')}</div>
    <p class="small muted">×1 = mặc định (đường đã phóng rộng ~6 lần, cầu cao ×3, dài ×1,6 so với thực tế để nhìn rõ trên tuyến 20 km). Tuyến giữ đúng hình dạng bình đồ.</p>
    <p class="small muted">Áp dụng cho mọi người dùng của dự án này. Nền đã chọn riêng trên máy bằng nút "Chế độ xem" được ưu tiên.</p>
    <div class="btns"><button class="btn ghost sm" data-act="reset3d">Khôi phục mặc định</button></div></div>`;
}
const CPK = [['gt', 'Loại dầm'], ['segs', 'Số đốt thân'], ['saSec', 'Mặt cắt siêu âm / cọc'], ['d', 'Đường kính cọc'], ['names', 'Cách đặt tên cọc (theo lựa chọn ở thẻ cầu)']];
function copyCardHTML() {
  return `<div class="card"><h3>📋 Sao chép cấu hình sang cầu khác</h3>
    <p class="small muted">Lấy từ <b>${E.esc(E.CF.name)}</b>. Mố/trụ khớp theo tên (M1, T1, T1-T…); mố/trụ không có ở cầu đích được bỏ qua. Số liệu tiến độ của cầu đích giữ nguyên.</p>
    <h4>Cầu đích</h4><div class="brs">${BRIDGE_IDS.filter(id => id !== E.S.active).map(id => `<label class="chk sm"><input type="checkbox" data-cpto value="${id}"> ${E.esc(E.S.bridges[id].config.name)}</label>`).join('')}</div>
    <h4>Nội dung sao chép</h4><div class="brs">${CPK.map(([k, n]) => `<label class="chk sm"><input type="checkbox" data-cpk value="${k}" ${k === 'names' ? '' : 'checked'}> ${n}</label>`).join('')}</div>
    <div class="btns"><button class="btn sm" data-act="cpCfg">Sao chép</button></div></div>`;
}
function copyConfig() {
  const to = E.$$('[data-cpto]:checked').map(x => x.value),
    ks = new Set(E.$$('[data-cpk]:checked').map(x => x.value));
  if (!to.length || !ks.size) {
    E.toast('Chọn cầu đích và nội dung cần sao chép.');
    return;
  }
  if (!confirm(`Sao chép ${[...ks].map(k => CPK.find(x => x[0] === k)[1].toLowerCase()).join(', ')} từ ${E.CF.name} sang ${to.length} cầu?`)) return;
  const src = E.CF;
  let n = 0;
  for (const id of to) {
    const C2 = E.S.bridges[id].config;
    if (ks.has('gt')) C2.girderType = src.girderType;
    for (const s2 of C2.supports) {
      const s1 = src.supports.find(x => x.id === s2.id);
      if (!s1) continue;
      n++;
      if (ks.has('segs')) s2.segs = bodySegs(s1);
      if (ks.has('saSec') && s1.saSec != null) s2.saSec = s1.saSec;
      if (ks.has('d')) {
        s2.d = s1.d;
        if (s2.src) s2.src.d = 'nguoidung';
      }
    }
    if (ks.has('names')) E.renameAllPiles(id, E.pileSchemeFmts(C2));
  }
  E.compCache.clear();
  E.changed(true);
  renderSettings();
  E.toast(`Đã sao chép sang ${to.length} cầu (${n} mố/trụ khớp tên).`, 4000);
}
async function backupAll() {
  if (!E.ONLINE) {
    E.backup();
    return;
  }
  E.toast('Đang tải dữ liệu tất cả dự án…', 6000);
  const out = {
    app: 'cau-tien-do',
    kind: 'all-projects',
    version: APP_VERSION,
    exportedAt: new Date().toISOString(),
    registry: E.REG,
    projects: {}
  };
  try {
    for (const p of E.regList()) {
      const pd = await E.CLOUD.get(E.P.proj(p.id)).catch(() => null);
      if (!pd) continue;
      const ids = [...(pd.bridgeIds || []), ...(pd.extraIds || [])];
      const docs = await Promise.all(ids.flatMap(id => [E.CLOUD.get(E.P.br(id, p.id)).catch(() => null), E.CLOUD.get(E.P.pg(id, p.id)).catch(() => null)]));
      out.projects[p.id] = {
        project: pd,
        bridges: Object.fromEntries(ids.map((id, i) => [id, docs[2 * i]])),
        progress: Object.fromEntries(ids.map((id, i) => [id, docs[2 * i + 1]]))
      };
    }
    // toàn bộ dữ liệu dùng chung + module PTN (sao lưu trước khi nhập / migration)
    const col = async n => await E.CLOUD.getCol(n).catch(e => ({
      error: e.message
    }));
    out.collections = {
      users: await col('users'),
      invites: await col('invites'),
      meta: await col('meta'),
      logs: await col('logs'),
      samples: await col('samples'),
      payments: await col('payments'),
      prices: await col('prices'),
      tasks: await col('tasks'),
      staff: await col('staff'),
      assignments: await col('assignments'),
      auditLogs: await col('auditLogs'),
      equipment: await col('equipment'),
      calibrations: await col('calibrations'),
      equipmentTransfers: await col('equipmentTransfers'),
      testCatalog: await col('testCatalog')
    };
    if (Array.isArray(out.collections.staff)) {
      out.collections.staffPrivate = {};
      for (const x of out.collections.staff) out.collections.staffPrivate[x.id] = await E.CLOUD.get(`staff/${x.id}/private/info`).catch(() => null);
    }
    if (!(await E.saveBackupFile(`sao-luu-tat-ca-du-an_${todayISO()}`, out, 'all-projects'))) return;
    E.toast(`Đã sao lưu ${Object.keys(out.projects).length} dự án`);
  } catch (e) {
    alert('Không sao lưu được: ' + (AUTH_ERR[e.code] || e.message));
  }
}
function settingsExtras() {
  const host = E.$('#tab-settings'),
    grid = host.querySelector('.set-grid');
  if (!grid) return;
  if (!E.ONLINE || E.isAdmin()) {
    const extra = document.createElement('div');
    setHTML(extra, E.membersCardHTML() + quotaCardHTML() + uiCardHTML() + (E.isSys() ? E.menuFlagsCardHTML() : '') + attachCardHTML() + lockCardHTML() + warnCardHTML() + v3dCardHTML() + (!E.TUNP() && !E.LIN() && E.NB() > 1 ? copyCardHTML() : '') + E.ctrCatCardHTML());
    const dataCard = [...grid.children].find(c => /^Dữ liệu/.test(c.querySelector('h3')?.textContent || ''));
    [...extra.children].forEach(c => grid.insertBefore(c, dataCard || null));
    bindAttachCard(); bindLockCard();
    if (dataCard) {
      let lb = null;
      try {
        lb = JSON.parse(localStorage.getItem('cau-last-backup') || 'null');
      } catch (e) {}
      const dd = lb ? Math.floor((Date.now() - Date.parse(lb.at)) / 864e5) : null;
      insertHTML(dataCard, 'beforeend', `<p class="small ${dd == null || dd > 7 ? 'warn-t' : 'muted'}">🔐 ${lb ? `Sao lưu gần nhất trên máy này: ${new Date(lb.at).toLocaleString('vi-VN')} (${dd} ngày trước, ${lb.enc ? 'có mã hóa' : 'không mã hóa'}).` : 'Chưa sao lưu trên máy này.'} Nên sao lưu ít nhất mỗi tuần và đặt mật khẩu cho file.</p>`);
    }
    if (dataCard && E.ONLINE && E.isSys()) insertHTML(dataCard.querySelector('.btns'), 'beforeend', `<button class="btn ghost" data-act="backupAll">💾 Sao lưu TẤT CẢ dữ liệu (JSON)</button><button class="btn ghost" data-act="restoreServer">♻️ Khôi phục từ bản sao lưu tự động</button>`);
  }
  const cards = [...grid.children].filter(c => c.classList.contains('card'));
  cards.forEach(c => {
    c.dataset.sg = E.sgOf(c);
  });
  const have = new Set(cards.map(c => c.dataset.sg));
  if (E.SG.k !== 'all' && !have.has(E.SG.k)) E.SG.k = 'all';
  const nav = document.createElement('div');
  nav.className = 'sg-nav';
  setHTML(nav, E.SG_LIST.filter(([k]) => k === 'all' || have.has(k)).map(([k, n]) => `<button class="sg-b ${E.SG.k === k ? 'on' : ''}" data-act="sg" data-k="${k}">${n}</button>`).join(''));
  host.insertBefore(nav, host.firstChild);
  cards.forEach(c => c.classList.toggle('sg-hide', E.SG.k !== 'all' && c.dataset.sg !== E.SG.k));
}

// ================================================================ BÁO CÁO NÂNG CAO (v5.22): biểu đồ, đường cong S, ảnh 3D, Excel, nhiều dự án
// % hoàn thành 1 hạng mục (cầu / hầm – gộp các ống / đường) tại ngày d

// danh sách hạng mục + % chung của dự án đang mở: hầm từng hầm, cầu trung bình các cầu, đường; dự án hầm: trung bình các hầm

// đường cong S: % chung cuối mỗi tháng (thực tế) + kế hoạch dạng chữ S theo ngày khởi công – hoàn thành (Cài đặt → Dự án)

// ---- Excel báo cáo (nhiều sheet)

// ---- BÁO CÁO NHIỀU DỰ ÁN (chỉ quản trị): đọc dữ liệu từng dự án, tính % bằng cùng công thức
// ================================================================ 6.1 – HẠN MỨC SỬ DỤNG FIRESTORE (chỉ Quản trị)
// Gói Spark: 50.000 lượt đọc, 20.000 lượt ghi mỗi ngày cho cả dự án Firebase. Số liệu ở đây là ƯỚC TÍNH của phiên trên máy này.
// 6.11 – ảnh / tệp đính kèm: địa chỉ Apps Script Web App lưu ở meta/attach (mọi người đã duyệt đọc được, chỉ quản trị sửa)
// 6.16 – khóa kỳ số liệu PTN (sau nghiệm thu thanh toán tháng): mẫu theo ngày lấy mẫu, đợt thanh toán theo ngày đề nghị
function lockCardHTML() {
  if (!E.ONLINE || !E.isSys()) return '';
  const m = (() => { const d = new Date(E.todayISO()); d.setDate(1); d.setMonth(d.getMonth() - 1); return d.toISOString().slice(0, 7); })();
  return `<div class="card" id="lkCard"><h3>🔒 Khóa kỳ số liệu phòng thí nghiệm</h3>
    <p class="small muted">Sau nghiệm thu thanh toán tháng, khóa để không ai sửa được mẫu thí nghiệm (theo ngày lấy mẫu) và đợt thanh toán (theo ngày đề nghị) của tháng đó – luật máy chủ chặn, kể cả gọi thẳng. Chỉ Quản trị khóa / mở, bắt buộc ghi lý do, có nhật ký.</p>
    <div class="row3"><label>Dự án<select id="lkP">${E.regList().map(p => `<option value="${E.esc(p.id)}">${E.esc(p.name || p.id)}</option>`).join('')}</select></label>
      <label>Tháng<input type="month" id="lkM" value="${m}"></label><label>Lý do (bắt buộc)<input id="lkR" maxlength="300" placeholder="VD: đã nghiệm thu thanh toán đợt 5"></label></div>
    <div class="btns"><button class="btn sm" id="lkAdd">🔒 Khóa tháng</button><span class="small" id="lkMsg"></span></div>
    <div id="lkList" class="small muted">Đang tải danh sách khóa…</div></div>`;
}
function bindLockCard() {
  const card = E.$('#lkCard'); if (!card) return;
  if (!locksReady()) initLocks({ ONLINE: () => !!E.ONLINE, CLOUD: () => E.CLOUD, ME: () => E.ME });
  const msg = E.$('#lkMsg'), say = (t, ok) => { msg.textContent = t; msg.className = 'small ' + (ok ? 'ok-t' : 'bad-t'); };
  const pn = id => E.regList().find(p => p.id === id)?.name || id;
  const draw = () => {
    const L = lockList().slice().sort((a, b) => (b.month || '').localeCompare(a.month || '') || (a.projectId || '').localeCompare(b.projectId || ''));
    setHTML(E.$('#lkList'), L.length ? `<table class="grid compact"><thead><tr><th>Dự án</th><th>Tháng</th><th>Lý do</th><th>Người khóa</th><th></th></tr></thead><tbody>${L.map(k => `<tr><td>${E.esc(pn(k.projectId))}</td><td>${E.esc((k.month || '').slice(5) + '/' + (k.month || '').slice(0, 4))}</td><td>${E.esc(k.reason || '')}</td><td>${E.esc((k.by || '').split('@')[0])}<br><span class="muted">${E.esc(E.fmtDate((k.at || '').slice(0, 10)))}</span></td>
      <td><input data-lkr="${E.esc(k.id)}" placeholder="Lý do mở khóa" maxlength="300"><button class="btn xs ghost danger" data-lku="${E.esc(k.id)}">Mở khóa</button></td></tr>`).join('')}</tbody></table>` : '<p class="small muted">Chưa khóa tháng nào.</p>');
    card.querySelectorAll('[data-lku]').forEach(b => b.onclick = async () => {
      const id = b.dataset.lku, r = (card.querySelector(`[data-lkr="${CSS.escape(id)}"]`)?.value || '').trim();
      if (r.length < 5) { say('Ghi lý do mở khóa (ít nhất 5 ký tự).', false); return; }
      try { await unlockMonth(id, r); say('Đã mở khóa ' + id + ' (đã ghi nhật ký).', true); draw(); } catch (e) { say('Không mở được: ' + e.message, false); }
    });
  };
  locksEnsure(true).then(draw);
  E.$('#lkAdd').onclick = async () => {
    const pid = E.$('#lkP').value, mo = E.$('#lkM').value, r = E.$('#lkR').value.trim();
    if (!pid || !/^\d{4}-\d{2}$/.test(mo)) { say('Chọn dự án và tháng.', false); return; }
    if (r.length < 5) { say('Ghi lý do khóa (ít nhất 5 ký tự).', false); return; }
    if (lockList().some(k => k.id === `${pid}_${mo}`)) { say('Tháng này đã khóa.', false); return; }
    try { await lockMonth(pid, mo, r); E.$('#lkR').value = ''; say(`Đã khóa tháng ${mo.slice(5)}/${mo.slice(0, 4)} – ${pn(pid)}.`, true); draw(); } catch (e) { say('Không khóa được: ' + e.message, false); }
  };
}
function attachCardHTML() {
  if (!E.ONLINE || !E.isSys()) return '';
  return `<div class="card" id="attCard"><h3>📎 Ảnh / tệp đính kèm</h3>
    <p class="small muted">Ảnh hiện trường, giấy hiệu chuẩn, chứng chỉ… lưu vào <b>Google Drive công ty</b> qua Apps Script (miễn phí); Firestore chỉ giữ liên kết. Cách triển khai: <b>docs/anh-dinh-kem.md</b> (mã: apps-script/attach-drive.gs).</p>
    <label class="full">Địa chỉ Web App (https://script.google.com/macros/s/…/exec)<input id="attUrl" placeholder="để trống = tắt chức năng đính kèm" autocomplete="off"></label>
    <div class="btns"><button class="btn sm" id="attSave">💾 Lưu</button><button class="btn sm ghost" id="attTest">Kiểm tra kết nối</button><span class="small" id="attMsg"></span></div></div>`;
}
function bindAttachCard() {
  const card = E.$('#attCard'); if (!card) return;
  const inp = E.$('#attUrl'), msg = E.$('#attMsg'), say = (t, ok) => { msg.textContent = t; msg.className = 'small ' + (ok ? 'ok-t' : 'bad-t'); };
  E.CLOUD.get('meta/attach').then(d => { if (d?.url && !inp.value) inp.value = d.url; }).catch(() => { });
  const okUrl = u => !u || /^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(u);
  E.$('#attSave').onclick = async () => {
    const url = inp.value.trim(); if (!okUrl(url)) { say('Địa chỉ phải có dạng https://script.google.com/macros/s/…/exec', false); return; }
    try { await E.CLOUD.set('meta/attach', { url, by: E.ME?.email || '', at: new Date().toISOString() }); window.dispatchEvent(new Event('att-cfg')); say(url ? '✔ Đã lưu – mọi người dùng được ngay.' : 'Đã tắt chức năng đính kèm.', true); }
    catch (e) { say('Không lưu được: ' + e.message, false); }
  };
  E.$('#attTest').onclick = async () => {
    const url = inp.value.trim(); if (!url || !okUrl(url)) { say('Nhập đúng địa chỉ trước.', false); return; }
    say('Đang kiểm tra…', true);
    try { const r = await fetch(url, { redirect: 'follow' }); const x = await r.json(); say(x.service === 'qltd-attach' ? `✔ Kết nối được (phiên bản ${x.v}).` : 'Có phản hồi nhưng không phải script đính kèm.', x.service === 'qltd-attach'); }
    catch (e) { say('Không kết nối được: ' + e.message + ' (kiểm tra Deploy → Who has access: Anyone, và chính sách bảo mật trang).', false); }
  };
}
// 6.16 – số liệu cả hệ thống hôm nay / hôm qua (ops/usage-*) + lỗi trình duyệt hôm nay (ops/errors-*): 3 lượt đọc khi mở thẻ
const LIM = { r: 50000, w: 20000 };
async function opsFill() {
  const box = E.$('#opsBox'); if (!box) return;
  const t = E.todayISO(), y = new Date(Date.parse(t) - 864e5).toISOString().slice(0, 10), n = v => Math.round(v || 0).toLocaleString('vi-VN');
  try {
    const [u, uy, er] = await Promise.all([E.CLOUD.get('ops/usage-' + t), E.CLOUD.get('ops/usage-' + y), E.CLOUD.getCol('ops/errors-' + t + '/e').catch(() => [])]);
    const pct = (v, k) => (v || 0) / LIM[k] * 100, warn = u && (pct(u.r, 'r') > 70 || pct(u.w, 'w') > 70);
    const bar = (v, k) => `<span class="ops-bar"><i style="width:${Math.min(100, pct(v, k)).toFixed(1)}%" class="${pct(v, k) > 70 ? 'hi' : ''}"></i></span> <b>${n(v)}</b> / ${n(LIM[k])} (${pct(v, k).toFixed(1)}%)`;
    const E_ = (er || []).slice().sort((a, b) => (b.n || 0) - (a.n || 0));
    setHTML(box, `<h4>Cả hệ thống (do các máy tự cộng dồn – sát với số thật, có thể thiếu phần chưa gửi)</h4>
      <table class="grid compact"><thead><tr><th></th><th>Đọc</th><th>Ghi</th></tr></thead><tbody>
      <tr><td>Hôm nay</td><td>${bar(u?.r, 'r')}</td><td>${bar(u?.w, 'w')}</td></tr><tr><td>Hôm qua</td><td>${bar(uy?.r, 'r')}</td><td>${bar(uy?.w, 'w')}</td></tr></tbody></table>
      ${warn ? '<p class="ops-warn">⚠ Đã dùng quá 70% hạn mức ngày – xem tab Sử dụng trong Firebase Console và phương án ở docs/van-hanh.md (mục "Sắp vượt hạn mức").</p>' : ''}
      <h4>Lỗi trình duyệt hôm nay (${E_.length})</h4>${E_.length ? `<table class="grid compact"><thead><tr><th>Lỗi</th><th>Trang</th><th>Phiên bản</th><th class="num">Số lần</th></tr></thead><tbody>${E_.slice(0, 10).map(x => `<tr><td class="small">${E.esc(x.msg)}<br><span class="muted">${E.esc(x.src || '')}</span></td><td>${E.esc(x.page || '')}</td><td>${E.esc(x.ver || '')}</td><td class="num">${x.n || 0}</td></tr>`).join('')}</tbody></table>` : '<p class="small muted">Không có lỗi nào được ghi nhận.</p>'}`);
  } catch (e) { setHTML(box, `<p class="small muted">Chưa đọc được số liệu cả hệ thống (${E.esc(/permission/i.test(e.message) ? 'luật máy chủ chưa có mục vận hành – cần xuất bản luật 6.16' : e.message)}).</p>`); }
}
function quotaCardHTML() {
  setTimeout(opsFill, 0);
  if (!E.ONLINE || !E.isSys() || !E.CLOUD?.usage) return '';
  const U = E.CLOUD.usage, mins = Math.max(1, (Date.now() - U.since) / 60000);
  const rows = Object.entries(U.byCol).sort((a, b) => b[1].r - a[1].r).slice(0, 12);
  const st = (window).__syncStats || {};
  const n = v => Math.round(v).toLocaleString('vi-VN');
  return `<div class="card"><h3>Hạn mức sử dụng Firestore</h3>
    <p class="small">Phiên này (${n(mins)} phút): <b>${n(U.reads)}</b> lượt đọc · <b>${n(U.writes)}</b> lượt ghi. Hạn mức gói miễn phí cho <b>cả hệ thống</b>: 50.000 đọc / 20.000 ghi mỗi ngày.
    Mục tiêu: ≤ 160 lượt đọc / người / ngày.</p>
    ${rows.length ? `<table class="grid compact"><thead><tr><th>Tập dữ liệu</th><th class="num">Đọc</th><th class="num">Ghi</th><th class="num">Bộ đệm trên máy</th></tr></thead><tbody>${rows.map(([k, v]) => `<tr><td>${E.esc(k)}</td><td class="num">${n(v.r)}</td><td class="num">${n(v.w)}</td><td class="num">${st[k] ? n(st[k].cached || 0) + (st[k].full ? ' · tải đủ ' + n(st[k].full) : '') : ''}</td></tr>`).join('')}</tbody></table>` : ''}
    <p class="tiny muted">Số thật của cả hệ thống: Firebase Console → Firestore → tab <b>Sử dụng (Usage)</b>. Bộ đệm trên máy tự tải lại đầy đủ: dữ liệu PTN mỗi 7 ngày, công trình mỗi 12 giờ; đăng xuất sẽ xóa bộ đệm.</p>
    <div id="opsBox" class="ops-box"><p class="small muted">Đang đọc số liệu cả hệ thống…</p></div>
    <div class="btns"><button class="btn ghost sm" data-act="quotaRefresh">Cập nhật số liệu</button><button class="btn ghost sm" data-act="syncReset">Tải lại toàn bộ dữ liệu PTN trên máy này</button></div></div>`;
}

// ================================================================ 6.0 – KHÔI PHỤC TỪ BẢN SAO LƯU TỰ ĐỘNG (Google Drive)
// Tệp do scripts/backup.mjs tạo: { kind: 'firestore-full', docs: { 'đường/dẫn': dữ liệu } } – mã hóa AES-GCM.
// Chỉ Quản trị; chọn tập cần khôi phục; gõ KHÔI PHỤC để xác nhận. Nhật ký (logs, auditLogs) và số liệu hệ thống (ops) không ghi đè.
// 6.17 – khôi phục lần lượt TỪNG TẬP: tập nào bị máy chủ từ chối thì báo riêng, các tập khác vẫn chạy tiếp.
const NO_RESTORE = /^(logs|auditLogs|ops)$|\/logs$|^ops\//;
async function restoreServer() {
  if (!E.ONLINE || !E.isSys()) return;
  const f = await new Promise(r => { const i = document.createElement('input'); i.type = 'file'; i.accept = '.json'; i.onchange = () => r(i.files[0]); i.click(); });
  if (!f) return;
  let env; try { env = JSON.parse(await f.text()); } catch (e) { E.toast('Tệp không phải JSON.'); return; }
  const { isEncrypted, decryptJSON, askPassword } = await import('./crypto');
  let data = env;
  if (isEncrypted(env)) {
    const pw = await askPassword('ask', 'Mật khẩu bản sao lưu', 'Mật khẩu đặt trong GitHub Secrets BACKUP_PASSWORD.'); if (pw == null) return;
    try { data = await decryptJSON(env, pw); } catch (e) { E.toast(e.message, 5000); return; }
  }
  if (data?.kind !== 'firestore-full' || !data.docs) { E.toast('Đây không phải bản sao lưu tự động toàn bộ máy chủ (dùng nút "Khôi phục từ JSON" cho tệp khác).', 6000); return; }
  const groups = {};
  for (const path of Object.keys(data.docs)) { const segs = path.split('/'); const g = segs.length > 2 ? segs[0] + '/…/' + segs[segs.length - 2] : segs[0]; (groups[g] ||= []).push(path); }
  const G = Object.entries(groups).sort((a, b) => a[0].localeCompare(b[0]));
  const dlg = E.$('#dlgHelp');
  setHTML(dlg, `<div class="dlg-h"><h3>Khôi phục từ bản sao lưu ${E.esc(data.exportedAt?.slice(0, 16).replace('T', ' ') || '')}</h3><button class="btn ghost sm" data-close>✕</button></div><div class="imp-prev">
    <p class="small">Dự án Firebase của tệp: <b>${E.esc(data.project || '?')}</b> · ${data.count || Object.keys(data.docs).length} tài liệu · phiên bản ${E.esc(data.version || '')}.
    Tài liệu trong tệp sẽ <b>ghi đè</b> tài liệu cùng đường dẫn trên máy chủ (không xóa tài liệu khác). Mỗi tài liệu tốn 1 lượt ghi (hạn mức 20.000/ngày).</p>
    <div class="tbl-wrap" style="max-height:40vh"><table class="grid compact"><thead><tr><th></th><th>Tập dữ liệu</th><th class="num">Số tài liệu</th></tr></thead><tbody>
    ${G.map(([g, L]) => `<tr><td><input type="checkbox" data-rg="${E.esc(g)}" ${NO_RESTORE.test(g.replace('/…/', '/')) ? 'disabled' : ''}></td><td>${E.esc(g)}${NO_RESTORE.test(g.replace('/…/', '/')) ? ' <span class="muted small">(nhật ký – không ghi đè)</span>' : ''}</td><td class="num">${L.length}</td></tr>`).join('')}
    </tbody></table></div>
    <label>Gõ <b>KHÔI PHỤC</b> để xác nhận<input id="rsOk" autocomplete="off"></label>
    <div class="btns"><button class="btn danger" id="rsGo">Khôi phục các tập đã chọn</button></div></div>`);
  dlg.querySelector('[data-close]').onclick = () => dlg.close();
  const revive = v => v && typeof v === 'object' ? (typeof v.__ts === 'string' && Object.keys(v).length === 1 ? new Date(v.__ts) : Array.isArray(v) ? v.map(revive) : Object.fromEntries(Object.entries(v).map(([k, x]) => [k, revive(x)]))) : v;
  E.$('#rsGo').onclick = async () => {
    const pick = [...dlg.querySelectorAll('[data-rg]:checked')].map(x => x.dataset.rg);
    if (!pick.length) { E.toast('Chọn ít nhất một tập.'); return; }
    if (E.$('#rsOk').value.trim().toUpperCase() !== 'KHÔI PHỤC') { E.toast('Gõ đúng chữ KHÔI PHỤC để xác nhận.'); return; }
    const total = pick.reduce((n, g) => n + groups[g].length, 0);
    if (total > 15000 && !confirm(`${total} tài liệu – gần hạn mức ghi trong ngày. Vẫn tiếp tục?`)) return;
    E.$('#rsGo').disabled = true; E.toast(`Đang khôi phục ${total} tài liệu…`, 8000);
    const ok = [], bad = [];
    for (const g of pick) {
      try { await E.CLOUD.setMany(groups[g].map(p => [p, revive(data.docs[p])])); ok.push(`${g} (${groups[g].length})`); }
      catch (e) { bad.push(`${g}: ${/permission|insufficient|quyền/i.test(e.message || e.code || '') ? 'máy chủ không cho ghi' : (e.message || e)}`); }
    }
    const nOk = pick.filter(g => ok.some(x => x.startsWith(g + ' ('))).reduce((n, g) => n + groups[g].length, 0);
    try { await E.CLOUD.addLogs([{ uid: E.ME.uid, email: E.ME.email || '', name: E.ME.name || '', col: '*', docId: 'restore', before: '', after: `Khôi phục ${nOk}/${total} tài liệu từ bản ${data.exportedAt}. Xong: ${ok.join(', ') || '–'}${bad.length ? '. Lỗi: ' + bad.join('; ') : ''}`.slice(0, 4000) }], 'auditLogs'); } catch (e) { }
    if (!bad.length) { E.toast(`Đã khôi phục ${nOk} tài liệu. Tải lại trang để xem.`, 6000); dlg.close(); return; }
    insertHTML(dlg.querySelector('.imp-prev'), 'beforeend', `<div class="rs-res"><p class="small"><b>Đã khôi phục ${nOk}/${total} tài liệu.</b> ${ok.length ? 'Xong: ' + E.esc(ok.join(', ')) + '.' : ''}</p><p class="small" style="color:var(--bad,#b42318)">Chưa khôi phục được: ${bad.map(E.esc).join('; ')}.</p><p class="tiny muted">Tập trên 400 tài liệu có thể đã ghi được một phần trước khi lỗi. Có thể bỏ chọn tập lỗi rồi chạy lại các tập còn lại, hoặc báo người phát triển.</p></div>`);
    E.toast(`Khôi phục xong ${nOk}/${total} tài liệu, ${bad.length} tập lỗi.`, 6000);
  };
  dlg.showModal();
}
export { renderSettings, copyConfig, backupAll, restoreServer };
