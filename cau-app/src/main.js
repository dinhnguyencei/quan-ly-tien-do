import './style.css';
import './shell.css';
import './shell-dark.css';
import {
  APP_VERSION, CATS, CAT_NAME, STATUS, DOC_STATUS, SRC_LABEL, BRIDGE_IDS,
  defaultBridge, defaultBridges, defaultProject, defaultPileTests, sampleData, buildComponents, uid, pileNames, pileRangeText, saSecOf, pileFmtNames, bodySegs,
  setBridgeIds, DEFAULT_IDS, pileTestsFor,
} from './data.js';
import { evaluate, doneAt, todayISO, fmtDate, daysBetween, addDays, num } from './logic.js';
import { LAYERS, TCOL, RCOL, STATE_COL } from './viz-consts.js';
import { initDataTables } from './datatable.ts';
import { initShell, shellSync, shellBell, uiCardHTML } from './shell.ts';
import { encryptJSON, decryptJSON, isEncrypted, askPassword } from './crypto.ts';
import { M3, load3d, prefetch3d, lazyBridgeViewer } from './lazy3d.ts';
import { loadState, saveState, download, toCSV, toXLSX } from './io.js';
import { readConfig, createBackend, parseConfigSnippet, AUTH_ERR, DELETE, PENDING } from './cloud.js';
import { templateXLSX, readXLSX, parseTemplate, PROJ_FIELDS } from './template.js';
import { TNAME, parseKm, fmtKm, layoutBlocks, tunnelState, tunnelWarnings as tunnelWarnings0, stripSVG, isTunnelWorkbook, parseTunnelWorkbook, tunnelTemplateXLSX, mergeSegs, segLen, itemsOf, isBlockItem, EXT_EXCL, minusSegs, exclOf } from './tunnel.js';
import { initPerms, can, PTN_ROLES, CAPS, MATRIX, ptnRole } from './perms.ts';
import { ROUTE_CH0, ctrLoad, ctrDefaultCat, ctrCheck, qnplkExtras, bridgeSpan, CTR, CTR_ROAD, CTR_BRIDGE, CTR_TUNNEL, CTR_TVGS, CTR_EXCL_ROAD, ctrTracked, ctrName, UNDERPASSES } from './route.js';
import { compressImage, removeState } from './io.js';

// ----------------------------------------------------------------- tiện ích
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmtN = (v, d = 2) => (v == null || v === '' || isNaN(v) ? '' : Number(v).toLocaleString('vi-VN', { maximumFractionDigits: d }));
function toast(msg, ms = 2600) { const t = $('#toast'); t.textContent = msg; t.classList.remove('has-btn'); t.classList.add('show'); clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.remove('show'), ms); }
// thông báo có nút Hoàn tác (10 giây)
function toastUndo(msg, fn, ms = 10000) {
  const t = $('#toast'); t.innerHTML = ''; t.append(document.createTextNode(msg + ' '));
  const b = document.createElement('button'); b.className = 'btn xs'; b.textContent = '↶ Hoàn tác'; b.onclick = () => { t.classList.remove('show'); fn(); }; t.append(b);
  t.classList.add('show', 'has-btn'); clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.remove('show', 'has-btn'), ms);
}
const col = k => S.project.colors[k];
const chip = (st, txt) => `<span class="chip" style="--c:${col(st)}"><i></i>${esc(txt ?? STATUS[st])}</span>`;
const srcBadge = s => s ? `<span class="src src-${esc(s)}">${esc(SRC_LABEL[s] || s)}</span>` : '';
const bar = (p, c) => `<span class="bar"><i style="width:${Math.max(0, Math.min(100, p || 0))}%;background:${c || col('done')}"></i></span>`;
const pct = (a, b) => (b ? (a / b) * 100 : 0);
const locName = id => id.startsWith('N') ? `Nhịp ${id}` : id.startsWith('M') ? `Mố ${id}` : `Trụ ${id}`;

const DEFAULT_WEIGHTS = { pile: 30, cap: 10, body: 15, capbeam: 10, girderCast: 12, girderErect: 10, deck: 13 };
const WEIGHT_LABELS = { pile: 'Cọc khoan nhồi', cap: 'Bệ', body: 'Thân trụ (đốt)', capbeam: 'Xà mũ', girderCast: 'Đúc dầm tại bãi', girderErect: 'Lắp dầm', deck: 'Bản mặt cầu' };

// ----------------------------------------------------------------- trạng thái
// S = { project:{projectName, colors, global}, bridges:{id:{config, prog, cast}}, active, tests, weights, savedAt }
let S = null;
// hạng mục không phải cầu trong dự án cầu (Hầm An Khê, đường…) – mảng sống như BRIDGE_IDS
const XIDS = [];
const setXIDS = l => XIDS.splice(0, XIDS.length, ...l);
const ALLIDS = () => [...BRIDGE_IDS, ...XIDS];
let LASTB = null;                         // cầu chọn gần nhất (khi đang xem hầm / đường)
let CF = null, PROG = null, CAST = null;     // cầu đang chọn
let comps = [], MODEL = null, E = null, viewer = null;
let D = todayISO();
let tab = 'summary', selected = null, focusVal = 'all';
const T = { cat: 'pile', loc: '', st: '', q: '', sel: new Set(), bulkDate: '', view: (() => { try { return localStorage.getItem('tView') || 'list'; } catch (e) { return 'list'; } })(), lastSel: '' };
let storageWhere = '', reportImg = '';
let RP = { from: '', to: '' };
const compCache = new Map();               // id cầu → model (dùng cho bảng tổng hợp)

const allLocs = () => [...CF.supports.map(s => s.id), ...CF.spans.map(s => s.id)];
const stOf = code => E.st.get(code) || 'none';

function modelOf(id) {
  if (!compCache.has(id)) compCache.set(id, buildComponents(S.bridges[id].config, S.project.global));
  return compCache.get(id);
}
function useBridge(id, keepTab = true) {
  if (!S.bridges[id]) id = BRIDGE_IDS[0];
  if (S.active !== id && PRIM(S.active) !== PRIM(id)) { TW.len = 0; TW.at = null; TSEL = null; }
  S.active = id;
  if (BRIDGE_IDS.includes(id)) LASTB = id;
  const b = S.bridges[id];
  CF = b.config; PROG = b.prog; CAST = b.cast || (b.cast = {});
  const nt = remapTab(tab);
  if (LIN()) {
    $('#bridgeSel').value = PRIM(id); try { localStorage.setItem('cau-active', id); } catch (e) { } TSEL = null; applyRO(); tunnelBuild();
    if (nt !== tab) { recompute(false); setTab(nt); } else { applyTabsKind(); recompute(keepTab); }
    return;
  }
  selected = null; focusVal = 'all'; T.sel.clear(); T.loc = ''; T.q = ''; T.st = '';
  $('#bridgeSel').value = id;
  try { localStorage.setItem('cau-active', id); } catch (e) { }
  applyRO();
  rebuildGeometry();
  if (nt !== tab) { recompute(false); setTab(nt); } else { applyTabsKind(); recompute(keepTab); }
}

// ----------------------------------------------------------------- lưu
let saveTimer;
function persist() {
  try { undoTrack(); } catch (e) { }
  clearTimeout(saveTimer);
  if (ONLINE) { saveTimer = setTimeout(syncNow, 300); return; }
  saveTimer = setTimeout(async () => {
    S.savedAt = new Date().toISOString(); S.version = APP_VERSION;
    if (REG?.[PID] && REG[PID].name !== S.project.projectName) { REG[PID].name = S.project.projectName; saveRegistry(); fillProjSel(); }
    try { storageWhere = await saveState(S, LKEY()); $('#saveInfo').textContent = `Đã lưu ${new Date().toLocaleTimeString('vi-VN')}`; }
    catch (e) { toast(e.message, 6000); $('#saveInfo').textContent = '⚠ Chưa lưu được'; }
  }, 250);
}
function rebuildGeometry() {
  if (LIN()) { tunnelBuild(); return; }
  compCache.delete(S.active);
  MODEL = modelOf(S.active); comps = MODEL.comps;
  viewer.build(MODEL, S.project.global);
  fillFocusSel();
}
function recompute(renderTab = true) {
  ctrApply();
  if (LIN()) { TST = tunnelState(CF, S.bridges[S.active], D); TV?.update(TST, TSEL); if (renderTab) render(); return; }
  E = evaluate(comps, PROG, CAST, D);
  viewer.updateStatus(E.st, E.yard, E.yardDone);
  const BR_ = S.bridges[S.active];
  const pdaPiles = new Set([...pdaSupportsOf(CF)].map(sid => pdaInfo(S.active, sid)).filter(x => x.done && x.pile).map(x => x.pile));
  viewer.setChecks(Object.fromEntries(comps.filter(c => c.type === 'pile').map(c => [c.code, { sa: doneAt(BR_.sa?.[c.code], D), pda: doneAt(BR_.pda?.[c.code], D) || pdaPiles.has(c.code), km: doneAt(BR_.km?.[c.code], D) }])));
  renderLegend();
  if (renderTab) render();
}
function changed(geom = false) { if (geom) rebuildGeometry(); recompute(); persist(); }

// ----------------------------------------------------------------- ghi nhận thi công
// kind: 'prog' (thi công / lắp dầm) | 'cast' (đúc dầm tại bãi)
function setEntry(kind, code, patch, quiet) {
  if (!canEdit(S.active)) return;
  const BR_ = S.bridges[S.active];
  const store = kind === 'cast' ? CAST : kind === 'prog' ? PROG : (BR_[kind] ||= {});
  if (['sa', 'pda', 'km'].includes(kind) && patch.done !== false && !PROG[code]?.done && !quiet) toast(`Lưu ý: cọc ${code} chưa được ghi nhận thi công`, 3500);
  const e = Object.assign({ done: false, date: '', note: '' }, store[code] || {}, patch);
  let msg = '';
  if (patch.done === true && !e.date) { e.date = D; msg = ` (ngày thi công lấy theo ngày xem ${fmtDate(D)})`; }
  if (patch.date && patch.done === undefined) e.done = true;     // nhập ngày → coi như đã thi công
  if (patch.done === false) { e.date = ''; delete e.res; }
  if (!e.res) delete e.res;
  if (!e.done && !e.date && !e.note) delete store[code]; else store[code] = e;
  const c = E.compMap.get(code);
  if (c?.type === 'girder') {
    // lắp dầm thì dầm phải được đúc trước
    if (kind === 'prog' && e.done && !CAST[code]?.done) { CAST[code] = { done: true, date: e.date, note: '' }; msg += ' · tự ghi "đã đúc" cùng ngày'; }
    if (kind === 'cast' && !e.done && PROG[code]?.done) { delete PROG[code]; msg += ' · đã bỏ trạng thái "đã lắp"'; }
  }
  if (!quiet && msg) toast(code + msg, 3500);
}

// ----------------------------------------------------------------- điều hướng
const BTABS = ['summary', 'overview', 'model', 'table', 'yard', 'tests'], TTABS = ['tover', 't3d', 'tinput'];
const BITEMS = ['overview', 'model', 'table', 'yard'];                 // tab riêng của 1 cầu
const TO_LIN = { overview: 'tover', model: 't3d', table: 'tinput', yard: 'tover' }, TO_BR = { tover: 'overview', t3d: 'model', tinput: 'table' };
function applyTabsKind() {
  const lin = LIN(), hide = TUNP() ? BTABS : BITEMS, road = ROADK();
  const brOnly = MIXED() ? ['tests', 'daily'] : [];                     // siêu âm/PDA, TN hằng ngày: chỉ hạng mục cầu
  $$('#tabs button').forEach(b => { const k = b.dataset.tab; if (hide.includes(k) || brOnly.includes(k)) b.hidden = lin; if (TTABS.includes(k)) b.hidden = !lin; if (k === 'route') b.hidden = true; });
  const tl = { tover: road ? '📊 Tổng quan đường' : '📊 Tổng quan hầm', t3d: MIXED() ? '🧊 Mô hình 3D' : '🧊 Mô hình 3D hầm', tinput: road ? '📋 Nhập tiến độ đường' : '📋 Nhập tiến độ hầm' };
  for (const [k, v] of Object.entries(tl)) { const b = $(`#tabs button[data-tab=${k}]`); if (b) b.textContent = v; }
  const lb = $('#bridgeSel')?.parentElement; if (lb?.firstChild?.nodeType === 3) lb.firstChild.textContent = MIXED() ? 'Hạng mục ' : TUNP() ? 'Chọn hầm ' : 'Chọn cầu ';
}
function remapTab(t) {
  if (t === 'route' && !MIXED()) return 'summary';
  if (LIN() && ((TUNP() ? BTABS : BITEMS).includes(t) || (MIXED() && (t === 'tests' || t === 'daily')))) return TO_LIN[t] || 'tover';
  if (!LIN() && TTABS.includes(t)) return TO_BR[t] || 'summary';
  return t;
}

// ================================================================ v5.37 – module Phòng thí nghiệm tải động (src/ptn.js)
let PT = null, PTP = null;
let initStaff, renderStaff, staffClick, staffInput, staffChange, staffBindDrag, staffReset, staffWarnings, staffData, openStaff, initEquip, renderEquip, equipClick, equipInput, equipChange, equipWarnings, equipData, equipDeepLink, openEquip, equipShowTransfers, eqLocName, initSamples, renderSamples, samplesClick, samplesChange, samplesInput, sampledCodes, sampleDeepLink, openSample, samplesData, initPayments, renderPayments, paymentsClick, paymentsChange, paymentsInput, openPay, paymentsData, initPtnReport, initPtnHome, renderPtnHome, ptnHomeClick, initTasks, renderTasks, tasksClick, tasksChange, tasksInput, openRedCount;
function loadPtn() {
  return PTP ||= import('./ptn.js').then(m => {
    ({ initStaff, renderStaff, staffClick, staffInput, staffChange, staffBindDrag, staffReset, staffWarnings, staffData, openStaff, initEquip, renderEquip, equipClick, equipInput, equipChange, equipWarnings, equipData, equipDeepLink, openEquip, equipShowTransfers, initSamples, renderSamples, samplesClick, samplesChange, samplesInput, sampledCodes, sampleDeepLink, openSample, samplesData, initPayments, renderPayments, paymentsClick, paymentsChange, paymentsInput, openPay, paymentsData, initPtnReport, initPtnHome, renderPtnHome, ptnHomeClick, initTasks, renderTasks, tasksClick, tasksChange, tasksInput, openRedCount } = m); eqLocName = m.locName; PT = m;
    ptnBoot(); applyStaffTab(); taskBadge();
    if (['staff', 'equip', 'tasks', 'samples', 'pay', 'ptnhome'].includes(tab)) render();
    return m;
  }).catch(e => { PTP = null; toast('Không tải được phần Phòng thí nghiệm – kiểm tra mạng rồi thử lại.', 5000); throw e; });
}
const ptnWait = id => () => { const h = $('#tab-' + id); if (h) h.innerHTML = '<div class="card"><p class="muted">Đang tải phần Phòng thí nghiệm…</p></div>'; loadPtn().catch(() => { }); };
// huy hiệu số việc quá hạn trên nút "Công việc"
let TB_T = 0;
function taskBadge() { clearTimeout(TB_T); TB_T = setTimeout(() => { const b = $('#tabTasks'); if (!b || b.hidden || !PT) return; const n = openRedCount(); b.innerHTML = '⚠️ Công việc' + (n ? ` <span class="tk-badge">${n}</span>` : ''); shellBell(n); }, 300); }
const PTN_TABS = { ptnhome: 'any', staff: 'staff.r', equip: 'equip.r', tasks: 'tasks.r', samples: 'smp.r', pay: 'pay.r' };
const canTab = c => c === 'any' ? ptnRole() !== 'none' : can(c);
function applyStaffTab() { if (BOOTED && ptnRole() !== 'none' && !PTP) loadPtn().catch(() => { }); for (const [t, c] of Object.entries(PTN_TABS)) { const b = $('#tab-' + t) && $(`#tabs button[data-tab=${t}]`); if (b) b.hidden = !canTab(c); } const sp = $('#ptnSep'); if (sp) sp.hidden = ptnRole() === 'none'; }
function setTab(t) {
  if (PTN_TABS[t] && !canTab(PTN_TABS[t])) t = 'summary';
  if (!$('#tab-' + t)) t = 'summary';
  t = remapTab(t);
  applyTabsKind();
  if (t === 'logs') watchLogs();
  tab = t;
  $$('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === t || (t === 'route' && !b.hidden && (b.dataset.tab === 'model' || b.dataset.tab === 't3d'))));
  $$('.tab').forEach(s => s.classList.toggle('on', s.id === 'tab-' + t));
  shellSync(t);
  const v = $('#viewer');
  if (t === 'model') $('#host-model').appendChild(v);
  else if (t === 'table') $('#host-table').appendChild(v);
  viewer.resize();
  if (t === 't3d' && TV) { TV.attach($('#host-t3d')); }
  if (t === 'route' && M3.road) routeAttach();
  render();
  try { localStorage.setItem('cau-tab', t); } catch (e) { }
}
function render() {
  applyBranding();
  const cw = $('#cat3dWrap'); if (cw) { const h = tab === 'model' ? cat3dHTML(true) : ''; if (cw.innerHTML !== h) cw.innerHTML = h; cw.hidden = !h; }
  $('#bridgeInfo').textContent = `${CF.name} · ${CF.km}`;
  document.documentElement.style.setProperty('--done', col('done'));
  document.documentElement.style.setProperty('--cast', col('cast'));
  ({ summary: renderSummary, overview: renderOverview, model: renderSide, table: renderTable, yard: renderYard, tests: renderTests, daily: renderDaily, report: renderReport, tover: renderTOver, t3d: renderT3D, tinput: renderTInput, route: renderRoute, settings: renderSettings, logs: renderLogs, staff: PT ? renderStaff : ptnWait('staff'), equip: PT ? renderEquip : ptnWait('equip'), tasks: PT ? renderTasks : ptnWait('tasks'), samples: PT ? renderSamples : ptnWait('samples'), pay: PT ? renderPayments : ptnWait('pay'), ptnhome: PT ? renderPtnHome : ptnWait('ptnhome') })[tab]?.();
  if (BOOTED) taskBadge();
}

// ================================================================ THỐNG KÊ
// thống kê 1 cầu (comps, trạng thái)
function statsFor(cs, st) {
  const by = Object.fromEntries(CATS.map(c => [c.key, { total: 0, done: 0 }]));
  let cast = 0, yard = 0;
  for (const c of cs) {
    const s = st.get(c.code) || 'none';
    by[c.cat].total++;
    if (s === 'done') by[c.cat].done++;
    if (c.type === 'girder') { if (s === 'done' || s === 'cast') cast++; if (s === 'cast') yard++; }
  }
  const parts = {
    pile: pct(by.pile.done, by.pile.total), cap: pct(by.cap.done, by.cap.total), body: pct(by.body.done, by.body.total), capbeam: pct(by.capbeam.done, by.capbeam.total),
    girderCast: pct(cast, by.girder.total), girderErect: pct(by.girder.done, by.girder.total), deck: pct(by.deck.done, by.deck.total),
  };
  const W = S.weights; const ws = Object.values(W).reduce((a, b) => a + (+b || 0), 0) || 1;
  const project = Object.entries(parts).reduce((a, [k, v]) => a + v * (+W[k] || 0), 0) / ws;
  return { by, cast, yard, parts, project };
}
const stats = () => statsFor(comps, E.st);
function bridgeStats(id) {
  if (id === S.active) return stats();
  const b = S.bridges[id], m = modelOf(id);
  return statsFor(m.comps, evaluate(m.comps, b.prog, b.cast, D).st);
}
function locStats(loc) {
  const cs = comps.filter(c => c.loc === loc);
  const d = cs.filter(c => stOf(c.code) === 'done').length;
  return { total: cs.length, done: d, p: pct(d, cs.length) };
}
const cnt = (loc, type) => { const cs = comps.filter(c => c.loc === loc && c.type === type); return [cs.filter(c => stOf(c.code) === 'done').length, cs.length]; };
const girderTotalText = cfg => { const per = Object.values(cfg.girders).reduce((a, b) => a + b, 0); return `${cfg.spans.length} nhịp × ${per} = ${cfg.spans.length * per} phiến`; };

// ================================================================ MÔ HÌNH 3D
function fillFocusSel() {
  const sel = $('#focusSel');
  sel.innerHTML = `<option value="all">🌐 Xem tổng thể</option><option value="yard">🏗️ Bãi đúc dầm</option>
    <optgroup label="Mố, trụ">${CF.supports.map(s => `<option value="loc:${s.id}">${esc(locName(s.id))}</option>`).join('')}</optgroup>
    <optgroup label="Nhóm cọc">${CF.supports.map(s => `<option value="piles:${s.id}">Nhóm cọc ${s.id} (${s.piles} cọc)</option>`).join('')}</optgroup>
    <optgroup label="Nhịp">${CF.spans.map(s => `<option value="span:${s.id}">Nhịp ${s.id} (${s.from}–${s.to})</option>`).join('')}</optgroup>`;
  sel.value = focusVal; if (sel.value !== focusVal) { focusVal = 'all'; sel.value = 'all'; }
  $('#layerList').innerHTML = LAYERS.map(([k, n]) => `<label class="chk"><input type="checkbox" data-layer="${k}" ${viewer.layerVis[k] ? 'checked' : ''}> ${esc(n)}</label>`).join('');
}
function renderLegend() {
  if (!E) return;
  const n = k => [...E.st.values()].filter(s => s === k).length;
  const BRl = S.bridges[S.active];
  const nTested = comps.filter(c => c.type === 'pile' && stOf(c.code) === 'done' && ['sa', 'pda', 'km'].some(k => doneAt(BRl[k]?.[c.code], D))).length;
  $('#legend').innerHTML = `<span><i style="background:${col('done')}"></i>Đã thi công <b>${n('done') - nTested}</b></span>
    <span><i style="background:${col('tested')}"></i>Cọc đã thí nghiệm <b>${nTested}</b></span>
    <span><i style="background:${col('none')}"></i>Chưa thi công <b>${n('none') - comps.filter(c => (c.type === 'girder' || c.type === 'deck') && stOf(c.code) === 'none').length}</b></span>
    <span><i style="background:${col('cast')}"></i>Dầm đã đúc – tại bãi <b>${n('cast')}</b></span>
    <span class="ring-lg">Vòng dưới đầu cọc cho biết đã làm: <i class="rg sa"></i>Siêu âm <i class="rg pda"></i>PDA <i class="rg km"></i>Khoan mùn</span>
    <span class="muted">Dầm, bản mặt cầu chỉ hiện khi đã thi công</span>`;
}
function focusCodes(val) {
  if (val === 'all') return null;
  if (val === 'yard') return 'yard';
  const [kind, id] = val.split(':');
  if (kind === 'piles') return new Set(comps.filter(c => c.loc === id && c.type === 'pile').map(c => c.code));
  return new Set(comps.filter(c => c.loc === id).map(c => c.code));
}
function applyFocus(val) {
  focusVal = val; $('#focusSel').value = val;
  const [kind, id] = val.split(':');
  if (kind === 'piles') { viewer.setLayer('pileLabels', true); const cb = $('#layerList input[data-layer=pileLabels]'); if (cb) cb.checked = true; }
  if (val === 'yard') { viewer.setLayer('yard', true); }
  viewer.focus(focusCodes(val), $('#isoChk').checked, val === 'yard' ? null : id || null);
  if (tab === 'model') renderSide();
}
function onPick(code) {
  selected = code;
  if (tab === 'table' && code) { const c = E.compMap.get(code); if (c) { T.cat = c.cat; T.loc = ''; T.st = ''; T.q = code; } renderTable(); }
  else if (tab !== 'model') setTab('model');
  else renderSide();
}
function selectComp(code, goModel = true) {
  selected = code;
  const c = E.compMap.get(code);
  if (c) {
    if (c.type === 'girder' && stOf(code) === 'cast') applyFocus('yard');
    else applyFocus((c.type === 'pile' ? 'piles:' : c.type === 'girder' || c.type === 'deck' ? 'span:' : 'loc:') + c.loc);
  }
  viewer.select(code);
  if (goModel && tab !== 'model') setTab('model'); else render();
}

// lựa chọn trạng thái: thí nghiệm cọc (SA/PDA/khoan mùn) có thêm "Không đạt" (res = 'kd')
function stOptsHTML(code, kind, e) {
  const [n0, n1] = optLabels(code, kind), kd = ['sa', 'pda', 'km'].includes(kind);
  return `<option value="0" ${!e.done ? 'selected' : ''}>${n0}</option><option value="1" ${e.done && e.res !== 'kd' ? 'selected' : ''}>${n1}${kd ? ' – đạt' : ''}</option>${kd ? `<option value="2" ${e.done && e.res === 'kd' ? 'selected' : ''}>Không đạt</option>` : ''}`;
}
function optLabels(code, kind) {
  if (['sa', 'pda', 'km'].includes(kind)) return ['–', kind === 'sa' ? 'Đã siêu âm' : kind === 'pda' ? 'Đã PDA' : 'Đã khoan'];
  if (E.compMap.get(code)?.type !== 'girder') return ['Chưa thi công', 'Đã thi công'];
  return kind === 'cast' ? ['Chưa đúc', 'Đã đúc'] : ['Chưa lắp', 'Đã lắp'];
}
// Bộ chỉnh trạng thái 1 cấu kiện (dùng cho bảng bên mô hình và hộp thoại)
function editorHTML(c) {
  const p = PROG[c.code] || {}, k = CAST[c.code] || {};
  const st = stOf(c.code);
  const row = (kind, label, e) => `<div class="ed-row"><span class="ed-l">${label}</span>
    <select class="st-sel ${e.done ? 'is-done' : ''}" data-kind="${kind}" data-code="${c.code}" data-f="done">${stOptsHTML(c.code, kind, e)}</select>
    <input type="date" data-kind="${kind}" data-code="${c.code}" data-f="date" value="${e.date || ''}" title="Ngày thi công"></div>`;
  let h = `<div class="info-h"><div><div class="muted">${esc(CAT_NAME[c.cat])} · ${esc(locName(c.loc))}</div><h3>${esc(c.code)}</h3><div>${esc(c.name)}${c.info ? ' · ' + esc(c.info) : ''}</div></div></div>
    <div class="info-st">${chip(st, c.type === 'girder' ? (st === 'done' ? 'Đã lắp dầm' : st === 'cast' ? 'Đã đúc – nằm tại bãi' : 'Chưa đúc') : undefined)}
    ${(p.done && p.date > D) || (k.done && k.date > D) ? '<span class="small muted">(có ngày thi công sau ngày xem)</span>' : ''}</div>`;
  if (c.type === 'girder') h += row('cast', 'Đúc tại bãi', k) + row('prog', 'Lắp dầm', p);
  else h += row('prog', 'Trạng thái', p);
  if (c.type === 'pile') { const BR_ = S.bridges[S.active]; h += row('sa', 'Siêu âm', BR_.sa?.[c.code] || {}) + row('pda', 'PDA', BR_.pda?.[c.code] || {}) + row('km', 'Khoan mùn', BR_.km?.[c.code] || {}); }
  h += `<label class="ed-note">Ghi chú<input data-kind="prog" data-code="${c.code}" data-f="note" value="${esc(p.note || '')}" placeholder="(không bắt buộc)"></label>`;
  h += `<div class="quick">${c.type === 'girder'
    ? `<button class="btn ghost" data-act="qcast" data-code="${c.code}">🏗️ Đúc ngày ${fmtDate(D)}</button><button class="btn ok" data-act="qdone" data-code="${c.code}">✔ Lắp ngày ${fmtDate(D)}</button>`
    : `<button class="btn ok" data-act="qdone" data-code="${c.code}">✔ Đã thi công ngày ${fmtDate(D)}</button>`}
    <button class="btn ghost" data-act="qundo" data-code="${c.code}">↺ Chưa thi công</button></div>`;
  if (c.type === 'pile') {
    const sup = CF.supports.find(s => s.id === c.loc), ov = CF.pileOverrides[c.code] || {};
    h += `<details class="small"><summary>Kích thước cọc</summary><div class="pile-edit">
      <label>D (m)<input type="number" step="0.1" id="pvD" value="${esc(ov.d ?? sup.d)}"></label>
      <label>L dự kiến (m)<input type="number" step="0.1" id="pvL" value="${esc(ov.L ?? sup.L)}"></label>
      <button class="btn sm" data-act="pileSave" data-code="${c.code}">Lưu</button>
      ${ov.L != null || ov.d != null ? `<button class="btn sm ghost" data-act="pileReset" data-code="${c.code}">Về giá trị bảng</button>` : ''}</div>
      ${srcBadge(c.src)} Vị trí cọc trong bệ: ${srcBadge('minhhoa')}</details>`;
    const t = S.tests.find(t => t.bridge === S.active && t.pileCode && t.pileCode.toUpperCase() === c.code);
    if (t) h += `<div class="small">🔬 Cọc thí nghiệm ${esc(t.method)} – ${esc(t.docStatus)}${t.testDate ? ' – ' + fmtDate(t.testDate) : ''}</div>`;
  }
  return h;
}
function pileDots(code) {
  const B_ = S.bridges[S.active];
  const d = ['sa', 'pda', 'km'].filter(k => doneAt(B_[k]?.[code], D));
  return d.length ? `<span class="pdots">${d.map(k => `<i class="rg ${k}"></i>`).join('')}</span>` : '';
}
function renderSide() {
  renderLegend();
  const c = selected && E.compMap.get(selected);
  let html = c ? `<div class="card info">${editorHTML(c)}<button class="btn xs ghost close-x" data-act="deselect" title="Bỏ chọn">✕</button></div>`
    : '';
  const codes = focusCodes(focusVal);
  if (codes === 'yard') {
    html += `<div class="card"><h4>Bãi đúc dầm – ${E.yard.length} dầm đã đúc, chưa lắp</h4><div class="comp-grid">${E.yard.map(k => `<button class="comp ${k === selected ? 'sel' : ''}" data-act="pick" data-code="${k}" style="--c:${col('cast')}">${k}</button>`).join('') || '<span class="muted">Không có dầm nằm tại bãi.</span>'}</div></div>`;
  } else if (codes) {
    const order = { pile: 0, cap: 1, body: 2, capbeam: 3, girder: 4, deck: 5 };
    const group = comps.filter(c => codes.has(c.code)).sort((a, b) => order[a.type] - order[b.type] || a.code.localeCompare(b.code, 'vi', { numeric: true }));
    html += `<div class="card"><h4>${esc($('#focusSel').selectedOptions[0]?.textContent || '')} – ${group.filter(c => stOf(c.code) === 'done').length}/${group.length} đã thi công</h4><div class="comp-grid">` +
      group.map(c => `<button class="comp ${c.code === selected ? 'sel' : ''}" data-act="pick" data-code="${c.code}" style="--c:${c.type === 'pile' && stOf(c.code) === 'done' && pileDots(c.code) ? col('tested') : col(stOf(c.code))}" title="${esc(c.name)}">${esc(c.code.startsWith(c.loc + '-') ? c.code.slice(c.loc.length + 1) : c.code)}${c.type === 'pile' ? pileDots(c.code) : ''}</button>`).join('') + `</div>${dateTableHTML(group)}</div>`;
  } else {
    html += `<div class="card"><h4>Mức hoàn thành theo vị trí</h4>${locStripHTML()}</div>`;
  }
  $('#sidePanel').innerHTML = html;
}
// bảng ngày thi công của nhóm cấu kiện đang xem (cọc: thêm ngày có thể siêu âm + PDA)
function dateTableHTML(group) {
  const BR = S.bridges[S.active], dd = d => d ? fmtDate(d).replace(/\/(\d{2})(\d{2})$/, '/$2') : '';
  const piles = group.filter(c => c.type === 'pile'), others = group.filter(c => c.type !== 'pile');
  let h = '';
  if (piles.length) {
    const sups = [...new Set(piles.map(c => c.loc))].map(id => CF.supports.find(s => s.id === id)).filter(Boolean);
    const info = {};
    for (const s of sups) {
      const names = pileNames(s), dates = names.map(p => doneAt(BR.prog[p], D) ? (BR.prog[p].date || D) : null);
      const all = dates.every(Boolean), last = all ? dates.slice().sort().pop() : '';
      info[s.id] = { all, n: dates.filter(Boolean).length, t: names.length, saFrom: all ? addDays(last, CHECK_RULES.saDays) : '', pda: pdaSupportsOf(CF).has(s.id) ? pdaInfo(S.active, s.id) : null };
    }
    const hasPda = Object.values(info).some(x => x.pda);
    h += `<h5 class="dt-h">Ngày thi công & thí nghiệm cọc</h5><div class="tbl-wrap dt-wrap"><table class="grid compact dtab"><thead><tr><th>Cọc</th><th>Thi công</th><th>Siêu âm</th>${hasPda ? '<th>PDA</th>' : ''}</tr></thead><tbody>
    ${piles.map(c => {
      const I = info[c.loc], p = BR.prog[c.code], built = doneAt(p, D), sa = BR.sa?.[c.code], saOk = doneAt(sa, D);
      let saCell = '<span class="muted">–</span>';
      if (saOk) saCell = `<span class="ok">✓ ${dd(sa.date)}</span>`;
      else if (built && I.all) saCell = `<span class="${I.saFrom <= D ? (daysBetween(I.saFrom, D) > 0 ? 'late' : 'due') : ''}">từ ${dd(I.saFrom)}${I.saFrom < D ? ' ⚠' : ''}</span>`;
      else if (built) saCell = `<span class="muted">chờ đủ cọc ${I.n}/${I.t}</span>`;
      let pda = '';
      if (hasPda) {
        const x = I.pda;
        pda = !x || x.pile !== c.code ? '<td class="muted">–</td>'
          : `<td title="${esc(x.src)}"><span class="${x.status === 'late' ? 'late' : x.status === 'done' ? 'ok' : x.status === 'due' ? 'due' : ''}">${x.done ? '✓ ' + dd(x.testDate) : 'hạn ' + dd(x.due) + (x.status === 'late' ? ' ⚠' : '')}</span>${x.src.startsWith('mặc định') ? '<sup class="muted">*</sup>' : ''}</td>`;
      }
      return `<tr class="click ${c.code === selected ? 'hl' : ''}" data-act="pick" data-code="${c.code}"><td><b>${esc(c.code)}</b></td><td>${built ? dd(p.date) || '✓' : '<span class="muted">chưa</span>'}</td><td>${saCell}</td>${pda}</tr>`;
    }).join('')}</tbody></table></div>
    <p class="tiny muted">Siêu âm "từ" = ${CHECK_RULES.saDays} ngày sau khi hoàn thiện cọc cuối của ${sups.map(s => s.id).join(', ')}; ✓ = đã làm. ${hasPda ? `PDA: hạn ${CHECK_RULES.pdaDays} ngày từ cọc đầu tiên; * cọc PDA mặc định (cọc thi công đầu tiên).` : ''} ⚠ quá hạn.</p>`;
  }
  if (others.length) {
    const hasG = others.some(c => c.type === 'girder');
    h += `<h5 class="dt-h">Ngày thi công ${piles.length ? 'các hạng mục khác' : ''}</h5><div class="tbl-wrap dt-wrap"><table class="grid compact dtab"><thead><tr><th>Cấu kiện</th><th>${hasG ? 'Thi công / lắp' : 'Thi công'}</th>${hasG ? '<th>Đúc dầm</th>' : ''}</tr></thead><tbody>
    ${others.map(c => { const p = PROG[c.code], k = CAST[c.code]; return `<tr class="click ${c.code === selected ? 'hl' : ''}" data-act="pick" data-code="${c.code}"><td><b>${esc(c.code)}</b> <span class="tiny muted">${esc(CAT_NAME[c.cat])}</span></td><td>${doneAt(p, D) ? dd(p.date) || '✓' : '<span class="muted">chưa</span>'}</td>${hasG ? `<td>${c.type === 'girder' && k?.done ? dd(k.date) || '✓' : ''}</td>` : ''}</tr>`; }).join('')}</tbody></table></div>`;
  }
  return h;
}
function locStripHTML() {
  return `<div class="loc-strip">${allLocs().map(l => {
    const s = locStats(l);
    return `<button class="loc" data-act="focus" data-val="${l.startsWith('N') ? 'span' : 'loc'}:${l}" title="${esc(locName(l))}: ${s.done}/${s.total} cấu kiện đã thi công"><b>${l}</b><span class="lf"><i style="width:${s.p}%;background:${col('done')}"></i></span><small>${Math.round(s.p)}%</small></button>`;
  }).join('')}</div>`;
}
function quick(code, act) {
  if (!guard()) return;
  const c = E.compMap.get(code);
  if (act === 'qcast') setEntry('cast', code, { done: true, date: D });
  else if (act === 'qdone') setEntry('prog', code, { done: true, date: D });
  else { setEntry('prog', code, { done: false }); if (c.type === 'girder') setEntry('cast', code, { done: false }); }
  changed();
  toast(`${code}: ${act === 'qundo' ? 'chưa thi công' : act === 'qcast' ? 'đã đúc' : c.type === 'girder' ? 'đã lắp' : 'đã thi công'}${act !== 'qundo' ? ' ngày ' + fmtDate(D) : ''}`);
}

// ================================================================ BẢNG THEO DÕI
function tableRows() {
  const q = T.q.trim().toUpperCase();
  return comps.filter(c => {
    if (T.cat && c.cat !== T.cat) return false;
    if (T.loc && c.loc !== T.loc) return false;
    const s = stOf(c.code);
    if (T.st === 'needSA') { if (s !== 'done' || doneAt(S.bridges[S.active].sa?.[c.code], D)) return false; }
    else if (T.st === 'pdaLoc') { if (!pdaSupportsOf(CF).has(c.loc) || pdaInfo(S.active, c.loc).pile !== c.code) return false; }
    else if (T.st && s !== T.st) return false;
    if (q && !(c.code + ' ' + c.name).toUpperCase().includes(q)) return false;
    return true;
  });
}
function renderTable() {
  const st = stats();
  const rows = tableRows();
  const isG = T.cat === 'girder';
  const wrap = $('#tableArea .tbl-wrap'); const keep = wrap ? [wrap.scrollTop, wrap.scrollLeft] : null;
  const focusId = document.activeElement?.id;
  const locs = T.cat ? [...new Set(comps.filter(c => c.cat === T.cat).map(c => c.loc))] : allLocs();
  const isP = T.cat === 'pile', BR_ = S.bridges[S.active], pdaSup = pdaSupportsOf(CF);
  // cọc thử PDA: chỉ cọc đã chọn (hoặc mặc định cọc thi công đầu tiên) của mố/trụ có PDA
  const pdaPile = new Map([...pdaSup].map(sid => [sid, pdaInfo(S.active, sid)])), isPda = c => pdaPile.get(c.loc)?.pile === c.code;
  const stOpts = isG ? [['', 'Mọi trạng thái'], ['none', 'Chưa đúc'], ['cast', 'Đã đúc – tại bãi'], ['done', 'Đã lắp']]
    : [['', 'Mọi trạng thái'], ['done', 'Đã thi công'], ['none', 'Chưa thi công'], ...(isP ? [['needSA', 'Đã thi công – chưa siêu âm'], ['pdaLoc', 'Cọc thử PDA']] : [])];
  const sel = (code, kind, e) => `<select class="st-sel ${e.done ? 'is-done' : ''} ${e.res === 'kd' ? 'is-kd' : ''}" data-kind="${kind}" data-code="${code}" data-f="done">${stOptsHTML(code, kind, e)}</select>`;
  const dt = (code, kind, e) => `<input type="date" data-kind="${kind}" data-code="${code}" data-f="date" value="${e.date || ''}">`;
  const allSel = rows.length && rows.every(c => T.sel.has(c.code));
  $('#tableArea').innerHTML = `
  <div class="pills">${[['', 'Tất cả', comps.length, comps.filter(c => stOf(c.code) === 'done').length], ...CATS.map(c => [c.key, c.name, st.by[c.key].total, st.by[c.key].done])]
    .map(([k, n, t, d]) => `<button class="pill ${T.cat === k ? 'on' : ''}" data-act="cat" data-k="${k}">${esc(n)} <small>${d}/${t}</small></button>`).join('')}</div>
  <div class="filters">
    <input type="search" id="fQ" placeholder="🔍 Tìm mã (VD: C15, T1-T-TD1, N1-T-D3)…" value="${esc(T.q)}">
    <select id="fLoc"><option value="">Mọi vị trí</option>${locs.map(l => `<option value="${l}" ${l === T.loc ? 'selected' : ''}>${esc(locName(l))}</option>`).join('')}</select>
    <select id="fSt">${stOpts.map(([k, n]) => `<option value="${k}" ${k === T.st ? 'selected' : ''}>${n}</option>`).join('')}</select>
    <button class="btn ghost sm" data-act="clearF">Xóa lọc</button>
    <span class="seg"><button class="btn sm ${T.view !== 'grid' ? '' : 'ghost'}" data-act="tview" data-k="list">☰ Danh sách</button><button class="btn sm ${T.view === 'grid' ? '' : 'ghost'}" data-act="tview" data-k="grid" title="Bảng lưới mố/trụ × hạng mục – nhập nhanh theo nhóm">▦ Lưới mố/trụ</button></span>
    <span class="grow"></span>
    <button class="btn ghost sm" data-act="xlsx">⬇ Excel</button><button class="btn ghost sm" data-act="csv">⬇ CSV</button>
  </div>
  <div class="bulk">
    <b>${T.sel.size}</b>&nbsp;dòng đã chọn · Ngày thi công <input type="date" id="bulkDate" value="${T.bulkDate || D}">
    ${isG ? `<button class="btn sm ghost" data-act="bulk" data-k="cast">🏗️ Đã đúc</button><button class="btn sm ok" data-act="bulk" data-k="erect">✔ Đã lắp</button>`
      : `<button class="btn sm ok" data-act="bulk" data-k="done">✔ Đã thi công</button>`}
    ${isP ? `<button class="btn sm ghost blue" data-act="bulk" data-k="sa">🔊 Đã siêu âm</button><button class="btn sm ghost blue" data-act="bulk" data-k="pda">PDA</button><button class="btn sm ghost blue" data-act="bulk" data-k="km">Khoan mùn</button>` : ''}
    <button class="btn sm ghost" data-act="bulk" data-k="undo">↺ Chưa thi công</button>
    <button class="btn sm ghost" data-act="xlPaste" title="Dán bảng từ Excel hoặc chọn file Excel/CSV – xem trước rồi mới ghi">📋 Dán / nhập Excel</button>
    <span class="muted small">${T.view === 'grid' ? 'Ngày ở ô trên dùng cho các ô lưới được bấm.' : 'Chọn nhiều dòng bằng ô ☐ (giữ <b>Shift</b> để chọn cả dãy) để ghi nhận cùng lúc.'}</span>
  </div>
  ${logicBoxHTML()}
  ${T.view === 'grid' ? gridHTML() : `<div class="tbl-wrap"><table class="grid track">
    <thead><tr><th class="c"><input type="checkbox" data-act="selAll" ${allSel ? 'checked' : ''} title="Chọn tất cả dòng đang lọc"></th><th class="r">STT</th><th>Mã</th>${T.cat ? '' : '<th>Hạng mục</th>'}<th>Vị trí</th>
      ${isG ? '<th>Đúc tại bãi</th><th>Ngày đúc</th><th>Lắp dầm</th><th>Ngày lắp</th><th>Vị trí dầm</th>' : '<th>Trạng thái</th><th>Ngày thi công</th>'}
      ${isP ? '<th class="thk">Siêu âm cọc</th><th class="thk">Ngày siêu âm</th><th class="thk">PDA cọc</th><th class="thk">Ngày PDA</th><th class="thk">Khoan mùn</th><th class="thk">Ngày khoan mùn</th>' : ''}<th>Ghi chú</th></tr></thead>
    <tbody>${rows.map((c, i) => {
      const p = PROG[c.code] || {}, k = CAST[c.code] || {};
      const s = stOf(c.code), g = c.type === 'girder';
      const tail = g ? `<td>${sel(c.code, 'cast', k)}</td><td>${dt(c.code, 'cast', k)}</td><td>${sel(c.code, 'prog', p)}</td><td>${dt(c.code, 'prog', p)}</td>
          <td>${chip(s, s === 'done' ? 'Đã lắp' : s === 'cast' ? 'Tại bãi' : 'Chưa đúc')}</td>`
        : `<td>${sel(c.code, 'prog', p)}</td><td>${dt(c.code, 'prog', p)}</td>` + (c.type === 'pile' && isP ? ['sa', 'pda', 'km'].map(kd => { const e = BR_[kd]?.[c.code] || {}; if (kd === 'pda' && !isPda(c) && !e.done) return '<td class="tk muted c">–</td><td class="tk"></td>'; return `<td class="tk">${sel(c.code, kd, e).replace('st-sel', 'st-sel mini' + (kd === 'pda' && isPda(c) ? ' pdaloc' : ''))}</td><td class="tk">${dt(c.code, kd, e)}</td>`; }).join('') : '');
      return `<tr class="${s === 'done' ? 'r-done' : s === 'cast' ? 'r-cast' : ''} ${c.code === selected ? 'hl' : ''}">
        <td class="c"><input type="checkbox" data-sel="${c.code}" ${T.sel.has(c.code) ? 'checked' : ''}></td><td class="r muted">${i + 1}</td>
        <td class="code"><span class="sw" style="background:${col(s)}"></span><a href="#" data-act="show" data-code="${c.code}" title="Xem trên mô hình">${c.code}</a>${ONLINE ? ` <a href="#" class="hist" data-act="hist" data-code="${c.code}" title="Lịch sử chỉnh sửa">🕘</a>` : ''}</td>
        ${T.cat ? '' : `<td>${esc(CAT_NAME[c.cat])}</td>`}<td>${c.loc}${isP && isPda(c) ? ` <span class="tagpda" title="Cọc thử PDA – ${esc(pdaPile.get(c.loc).src)}">PDA</span>` : ''}</td>
        ${tail}<td><input class="note" data-kind="prog" data-code="${c.code}" data-f="note" value="${esc(p.note || '')}"></td></tr>`;
    }).join('') || `<tr><td colspan="12" class="muted center">Không có cấu kiện phù hợp.</td></tr>`}</tbody></table></div>`}
  <div class="small muted">${rows.length} cấu kiện · Chọn "Đã thi công" mà chưa nhập ngày thì ngày thi công lấy theo ô <b>Xem đến ngày</b> (${fmtDate(D)}). Màu trên mô hình tính theo ngày thi công ≤ ngày xem.</div>`;
  $('#tab-table .split').classList.toggle('wide', isP);   // bảng cọc nhiều cột → ẩn khung 3D nhỏ
  const w2 = $('#tableArea .tbl-wrap'); if (keep) { w2.scrollTop = keep[0]; w2.scrollLeft = keep[1]; }
  if (focusId === 'fQ') { const i = $('#fQ'); i.focus(); i.setSelectionRange(i.value.length, i.value.length); }
}
function bulk(kind) {
  if (!guard()) return;
  const date = $('#bulkDate').value || D;
  T.bulkDate = date;
  const codes = [...T.sel];
  if (!codes.length) { toast('Hãy tích chọn ít nhất 1 dòng (ô ☐ đầu dòng)'); return; }
  if (kind === 'undo' && !confirm(`Đặt ${codes.length} cấu kiện về "Chưa thi công"?`)) return;
  for (const code of codes) {
    if (['sa', 'pda', 'km'].includes(kind)) setEntry(kind, code, { done: true, date }, true);
    else if (kind === 'cast') setEntry('cast', code, { done: true, date }, true);
    else if (kind === 'erect' || kind === 'done') setEntry('prog', code, { done: true, date }, true);
    else { setEntry('prog', code, { done: false }, true); if (E.compMap.get(code)?.type === 'girder') setEntry('cast', code, { done: false }, true); if (E.compMap.get(code)?.type === 'pile' && T.cat === 'pile') for (const kd of ['sa', 'pda', 'km']) setEntry(kd, code, { done: false }, true); }
  }
  T.sel.clear();
  changed();
  toast(`Đã cập nhật ${codes.length} cấu kiện`);
  if (kind !== 'undo') setTimeout(() => logicToast(codes), 1600);
}

// ================================================================ NHẬP LIỆU NÂNG CAO (v5.18): hoàn tác · kiểm tra logic · lưới mố/trụ · lịch sử
// ---- hoàn tác: so sánh số liệu tiến độ trước / sau mỗi lần lưu → lưu phần khác biệt (tối đa 20 lần)
const UNDO = { stack: [], snap: null };
function progOf(id) { const b = S.bridges[id], r = {}; if (b) for (const kd of KINDS) r[kd] = clone(b[kd] || {}); return r; }
function progSnap() { const o = {}; for (const id of ALLIDS()) if (S.bridges[id]) o[id] = progOf(id); return o; }
function undoTrack() {
  if (!S?.bridges || !ALLIDS().length) return;
  if (!UNDO.snap) { UNDO.snap = progSnap(); return; }
  const cur = progSnap(), ch = [];
  for (const id in cur) for (const kd of KINDS) {
    const A = UNDO.snap[id]?.[kd] || {}, B = cur[id][kd] || {};
    if (JSON.stringify(A) === JSON.stringify(B)) continue;
    for (const k of new Set([...Object.keys(A), ...Object.keys(B)])) if (JSON.stringify(A[k]) !== JSON.stringify(B[k])) ch.push({ id, kd, k, before: A[k] });
  }
  UNDO.snap = cur;
  if (!ch.length) return;
  UNDO.stack.push({ ch, at: Date.now() }); if (UNDO.stack.length > 20) UNDO.stack.shift();
  undoBtn();
}
function undoBtn() { const b = $('#btnUndo'); if (!b) return; b.disabled = !UNDO.stack.length; b.textContent = UNDO.stack.length ? `↶ Hoàn tác (${UNDO.stack.length})` : '↶ Hoàn tác'; }
function undoLast() {
  const u = UNDO.stack[UNDO.stack.length - 1]; if (!u) { toast('Không còn thao tác để hoàn tác.'); return; }
  const ids = [...new Set(u.ch.map(c => c.id))];
  if (ONLINE && ids.some(id => !canEdit(id))) { toast('Bạn không có quyền sửa hạng mục này.'); return; }
  UNDO.stack.pop();
  for (const c of u.ch) { const st = (S.bridges[c.id][c.kd] ||= {}); if (c.before === undefined) delete st[c.k]; else st[c.k] = clone(c.before); }
  const b = S.bridges[S.active]; PROG = b.prog; CAST = b.cast || (b.cast = {});
  UNDO.snap = progSnap();
  recompute(); persist(); undoBtn();
  toast(`Đã hoàn tác ${u.ch.length} thay đổi – ${ids.map(id => S.bridges[id]?.config.name || id).join(', ')}`, 3500);
}
// ---- kiểm tra logic số liệu cầu (chỉ cảnh báo, không chặn)
const LG_KIND = { prog: 'thi công', cast: 'đúc dầm', sa: 'siêu âm', pda: 'PDA', km: 'khoan mùn' };
function logicIssues(id = S.active) {
  const b = S.bridges[id], cfg = b?.config; if (!cfg?.supports) return [];
  const cs = modelOf(id).comps, P_ = b.prog || {}, today = todayISO(), out = [], seen = new Set();
  const dn = c => !!P_[c]?.done, dt = c => P_[c]?.date || '';
  const by = new Map(); for (const c of cs) { const k = c.type + '|' + c.loc; if (!by.has(k)) by.set(k, []); by.get(k).push(c); }
  const grp = (t, loc) => by.get(t + '|' + loc) || [];
  const add = (code, text) => { const k = code + text; if (!seen.has(k)) { seen.add(k); out.push({ code, text }); } };
  for (const kd of Object.keys(LG_KIND)) for (const [code, e] of Object.entries(b[kd] || {})) if (e?.date && e.date > today) add(code, `${code}: ngày ${LG_KIND[kd]} ${fmtDate(e.date)} ở tương lai`);
  const supOf = loc => cfg.supports.find(s => s.id === loc);
  for (const c of cs) {
    if (!dn(c.code)) continue; const d = dt(c.code);
    const need = (list, nm) => {
      if (!list.length) return;
      const miss = list.filter(x => !dn(x.code));
      if (miss.length) { add(c.code, `${c.code}: đã thi công nhưng ${nm} còn ${miss.length} cấu kiện chưa thi công (${miss.slice(0, 3).map(x => x.code).join(', ')}${miss.length > 3 ? '…' : ''})`); return; }
      const late = d ? list.filter(x => dt(x.code) > d) : [];
      if (late.length) add(c.code, `${c.code} (${fmtDate(d)}) ghi sớm hơn ${nm}: ${late[0].code} (${fmtDate(dt(late[0].code))})`);
    };
    if (c.type === 'cap') need(grp('pile', c.loc), 'cọc của mố/trụ');
    else if (c.type === 'body') { const k = +(c.code.match(/TD(\d+)$/)?.[1] || 1); need(k > 1 ? grp('body', c.loc).filter(x => x.code === `${c.loc}-TD${k - 1}`) : grp('cap', c.loc), k > 1 ? `đốt ${k - 1}` : 'bệ'); }
    else if (c.type === 'capbeam') { const k = +(c.code.match(/XM(\d+)$/)?.[1] || 1); need(k > 1 ? grp('capbeam', c.loc).filter(x => x.code === `${c.loc}-XM${k - 1}`) : grp('body', c.loc), k > 1 ? `xà mũ phần ${k - 1}` : 'thân'); }
    else if (c.type === 'girder') {
      const sp = cfg.spans.find(x => x.id === c.loc); if (!sp) continue;
      need(cs.filter(x => x.type === 'capbeam' && [sp.from, sp.to].includes(supOf(x.loc)?.base || x.loc) && (!c.side || !supOf(x.loc)?.side || supOf(x.loc).side === c.side)), 'xà mũ hai đầu nhịp');
      if (!b.cast?.[c.code]?.done) add(c.code, `${c.code}: đã lắp nhưng chưa ghi nhận đúc dầm`);
      else if (b.cast[c.code].date && d && b.cast[c.code].date > d) add(c.code, `${c.code}: ngày lắp ${fmtDate(d)} trước ngày đúc ${fmtDate(b.cast[c.code].date)}`);
    }
    else if (c.type === 'deck') need(grp('girder', c.loc).filter(x => !c.side || x.side === c.side), 'dầm của nhịp');
  }
  for (const kd of ['sa', 'pda', 'km']) for (const [code, e] of Object.entries(b[kd] || {})) {
    if (!e?.done) continue;
    if (!dn(code)) add(code, `${code}: có ${LG_KIND[kd]} nhưng cọc chưa ghi nhận thi công`);
    else if (e.date && dt(code) && e.date < dt(code)) add(code, `${code}: ngày ${LG_KIND[kd]} ${fmtDate(e.date)} trước ngày thi công cọc ${fmtDate(dt(code))}`);
  }
  return out;
}
function logicToast(codes) {
  if (LIN() || TUNP()) return;
  const set = new Set(codes), L = logicIssues().filter(x => set.has(x.code));
  if (L.length) toast('⚠ ' + (L.length === 1 ? L[0].text : `${L.length} điểm cần kiểm tra: ${L[0].text}…`), 6000);
}
function logicBoxHTML() {
  const L = logicIssues(); if (!L.length) return '';
  return `<details class="lg-box"><summary>⚠ <b>${L.length}</b> điểm cần kiểm tra số liệu (trình tự, ngày tháng) – bấm để xem</summary><ul>${L.slice(0, 60).map(x => `<li><a href="#" data-act="show" data-code="${esc(x.code)}">${esc(x.text)}</a></li>`).join('')}${L.length > 60 ? `<li class="muted">… và ${L.length - 60} điểm khác</li>` : ''}</ul></details>`;
}
// ---- lưới mố/trụ × hạng mục: bấm ô = ghi cả nhóm cấu kiện cùng ngày
function gridHTML() {
  const sups = sortedSupports(CF), segN = Math.max(1, ...sups.map(s => comps.filter(c => c.type === 'body' && c.loc === s.id).length)), xmN = Math.max(0, ...sups.map(s => comps.filter(c => c.type === 'capbeam' && c.loc === s.id).length));
  const cell = (list, kind = 'prog', lab = '') => {
    if (!list.length) return '<td class="gc na">–</td>';
    const st = kind === 'cast' ? CAST : PROG, d = list.filter(c => st[c.code]?.done).length, n = list.length;
    const cls = d === n ? 'full' : d ? 'part' : 'zero';
    const last = list.map(c => st[c.code]?.date || '').sort().pop();
    return `<td class="gc ${cls}" data-act="gcell" data-kind="${kind}" data-codes="${list.map(c => c.code).join(',')}" title="${esc(list.map(c => c.code + (st[c.code]?.done ? ' ✔ ' + fmtDate(st[c.code].date) : '')).join('\n'))}">${lab || (n > 1 ? `${d}/${n}` : d ? '✔' : '○')}${d === n && last ? `<small>${fmtDate(last).slice(0, 5)}</small>` : ''}</td>`;
  };
  const by = (t, loc) => comps.filter(c => c.type === t && c.loc === loc);
  const sh = `<thead><tr><th>Mố/trụ</th><th>Cọc</th><th>Bệ</th>${Array.from({ length: segN }, (_, i) => `<th>Thân đốt ${i + 1}</th>`).join('')}${Array.from({ length: xmN }, (_, i) => `<th>Xà mũ ${i + 1}</th>`).join('')}</tr></thead>`;
  const sb = sups.map(s => { const bd = by('body', s.id), xm = by('capbeam', s.id);
    return `<tr><th>${esc(s.id)}</th>${cell(by('pile', s.id))}${cell(by('cap', s.id))}${Array.from({ length: segN }, (_, i) => cell(bd.filter(c => c.code === `${s.id}-TD${i + 1}`))).join('')}${Array.from({ length: xmN }, (_, i) => cell(xm.filter(c => c.code === `${s.id}-XM${i + 1}`))).join('')}</tr>`; }).join('');
  const spans = [...new Set(comps.filter(c => c.type === 'girder' || c.type === 'deck').map(c => c.loc))];
  const pb = spans.map(sp => `<tr><th>${esc(sp)}</th>${cell(by('girder', sp), 'cast')}${cell(by('girder', sp))}${cell(by('deck', sp))}</tr>`).join('');
  return `<div class="grid-note small muted">Bấm 1 ô để ghi <b>toàn bộ</b> cấu kiện trong ô là đã thi công theo ngày ở thanh trên (ô đã đủ → hỏi đặt lại "chưa thi công"). Sửa riêng từng cấu kiện (ngoại lệ) ở chế độ <b>Danh sách</b>. Rê chuột lên ô để xem chi tiết.</div>
    <div class="tbl-wrap"><table class="grid gq">${sh}<tbody>${sb}</tbody></table></div>
    ${pb ? `<div class="tbl-wrap"><table class="grid gq"><thead><tr><th>Nhịp</th><th>Dầm đã đúc</th><th>Dầm đã lắp</th><th>Bản mặt cầu</th></tr></thead><tbody>${pb}</tbody></table></div>` : ''}`;
}
function gridCell(el) {
  if (!guard()) return;
  const kind = el.dataset.kind, codes = el.dataset.codes.split(','), st = kind === 'cast' ? CAST : PROG, all = codes.every(c => st[c]?.done);
  const date = $('#bulkDate')?.value || T.bulkDate || D;
  if (all) { if (!confirm(`Đặt ${codes.length} cấu kiện (${codes[0]}${codes.length > 1 ? '…' : ''}) về "${kind === 'cast' ? 'chưa đúc' : 'chưa thi công'}"?`)) return; for (const c of codes) setEntry(kind, c, { done: false }, true); }
  else for (const c of codes) if (!st[c]?.done) setEntry(kind, c, { done: true, date }, true);
  changed(); logicToast(codes);
  toast(all ? `Đã đặt lại ${codes.length} cấu kiện` : `Đã ghi ${codes.filter(c => st[c]?.done).length} cấu kiện – ngày ${fmtDate(date)}`);
}
// ---- lịch sử chỉnh sửa 1 cấu kiện (từ nhật ký trên máy chủ)
async function showHistory(code) {
  const dlg = $('#dlgHelp');
  dlg.innerHTML = `<div class="dlg-h"><h3>🕘 Lịch sử – ${esc(code)} (${esc(CF.name)})</h3><button class="btn ghost sm" data-close>✕</button></div><div class="imp-prev" id="histBody">Đang tải…</div>`;
  dlg.querySelector('[data-close]').onclick = () => dlg.close(); dlg.showModal();
  try {
    const L = (await CLOUD.queryCol(P.logs(), 'code', code)).filter(l => l.bridge === S.active);
    const ms = t => t?.toMillis ? t.toMillis() : t?.toDate ? +t.toDate() : +new Date(t || 0);
    L.sort((a, b) => ms(b.t) - ms(a.t));
    $('#histBody').innerHTML = L.length ? `<table class="grid compact"><thead><tr><th>Thời gian</th><th>Người nhập</th><th>Hạng mục</th><th>Trước</th><th>Sau</th></tr></thead><tbody>${L.map(l => `<tr><td class="nowrap">${new Date(ms(l.t)).toLocaleString('vi-VN')}</td><td>${esc(l.name || l.email)}</td><td>${esc(KIND_LABEL[l.kind] || l.kind)}</td><td class="muted">${esc(l.before)}</td><td><b>${esc(l.after)}</b></td></tr>`).join('')}</tbody></table>` : '<p class="muted">Chưa có lần chỉnh sửa nào được ghi nhật ký.</p>';
  } catch (e) { $('#histBody').textContent = 'Không đọc được nhật ký: ' + (AUTH_ERR[e.code] || e.message); }
}

// ================================================================ DÁN / NHẬP TIẾN ĐỘ TỪ EXCEL (v5.19)
// Nhận đúng cột của file "⬇ Excel" xuất từ ứng dụng; cột nhận theo tiêu đề: Mã · Ngày thi công / lắp dầm · Ngày đúc · Ngày siêu âm · Ngày PDA · Ngày khoan mùn · Ghi chú
const XL_COLS = [['sa', /siêu âm|sieu am|\bsa\b/i], ['pda', /pda/i], ['km', /khoan mùn|khoan mun/i], ['cast', /đúc|duc dam/i], ['note', /ghi chú|ghi chu|note/i], ['prog', /thi công|thi cong|lắp|lap dam|hoàn thành|ngày/i]];
function xlDate(v) {
  if (v === '' || v == null) return { skip: true };
  if (typeof v === 'number') { if (v > 20000 && v < 80000) return { date: new Date(Math.round((v - 25569) * 864e5)).toISOString().slice(0, 10) }; if (v === 1) return { date: '' }; if (v === 0) return { off: true }; return { err: 'số không phải ngày' }; }
  const t = String(v).trim(), kd = /không đạt|khong dat|(^|[\s(,;\-–])k[đd](?=$|[\s),;.])/i.test(t);
  if (!t) return { skip: true };
  let m = t.match(/(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{2,4})/);
  if (m) { const y = m[3].length === 2 ? '20' + m[3] : m[3], d = `${y}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`; return isNaN(Date.parse(d)) || +m[2] > 12 || +m[1] > 31 ? { err: `ngày "${t}" sai` } : { date: d, kd }; }
  if ((m = t.match(/(\d{4})-(\d{1,2})-(\d{1,2})/))) return { date: `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`, kd };
  if (/^(chưa|chua|-|–|0|không|khong)$/i.test(t)) return { off: true };
  if (/^(x|✔|✓|đã|da|có|co|1|ok|đạt|dat)\b/i.test(t) || kd) return { date: '', kd };
  return { err: `không hiểu "${t}"` };
}
function xlParse(rows) {
  rows = rows.filter(r => r && r.some(x => String(x ?? '').trim() !== ''));
  let hi = rows.slice(0, 12).findIndex(r => r.some(x => /^\s*mã|^\s*ma\b|code/i.test(String(x))));
  let map = {};
  if (hi >= 0) rows[hi].forEach((h, j) => { const hs = String(h); if (/^\s*mã|^\s*ma\b|code/i.test(hs) && map.code == null) { map.code = j; return; } if (/trạng thái|trang thai|stt|tên|vị trí|hạng mục|thông tin/i.test(hs)) return; for (const [k, re] of XL_COLS) if (re.test(hs) && map[k] == null) { map[k] = j; break; } });
  else { hi = -1; map = { code: 0, prog: 1 }; }
  if (map.code == null) return { err: 'Không tìm thấy cột "Mã" trong dữ liệu.' };
  const kinds = Object.keys(map).filter(k => k !== 'code');
  if (!kinds.length) return { err: 'Không tìm thấy cột ngày (thi công, đúc, siêu âm, PDA, khoan mùn) hoặc ghi chú.' };
  const B = S.bridges[S.active], changes = [], errs = []; let nRow = 0;
  for (const r of rows.slice(hi + 1)) {
    const code = String(r[map.code] ?? '').trim().toUpperCase(); if (!code) continue;
    const c = E.compMap.get(code); nRow++;
    if (!c) { errs.push(`${code}: không có trong ${CF.name}`); continue; }
    for (const k of kinds) {
      const v = r[map[k]];
      if (k === 'note') { const nv = String(v ?? '').trim(); if (nv && nv !== (PROG[code]?.note || '')) changes.push({ code, kind: 'prog', patch: { note: nv }, before: PROG[code]?.note || '', after: nv, label: 'Ghi chú' }); continue; }
      if (['sa', 'pda', 'km'].includes(k) && c.type !== 'pile') continue;
      if (k === 'cast' && c.type !== 'girder') continue;
      const x = xlDate(v); if (x.skip) continue;
      if (x.err) { errs.push(`${code} – ${KIND_LABEL[k] || k}: ${x.err}`); continue; }
      const cur = (k === 'cast' ? CAST : k === 'prog' ? PROG : B[k] || {})[code] || {};
      let patch;
      if (x.off) { if (!cur.done) continue; patch = { done: false }; }
      else { patch = { done: true, date: x.date || cur.date || D, res: x.kd ? 'kd' : '' }; if (cur.done && cur.date === patch.date && (cur.res || '') === patch.res) continue; }
      changes.push({ code, kind: k, patch, before: entryTxt(cur), after: patch.done ? 'Đã ' + fmtDate(patch.date) + (patch.res ? ' – KHÔNG ĐẠT' : '') : 'Chưa', label: KIND_LABEL[k] || k });
    }
  }
  return { changes, errs, nRow, cols: kinds.map(k => k === 'note' ? 'Ghi chú' : KIND_LABEL[k] || k) };
}
function xlDialog() {
  if (!guard()) return;
  const dlg = $('#dlgHelp');
  dlg.innerHTML = `<div class="dlg-h"><h3>📋 Dán / nhập tiến độ từ Excel – ${esc(CF.name)}</h3><button class="btn ghost sm" data-close>✕</button></div><div class="imp-prev">
    <p class="small">Cách 1: trong Excel bôi đen bảng (có dòng tiêu đề) → Ctrl+C → dán vào ô dưới. Cách 2: chọn file Excel / CSV. Cột được nhận theo tiêu đề: <b>Mã</b> (bắt buộc), <b>Ngày thi công / lắp dầm</b>, <b>Ngày đúc dầm</b>, <b>Ngày siêu âm</b>, <b>Ngày PDA</b>, <b>Ngày khoan mùn</b>, <b>Ghi chú</b>. Ô trống = giữ nguyên; "x" = đã thi công (ngày theo ô Xem đến ngày); "chưa" = đặt lại chưa thi công; ghi "không đạt" / "KĐ" cạnh ngày thí nghiệm để đánh dấu không đạt. Không có tiêu đề → cột 1 = Mã, cột 2 = Ngày thi công.</p>
    <textarea id="xlText" rows="8" class="mono" placeholder="Mã&#9;Ngày thi công&#9;Ngày siêu âm&#10;C1&#9;12/11/2026&#9;18/11/2026&#10;C2&#9;13/11/2026&#9;"></textarea>
    <div class="btns"><button class="btn" id="xlPrev">Xem trước</button><button class="btn ghost" id="xlFile">📂 Chọn file Excel / CSV…</button><button class="btn ghost" id="xlTpl">⬇ File mẫu (danh sách cấu kiện ${esc(CF.name)})</button></div>
    <div id="xlOut"></div></div>`;
  dlg.querySelector('[data-close]').onclick = () => dlg.close();
  const show = res => {
    const o = $('#xlOut');
    if (res.err) { o.innerHTML = `<div class="imp-err">${esc(res.err)}</div>`; return; }
    const { changes, errs } = res;
    o.innerHTML = `<p><b>${res.nRow}</b> dòng · cột nhận được: ${esc(res.cols.join(', '))} · <b>${changes.length}</b> thay đổi${errs.length ? ` · <span class="late">${errs.length} lỗi</span>` : ''}</p>
      ${errs.length ? `<div class="imp-err"><b>Dòng lỗi (bỏ qua):</b><ul>${errs.slice(0, 40).map(e => `<li>${esc(e)}</li>`).join('')}${errs.length > 40 ? `<li>… và ${errs.length - 40} lỗi khác</li>` : ''}</ul></div>` : ''}
      ${changes.length ? `<div class="tbl-wrap" style="max-height:320px"><table class="grid compact"><thead><tr><th>Mã</th><th>Hạng mục</th><th>Hiện tại</th><th>Sau khi nhập</th></tr></thead><tbody>${changes.slice(0, 400).map(c => `<tr><td class="code">${esc(c.code)}</td><td>${esc(c.label)}</td><td class="muted">${esc(c.before)}</td><td><b>${esc(c.after)}</b></td></tr>`).join('')}</tbody></table></div>
      <div class="btns"><button class="btn ok" id="xlGo">✔ Áp dụng ${changes.length} thay đổi</button><span class="small muted">Áp dụng xong vẫn bấm được ↶ Hoàn tác.</span></div>` : '<p class="muted">Không có thay đổi nào so với số liệu hiện tại.</p>'}`;
    const go = $('#xlGo'); if (go) go.onclick = () => {
      if (!guard()) return;
      for (const c of changes) setEntry(c.kind, c.code, c.patch, true);
      dlg.close(); changed(); toast(`Đã nhập ${changes.length} thay đổi từ Excel`, 4000);
      setTimeout(() => logicToast([...new Set(changes.map(c => c.code))]), 1500);
    };
  };
  $('#xlPrev').onclick = () => { const t = $('#xlText').value; if (!t.trim()) { toast('Dán dữ liệu vào ô trước.'); return; } show(xlParse(t.replace(/\r/g, '').split('\n').map(l => l.split('\t')))); };
  $('#xlTpl').onclick = () => download(`mau-nhap-tien-do_${S.active}.xlsx`, toXLSX([{ name: sheetName(CF.name), rows: trackRows(comps, E.st, PROG, CAST), widths: [6, 16, 8, 12, 40, 18, 20, 16, 14, 12, 12, 12, 30] }]));
  $('#xlFile').onclick = () => {
    const inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.xlsx,.csv,.txt';
    inp.onchange = async () => {
      const f = inp.files[0]; if (!f) return;
      try {
        if (/\.xlsx$/i.test(f.name)) {
          const wb = await readXLSX(f);
          // chọn sheet có nhiều mã cấu kiện của cầu đang chọn nhất
          const best = Object.entries(wb).map(([n, rows]) => [n, rows, rows.reduce((a, r) => a + ((r || []).some(x => E.compMap.has(String(x ?? '').trim().toUpperCase())) ? 1 : 0), 0)]).sort((a, b) => b[2] - a[2])[0];
          if (!best || !best[2]) { show({ err: `File không có mã cấu kiện nào của ${CF.name}.` }); return; }
          toast(`Đọc sheet "${best[0]}"`); show(xlParse(best[1]));
        } else {
          const t = await f.text(), d = t.includes('\t') ? '\t' : (t.split('\n')[0].split(';').length > t.split('\n')[0].split(',').length ? ';' : ',');
          show(xlParse(t.replace(/^﻿/, '').replace(/\r/g, '').split('\n').map(l => l.split(d).map(x => x.replace(/^"|"$/g, '')))));
        }
      } catch (e) { show({ err: 'Không đọc được file: ' + e.message }); }
    };
    inp.click();
  };
  dlg.showModal();
}

// ================================================================ BÃI ĐÚC DẦM
function renderYard() {
  const st = stats(), g = st.by.girder;
  const yardList = E.yard.map(code => ({ code, date: CAST[code]?.date || '' })).sort((a, b) => (a.date || '').localeCompare(b.date || ''));
  $('#tab-yard').innerHTML = `
  <div class="kpis">
    <div class="kpi"><div class="k-l">Tổng số dầm</div><div class="k-v">${g.total}</div><div class="k-s">${girderTotalText(CF)}</div></div>
    <div class="kpi"><div class="k-l">Đã đúc (lũy kế)</div><div class="k-v">${st.cast}<small>/${g.total}</small></div>${bar(pct(st.cast, g.total), col('cast'))}</div>
    <div class="kpi"><div class="k-l">Đang nằm tại bãi (chưa lắp)</div><div class="k-v" style="color:${col('cast')}">${st.yard}</div><div class="k-s">chưa hiển thị trên cầu</div></div>
    <div class="kpi"><div class="k-l">Đã lắp lên cầu</div><div class="k-v" style="color:${col('done')}">${g.done}<small>/${g.total}</small></div>${bar(pct(g.done, g.total))}</div>
    <div class="kpi"><div class="k-l">Chưa đúc</div><div class="k-v">${g.total - st.cast}</div><div class="k-s">phiến dầm</div></div>
  </div>
  <div class="ov-grid">
  <div class="card"><h3>Sơ đồ dầm theo nhịp <span class="muted small">(chạm vào ô để ghi nhận đúc / lắp)</span></h3>
    <div class="legend-row"><span><i style="background:${col('none')}"></i>Chưa đúc</span><span><i style="background:${col('cast')}"></i>Đã đúc – tại bãi</span><span><i style="background:${col('done')}"></i>Đã lắp</span></div>
    <div class="yard-grid">${CF.spans.map(sp => {
      const gs = comps.filter(c => c.loc === sp.id && c.type === 'girder');
      const dn = gs.filter(c => stOf(c.code) !== 'none').length, er = gs.filter(c => stOf(c.code) === 'done').length;
      return `<div class="yg-row"><span class="yg-l"><b>${sp.id}</b> <small class="muted">${sp.from}–${sp.to}</small></span>
        <span class="yg-cells">${gs.map(c => { const s = stOf(c.code); return `<button class="gcell" data-act="gedit" data-code="${c.code}" style="--c:${col(s)}" title="${c.code}: ${s === 'done' ? 'đã lắp ' + fmtDate(PROG[c.code]?.date) : s === 'cast' ? 'đã đúc ' + fmtDate(CAST[c.code]?.date) : 'chưa đúc'}">${c.yard.label}</button>`; }).join('')}</span>
        <span class="yg-n small">đúc ${dn}/${gs.length} · lắp ${er}/${gs.length}</span></div>`;
    }).join('')}</div></div>
  <div class="card"><h3>Dầm đang nằm tại bãi đúc (${yardList.length})</h3>
    ${yardList.length ? `<div class="tbl-wrap"><table class="grid compact"><thead><tr><th>Mã dầm</th><th>Nhịp</th><th>Ngày đúc</th><th class="r">Tuổi (ngày)</th><th></th></tr></thead><tbody>
    ${yardList.map(y => `<tr><td class="code">${y.code}</td><td>${y.code.split('-')[0]}</td><td>${fmtDate(y.date)}</td><td class="r">${y.date ? daysBetween(y.date, D) : ''}</td><td><button class="btn xs ok" data-act="qdone" data-code="${y.code}">✔ Lắp ngày ${fmtDate(D)}</button></td></tr>`).join('')}
    </tbody></table></div>` : '<p class="muted">Không có dầm nào đang nằm tại bãi.</p>'}
    <p class="small muted">Tuổi dầm tính từ ngày đúc đến ngày xem (${fmtDate(D)}). Dầm đã đúc nhưng chưa lắp chỉ hiện ở khu "Bãi đúc dầm" trong mô hình 3D, chưa hiện trên cầu. Dầm đã lắp: tại bãi chỉ còn bóng mờ.</p>
    <button class="btn ghost" data-act="focus" data-val="yard">🏗️ Xem bãi đúc trên mô hình 3D</button></div>
  </div>`;
}
function openEditorDialog(code) {
  const c = E.compMap.get(code); if (!c) return;
  const dlg = $('#dlgRecord');
  dlg.innerHTML = `<div class="dlg-h"><h3>Ghi nhận thi công</h3><button class="btn ghost sm" data-close>✕</button></div><div class="dlg-b" id="dlgEd">${editorHTML(c)}</div>`;
  dlg.querySelector('[data-close]').onclick = () => dlg.close();
  dlg._code = code;
  dlg.showModal();
}
function refreshDialog() { const dlg = $('#dlgRecord'); if (dlg.open && dlg._code) $('#dlgEd').innerHTML = editorHTML(E.compMap.get(dlg._code)); }

// ================================================================ KIỂM TRA CỌC & CẢNH BÁO
// Kiểm tra cọc: sa = siêu âm, pda = PDA, km = khoan mùn  →  S.bridges[id][sa|pda|km][tên cọc] = {done, date}
// bật/tắt từng loại cảnh báo (rules.saOn, pdaOn, kmOn, seqOn, ctrOn – thiếu = bật)
const RON = k => S.project?.rules?.[k] !== false;
const tunnelWarnings = (c, st) => RON('seqOn') ? tunnelWarnings0(c, st) : [];
const CHECK_RULES = { get saDays() { return +S.project.rules?.saDays || 6; }, get pdaDays() { return +S.project.rules?.pdaDays || 21; } };
const sortedSupports = cfg => [...cfg.supports].sort((a, b) => (a.base === 'M1' ? 0 : a.base === 'M2' ? 1e4 : Number(a.base.slice(1))) - (b.base === 'M1' ? 0 : b.base === 'M2' ? 1e4 : Number(b.base.slice(1))) || ({ '': 0, T: 1, P: 2 }[a.side] - { '': 0, T: 1, P: 2 }[b.side]));
// đổi cách đặt tên cọc của 1 mố/trụ: chuyển theo tiến độ, siêu âm, PDA, khoan mùn, kích thước riêng, hồ sơ thí nghiệm
function renamePiles(id, si, fmt) {
  const C = S.bridges[id].config; fmt = String(fmt || '').trim().toUpperCase();
  if (!C.supports[si]) return;
  if (!fmt) { toast('Nhập tên cọc đầu tiên, VD: C15 hoặc T1-C01.'); renderSettings(); return; }
  renameAllPiles(id, C.supports.map((s, j) => j === si ? fmt : null));
}
// đổi tên cọc nhiều mố/trụ cùng lúc (fmts[i] = mẫu tên cọc đầu tiên, null = giữ nguyên); chuyển toàn bộ dữ liệu theo tên mới
function renameAllPiles(id, fmts) {
  const b = S.bridges[id], C = b.config;
  const olds = C.supports.map(pileNames), news = C.supports.map((s, i) => fmts[i] ? pileFmtNames(fmts[i], s.piles) : olds[i]);
  const all = news.flat(), seen = new Set(), dup = new Set(); for (const n of all) { if (seen.has(n)) dup.add(n); seen.add(n); }
  if (dup.size) { toast(`Trùng tên cọc: ${[...dup].slice(0, 5).join(', ')} – chọn cách đặt tên khác.`, 5000); renderSettings(); return false; }
  const map = new Map(); olds.forEach((o, i) => o.forEach((n, j) => { if (n !== news[i][j]) map.set(n, news[i][j]); }));
  C.supports.forEach((s, i) => { if (fmts[i]) { s.pileFmt = fmts[i]; s.src.names = 'nguoidung'; } });
  if (!map.size) { persist(); renderSettings(); return true; }
  const move = obj => { if (!obj) return; const tmp = {}; for (const [o, n] of map) if (o in obj) { tmp[n] = obj[o]; delete obj[o]; } Object.assign(obj, tmp); };
  for (const k of ['prog', 'sa', 'pda', 'km']) move(b[k]);
  move(C.pileOverrides);
  for (const t of S.tests) if (t.bridge === id && t.pileCode) { const n = map.get(t.pileCode.trim().toUpperCase()); if (n) t.pileCode = n; }
  compCache.clear(); changed(true); renderSettings();
  toast(`Đã đổi tên ${map.size} cọc – dữ liệu tiến độ, siêu âm, PDA, khoan mùn chuyển theo tên mới.`, 4000);
  return true;
}
// 2 cách đặt tên cọc cho cả cầu: 'cont' = tịnh tiến liên tục qua các mố/trụ · 'per' = đánh lại từ 1 theo từng mố/trụ
const PN = { mode: 'cont', tpl: '{MT}-C' };
function pileSchemeFmts(C, mode = PN.mode, tpl = PN.tpl) {
  let pre = String(tpl || '').trim().toUpperCase() || '{MT}-C', k = 1;
  const order = sortedSupports(C), start = new Map();
  for (const s of order) { start.set(s, mode === 'per' ? 1 : k); k += +s.piles || 0; }
  return C.supports.map(s => { let p = pre.replace(/\{MT\}/g, s.id); if (/\d$/.test(p)) p += '-'; return p + start.get(s); });
}
function pileSchemePreview(C) {
  const f = pileSchemeFmts(C), ord = sortedSupports(C);
  return ord.slice(0, 3).map(s => { const n = pileFmtNames(f[C.supports.indexOf(s)], s.piles); return n.length ? `${n[0]} → ${n[n.length - 1]}` : ''; }).filter(Boolean).join('; ') + (ord.length > 3 ? '; …' : '');
}
// mố/trụ có cọc thử PDA (bảng ghi "M1-P" cho cầu chỉ có "M1" → khớp theo tên gốc)
function pdaSupportsOf(cfg) {
  const ids = new Set();
  for (const p of cfg.pda) {
    const s = cfg.supports.find(x => x.id === p) || cfg.supports.find(x => x.id === p.replace(/-(T|P)$/, ''));
    if (s) ids.add(s.id);
  }
  return ids;
}
// ---- khối lượng thí nghiệm của 1 cầu (đến ngày D; "trong kỳ" nếu có from–to)
const inP = (e, from, to) => !!(e?.done && e.date && from && e.date >= from && e.date <= to);
function testQty(id, from = '', to = '') {
  const b = S.bridges[id], cfg = b.config;
  const q = k => ({ total: 0, done: 0, period: 0, key: k });
  const built = q('built'), sa = q('sa'), sec = q('sec'), pda = q('pda'), km = q('km');
  for (const s of cfg.supports) {
    const ns = saSecOf(id, s);
    for (const p of pileNames(s)) {
      built.total++; sa.total++; sec.total += ns;
      if (doneAt(b.prog[p], D)) built.done++; if (inP(b.prog[p], from, to)) built.period++;
      if (doneAt(b.sa?.[p], D)) { sa.done++; sec.done += ns; }
      if (inP(b.sa?.[p], from, to)) { sa.period++; sec.period += ns; }
      if (doneAt(b.km?.[p], D)) km.done++; if (inP(b.km?.[p], from, to)) km.period++;
    }
  }
  km.total = Math.max(+cfg.khoanMun?.total || 0, km.done);
  for (const sid of pdaSupportsOf(cfg)) { const x = pdaInfo(id, sid); pda.total++; if (x.done) pda.done++; if (x.testDate && from && x.testDate >= from && x.testDate <= to) pda.period++; }
  return { built, sa, sec, pda, km };
}
function checkStats(id) { const q = testQty(id); return { sa: [q.sa.done, q.sa.total], sec: [q.sec.done, q.sec.total], pda: [q.pda.done, q.pda.total], km: [q.km.done, q.km.total], built: [q.built.done, q.built.total] }; }
// PDA: 1 cọc / 1 mố-trụ chỉ định. Chưa biết vị trí chính xác → mặc định là cọc thi công ĐẦU TIÊN của mố/trụ đó.
function pdaInfo(id, sid) {
  const b = S.bridges[id], s = b.config.supports.find(x => x.id === sid);
  const names = s ? pileNames(s) : [];
  const built = names.filter(p => doneAt(b.prog[p], D)).map(p => ({ p, d: b.prog[p].date || D })).sort((x, y) => x.d.localeCompare(y.d) || x.p.localeCompare(y.p, 'vi', { numeric: true }));
  const first = built[0] || null;
  const tr = S.tests.find(t => t.bridge === id && (t.loc === sid || (t.loc || '').replace(/-(T|P)$/, '') === sid));
  const entered = names.find(p => doneAt(b.pda?.[p], D));
  let pile = null, src = '';
  if (tr?.pileCode && names.includes(tr.pileCode.trim().toUpperCase())) { pile = tr.pileCode.trim().toUpperCase(); src = 'thực tế (theo hồ sơ TN)'; }
  else if (entered) { pile = entered; src = 'thực tế (đã đánh dấu)'; }
  else if (first) { pile = first.p; src = 'mặc định – cọc thi công đầu tiên'; }
  const testDate = (tr?.testDate && tr.testDate <= D ? tr.testDate : '') || (entered ? b.pda[entered].date || '' : '');
  const done = !!testDate || !!entered;
  const due = first ? addDays(first.d, CHECK_RULES.pdaDays) : '';
  const days = first ? daysBetween(first.d, D) : 0;
  const status = done ? 'done' : !first ? 'wait' : days >= CHECK_RULES.pdaDays ? 'late' : days >= CHECK_RULES.pdaDays - 7 ? 'due' : 'ok';
  return { sid, sup: s, pile, src, first: first?.d || '', due, days, testDate, done, status, tr };
}
function pdaDoneAt(id, sid) { return pdaInfo(id, sid).done; }
// Cảnh báo: siêu âm (6 ngày sau cọc cuối của mố/trụ), PDA (21 ngày từ cọc đầu tiên), khoan mùn (chậm so với tiến độ thi công cọc)
function warningsFor(id) {
  const b = S.bridges[id], cfg = b.config, out = [];
  const pdaSup = pdaSupportsOf(cfg);
  for (const s of sortedSupports(cfg)) {
    const names = pileNames(s);
    if (!names.length) continue;
    const doneDates = names.map(p => (doneAt(b.prog[p], D) ? (b.prog[p].date || D) : null)).filter(Boolean).sort();
    if (!doneDates.length) continue;
    const kind = s.kind === 'abutment' ? 'Mố' : 'Trụ';
    if (doneDates.length === names.length) {
      const last = doneDates[doneDates.length - 1];
      const miss = names.filter(p => !doneAt(b.sa?.[p], D));
      if (miss.length) {
        const days = daysBetween(last, D), due = addDays(last, CHECK_RULES.saDays);
        out.push({ bridge: id, type: 'sa', loc: s.id, level: days >= CHECK_RULES.saDays ? 'late' : 'due', days, due,
          text: `${kind} ${s.id}: đã hoàn thiện ${names.length} cọc (cọc cuối ${fmtDate(last)}) – còn ${miss.length} cọc / ${miss.length * saSecOf(id, s)} mặt cắt chưa siêu âm`,
          sub: days >= CHECK_RULES.saDays ? `quá hạn ${days - CHECK_RULES.saDays} ngày (hạn ${fmtDate(due)})` : `hạn siêu âm ${fmtDate(due)} (còn ${CHECK_RULES.saDays - days} ngày)` });
      }
    }
    if (pdaSup.has(s.id)) {
      const x = pdaInfo(id, s.id);
      if (!x.done && (x.status === 'late' || x.status === 'due')) out.push({ bridge: id, type: 'pda', loc: s.id, level: x.status, days: x.days, due: x.due,
        text: `${kind} ${s.id}: chưa thí nghiệm PDA – cọc ${x.pile} (${x.src.startsWith('mặc định') ? 'mặc định cọc đầu tiên' : 'thực tế'}, thi công ${fmtDate(x.first)})`,
        sub: x.status === 'late' ? `quá hạn ${x.days - CHECK_RULES.pdaDays} ngày (hạn ${fmtDate(x.due)})` : `hạn PDA ${fmtDate(x.due)} (còn ${CHECK_RULES.pdaDays - x.days} ngày)` });
    }
  }
  // khoan mùn: số cọc khoan mùn cần đạt tỷ lệ tương ứng với số cọc đã thi công
  const q = testQty(id);
  if (q.km.total && q.built.done) {
    const need = Math.floor(q.km.total * q.built.done / q.built.total);
    if (q.km.done < need) out.push({ bridge: id, type: 'km', loc: '', level: q.built.done === q.built.total ? 'late' : 'due', days: need - q.km.done, due: '',
      text: `Khoan mùn chậm so với tiến độ cọc: đã ${q.km.done}/${q.km.total} cọc, trong khi cọc thi công đạt ${q.built.done}/${q.built.total} (${Math.round(pct(q.built.done, q.built.total))}%)`,
      sub: `cần tối thiểu ${need} cọc khoan mùn – thiếu ${need - q.km.done} cọc` });
  }
  for (const [kd, nm] of [['sa', 'Siêu âm'], ['pda', 'PDA'], ['km', 'Khoan mùn']]) for (const [code, e] of Object.entries(b[kd] || {})) if (doneAt(e, D) && e.res === 'kd')
    out.push({ bridge: id, type: 'kd', loc: (cfg.supports.find(s => pileNames(s).includes(code)) || {}).id || '', level: 'late', days: 0, due: '', text: `Cọc ${code}: ${nm} KHÔNG ĐẠT (${fmtDate(e.date)})`, sub: `cần xử lý / thí nghiệm bổ sung${e.note ? ' – ' + e.note : ''}` });
  return out.filter(w => RON(w.type + 'On')).sort((a, b) => (a.level === 'late' ? 0 : 1) - (b.level === 'late' ? 0 : 1) || b.days - a.days);
}
const WTAG = { sa: 'SIÊU ÂM', pda: 'PDA', km: 'KHOAN MÙN', kd: 'KHÔNG ĐẠT' };
function warnListHTML(list, showBridge) {
  if (!list.length) return `<div class="ok-box">✔ Không có cảnh báo siêu âm / PDA / khoan mùn tại ngày ${fmtDate(D)}.</div>`;
  return `<div class="warns">${list.map(w => `<div class="warn-item ${w.level}" data-act="${showBridge || !w.loc ? 'openBridge' : 'focus'}" ${showBridge || !w.loc ? `data-id="${w.bridge}"` : `data-val="piles:${w.loc}"`}>
    <span class="wi-tag ${w.type}">${WTAG[w.type]}</span>
    <div><b>${showBridge ? esc(S.bridges[w.bridge].config.name) + ' – ' : ''}${esc(w.text)}</b><div class="small">${w.level === 'late' ? '⚠ ' : '⏳ '}${esc(w.sub)}</div></div></div>`).join('')}</div>`;
}

// ô dạng thanh tiến độ trong bảng
const cellP = (d, t, color) => t ? `<div class="pc ${d === t ? 'full' : d ? 'part' : 'zero'}" style="--p:${pct(d, t)}%;${color ? '--pcol:' + color : ''}"><span>${d}/${t}</span></div>` : '<span class="muted">–</span>';

// ================================================================ TỔNG HỢP CÁC CẦU
// ---- TIẾN ĐỘ TỔNG THỂ (dự án cầu kèm hầm, đường)
// các đoạn liên tục cùng "mức" (chỉ số hạng mục cao nhất đã có) trên [a, b]; ex: các đoạn bỏ qua
function levelRuns(segsByKey, keys, a, b, ex = []) {
  const pts = new Set([a, b]); for (const k of keys) for (const [x, y] of segsByKey[k] || []) { pts.add(Math.max(a, Math.min(b, x))); pts.add(Math.max(a, Math.min(b, y))); }
  for (const [x, y] of ex) { pts.add(Math.max(a, Math.min(b, x))); pts.add(Math.max(a, Math.min(b, y))); }
  const P = [...pts].sort((x, y) => x - y), out = [];
  for (let i = 0; i < P.length - 1; i++) {
    const x = P[i], y = P[i + 1], m = (x + y) / 2; if (y - x < 0.3 || ex.some(([u, v]) => m > u && m < v)) continue;
    let top = -1; keys.forEach((k, j) => { if ((segsByKey[k] || []).some(([u, v]) => m >= u && m <= v)) top = j; });
    const l = out[out.length - 1]; if (l && l.top === top && Math.abs(l.b - x) < 0.5) l.b = y; else out.push({ a: x, b: y, top });
  }
  return out;
}
const TUN_ORDER = ['exc', 'shot', 'wp', 'lining', 'ctb', 'btmd'];
// sơ đồ tiến độ toàn tuyến (SVG): đường theo lớp cao nhất, hầm theo hạng mục sau cùng, cầu theo % hoàn thành
function routeStripSVG(d, W = 1500) {
  const A = 39740, B = 60000, L0 = 10, X = ch => L0 + (ch - A) / (B - A) * (W - 2 * L0), H = 118, yb = 56, bh = 22;
  let g = `<svg viewBox="0 0 ${W} ${H}" class="rstrip">`;
  for (let k = 40000; k <= 60000; k += 1000) g += `<line x1="${X(k)}" x2="${X(k)}" y1="${yb - 4}" y2="${yb + bh + 6}" class="tk"/><text x="${X(k)}" y="${H - 6}" text-anchor="middle" class="ax">Km${k / 1000}</text>`;
  if (d.road) { const r = d.road, keys = r.st.items; for (const u of levelRuns(r.st, keys, r.cfg.ch0, r.cfg.ch1, r.st.excl)) g += `<rect x="${X(u.a)}" y="${yb}" width="${Math.max(0.8, X(u.b) - X(u.a))}" height="${bh}" fill="${u.top < 0 ? '#dfe5ec' : RCOL[keys[u.top]]}" data-act="openBridge" data-id="${r.cfg.id}"><title>Đường ${fmtKm(u.a, 0)} – ${fmtKm(u.b, 0)}: ${u.top < 0 ? 'chưa thi công' : 'đến ' + NM(keys[u.top])}</title></rect>`; }
  for (const t of d.tunnels) {
    const keys = TUN_ORDER.filter(k => t.st.items.includes(k)), SG = Object.fromEntries(keys.map(k => [k, isBlockItem(k) ? mergeSegs(t.st.blocks.filter(x => t.st[k].get(x.code)).map(x => [x.s, x.e])) : t.st[k] || []]));
    // 2 ống song song: hầm trái nửa trên, hầm phải nửa dưới
    const half = t.cfg.side ? (bh + 16) / 2 : bh + 16, y0 = yb - 8 + (t.cfg.side === 'P' ? half : 0);
    g += `<rect x="${X(t.cfg.ch0)}" y="${y0}" width="${X(t.cfg.ch1) - X(t.cfg.ch0)}" height="${half - (t.cfg.side ? 1 : 0)}" rx="${t.cfg.side ? 5 : 10}" fill="#e8e1da" stroke="#8d6e63" data-act="openBridge" data-id="${t.id}"><title>${esc(t.cfg.name)}: chưa đào</title></rect>`;
    for (const u of levelRuns(SG, keys, t.cfg.ch0, t.cfg.ch1)) if (u.top >= 0) g += `<rect x="${X(u.a)}" y="${y0 + 2}" width="${Math.max(0.8, X(u.b) - X(u.a))}" height="${half - 4 - (t.cfg.side ? 1 : 0)}" fill="${STATE_COL[keys[u.top]]}" data-act="openBridge" data-id="${t.id}"><title>${esc(t.cfg.name)} ${fmtKm(u.a, 0)} – ${fmtKm(u.b, 0)}: đến ${NM(keys[u.top])}</title></rect>`;
    if (t.cfg.side !== 'P') { const tw = d.tunnels.find(x => x.id === t.cfg.twin); g += `<text x="${(X(t.cfg.ch0) + X(t.cfg.ch1)) / 2}" y="${yb - 14}" text-anchor="middle" class="nm">🚇 ${tw ? `Hầm An Khê · trái ${t.st.project.toFixed(0)}% / phải ${tw.st.project.toFixed(0)}%` : `${esc(t.cfg.name)} · ${t.st.project.toFixed(0)}%`}</text>`; }
  }
  d.bridges.slice().sort((x, y) => x.km - y.km).forEach((b, i) => {
    const c = Color2(b.pct), x0 = X(b.from), w = Math.max(7, X(b.to) - X(b.from)), up = i % 2 === 0;
    g += `<g class="hov" data-act="openBridge" data-id="${b.id}"><title>${esc(b.name)} · ${fmtKm(b.km)} · ${b.pct.toFixed(1)}%${b.over ? ' (cầu vượt)' : ''}</title>
      <rect x="${x0 - (b.over ? 2 : 0)}" y="${b.over ? yb - 10 : yb - 4}" width="${b.over ? 5 : w}" height="${b.over ? bh + 20 : bh + 8}" rx="2" fill="${c}" stroke="#0b3b66" stroke-width="1"/>
      <line x1="${x0 + w / 2}" x2="${x0 + w / 2}" y1="${up ? yb - 6 : yb + bh + 4}" y2="${up ? 18 : yb + bh + 12}" class="ld"/>
      <text x="${x0 + w / 2}" y="${up ? 14 : yb + bh + 22}" text-anchor="middle" class="bn">${esc(b.name.replace(/^Cầu (vượt )?/, ''))} ${b.pct.toFixed(0)}%</text></g>`;
  });
  return g + '</svg>';
}
const Color2 = p => { const t = Math.max(0, Math.min(1, p / 100)), a = [195, 203, 212], b = [214, 40, 40]; return `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * t)).join(',')})`; };
// ---------------------------------------------------------------- THEO DÕI THEO NHÀ THẦU (QN-PLK, gói XL02)
const CTR_ON = () => PID === 'main' && MIXED() && !!S.bridges.ROAD;
let CTR_KEY = null;
function ctrApply() {
  const key = JSON.stringify(S.project?.ctrCat || null);
  if (key !== CTR_KEY) { CTR_KEY = key; ctrLoad(S.project?.ctrCat); if (RV) RV._ctrDirty = true; }
  if (CTR_ON()) EXT_EXCL.ROAD = CTR_EXCL_ROAD; else delete EXT_EXCL.ROAD;
}
function ctrStats() {
  ctrApply();
  const d = routeData(), road = d.road, out = {};
  // nhà thầu liên danh (partner) gộp vào nhà thầu chính; NBM, Dacinco (ext) không báo cáo
  const owner = k => CTR[k]?.partner || k;
  const add = (k, it) => { k = owner(k); if (CTR[k]?.ext) return; const r = (out[k] ||= { k, items: [] }); if (!r.items.includes(it)) r.items.push(it); };
  if (road) {
    const cfg = road.cfg, base = mergeSegs((cfg.excl || []).map(x => [x.from, x.to]), cfg.ch0, cfg.ch1);
    for (const [a, b, list, tv, code, lane] of CTR_ROAD) {
      const A = Math.max(a, cfg.ch0), B = Math.min(b, cfg.ch1); if (B - A < 1 || !ctrTracked(list)) continue;
      const bl = minusSegs([[A, B]], base), L = segLen(bl), sg = k => (lane ? road.st.lane?.[lane]?.[k] : road.st[k]) || [];
      const pk = road.st.items.map(k => L ? 100 * segLen(minusSegs(bl, minusSegs(bl, sg(k)))) / L : 0), p = pk.reduce((x, y) => x + y, 0) / (pk.length || 1);
      const it = { kind: 'road', name: `Đường ${fmtKm(A, 0)}–${fmtKm(B, 0)}${lane ? (lane === 'T' ? ' (làn trái)' : ' (làn phải)') : ''}`, code, tv, p, len: lane ? L / 2 : L, list, note: (o => o.length ? 'làm chung với ' + ctrName(o) : '')(list.filter(x => owner(x) !== owner(list.find(y => !CTR[y].ext)))) };
      for (const k of list) add(k, it);
    }
  }
  for (const t of d.tgroups || []) { const list = CTR_TUNNEL[t.id]; if (list) { const it = { kind: 'tunnel', id: t.id, name: t.cfg.name, p: t.st.project, list }; for (const k of list) add(k, it); } }
  for (const id of BRIDGE_IDS) { const list = CTR_BRIDGE[id]; if (!list) continue; const it = { kind: 'bridge', id, name: S.bridges[id].config.name, tv: CTR_TVGS[id], p: bridgeStats(id).project, list }; for (const k of list) add(k, it); }
  for (const u of UNDERPASSES) if (ctrTracked(u.ctr)) for (const k of u.ctr) add(k, { kind: 'hc', name: `Hầm chui ${fmtKm(u.km)}`, p: null, list: u.ctr });
  const plan = S.project.contractors || {};
  for (const r of Object.values(out)) {
    const its = r.items.filter(i => i.p != null);
    r.p = its.length ? its.reduce((a, i) => a + i.p, 0) / its.length : null;
    r.roadKm = r.items.filter(i => i.kind === 'road').reduce((a, i) => a + i.len, 0) / 1000;
    r.partners = Object.keys(CTR).filter(k => CTR[k].partner === r.k);
    const pl = plan[r.k] || {}; r.start = pl.start || ''; r.end = pl.end || '';
    if (r.start && r.end && r.end > r.start) {
      const t = Math.min(1, Math.max(0, daysBetween(r.start, D) / Math.max(1, daysBetween(r.start, r.end))));
      r.exp = 100 * t; r.gap = (r.p ?? 0) - r.exp;
      r.level = D < r.start ? 'wait' : r.gap <= -10 ? 'late' : r.gap < -3 ? 'due' : 'ok';
      if (D > r.end && (r.p ?? 0) < 99.9) r.level = 'late';
    } else r.level = 'noplan';
  }
  return Object.keys(CTR).map(k => out[k]).filter(Boolean);
}
const CTR_LV = { ok: ['🟢', 'Đúng tiến độ'], due: ['🟠', 'Chậm nhẹ'], late: ['🔴', 'Chậm tiến độ'], wait: ['⚪', 'Chưa đến ngày khởi công'], noplan: ['⚪', 'Chưa nhập kế hoạch'] };
const ctrFull = r => CTR[r.k].full;
// nhà thầu chính (bỏ liên danh phụ, bỏ nhà thầu ngoài phạm vi) và các cầu / hầm / đường thuộc phạm vi → mã quyền nhập liệu
const ctrMain = () => Object.keys(CTR).filter(k => !CTR[k].ext && !CTR[k].partner);
function ctrKeys(k) {
  const own = list => (list || []).some(x => (CTR[x]?.partner || x) === k), ids = [];
  for (const [id, l] of Object.entries(CTR_BRIDGE)) if (own(l) && S.bridges[id]) ids.push(id);
  for (const [id, l] of Object.entries(CTR_TUNNEL)) if (own(l)) for (const t of [id, ...ALLIDS().filter(x => S.bridges[x]?.config?.twin === id || S.bridges[id]?.config?.twin === x)]) if (S.bridges[t]) ids.push(t);
  if (CTR_ROAD.some(r => own(r[2]))) ids.push(...XOF('road'));
  return [...new Set(ids)].map(id => BKEY(id));
}
function ctrWarnings(rows = ctrStats()) {
  if (!RON('ctrOn')) return [];
  return rows.filter(r => r.level === 'late' || r.level === 'due').map(r => ({ level: r.level, k: r.k,
    text: `${ctrFull(r)}: đạt ${(r.p ?? 0).toFixed(1)}%, theo kế hoạch cần ${r.exp.toFixed(1)}% (chậm ${(-r.gap).toFixed(1)}%)` + (D > r.end ? ` – đã quá hạn hoàn thành ${fmtDate(r.end)}` : '') }));
}
// phạm vi phụ trách: tóm tắt 1 dòng (đường: số đoạn, km · cầu: tên · hầm chui: số lượng)
function ctrScope(r) {
  const rd = r.items.filter(i => i.kind === 'road'), br = r.items.filter(i => i.kind === 'bridge'), hc = r.items.filter(i => i.kind === 'hc').length, tn = r.items.filter(i => i.kind === 'tunnel');
  return [...tn.map(i => i.name), rd.length ? `Đường ${rd.length} đoạn (${fmtM(r.roadKm, 2)} km)` : '', br.length ? `Cầu: ${br.map(i => i.name.replace(/^Cầu /, '')).join(', ')}` : '', hc ? `${hc} hầm chui` : ''].filter(Boolean).join(' · ');
}
function ctrHTML(edit = true) {
  if (!CTR_ON()) return '';
  const rows = ctrStats(), nLate = rows.filter(r => r.level === 'late' || r.level === 'due').length, adm = edit && isAdmin();
  const chip = i => `<span class="ctr-it" ${i.kind === 'bridge' ? `data-act="openBridge" data-id="${i.id}"` : ''} title="${esc([i.code && 'Hạng mục ' + i.code, i.tv && 'TVGS ' + i.tv, i.note].filter(Boolean).join(' · '))}">${i.kind === 'bridge' ? '🌉' : i.kind === 'tunnel' ? '🚇' : '🛣️'} ${esc(i.name.replace(/^Cầu /, ''))}${i.note ? '<sup>*</sup>' : ''} <b>${i.p.toFixed(0)}%</b></span>`;
  const inp = (r, k) => edit ? `<input type="date" data-ctrp="${r.k}" data-k="${k}" value="${r[k]}" ${adm ? '' : 'disabled'}>` : (r[k] ? fmtDate(r[k]) : '–');
  const head = `<thead><tr><th>Nhà thầu</th><th>${edit ? 'Hạng mục phụ trách (% hoàn thành)' : 'Phạm vi phụ trách'}</th><th class="r">Hoàn thành</th><th>Bắt đầu KH</th><th>Hoàn thành KH</th><th class="r">Phải đạt theo KH</th><th class="r">Chênh lệch</th><th>Đánh giá</th></tr></thead>`;
  const body = rows.map(r => `<tr class="lv-${r.level}"><td><i class="sw" style="background:${CTR[r.k].c}"></i><b>${esc(ctrFull(r))}</b></td>
      <td class="its">${edit ? r.items.filter(i => i.kind !== 'hc').map(chip).join('') + (r.items.some(i => i.kind === 'hc') ? `<span class="ctr-it off">⛩ ${r.items.filter(i => i.kind === 'hc').length} hầm chui</span>` : '') : esc(ctrScope(r))}</td>
      <td class="r">${r.p == null ? '–' : `<b>${r.p.toFixed(1)}%</b>${bar(r.p, CTR[r.k].c)}`}</td><td>${inp(r, 'start')}</td><td>${inp(r, 'end')}</td>
      <td class="r">${r.exp != null ? r.exp.toFixed(1) + '%' : '–'}</td><td class="r ${r.gap < -3 ? 'late' : ''}">${r.gap != null ? (r.gap > 0 ? '+' : '') + r.gap.toFixed(1) + '%' : '–'}</td>
      <td class="nw">${CTR_LV[r.level][0]} ${CTR_LV[r.level][1]}</td></tr>`).join('');
  const note = `<p class="tiny muted">Theo phân khai hồ sơ TKBVTC gói XL02. Không báo cáo, không tính vào % khối lượng các hạng mục chỉ do NBM, Dacinco thi công. <sup>*</sup> Đoạn làm chung. % nhà thầu = trung bình các hạng mục phụ trách (đường: TB các lớp kết cấu trên đoạn, trừ cầu, hầm). Đánh giá so với kế hoạch tuyến tính theo thời gian: chậm > 3% = chậm nhẹ; > 10% hoặc quá hạn = chậm tiến độ.${adm ? ' Nhập ngày kế hoạch để bật đánh giá.' : ''}</p>`;
  if (!edit) return `<table class="grid compact rpt ctr-tbl">${head}<tbody>${body}</tbody></table>${note}`;
  return `<section class="card ctr-card"><h3>👷 Theo dõi theo nhà thầu – gói XL02 <span class="muted small">· đến ${fmtDate(D)}${nLate ? ` · <b class="late">⚠ ${nLate} nhà thầu chậm tiến độ</b>` : ''}</span></h3>
    <div class="tbl-wrap"><table class="grid ctr-tbl">${head}<tbody>${body}</tbody></table></div>${note}</section>`;
}
function xSummaryHTML(bridgePct) {
  if (!MIXED()) return '';
  const d = routeData();
  const cat = (icon, name, sub, p, rows, act) => `<div class="tt-card" ${act}><div class="tt-h"><span class="tt-i">${icon}</span><div><b>${name}</b><div class="tiny muted">${sub}</div></div><b class="tt-p">${p.toFixed(1)}%</b></div>
    <span class="tt-bar"><i style="width:${p}%"></i></span><div class="tt-rows">${rows}</div></div>`;
  const mini = (c, st) => itemsOf(c).map(([k]) => `<div class="tt-r"><span><i class="sw" style="background:${COLS(c)[k]}"></i>${NM(k)}</span><span class="pb"><i style="width:${st.pct(k)}%;background:${COLS(c)[k]}"></i></span><b>${st.pct(k).toFixed(0)}%</b></div>`).join('');
  const cats = [];
  for (const t of d.tgroups) cats.push([t.st.project, cat('🚇', esc(t.cfg.name), esc(t.cfg.km) + ` · ${t.n > 1 ? t.n + ' ống × ' : ''}${fmtM((t.cfg.ch1 - t.cfg.ch0) / 1000, 2)} km`, t.st.project, mini(t.cfg, t.st), `data-act="openBridge" data-id="${t.id}"`)]);
  const bl = d.bridges.length ? BRIDGE_IDS.map(id => { const c = S.bridges[id].config, p2 = bridgeStats(id).project; return `<div class="tt-r"><span>${esc(c.name.replace(/^Cầu /, ''))}</span><span class="pb"><i style="width:${p2}%;background:${col('done')}"></i></span><b>${p2.toFixed(0)}%</b></div>`; }).join('') : '';
  cats.push([bridgePct, cat('🌉', `Cầu (${NB()} cầu)`, 'trung bình theo trọng số hạng mục', bridgePct, bl, 'data-act="scrollBr"')]);
  if (d.road) cats.push([d.road.st.project, cat('🛣️', esc(d.road.cfg.name), `${fmtM(d.road.st.len / 1000, 2)} km tính khối lượng`, d.road.st.project, mini(d.road.cfg, d.road.st), `data-act="openBridge" data-id="${d.road.cfg.id}"`)]);
  // hầm nhiều ống tính là 1 hạng mục chính (TB các ống)
  const tPct = d.tgroups.length ? d.tgroups.reduce((a, t) => a + t.st.project, 0) / d.tgroups.length : null;
  const mainP = [...(tPct != null ? [tPct] : []), bridgePct, ...(d.road ? [d.road.st.project] : [])], tot = mainP.reduce((a, x) => a + x, 0) / mainP.length;
  return `<div class="tt-top">
    <div class="tt-all"><div class="k-l">Toàn dự án</div><div class="k-v">${tot.toFixed(1)}%</div><span class="bar"><i style="width:${tot}%;background:#fff"></i></span><div class="k-s">trung bình ${mainP.length} hạng mục chính: hầm, cầu, đường · đến ${fmtDate(D)}</div>
      <button class="btn sm" data-act="routeOpen" data-id="route">🗺️ Mô hình 3D toàn tuyến</button></div>
    ${cats.map(c => c[1]).join('')}</div>
  <section class="card rstrip-card"><h3>Sơ đồ tiến độ toàn tuyến <span class="muted small">· Km39+740 – Km60+000 · chạm vào công trình để mở</span></h3>${routeStripSVG(d)}
    <div class="rt-leg inl"><b>Đường:</b>${(d.road?.st.items || []).map(k => `<span><i class="sw" style="background:${RCOL[k]}"></i>${NM(k)}</span>`).join('')}<span><i class="sw" style="background:#dfe5ec"></i>Chưa TC</span></div>
    <div class="rt-leg inl"><b>Hầm:</b>${(d.tunnels[0]?.st.items || []).map(k => `<span><i class="sw" style="background:${STATE_COL[k]}"></i>${NM(k)}</span>`).join('')}<b class="ml">Cầu:</b><span class="grad"></span><span class="muted">0 → 100%</span></div></section>
  <h2 class="sec-h" id="brSec">🌉 Cầu – ${NB()} cầu</h2>`;
}
function renderSummary() {
  const rows = BRIDGE_IDS.map(id => ({ id, b: S.bridges[id].config, s: bridgeStats(id), k: checkStats(id), w: warningsFor(id) }));
  const sum = (f) => rows.reduce((a, r) => [a[0] + f(r)[0], a[1] + f(r)[1]], [0, 0]);
  const T_ = {
    pile: sum(r => [r.s.by.pile.done, r.s.by.pile.total]), cap: sum(r => [r.s.by.cap.done, r.s.by.cap.total]), body: sum(r => [r.s.by.body.done, r.s.by.body.total]),
    capbeam: sum(r => [r.s.by.capbeam.done, r.s.by.capbeam.total]), cast: sum(r => [r.s.cast, r.s.by.girder.total]), girder: sum(r => [r.s.by.girder.done, r.s.by.girder.total]),
    deck: sum(r => [r.s.by.deck.done, r.s.by.deck.total]), sa: sum(r => r.k.sa), pda: sum(r => r.k.pda), km: sum(r => r.k.km),
  };
  const projPct = rows.reduce((a, r) => a + r.s.project, 0) / rows.length;
  const allW = rows.flatMap(r => r.w), late = allW.filter(w => w.level === 'late');
  const kpi = (label, [d, t], c) => `<div class="kpi sm"><div class="k-l">${label}</div><div class="k-v">${d}<small>/${t}</small></div>${bar(pct(d, t), c)}<div class="k-s">${Math.round(pct(d, t))}%</div></div>`;
  $('#tab-summary').innerHTML = `
  <div class="page-h"><div><h2>${MIXED() ? 'Tiến độ tổng thể' : `Tổng hợp tiến độ ${rows.length} cầu`}</h2><div class="muted">${esc(S.project.projectName)} · số liệu đến ngày <b>${fmtDate(D)}</b></div></div></div>
  ${xSummaryHTML(projPct)}
  ${ctrHTML()}
  <div class="sum-top">
    <div class="kpi big"><div class="k-l">Hoàn thành trung bình ${rows.length} cầu</div><div class="k-v">${projPct.toFixed(1)}%</div><span class="bar"><i style="width:${projPct}%;background:#fff"></i></span></div>
    <div class="kpi warnk ${late.length ? 'has' : ''}" data-act="scrollWarn"><div class="k-l">Cảnh báo quá hạn</div><div class="k-v">${late.length}</div><div class="k-s">siêu âm ${late.filter(w => w.type === 'sa').length} · PDA ${late.filter(w => w.type === 'pda').length} · khoan mùn ${late.filter(w => w.type === 'km').length} · sắp đến hạn ${allW.length - late.length}</div></div>
    ${kpi('Cọc khoan nhồi', T_.pile)}${kpi('Thân trụ (đốt)', T_.body)}${kpi('Dầm đã lắp', T_.girder)}${kpi('Bản mặt cầu', T_.deck)}
  </div>
  ${summaryChartsHTML(rows)}
  <div class="card"><h3>Bảng tổng hợp tiến độ thi công <span class="muted small">(đã thực hiện / tổng · chạm vào cầu để mở)</span></h3>
  <div class="tbl-wrap"><table class="grid sum2">
    <thead>
      <tr class="grp"><th colspan="3"></th><th colspan="4" class="g1">KẾT CẤU PHẦN DƯỚI</th><th colspan="3" class="g2">KẾT CẤU PHẦN TRÊN</th><th colspan="3" class="g3">KIỂM TRA CỌC</th><th></th></tr>
      <tr><th class="c">STT</th><th>Công trình</th><th>Hoàn thành</th>
        <th class="g1">Cọc</th><th class="g1">Bệ</th><th class="g1">Thân (đốt)</th><th class="g1">Xà mũ</th>
        <th class="g2">Đúc dầm</th><th class="g2">Lắp dầm</th><th class="g2">BMC</th>
        <th class="g3">Siêu âm</th><th class="g3">PDA</th><th class="g3">Khoan mùn</th><th class="c">Cảnh báo</th></tr></thead>
    <tbody>${rows.map(({ id, b, s, k, w }) => {
      const wl = w.filter(x => x.level === 'late').length;
      return `<tr class="click ${id === S.active ? 'hl' : ''}" data-act="openBridge" data-id="${id}">
      <td class="c muted">${b.stt}</td>
      <td class="name"><b>${esc(b.name)}</b><div class="small muted">${esc(b.km)} · ${b.supports.length} mố/trụ · ${esc(girderTotalText(b))}</div></td>
      <td class="pct-cell"><b>${s.project.toFixed(1)}%</b>${bar(s.project)}</td>
      <td>${cellP(s.by.pile.done, s.by.pile.total)}</td><td>${cellP(s.by.cap.done, s.by.cap.total)}</td><td>${cellP(s.by.body.done, s.by.body.total)}</td><td>${cellP(s.by.capbeam.done, s.by.capbeam.total)}</td>
      <td>${cellP(s.cast, s.by.girder.total, col('cast'))}${s.yard ? `<div class="tiny" style="color:${col('cast')}">tại bãi ${s.yard}</div>` : ''}</td><td>${cellP(s.by.girder.done, s.by.girder.total)}</td><td>${cellP(s.by.deck.done, s.by.deck.total)}</td>
      <td>${cellP(...k.sa, '#1f6fd1')}</td><td>${cellP(...k.pda, '#1f6fd1')}</td><td>${cellP(...k.km, '#1f6fd1')}</td>
      <td class="c">${w.length ? `<span class="wbadge ${wl ? 'late' : 'due'}">${wl ? '⚠ ' + wl : '⏳ ' + w.length}</span>` : '<span class="okmark">✔</span>'}</td></tr>`;
    }).join('')}</tbody>
    <tfoot><tr><td></td><td><b>Toàn dự án</b></td><td class="pct-cell"><b>${projPct.toFixed(1)}%</b></td>
      ${['pile', 'cap', 'body', 'capbeam'].map(x => `<td>${cellP(...T_[x])}</td>`).join('')}<td>${cellP(...T_.cast, col('cast'))}</td><td>${cellP(...T_.girder)}</td><td>${cellP(...T_.deck)}</td>
      <td>${cellP(...T_.sa, '#1f6fd1')}</td><td>${cellP(...T_.pda, '#1f6fd1')}</td><td>${cellP(...T_.km, '#1f6fd1')}</td><td class="c"><b>${late.length}</b></td></tr></tfoot>
  </table></div>
  <p class="small muted">Theo "Bảng tổng hợp các cầu trên tuyến": mỗi mố/trụ 1 bệ, thân 3 đốt, xà mũ 2 phần. Siêu âm: tổng = số cọc; PDA: số mố/trụ có cọc thử; khoan mùn: số lượng theo bảng. % hoàn thành theo trọng số hạng mục (Cài đặt).</p></div>
  <div class="card" id="warnCard"><h3>Cảnh báo kiểm tra cọc (${allW.length}) <span class="muted small">siêu âm: ${CHECK_RULES.saDays} ngày sau khi hoàn thiện cọc cuối của mố/trụ · PDA: ${CHECK_RULES.pdaDays} ngày tính từ cọc đầu tiên</span></h3>${warnListHTML(allW, true)}</div>`;
}

// ---- biểu đồ trang tổng hợp: % hoàn thành theo cầu · sản lượng theo tuần · lũy kế toàn dự án
const SER = [['pile', 'Cọc khoan nhồi', '#1f6fd1'], ['sub', 'Bệ / thân / xà mũ', '#7a5cc7'], ['gcast', 'Đúc dầm', '#f0a020'], ['gerect', 'Lắp dầm', '#d62828'], ['deck', 'Bản mặt cầu', '#2fa84f']];
function projectEvents() {
  const ev = []; const tot = { pile: 0, sub: 0, gcast: 0, gerect: 0, deck: 0 };
  for (const id of BRIDGE_IDS) {
    const b = S.bridges[id], m = modelOf(id);
    for (const c of m.comps) {
      const k = c.type === 'pile' ? 'pile' : c.type === 'girder' ? 'gerect' : c.type === 'deck' ? 'deck' : 'sub';
      tot[k]++; if (c.type === 'girder') tot.gcast++;
      const p = b.prog[c.code], q = b.cast[c.code];
      if (p?.done && p.date && p.date <= D) ev.push([p.date, k]);
      if (c.type === 'girder' && q?.done && q.date && q.date <= D) ev.push([q.date, 'gcast']);
    }
  }
  return { ev, tot };
}
function summaryChartsHTML(rows) {
  const { ev, tot } = projectEvents();
  // 1. % hoàn thành theo cầu (thanh ngang)
  const bw = 300, bh = 22, lw = 118;
  const c1 = `<svg viewBox="0 0 ${lw + bw + 48} ${rows.length * bh + 6}" class="sc-svg">${rows.map((r, i) => { const v = r.s.project, y = i * bh + 3; return `<g class="hov" data-act="openBridge" data-id="${r.id}"><title>${esc(r.b.name)}: ${v.toFixed(1)}% hoàn thành</title>
    <text x="${lw - 6}" y="${y + 14}" text-anchor="end" class="lb">${esc(r.b.name.replace(/^Cầu (vượt )?/, ''))}</text><rect x="${lw}" y="${y + 3}" width="${bw}" height="${bh - 8}" rx="3" class="bg"/><rect x="${lw}" y="${y + 3}" width="${Math.max(2, bw * v / 100)}" height="${bh - 8}" rx="3" fill="${col('done')}"/>
    <text x="${lw + bw + 6}" y="${y + 14}" class="vl">${v.toFixed(1)}%</text></g>`; }).join('')}</svg>`;
  // 2. sản lượng theo tuần – 12 tuần gần nhất (cột chồng)
  const mon = d => { const x = new Date(d + 'T00:00:00Z'); const k = (x.getUTCDay() + 6) % 7; return addDays(d, -k); };
  const w0 = addDays(mon(D), -77), weeks = Array.from({ length: 12 }, (_, i) => addDays(w0, i * 7));
  const wk = weeks.map(() => ({ pile: 0, sub: 0, gcast: 0, gerect: 0, deck: 0 }));
  for (const [d, k] of ev) { if (d < w0) continue; const i = Math.floor(daysBetween(w0, d) / 7); if (i >= 0 && i < 12) wk[i][k]++; }
  const mx = Math.max(4, ...wk.map(w => SER.reduce((a, [k]) => a + w[k], 0)));
  const CW = 440, CH = 190, L = 30, Bt = 22, Tp = 8, cw = (CW - L - 6) / 12;
  const Yv = v => Tp + (1 - v / mx) * (CH - Tp - Bt);
  const c2 = `<svg viewBox="0 0 ${CW} ${CH}" class="sc-svg">${[0, Math.round(mx / 2), mx].map(t => `<line x1="${L}" x2="${CW - 4}" y1="${Yv(t)}" y2="${Yv(t)}" class="gl"/><text x="${L - 4}" y="${Yv(t) + 4}" text-anchor="end" class="ax">${t}</text>`).join('')}
    ${wk.map((w, i) => { let acc = 0; const x = L + i * cw + 3, tt = SER.filter(([k]) => w[k]).map(([k, n]) => `${n}: ${w[k]}`).join('\n') || 'không có';
      return `<g class="hov"><title>Tuần ${fmtDate(weeks[i])} – ${fmtDate(addDays(weeks[i], 6))}\n${tt}</title>${SER.map(([k, , c]) => { if (!w[k]) return ''; const y1 = Yv(acc + w[k]), y0 = Yv(acc); acc += w[k]; return `<rect x="${x}" y="${y1}" width="${cw - 6}" height="${Math.max(1, y0 - y1 - 1)}" fill="${c}"/>`; }).join('')}<rect x="${x}" y="${Tp}" width="${cw - 6}" height="${CH - Tp - Bt}" fill="transparent"/>
      ${i % 2 === 1 || i === 11 ? `<text x="${x + (cw - 6) / 2}" y="${CH - 6}" text-anchor="middle" class="ax">${fmtDate(weeks[i]).slice(0, 5)}</text>` : ''}</g>`; }).join('')}</svg>`;
  // 3. lũy kế toàn dự án (%) theo thời gian
  const L3 = ['pile', 'sub', 'gerect', 'deck'];
  const evs = ev.filter(e => L3.includes(e[1])).sort((a, b) => a[0].localeCompare(b[0]));
  let c3 = '<p class="muted small">Chưa có ngày thi công.</p>';
  if (evs.length) {
    const a = addDays(evs[0][0], -1), n = Math.max(1, daysBetween(a, D)), pts = 60, step = Math.max(1, Math.ceil(n / pts));
    const days = []; for (let i = 0; i <= n; i += step) days.push(addDays(a, i)); if (days[days.length - 1] !== D) days.push(D);
    const ser = L3.map(k => { const ds = evs.filter(e => e[1] === k).map(e => e[0]); let j = 0; return { k, v: days.map(d => { while (j < ds.length && ds[j] <= d) j++; return pct(j, tot[k]); }) }; });
    const m3 = Math.max(10, Math.ceil(Math.max(...ser.flatMap(x => x.v)) / 10) * 10);
    const X = i => L + i / (days.length - 1 || 1) * (CW - L - 8), Y = v => Tp + (1 - v / m3) * (CH - Tp - Bt);
    c3 = `<svg viewBox="0 0 ${CW} ${CH}" class="sc-svg">${[0, m3 / 2, m3].map(t => `<line x1="${L}" x2="${CW - 4}" y1="${Y(t)}" y2="${Y(t)}" class="gl"/><text x="${L - 4}" y="${Y(t) + 4}" text-anchor="end" class="ax">${t}%</text>`).join('')}
      ${[0, Math.floor((days.length - 1) / 2), days.length - 1].map(i => `<text x="${X(i)}" y="${CH - 6}" text-anchor="${i ? i === days.length - 1 ? 'end' : 'middle' : 'start'}" class="ax">${fmtDate(days[i])}</text>`).join('')}
      ${ser.map(x => { const c = SER.find(z => z[0] === x.k)[2]; return `<path d="${x.v.map((v, i) => (i ? 'L' : 'M') + X(i).toFixed(1) + ',' + Y(v).toFixed(1)).join('')}" fill="none" stroke="${c}" stroke-width="2"/><circle cx="${X(days.length - 1)}" cy="${Y(x.v[x.v.length - 1])}" r="4" fill="${c}" stroke="#fff" stroke-width="2"><title>${SER.find(z => z[0] === x.k)[1]}: ${x.v[x.v.length - 1].toFixed(1)}%</title></circle>`; }).join('')}</svg>`;
  }
  const leg = keys => `<div class="chart-legend">${SER.filter(([k]) => keys.includes(k)).map(([, n, c]) => `<span><i style="background:${c}"></i>${n}</span>`).join('')}</div>`;
  return `<div class="sum-charts">
    <div class="card"><h3>% hoàn thành theo cầu <span class="muted small">· chạm để mở cầu</span></h3>${c1}</div>
    <div class="card"><h3>Sản lượng thi công 12 tuần gần nhất <span class="muted small">(cấu kiện / tuần)</span></h3>${leg(SER.map(x => x[0]))}${c2}</div>
    <div class="card"><h3>Lũy kế toàn dự án theo thời gian</h3>${leg(L3)}${c3}</div></div>`;
}

// ================================================================ TỔNG QUAN 1 CẦU
function renderOverview() {
  const s = stats(), B = s.by, k = checkStats(S.active), warns = warningsFor(S.active);
  const sups = sortedSupports(CF);
  const prog = [
    ['Cọc khoan nhồi', B.pile.done, B.pile.total], ['Bệ', B.cap.done, B.cap.total], ['Thân trụ (đốt)', B.body.done, B.body.total], ['Xà mũ', B.capbeam.done, B.capbeam.total],
    ['Đúc dầm', s.cast, B.girder.total, col('cast')], ['Lắp dầm', B.girder.done, B.girder.total], ['Bản mặt cầu', B.deck.done, B.deck.total],
  ];
  const checks = [['Siêu âm cọc', ...k.sa], ['PDA', ...k.pda], ['Khoan mùn', ...k.km]];
  const pRow = ([n, d, t, c]) => `<div class="prow"><span class="pn">${n}</span><span class="pb"><i style="width:${pct(d, t)}%;background:${c || col('done')}"></i></span><span class="pv"><b>${d}</b>/${t}</span><span class="pp">${Math.round(pct(d, t))}%</span></div>`;
  // ma trận phần dưới
  const B_ = S.bridges[S.active];
  const cellM = (d, t, extra = '') => `<td class="mc ${t && d === t ? 'full' : d ? 'part' : ''}" ${extra}>${t ? (t === 1 ? (d ? '✓' : '') : `${d}/${t}`) : ''}</td>`;
  const pileDone = sid => { const ns = pileNames(CF.supports.find(x => x.id === sid)); return [ns.filter(p => doneAt(PROG[p], D)).length, ns.length, ns]; };
  const pdaSup = pdaSupportsOf(CF);
  const lower = `<table class="mtx"><thead><tr><th></th>${sups.map(sp => `<th data-act="focus" data-val="loc:${sp.id}">${sp.id}</th>`).join('')}</tr></thead><tbody>
    <tr><th>Cọc</th>${sups.map(sp => { const [d, t] = pileDone(sp.id); return cellM(d, t, `data-act="focus" data-val="piles:${sp.id}" title="${esc(pileRangeText(sp))}"`); }).join('')}</tr>
    <tr class="chk"><th>Siêu âm</th>${sups.map(sp => { const [, t, ns] = pileDone(sp.id); const d = ns.filter(p => doneAt(B_.sa?.[p], D)).length; const w = warns.find(x => x.type === 'sa' && x.loc === sp.id); return `<td class="mc ${d === t ? 'full blue' : d ? 'part blue' : ''} ${w ? 'w-' + w.level : ''}" title="${w ? esc(w.sub) : ''}">${d}/${t}</td>`; }).join('')}</tr>
    <tr class="chk"><th>PDA</th>${sups.map(sp => { if (!pdaSup.has(sp.id)) return '<td class="mc na"></td>'; const ok = pdaDoneAt(S.active, sp.id); const w = warns.find(x => x.type === 'pda' && x.loc === sp.id); return `<td class="mc ${ok ? 'full blue' : ''} ${w ? 'w-' + w.level : ''}" title="${w ? esc(w.sub) : 'Vị trí cọc thử PDA'}">${ok ? '✓' : 'PDA'}</td>`; }).join('')}</tr>
    <tr><th>Bệ</th>${sups.map(sp => { const [d, t] = cnt(sp.id, 'cap'); return cellM(d, t); }).join('')}</tr>
    <tr><th>Thân (đốt)</th>${sups.map(sp => { const [d, t] = cnt(sp.id, 'body'); return cellM(d, t); }).join('')}</tr>
    <tr><th>Xà mũ</th>${sups.map(sp => { const [d, t] = cnt(sp.id, 'capbeam'); return cellM(d, t); }).join('')}</tr></tbody></table>`;
  const upper = `<table class="mtx"><thead><tr><th></th>${CF.spans.map(sp => `<th data-act="focus" data-val="span:${sp.id}" title="${sp.from}–${sp.to}">${sp.id}</th>`).join('')}</tr></thead><tbody>
    <tr><th>Đúc dầm</th>${CF.spans.map(sp => { const gs = comps.filter(c => c.loc === sp.id && c.type === 'girder'); const d = gs.filter(c => stOf(c.code) !== 'none').length; return `<td class="mc ${d === gs.length ? 'full cast' : d ? 'part cast' : ''}">${d}/${gs.length}</td>`; }).join('')}</tr>
    <tr><th>Lắp dầm</th>${CF.spans.map(sp => { const gs = comps.filter(c => c.loc === sp.id && c.type === 'girder'); return cellM(gs.filter(c => stOf(c.code) === 'done').length, gs.length); }).join('')}</tr>
    <tr><th>Bản mặt cầu</th>${CF.spans.map(sp => { const [d, t] = cnt(sp.id, 'deck'); return cellM(d, t); }).join('')}</tr></tbody></table>`;
  const recent = [];
  for (const c of comps) {
    const p = PROG[c.code], kk = CAST[c.code];
    if (doneAt(p, D) && p.date) recent.push({ c, date: p.date, what: c.type === 'girder' ? 'Lắp dầm' : 'Thi công' });
    if (c.type === 'girder' && doneAt(kk, D) && kk.date) recent.push({ c, date: kk.date, what: 'Đúc dầm' });
  }
  recent.sort((a, b) => b.date.localeCompare(a.date));
  const wk = addDays(D, -6), last7 = recent.filter(r => r.date >= wk).length;
  const late = warns.filter(w => w.level === 'late').length;
  const q = testQty(S.active);
  const tRows = [['Siêu âm (cọc)', q.sa.done, q.sa.total], ['Siêu âm (mặt cắt)', q.sec.done, q.sec.total], ['PDA (cọc)', q.pda.done, q.pda.total], ['Khoan mùn (cọc)', q.km.done, q.km.total]];
  // gộp phần dưới + phần trên vào 1 thẻ "bản đồ tiến độ"
  const lowerMtx = lower.replace('<table class="mtx">', '<table class="mtx sm">'), upperMtx = upper.replace('<table class="mtx">', '<table class="mtx sm">');
  // nhóm ghi nhận gần đây theo ngày
  const byDay = []; for (const r of recent.slice(0, 40)) { const g = byDay.find(x => x.d === r.date); if (g) g.l.push(r); else byDay.push({ d: r.date, l: [r] }); }
  // phần trên: xoay bảng (mỗi nhịp 1 dòng) để vừa khung hẹp
  const upperT = `<table class="mtx sm up"><thead><tr><th>Nhịp</th><th>Đúc dầm</th><th>Lắp dầm</th><th>BMC</th></tr></thead><tbody>${CF.spans.map(sp => {
    const gs = comps.filter(c => c.loc === sp.id && c.type === 'girder'), dc = gs.filter(c => stOf(c.code) !== 'none').length, dl = gs.filter(c => stOf(c.code) === 'done').length, [bd, bt] = cnt(sp.id, 'deck');
    return `<tr><th data-act="focus" data-val="span:${sp.id}" title="${sp.from}–${sp.to}">${sp.id}<small> ${sp.from}–${sp.to}</small></th><td class="mc ${dc === gs.length && gs.length ? 'full cast' : dc ? 'part cast' : ''}">${dc}/${gs.length}</td>${cellM(dl, gs.length)}${cellM(bd, bt)}</tr>`; }).join('')}</tbody></table>`;
  const pdaL = [...pdaSup].map(sid => pdaInfo(S.active, sid));
  const box = (cls, title, body, extra = '') => `<section class="card ovm ${cls}"><h3>${title}</h3><div class="bd">${body}</div>${extra}</section>`;
  $('#tab-overview').innerHTML = `
  <div class="ovx-h">
    <div class="ovx-t"><h2>${esc(CF.name)}</h2><div class="muted small">${esc(CF.km)} · ${CF.supports.length} mố/trụ · ${CF.spans.length} nhịp · ${esc(girderTotalText(CF))} · đến <b>${fmtDate(D)}</b></div></div>
    <div class="ovx-k main"><b>${s.project.toFixed(1)}%</b><span>hoàn thành cầu</span><i class="kb"><i style="width:${s.project}%"></i></i></div>
    <div class="ovx-k"><b>${B.pile.done}<small>/${B.pile.total}</small></b><span>cọc khoan nhồi</span></div>
    <div class="ovx-k"><b>${B.girder.done}<small>/${B.girder.total}</small></b><span>dầm đã lắp${s.yard ? ` · <em>${s.yard} tại bãi</em>` : ''}</span></div>
    <div class="ovx-k"><b>${last7}</b><span>cấu kiện 7 ngày qua</span></div>
    <div class="ovx-k ${late ? 'bad' : warns.length ? 'warn' : 'good'}"><b>${late}</b><span>${late ? 'cảnh báo quá hạn' : 'không quá hạn'}${warns.length - late ? ` · ${warns.length - late} sắp hạn` : ''}</span></div>
  </div>
  <div class="ovg" id="ovg">
    ${box('m-prog', '① Tiến độ hạng mục', prog.map(pRow).join(''), `<div class="ft muted">${esc(CF.girderNote || '')}</div>`)}
    ${box('m-test', '② Thí nghiệm cọc', tRows.map(([n, d, t]) => pRow([n, d, t, '#1f6fd1'])).join('') + (pdaL.length ? `<div class="pda-mini">${pdaL.map(x => `<div><b>PDA ${x.sid}</b> <span>${x.pile ? 'cọc ' + x.pile + (x.src.startsWith('mặc định') ? '*' : '') : 'chưa thi công cọc'}</span><span class="stag ${PDA_ST[x.status][1]}">${x.done ? '✓ ' + fmtDate(x.testDate) : x.due ? 'hạn ' + fmtDate(x.due) : PDA_ST[x.status][0]}</span></div>`).join('')}</div>` : ''))}
    ${box('m-chart', '③ Lũy kế theo thời gian', '<div id="chart" class="chart-sm"></div>')}
    ${box('m-warn', `④ Cảnh báo <span class="cnt ${late ? 'bad' : ''}">${warns.length}</span>`, warnListHTML(warns, false))}
    ${box('m-low', '⑤ Bản đồ tiến độ – phần dưới <span class="muted small">· chạm tên mố/trụ để xem 3D</span>', lowerMtx, `<div class="legend-row"><span><i style="background:${col('done')}"></i>Hoàn thành</span><span><i style="background:color-mix(in srgb,${col('done')} 22%,#fff)"></i>Đang làm</span><span><i style="background:#1f6fd1"></i>Siêu âm / PDA đạt</span><span><i class="lw late"></i>Quá hạn</span><span><i class="lw due"></i>Sắp hạn</span></div>`)}
    ${box('m-up', '⑥ Phần trên theo nhịp', upperT)}
    ${box('m-rec', '⑦ Thi công gần đây', byDay.length ? byDay.map(g => `<div class="rday"><div class="rd">${fmtDate(g.d)}</div>${g.l.map(r => `<div class="rc" data-act="pick" data-code="${r.c.code}"><span class="sw" style="background:${col(r.what === 'Đúc dầm' ? 'cast' : 'done')}"></span><b>${r.c.code}</b><span class="muted">${r.what === 'Thi công' ? esc(CAT_NAME[r.c.cat]) : r.what}</span></div>`).join('')}</div>`).join('') : '<p class="muted">Chưa có cấu kiện nào được ghi nhận.</p>')}
  </div>`;
  fitOverview();
  drawChart($('#chart'));
}

// chia chiều cao còn lại của màn hình cho 2 hàng module bằng nhau
function fitOverview() {
  const g = $('#ovg'); if (!g || !g.offsetParent) return;
  const top = g.getBoundingClientRect().top + window.scrollY;
  const h = Math.max(250, Math.floor((window.innerHeight - top - 22) / 2));
  g.style.setProperty('--rowh', h + 'px');
}
window.addEventListener('resize', () => { if (tab === 'overview') { fitOverview(); const c = $('#chart'); if (c) drawChart(c); } });
function drawChart(host) {
  const gcodes = comps.filter(c => c.type === 'girder').map(c => c.code);
  const series = [
    { name: 'Cọc khoan nhồi', c: '#1f6fd1', codes: comps.filter(c => c.type === 'pile').map(c => c.code), store: PROG },
    { name: 'Thân trụ (đốt)', c: '#7a5cc7', codes: comps.filter(c => c.type === 'body').map(c => c.code), store: PROG },
    { name: 'Dầm đã đúc', c: col('cast'), codes: gcodes, store: CAST },
    { name: 'Dầm đã lắp', c: col('done'), codes: gcodes, store: PROG },
  ].filter(s => s.codes.length);
  const dates = series.flatMap(s => s.codes.map(k => s.store[k]?.done && s.store[k].date).filter(Boolean)).filter(d => d <= D).sort();
  if (!dates.length) { host.innerHTML = '<p class="muted">Chưa có dữ liệu ngày thi công.</p>'; return; }
  const a = addDays(dates[0], -1), b = D, n = Math.max(1, daysBetween(a, b));
  const days = Array.from({ length: n + 1 }, (_, i) => addDays(a, i));
  for (const s of series) {
    const ds = s.codes.map(k => s.store[k]?.done && s.store[k].date).filter(Boolean).sort();
    let j = 0; s.v = days.map(d => { while (j < ds.length && ds[j] <= d) j++; return pct(j, s.codes.length); });
  }
  const mx = Math.max(10, Math.ceil(Math.max(...series.flatMap(s => s.v)) / 10) * 10);
  // vẽ theo đúng kích thước khung để chữ không bị thu nhỏ
  const hw = host.clientWidth, hh = host.clientHeight;
  const W = hw > 200 ? Math.round(hw) : 640, H = hh > 120 ? Math.max(140, Math.round(hh - 34)) : 230, L = 38, R = 12, Tp = 12, Bt = 24;
  const X = i => L + (i / n) * (W - L - R), Y = v => Tp + (1 - v / mx) * (H - Tp - Bt);
  const stepT = Math.max(1, Math.round(n / 6)); const xt = []; for (let i = 0; i <= n; i += stepT) xt.push(i);
  host.innerHTML = `<div class="chart-legend">${series.map(s => `<span><i style="background:${s.c}"></i>${s.name}</span>`).join('')}</div>
  <div class="chart-box"><svg viewBox="0 0 ${W} ${H}" class="chart" role="img" aria-label="Biểu đồ lũy kế">
   ${[0, mx / 2, mx].map(t => `<line x1="${L}" x2="${W - R}" y1="${Y(t)}" y2="${Y(t)}" class="gl"/><text x="${L - 6}" y="${Y(t) + 4}" class="ax" text-anchor="end">${t}%</text>`).join('')}
   ${xt.map(i => `<text x="${X(i)}" y="${H - 8}" class="ax" text-anchor="middle">${fmtDate(days[i]).slice(0, 5)}</text>`).join('')}
   ${series.map(s => `<path d="${s.v.map((v, i) => (i ? 'L' : 'M') + X(i).toFixed(1) + ',' + Y(v).toFixed(1)).join('')}" fill="none" stroke="${s.c}" stroke-width="2"/><circle cx="${X(n)}" cy="${Y(s.v[n])}" r="4" fill="${s.c}" stroke="#fff" stroke-width="2"/>`).join('')}
   <line class="xh" x1="0" x2="0" y1="${Tp}" y2="${H - Bt}" style="display:none"/><rect x="${L}" y="${Tp}" width="${W - L - R}" height="${H - Tp - Bt}" fill="transparent"/></svg><div class="tip" style="display:none"></div></div>`;
  const svg = host.querySelector('svg'), tip = host.querySelector('.tip'), xh = host.querySelector('.xh');
  svg.addEventListener('pointermove', e => {
    const r = svg.getBoundingClientRect();
    const i = Math.max(0, Math.min(n, Math.round(((e.clientX - r.left) / r.width * W - L) / (W - L - R) * n)));
    xh.setAttribute('x1', X(i)); xh.setAttribute('x2', X(i)); xh.style.display = '';
    tip.style.display = 'block';
    tip.innerHTML = `<b>${fmtDate(days[i])}</b><br>` + series.map(s => `${s.name}: ${Math.round(s.v[i] / 100 * s.codes.length)}/${s.codes.length}`).join('<br>');
    tip.style.left = Math.min(r.width - 170, (X(i) / W) * r.width + 10) + 'px'; tip.style.top = '8px';
  });
  svg.addEventListener('pointerleave', () => { tip.style.display = 'none'; xh.style.display = 'none'; });
}

// ================================================================ KHỐI LƯỢNG THÍ NGHIỆM CỌC
let testFilter = '';
const QROWS = [['sa', 'Siêu âm cọc', 'cọc'], ['sec', 'Siêu âm – mặt cắt', 'mặt cắt'], ['pda', 'PDA (1 cọc / mố-trụ chỉ định)', 'cọc'], ['km', 'Khoan mùn', 'cọc']];
const BLUE = '#1f6fd1';
const PDA_ST = { done: ['Đã thí nghiệm', 'ok'], wait: ['Chưa thi công cọc', 'muted'], ok: ['Chưa đến hạn', ''], due: ['Sắp đến hạn', 'due'], late: ['Quá hạn', 'late'] };
function qtyTotals(ids, from, to) {
  const z = () => ({ total: 0, done: 0, period: 0 }), T_ = { built: z(), sa: z(), sec: z(), pda: z(), km: z() };
  for (const id of ids) { const q = testQty(id, from, to); for (const k in T_) for (const f of ['total', 'done', 'period']) T_[k][f] += q[k][f]; }
  return T_;
}
function pdaRowsHTML(ids, compact) {
  const rows = ids.flatMap(id => [...pdaSupportsOf(S.bridges[id].config)].map(sid => ({ id, x: pdaInfo(id, sid) })));
  if (!rows.length) return '<p class="muted">Không có mố/trụ chỉ định PDA.</p>';
  return `<table class="grid compact pdat"><thead><tr>${ids.length > 1 ? '<th>Cầu</th>' : ''}<th>Mố/trụ chỉ định</th><th>Cọc PDA</th><th>Cọc thi công đầu tiên</th><th>Hạn PDA (+${CHECK_RULES.pdaDays} ngày)</th><th>Ngày TN</th><th>Trạng thái</th></tr></thead><tbody>
   ${rows.map(({ id, x }) => { const [t, c] = PDA_ST[x.status]; return `<tr>${ids.length > 1 ? `<td>${esc(S.bridges[id].config.name)}</td>` : ''}<td><b>${esc(x.sid)}</b> <span class="muted small">(${x.sup ? x.sup.piles : 0} cọc)</span></td>
     <td>${x.pile ? `<b>${esc(x.pile)}</b>${compact ? '' : `<div class="tiny muted">${esc(x.src)}</div>`}` : '<span class="muted">–</span>'}</td>
     <td>${x.first ? fmtDate(x.first) : '–'}</td><td>${x.due ? fmtDate(x.due) : '–'}</td><td>${x.testDate ? fmtDate(x.testDate) : '–'}</td>
     <td><span class="stag ${c}">${t}${x.status === 'late' ? ` ${x.days - CHECK_RULES.pdaDays} ngày` : x.status === 'due' ? ` (còn ${CHECK_RULES.pdaDays - x.days} ngày)` : ''}</span></td></tr>`; }).join('')}</tbody></table>`;
}
function renderTests() {
  const inp = (t, k, type = 'text', extra = '') => `<input type="${type}" data-t="${t.id}" data-k="${k}" value="${esc(t[k])}" ${extra}>`;
  const ids = testFilter ? [testFilter] : BRIDGE_IDS;
  const list = S.tests.filter(t => !testFilter || t.bridge === testFilter);
  const bn = id => S.bridges[id]?.config.name || id;
  const TT = qtyTotals(ids), warns = ids.flatMap(id => warningsFor(id)), late = warns.filter(w => w.level === 'late').length;
  const kpi = (label, o, sub) => `<div class="kpi sm"><div class="k-l">${label}</div><div class="k-v">${o.done.toLocaleString('vi-VN')}<small>/${o.total.toLocaleString('vi-VN')}</small></div>${bar(pct(o.done, o.total), BLUE)}<div class="k-s">${Math.round(pct(o.done, o.total))}%${sub ? ' · ' + sub : ''}</div></div>`;
  $('#tab-tests').innerHTML = `
  <div class="page-h"><div><h2>Siêu âm / PDA / khoan mùn cọc – khối lượng thí nghiệm</h2><div class="muted">Thực hiện / tổng số · số liệu đến ngày <b>${fmtDate(D)}</b></div></div>
   <select id="testFilter"><option value="">Tất cả ${NB()} cầu</option>${BRIDGE_IDS.map(id => `<option value="${id}" ${id === testFilter ? 'selected' : ''}>${esc(bn(id))}</option>`).join('')}</select></div>
  <div class="sum-top">
    ${kpi('Cọc đã thi công', TT.built)}${kpi('Siêu âm (cọc)', TT.sa)}${kpi('Siêu âm (mặt cắt)', TT.sec)}${kpi('PDA (cọc)', TT.pda)}${kpi('Khoan mùn (cọc)', TT.km)}
    <div class="kpi warnk ${late ? 'has' : ''}"><div class="k-l">Cảnh báo quá hạn</div><div class="k-v">${late}</div><div class="k-s">sắp đến hạn ${warns.length - late}</div></div>
  </div>
  <div class="card"><h3>1. Khối lượng thí nghiệm theo cầu <span class="muted small">(thực hiện / tổng số)</span></h3>
   <div class="tbl-wrap"><table class="grid sum2"><thead><tr><th class="c">STT</th><th>Công trình</th><th>Cọc đã thi công</th><th class="g3">Siêu âm (cọc)</th><th class="g3">Siêu âm (mặt cắt)</th><th class="g3">PDA (cọc)</th><th class="g3">Khoan mùn (cọc)</th><th class="c">Cảnh báo</th></tr></thead><tbody>
   ${ids.map(id => { const q = testQty(id), c = S.bridges[id].config, w = warningsFor(id), wl = w.filter(x => x.level === 'late').length;
     return `<tr class="click ${id === S.active ? 'hl' : ''}" data-act="openBridge" data-id="${id}"><td class="c muted">${c.stt}</td><td class="name"><b>${esc(c.name)}</b><div class="small muted">PDA: ${esc(c.pda.join(', ') || 'không chỉ định')} · KM: ${c.khoanMun.total} cọc</div></td>
     <td>${cellP(q.built.done, q.built.total)}</td><td>${cellP(q.sa.done, q.sa.total, BLUE)}</td><td>${cellP(q.sec.done, q.sec.total, BLUE)}</td><td>${cellP(q.pda.done, q.pda.total, BLUE)}</td><td>${cellP(q.km.done, q.km.total, BLUE)}</td>
     <td class="c">${w.length ? `<span class="wbadge ${wl ? 'late' : 'due'}">${wl ? '⚠ ' + wl : '⏳ ' + w.length}</span>` : '<span class="okmark">✔</span>'}</td></tr>`; }).join('')}</tbody>
   ${ids.length > 1 ? `<tfoot><tr><td></td><td><b>Toàn dự án</b></td>${['built', 'sa', 'sec', 'pda', 'km'].map(k => `<td>${cellP(TT[k].done, TT[k].total, k === 'built' ? '' : BLUE)}</td>`).join('')}<td class="c"><b>${late}</b></td></tr></tfoot>` : ''}</table></div>
   <p class="small muted">Siêu âm: tổng = số cọc; mặt cắt = số cọc × số mặt cắt/cọc theo bảng tổng hợp (6 hoặc 3). Khoan mùn: tổng theo bảng, dùng để cảnh báo tiến độ (số cọc khoan mùn phải theo kịp tỷ lệ cọc đã thi công). Nhập số liệu ở tab <b>Nhập tiến độ → Cọc khoan nhồi</b>.</p></div>
  <div class="card"><h3>2. Vị trí cọc thí nghiệm PDA</h3>
   <p class="small muted">Nguyên tắc: 1 cọc / 1 mố-trụ chỉ định. Khi chưa có vị trí chính xác, cọc PDA <b>mặc định là cọc thi công đầu tiên</b> của mố/trụ đó; khi có hồ sơ, nhập "Tên cọc thí nghiệm" ở bảng 4 để thay bằng vị trí thực tế.</p>
   <div class="tbl-wrap">${pdaRowsHTML(ids)}</div></div>
  <div class="card"><h3>3. Cảnh báo chậm thí nghiệm (${warns.length})</h3>${warnListHTML(warns, ids.length > 1)}</div>
  <details class="card"><summary><h3 style="display:inline">4. Chỉ tiêu &amp; hồ sơ thí nghiệm PDA (${list.length} dòng)</h3></summary>
   <div class="tbl-actions"><button class="btn" data-act="testAdd">＋ Thêm dòng (${esc(bn(testFilter || S.active))})</button></div>
   <div class="tbl-wrap"><table class="grid tests"><thead><tr>
    <th>Cầu</th><th>Vị trí</th><th>Đường kính cọc (m)</th><th>Số lượng cọc thí nghiệm (cọc)</th><th>Nội lực lớn nhất (kN)</th><th>Tải trọng thí nghiệm cọc (kN)</th><th>Sức chịu tải theo đất nền (kN)</th><th>Phương pháp thí nghiệm</th>
    <th class="sep">Tên cọc thí nghiệm</th><th>Ngày thí nghiệm</th><th>Đơn vị thực hiện</th><th>Kết quả thí nghiệm</th><th>Trạng thái hồ sơ</th><th>Ghi chú</th><th></th></tr></thead>
    <tbody>${list.map(t => `<tr><td class="nowrap"><b>${esc(bn(t.bridge))}</b></td>
      <td>${inp(t, 'loc', 'text', 'size="6"')}</td><td>${inp(t, 'dia', 'text', 'size="6"')}</td><td>${inp(t, 'count', 'number', 'min="0" style="width:70px"')}</td>
      <td>${inp(t, 'noiLuc', 'number', 'step="any"')}</td><td>${inp(t, 'taiTrongTN', 'number', 'step="any"')}</td><td>${inp(t, 'sucChiuTai', 'number', 'step="any"')}</td><td>${inp(t, 'method', 'text', 'size="5"')}</td>
      <td class="sep">${inp(t, 'pileCode', 'text', `placeholder="${esc(pdaInfo(t.bridge, [...pdaSupportsOf(S.bridges[t.bridge].config)].find(x => x === t.loc || x === (t.loc || '').replace(/-(T|P)$/, '')) || '').pile || 'VD: C14')}" size="8"`)}</td><td>${inp(t, 'testDate', 'date')}</td><td>${inp(t, 'unitOrg')}</td>
      <td>${inp(t, 'result', 'text', 'placeholder="Nhập kết quả"')}</td>
      <td><select data-t="${t.id}" data-k="docStatus">${DOC_STATUS.map(d => `<option ${d === t.docStatus ? 'selected' : ''}>${d}</option>`).join('')}</select></td>
      <td>${inp(t, 'note')}</td><td><button class="btn xs ghost danger" data-act="testDel" data-id="${t.id}">🗑</button></td></tr>`).join('') || '<tr><td colspan="15" class="muted center">Không có cọc thử PDA trong bảng tổng hợp cho cầu này.</td></tr>'}</tbody></table></div></details>`;
}

// ================================================================ THÍ NGHIỆM HẰNG NGÀY – lịch nén mẫu bê tông
// ngày lấy mẫu = ngày đổ bê tông cấu kiện (dầm: ngày đúc tại bãi); nén 3 ngày chỉ áp dụng cho dầm
const DY = { from: '', to: '', mode: 'due', bridge: '' };
function concreteSamples(id) {
  const b = S.bridges[id];
  if (b.config.type === 'tunnel') {
    const out = [], t = todayISO(), add = (item, code, d) => { if (d && d <= t) out.push({ c: null, item, code, d, d3: '', d7: addDays(d, 7), d28: addDays(d, 28) }); };
    for (const bl of layoutBlocks(b.config)) if (!bl.pre) { const e = b.prog[bl.code]; if (e?.done) add('Bê tông vỏ hầm', bl.name, e.date); }
    for (const [k, n] of [['btmd', 'Bê tông mặt đường'], ['ctb', 'CTB']]) for (const e of Object.values(b[k] || {})) add(n, `${fmtKm(Math.min(e.from, e.to), 0)} – ${fmtKm(Math.max(e.from, e.to), 0)} (${Math.abs(e.to - e.from).toFixed(0)} m)`, e.date);
    return out;
  }
  const m = id === S.active ? { comps } : modelOf(id), out = [];
  for (const c of m.comps) {
    const isG = c.type === 'girder', e = isG ? b.cast[c.code] : b.prog[c.code];
    if (!e?.done || !e.date || e.date > todayISO()) continue;
    const d = e.date;
    out.push({ c, item: isG ? 'Dầm' : CAT_NAME[c.cat], code: c.code, d, d3: isG ? addDays(d, 3) : '', d7: addDays(d, 7), d28: addDays(d, 28) });
  }
  return out;
}
function dailyData() {
  const inR = x => x && x >= DY.from && x <= DY.to;
  const ids = DY.bridge ? [DY.bridge] : BRIDGE_IDS;
  return ids.map(id => {
    let L = concreteSamples(id);
    if (DY.mode === 'due') L = L.filter(r => inR(r.d3) || inR(r.d7) || inR(r.d28));
    else L = L.filter(r => r.d28 >= DY.from);           // lịch nén còn lại (chưa qua tuổi 28 ngày)
    const firstDue = r => [r.d3, r.d7, r.d28].filter(x => x && (DY.mode === 'due' ? inR(x) : x >= DY.from)).sort()[0] || r.d28;
    L.sort((a, b) => firstDue(a).localeCompare(firstDue(b)) || a.d.localeCompare(b.d) || a.code.localeCompare(b.code, 'vi', { numeric: true }));
    return { id, name: S.bridges[id].config.name, L, n3: L.filter(r => inR(r.d3)).length, n7: L.filter(r => inR(r.d7)).length, n28: L.filter(r => inR(r.d28)).length };
  }).filter(g => g.L.length);
}
const dyLabel = () => DY.from === DY.to ? 'ngày ' + fmtDate(DY.from) : `từ ${fmtDate(DY.from)} đến ${fmtDate(DY.to)}`;
function renderDaily() {
  if (!DY.from) DY.from = DY.to = todayISO();
  const G = dailyData(), t = todayISO();
  const tot = k => G.reduce((a, g) => a + g[k], 0);
  const cell = (x, isG) => {
    if (!x) return `<td class="c muted">${isG === false ? '' : ''}</td>`;
    const hit = x >= DY.from && x <= DY.to;
    return `<td class="c ${hit ? 'hit' : x < t ? 'past' : ''}">${hit ? '<b>' + fmtDate(x) + '</b>' : fmtDate(x)}</td>`;
  };
  $('#tab-daily').innerHTML = `
  <div class="print-only dy-ph"><img src="${$('#hdrLogo').src}" alt=""><div><div class="rp-lab">${esc(S.project.orgReport || '')}</div><h2>DANH SÁCH MẪU BÊ TÔNG ĐẾN TUỔI NÉN – ${esc(dyLabel().toUpperCase())}</h2><div>${esc(S.project.projectName)}</div></div></div>
  <div class="page-h no-print"><div><h2>Thí nghiệm hằng ngày – lịch nén mẫu bê tông</h2><div class="muted">${TUNP() ? 'Ngày lấy mẫu = ngày đổ bê tông vỏ hầm (theo block), ngày thi công CTB / bê tông mặt đường (theo đoạn). Nén 7 và 28 ngày.' : 'Ngày lấy mẫu = ngày thi công cấu kiện (dầm: ngày đúc). Nén 3 ngày chỉ áp dụng cho dầm; 7 và 28 ngày cho mọi cấu kiện.'}</div></div></div>
  <div class="card no-print dy-bar">
    <div class="fg"><span class="fl">Chế độ xem</span><span class="seg">${[['due', 'Mẫu đến tuổi nén'], ['all', 'Toàn bộ lịch nén còn lại']].map(([k, n]) => `<button data-act="dyMode" data-k="${k}" class="${DY.mode === k ? 'on' : ''}">${n}</button>`).join('')}</span></div>
    <div class="fg"><span class="fl">${DY.mode === 'due' ? 'Ngày nén' : 'Tính từ ngày'}</span><div class="row">
      <input type="date" id="dyFrom" value="${DY.from}" title="Từ ngày">${DY.mode === 'due' ? `<span class="arr">→</span><input type="date" id="dyTo" value="${DY.to}" title="Đến ngày">` : ''}
      <span class="seg">${[['0', 'Hôm nay'], ['1', 'Ngày mai'], ['7', '7 ngày tới']].map(([k, n]) => `<button data-act="dyQuick" data-k="${k}">${n}</button>`).join('')}</span></div></div>
    <div class="fg"><span class="fl">${TUNP() ? 'Ống hầm' : 'Cầu'}</span><select id="dyBridge"><option value="">Tất cả ${TUNP() ? 'ống hầm' : NB() + ' cầu'}</option>${BRIDGE_IDS.map(id => `<option value="${id}" ${id === DY.bridge ? 'selected' : ''}>${esc(S.bridges[id].config.name)}</option>`).join('')}</select></div>
    <div class="fg act"><span class="fl">Xuất danh sách</span><div class="row"><button class="btn ghost" data-act="dyXlsx">⬇ Excel</button><button class="btn" data-act="dyPrint">🖨️ In</button></div></div>
  </div>
  <div class="dy-kpis">
    <div><b>${G.reduce((a, g) => a + g.L.length, 0)}</b><span>${DY.mode === 'due' ? 'cấu kiện có mẫu đến tuổi nén' : 'cấu kiện còn lịch nén'}</span></div>
    ${TUNP() ? '' : `<div class="k3"><b>${tot('n3')}</b><span>tổ mẫu nén 3 ngày (dầm)</span></div>`}
    <div class="k7"><b>${tot('n7')}</b><span>tổ mẫu nén 7 ngày</span></div>
    <div class="k28"><b>${tot('n28')}</b><span>tổ mẫu nén 28 ngày</span></div>
    <div class="dl"><span>Kỳ nén</span><b>${esc(dyLabel())}</b></div>
  </div>
  ${G.length ? G.map(g => `<div class="card dy-card"><h3>${esc(g.name)} <span class="muted small">· ${g.L.length} cấu kiện${DY.mode === 'due' ? ` · nén 3N: ${g.n3} · 7N: ${g.n7} · 28N: ${g.n28}` : ''}</span></h3>
    <div class="tbl-wrap"><table class="grid compact dyt"><thead><tr><th class="c">STT</th><th>Hạng mục</th><th>${TUNP() ? 'Block / đoạn' : 'Cấu kiện'}</th><th class="c">Ngày lấy mẫu</th>${TUNP() ? '' : '<th class="c">Nén 3 ngày<br><small>(dầm)</small></th>'}<th class="c">Nén 7 ngày</th><th class="c">Nén 28 ngày</th></tr></thead>
    <tbody>${g.L.map((r, i) => `<tr><td class="c">${i + 1}</td><td>${esc(r.item)}</td><td><b>${esc(r.code)}</b></td><td class="c">${fmtDate(r.d)}</td>${TUNP() ? '' : r.d3 ? cell(r.d3) : '<td class="c muted">–</td>'}${cell(r.d7)}${cell(r.d28)}</tr>`).join('')}</tbody></table></div></div>`).join('')
    : `<div class="card"><p class="muted">Không có mẫu nào ${DY.mode === 'due' ? 'đến tuổi nén ' + esc(dyLabel()) : 'còn lịch nén'}${DY.bridge ? ' ở cầu này' : ''}.</p></div>`}
  <p class="small muted dy-note">Ô <span class="hit-k">tô đậm</span> = ngày nén nằm trong kỳ đang xem; chữ xám = ngày đã qua. Dữ liệu lấy từ ngày thi công${TUNP() ? '' : ' / ngày đúc dầm'} nhập ở tab Nhập tiến độ.</p>`;
}
function dailyXlsx() {
  const G = dailyData(), inR = x => x && x >= DY.from && x <= DY.to;
  const rows = [['Cầu', 'STT', 'Hạng mục', 'Cấu kiện', 'Ngày lấy mẫu', 'Nén 3 ngày (dầm)', 'Nén 7 ngày', 'Nén 28 ngày', 'Nén trong kỳ']];
  for (const g of G) g.L.forEach((r, i) => rows.push([g.name, i + 1, r.item, r.code, fmtDate(r.d), r.d3 ? fmtDate(r.d3) : '', fmtDate(r.d7), fmtDate(r.d28), [inR(r.d3) && '3 ngày', inR(r.d7) && '7 ngày', inR(r.d28) && '28 ngày'].filter(Boolean).join(', ')]));
  const head = [[`DANH SÁCH MẪU BÊ TÔNG ${DY.mode === 'due' ? 'ĐẾN TUỔI NÉN – ' + dyLabel().toUpperCase() : 'CÒN LỊCH NÉN (từ ' + fmtDate(DY.from) + ')'}`], [S.project.projectName], []];
  download(`lich-nen-mau_${DY.from.replace(/-/g, '')}${DY.to !== DY.from ? '-' + DY.to.replace(/-/g, '') : ''}.xlsx`, toXLSX([{ name: 'Lich nen mau', rows: [...head, ...rows], widths: [22, 6, 18, 16, 13, 15, 13, 13, 18] }]));
}

// ================================================================ DỰ ÁN HẦM – giao diện
const TUNP = () => S?.project?.type === 'tunnel';             // dự án hầm (toàn dự án)
// loại hạng mục đang chọn: cầu | hầm | đường (dự án cầu có thể kèm hầm, đường – XIDS)
const KIND = (c = CF) => c?.type === 'road' ? 'road' : (TUNP() || c?.type === 'tunnel') ? 'tunnel' : 'bridge';
const LIN = () => KIND() !== 'bridge';                                  // hạng mục theo tuyến (hầm, đường)
const ROADK = () => KIND() === 'road';
const MIXED = () => !TUNP() && XIDS.length > 0;
// ống hầm phụ (hầm phải) đi kèm ống chính (hầm trái) – hiển thị chung 1 hạng mục "Hầm An Khê"
const isSec = id => S.bridges[id]?.config?.side === 'P' && !!S.bridges[id].config.twin;
const PRIM = id => isSec(id) ? S.bridges[id].config.twin : id;
const TUBES = id => { const c = S.bridges[PRIM(id)]?.config; return c?.twin && S.bridges[c.twin] ? [PRIM(id), c.twin] : [id]; };
const withTwins = keys => keys.flatMap(k => /(^|:)AK$/.test(k) ? [k, k + '2'] : [k]);
const XOF = kind => XIDS.filter(id => KIND(S.bridges[id]?.config) === kind && !isSec(id));
// gộp số liệu 2 ống thành 1 hạng mục (khối lượng cộng dồn)
function combState(list) {
  if (list.length === 1) return list[0];
  const a = list[0], Q = {};
  for (const k of a.items) Q[k] = list.reduce((o, s2) => { const x = s2.Q[k]; return { total: o.total + (x.total || 0), done: o.done + (x.done || 0), len: o.len + x.len, doneLen: o.doneLen + x.doneLen, periodLen: o.periodLen + (x.periodLen || 0), days: Math.max(o.days, x.days || 0), n: o.n + (x.n || 0) }; }, { total: 0, done: 0, len: 0, doneLen: 0, periodLen: 0, days: 0, n: 0 });
  const st = { ...a, Q, len: list.reduce((o, x) => o + x.len, 0), tubes: list };
  st.pct = k => Q[k]?.len ? 100 * Q[k].doneLen / Q[k].len : 0;
  st.project = a.items.reduce((o, k) => o + st.pct(k), 0) / a.items.length;
  return st;
}
const tubeState = (id, from = '', to = '') => tunnelState(S.bridges[id].config, S.bridges[id], D, from, to);
const groupState = (id, from, to) => combState(TUBES(id).map(t => tubeState(t, from, to)));
// nút chọn ống hầm đang thao tác (nhập liệu, 3D)
const tubeSwHTML = () => CF?.twin && S.bridges[CF.twin] ? `<div class="tg"><span class="tl">Ống hầm</span><span class="seg">${TUBES(S.active).map(id => `<button data-act="tube" data-v="${id}" class="${id === S.active ? 'on' : ''}">${esc(S.bridges[id].config.tubeName || S.bridges[id].config.name)}</button>`).join('')}</span></div>` : '';
const tRow = ([n, d, t, c, dt, tt]) => `<div class="prow"><span class="pn">${n}</span><span class="pb"><i style="width:${pct(d, t)}%;background:${c || col('done')}"></i></span><span class="pv"><b>${dt ?? d}</b>/${tt ?? t}</span><span class="pp">${Math.round(pct(d, t))}%</span></div>`;
let TV = null, TST = null, TSEL = null;
const TW = { len: 0, at: null, view: 'iso' };          // khung xem 3D: len = 0 → toàn hầm
const TF = { q: '', st: '' };                           // lọc bảng block
const COLS = (c = CF) => ({ ...RCOL, wp: TCOL.wp, lining: TCOL.lining, btmd: TCOL.btmd, exc: TCOL.exc, shot: TCOL.shotOn, ctb: c?.type === 'road' ? RCOL.ctb : TCOL.ctb });
const TCOLS = () => COLS(CF);
const TI = (c = CF) => itemsOf(c);                       // hạng mục của hầm / đường đang chọn
const TK = (c = CF) => itemsOf(c).map(x => x[0]);
const NM = k => TNAME[k].replace(/ \(.*\)/, '');
const LNAME = () => ROADK() ? 'tuyến' : 'hầm';
const TUNIT = { wp: 'm', lining: 'm', ctb: 'm', btmd: 'm' };
let TVt = null, TVr = null;
function tunnelBuild() {
  const pick = code => { TSEL = code; TV.update(TST, TSEL); if (tab === 't3d') renderT3DSide(); };
  const need = ROADK() ? 'road' : 'tunnel';
  if (!M3[need]) { load3d(need).then(() => { tunnelBuild(); if (tab === 't3d') render(); }).catch(() => toast('Không tải được mô hình 3D – kiểm tra kết nối mạng.')); return; }
  if (ROADK()) TV = TVr ||= new M3.road.RoadViewer(pick); else TV = TVt ||= new M3.tunnel.TunnelViewer(pick);
  if (TV) TV.ctrOn = CTR_ON();
  apply3D();
  // ống hầm song song (Hầm An Khê: hầm trái / hầm phải) – vẽ cùng khung, cách tim theo cfg.gap
  if (!ROADK()) { const tw = CF.twin && S.bridges[CF.twin]; TV.setTwin(tw ? { cfg: tw.config, blocks: layoutBlocks(tw.config), x: -(CF.gap || 30), name: tw.config.tubeName || tw.config.name, stFn: () => tunnelState(tw.config, S.bridges[CF.twin], D) } : null); }
  for (const v of [TVt, TVr]) if (v && v !== TV) v.dom.remove();
  TV.build(CF, ROADK() ? [] : layoutBlocks(CF));
  if (TW.len) TV.setRange(TW.at - TW.len / 2, TW.at + TW.len / 2);
  if (tab === 't3d') TV.attach($('#host-t3d'));
}
const tBlocks = () => TST?.blocks || layoutBlocks(CF);
const preLen = c => c.pres?.length ? c.pres.reduce((a, p) => a + p.to - p.from, 0) : (c.pre?.len || 0);
const preTxt = c => c.pres?.length ? c.pres.map(p => `${fmtKm(p.from)} – ${fmtKm(p.to)}`).join('; ') : c.pre?.len ? `${fmtM(c.pre.len, 2)} m ở ${c.pre.at === 'end' ? 'cuối' : 'đầu'} hầm` : '';
const preCodes = c => layoutBlocks(c).filter(b => b.pre).map(b => b.code);
const fmtM = (v, d = 1) => (+v || 0).toLocaleString('vi-VN', { minimumFractionDigits: d, maximumFractionDigits: d });
function tKpiHTML(st) {
  const Q = st.Q, k = (key, extra) => `<div class="ovx-k"><b>${st.pct(key).toFixed(1)}%</b><span>${NM(key)} · ${fmtM(Q[key].doneLen)}/${fmtM(Q[key].len, 0)} m${extra || ''}</span><i class="kb t" style="--c:${TCOLS()[key]}"><i style="width:${st.pct(key)}%"></i></i></div>`;
  return `<div class="ovx-k main"><b>${st.project.toFixed(1)}%</b><span>hoàn thành TB ${st.items.length} hạng mục</span><i class="kb"><i style="width:${st.project}%"></i></i></div>
    ${st.items.map(key => k(key, isBlockItem(key) ? ` · ${Q[key].done}/${Q[key].total} block` : '')).join('')}`;
}
// chuỗi sự kiện thi công (ngày, hạng mục, khối lượng m, vị trí)
function tEvents(id = S.active) {
  const b = S.bridges[id], cfg = b.config, ev = [];
  const ks = TK(cfg);
  if (cfg.type !== 'road') for (const bl of layoutBlocks(cfg)) for (const [k, store] of [['lining', b.prog], ['wp', b.wp || {}]]) { if (!ks.includes(k)) continue; const e = store[bl.code]; if (e?.done && e.date) ev.push({ d: e.date, k, m: bl.e - bl.s, where: bl.name, code: bl.code }); }
  for (const k of ks.filter(k => !isBlockItem(k))) for (const [eid, e] of Object.entries(b[k] || {})) ev.push({ d: e.date, k, m: Math.abs(e.to - e.from), where: `${fmtKm(Math.min(e.from, e.to), 0)} – ${fmtKm(Math.max(e.from, e.to), 0)}`, id: eid });
  return ev.filter(e => e.d && e.d <= D).sort((a, b) => b.d.localeCompare(a.d));
}
function renderTOver() {
  // hầm nhiều ống (Hầm An Khê: trái + phải) → 1 hạng mục, khối lượng cộng dồn
  const tubes = TUBES(S.active), sts = tubes.map(id => id === S.active ? TST : tubeState(id)), st = combState(sts), cfg = S.bridges[tubes[0]].config;
  const tn = id => S.bridges[id].config.tubeName || S.bridges[id].config.name;
  const ev = tubes.flatMap(id => tEvents(id).map(e => tubes.length > 1 ? { ...e, where: tn(id) + ' · ' + e.where } : e));
  const warns = tubes.flatMap((id, i) => tunnelWarnings(S.bridges[id].config, sts[i]).map(w => tubes.length > 1 ? { ...w, text: tn(id) + ': ' + w.text } : w));
  const last7 = ev.filter(e => e.d >= addDays(D, -6));
  // sản lượng 14 ngày gần nhất (m/ngày) – cột nhóm
  const days = Array.from({ length: 14 }, (_, i) => addDays(D, i - 13));
  const TIT = TI(cfg);
  const per = days.map(d => Object.fromEntries(TIT.map(([k]) => [k, ev.filter(e => e.d === d && e.k === k).reduce((a, e) => a + e.m, 0)])));
  const mx = Math.max(12, ...per.flatMap(o => Object.values(o)));
  const CW = 560, CH = 200, L = 34, Bt = 22, Tp = 8, cw = (CW - L - 6) / 14, bw = (cw - 6) / TIT.length;
  const Y = v => Tp + (1 - v / mx) * (CH - Tp - Bt);
  const c1 = `<svg viewBox="0 0 ${CW} ${CH}" class="sc-svg">${[0, mx / 2, mx].map(t => `<line x1="${L}" x2="${CW - 4}" y1="${Y(t)}" y2="${Y(t)}" class="gl"/><text x="${L - 4}" y="${Y(t) + 4}" text-anchor="end" class="ax">${Math.round(t)}</text>`).join('')}
    ${per.map((o, i) => `<g class="hov"><title>${fmtDate(days[i])}\n${TIT.map(([k, n]) => `${n}: ${fmtM(o[k])} m`).join('\n')}</title>${TIT.map(([k], j) => o[k] ? `<rect x="${L + i * cw + 3 + j * bw}" y="${Y(o[k])}" width="${bw - 1}" height="${CH - Bt - Y(o[k])}" fill="${TCOLS()[k]}"/>` : '').join('')}<rect x="${L + i * cw}" y="${Tp}" width="${cw}" height="${CH - Tp - Bt}" fill="transparent"/>${i % 2 ? '' : `<text x="${L + i * cw + cw / 2}" y="${CH - 6}" text-anchor="middle" class="ax">${fmtDate(days[i]).slice(0, 5)}</text>`}</g>`).join('')}</svg>`;
  // lũy kế (%) theo thời gian
  const evA = ev.slice().sort((a, b) => a.d.localeCompare(b.d));
  let c2 = '<p class="muted small">Chưa có số liệu thi công có ngày.</p>';
  if (evA.length) {
    const a = addDays(evA[0].d, -1), n = Math.max(1, daysBetween(a, D)), step = Math.max(1, Math.ceil(n / 60));
    const ds = []; for (let i = 0; i <= n; i += step) ds.push(addDays(a, i)); if (ds[ds.length - 1] !== D) ds.push(D);
    const pre = Object.fromEntries(TIT.map(([k]) => [k, isBlockItem(k) ? st.blocks.filter(b => b.pre && st[k].get(b.code)).reduce((x, b) => x + b.e - b.s, 0) : 0]));
    const ser = TIT.map(([k]) => ({ k, v: ds.map(d => { if (!isBlockItem(k)) return 100 * tubes.reduce((x, id) => x + segLen(mergeSegs(Object.values(S.bridges[id][k] || {}).filter(e => e.date <= d).map(e => [e.from, e.to]), cfg.ch0, cfg.ch1)), 0) / st.len; return 100 * (pre[k] + evA.filter(e => e.k === k && e.d <= d).reduce((x, e) => x + e.m, 0)) / st.len; }) }));
    const m3 = Math.max(10, Math.ceil(Math.max(...ser.flatMap(x => x.v)) / 10) * 10);
    const X = i => L + i / (ds.length - 1 || 1) * (CW - L - 8), Y2 = v => Tp + (1 - v / m3) * (CH - Tp - Bt);
    c2 = `<svg viewBox="0 0 ${CW} ${CH}" class="sc-svg">${[0, m3 / 2, m3].map(t => `<line x1="${L}" x2="${CW - 4}" y1="${Y2(t)}" y2="${Y2(t)}" class="gl"/><text x="${L - 4}" y="${Y2(t) + 4}" text-anchor="end" class="ax">${t}%</text>`).join('')}
      ${[0, ds.length - 1].map(i => `<text x="${X(i)}" y="${CH - 6}" text-anchor="${i ? 'end' : 'start'}" class="ax">${fmtDate(ds[i])}</text>`).join('')}
      ${ser.map(x => `<path d="${x.v.map((v, i) => (i ? 'L' : 'M') + X(i).toFixed(1) + ',' + Y2(v).toFixed(1)).join('')}" fill="none" stroke="${TCOLS()[x.k]}" stroke-width="2"/><circle cx="${X(ds.length - 1)}" cy="${Y2(x.v[x.v.length - 1])}" r="4" fill="${TCOLS()[x.k]}" stroke="#fff" stroke-width="2"><title>${TNAME[x.k]}: ${x.v[x.v.length - 1].toFixed(1)}%</title></circle>`).join('')}</svg>`;
  }
  const leg = `<div class="chart-legend">${TIT.map(([k, n]) => `<span><i style="background:${TCOLS()[k]}"></i>${n.replace(/ \(.*\)/, '')}</span>`).join('')}</div>`;
  const byDay = []; for (const r of ev.slice(0, 60)) { const g = byDay.find(x => x.d === r.d); if (g) g.l.push(r); else byDay.push({ d: r.d, l: [r] }); }
  const multi = TUNP() && BRIDGE_IDS.length > 1;
  const C = TCOLS(), rd = cfg.type === 'road', u = v => rd ? fmtM(v / 1000, 2) : fmtM(v, 0), U = rd ? 'km' : 'm';
  const info = rd ? `<table class="grid compact kv"><tbody><tr><td>Lý trình</td><td>${esc(cfg.km)}</td></tr><tr><td>Chiều dài tuyến</td><td>${fmtM((cfg.ch1 - cfg.ch0) / 1000, 2)} km</td></tr><tr><td>Tính khối lượng</td><td><b>${fmtM(st.len / 1000, 2)} km</b></td></tr></tbody></table>
      <div class="small"><b>Không tính (${(cfg.excl || []).length} công trình):</b></div><div class="ex-list">${(cfg.excl || []).map(x => `<span>${x.kind === 'tunnel' ? '🚇' : '🌉'} ${esc(x.name)} <small class="muted">${fmtKm(x.from, 0)}–${fmtKm(x.to, 0)}</small></span>`).join('')}</div>`
    : `<table class="grid compact kv"><tbody><tr><td>Lý trình</td><td>${esc(cfg.km)}</td></tr><tr><td>Chiều dài</td><td><b>${tubes.length > 1 ? `${tubes.length} ống × ${fmtM(cfg.ch1 - cfg.ch0, 0)} m` : fmtM(st.len, 2) + ' m'}</b></td></tr><tr><td>Block vỏ hầm</td><td>${st.blocks.filter(b => !b.pre).length} block${preLen(cfg) ? ` + ${fmtM(preLen(cfg), 2)} m đã TC trước` : ''}</td></tr>
      <tr><td>Vỏ hầm đã đổ</td><td>${st.Q.lining ? `${st.Q.lining.done}/${st.Q.lining.total} block` : '–'}</td></tr>${tubes.map((id, i) => `<tr><td>Mặt đào${tubes.length > 1 ? ' – ' + esc(tn(id)) : ''}</td><td>${sts[i].exc?.length ? sts[i].exc.map(x => fmtKm(x[1], 0)).join(', ') : 'chưa đào'}</td></tr>`).join('')}${tubes.length > 1 ? `<tr><td>Ngách ngang</td><td>${(cfg.cross || []).length} ngách</td></tr>` : ''}</tbody></table>${cfg.blocksNote ? `<p class="tiny muted">${esc(cfg.blocksNote)}</p>` : ''}`;
  $('#tab-tover').innerHTML = `
  <div class="lov-head">
    <div class="lov-t"><div class="tiny muted">${esc(S.project.shortName || S.project.projectName)}</div><h2>${rd ? '🛣️' : '🚇'} ${esc(cfg.name)}</h2><div class="muted small">${esc(cfg.km)} · ${rd ? `${fmtM(st.len / 1000, 2)} km tính khối lượng` : tubes.length > 1 ? `${tubes.length} ống × ${fmtM(cfg.ch1 - cfg.ch0, 0)} m, ${(cfg.cross || []).length} ngách ngang` : `${fmtM(st.len, 0)} m`} · đến <b>${fmtDate(D)}</b></div></div>
    <div class="lov-main"><b>${st.project.toFixed(1)}%</b><span>hoàn thành trung bình ${st.items.length} hạng mục</span><i class="kb"><i style="width:${st.project}%"></i></i></div>
  </div>
  <div class="lov-kpis" style="--n:${st.items.length}">${TIT.map(([k]) => `<div class="lk" style="--c:${C[k]}"><span class="lk-n">${NM(k)}</span><b>${st.pct(k).toFixed(1)}<small>%</small></b><span class="lk-v">${u(st.Q[k].doneLen)} / ${u(st.Q[k].len)} ${U}${isBlockItem(k) ? ` · ${st.Q[k].done}/${st.Q[k].total} block` : ''}</span><i class="lk-b"><i style="width:${st.pct(k)}%"></i></i></div>`).join('')}</div>
  <section class="card tstrip-card"><h3>Sơ đồ tiến độ dọc ${LNAME()} <span class="muted small">· ${rd ? 'lớp trên cùng ở hàng trên; vùng xám = cầu, hầm (không tính)' : 'duỗi thẳng theo lý trình'} · rê chuột để xem đoạn</span></h3>${tubes.map((id, i) => (tubes.length > 1 ? `<div class="tube-h">${esc(tn(id))}</div>` : '') + stripSVG(S.bridges[id].config, sts[i], C, { w: 1500, rowH: tubes.length > 1 ? 16 : 20, labelW: 150 })).join('')}</section>
  <div class="lov-grid">
    <section class="card ovm"><h3>Khối lượng hạng mục <span class="muted small">(${U})</span></h3><div class="bd">
      <table class="grid compact lq"><thead><tr><th>Hạng mục</th><th class="r">Đã TC</th><th class="r">Còn lại</th><th class="r">${rd ? 'Ngày TC' : 'Ngày / block'}</th></tr></thead><tbody>
      ${TIT.map(([k]) => `<tr><td><i class="sw" style="background:${C[k]}"></i>${NM(k)}</td><td class="r"><b>${u(st.Q[k].doneLen)}</b></td><td class="r">${u(st.Q[k].len - st.Q[k].doneLen)}</td><td class="r">${!isBlockItem(k) ? st.Q[k].days : st.Q[k].done + '/' + st.Q[k].total}</td></tr>`).join('')}</tbody></table></div></section>
    <section class="card ovm"><h3>Sản lượng 14 ngày gần nhất <span class="muted small">(m/ngày)</span></h3>${leg}<div class="bd">${c1}</div></section>
    <section class="card ovm"><h3>Lũy kế theo thời gian <span class="muted small">(%)</span></h3>${leg}<div class="bd">${c2}</div></section>
    <section class="card ovm"><h3>Cảnh báo trình tự <span class="cnt ${warns.some(w => w.level === 'late') ? 'bad' : ''}">${warns.length}</span></h3><div class="bd">${warns.length ? `<div class="warns">${warns.map(w => `<div class="warn-item ${w.level}"><span class="wi-tag pda">TRÌNH TỰ</span><div><b>${esc(w.text)}</b><div class="small">${esc(w.sub)}</div></div></div>`).join('')}</div>` : '<div class="ok-box">✔ Không có cảnh báo trình tự thi công.</div>'}
      <p class="small muted">${cfg.type === 'road' ? 'Kiểm tra: mỗi lớp chỉ thi công trên đoạn đã có lớp ngay bên dưới (cào bóc → K90 → K95 → K98 → CPĐD → CTB → BTN).' : `Kiểm tra: vỏ hầm phải có lớp phòng nước trước${TK(cfg).includes('shot') ? '; phun bê tông trên đoạn đã đào' : ''}; bê tông mặt đường phải trên đoạn đã có CTB.`}</p></div></section>
    <section class="card ovm"><h3>Thi công gần đây <span class="muted small">· 7 ngày: ${fmtM(last7.reduce((a, e) => a + e.m, 0))} m</span></h3><div class="bd">${byDay.length ? byDay.map(g => `<div class="rday"><div class="rd">${fmtDate(g.d)}</div>${g.l.map(r => `<div class="rc" ${r.code ? `data-act="tGo" data-code="${r.code}"` : ''}><span class="sw" style="background:${TCOLS()[r.k]}"></span><b>${esc(r.where)}</b><span class="muted">${TNAME[r.k].replace(/ \(.*\)/, '')} · ${fmtM(r.m)} m</span></div>`).join('')}</div>`).join('') : '<p class="muted">Chưa có số liệu.</p>'}</div></section>
    ${multi ? '' : `<section class="card ovm"><h3>Thông tin ${rd ? 'tuyến' : 'hầm'}</h3><div class="bd">${info}</div></section>`}
    ${multi ? `<section class="card ovm"><h3>Các ống hầm</h3><div class="bd"><table class="grid compact"><thead><tr><th>Ống hầm</th>${TIT.map(([, n]) => `<th class="r">${n.replace(/ \(.*\)/, '')}</th>`).join('')}</tr></thead><tbody>${BRIDGE_IDS.map(id => { const s2 = tunnelState(S.bridges[id].config, S.bridges[id], D); return `<tr class="click" data-act="openBridge" data-id="${id}"><td><b>${esc(S.bridges[id].config.name)}</b></td>${TIT.map(([k]) => `<td class="r">${s2.pct(k).toFixed(1)}%</td>`).join('')}</tr>`; }).join('')}</tbody></table></div></section>` : ''}
  </div>`;
}
// ---- 3D
function renderT3D() {
  const host = $('#host-t3d'); if (!host) return;
  if (TV) TV.attach(host);
  const bar = $('#t3dBar');
  const road = ROADK();
  const at = TW.at ?? (CF.ch0 + Math.min(road ? 250 : 60, (CF.ch1 - CF.ch0) / 2));
  const VIEWS = road ? [['iso', '🧊 Phối cảnh 3D'], ['section', '▭ Mặt cắt ngang'], ['side', '↔ Nhìn bên'], ['top', '⬇ Nhìn từ trên']]
    : [['iso', '🧊 Phối cảnh 3D'], ['section', '⭕ Mặt cắt ngang'], ['side', '↔ Nhìn bên'], ['top', '⬇ Nhìn từ trên'], ['portal', '🚇 Trong hầm'], ...(CF.twin ? [['gate', '⛰ Cửa hầm']] : [])];
  const WINS = road ? [[0, 'Toàn tuyến'], [200, '200 m'], [500, '500 m'], [1000, '1 km']] : [[0, 'Toàn hầm'], [60, '60 m'], [150, '150 m'], [400, '400 m']];
  const CUTS = [['work', 'Khuyết 1/2 đoạn đã thi công'], ['quarter', 'Khuyết 1/4 toàn hầm'], ['half', 'Cắt dọc 1/2 toàn hầm'], ['none', 'Nguyên khối']];
  bar.innerHTML = `<div class="tb3">${cat3dHTML()}${tubeSwHTML()}
    <div class="tg"><span class="tl">Phạm vi</span><span class="seg">${WINS.map(([v, n]) => `<button data-act="tWin" data-v="${v}" class="${TW.len === v ? 'on' : ''}">${n}</button>`).join('')}</span></div>
    ${TW.len ? `<div class="tg tposg"><span class="tl">Lý trình <b id="tPosT">${fmtKm(at, 0)}</b></span><input type="range" id="tPos" min="${Math.round(CF.ch0)}" max="${Math.round(CF.ch1)}" step="1" value="${Math.round(at)}"></div>` : ''}
    <div class="tg"><span class="tl">Góc nhìn</span><select id="tViewSel">${VIEWS.map(([v, n]) => `<option value="${v}" ${TW.view === v ? 'selected' : ''}>${n}</option>`).join('')}</select></div>
    ${road ? '' : `<div class="tg"><span class="tl">Kiểu cắt</span><select id="tCutSel">${CUTS.map(([v, n]) => `<option value="${v}" ${(TV?.cutMode || 'work') === v ? 'selected' : ''}>${n}</option>`).join('')}</select></div>`}
    <div class="tg"><span class="tl">&nbsp;</span><button class="fs-btn" data-fs="host-t3d">${fsBtnTxt()}</button></div>
  </div>`;
  if (!$('#tNav')) host.insertAdjacentHTML('beforeend', `<div class="v-nav" id="tNav">
    <div class="v-mode"><button data-tnav="rotate" class="on" title="Kéo chuột/ngón tay để XOAY">⟳ Xoay</button><button data-tnav="pan" title="Kéo chuột/ngón tay để RÊ (di chuyển) mô hình">✋ Rê</button></div>
    <div class="v-pad"><button data-tnav="up" data-nav="up" title="Lên">▲</button><button data-tnav="left" data-nav="left" title="Trái">◀</button><button data-tnav="home" data-nav="home" title="Về khung xem">⌂</button><button data-tnav="right" data-nav="right" title="Phải">▶</button><button data-tnav="down" data-nav="down" title="Xuống">▼</button></div>
    <div class="v-zoom"><button data-tnav="in" title="Phóng to">＋</button><button data-tnav="out" title="Thu nhỏ">－</button></div></div>`);
  renderT3DSide();
}
function renderT3DSide() {
  const el = $('#t3dSide'); if (!el || !TST) return;
  const st = TST, road = ROADK(), b = !road && TSEL && st.blocks.find(x => x.code === TSEL), BR = S.bridges[S.active], ed = canEdit(S.active), keys = TK();
  const sg = CF.twin && S.bridges[CF.twin] ? groupState(S.active) : st;      // khối lượng cả hạng mục (2 ống)
  const lay = [...TI().map(([k, n]) => [k, NM(k), TCOLS()[k]]),
    ['none', 'Chưa thi công', TCOL.none],
    ['other', road ? 'Cầu, hầm' : keys.includes('shot') ? 'Lề, đắp trả' : 'BT phun, lề', road ? '#7f93a8' : TCOL.walk],
    ['labels', 'Nhãn lý trình', '#0b3b66'],
    ...(!road && (CF.twin || CF.mountain) ? [['mountain', 'Khối núi (mặt cắt)', '#6d8f3a']] : [])];
  const dIn = (k, code) => { const e = (k === 'lining' ? BR.prog : BR.wp || {})[code]; return `<input type="date" data-tb="${k}" data-code="${code}" value="${e?.date || ''}" ${ed ? '' : 'disabled'}>${e?.done && !e.date ? ' <span class="small muted">(đã TC)</span>' : ''}`; };
  const at = (k, x) => (st[k] || []).some(([s, e]) => x >= s && x <= e);
  let pickCard;
  if (road) {
    const P = TSEL && typeof TSEL === 'object' ? TSEL : null, ex = P && (CF.excl || []).find(x => P.ch >= x.from && P.ch <= x.to);
    pickCard = `<div class="card"><h3>${P ? 'Tại ' + fmtKm(P.ch, 0) : 'Chọn vị trí'}</h3>${P ? `${ex ? `<p class="small"><b>${esc(ex.name)}</b> – không tính khối lượng đường</p>` : ''}
      <table class="grid compact kv"><tbody>${TI().slice().reverse().map(([k]) => `<tr><td><i class="sw" style="background:${TCOLS()[k]}"></i>${NM(k)}</td><td class="${at(k, P.ch) ? 'okc' : 'muted'}">${at(k, P.ch) ? '✓ đã thi công' : 'chưa'}</td></tr>`).join('')}</tbody></table>
      <div class="btns"><button class="btn sm ghost" data-act="tGoKm" data-v="${P.ch}">🔍 Xem cận 150 m</button>${ed ? `<button class="btn sm ghost" data-act="rAddAt" data-k="${P.k}" data-v="${P.ch}">＋ Nhập ${NM(P.k)} tại đây</button>` : ''}</div>`
      : '<p class="small muted">Chạm vào một lớp kết cấu trên mô hình để xem tình trạng các lớp tại lý trình đó.</p>'}</div>`;
  } else pickCard = `<div class="card"><h3>${b ? esc(b.name) : 'Chọn block'}</h3>
      <select id="tBlockSel"><option value="">— chọn block —</option>${st.blocks.map(x => `<option value="${x.code}" ${x.code === TSEL ? 'selected' : ''}>${esc(x.name)} · ${fmtKm(x.s, 0)}</option>`).join('')}</select>
      ${b ? `<table class="grid compact kv"><tbody><tr><td>Lý trình</td><td>${fmtKm(b.s)} – ${fmtKm(b.e)}</td></tr><tr><td>Chiều dài</td><td>${fmtM(b.e - b.s, 2)} m</td></tr><tr><td>Chiều dày vỏ</td><td>${b.t} cm</td></tr>
        ${keys.filter(k => !isBlockItem(k) && !['ctb', 'btmd'].includes(k)).map(k => `<tr><td>${NM(k)} tại block</td><td>${fmtM(segLen(mergeSegs(st[k], b.s, b.e)))} / ${fmtM(b.e - b.s)} m</td></tr>`).join('')}
        <tr><td>Lớp phòng nước</td><td>${dIn('wp', b.code)}</td></tr><tr><td>Bê tông vỏ hầm</td><td>${dIn('lining', b.code)}</td></tr>
        <tr><td>CTB tại đoạn</td><td>${fmtM(segLen(mergeSegs(st.ctb, b.s, b.e)))} / ${fmtM(b.e - b.s)} m</td></tr><tr><td>BT mặt đường</td><td>${fmtM(segLen(mergeSegs(st.btmd, b.s, b.e)))} / ${fmtM(b.e - b.s)} m</td></tr></tbody></table>
        <div class="btns"><button class="btn sm ghost" data-act="tFocus">🔍 Xem cận block này</button></div>` : '<p class="small muted">Chạm vào vỏ hầm trên mô hình hoặc chọn trong danh sách.</p>'}</div>`;
  el.innerHTML = `
    <div class="card"><h3>Chú giải & lớp hiển thị</h3><div class="lay2">${lay.map(([k, n, c]) => `<label class="lay-c ${keys.includes(k) ? '' : 'aux'}"><input type="checkbox" data-tlayer="${k}" ${TV?.layers[k] !== false ? 'checked' : ''}><i class="sw" style="background:${c}"></i><span>${n}</span>${keys.includes(k) ? `<b>${sg.pct(k).toFixed(0)}%</b>` : ''}</label>`).join('')}</div>
      <p class="tiny muted">${road ? 'Màu = lớp đã thi công · mờ = chưa thi công · toàn tuyến được phóng đại bề rộng, chiều cao.' : `${CF.twin ? '2 ống song song cách tim 30 m, tuyến cong dần sang phải (minh họa), nối bằng 9 ngách ngang; ống đang chọn ở phía trước. Khối núi cắt dọc theo tim ống phía sau – bỏ tích "Khối núi" để ẩn. Cửa hầm: mái taluy giật cấp có cơ (bóng mờ) – thuộc lớp "Lề, đắp trả". ' : ''}${keys.includes('exc') ? 'Khối đá xám mờ = phần chưa đào; ⛏ = gương đào. ' : ''}Bỏ tích để ẩn lớp.`}</p></div>
    <div class="card tsum"><h3>Khối lượng đã thi công <span class="muted small">${sg !== st ? 'cả 2 ống · ' : ''}đến ${fmtDate(D)}</span></h3>
      <table class="grid compact"><thead><tr><th>Hạng mục</th><th class="r">Đã TC</th><th class="r">Tổng</th><th class="r">%</th></tr></thead><tbody>
      ${TI().map(([k]) => `<tr><td><i class="sw" style="background:${TCOLS()[k]}"></i>${NM(k)}</td><td class="r"><b>${fmtM(sg.Q[k].doneLen)}</b> m${isBlockItem(k) ? `<div class="tiny muted">${sg.Q[k].done}/${sg.Q[k].total} block</div>` : ''}</td><td class="r">${fmtM(sg.Q[k].len, 0)} m</td><td class="r"><b>${sg.pct(k).toFixed(1)}</b></td></tr>`).join('')}
      </tbody><tfoot><tr><td><b>Trung bình</b></td><td></td><td></td><td class="r"><b>${sg.project.toFixed(1)}</b></td></tr></tfoot></table></div>
    ${pickCard}`;
}
// ---- ô chọn hạng mục 3D (dự án cầu kèm hầm, đường): Toàn tuyến | Hầm | Cầu | Đường
function cat3dHTML(compact = false) {
  if (!MIXED()) return '';
  const cur = tab === 'route' ? 'route' : PRIM(S.active);
  const grp = (lab, ids) => ids.length ? `<optgroup label="${lab}">${ids.map(id => `<option value="${id}" ${id === cur ? 'selected' : ''}>${esc(S.bridges[id].config.name)}</option>`).join('')}</optgroup>` : '';
  const sel = `<select class="cat3d" title="Chọn hạng mục xem 3D">
    <option value="route" ${cur === 'route' ? 'selected' : ''}>🗺️ Toàn tuyến – tổng thể</option>
    ${grp('🚇 Hầm', XOF('tunnel'))}${grp(`🌉 Cầu (${NB()} cầu)`, BRIDGE_IDS)}${grp('🛣️ Đường', XOF('road'))}</select>`;
  return compact ? sel : `<div class="tg"><span class="tl">Hạng mục 3D</span>${sel}</div>`;
}
const fsBtnTxt = () => (document.fullscreenElement || document.body.classList.contains('pseudo-fs')) ? '✕ Thoát toàn màn hình' : '⛶ Toàn màn hình';
const navHTML = id => `<div class="v-nav" id="${id}">
    <div class="v-mode"><button data-tnav="rotate" class="on" title="Kéo chuột/ngón tay để XOAY">⟳ Xoay</button><button data-tnav="pan" title="Kéo chuột/ngón tay để RÊ (di chuyển) mô hình">✋ Rê</button></div>
    <div class="v-pad"><button data-tnav="up" title="Lên">▲</button><button data-tnav="left" title="Trái">◀</button><button data-tnav="home" title="Về khung xem">⌂</button><button data-tnav="right" title="Phải">▶</button><button data-tnav="down" title="Xuống">▼</button></div>
    <div class="v-zoom"><button data-tnav="in" title="Phóng to">＋</button><button data-tnav="out" title="Thu nhỏ">－</button></div></div>`;

// ================================================================ TOÀN TUYẾN 3D
let RV = null, RSEL = null;
const RW = { cm: 'mix', cf: '', view: 'iso', base: (() => { try { return localStorage.getItem('rBase') || 'terrain'; } catch { return 'terrain'; } })(), side: (() => { try { return localStorage.getItem('rSide') !== 'off'; } catch { return true; } })(), leg: true };
function routeData() {
  ctrApply();
  const road = XOF('road').map(id => ({ cfg: S.bridges[id].config, st: tunnelState(S.bridges[id].config, S.bridges[id], D) }))[0];
  const tunnels = XIDS.filter(id => KIND(S.bridges[id]?.config) === 'tunnel').map(id => ({ id, cfg: S.bridges[id].config, st: tubeState(id) }));
  const tgroups = XOF('tunnel').map(id => ({ id, cfg: S.bridges[id].config, st: combState(tunnels.filter(t => PRIM(t.id) === id).map(t => t.st)), n: TUBES(id).length }));
  const bridges = BRIDGE_IDS.map(id => { const c = S.bridges[id].config, sp = bridgeSpan(c); if (!sp) return null;
    const m = modelOf(id), b = S.bridges[id], st = id === S.active && E ? E.st : evaluate(m.comps, b.prog, b.cast, D).st;
    const tested = new Set(m.comps.filter(x => x.type === 'pile' && st.get(x.code) === 'done' && ['sa', 'pda', 'km'].some(k => doneAt(b[k]?.[x.code], D))).map(x => x.code));
    return { id, name: c.name, km: sp.km, from: sp.from, to: sp.to, over: sp.over, pct: bridgeStats(id).project, model: m, st, tested, colors: { done: col('done'), tested: col('tested') } }; }).filter(Boolean);
  return { road, tunnels, tgroups, bridges };
}
function routeAttach() {
  if (!RV) { RV = new M3.road.RouteViewer(ud => { RSEL = ud; renderRouteSide(); }); let own = ''; try { own = localStorage.getItem('rBase') || ''; } catch (e) { } RV.base = RW.base = own || V3().base; if (V3().labels === 'off') RV.layers.labels = false; RV.ctrOn = CTR_ON(); RV.ctrMode = RW.cm; RV.ctrFilter = RW.cf; apply3D(); RV.build(routeData()); }
  RV.attach($('#host-route'));
}
let RSIG = '';
function renderRoute() {
  if (!M3.road) { const h = $('#host-route'); if (h && !h.querySelector('canvas')) h.innerHTML = '<p class="muted" style="padding:24px">Đang tải mô hình 3D…</p>'; load3d('road').then(() => { if (h) h.innerHTML = ''; if (tab === 'route') render(); }).catch(() => toast('Không tải được mô hình 3D – kiểm tra kết nối mạng.')); return; }
  const fresh = !RV;
  routeAttach();
  const d = routeData();
  const sig = JSON.stringify([D, d.road && d.road.st.items.map(k => d.road.st[k]), d.tunnels.map(t => [t.st.project, t.st.items.map(k => isBlockItem(k) ? t.st.Q[k].done : t.st[k])]), d.bridges.map(b => [b.id, b.pct]), RV.layers]);
  if (fresh) { RSIG = sig; RV._ctrDirty = false; } else if (sig !== RSIG || RV._ctrDirty) { RSIG = sig; RV._ctrDirty = false; RV.update(d); }
  const VIEWS = [['iso', '🧊 Phối cảnh 3D'], ['top', '⬇ Mặt bằng (bình đồ)']];
  $('#routeBar').innerHTML = `<div class="tb3">${cat3dHTML()}
    <div class="tg"><span class="tl">Góc nhìn</span><select id="rViewSel">${VIEWS.map(([v, n]) => `<option value="${v}" ${RW.view === v ? 'selected' : ''}>${n}</option>`).join('')}</select></div>
    ${CTR_ON() ? `<div class="tg"><span class="tl">Tô màu</span><select id="rCtrMode"><option value="mix" ${RW.cm === 'mix' ? 'selected' : ''}>Kết hợp (tiến độ + dải nhà thầu)</option><option value="prog" ${RW.cm === 'prog' ? 'selected' : ''}>Theo tiến độ</option><option value="ctr" ${RW.cm === 'ctr' ? 'selected' : ''}>Theo nhà thầu</option></select></div>
    <div class="tg"><span class="tl">Nhà thầu</span><select id="rCtrF"><option value="">Tất cả</option>${ctrMain().map(k => `<option value="${k}" ${RW.cf === k ? 'selected' : ''}>${esc(CTR[k].n)}</option>`).join('')}</select></div>` : ''}
    <div class="tg"><span class="tl">Chế độ xem</span><select id="rBaseSel"><option value="terrain" ${RW.base !== 'grid' ? 'selected' : ''}>⛰ Phối cảnh đồi núi</option><option value="grid" ${RW.base === 'grid' ? 'selected' : ''}>▦ Chỉ công trình (nền lưới)</option></select></div>
    <div class="tg"><span class="tl">&nbsp;</span><button class="fs-btn" data-fs="host-route">${fsBtnTxt()}</button></div>
    <div class="tg"><span class="tl">&nbsp;</span><button class="fs-btn ghost2" data-act="rSide" title="Ẩn/hiện bảng tiến độ bên phải để mở rộng khung mô hình">${RW.side ? '⇥ Ẩn bảng' : '⇤ Hiện bảng'}</button></div></div>`;
  $('#tab-route .split').classList.toggle('noside', !RW.side);
  if (!$('#rNav')) { $('#host-route').insertAdjacentHTML('beforeend', navHTML('rNav')); $$('#rNav .v-mode button').forEach(b => b.classList.toggle('on', b.dataset.tnav === 'pan')); $('#host-route').insertAdjacentHTML('beforeend', '<div class="r-help">Kéo: rê · Lăn chuột: zoom · Chuột phải: xoay · Nhấp đúp: phóng tới điểm</div>'); }
  renderRouteSide();
}
function renderRouteSide() {
  const el = $('#routeSide'); if (!el) return;
  const d = routeData(), r = d.road;
  const pRow = (id, name, sub, p, c, km, span = 650) => `<tr><td class="click" data-act="routeOpen" data-id="${id}"><b>${esc(name)}</b><div class="tiny muted">${sub}</div></td><td class="rbar">${bar(p, c)}<b>${p.toFixed(1)}%</b></td><td>${km ? `<button class="btn xs ghost" data-act="routeGo" data-v="${km}" data-s="${span}" title="Phóng tới cầu trên mô hình">🔍</button>` : ''}</td></tr>`;
  const bOrder = d.bridges.slice().sort((a, b) => a.km - b.km);
  const cb = (k, n) => `<label class="chk lay"><input type="checkbox" data-rlayer="${k}" ${RV?.layers[k] !== false ? 'checked' : ''}>${n}</label>`;
  el.innerHTML = `
    ${RSEL ? routeCardHTML(RSEL) : ''}
    <div class="card"><h3>Toàn tuyến <span class="muted small">Km39+740 – Km60+000 · đến ${fmtDate(D)}</span></h3>
      <table class="grid compact rt-list"><tbody>
      ${d.tgroups.map(t => pRow(t.id, t.cfg.name, esc(t.cfg.km) + (t.n > 1 ? ` · ${t.n} ống` : ''), t.st.project, TCOL.lining)).join('')}
      ${r ? pRow(r.cfg.id, r.cfg.name, `${fmtM(r.st.len / 1000, 2)} km tính khối lượng`, r.st.project, RCOL.k98) : ''}
      ${bOrder.map(b => pRow(b.id, b.name, fmtKm(b.km) + (b.over ? ' · cầu vượt' : ''), b.pct, col('done'), b.km, Math.round(Math.max(550, (b.to - b.from) * 2.3)))).join('')}
      </tbody></table><p class="tiny muted">Chạm vào một dòng hoặc công trình trên mô hình để xem chi tiết.</p></div>
    <div class="card rt-ov" id="rLeg"></div>`;
  renderRouteLegend(d);
}
// thẻ thông tin khi bấm công trình / đoạn đường trên 3D toàn tuyến
function routeCardHTML(u) {
  if (u.kind === 'ctrseg') return ctrSegCardHTML(u);
  const mid = u.a != null ? (u.a + u.b) / 2 : null, rows = [];
  if (u.a != null) rows.push(['Lý trình', `${fmtKm(u.a, 0)} – ${fmtKm(u.b, 0)}${u.kind === 'road' ? ` (${fmtM(u.b - u.a, 0)} m)` : ''}`]);
  if (u.kind === 'road') { rows.push(['Làn', u.lane === 'T' ? 'Trái tuyến' : u.lane === 'P' ? 'Phải tuyến' : 'Cả 2 làn']); rows.push(['Hiện trạng', u.layer ? 'Đã thi công đến lớp ' + NM(u.layer) : 'Chưa thi công']); }
  else if (u.info) rows.push(['Hiện trạng', u.info]);
  if (CTR_ON() && mid != null && u.kind !== 'hc') { const iv = ctrIntervalsAt(mid, u); if (iv) rows.push(['Nhà thầu', iv]); }
  return `<div class="card rt-card"><h3>${esc(u.name)}</h3><table class="grid compact kv"><tbody>${rows.map(([k, v]) => `<tr><td>${k}</td><td>${esc(v)}</td></tr>`).join('')}</tbody></table>
    <div class="btns">${S.bridges[u.id] ? `<button class="btn sm" data-act="routeInput" data-id="${u.id}" data-v="${u.kind === 'road' ? Math.round(u.a) : ''}" data-lane="${u.lane || ''}">✏ Mở trang nhập</button><button class="btn sm ghost" data-act="routeOpen" data-id="${u.id}">🧊 3D chi tiết</button>` : ''}${mid != null ? `<button class="btn sm ghost" data-act="routeGo" data-v="${mid}" data-s="${BRIDGE_IDS.includes(u.id) ? 650 : u.kind === 'hc' ? 400 : 0}">🔍 Phóng tới</button>` : ''}</div></div>`;
}
// thẻ phân đoạn nhà thầu: phạm vi, liên hệ, % từng lớp đường trên đoạn đó (theo làn)
function ctrSegCardHTML(u) {
  const r = routeData().road, rows = [['Phạm vi', `${fmtKm(u.a, 0)} – ${fmtKm(u.b, 0)} (${fmtM(u.b - u.a, 0)} m) · ${u.lane === 'T' ? 'làn trái' : 'làn phải'}`]];
  if (u.code) rows.push(['Hạng mục', u.code]);
  for (const k of [...new Set(u.list.map(x => CTR[x]?.partner || x))]) { const c = CTR[k]; if (c && (c.contact || c.phone)) rows.push([`Liên hệ ${c.n}`, [c.contact, c.phone].filter(Boolean).join(' · ')]); }
  let pk = '';
  if (u.seg === 'road' && r) {
    const base = [[u.a, u.b]], ex = mergeSegs((r.cfg.excl || []).map(x => [x.from, x.to]).concat(EXT_EXCL.ROAD || []), r.cfg.ch0, r.cfg.ch1), bl = minusSegs(base, ex), L = segLen(bl);
    const segs = k => (r.st.lane?.[u.lane]?.[k]) || r.st[k] || [];
    pk = L ? `<h4>Tiến độ trên đoạn (${fmtM(L, 0)} m tính khối lượng)</h4><table class="grid compact rt-list"><tbody>${r.st.items.map(k => { const p = 100 * segLen(minusSegs(bl, minusSegs(bl, segs(k)))) / L; return `<tr><td>${esc(NM(k))}</td><td class="rbar">${bar(p, TCOLS()[k])}<b>${p.toFixed(1)}%</b></td></tr>`; }).join('')}</tbody></table>` : '<p class="small muted">Đoạn này nằm trong cầu / hầm – không tính khối lượng đường.</p>';
  }
  return `<div class="card rt-card"><h3>👷 ${esc(u.name)}</h3><table class="grid compact kv"><tbody>${rows.map(([k, v]) => `<tr><td>${k}</td><td>${esc(v)}</td></tr>`).join('')}</tbody></table>${pk}
    <div class="btns">${u.seg === 'road' && S.bridges.ROAD ? `<button class="btn sm" data-act="routeInput" data-id="ROAD" data-v="${Math.round(u.a)}" data-lane="${u.lane}">✏ Mở trang nhập</button>` : ''}<button class="btn sm ghost" data-act="routeGo" data-v="${(u.a + u.b) / 2}" data-s="0">🔍 Phóng tới</button></div></div>`;
}
// ---- DANH MỤC & PHÂN ĐOẠN NHÀ THẦU (Cài đặt) – sửa trên bản nháp CW, bấm Lưu mới kiểm tra & ghi
let CW = null, cwT = 0;
function ctrCatCardHTML() {
  if (!CTR_ON()) return '';
  CW ||= JSON.parse(JSON.stringify(S.project.ctrCat?.list ? S.project.ctrCat : ctrDefaultCat()));
  const keys = Object.keys(CW.list), main = keys.filter(k => !CW.list[k].partner);
  const ctrSel = (path, v, none = '–') => `<select data-cw="${path}"><option value="">${none}</option>${keys.map(k => `<option value="${esc(k)}" ${v === k ? 'selected' : ''}>${esc(CW.list[k].n || k)}</option>`).join('')}</select>`;
  const chk = check => check.errs.length || check.warns.length ? `<div class="${check.errs.length ? 'imp-err' : 'imp-warn'}"><ul>${[...check.errs, ...check.warns].slice(0, 20).map(e => `<li>${esc(e)}</li>`).join('')}</ul></div>` : '<div class="ok-box">✔ Phân đoạn đường không chồng lấn, không có khoảng trống.</div>';
  const cmp = JSON.stringify(CW) !== JSON.stringify(S.project.ctrCat?.list ? S.project.ctrCat : ctrDefaultCat());
  return `<div class="card wide ctr-cat"><h3>👷 Nhà thầu – danh mục & phân đoạn thi công</h3>
    <p class="small muted">Sửa trực tiếp trong bảng, bấm <b>Lưu</b> để kiểm tra chồng lấn rồi ghi. Nhà thầu tích <b>Không theo dõi</b>: đoạn chỉ do nhà thầu đó làm không tính vào % đường. <b>Liên danh với</b>: gộp vào nhà thầu chính khi báo cáo. Đoạn ghi làn Trái / Phải được chồng lên nhau nếu khác làn.</p>
    <h4>Danh mục nhà thầu (${keys.length})</h4>
    <div class="tbl-wrap"><table class="grid compact"><thead><tr><th>Mã</th><th>Tên hiển thị</th><th>Tên đầy đủ</th><th>Màu</th><th>Liên danh với</th><th>Không theo dõi</th><th>Người liên hệ</th><th>Điện thoại</th><th></th></tr></thead><tbody>
    ${keys.map(k => { const c = CW.list[k]; return `<tr><td><b>${esc(k)}</b></td><td><input data-cw="list|${k}|n" value="${esc(c.n || '')}" style="width:130px"></td><td><input data-cw="list|${k}|full" value="${esc(c.full || '')}" style="width:170px"></td>
      <td><input type="color" data-cw="list|${k}|c" value="${esc(c.c || '#888888')}"></td><td>${`<select data-cw="list|${k}|partner"><option value="">–</option>${main.filter(x => x !== k).map(x => `<option value="${esc(x)}" ${c.partner === x ? 'selected' : ''}>${esc(CW.list[x].n || x)}</option>`).join('')}</select>`}</td>
      <td class="c"><input type="checkbox" data-cw="list|${k}|ext" ${c.ext ? 'checked' : ''}></td><td><input data-cw="list|${k}|contact" value="${esc(c.contact || '')}" style="width:130px"></td><td><input data-cw="list|${k}|phone" value="${esc(c.phone || '')}" style="width:100px"></td>
      <td><button class="btn xs ghost danger" data-act="cwDelCtr" data-k="${esc(k)}">Xóa</button></td></tr>`; }).join('')}</tbody></table></div>
    <div class="btns"><input id="cwNewK" placeholder="Mã mới (VD: HL)" style="width:140px"><button class="btn sm ghost" data-act="cwAddCtr">＋ Thêm nhà thầu</button></div>
    <h4>Phân đoạn đường (${CW.road.length})</h4>
    <div class="tbl-wrap"><table class="grid compact"><thead><tr><th>#</th><th>Km đầu</th><th>Km cuối</th><th>Làn</th><th>Nhà thầu chính</th><th>Làm chung với</th><th>TVGS</th><th>Mã hạng mục</th><th></th></tr></thead><tbody>
    ${CW.road.map((r, i) => `<tr><td>${i + 1}</td><td><input class="km" data-cw="road|${i}|from" data-kmv="1" value="${fmtKm(r.from, 0)}" style="width:100px"></td><td><input class="km" data-cw="road|${i}|to" data-kmv="1" value="${fmtKm(r.to, 0)}" style="width:100px"></td>
      <td><select data-cw="road|${i}|lane">${[['', 'Cả 2'], ['T', 'Trái'], ['P', 'Phải']].map(([v, n]) => `<option value="${v}" ${(r.lane || '') === v ? 'selected' : ''}>${n}</option>`).join('')}</select></td>
      <td>${ctrSel(`road|${i}|list|0`, r.list[0])}</td><td>${ctrSel(`road|${i}|list|1`, r.list[1])}</td><td><input data-cw="road|${i}|tvgs" value="${esc(r.tvgs || '')}" style="width:110px"></td><td><input data-cw="road|${i}|code" value="${esc(r.code || '')}" style="width:70px"></td>
      <td><button class="btn xs ghost danger" data-act="cwDelSeg" data-i="${i}">Xóa</button></td></tr>`).join('')}</tbody></table></div>
    <div class="btns"><button class="btn sm ghost" data-act="cwAddSeg">＋ Thêm phân đoạn</button></div>
    ${chk(ctrCheck(CW.road))}
    <h4>Cầu, hầm, hầm chui</h4>
    <div class="tbl-wrap"><table class="grid compact"><thead><tr><th>Công trình</th><th>Nhà thầu</th><th>Làm chung với</th><th>TVGS</th></tr></thead><tbody>
    ${[...BRIDGE_IDS.map(id => ['bridge', id, S.bridges[id].config.name]), ...XOF('tunnel').map(id => ['tunnel', id, S.bridges[id].config.name])].map(([g, id, n]) => { const L = CW[g][id] || []; return `<tr><td>${esc(n)}</td><td>${ctrSel(`${g}|${id}|0`, L[0])}</td><td>${ctrSel(`${g}|${id}|1`, L[1])}</td><td>${g === 'bridge' ? `<input data-cw="tvgs|${id}" value="${esc(CW.tvgs[id] || '')}" style="width:110px">` : ''}</td></tr>`; }).join('')}
    ${UNDERPASSES.map(u => { const L = CW.hc[String(u.km)] || []; return `<tr><td>Hầm chui ${fmtKm(u.km, 0)}</td><td>${ctrSel(`hc|${u.km}|0`, L[0])}</td><td>${ctrSel(`hc|${u.km}|1`, L[1])}</td><td></td></tr>`; }).join('')}</tbody></table></div>
    <div class="btns"><button class="btn" data-act="cwSave" ${cmp ? '' : 'disabled'}>💾 Lưu danh mục & phân đoạn</button><button class="btn ghost" data-act="cwUndo" ${cmp ? '' : 'disabled'}>Bỏ thay đổi</button><button class="btn ghost danger" data-act="cwReset">Khôi phục phân khai mặc định (gói XL02)</button></div></div>`;
}
function cwSet(path, val) {
  const ks = path.split('|'), last = ks.pop(); let o = CW;
  ks.forEach((k, i) => { const nx = i + 1 < ks.length ? ks[i + 1] : last; o = o[k] ??= (/^\d+$/.test(nx) ? [] : {}); });
  if (Array.isArray(o)) { o[+last] = val; const c = o.filter(Boolean); o.length = 0; o.push(...new Set(c)); }
  else if (val === '' || val === false) delete o[last]; else o[last] = val;
  if (ks[0] === 'bridge' || ks[0] === 'tunnel' || ks[0] === 'hc') { const p = CW[ks[0]]; for (const k of Object.keys(p)) if (!p[k]?.length) delete p[k]; }
}
function cwSave() {
  const ck = ctrCheck(CW.road);
  if (ck.errs.length) { toast('Chưa lưu – còn ' + ck.errs.length + ' lỗi (xem khung đỏ).', 5000); return; }
  if (ck.warns.length && !confirm(`Còn ${ck.warns.length} khoảng trống chưa giao nhà thầu:\n${ck.warns.slice(0, 6).join('\n')}\n\nVẫn lưu?`)) return;
  CW.road.sort((a, b) => a.from - b.from);
  S.project.ctrCat = JSON.parse(JSON.stringify(CW)); CW = null;
  changed(); renderSettings(); toast('Đã lưu danh mục & phân đoạn nhà thầu');
}
function ctrIntervalsAt(ch, u) {
  const st = u.kind === 'bridge' || BRIDGE_IDS.includes(u.id) ? CTR_BRIDGE[u.id] : CTR_TUNNEL[PRIM(u.id)] || null;
  const list = st || (CTR_ROAD.find(r => ch >= r[0] && ch <= r[1]) || [])[2];
  return list ? ctrName(list) + (ctrTracked(list) ? '' : ' (không theo dõi)') : '';
}
// chú giải gọn ở bảng bên phải, dưới danh sách % thi công (thu gọn được)
function renderRouteLegend(d) {
  const el = $('#rLeg'); if (!el) return;
  const r = d.road, cb = (k, n) => `<label class="chk"><input type="checkbox" data-rlayer="${k}" ${RV?.layers[k] !== false ? 'checked' : ''}>${n}</label>`;
  const sw = (c, n, o = 1) => `<span><i class="sw" style="background:${c};opacity:${o}"></i>${n}</span>`;
  el.classList.toggle('min', !RW.leg);
  el.innerHTML = `<div class="rt-ov-h" data-act="rLeg"><b>Chú giải</b><span>${RW.leg ? '▾' : '▸'}</span></div>${RW.leg ? `
    <div class="rt-ov-b"><div class="rt-g"><b>Đường</b>${r ? r.st.items.map(k => sw(TCOLS()[k], NM(k))).join('') : ''}${sw('#e4e9ef', 'Chưa TC')}</div>
    <div class="rt-g"><b>Hầm</b>${(d.tunnels[0]?.st.items || []).map(k => sw(STATE_COL[k === 'shot' ? 'shot' : k], NM(k))).join('')}${sw('#9aa1a8', 'Chưa đào')}</div>
    <div class="rt-g"><b>Cầu</b>${sw(col('done'), 'Đã TC')}${sw('#a9bccf', 'Cọc chưa TC', .5)}</div>
    ${CTR_ON() ? `<div class="rt-g"><b>Nhà thầu (dải màu 2 bên tuyến)</b>${Object.entries(CTR).filter(([, c]) => !c.partner).map(([k, c]) => `<span><i class="sw" style="background:${c.c};opacity:${c.ext ? .55 : 1}"></i>${esc(c.n)}${c.ext ? ' (không theo dõi)' : ''}</span>`).join('')}</div>` : ''}
    <div class="rt-g lay">${cb('road', 'Đường')}${cb('tunnel', 'Hầm')}${cb('bridge', 'Cầu')}${cb('hc', 'Hầm chui')}${CTR_ON() ? cb('ctr', 'Nhà thầu') : ''}${cb('labels', 'Nhãn')}</div>
    <p class="tiny muted">Đường: 2 đơn nguyên trái / phải tuyến (theo chiều lý trình tăng), màu theo lớp cao nhất đã thi công của từng làn. Bề rộng, chiều cao phóng đại (chỉnh ở Cài đặt → 3D). Kéo thanh lý trình hoặc bấm bản đồ thu nhỏ ở góc phải để di chuyển.</p></div>` : ''}`;
}
// ---- nhập tiến độ
// ---- nhập tiến độ hầm: 4 hạng mục tách riêng
const TSEG = 20;                                        // số block / phân đoạn
const tIdxBlocks = () => tBlocks().filter(b => !b.pre);
function tSegs() { const L = tIdxBlocks(), out = []; for (let i = 0; i < L.length; i += TSEG) out.push(L.slice(i, i + TSEG)); return out; }
// các dải block liên tục đã thi công
function tRuns(k) {
  const st = TST, L = st.blocks, out = []; let cur = null;
  for (const b of L) { if (st[k].get(b.code)) { if (cur) cur.push(b); else out.push(cur = [b]); } else cur = null; }
  return out;
}
// bảng ô block (như file Excel) – tô màu block đã thi công
function blockGridHTML(k, activeSeg) {
  const st = TST, segs = tSegs();
  const cell = b => { const w = st.wp.get(b.code), l = st.lining.get(b.code); const on = k === 'wp' ? w : l;
    return `<i class="bc ${on ? 'on ' + k : ''} ${b.t >= 40 ? 'thick' : ''}" title="${esc(b.name)} · ${fmtKm(b.s, 0)} · ${fmtM(b.e - b.s, 2)} m · dày ${b.t} cm\nLớp phòng nước: ${w ? 'đã TC' : 'chưa'} · Vỏ hầm: ${l ? 'đã TC' : 'chưa'}" data-act="tSegGo" data-code="${b.code}"></i>`; };
  return `<div class="bgrid">${segs.map((g, i) => `<div class="bseg ${i === activeSeg ? 'cur' : ''}" data-act="tSeg" data-v="${i}" title="Phân đoạn ${i + 1}"><span>${i + 1}</span>${g.map(cell).join('')}</div>`).join('')}</div>
    <div class="bgrid-leg"><span><i class="bc on ${k}"></i>Đã thi công</span><span><i class="bc"></i>Chưa thi công</span><span><i class="bc thick"></i>Block dày 40 cm</span><span class="muted">Mỗi hàng = 1 phân đoạn ${TSEG} block · chạm ô để mở phân đoạn</span></div>`;
}
function renderTInput() {
  const st = TST, BR = S.bridges[S.active], ed = canEdit(S.active);
  const keys = TK(); if (!keys.includes(TF.sub)) TF.sub = keys.includes('lining') ? 'lining' : keys[0];
  const sub = TF.sub, segs = tSegs();
  if (TF.seg == null || TF.seg >= segs.length) TF.seg = Math.max(0, segs.findIndex(g => g.some(b => !st[sub === 'wp' ? 'wp' : 'lining'].get(b.code))));
  const tabs = TI().map(([k]) => [k, NM(k)]);
  const head = (CF.twin && S.bridges[CF.twin] ? `<div class="tube-sw"><b>Nhập cho:</b>${TUBES(S.active).map(id => `<button data-act="tube" data-v="${id}" class="btn sm ${id === S.active ? '' : 'ghost'}">🚇 ${esc(S.bridges[id].config.tubeName)}</button>`).join('')}<span class="muted small">Hầm An Khê gồm 2 ống, tiến độ nhập riêng từng ống</span></div>` : '') + `<div class="tin-tabs">${tabs.map(([k, n]) => `<button data-act="tSub" data-k="${k}" class="${sub === k ? 'on' : ''}"><i class="sw" style="background:${TCOLS()[k]}"></i>${n}<small>${st.pct(k).toFixed(1)}%</small></button>`).join('')}</div>`;
  let body = '';
  if (sub === 'wp' || sub === 'lining') {
    const k = sub, store = k === 'lining' ? BR.prog : (BR.wp || {}), L = tIdxBlocks();
    const runs = tRuns(k);
    const runTxt = runs.length ? runs.map(r => `<b>${esc(r[0].name)}</b> → <b>${esc(r[r.length - 1].name)}</b> <span class="muted">(${r.length} block · ${fmtM(r.reduce((a, b) => a + b.e - b.s, 0))} m)</span>`).join('<br>') : '<span class="muted">Chưa có block nào.</span>';
    const g = segs[TF.seg] || [];
    const opt = (sel) => L.map(b => `<option value="${b.code}" ${b.code === sel ? 'selected' : ''}>${esc(b.name)}</option>`).join('');
    const lastDone = [...L].reverse().find(b => st[k].get(b.code));
    body = `
    <div class="tin2">
      <section class="card">
        <h3>${k === 'wp' ? 'Lớp phòng nước – phạm vi đã thi công' : 'Bê tông vỏ hầm – tình trạng các block'}</h3>
        <div class="tin-kpi"><div><b>${st.Q[k].done}</b>/${st.Q[k].total}<span>block</span></div><div><b>${fmtM(st.Q[k].doneLen)}</b>/${fmtM(st.Q[k].len, 0)}<span>m</span></div><div><b>${st.pct(k).toFixed(1)}%</b><span>hoàn thành</span></div></div>
        <div class="tin-runs"><div class="small muted">Hiện tại đã thi công:</div>${runTxt}</div>
        ${ed ? `<div class="tin-range">
          <div class="small"><b>${k === 'wp' ? 'Cập nhật: tính đến hiện tại đã thi công' : 'Ghi nhanh nhiều block cùng ngày'}</b></div>
          <label>Từ block<select id="tR1">${opt(k === 'wp' ? (runs[0]?.find(b => !b.pre) || L[0]).code : (lastDone ? L[L.indexOf(lastDone) + 1] || lastDone : L[0]).code)}</select></label>
          <label>Đến block<select id="tR2">${opt(k === 'wp' ? (lastDone || L[0]).code : (lastDone ? L[L.indexOf(lastDone) + 1] || lastDone : L[0]).code)}</select></label>
          <label>Ngày thi công<input type="date" id="tRd" value="${D}"></label>
          ${k === 'wp' ? '<label class="chk"><input type="checkbox" id="tRx"> Đây là toàn bộ phạm vi đã làm (bỏ ghi nhận các block ngoài phạm vi)</label>' : ''}
          <button class="btn" data-act="tRange" data-k="${k}">✔ ${k === 'wp' ? 'Cập nhật phạm vi' : 'Ghi nhận đã thi công'}</button>
          <p class="tiny muted">Block đã có ngày giữ nguyên ngày cũ; block mới được ghi theo ngày chọn.</p></div>` : ''}
      </section>
      <section class="card">
        <h3>Bảng block ${k === 'wp' ? 'lớp phòng nước' : 'vỏ hầm'} <span class="muted small">· ${L.length} block chia ${segs.length} phân đoạn</span></h3>
        ${blockGridHTML(k, TF.seg)}
      </section>
    </div>
    <section class="card">
      <div class="seg-bar"><button class="btn sm ghost" data-act="tSeg" data-v="${TF.seg - 1}" ${TF.seg ? '' : 'disabled'}>◀</button>
        <select id="tSegSel">${segs.map((gg, i) => `<option value="${i}" ${i === TF.seg ? 'selected' : ''}>Phân đoạn ${i + 1}: ${esc(gg[0].name)} – ${esc(gg[gg.length - 1].name)} · ${fmtKm(gg[0].s, 0)} – ${fmtKm(gg[gg.length - 1].e, 0)} · ${gg.filter(b => st[k].get(b.code)).length}/${gg.length} đã TC</option>`).join('')}</select>
        <button class="btn sm ghost" data-act="tSeg" data-v="${TF.seg + 1}" ${TF.seg < segs.length - 1 ? '' : 'disabled'}>▶</button>
        ${ed ? `<span class="grow"></span><button class="btn sm ghost" data-act="tSegAll" data-k="${k}" data-v="1">Cả phân đoạn: đã thi công (ngày ${fmtDate(D).slice(0, 5)})</button><button class="btn sm ghost danger" data-act="tSegAll" data-k="${k}" data-v="0">Cả phân đoạn: chưa</button>` : ''}</div>
      <div class="tbl-wrap"><table class="grid compact tseg"><thead><tr><th>Block</th><th>Lý trình</th><th class="r">Dài (m)</th><th class="r">Dày (cm)</th><th>${k === 'wp' ? 'Lớp phòng nước' : 'Bê tông vỏ hầm'}</th><th>Ngày thi công</th><th>${k === 'wp' ? 'Vỏ hầm' : 'Lớp phòng nước'}</th><th></th></tr></thead><tbody>
      ${g.map(b => { const e = store[b.code], on = !!e?.done, o = k === 'wp' ? st.lining.get(b.code) : st.wp.get(b.code);
        return `<tr class="${on ? 'dn ' + k : ''}"><td><b>${esc(b.name)}</b></td><td class="nowrap small">${fmtKm(b.s)} – ${fmtKm(b.e)}</td><td class="r">${fmtM(b.e - b.s, 2)}</td><td class="r">${b.t}</td>
        <td><select data-tst="${k}" data-code="${b.code}" ${ed ? '' : 'disabled'} class="${on ? 'on' : ''}"><option value="0">Chưa thi công</option><option value="1" ${on ? 'selected' : ''}>Đã thi công</option></select></td>
        <td><input type="date" data-tb="${k}" data-code="${b.code}" value="${e?.date || ''}" ${ed ? '' : 'disabled'}></td>
        <td class="small ${o ? 'okc' : 'muted'}">${o ? '✓ đã TC' : 'chưa'}</td><td><button class="btn xs ghost" data-act="tGo" data-code="${b.code}" title="Xem trên mô hình 3D">🧊</button></td></tr>`; }).join('')}</tbody></table></div>
    </section>`;
  } else {
    const k = sub, ents = Object.entries(BR[k] || {}).map(([id, e]) => ({ id, ...e })).sort((a, b) => b.date.localeCompare(a.date) || b.from - a.from);
    const lastTo = ents.length ? Math.max(...ents.filter(e => e.date === ents[0].date).map(e => Math.max(e.from, e.to))) : CF.ch0;
    const days = new Set(ents.map(e => e.date)).size, tot = ents.reduce((a, e) => a + Math.abs(e.to - e.from), 0);
    body = `<div class="tin2">
      <section class="card"><h3>${TNAME[k]} – nhập theo ngày thi công</h3>
        <div class="tin-kpi"><div><b>${fmtM(st.Q[k].doneLen)}</b>/${fmtM(st.Q[k].len, 0)}<span>m lũy kế</span></div><div><b>${st.pct(k).toFixed(1)}%</b><span>hoàn thành</span></div><div><b>${days}</b><span>ngày thi công</span></div><div><b>${days ? fmtM(tot / days) : 0}</b><span>m / ngày TB</span></div></div>
        ${ed ? `<div class="tin-form">
          <label>Ngày thi công<input type="date" id="tD" value="${D}"></label>
          <label>Km đầu<input id="tFrom" value="${fmtKm(TF.at ?? lastTo)}" placeholder="${fmtKm(CF.ch0 + 60)}"></label>
          <label>Km cuối<input id="tTo" placeholder="${fmtKm(CF.ch0 + 110)}"></label>
          <label>hoặc chiều dài (m)<input id="tLen" type="number" step="0.01" min="0" placeholder="50"></label>
          ${CF.type === 'road' ? `<label>Làn<select id="tLane"><option value="">Cả 2 làn</option><option value="T" ${TF.lane === 'T' ? 'selected' : ''}>Trái tuyến</option><option value="P" ${TF.lane === 'P' ? 'selected' : ''}>Phải tuyến</option></select></label>` : ''}
          <label class="w2">Ghi chú<input id="tNote" placeholder="VD: ca đêm…"></label>
          <button class="btn" data-act="tAdd" data-k="${k}">＋ Thêm ngày thi công</button></div>
          ${ctrRange() ? `<p class="small" style="color:#9333ea">👷 Phạm vi nhập của ${esc(CTR[ME.ctr]?.n || ME.ctr)}: ${ctrRange().map(([x, y]) => fmtKm(x, 0) + '–' + fmtKm(y, 0)).join(', ')}</p>` : ''}
          <p class="tiny muted">Km đầu tự điền theo Km cuối của ngày gần nhất. Nhập Km dạng ${fmtKm(CF.ch0 + 110)} hoặc ${fmtKm(CF.ch0 + 110).replace('Km', '').replace(/,.*/, '')} hoặc ${Math.round(CF.ch0 + 110)}.${CF.type === 'road' ? ' Đoạn qua cầu, hầm tự động không tính khối lượng.' : ''}</p>` : ''}
      </section>
      <section class="card"><h3>Đoạn đã thi công dọc ${LNAME()}</h3>${stripSVG(CF, st, TCOLS(), { w: 900, rowH: 26, labelW: 10, only: k }).replace(/<text[^>]*class="lb"[^>]*>[^<]*<\/text>/g, '')}
        <p class="tiny muted">${st[k].length} đoạn liên tục: ${st[k].slice(0, 6).map(([a, b]) => fmtKm(a, 0) + '–' + fmtKm(b, 0)).join(', ')}${st[k].length > 6 ? '…' : ''}</p></section>
    </div>
    <section class="card"><h3>Bảng theo dõi ${TNAME[k]} <span class="muted small">(${ents.length} lượt)</span></h3>
      <div class="tbl-wrap tin-tbl"><table class="grid compact"><thead><tr><th>Ngày thi công</th><th>Km đầu</th><th>Km cuối</th>${CF.type === 'road' ? '<th>Làn</th>' : ''}<th class="r">Khối lượng (m)</th><th>Ghi chú</th><th></th></tr></thead><tbody>
      ${ents.map(e => `<tr><td><input type="date" data-tseg="${e.id}" data-k="${k}" data-f="date" value="${e.date}" ${ed ? '' : 'disabled'}></td>
        <td><input class="km" data-tseg="${e.id}" data-k="${k}" data-f="from" value="${fmtKm(Math.min(e.from, e.to))}" ${ed ? '' : 'disabled'}></td>
        <td><input class="km" data-tseg="${e.id}" data-k="${k}" data-f="to" value="${fmtKm(Math.max(e.from, e.to))}" ${ed ? '' : 'disabled'}></td>
        ${CF.type === 'road' ? `<td><select data-tseg="${e.id}" data-k="${k}" data-f="lane" ${ed ? '' : 'disabled'}>${[['', 'Cả 2'], ['T', 'Trái'], ['P', 'Phải']].map(([v, n]) => `<option value="${v}" ${(e.lane || '') === v ? 'selected' : ''}>${n}</option>`).join('')}</select></td>` : ''}
        <td class="r"><b>${fmtM(Math.abs(e.to - e.from), 2)}</b></td><td><input data-tseg="${e.id}" data-k="${k}" data-f="note" value="${esc(e.note || '')}" ${ed ? '' : 'disabled'}></td>
        <td class="nowrap"><button class="btn xs ghost" data-act="tGoKm" data-v="${(e.from + e.to) / 2}" title="Xem 3D">🧊</button>${ed ? `<button class="btn xs ghost danger" data-act="tDel" data-k="${k}" data-id="${e.id}">🗑</button>` : ''}</td></tr>`).join('') || '<tr><td colspan="6" class="muted">Chưa có ngày thi công nào.</td></tr>'}</tbody>
      ${ents.length ? `<tfoot><tr><td><b>Cộng</b></td><td></td><td></td><td class="r"><b>${fmtM(tot, 2)}</b></td><td colspan="2" class="small muted">lũy kế không trùng lặp: ${fmtM(st.Q[k].doneLen, 2)} m</td></tr></tfoot>` : ''}</table></div></section>`;
  }
  $('#tab-tinput').innerHTML = head + body;
}
function setTEntry(k, code, date) {
  if (!guard(S.active)) return;
  const BR = S.bridges[S.active], store = k === 'lining' ? BR.prog : (BR.wp ||= {});
  if (date) store[code] = { done: true, date, note: store[code]?.note || '' }; else delete store[code];
  changed();
}
// ---- BÁO CÁO TỔNG THỂ: hầm, cầu, đường (dự án QN-PLK)
function renderTotalReport(bar_) {
  const d = routeData(), sg = (S.project.signers || '').split(';').map(x => x.trim()).filter(Boolean);
  const per = (cfg, from = RP.from, to = RP.to) => tunnelState(cfg, S.bridges[cfg.id], D, from, to);
  const tuns = d.tgroups.map(t => ({ ...t, p: groupState(t.id, RP.from, RP.to) })), road = d.road && { ...d.road, p: per(d.road.cfg) };
  const brows = BRIDGE_IDS.map(id => ({ id, c: S.bridges[id].config, s: bridgeStats(id), Q: buildQty(id), w: warningsFor(id) }));
  const bPct = brows.reduce((a, r) => a + r.s.project, 0) / (brows.length || 1);
  const TT = Object.fromEntries(['pile', 'cap', 'body', 'capbeam', 'cast', 'girder', 'deck'].map(k => [k, brows.reduce((a, r) => ({ total: a.total + r.Q[k].total, done: a.done + r.Q[k].done, period: a.period + r.Q[k].period }), { total: 0, done: 0, period: 0 })]));
  const linPer = x => itemsOf(x.cfg).filter(([k]) => x.p.Q[k].periodLen > 0.05).map(([k]) => `${NM(k)} +${fmtM(x.p.Q[k].periodLen, 0)} m`).join('; ') || '–';
  const brPer = [['pile', 'cọc'], ['cap', 'bệ'], ['body', 'đốt thân'], ['capbeam', 'xà mũ'], ['cast', 'dầm đúc'], ['girder', 'dầm lắp'], ['deck', 'BMC']].filter(([k]) => TT[k]?.period).map(([k, n]) => `+${TT[k].period} ${n}`).join('; ') || '–';
  const wN = (c, st) => tunnelWarnings(c, st).length;
  const twarn = t => (t.st.tubes || [t.st]).flatMap((s2, i) => { const id = TUBES(t.id)[i], c = S.bridges[id].config; return tunnelWarnings(c, s2).map(w => ({ ...w, text: (t.n > 1 ? (c.tubeName || '') + ': ' : '') + w.text })); });
  const cats = [
    ...tuns.map(t => ['🚇 ' + esc(t.cfg.name), `${t.n > 1 ? t.n + ' ống × ' : ''}${fmtM((t.cfg.ch1 - t.cfg.ch0) / 1000, 2)} km`, t.st.project, linPer(t), twarn(t).length]),
    ['🌉 Cầu (' + NB() + ' cầu)', `${TT.pile.total} cọc · ${TT.girder.total} dầm`, bPct, brPer, brows.reduce((a, r) => a + r.w.filter(w => w.level === 'late').length, 0)],
    ...(road ? [['🛣️ ' + esc(road.cfg.name), `${fmtM(road.st.len / 1000, 2)} km`, road.st.project, linPer(road), wN(road.cfg, road.st)]] : []),
  ];
  const tP = tuns.length ? tuns.reduce((a, t) => a + t.st.project, 0) / tuns.length : null, mainP = [...(tP != null ? [tP] : []), bPct, ...(road ? [road.st.project] : [])], tot = mainP.reduce((a, x) => a + x, 0) / mainP.length;
  const linTable = x => `<table class="grid compact rpt"><thead><tr><th>Hạng mục</th><th class="r">Tổng (m)</th><th class="r">Trong kỳ</th><th class="r">Lũy kế</th><th class="r">Còn lại</th><th>% lũy kế</th></tr></thead><tbody>
    ${itemsOf(x.cfg).map(([k]) => { const Q = x.p.Q[k], pc = x.p.pct(k); return `<tr><td><i class="sw" style="background:${COLS(x.cfg)[k]}"></i>${NM(k)}</td><td class="r">${fmtM(Q.len, 0)}</td><td class="r">${Q.periodLen ? '+' + fmtM(Q.periodLen, 1) : '–'}</td><td class="r"><b>${fmtM(Q.doneLen, 1)}</b></td><td class="r">${fmtM(Q.len - Q.doneLen, 1)}</td><td class="rbar">${bar(pc, COLS(x.cfg)[k])}<b>${pc.toFixed(1)}%</b></td></tr>`; }).join('')}</tbody></table>`;
  const f = o => `${o.done}/${o.total}`;
  let n = 0, m = 0; const H = t => { m = 0; return `<h3>${['I', 'II', 'III', 'IV', 'V', 'VI'][n++]}. ${t}</h3>`; }, H2 = t => `<h4 class="rp-h4">${n}.${++m}. ${t}</h4>`;
  // cảnh báo gộp theo nhóm (không lặp lại số liệu đã có ở các bảng)
  const WG = [...tuns.map(t => ['🚇 ' + t.cfg.name, twarn(t).map(w => w.text)]), ...(road ? [['🛣️ ' + road.cfg.name, tunnelWarnings(road.cfg, road.st).map(w => w.text)]] : []),
    ['🌉 Cầu – siêu âm, PDA, khoan mùn quá hạn', brows.flatMap(r => r.w.filter(w => w.level === 'late').map(w => `${r.c.name}: ${w.text}`))], ...(CTR_ON() ? [['👷 Nhà thầu chậm tiến độ', ctrWarnings().map(w => w.text)]] : [])].filter(g => g[1].length);
  const nW = WG.reduce((a, g) => a + g[1].length, 0);
  $('#tab-report').innerHTML = bar_ + `<div id="report" class="report">
   ${reportHead(`BÁO CÁO TIẾN ĐỘ TỔNG THỂ${PTX()}`, esc(S.project.projectName) + ' · Km39+740 – Km60+000')}
   ${H('Tổng hợp chung')}
   <p class="rp-lead">Đến ngày <b>${fmtDate(D)}</b>, toàn dự án đạt <b>${tot.toFixed(1)}%</b> (trung bình ${mainP.length} hạng mục chính)${RP.from ? `; kỳ báo cáo ${fmtDate(RP.from)} – ${fmtDate(RP.to)}` : ''}. ${nW ? `Có <b class="late">${nW} cảnh báo</b> cần xử lý (mục ${['I', 'II', 'III', 'IV', 'V'][CTR_ON() ? 3 : 2]}).` : 'Không có cảnh báo quá hạn.'}</p>
   <table class="grid compact rpt"><thead><tr><th>Hạng mục chính</th><th>Quy mô</th><th>% lũy kế</th><th>Thi công trong kỳ</th><th class="c">Cảnh báo</th></tr></thead><tbody>
   ${cats.map(c => `<tr><td><b>${c[0]}</b></td><td class="small">${c[1]}</td><td class="rbar">${bar(c[2])}<b>${c[2].toFixed(1)}%</b></td><td class="small">${c[3]}</td><td class="c">${c[4] ? `<b class="late">${c[4]}</b>` : '✓'}</td></tr>`).join('')}
   <tr class="tot"><td><b>Toàn dự án</b></td><td></td><td class="rbar">${bar(tot)}<b>${tot.toFixed(1)}%</b></td><td></td><td></td></tr></tbody></table>
   <div class="rp-strip">${routeStripSVG(d)}</div>
   ${H('Chi tiết theo hạng mục')}
   ${tuns.map(t => H2(esc(t.cfg.name) + ` <span class="muted small">· ${esc(t.cfg.km)}${t.n > 1 ? ' · ' + t.n + ' ống' : ''}</span>`) + linTable(t)).join('')}
   ${H2(`Cầu – ${NB()} cầu <span class="muted small">· đã làm/tổng, <em class="inper">+</em> trong kỳ</span>`)}
   <table class="grid compact rpt"><thead><tr><th>Cầu</th><th class="c">Cọc</th><th class="c">Bệ</th><th class="c">Thân (đốt)</th><th class="c">Xà mũ</th><th class="c">Đúc dầm</th><th class="c">Lắp dầm</th><th class="c">BMC</th><th>% hoàn thành</th></tr></thead><tbody>
   ${brows.map(r => `<tr><td><b>${esc(r.c.name)}</b></td>${['pile', 'cap', 'body', 'capbeam', 'cast', 'girder', 'deck'].map(k => `<td class="c">${f(r.Q[k])}${r.Q[k].period ? ` <em class="inper">+${r.Q[k].period}</em>` : ''}</td>`).join('')}<td class="rbar">${bar(r.s.project)}<b>${r.s.project.toFixed(1)}%</b></td></tr>`).join('')}
   <tr class="tot"><td><b>Cộng</b></td>${['pile', 'cap', 'body', 'capbeam', 'cast', 'girder', 'deck'].map(k => `<td class="c"><b>${f(TT[k])}</b>${TT[k].period ? ` <em class="inper">+${TT[k].period}</em>` : ''}</td>`).join('')}<td class="rbar">${bar(bPct)}<b>${bPct.toFixed(1)}%</b></td></tr></tbody></table>
   ${road ? H2(esc(road.cfg.name) + ` <span class="muted small">· ${esc(road.cfg.km)} · tính ${fmtM(road.st.len / 1000, 2)} km${CTR_ON() ? ' (không gồm đoạn NBM, Dacinco)' : ''}</span>`) + linTable(road) : ''}
   ${CTR_ON() ? H('Tiến độ theo nhà thầu') + ctrHTML(false) : ''}
   ${H('Cảnh báo và kiến nghị')}
   ${nW ? WG.map(([g, L]) => `<div class="rp-wg"><b>${esc(g)}</b> <span class="muted small">(${L.length})</span><ul class="rp-warn">${L.slice(0, 8).map(x => `<li>${esc(x)}</li>`).join('')}${L.length > 8 ? `<li class="muted">… và ${L.length - 8} cảnh báo khác</li>` : ''}</ul></div>`).join('') : '<p>Không có cảnh báo quá hạn tại ngày báo cáo.</p>'}
   ${(() => { const K = []; if (CTR_ON()) for (const w of ctrWarnings()) K.push(`Đề nghị ${CTR[w.k].full} bổ sung nhân lực, thiết bị, lập biện pháp đẩy nhanh tiến độ${w.level === 'late' ? ' (chậm tiến độ)' : ''}.`);
      const lb = brows.filter(r => r.w.some(w => w.level === 'late')); if (lb.length) K.push(`Hoàn thành thí nghiệm kiểm tra cọc (siêu âm, PDA, khoan mùn) quá hạn tại: ${lb.map(r => r.c.name).join(', ')}.`);
      if (tuns.some(t => twarn(t).length) || (road && tunnelWarnings(road.cfg, road.st).length)) K.push('Rà soát trình tự thi công các đoạn có cảnh báo trình tự (hầm, đường); bổ sung nghiệm thu lớp dưới trước khi thi công lớp trên.');
      return K.length ? `<p class="rp-k"><b>Kiến nghị:</b></p><ol class="rp-warn">${K.map(x => `<li>${esc(x)}</li>`).join('')}</ol>` : ''; })()}
   ${sg.length ? `<div class="sign" style="grid-template-columns:repeat(${sg.length},1fr)">${sg.map(x => `<div>${esc(x)}<br><br><br></div>`).join('')}</div>` : ''}</div>`;
}
// ---- báo cáo hầm
function renderTunnelReport(bar_, ids = BRIDGE_IDS) {
  const rows = ids.map(id => ({ id, c: S.bridges[id].config, s: tunnelState(S.bridges[id].config, S.bridges[id], D, RP.from, RP.to) }));
  const sg = (S.project.signers || '').split(';').map(x => x.trim()).filter(Boolean);
  const twin = rows.length > 1 && !TUNP(), tnm = r => twin ? (r.c.tubeName || r.c.name) : r.c.name;
  const det = rows.flatMap(r => tEvents(r.id).filter(e => e.d >= RP.from && e.d <= RP.to).map(e => ({ ...e, tube: tnm(r) }))).sort((a, b) => a.d.localeCompare(b.d) || a.k.localeCompare(b.k));
  $('#tab-report').innerHTML = bar_ + `<div id="report" class="report">
   ${reportHead(`BÁO CÁO TIẾN ĐỘ${PTX()} – ${esc((TUNP() ? S.project.shortName || S.project.projectName : rows[0].c.name).toUpperCase())}`, esc(S.project.projectName) + (TUNP() ? '' : ' · ' + esc(rows[0].c.km)))}
   ${twin ? (() => { const all = combState(rows.map(r => r.s)), its = TI(rows[0].c), C = COLS(rows[0].c);
      const cell = (Q, p) => `<td class="r">${Q.periodLen ? '+' + fmtM(Q.periodLen, 1) : '–'}</td><td class="r"><b>${fmtM(Q.doneLen, 1)}</b></td><td class="r">${p.toFixed(1)}%</td>`;
      return `<h3>Khối lượng theo ống hầm <span class="muted small">· đơn vị m · mỗi ống ${fmtM(rows[0].s.len, 0)} m</span></h3>
      <table class="grid compact rpt tube-cmp"><thead><tr><th rowspan="2">Hạng mục</th>${rows.map(r => `<th colspan="3" class="c">${esc(tnm(r))}</th>`).join('')}<th colspan="4" class="c">Cả hầm (${rows.length} ống)</th></tr>
        <tr>${rows.map(() => '<th class="r">Trong kỳ</th><th class="r">Lũy kế</th><th class="r">%</th>').join('')}<th class="r">Tổng</th><th class="r">Trong kỳ</th><th class="r">Lũy kế</th><th>%</th></tr></thead><tbody>
      ${its.map(([k, n]) => `<tr><td><i class="sw" style="background:${C[k]}"></i>${n}</td>${rows.map(r => cell(r.s.Q[k], r.s.pct(k))).join('')}<td class="r">${fmtM(all.Q[k].len, 0)}</td><td class="r">${all.Q[k].periodLen ? '+' + fmtM(all.Q[k].periodLen, 1) : '–'}</td><td class="r"><b>${fmtM(all.Q[k].doneLen, 1)}</b></td><td class="rbar">${bar(all.pct(k), C[k])}<b>${all.pct(k).toFixed(1)}%</b></td></tr>`).join('')}
      <tr class="tot"><td><b>Trung bình</b></td>${rows.map(r => `<td></td><td></td><td class="r"><b>${r.s.project.toFixed(1)}%</b></td>`).join('')}<td></td><td></td><td></td><td class="rbar">${bar(all.project)}<b>${all.project.toFixed(1)}%</b></td></tr></tbody></table>`; })() : ''}
   ${rows.map(r => `<h3>${esc(tnm(r))} <span class="muted small">· ${esc(r.c.km)} · ${fmtM(r.s.len, 2)} m</span></h3>
    <div class="rp-kpis lin" style="--n:${TI(r.c).length}"><div class="rk-main"><b>${r.s.project.toFixed(1)}%</b><span>trung bình ${TI(r.c).length} hạng mục</span><em>+${fmtM(TI(r.c).reduce((a, [k]) => a + r.s.Q[k].periodLen, 0))} m trong kỳ</em></div>${TI(r.c).map(([k]) => `<div style="--c:${COLS(r.c)[k]}"><span>${NM(k)}</span><b>${r.s.pct(k).toFixed(1)}%</b>${r.s.Q[k].periodLen ? `<em>+${fmtM(r.s.Q[k].periodLen)} m</em>` : '<em class="muted">–</em>'}</div>`).join('')}</div>
    <table class="grid compact rpt"><thead><tr><th>Hạng mục</th><th>ĐVT</th><th class="r">Tổng</th><th class="r">Trong kỳ</th><th class="r">Lũy kế</th><th class="r">Còn lại</th><th>% lũy kế</th><th class="r">${r.c.type === 'road' ? 'Ngày TC' : 'Block / ngày TC'}</th></tr></thead><tbody>
    ${TI(r.c).map(([k, n]) => { const Q = r.s.Q[k], p = r.s.pct(k); return `<tr><td><i class="sw" style="background:${COLS(r.c)[k]}"></i>${n}</td><td>m</td><td class="r">${fmtM(Q.len, 2)}</td><td class="r">${Q.periodLen ? '+' + fmtM(Q.periodLen, 2) : '–'}</td><td class="r"><b>${fmtM(Q.doneLen, 2)}</b></td><td class="r">${fmtM(Q.len - Q.doneLen, 2)}</td><td class="rbar">${bar(p, COLS(r.c)[k])}<b>${p.toFixed(1)}%</b></td><td class="r">${!isBlockItem(k) ? Q.days + ' ngày' : `${Q.done}/${Q.total}${Q.period ? ` (+${Q.period})` : ''}`}</td></tr>`; }).join('')}</tbody></table>
    <div class="rp-strip">${stripSVG(r.c, r.s, COLS(r.c))}</div>`).join('')}
   <h3>Chi tiết thi công trong kỳ (${det.length})</h3>
   ${det.length ? `<table class="grid compact small"><thead><tr><th>Ngày</th>${rows.length > 1 ? '<th>Ống hầm</th>' : ''}<th>Hạng mục</th><th>Vị trí</th><th class="r">Khối lượng (m)</th></tr></thead><tbody>${det.map(e => `<tr><td>${fmtDate(e.d)}</td>${rows.length > 1 ? `<td>${esc(e.tube)}</td>` : ''}<td>${TNAME[e.k]}</td><td>${esc(e.where)}</td><td class="r">${fmtM(e.m, 2)}</td></tr>`).join('')}</tbody></table>` : '<p class="muted">Không có khối lượng thi công trong kỳ.</p>'}
   ${rows.flatMap(r => tunnelWarnings(r.c, r.s)).length ? `<h3>Cảnh báo trình tự</h3>${rows.flatMap(r => tunnelWarnings(r.c, r.s).map(w => `<p class="${w.level === 'late' ? 'late' : ''}">⚠ ${esc(tnm(r))}: ${esc(w.text)} – <span class="small">${esc(w.sub)}</span></p>`)).join('')}` : ''}
   ${sg.length ? `<div class="sign" style="grid-template-columns:repeat(${sg.length},1fr)">${sg.map(x => `<div>${esc(x)}<br><br><br></div>`).join('')}</div>` : ''}</div>`;
}
// ---- cài đặt dự án hầm
function renderTunnelSettings() {
  const c = CF, ad = !ONLINE || isAdmin(), road = ROADK(), mixed = MIXED();
  const exTxt = (c.excl || []).map(x => `${fmtKm(x.from)} - ${fmtKm(x.to)} ${x.name}`).join('\n');
  const itemCard = road ? `<div class="card"><h3>Tuyến đường đang chọn</h3>
    <label class="full">Tên<input data-tcfg="name" value="${esc(c.name)}" ${ad ? '' : 'disabled'}></label>
    <table class="grid compact kv"><tbody><tr><td>Lý trình</td><td>${esc(c.km)}</td></tr><tr><td>Chiều dài tuyến</td><td>${fmtM(c.ch1 - c.ch0, 2)} m</td></tr>
    <tr><td>Tính khối lượng</td><td>${fmtM(TST?.len || 0, 2)} m (đã trừ cầu, hầm)</td></tr>
    <tr><td>Kết cấu (dưới → trên)</td><td>${TI().map(([k]) => NM(k)).join(' → ')}</td></tr></tbody></table>
    <label class="full">Đoạn không tính khối lượng đường (cầu, hầm) – mỗi dòng: Km đầu - Km cuối Tên
      <textarea id="rExcl" rows="${Math.min(12, (c.excl || []).length + 2)}" ${ad ? '' : 'disabled'}>${esc(exTxt)}</textarea></label>
    <p class="small muted">Lý trình cầu lấy theo lý trình tim cầu ± ½ tổng chiều dài nhịp + 8 m mỗi đầu (ước tính). Cầu Gròi 2 (Km45+882,55), Gròi 3 (Km48+047,78) chưa có trong danh sách theo dõi – thêm dòng nếu cần trừ.</p></div>`
    : `<div class="card"><h3>${mixed ? 'Hầm đang chọn' : 'Ống hầm đang chọn'}</h3>
    <label class="full">Tên ${mixed ? 'hầm' : 'ống hầm'}<input data-tcfg="name" value="${esc(c.name)}" ${ad ? '' : 'disabled'}></label>
    <table class="grid compact kv"><tbody><tr><td>Lý trình</td><td>${esc(c.km)}</td></tr><tr><td>Chiều dài</td><td>${fmtM(c.ch1 - c.ch0, 2)} m</td></tr>
    <tr><td>Hạng mục theo dõi</td><td>${TI().map(([k]) => NM(k)).join(', ')}</td></tr>
    <tr><td>Số block vỏ hầm</td><td>${c.blocks.length} block (dày ${[...new Set(c.blocks.map(b => b.t))].join(' / ')} cm)${c.blocksNote ? `<div class="small muted">${esc(c.blocksNote)}</div>` : ''}</td></tr>
    <tr><td>Đoạn vỏ đã thi công trước</td><td>${preLen(c) ? `${fmtM(preLen(c), 2)} m: ${esc(preTxt(c))}` : 'không'}</td></tr></tbody></table>
    ${mixed && ad ? `<label>Chia lại block đều, dài (m)<input type="number" id="akBlockL" min="4" max="30" step="0.5" value="${(+(c.blocks[0]?.L || 12)).toFixed(1)}"></label><p class="tiny muted">Tiến độ block giữ theo mã B1, B2… Khi có bảng block thiết kế, gửi file để cập nhật chính xác.</p>` : ''}
    ${TUNP() ? '<p class="small muted">Muốn đổi lý trình, danh sách block hoặc vị trí đoạn đã thi công: tải "File mẫu của dự án đang mở", sửa rồi chọn "Cập nhật dự án đang mở" (tiến độ các block giữ nguyên mã được giữ lại).</p>' : ''}</div>`;
  $('#tab-settings').innerHTML = `<div class="set-grid">${onlineSettingsHTML()}
  ${ad ? importCardHTML() + projectCardHTML() + '</div>' : ''}
  ${itemCard}
  <div class="card wide"><h3>Dữ liệu</h3><div class="btns">
    <button class="btn" data-act="backup">💾 Sao lưu (JSON)</button>${ad ? '<button class="btn ghost" data-act="restore">📂 Khôi phục từ JSON</button>' : ''}
    <button class="btn ghost" data-act="xlsx">⬇ Xuất Excel tiến độ ${road ? 'đường' : 'hầm'}</button></div>
    ${mixed ? '<p class="small muted">Cài đặt riêng của từng cầu (mố trụ, nhịp, dầm, quy tắc siêu âm / PDA): chọn cầu ở ô "Hạng mục" đầu trang.</p>' : ''}</div>
  </div><p class="small muted center">Phiên bản ${APP_VERSION} · ${mixed ? 'dự án cầu – hầm – đường' : 'dự án hầm'}</p>`;
}
function tunnelXlsx(ids = BRIDGE_IDS) {
  const cfg0 = S.bridges[ids[0]].config, items = TI(cfg0), road = cfg0.type === 'road';
  const sheets = [], sum = [[road ? 'Tuyến' : 'Ống hầm', 'Lý trình', 'Chiều dài tính KL (m)', ...items.flatMap(([, n]) => [n + ' đã TC (m)', '%'])]];
  sheets.push({ name: 'Tong hop', rows: sum, widths: [24, 30, 14, ...Array(items.length * 2).fill(14)] });
  for (const id of ids) {
    const b = S.bridges[id], c = b.config, s2 = tunnelState(c, b, D), its = TI(c);
    sum.push([c.name, c.km, +s2.len.toFixed(2), ...its.flatMap(([k]) => [+s2.Q[k].doneLen.toFixed(2), +s2.pct(k).toFixed(1)])]);
    if (its.some(([k]) => isBlockItem(k))) {
      const bl = [['Block', 'Từ lý trình', 'Đến lý trình', 'Dài (m)', 'Dày (cm)', 'Lớp phòng nước – ngày', 'BT vỏ hầm – ngày']];
      for (const x of s2.blocks) bl.push([x.name, fmtKm(x.s), fmtKm(x.e), +(x.e - x.s).toFixed(2), x.t, b.wp?.[x.code]?.done ? fmtDate(b.wp[x.code].date) || 'Đã TC' : '', b.prog[x.code]?.done ? fmtDate(b.prog[x.code].date) || 'Đã TC' : '']);
      sheets.push({ name: sheetName(c.name + ' - block'), rows: bl, widths: [16, 14, 14, 9, 9, 18, 18] });
    }
    const sg = [['Ngày', 'Hạng mục', 'Từ lý trình', 'Đến lý trình', 'Dài (m)', 'Ghi chú']];
    for (const [k] of its.filter(([k]) => !isBlockItem(k))) for (const e of Object.values(b[k] || {}).sort((x, y) => x.date.localeCompare(y.date))) sg.push([fmtDate(e.date), TNAME[k], fmtKm(Math.min(e.from, e.to)), fmtKm(Math.max(e.from, e.to)), +Math.abs(e.to - e.from).toFixed(2), e.note || '']);
    sheets.push({ name: sheetName(c.name + ' - theo ngay'), rows: sg, widths: [12, 30, 14, 14, 10, 30] });
  }
  download(`tien-do-${road ? 'duong' : 'ham'}_${D.replace(/-/g, '')}.xlsx`, toXLSX(sheets));
}

// ================================================================ BÁO CÁO
function reportHead(title, sub) {
  return `<div class="rp-head"><img class="rp-logo" src="${$('#hdrLogo').src}" alt="Logo"><div class="grow"><div class="rp-lab">${esc(S.project.orgReport || '')}</div><h2>${title}</h2><div>${sub}</div></div><div class="r">${RP.period && RP.period !== 'custom' ? `<b class="rp-plh">${periodLabel()}</b><br>` : ''}Kỳ báo cáo: <b>${fmtDate(RP.from)} – ${fmtDate(RP.to)}</b><br>Lũy kế đến ngày: <b>${fmtDate(D)}</b></div></div>`;
}
// dòng có thanh tiến độ: hạng mục | ĐVT | tổng | trong kỳ | lũy kế | còn lại | % + thanh
const qRow = (n, u, o, c) => `<tr><td>${n}</td><td>${u}</td><td class="r">${o.total.toLocaleString('vi-VN')}</td><td class="r">${o.period ? '+' + o.period.toLocaleString('vi-VN') : '–'}</td><td class="r"><b>${o.done.toLocaleString('vi-VN')}</b></td><td class="r">${(o.total - o.done).toLocaleString('vi-VN')}</td><td class="rbar">${bar(pct(o.done, o.total), c)}<b>${pct(o.done, o.total).toFixed(0)}%</b></td></tr>`;
const qHead = '<thead><tr><th>Hạng mục</th><th>ĐVT</th><th class="r">Tổng</th><th class="r">Trong kỳ</th><th class="r">Lũy kế</th><th class="r">Còn lại</th><th>% lũy kế</th></tr></thead>';
// khối lượng thi công của 1 cầu, có số trong kỳ
function buildQty(id) {
  const b = S.bridges[id], m = id === S.active ? { comps } : modelOf(id);
  const st = id === S.active ? E.st : evaluate(m.comps, b.prog, b.cast, D).st;
  const z = () => ({ total: 0, done: 0, period: 0 }), Q = { pile: z(), cap: z(), body: z(), capbeam: z(), cast: z(), girder: z(), deck: z(), yard: 0 };
  for (const c of m.comps) {
    const s = st.get(c.code) || 'none', o = Q[c.cat];
    o.total++; if (s === 'done') o.done++; if (inP(b.prog[c.code], RP.from, RP.to)) o.period++;
    if (c.type === 'girder') { Q.cast.total++; if (s !== 'none') Q.cast.done++; if (inP(b.cast[c.code], RP.from, RP.to)) Q.cast.period++; if (s === 'cast') Q.yard++; }
  }
  return Q;
}
const BROWS = [['pile', 'Cọc khoan nhồi', 'cọc'], ['cap', 'Bệ mố/trụ', 'bệ'], ['body', 'Thân mố/trụ', 'đốt'], ['capbeam', 'Xà mũ', 'phần'], ['cast', 'Đúc dầm tại bãi', 'phiến'], ['girder', 'Lắp dầm', 'phiến'], ['deck', 'Bản mặt cầu', 'nhịp']];
// kỳ báo cáo: ngày / tuần (thứ Hai – Chủ nhật) / tháng; lũy kế tính đến cuối kỳ (không quá hôm nay)
const monday = d => addDays(d, -((new Date(d + 'T00:00:00Z').getUTCDay() + 6) % 7));
const isoWeek = d => { const t = new Date(d + 'T00:00:00Z'); t.setUTCDate(t.getUTCDate() + 3 - (t.getUTCDay() + 6) % 7); const y = t.getUTCFullYear(), w1 = new Date(Date.UTC(y, 0, 4)); return [1 + Math.round(((t - w1) / 864e5 - 3 + (w1.getUTCDay() + 6) % 7) / 7), y]; };
const PTX = () => ({ day: ' NGÀY', week: ' TUẦN', month: ' THÁNG' })[RP.period] || '';
function periodLabel() {
  if (RP.period === 'day') return 'Ngày ' + fmtDate(RP.from);
  if (RP.period === 'week') { const [w, y] = isoWeek(RP.from); return `Tuần ${w}/${y} (${fmtDate(RP.from).slice(0, 5)} – ${fmtDate(RP.to).slice(0, 5)})`; }
  if (RP.period === 'month') return 'Tháng ' + RP.from.slice(5, 7) + '/' + RP.from.slice(0, 4);
  return `${fmtDate(RP.from)} – ${fmtDate(RP.to)}`;
}
function setPeriod(kind, anchor = D) {
  RP.period = kind;
  if (kind === 'day') RP.from = RP.to = anchor;
  else if (kind === 'week') { RP.from = monday(anchor); RP.to = addDays(RP.from, 6); }
  else if (kind === 'month') { RP.from = anchor.slice(0, 8) + '01'; const n = new Date(Date.UTC(+anchor.slice(0, 4), +anchor.slice(5, 7), 0)).getUTCDate(); RP.to = anchor.slice(0, 8) + String(n).padStart(2, '0'); }
  if (kind !== 'custom') { const t = todayISO(), nd = RP.to < t ? RP.to : t; if (nd !== D) { D = nd; $('#viewDate').value = D; recompute(false); } }
  renderReport();
}
function renderReport() { renderReport0(); try { reportExtras(); } catch (e) { console.warn(e); } }
function renderReport0() {
  if (!RP.period) { RP.period = 'month'; RP.from = D.slice(0, 8) + '01'; const n = new Date(Date.UTC(+D.slice(0, 4), +D.slice(5, 7), 0)).getUTCDate(); RP.to = D.slice(0, 8) + String(n).padStart(2, '0'); }
  if (!RP.to) RP.to = D;
  if (!RP.from) RP.from = D.slice(0, 8) + '01';
  if (!RP.mode) RP.mode = MIXED() ? 'total' : 'all';
  if (RP.mode === 'total' && !MIXED()) RP.mode = 'all';
  if (RP.mode === 'multi' && !isAdmin()) RP.mode = '';
  if (!RP.mode) RP.mode = MIXED() ? 'total' : 'all';
  if (RP.mode.startsWith('x:') && !XIDS.includes(RP.mode.slice(2))) RP.mode = 'all';
  if (RP.mode === 'one' && MIXED() && LIN()) RP.mode = 'x:' + PRIM(S.active);
  if (RP.mode.startsWith('x:') && isSec(RP.mode.slice(2))) RP.mode = 'x:' + PRIM(RP.mode.slice(2));
  const bar_ = `<div class="no-print tbl-actions rp-bar">
    ${TUNP() ? '' : `<select id="rpMode">${MIXED() ? `<option value="total" ${RP.mode === 'total' ? 'selected' : ''}>📋 Báo cáo tổng thể (hầm, cầu, đường)</option>` : ''}<option value="all" ${RP.mode === 'all' ? 'selected' : ''}>📊 Báo cáo ${NB()} cầu</option><option value="one" ${RP.mode === 'one' ? 'selected' : ''}>🌉 Báo cáo từng cầu</option>${XIDS.filter(id => !isSec(id)).map(id => `<option value="x:${id}" ${RP.mode === 'x:' + id ? 'selected' : ''}>${KIND(S.bridges[id].config) === 'road' ? '🛣️' : '🚇'} Báo cáo ${esc(S.bridges[id].config.name)}</option>`).join('')}</select>`}
    ${RP.mode === 'one' && !TUNP() ? `<select id="rpBridge">${BRIDGE_IDS.map(id => `<option value="${id}" ${id === S.active ? 'selected' : ''}>${esc(S.bridges[id].config.name)}</option>`).join('')}</select>` : ''}
    <span class="rp-period"><span class="seg">${[['day', 'Ngày'], ['week', 'Tuần'], ['month', 'Tháng'], ['custom', 'Tùy chọn']].map(([k, n]) => `<button data-act="rpPer" data-k="${k}" class="${RP.period === k ? 'on' : ''}">${n}</button>`).join('')}</span>
      ${RP.period !== 'custom' ? `<button class="btn ghost sm" data-act="rpPrev" title="Kỳ trước">◀</button><span class="rp-pl">${periodLabel()}</span><button class="btn ghost sm" data-act="rpNext" title="Kỳ sau">▶</button>` : ''}</span>
    ${RP.period === 'custom' ? `<label class="dt">Từ <input type="date" id="rpFrom" value="${RP.from}"></label><label class="dt">đến <input type="date" id="rpTo" value="${RP.to}"></label>` : ''}
    <button class="btn" data-act="print" title="In hoặc lưu PDF (A4 ngang)">🖨️ In / PDF</button><button class="btn ghost" data-act="${RP.mode === 'multi' ? 'mpXlsx' : 'rpXlsx'}">⬇ Excel báo cáo</button>${RP.mode === 'one' && !TUNP() ? '<button class="btn ghost" data-act="snap">📷 Chụp hình mô hình</button>' : ''}
    ${RP.mode !== 'multi' ? `<label class="chk sm"><input type="checkbox" id="rpCharts" ${RP.charts !== false ? 'checked' : ''}> Biểu đồ</label><button class="btn ghost sm" data-act="rpSnap3d" title="Chèn ảnh đang hiện ở tab Mô hình 3D vào báo cáo">📷 ${RP.img3d ? 'Chụp lại' : 'Chèn'} ảnh 3D</button>${RP.img3d ? '<button class="btn ghost sm" data-act="rpNo3d">✕ Bỏ ảnh 3D</button>' : ''}` : ''}
    ${isAdmin() && ONLINE !== null && regList().length > 1 ? `<button class="btn ${RP.mode === 'multi' ? '' : 'ghost'} sm" data-act="rpMulti">🗂 ${RP.mode === 'multi' ? 'Về báo cáo dự án đang mở' : 'Báo cáo nhiều dự án'}</button>` : ''}</div>`;
  if (RP.mode === 'multi') { renderMultiReport(bar_); return; }
  if (TUNP()) { renderTunnelReport(bar_); return; }
  if (RP.mode.startsWith('x:') && S.bridges[RP.mode.slice(2)]) { renderTunnelReport(bar_, TUBES(RP.mode.slice(2))); return; }
  if (RP.mode === 'total') { renderTotalReport(bar_); return; }
  const sg = (S.project.signers || '').split(';').map(x => x.trim()).filter(Boolean);
  const sign = sg.length ? `<div class="sign" style="grid-template-columns:repeat(${sg.length},1fr)">${sg.map(x => `<div>${esc(x)}<br><br><br></div>`).join('')}</div>` : '';
  if (RP.mode === 'all') {
    const rows = BRIDGE_IDS.map(id => ({ id, c: S.bridges[id].config, s: bridgeStats(id), Q: buildQty(id), q: testQty(id, RP.from, RP.to), w: warningsFor(id) }));
    const TT = qtyTotals(BRIDGE_IDS, RP.from, RP.to);
    const sumQ = k => rows.reduce((a, r) => ({ total: a.total + r.Q[k].total, done: a.done + r.Q[k].done, period: a.period + r.Q[k].period }), { total: 0, done: 0, period: 0 });
    const allW = rows.flatMap(r => r.w), late = allW.filter(w => w.level === 'late');
    const projPct = rows.reduce((a, r) => a + r.s.project, 0) / rows.length;
    const cellQ = (o, c) => `${cellP(o.done, o.total, c)}${o.period ? `<div class="tiny inper">+${o.period} trong kỳ</div>` : ''}`;
    $('#tab-report').innerHTML = bar_ + `<div id="report" class="report">
     ${reportHead(`BÁO CÁO TIẾN ĐỘ${PTX()} ${NB()} CẦU${S.project.shortName ? ' – ' + esc(S.project.shortName.toUpperCase()) : ''}`, esc(S.project.projectName))}
     <div class="rp-kpis"><div><b>${projPct.toFixed(1)}%</b><span>hoàn thành TB ${NB()} cầu</span></div><div><b>${sumQ('pile').done}/${sumQ('pile').total}</b><span>cọc khoan nhồi</span></div><div><b>${sumQ('girder').done}/${sumQ('girder').total}</b><span>dầm đã lắp</span></div>
       <div><b>${TT.sec.done}/${TT.sec.total}</b><span>mặt cắt siêu âm</span></div><div><b>${TT.pda.done}/${TT.pda.total}</b><span>cọc PDA</span></div><div class="${late.length ? 'bad' : 'good'}"><b>${late.length}</b><span>cảnh báo quá hạn</span></div></div>
     <h3>1. Tiến độ thi công các hạng mục</h3>
     <table class="grid compact rpt"><thead><tr><th>Cầu</th><th>% HT</th>${BROWS.map(([, n]) => `<th>${n}</th>`).join('')}</tr></thead><tbody>
     ${rows.map(r => `<tr><td><b>${esc(r.c.name)}</b></td><td class="rbar">${bar(r.s.project)}<b>${r.s.project.toFixed(0)}%</b></td>${BROWS.map(([k]) => `<td>${cellQ(r.Q[k], k === 'cast' ? col('cast') : '')}</td>`).join('')}</tr>`).join('')}</tbody>
     <tfoot><tr><td><b>Cộng</b></td><td class="rbar"><b>${projPct.toFixed(0)}%</b></td>${BROWS.map(([k]) => `<td>${cellQ(sumQ(k), k === 'cast' ? col('cast') : '')}</td>`).join('')}</tr></tfoot></table>
     <h3>2. Tiến độ thí nghiệm cọc</h3>
     <table class="grid compact rpt"><thead><tr><th>Cầu</th><th>Cọc đã thi công</th><th>Siêu âm (cọc)</th><th>Siêu âm (mặt cắt)</th><th>PDA (cọc)</th><th>Khoan mùn (cọc)</th><th>Cảnh báo</th></tr></thead><tbody>
     ${rows.map(r => { const wl = r.w.filter(x => x.level === 'late').length; return `<tr><td><b>${esc(r.c.name)}</b></td>${['built', 'sa', 'sec', 'pda', 'km'].map(k => `<td>${cellQ(r.q[k], k === 'built' ? '' : BLUE)}</td>`).join('')}<td class="c">${r.w.length ? `<span class="wbadge ${wl ? 'late' : 'due'}">${wl ? '⚠ ' + wl : '⏳ ' + r.w.length}</span>` : '<span class="okmark">✔</span>'}</td></tr>`; }).join('')}</tbody>
     <tfoot><tr><td><b>Cộng</b></td>${['built', 'sa', 'sec', 'pda', 'km'].map(k => `<td>${cellQ(TT[k], k === 'built' ? '' : BLUE)}</td>`).join('')}<td class="c"><b>${late.length}</b></td></tr></tfoot></table>
     <h3>3. Cảnh báo chậm (${allW.length}: quá hạn ${late.length}, sắp đến hạn ${allW.length - late.length})</h3>
     ${warnListHTML(allW, true)}
     <p class="small muted">Quy tắc cảnh báo: siêu âm ${CHECK_RULES.saDays} ngày sau khi hoàn thiện cọc cuối của mố/trụ; PDA ${CHECK_RULES.pdaDays} ngày tính từ cọc đầu tiên của mố/trụ chỉ định (cọc PDA mặc định là cọc thi công đầu tiên); khoan mùn phải theo kịp tỷ lệ cọc đã thi công.</p>
     ${sign}</div>`;
    return;
  }
  const id = S.active, q = testQty(id, RP.from, RP.to), Q = buildQty(id), w = warningsFor(id), s = stats();
  const late = w.filter(x => x.level === 'late').length, sm = (st, d) => `${d}`;
  const inPeriod = [];
  for (const c of comps) {
    const p = PROG[c.code], k = CAST[c.code];
    if (inP(p, RP.from, RP.to)) inPeriod.push({ c, date: p.date, what: c.type === 'girder' ? 'Lắp dầm' : 'Thi công' });
    if (c.type === 'girder' && inP(k, RP.from, RP.to)) inPeriod.push({ c, date: k.date, what: 'Đúc dầm' });
  }
  inPeriod.sort((a, b) => a.date.localeCompare(b.date) || a.c.code.localeCompare(b.c.code, 'vi', { numeric: true }));
  const two = rr => { const h = Math.ceil(rr.length / 2); return rr.slice(0, h).map((r, i) => `<tr>${r}${rr[i + h] || `<td colspan=${(r.match(/<td/g) || []).length}></td>`}</tr>`).join(''); };
  const f = a => a[1] ? `${a[0]}/${a[1]}` : '–';
  const BR = S.bridges[id];
  const saSup = sp => { const n = pileNames(sp); const d = n.filter(p => doneAt(BR.sa?.[p], D)).length; return [d, n.length]; };
  $('#tab-report').innerHTML = bar_ + `<div id="report" class="report">
   ${reportHead('BÁO CÁO TIẾN ĐỘ' + PTX() + ' – ' + esc(CF.name.toUpperCase()), esc(S.project.projectName) + ' · Lý trình ' + esc(CF.km))}
   <div class="rp-kpis"><div><b>${s.project.toFixed(1)}%</b><span>hoàn thành cầu</span></div><div><b>${Q.pile.done}/${Q.pile.total}</b><span>cọc khoan nhồi</span></div><div><b>${Q.girder.done}/${Q.girder.total}</b><span>dầm đã lắp${Q.yard ? ` · ${Q.yard} tại bãi` : ''}</span></div>
     <div><b>${q.sec.done}/${q.sec.total}</b><span>mặt cắt siêu âm</span></div><div><b>${q.pda.done}/${q.pda.total}</b><span>cọc PDA</span></div><div class="${late ? 'bad' : 'good'}"><b>${late}</b><span>cảnh báo quá hạn</span></div></div>
   <div class="rp-2col"><div><h3>1. Tiến độ thi công các hạng mục</h3><table class="grid compact rpt">${qHead}<tbody>${BROWS.map(([k, n, u]) => qRow(n, u, Q[k], k === 'cast' ? col('cast') : '')).join('')}</tbody></table></div>
   <div><h3>2. Tiến độ thí nghiệm cọc</h3><table class="grid compact rpt">${qHead}<tbody>${qRow('Cọc đã thi công', 'cọc', q.built)}${QROWS.map(([k, n, u]) => qRow(n, u, q[k], BLUE)).join('')}</tbody></table>
     <h4>Cọc PDA</h4>${pdaRowsHTML([id], true)}</div></div>
   <h3>3. Cảnh báo chậm (${w.length})</h3>${warnListHTML(w, false)}
   ${reportImg ? `<img class="rp-img" src="${reportImg}" alt="Hình mô hình 3D">` : ''}
   <h3>4. Tình hình theo mố, trụ (thực hiện / tổng)</h3>
   <table class="grid compact"><thead><tr><th>Mố/trụ</th><th>Cọc</th><th>Siêu âm</th><th>Bệ</th><th>Thân</th><th>Xà mũ</th><th>Mố/trụ</th><th>Cọc</th><th>Siêu âm</th><th>Bệ</th><th>Thân</th><th>Xà mũ</th></tr></thead><tbody>
   ${two(sortedSupports(CF).map(sp => `<td><b>${sp.id}</b></td><td>${f(cnt(sp.id, 'pile'))}</td><td>${f(saSup(sp))}</td><td>${f(cnt(sp.id, 'cap'))}</td><td>${f(cnt(sp.id, 'body'))}</td><td>${f(cnt(sp.id, 'capbeam'))}</td>`))}</tbody></table>
   <h3>5. Dầm và bản mặt cầu theo nhịp</h3>
   <table class="grid compact"><thead><tr><th>Nhịp</th>${CF.spans.map(sp => `<th class="c">${sp.id}</th>`).join('')}</tr></thead><tbody>
   <tr><td>Dầm đã đúc</td>${CF.spans.map(sp => { const gs = comps.filter(c => c.loc === sp.id && c.type === 'girder'); return `<td class="c">${gs.filter(c => stOf(c.code) !== 'none').length}/${gs.length}</td>`; }).join('')}</tr>
   <tr><td>Dầm đã lắp</td>${CF.spans.map(sp => { const gs = comps.filter(c => c.loc === sp.id && c.type === 'girder'); return `<td class="c">${gs.filter(c => stOf(c.code) === 'done').length}/${gs.length}</td>`; }).join('')}</tr>
   <tr><td>Bản mặt cầu</td>${CF.spans.map(sp => `<td class="c">${f(cnt(sp.id, 'deck'))}</td>`).join('')}</tr></tbody></table>
   <h3>6. Cấu kiện thi công trong kỳ (${inPeriod.length})</h3>
   ${inPeriod.length ? `<table class="grid compact small"><thead><tr><th>Ngày</th><th>Mã</th><th>Công việc</th><th>Ngày</th><th>Mã</th><th>Công việc</th></tr></thead><tbody>
     ${two(inPeriod.map(r => `<td>${fmtDate(r.date)}</td><td>${r.c.code}</td><td>${r.what} ${esc(CAT_NAME[r.c.cat].toLowerCase())}</td>`))}</tbody></table>` : '<p class="muted">Không có cấu kiện thi công trong kỳ.</p>'}
   ${sign}</div>`;
}

// ================================================================ CÀI ĐẶT
function importCardHTML() { return `  <div class="card wide imp"><h3>📥 Dự án – tạo mới / cập nhật từ file mẫu Excel</h3>
    <p class="small">Dùng ứng dụng cho <b>dự án khác</b> – dự án <b>cầu</b> (file mẫu cầu: các cầu, mố/trụ, cọc, PDA, khoan mùn) hoặc dự án <b>hầm</b> (file mẫu hầm, hoặc chọn thẳng bảng "KL bê tông vỏ hầm" có cột Mã hiệu Block) → chọn file để nhập. Ứng dụng tự tạo lại danh sách cầu, mô hình 3D, bảng nhập liệu, báo cáo.${ONLINE ? ' Mọi người dùng sẽ tự tải lại theo dự án mới.' : ''}</p>
    <div class="btns"><button class="btn ghost" data-act="tplBlank">⬇ File mẫu CẦU trống</button><button class="btn ghost" data-act="tplBlankT">⬇ File mẫu HẦM trống</button><button class="btn ghost" data-act="tplCur">⬇ File mẫu của dự án đang mở</button></div>
    <div class="btns"><button class="btn" data-act="tplNew">＋ Tạo DỰ ÁN MỚI từ file mẫu</button><button class="btn ghost" data-act="tplImport">🔄 Cập nhật dự án đang mở từ file mẫu</button></div>
    <p class="small muted"><b>Tạo dự án mới</b>: các dự án khác giữ nguyên, chuyển qua lại bằng ô <b>Dự án</b> ở đầu trang. <b>Cập nhật</b>: cầu trùng mã giữ số liệu tiến độ, cầu không còn trong file bị xóa – nên Sao lưu JSON trước.</p>
    ${projListHTML()}</div>
`; }
function projectCardHTML() { return `  <div class="card"><h3>Dự án</h3>
    <label class="full">Tên dự án<input data-pj="projectName" value="${esc(S.project.projectName)}"></label>
    <label class="full">Tên ngắn (tiêu đề báo cáo)<input data-pj="shortName" value="${esc(S.project.shortName || '')}"></label>
    <label class="full">Đơn vị (dòng trên tên dự án)<input data-pj="orgHeader" value="${esc(S.project.orgHeader || '')}"></label>
    <label class="full">Đơn vị (đầu báo cáo in)<input data-pj="orgReport" value="${esc(S.project.orgReport || '')}"></label>
    <label class="full">Các ô ký báo cáo (cách nhau dấu ;)<input data-pj="signers" value="${esc(S.project.signers || '')}"></label>
    <div class="row3"><label>Ngày khởi công (đường cong S kế hoạch)<input type="date" data-pj="planStart" value="${esc(S.project.planStart || '')}"></label><label>Ngày hoàn thành theo kế hoạch<input type="date" data-pj="planEnd" value="${esc(S.project.planEnd || '')}"></label></div>
    ${TUNP() ? '' : `<div class="row3"><label>Hạn siêu âm sau cọc cuối (ngày)<input type="number" min="1" data-rule="saDays" value="${CHECK_RULES.saDays}"></label><label>Hạn PDA từ cọc đầu tiên (ngày)<input type="number" min="1" data-rule="pdaDays" value="${CHECK_RULES.pdaDays}"></label>
      <label>Logo<span class="logo-set"><img src="${S.project.logo || DEF_LOGO}" alt=""><button class="btn xs ghost" data-act="logoPick">Đổi…</button>${S.project.logo ? '<button class="btn xs ghost" data-act="logoReset">Mặc định</button>' : ''}</span></label></div>`}${TUNP() ? `<div class="row3"><label>Logo<span class="logo-set"><img src="${S.project.logo || DEF_LOGO}" alt=""><button class="btn xs ghost" data-act="logoPick">Đổi…</button>${S.project.logo ? '<button class="btn xs ghost" data-act="logoReset">Mặc định</button>' : ''}</span></label></div>` : ''}
`; }
function renderSettings() { renderSettings0(); settingsExtras(); }
function renderSettings0() {
  if (TUNP() || LIN()) { renderTunnelSettings(); return; }
  const c = CF, G = S.project.global;
  const pend = [];
  if (c.widthSrc === 'minhhoa') pend.push('Bề rộng cầu / đơn nguyên');
  if (c.girdersSrc === 'minhhoa') pend.push('Số phiến dầm/nhịp');
  c.supports.forEach(s => { if (s.src.H === 'minhhoa') pend.push(`Chiều cao ${s.kind === 'abutment' ? 'mố' : 'trụ'} ${s.id}`); if (s.src.L === 'minhhoa') pend.push(`Chiều dài cọc ${s.id}`); });
  c.spans.forEach(s => s.src === 'minhhoa' && pend.push(`Chiều dài nhịp ${s.id}`));
  const GL = { girderH: 'Chiều cao dầm (m)', capBeamH: 'Chiều cao xà mũ trụ (m)', capBeamL: 'Bề rộng xà mũ theo dọc cầu (m)', pileCapH: 'Chiều dày bệ (m)', topLevel: 'Cao độ đỉnh xà mũ trong mô hình (m)' };
  if (ONLINE && !isAdmin()) {
    $('#tab-settings').innerHTML = `<div class="set-grid">${onlineSettingsHTML()}<div class="card wide"><h3>Dữ liệu</h3><p class="small muted">Chỉ quản trị được sửa cấu hình cầu, màu sắc, trọng số. Bạn có thể xuất dữ liệu:</p>
      <div class="btns"><button class="btn ghost" data-act="xlsx">⬇ Xuất Excel (${NB()} cầu)</button><button class="btn ghost" data-act="backup">💾 Tải bản sao JSON</button></div></div></div>`;
    return;
  }
  $('#tab-settings').innerHTML = `<div class="set-grid">${onlineSettingsHTML()}
  ${importCardHTML()}
  ${projectCardHTML()}
    <h3 style="margin-top:14px">Màu trạng thái</h3>
    <div class="colors">${[['done', 'Đã thi công'], ['tested', 'Cọc đã thí nghiệm'], ['none', 'Chưa thi công'], ['cast', 'Dầm đã đúc – tại bãi']].map(([k, n]) => `<label class="clr"><input type="color" data-color="${k}" value="${S.project.colors[k]}"> ${n}</label>`).join('')}</div>
    <button class="btn ghost sm" data-act="resetColors">Khôi phục màu mặc định</button></div>
  <div class="card"><h3>Trọng số tính % hoàn thành</h3>
    <div class="row3">${Object.entries(S.weights).map(([k, v]) => `<label>${WEIGHT_LABELS[k]}<input type="number" min="0" data-w="${k}" value="${v}"></label>`).join('')}</div>
    <div class="small muted">Tổng: ${Object.values(S.weights).reduce((a, b) => a + (+b || 0), 0)} (tự chuẩn hóa). Áp dụng cho cả ${NB()} cầu. <button class="btn ghost xs" data-act="resetWeights">Khôi phục mặc định</button></div>
    <h3 style="margin-top:14px">Kích thước chung (minh họa, cả ${NB()} cầu)</h3>
    <div class="row3">${Object.entries(G).map(([k, v]) => `<label>${GL[k]}<input type="number" step="any" data-g="${k}" value="${v}"></label>`).join('')}</div></div>
  <div class="card wide"><h3>${esc(c.name)} – ${esc(c.km)}</h3>
    <div class="row3">
      <label>Tên cầu<input data-cf="name" value="${esc(c.name)}"></label>
      <label>Lý trình<input data-cf="km" value="${esc(c.km)}"></label>
      <label>Bề rộng ${c.split ? '1 đơn nguyên' : 'mặt cầu'} (m) ${srcBadge(c.widthSrc)}<input type="number" step="0.1" data-cf="lineWidth" value="${c.lineWidth}"></label>
      ${Object.entries(c.girders).map(([side, n]) => `<label>Số phiến dầm/nhịp${side ? (side === 'T' ? ' – đơn nguyên trái' : ' – đơn nguyên phải') : ''} ${srcBadge(c.girdersSrc)}<input type="number" min="1" data-gside="${side}" value="${n}"></label>`).join('')}
      <label>Loại dầm (hình minh họa)<select data-cf="girderType">${[['I', 'Dầm I'], ['superT', 'Dầm Super T'], ['box', 'Dầm hộp / bản rỗng lớn'], ['slab', 'Dầm bản (nhỏ)']].map(([k, n]) => `<option value="${k}" ${k === c.girderType ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
    </div>
    <p class="small muted">Ghi chú số dầm theo bảng: ${esc(c.girderNote)}. Đổi số phiến dầm sẽ tạo lại danh sách dầm của cầu.</p>
    <h4>Mố, trụ và cọc khoan nhồi</h4>
    <div class="pn-bar"><b>Cách đặt tên cọc cả cầu:</b>
      <select data-pn="mode"><option value="cont" ${PN.mode === 'cont' ? 'selected' : ''}>Cách 1 – Tịnh tiến (M1-C1…C5; T1-C6…C10)</option><option value="per" ${PN.mode === 'per' ? 'selected' : ''}>Cách 2 – Theo STT từng mố/trụ (M1-C1…C5; T1-C1…C5)</option></select>
      <label class="pn-tpl">Mẫu tiền tố <input data-pn="tpl" value="${esc(PN.tpl)}" style="width:90px" title="{MT} = tên mố/trụ (M1, T1, T1-T…). VD: {MT}-C → M1-C1; C → C1; {MT}-CKN → M1-CKN1"></label>
      <span class="small muted" id="pnPrev">Xem trước: ${esc(pileSchemePreview(c))}</span>
      <button class="btn sm" data-act="pnApply">Áp dụng cho cả cầu</button></div>
    <div class="tbl-wrap"><table class="grid compact">
    <thead><tr><th>Mố/trụ</th><th>Số cọc</th><th>Tên cọc <span class="muted small">(sửa tên cọc đầu tiên)</span></th><th>Đường kính (m)</th><th>Chiều dài cọc dự kiến (m)</th><th>Nguồn</th><th>Chiều cao thân (m)</th><th>Nguồn</th><th>Số đốt thân</th><th>Mặt cắt SA/cọc</th><th>Cọc thử PDA</th></tr></thead>
    <tbody>${c.supports.map((s, i) => `<tr><td><b>${s.id}</b></td><td>${s.piles} ${srcBadge(s.src.piles)}</td><td class="small pnm"><input data-pfmt="${i}" value="${esc(s.pileFmt || pileNames(s)[0] || '')}" title="Tên cọc đầu tiên – cụm số cuối là số thứ tự tăng dần" style="width:92px"><div class="tiny muted">${esc(pileRangeText(s))}</div></td>
      <td><input type="number" step="0.1" data-s="${i}" data-k="d" value="${s.d}" style="width:70px"></td>
      <td><input type="number" step="0.1" data-s="${i}" data-k="L" value="${s.L}" style="width:80px"></td><td>${srcBadge(s.src.L)}</td>
      <td><input type="number" step="0.1" data-s="${i}" data-k="H" value="${s.H}" style="width:80px"></td><td>${srcBadge(s.src.H)}</td>
      <td><input type="number" min="1" max="12" step="1" data-s="${i}" data-k="segs" value="${bodySegs(s)}" style="width:56px" title="Số đốt đổ bê tông thân ${s.kind === 'abutment' ? 'mố' : 'trụ'} (đốt 1 ở dưới)"></td>
      <td><select data-s="${i}" data-k="saSec">${[3, 4, 6].map(n => `<option ${saSecOf(S.active, s) === n ? 'selected' : ''}>${n}</option>`).join('')}</select></td>
      <td class="c nw">${(() => { const on = pdaSupportsOf(c).has(s.id), tr = on ? S.tests.find(t => t.bridge === S.active && (t.loc === s.id || (t.loc || '').replace(/-(T|P)$/, '') === s.id)) : null, pc = (tr?.pileCode || '').trim().toUpperCase();
        return `<input type="checkbox" data-pdasup="${s.id}" ${on ? 'checked' : ''}> <select data-pdapile="${s.id}" ${on ? '' : 'disabled'} title="Cọc thử PDA chính xác (Tự động = cọc thi công đầu tiên)" style="max-width:110px"><option value="">Tự động</option>${pileNames(s).map(n => `<option ${n === pc ? 'selected' : ''}>${n}</option>`).join('')}</select>`; })()}</td></tr>`).join('')}</tbody></table></div>
    <div class="row3"><label>Số cọc khoan mùn (tổng, theo hồ sơ)<input type="number" min="0" data-km="${S.active}" data-k="total" value="${+c.khoanMun?.total || 0}"></label></div>
    <p class="small muted"><b>Tên cọc:</b> nhập tên cọc đầu tiên của mố/trụ – cụm số cuối cùng là số thứ tự tăng dần (VD: <b>C15</b> → C15, C16…; <b>T1-C01</b> → T1-C01, T1-C02…; <b>C1-T</b> → C1-T, C2-T…; <b>CM1-</b> → CM1-1, CM1-2…). Đổi tên sẽ chuyển theo toàn bộ tiến độ, siêu âm, PDA, khoan mùn đã nhập của cọc. <b>Số đốt thân</b>: số đợt đổ bê tông thân mố/trụ (đốt 1 ở dưới). <b>Cọc thử PDA</b>: tích mố/trụ có thí nghiệm, rồi chọn chính xác cọc ở ô xổ (để "Tự động" = cọc thi công đầu tiên). Bố trí cọc trong bệ là sơ đồ minh họa.</p>
    <h4>Nhịp</h4>
    <div class="tbl-wrap"><table class="grid compact"><thead><tr><th>Nhịp</th><th>Từ – đến</th><th>Chiều dài (m)</th><th>Nguồn</th></tr></thead>
    <tbody>${c.spans.map((s, i) => `<tr><td>${s.id}</td><td>${s.from}–${s.to}</td><td><input type="number" step="0.01" data-sp="${i}" value="${s.L}" style="width:90px"></td><td>${srcBadge(s.src)}</td></tr>`).join('')}</tbody></table></div>
    <h4>Phần minh họa cần cập nhật (${pend.length})</h4><div class="pending">${pend.map(p => `<span class="src src-minhhoa">${esc(p)}</span>`).join(' ') || 'Không còn.'}</div>
    <p class="small muted">Ngoài ra: hình dạng dầm, tường cánh mố, cao độ, vị trí cọc trong bệ, vị trí bãi đúc dầm là minh họa.</p>
    ${c.custom ? '<p class="small muted">Cầu nhập từ file mẫu: muốn đổi số cọc / tên cọc / mố trụ → sửa file mẫu rồi nhập lại (số liệu tiến độ được giữ).</p>' : '<button class="btn ghost danger sm" data-act="resetBridge">Khôi phục cấu hình cầu này theo bảng tổng hợp</button>'}</div>
  <div class="card wide"><h3>Dữ liệu</h3>
    <p class="small">Nơi lưu: <b>${ONLINE ? 'máy chủ trực tuyến (có bản tạm trên trình duyệt khi mất mạng)' : (storageWhere || 'IndexedDB của trình duyệt') + '</b> trên thiết bị này<b>'}</b> · <span id="storeEst"></span> · lần lưu cuối ${S.savedAt ? new Date(S.savedAt).toLocaleString('vi-VN') : '–'}.</p>
    <div class="btns">
      <button class="btn" data-act="backup">💾 Sao lưu (JSON)</button><button class="btn ghost" data-act="restore">📂 Khôi phục từ JSON</button>
      <button class="btn ghost" data-act="xlsx">⬇ Xuất Excel (${NB()} cầu)</button><button class="btn ghost" data-act="csv">⬇ CSV (cầu đang chọn)</button>
      ${ONLINE || !['GR1', 'SB', 'CT1'].every(x => BRIDGE_IDS.includes(x)) ? '' : '<button class="btn ghost" data-act="loadSample">Nạp dữ liệu mẫu</button>'}
      <button class="btn ghost danger" data-act="clearProg">Xóa tiến độ cầu đang chọn</button></div></div>
  </div><p class="small muted center">Phiên bản ${APP_VERSION} · ${ONLINE ? 'chế độ trực tuyến – dữ liệu lưu trên máy chủ ' + (CLOUD.kind === 'mock' ? 'giả (chạy thử)' : 'Firebase') : 'chế độ máy đơn – chạy hoàn toàn trên trình duyệt, không gửi dữ liệu ra ngoài'}.</p>`;
  if (navigator.storage?.estimate) navigator.storage.estimate().then(e => { const el = $('#storeEst'); if (el) el.textContent = `đã dùng ~${(e.usage / 1048576).toFixed(1)} MB`; });
}

// ================================================================ CÀI ĐẶT – NHÓM, CẢNH BÁO, 3D, SAO CHÉP CẤU HÌNH (v5.17)
const SG_LIST = [['all', 'Tất cả'], ['proj', 'Dự án'], ['struct', 'Cấu kiện mẫu'], ['warn', 'Cảnh báo'], ['v3d', '3D'], ['users', 'Người dùng & phân quyền'], ['data', 'Dữ liệu & sao lưu']];
const SG = { k: (() => { try { return localStorage.getItem('sgGrp') || 'all'; } catch (e) { return 'all'; } })() };
function sgOf(card) {
  const h = (card.querySelector('h3')?.textContent || '').trim();
  if (/Kết nối|Người dùng/.test(h)) return 'users';
  if (/Cảnh báo/.test(h)) return 'warn';
  if (/3D/.test(h)) return 'v3d';
  if (/Dữ liệu|file mẫu|Sao lưu/.test(h)) return 'data';
  if (/^Dự án$|Trọng số|Màu|Nhà thầu|kế hoạch/i.test(h)) return 'proj';
  return 'struct';
}
const V3D_DEF = { quality: 'auto', base: 'terrain', labels: 'normal', sw: 1, sy: 1, sx: 1 };
const V3 = () => ({ ...V3D_DEF, ...(S.project.view3d && typeof S.project.view3d === 'object' ? S.project.view3d : {}) });
function apply3D() {
  const v = V3(), cap = v.quality === 'low' ? 1 : Math.min(2, window.devicePixelRatio || 1);
  for (const x of [viewer, TVt, TVr, RV]) {
    if (!x?.renderer) continue;
    x._hiPR = cap; x._fixPR = v.quality === 'high'; x.labelPad = v.labels === 'few' ? 16 : 3;
    if (Math.abs(x.renderer.getPixelRatio() - cap) > 0.01) { x.renderer.setPixelRatio(cap); x.resize?.(); }
    x.dirty = true;
  }
  if (RV) { const sc = { w: +v.sw || 1, y: +v.sy || 1, x: +v.sx || 1 }; if (JSON.stringify(sc) !== JSON.stringify(RV.sc)) { RV.sc = sc; if (RV.data) RV.update(); } }
}
function warnCardHTML() {
  const items = TUNP() || LIN() ? [['seqOn', 'Trình tự thi công (vỏ hầm khi chưa phòng nước, lớp trên khi chưa có lớp dưới)']]
    : [['saOn', `Siêu âm quá hạn (${CHECK_RULES.saDays} ngày sau cọc cuối của mố/trụ)`], ['pdaOn', `PDA quá hạn (${CHECK_RULES.pdaDays} ngày từ cọc đầu tiên)`], ['kmOn', 'Khoan mùn chậm so với tiến độ cọc'], ['kdOn', 'Cọc có kết quả siêu âm / PDA / khoan mùn KHÔNG ĐẠT']];
  if (MIXED()) items.push(['seqOn', 'Trình tự thi công hầm / đường']);
  if (CTR_ON()) items.push(['ctrOn', 'Nhà thầu chậm tiến độ so với kế hoạch']);
  const uniq = [...new Map(items.map(x => [x[0], x])).values()];
  return `<div class="card"><h3>⚠ Cảnh báo</h3><p class="small muted">Bỏ tích để tắt loại cảnh báo đó trên Tổng quan, Báo cáo và Tiến độ tổng thể. Số ngày hạn siêu âm / PDA sửa ở thẻ <b>Dự án</b>.</p>
    ${uniq.map(([k, n]) => `<label class="chk"><input type="checkbox" data-ruleon="${k}" ${RON(k) ? 'checked' : ''}> ${n}</label>`).join('')}
    <label>Báo thiết bị sắp hết hạn hiệu chuẩn trước (ngày)<input type="number" min="1" max="365" data-rule="calDays" value="${S.project.rules?.calDays || 30}" style="width:90px"></label>
    <label>Báo chứng chỉ nhân sự sắp hết hạn trước (ngày)<input type="number" min="1" max="365" data-rule="certDays" value="${S.project.rules?.certDays || 90}" style="width:90px"></label>
    <h4>Thông báo cảnh báo mới</h4><label class="chk"><input type="checkbox" data-ruleon="notifyOn" ${RON('notifyOn') ? 'checked' : ''}> Báo khi có cảnh báo quá hạn mới kể từ lần mở trước</label>
    ${window.Notification ? (Notification.permission === 'granted' ? '<p class="small muted">🔔 Máy này đã bật thông báo trình duyệt (báo cả khi ứng dụng đang ở tab nền).</p>' : '<button class="btn ghost sm" data-act="notifyAsk">🔔 Bật thông báo trên máy này</button>') : ''}
    <div class="btns"><button class="btn ghost sm" data-act="resetRules">Khôi phục mặc định</button></div></div>`;
}
function v3dCardHTML() {
  const v = V3(), sel = (k, opts) => `<select data-v3d="${k}">${opts.map(([a, b]) => `<option value="${a}" ${v[k] === a ? 'selected' : ''}>${b}</option>`).join('')}</select>`;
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
    <p class="small muted">Lấy từ <b>${esc(CF.name)}</b>. Mố/trụ khớp theo tên (M1, T1, T1-T…); mố/trụ không có ở cầu đích được bỏ qua. Số liệu tiến độ của cầu đích giữ nguyên.</p>
    <h4>Cầu đích</h4><div class="brs">${BRIDGE_IDS.filter(id => id !== S.active).map(id => `<label class="chk sm"><input type="checkbox" data-cpto value="${id}"> ${esc(S.bridges[id].config.name)}</label>`).join('')}</div>
    <h4>Nội dung sao chép</h4><div class="brs">${CPK.map(([k, n]) => `<label class="chk sm"><input type="checkbox" data-cpk value="${k}" ${k === 'names' ? '' : 'checked'}> ${n}</label>`).join('')}</div>
    <div class="btns"><button class="btn sm" data-act="cpCfg">Sao chép</button></div></div>`;
}
function copyConfig() {
  const to = $$('[data-cpto]:checked').map(x => x.value), ks = new Set($$('[data-cpk]:checked').map(x => x.value));
  if (!to.length || !ks.size) { toast('Chọn cầu đích và nội dung cần sao chép.'); return; }
  if (!confirm(`Sao chép ${[...ks].map(k => CPK.find(x => x[0] === k)[1].toLowerCase()).join(', ')} từ ${CF.name} sang ${to.length} cầu?`)) return;
  const src = CF; let n = 0;
  for (const id of to) {
    const C2 = S.bridges[id].config;
    if (ks.has('gt')) C2.girderType = src.girderType;
    for (const s2 of C2.supports) {
      const s1 = src.supports.find(x => x.id === s2.id); if (!s1) continue; n++;
      if (ks.has('segs')) s2.segs = bodySegs(s1);
      if (ks.has('saSec') && s1.saSec != null) s2.saSec = s1.saSec;
      if (ks.has('d')) { s2.d = s1.d; if (s2.src) s2.src.d = 'nguoidung'; }
    }
    if (ks.has('names')) renameAllPiles(id, pileSchemeFmts(C2));
  }
  compCache.clear(); changed(true); renderSettings();
  toast(`Đã sao chép sang ${to.length} cầu (${n} mố/trụ khớp tên).`, 4000);
}
async function backupAll() {
  if (!ONLINE) { backup(); return; }
  toast('Đang tải dữ liệu tất cả dự án…', 6000);
  const out = { app: 'cau-tien-do', kind: 'all-projects', version: APP_VERSION, exportedAt: new Date().toISOString(), registry: REG, projects: {} };
  try {
    for (const p of regList()) {
      const pd = await CLOUD.get(P.proj(p.id)).catch(() => null); if (!pd) continue;
      const ids = [...(pd.bridgeIds || []), ...(pd.extraIds || [])];
      const docs = await Promise.all(ids.flatMap(id => [CLOUD.get(P.br(id, p.id)).catch(() => null), CLOUD.get(P.pg(id, p.id)).catch(() => null)]));
      out.projects[p.id] = { project: pd, bridges: Object.fromEntries(ids.map((id, i) => [id, docs[2 * i]])), progress: Object.fromEntries(ids.map((id, i) => [id, docs[2 * i + 1]])) };
    }
    // toàn bộ dữ liệu dùng chung + module PTN (sao lưu trước khi nhập / migration)
    const col = async n => (await CLOUD.getCol(n).catch(e => ({ error: e.message })));
    out.collections = { users: await col('users'), invites: await col('invites'), meta: await col('meta'), logs: await col('logs'), samples: await col('samples'), payments: await col('payments'), prices: await col('prices'), tasks: await col('tasks'), staff: await col('staff'), assignments: await col('assignments'), auditLogs: await col('auditLogs'), equipment: await col('equipment'), calibrations: await col('calibrations'), equipmentTransfers: await col('equipmentTransfers'), testCatalog: await col('testCatalog') };
    if (Array.isArray(out.collections.staff)) { out.collections.staffPrivate = {}; for (const x of out.collections.staff) out.collections.staffPrivate[x.id] = await CLOUD.get(`staff/${x.id}/private/info`).catch(() => null); }
    if (!await saveBackupFile(`sao-luu-tat-ca-du-an_${todayISO()}`, out, 'all-projects')) return;
    toast(`Đã sao lưu ${Object.keys(out.projects).length} dự án`);
  } catch (e) { alert('Không sao lưu được: ' + (AUTH_ERR[e.code] || e.message)); }
}
function settingsExtras() {
  const host = $('#tab-settings'), grid = host.querySelector('.set-grid'); if (!grid) return;
  if (!ONLINE || isAdmin()) {
    const extra = document.createElement('div');
    extra.innerHTML = uiCardHTML() + warnCardHTML() + v3dCardHTML() + (!TUNP() && !LIN() && NB() > 1 ? copyCardHTML() : '') + ctrCatCardHTML();
    const dataCard = [...grid.children].find(c => /^Dữ liệu/.test(c.querySelector('h3')?.textContent || ''));
    [...extra.children].forEach(c => grid.insertBefore(c, dataCard || null));
    if (dataCard) { let lb = null; try { lb = JSON.parse(localStorage.getItem('cau-last-backup') || 'null'); } catch (e) { } const dd = lb ? Math.floor((Date.now() - Date.parse(lb.at)) / 864e5) : null;
      dataCard.insertAdjacentHTML('beforeend', `<p class="small ${dd == null || dd > 7 ? 'warn-t' : 'muted'}">🔐 ${lb ? `Sao lưu gần nhất trên máy này: ${new Date(lb.at).toLocaleString('vi-VN')} (${dd} ngày trước, ${lb.enc ? 'có mã hóa' : 'không mã hóa'}).` : 'Chưa sao lưu trên máy này.'} Nên sao lưu ít nhất mỗi tuần và đặt mật khẩu cho file.</p>`); }
    if (dataCard && ONLINE && isAdmin()) dataCard.querySelector('.btns')?.insertAdjacentHTML('beforeend', `<button class="btn ghost" data-act="backupAll">💾 Sao lưu TẤT CẢ dữ liệu (JSON)</button>`);
  }
  const cards = [...grid.children].filter(c => c.classList.contains('card'));
  cards.forEach(c => { c.dataset.sg = sgOf(c); });
  const have = new Set(cards.map(c => c.dataset.sg));
  if (SG.k !== 'all' && !have.has(SG.k)) SG.k = 'all';
  const nav = document.createElement('div'); nav.className = 'sg-nav';
  nav.innerHTML = SG_LIST.filter(([k]) => k === 'all' || have.has(k)).map(([k, n]) => `<button class="sg-b ${SG.k === k ? 'on' : ''}" data-act="sg" data-k="${k}">${n}</button>`).join('');
  host.insertBefore(nav, host.firstChild);
  cards.forEach(c => c.classList.toggle('sg-hide', SG.k !== 'all' && c.dataset.sg !== SG.k));
}

// ================================================================ BÁO CÁO NÂNG CAO (v5.22): biểu đồ, đường cong S, ảnh 3D, Excel, nhiều dự án
// % hoàn thành 1 hạng mục (cầu / hầm – gộp các ống / đường) tại ngày d
function itemPct(id, d = D) {
  const c = S.bridges[id].config;
  if (KIND(c) === 'bridge') { const b = S.bridges[id], m = modelOf(id); return statsFor(m.comps, evaluate(m.comps, b.prog, b.cast, d).st).project; }
  return combState(TUBES(id).map(t => tunnelState(S.bridges[t].config, S.bridges[t], d))).project;
}
// danh sách hạng mục + % chung của dự án đang mở: hầm từng hầm, cầu trung bình các cầu, đường; dự án hầm: trung bình các hầm
function projItems(d = D) {
  const ids = TUNP() ? BRIDGE_IDS.filter(id => !isSec(id)) : [...XOF('tunnel'), ...BRIDGE_IDS, ...XOF('road')];
  const items = ids.map(id => { const c = S.bridges[id].config; return { id, name: c.name, kind: TUNP() ? 'tunnel' : KIND(c), pct: itemPct(id, d) }; });
  const br = items.filter(i => i.kind === 'bridge'), groups = [...items.filter(i => i.kind === 'tunnel'), ...(br.length ? [{ pct: br.reduce((a, i) => a + i.pct, 0) / br.length }] : []), ...items.filter(i => i.kind === 'road')];
  return { items, overall: groups.length ? groups.reduce((a, g) => a + g.pct, 0) / groups.length : 0 };
}
// đường cong S: % chung cuối mỗi tháng (thực tế) + kế hoạch dạng chữ S theo ngày khởi công – hoàn thành (Cài đặt → Dự án)
function sCurveData() {
  let first = '';
  for (const id of ALLIDS()) for (const kd of KINDS) for (const e of Object.values(S.bridges[id][kd] || {})) if (e?.date && e.date <= D && (!first || e.date < first)) first = e.date;
  const ps = S.project.planStart || '', pe = S.project.planEnd || '';
  let st = [first, ps].filter(Boolean).sort()[0]; if (!st) return null;
  const pts = []; let y = +st.slice(0, 4), m = +st.slice(5, 7);
  const endD = pe && pe > D ? pe : D;
  while (pts.length < 60) {
    const last = new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10), d = last > endD ? endD : last;
    pts.push({ d, act: d <= D ? projItems(d).overall : null });
    if (d >= endD) break; if (++m > 12) { m = 1; y++; }
  }
  if (D < endD && !pts.some(p => p.d === D)) { pts.push({ d: D, act: projItems(D).overall }); pts.sort((a, b) => a.d.localeCompare(b.d)); }
  if (ps && pe && pe > ps) { const T = daysBetween(ps, pe), sg = x => 1 / (1 + Math.exp(-10 * (x - 0.5))), a0 = sg(0), a1 = sg(1);
    for (const p of pts) { const x = Math.max(0, Math.min(1, daysBetween(ps, p.d) / T)); p.plan = 100 * (sg(x) - a0) / (a1 - a0); } }
  return pts;
}
const SVGW = 640;
function barSVG(rows, title) {           // rows: [{ name, pct, c?, mark? }] – thanh ngang 0–100 %
  const H = 22, lw = 190, w = SVGW - lw - 60, h = rows.length * H + 30;
  return `<svg class="rp-svg" viewBox="0 0 ${SVGW} ${h}" width="100%" style="max-width:${SVGW}px"><text x="0" y="13" font-size="12" font-weight="700" fill="#0b3b66">${esc(title)}</text>
    ${[0, 25, 50, 75, 100].map(v => `<line x1="${lw + w * v / 100}" y1="20" x2="${lw + w * v / 100}" y2="${h - 6}" stroke="#e2e8f0"/><text x="${lw + w * v / 100}" y="${h}" font-size="9" fill="#64748b" text-anchor="middle">${v}%</text>`).join('')}
    ${rows.map((r, i) => { const y0 = 22 + i * H; return `<text x="${lw - 6}" y="${y0 + 13}" font-size="11" fill="#1e293b" text-anchor="end">${esc(r.name.length > 30 ? r.name.slice(0, 29) + '…' : r.name)}</text>
      <rect x="${lw}" y="${y0 + 3}" width="${Math.max(0, w * Math.min(100, r.pct) / 100)}" height="${H - 8}" rx="3" fill="${r.c || '#2563eb'}"/>
      ${r.mark != null ? `<line x1="${lw + w * r.mark / 100}" y1="${y0}" x2="${lw + w * r.mark / 100}" y2="${y0 + H - 2}" stroke="#111827" stroke-width="2"/>` : ''}
      <text x="${lw + w * Math.min(100, r.pct) / 100 + 4}" y="${y0 + 13}" font-size="11" font-weight="700" fill="#1e293b">${r.pct.toFixed(1)}%</text>`; }).join('')}</svg>`;
}
function sCurveSVG(pts) {
  const W = SVGW, H = 260, L = 40, R = 16, T = 28, B = 38, n = pts.length, t0 = pts[0].d, span = Math.max(1, daysBetween(t0, pts[n - 1].d)), x = i => L + (W - L - R) * (n > 1 ? daysBetween(t0, pts[i].d) / span : 0.5), y = v => T + (H - T - B) * (1 - v / 100);
  const path = k => pts.map((p, i) => p[k] == null ? null : [x(i), y(p[k])]).filter(Boolean).map((q, i) => (i ? 'L' : 'M') + q[0].toFixed(1) + ' ' + q[1].toFixed(1)).join(' ');
  const hasPlan = pts.some(p => p.plan != null), last = [...pts].reverse().find(p => p.act != null), step = Math.ceil(n / 12);
  return `<svg class="rp-svg" viewBox="0 0 ${W} ${H}" width="100%" style="max-width:${W}px"><text x="0" y="13" font-size="12" font-weight="700" fill="#0b3b66">Đường cong S – % hoàn thành chung lũy kế theo tháng</text>
    ${[0, 25, 50, 75, 100].map(v => `<line x1="${L}" y1="${y(v)}" x2="${W - R}" y2="${y(v)}" stroke="#e2e8f0"/><text x="${L - 5}" y="${y(v) + 3}" font-size="9" fill="#64748b" text-anchor="end">${v}%</text>`).join('')}
    ${pts.map((p, i) => (i % step && i !== n - 1) || (i === n - 2 && daysBetween(p.d, pts[n - 1].d) < 20) ? '' : `<text x="${x(i)}" y="${H - B + 14}" font-size="9" fill="#64748b" text-anchor="middle">${p.d.slice(5, 7)}/${p.d.slice(2, 4)}</text>`).join('')}
    ${hasPlan ? `<path d="${path('plan')}" fill="none" stroke="#64748b" stroke-width="2" stroke-dasharray="6 4"/>` : ''}
    <path d="${path('act')}" fill="none" stroke="#d62828" stroke-width="2.5"/>
    ${last ? `<circle cx="${x(pts.indexOf(last))}" cy="${y(last.act)}" r="4" fill="#d62828"/><text x="${x(pts.indexOf(last)) - 6}" y="${y(last.act) - 8}" font-size="11" font-weight="700" fill="#d62828" text-anchor="end">${last.act.toFixed(1)}%${last.plan != null ? ` (KH ${last.plan.toFixed(1)}%)` : ''}</text>` : ''}
    <g font-size="10" fill="#1e293b"><line x1="${L}" y1="${H - 8}" x2="${L + 22}" y2="${H - 8}" stroke="#d62828" stroke-width="2.5"/><text x="${L + 26}" y="${H - 5}">Thực tế</text>
    ${hasPlan ? `<line x1="${L + 90}" y1="${H - 8}" x2="${L + 112}" y2="${H - 8}" stroke="#64748b" stroke-width="2" stroke-dasharray="6 4"/><text x="${L + 116}" y="${H - 5}">Kế hoạch (${fmtDate(S.project.planStart)} – ${fmtDate(S.project.planEnd)})</text>` : `<text x="${L + 90}" y="${H - 5}" fill="#64748b">Chưa có đường kế hoạch – nhập ngày khởi công / hoàn thành ở Cài đặt → Dự án</text>`}</g></svg>`;
}
const KIND_IC = { bridge: '🌉', tunnel: '🚇', road: '🛣️' };
function reportExtras() {
  const rp = $('#report'); if (!rp || RP.mode === 'multi') return;
  let html = '';
  if (RP.charts !== false) {
    const P_ = projItems(), sc = sCurveData();
    html += `<h3 class="rp-x">Phụ lục – Biểu đồ tiến độ (đến ${fmtDate(D)}: hoàn thành chung ${P_.overall.toFixed(1)}%)</h3><div class="rp-charts">
      ${barSVG(P_.items.map(i => ({ name: (KIND_IC[i.kind] || '') + ' ' + i.name, pct: i.pct, c: i.kind === 'bridge' ? '#d62828' : i.kind === 'tunnel' ? '#7c3aed' : '#0f766e' })), '% hoàn thành từng hạng mục')}
      ${sc ? sCurveSVG(sc) : ''}
      ${CTR_ON() ? (rows => rows.length ? barSVG(rows.map(r => ({ name: CTR[r.k].n, pct: r.p ?? 0, c: CTR[r.k].c, mark: r.exp ?? null })), '% hoàn thành theo nhà thầu (vạch đen = phải đạt theo kế hoạch)') : '')(ctrStats()) : ''}</div>`;
  }
  if (RP.img3d) html += `<h3 class="rp-x">Ảnh mô hình 3D (${fmtDate(D)})</h3><img class="rp-img" src="${RP.img3d}" alt="Mô hình 3D">`;
  if (!html) return;
  const box = document.createElement('div'); box.className = 'rp-extra'; box.innerHTML = html;
  const sign = rp.querySelector('.sign'); if (sign) rp.insertBefore(box, sign); else rp.appendChild(box);
}
function snap3D() {
  const v = MIXED() && RV ? RV : LIN() ? TV : viewer;
  if (!v?.renderer) { toast('Mở tab Mô hình 3D (Toàn tuyến), chọn góc nhìn rồi bấm lại.', 4500); return; }
  try { v.renderer.render(v.scene, v.camera); RP.img3d = v.renderer.domElement.toDataURL('image/jpeg', 0.88); renderReport(); toast('Đã chèn ảnh 3D vào báo cáo'); } catch (e) { toast('Không chụp được: ' + e.message); }
}
// ---- Excel báo cáo (nhiều sheet)
function reportXLSX() {
  const P_ = projItems(), sc = sCurveData() || [], stamp = D.replace(/-/g, '');
  const head = t => [[S.project.orgReport || ''], [t], [S.project.projectName], [`Đến ngày ${fmtDate(D)} · kỳ báo cáo ${fmtDate(RP.from)} – ${fmtDate(RP.to)}`], []];
  const sheets = [{ name: 'Tong hop', rows: [...head('BÁO CÁO TIẾN ĐỘ TỔNG HỢP'), ['STT', 'Hạng mục', 'Loại', '% hoàn thành'], ...P_.items.map((i, k) => [k + 1, i.name, { bridge: 'Cầu', tunnel: 'Hầm', road: 'Đường' }[i.kind], +i.pct.toFixed(2)]), ['', 'HOÀN THÀNH CHUNG', '', +P_.overall.toFixed(2)]], widths: [6, 40, 10, 14] }];
  if (sc.length) sheets.push({ name: 'Duong cong S', rows: [...head('ĐƯỜNG CONG S'), ['Ngày (cuối tháng)', '% thực tế lũy kế', '% kế hoạch'], ...sc.map(p => [fmtDate(p.d), p.act == null ? '' : +p.act.toFixed(2), p.plan == null ? '' : +p.plan.toFixed(2)])], widths: [16, 18, 14] });
  if (!TUNP()) {
    const rows = BRIDGE_IDS.map(id => { const c = S.bridges[id].config, Q = buildQty(id); return [c.name, c.km, ...['pile', 'cap', 'body', 'capbeam', 'cast', 'girder', 'deck'].flatMap(k => [Q[k].done, Q[k].total, Q[k].period]), +itemPct(id).toFixed(2)]; });
    if (rows.length) sheets.push({ name: 'Cau', rows: [...head('TIẾN ĐỘ CẦU'), ['Cầu', 'Lý trình', ...['Cọc', 'Bệ', 'Thân (đốt)', 'Xà mũ', 'Dầm đúc', 'Dầm lắp', 'BMC'].flatMap(n => [n + ' – đã TC', n + ' – tổng', n + ' – trong kỳ']), '% HT'], ...rows], widths: [22, 16, ...Array(21).fill(9), 9] });
  }
  const lin = [...(TUNP() ? BRIDGE_IDS : [...XOF('tunnel'), ...XOF('road')])].flatMap(id => TUBES(id).map(t => { const c = S.bridges[t].config, st = tunnelState(c, S.bridges[t], D, RP.from, RP.to); return itemsOf(c).map(([k]) => [c.name + (c.tubeName && TUBES(id).length > 1 ? ' – ' + c.tubeName : ''), NM(k), +((st.Q[k].doneLen || 0)).toFixed(2), +((st.Q[k].len || 0)).toFixed(2), +((st.Q[k].periodLen || 0)).toFixed(2), +st.pct(k).toFixed(2)]); }).flat());
  if (lin.length) sheets.push({ name: 'Ham - Duong', rows: [...head('TIẾN ĐỘ HẦM / ĐƯỜNG'), ['Hạng mục', 'Công việc', 'Đã thi công (m)', 'Tổng (m)', 'Trong kỳ (m)', '% HT'], ...lin], widths: [30, 28, 14, 12, 12, 9] });
  const W = [...(TUNP() ? [] : BRIDGE_IDS.flatMap(id => warningsFor(id).map(w => [S.bridges[id].config.name, WTAG[w.type] || w.type, w.level === 'late' ? 'Quá hạn' : 'Sắp đến hạn', w.text, w.sub]))),
    ...[...(TUNP() ? BRIDGE_IDS : [...XOF('tunnel'), ...XOF('road')])].flatMap(id => TUBES(id).flatMap(t => { const c = S.bridges[t].config; return tunnelWarnings(c, tunnelState(c, S.bridges[t], D)).map(w => [c.name, 'TRÌNH TỰ', w.level === 'late' ? 'Quá hạn' : 'Lưu ý', w.text, w.sub]); })),
    ...(CTR_ON() ? ctrWarnings().map(w => ['Nhà thầu', 'CHẬM TIẾN ĐỘ', w.level === 'late' ? 'Chậm' : 'Chậm nhẹ', w.text, '']) : [])];
  sheets.push({ name: 'Canh bao', rows: [...head('CẢNH BÁO'), ['Hạng mục', 'Loại', 'Mức', 'Nội dung', 'Chi tiết'], ...(W.length ? W : [['Không có cảnh báo']])], widths: [22, 14, 12, 70, 50] });
  if (CTR_ON()) sheets.push({ name: 'Nha thau', rows: [...head('TIẾN ĐỘ THEO NHÀ THẦU'), ['Nhà thầu', 'Phạm vi', '% hoàn thành', 'Bắt đầu KH', 'Hoàn thành KH', '% phải đạt', 'Chênh lệch', 'Đánh giá'], ...ctrStats().map(r => [CTR[r.k].full, ctrScope(r), r.p == null ? '' : +r.p.toFixed(2), fmtDate(r.start), fmtDate(r.end), r.exp == null ? '' : +r.exp.toFixed(2), r.gap == null ? '' : +r.gap.toFixed(2), CTR_LV[r.level]?.[1] || ''])], widths: [24, 60, 12, 12, 12, 12, 12, 18] });
  download(`bao-cao-tien-do_${slug(S.project.shortName || S.project.projectName)}_${stamp}.xlsx`, toXLSX(sheets));
}
// ---- BÁO CÁO NHIỀU DỰ ÁN (chỉ quản trị): đọc dữ liệu từng dự án, tính % bằng cùng công thức
const MP = { sel: null, data: null, busy: false };
async function loadProjState(pid) {
  if (pid === PID) return { ...S, _ids: [...BRIDGE_IDS], _xids: [...XIDS] };
  if (!ONLINE) { const { state } = await loadState(LKEY(pid)).catch(() => ({})); if (!state?.bridges) return null; const ids = state.project?.bridgeIds || Object.keys(state.bridges); return { ...state, active: '__none', _ids: ids, _xids: (state.project?.extraIds || []).filter(x => state.bridges[x] && !ids.includes(x)) }; }
  const d = await CLOUD.get(P.proj(pid)); if (!d) return null;
  const ids = Array.isArray(d.bridgeIds) && d.bridgeIds.length ? d.bridgeIds : pid === 'main' ? DEFAULT_IDS : [], xids = (d.extraIds || []).filter(x => !ids.includes(x));
  const docs = await Promise.all([...ids, ...xids].flatMap(id => [CLOUD.get(P.br(id, pid)).catch(() => null), CLOUD.get(P.pg(id, pid)).catch(() => null)]));
  const p = defaultProject(), project = { ...p, ...Object.fromEntries(PKEYS.filter(k => d[k] != null && d[k] !== '').map(k => [k, d[k]])), rules: { ...p.rules, ...(d.rules || {}) } };
  const bridges = {}, def = defaultBridges();
  [...ids, ...xids].forEach((id, i) => { const cfg = docs[2 * i]?.config ? decCfg(docs[2 * i].config) : def[id]?.config; if (!cfg) return; bridges[id] = { config: cfg }; for (const k of KINDS) bridges[id][k] = docs[2 * i + 1]?.[k] || {}; });
  return { project, bridges, tests: [], weights: { ...DEFAULT_WEIGHTS, ...(d.weights || {}) }, active: '__none', _ids: ids.filter(x => bridges[x]), _xids: xids.filter(x => bridges[x]) };
}
function withState(st, pid, fn) {
  const sv = { S, PID, ids: [...BRIDGE_IDS], xids: [...XIDS], cache: new Map(compCache) };
  try { S = st; PID = pid; setBridgeIds(st._ids); setXIDS(st._xids); compCache.clear(); CTR_KEY = null; ctrApply(); return fn(); }
  finally { S = sv.S; PID = sv.PID; setBridgeIds(sv.ids); setXIDS(sv.xids); compCache.clear(); for (const [k, v] of sv.cache) compCache.set(k, v); CTR_KEY = null; ctrApply(); }
}
async function loadMulti() {
  if (MP.busy) return; MP.busy = true; renderReport();
  const out = [];
  for (const p of regList()) {
    try {
      const st = await loadProjState(p.id); if (!st) { out.push({ id: p.id, name: p.name || p.id, err: 'không đọc được dữ liệu' }); continue; }
      const r = withState(st, p.id, () => { const P_ = projItems(), Pf = projItems(addDays(RP.from, -1));
        const warn = (TUNP() ? 0 : BRIDGE_IDS.reduce((a, id) => a + warningsFor(id).filter(w => w.level === 'late').length, 0)) + (CTR_ON() ? ctrWarnings().filter(w => w.level === 'late').length : 0);
        return { id: p.id, name: S.project.projectName || p.name, short: S.project.shortName || '', type: TUNP() ? 'Hầm' : MIXED() ? 'Cầu, hầm, đường' : 'Cầu', overall: P_.overall, delta: P_.overall - Pf.overall, items: P_.items, warn }; });
      out.push(r);
    } catch (e) { out.push({ id: p.id, name: p.name || p.id, err: e.message }); }
  }
  MP.data = out; MP.busy = false; MP.sel ||= new Set(out.map(x => x.id)); renderReport();
}
function renderMultiReport(bar_) {
  if (!isAdmin()) { RP.mode = ''; renderReport(); return; }
  if (!MP.data && !MP.busy) { loadMulti(); }
  const L = (MP.data || []).filter(x => MP.sel?.has(x.id) && !x.err), sg = (S.project.signers || '').split(';').map(x => x.trim()).filter(Boolean);
  $('#tab-report').innerHTML = bar_ + `<div class="no-print mp-sel">${MP.busy ? 'Đang tải dữ liệu các dự án…' : (MP.data || []).map(x => `<label class="chk"><input type="checkbox" data-mpsel="${esc(x.id)}" ${MP.sel?.has(x.id) ? 'checked' : ''} ${x.err ? 'disabled' : ''}> ${esc(x.name)}${x.err ? ` <span class="late small">(${esc(x.err)})</span>` : ''}</label>`).join('') + ' <button class="btn xs ghost" data-act="mpReload">↻ Tải lại</button>'}</div>
    <div id="report" class="report">${reportHead('BÁO CÁO TIẾN ĐỘ CÁC DỰ ÁN', `${L.length} dự án · đến ngày ${fmtDate(D)} · kỳ ${fmtDate(RP.from)} – ${fmtDate(RP.to)}`)}
    ${L.length ? `<h3>1. Tổng hợp</h3><table class="grid compact rpt"><thead><tr><th>#</th><th>Dự án</th><th>Loại</th><th>Số hạng mục</th><th>% hoàn thành</th><th>Tăng trong kỳ</th><th>Cảnh báo quá hạn</th></tr></thead><tbody>
      ${L.map((x, i) => `<tr><td>${i + 1}</td><td><b>${esc(x.name)}</b></td><td>${x.type}</td><td class="c">${x.items.length}</td><td class="rbar">${bar(x.overall)}<b>${x.overall.toFixed(1)}%</b></td><td class="c">${x.delta > 0.05 ? '+' + x.delta.toFixed(1) + '%' : '–'}</td><td class="c ${x.warn ? 'late' : ''}">${x.warn}</td></tr>`).join('')}</tbody></table>
      ${barSVG(L.map(x => ({ name: x.short || x.name, pct: x.overall, c: '#2563eb' })), '% hoàn thành chung từng dự án')}
      <h3>2. Chi tiết hạng mục</h3>${L.map(x => `<h4>${esc(x.name)} – ${x.overall.toFixed(1)}%</h4><table class="grid compact rpt"><thead><tr><th>Hạng mục</th><th>Loại</th><th>% hoàn thành</th></tr></thead><tbody>${x.items.map(i => `<tr><td>${esc(i.name)}</td><td>${{ bridge: 'Cầu', tunnel: 'Hầm', road: 'Đường' }[i.kind]}</td><td class="rbar">${bar(i.pct)}<b>${i.pct.toFixed(1)}%</b></td></tr>`).join('')}</tbody></table>`).join('')}` : (MP.busy ? '' : '<p class="muted">Chọn ít nhất 1 dự án.</p>')}
    ${sg.length ? `<div class="sign" style="grid-template-columns:repeat(${sg.length},1fr)">${sg.map(x => `<div>${esc(x)}<br><br><br></div>`).join('')}</div>` : ''}</div>`;
}
function multiXLSX() {
  const L = (MP.data || []).filter(x => MP.sel?.has(x.id) && !x.err);
  const rows = [[S.project.orgReport || ''], ['BÁO CÁO TIẾN ĐỘ CÁC DỰ ÁN'], [`Đến ngày ${fmtDate(D)}`], [], ['STT', 'Dự án', 'Loại', 'Số hạng mục', '% hoàn thành', 'Tăng trong kỳ (%)', 'Cảnh báo quá hạn'], ...L.map((x, i) => [i + 1, x.name, x.type, x.items.length, +x.overall.toFixed(2), +x.delta.toFixed(2), x.warn])];
  const det = [['Dự án', 'Hạng mục', 'Loại', '% hoàn thành'], ...L.flatMap(x => x.items.map(i => [x.name, i.name, { bridge: 'Cầu', tunnel: 'Hầm', road: 'Đường' }[i.kind], +i.pct.toFixed(2)]))];
  download(`bao-cao-cac-du-an_${D.replace(/-/g, '')}.xlsx`, toXLSX([{ name: 'Tong hop', rows, widths: [6, 50, 16, 12, 14, 16, 16] }, { name: 'Chi tiet', rows: det, widths: [40, 36, 10, 14] }]));
}

// ================================================================ BỔ SUNG (v5.23): tìm cấu kiện · cảnh báo mới · khóa phạm vi nhà thầu
// ---- tìm mã cấu kiện ở mọi cầu / hầm của dự án đang mở
function gSearch(q) {
  q = q.trim().toUpperCase(); const out = []; if (q.length < 2) return out;
  for (const id of ALLIDS()) {
    const c = S.bridges[id]?.config; if (!c) continue; const k = KIND(c);
    if (k === 'bridge') { for (const x of modelOf(id).comps) if (x.code.toUpperCase().includes(q) || x.name.toUpperCase().includes(q)) { out.push({ id, code: x.code, kind: 'bridge', name: x.name, where: c.name, exact: x.code.toUpperCase() === q }); if (out.length > 200) break; } }
    else if (k === 'tunnel') for (const b of layoutBlocks(c)) if (b.name.toUpperCase().includes(q) || b.code.toUpperCase().includes(q)) out.push({ id, code: b.code, kind: 'tunnel', name: (/^block/i.test(b.name) ? '' : 'Block ') + b.name + ' · ' + fmtKm(b.s, 0), where: c.name, exact: b.name.toUpperCase() === q });
  }
  if (!PT) return out;
  const SMD = samplesData();
  if (SMD.loaded) for (const x of SMD.list) if (!x.deleted && `${x.id} ${x.maCK || ''}`.toUpperCase().includes(q)) out.push({ id: x.id, code: x.id, kind: 'sample', name: (x.maCK || '') + ' ' + (x.loaiMau || ''), where: 'Sổ nhận mẫu', exact: x.id.toUpperCase() === q });
  const ED = equipData();
  if (ED.loaded) for (const e of ED.list) if (`${e.id} ${e.ten} ${e.serial || ''}`.toUpperCase().includes(q)) out.push({ id: e.id, code: e.id, kind: 'equip', name: e.ten, where: 'Thiết bị', exact: e.id.toUpperCase() === q });
  const SD = staffData();
  if (SD.loaded) for (const p of SD.list) if (`${p.id} ${p.hoTen}`.toUpperCase().includes(q)) out.push({ id: p.id, code: p.id, kind: 'staff', name: p.hoTen + ' · ' + (p.chucVu || ''), where: 'Nhân sự', exact: p.id.toUpperCase() === q });
  return out.sort((a, b) => b.exact - a.exact || a.code.length - b.code.length).slice(0, 25);
}
function gSearchShow() {
  const el = $('#gRes'), L = gSearch($('#gSearch').value);
  if (!$('#gSearch').value.trim()) { el.hidden = true; return; }
  el.innerHTML = L.length ? L.map(r => `<a href="#" data-act="gGo" data-id="${esc(r.id)}" data-code="${esc(r.code)}" data-k="${r.kind}"><b>${esc(r.code)}</b> <span>${esc(r.name)}</span><em>${esc(r.where)}</em></a>`).join('') : '<div class="muted small" style="padding:8px">Không tìm thấy.</div>';
  el.hidden = false;
}
function gGo(id, code, kind) {
  $('#gRes').hidden = true; $('#gSearch').value = '';
  if (['staff', 'equip', 'sample'].includes(kind) && !PT) return;
  if (kind === 'staff') { setTab('staff'); openStaff(id); return; }
  if (kind === 'equip') { setTab('equip'); openEquip(id); return; }
  if (kind === 'sample') { setTab('samples'); openSample(id); return; }
  if (id !== S.active) useBridge(id);
  if (kind === 'bridge') { const c = E.compMap.get(code); if (c) { T.cat = c.cat; T.loc = ''; T.st = ''; T.q = code; T.view = 'list'; } setTab('table'); selectComp(code, false); }
  else { setTab('t3d'); TSEL = code; TV?.update(TST, TSEL); renderT3DSide(); }
}
// ---- cảnh báo mới kể từ lần mở trước (lưu trên máy) + thông báo trình duyệt nếu được phép
let NW_T = 0;
function warnKeys() {
  const L = [];
  if (!TUNP()) for (const id of BRIDGE_IDS) for (const w of warningsFor(id)) if (w.level === 'late') L.push(`${S.bridges[id].config.name}: ${w.text}`);
  for (const id of (TUNP() ? BRIDGE_IDS : [...XOF('tunnel'), ...XOF('road')])) for (const t of TUBES(id)) { const c = S.bridges[t].config; for (const w of tunnelWarnings(c, tunnelState(c, S.bridges[t], D))) if (w.level === 'late') L.push(`${c.name}: ${w.text}`); }
  if (CTR_ON()) for (const w of ctrWarnings()) if (w.level === 'late') L.push(w.text);
  if (PT) for (const w of [...staffWarnings(), ...equipWarnings()]) if (w.level === 'late') L.push(w.text);
  return L;
}
function checkNewWarnings(delay = 3000) {
  if (RON('notifyOn') === false) return;
  clearTimeout(NW_T); NW_T = setTimeout(() => {
    if (D !== todayISO()) return;                  // chỉ so khi đang xem ngày hôm nay
    let seen = null; try { seen = JSON.parse(localStorage.getItem('seenW-' + PID) || 'null'); } catch (e) { }
    const cur = warnKeys(), key = s => s.replace(/\d+ ngày|\(hạn [^)]*\)|\d+(\.\d+)?%/g, '');   // bỏ số ngày / % thay đổi hằng ngày
    try { localStorage.setItem('seenW-' + PID, JSON.stringify(cur)); } catch (e) { }
    if (!seen) return;
    const old = new Set(seen.map(key)), neu = cur.filter(w => !old.has(key(w)));
    if (!neu.length) return;
    toast(`🔔 ${neu.length} cảnh báo quá hạn mới: ${neu[0]}${neu.length > 1 ? ' …' : ''}`, 9000);
    try { if (window.Notification && Notification.permission === 'granted' && document.hidden) new Notification(`${neu.length} cảnh báo quá hạn mới – ${S.project.shortName || S.project.projectName}`, { body: neu.slice(0, 3).join('\n'), icon: S.project.logo || DEF_LOGO }); } catch (e) { }
  }, delay);
}
// ---- người nhập liệu theo nhà thầu: chỉ nhập đường trong các đoạn Km của nhà thầu mình (theo làn)
function ctrRange(lane = '') {
  if (!ONLINE || ME?.role !== 'editor' || !ME.ctr || !CTR_ON() || CF?.type !== 'road') return null;
  return mergeSegs(CTR_ROAD.filter(x => x[2].some(k => (CTR[k]?.partner || k) === ME.ctr) && (!x[5] || !lane || x[5] === lane)).map(x => [x[0], x[1]]));
}
function ctrRangeOK(a, b, lane) {
  const R = ctrRange(lane); if (!R) return true;
  if (R.some(([x, y]) => a >= x - 0.5 && b <= y + 0.5)) return true;
  toast(`Đoạn ${fmtKm(a, 0)}–${fmtKm(b, 0)} nằm ngoài phạm vi của ${CTR[ME.ctr]?.n || ME.ctr}${lane ? ' (làn ' + (lane === 'T' ? 'trái' : 'phải') + ')' : ''}: ${R.map(([x, y]) => fmtKm(x, 0) + '–' + fmtKm(y, 0)).join(', ') || 'không có đoạn đường'}`, 6000);
  return false;
}

// ================================================================ XUẤT DỮ LIỆU
function trackRows(list, st, prog, cast, BRX = S.bridges[S.active]) {
  const head = ['STT', 'Hạng mục', 'Vị trí', 'Mã / tên cọc', 'Tên cấu kiện', 'Thông tin', `Trạng thái (tại ${fmtDate(D)})`, 'Ngày thi công / ngày lắp dầm', 'Ngày đúc dầm', 'Ngày siêu âm', 'Ngày PDA', 'Ngày khoan mùn', 'Ghi chú'];
  const chk = (kd, code) => { const e = BRX?.[kd]?.[code]; return e?.done ? (fmtDate(e.date) || 'x') + (e.res === 'kd' ? ' KĐ' : '') : ''; };
  return [head, ...list.map((c, i) => {
    const s = st.get(c.code) || 'none', p = prog[c.code] || {}, k = cast[c.code] || {};
    const stTxt = c.type === 'girder' ? (s === 'done' ? 'Đã lắp' : s === 'cast' ? 'Đã đúc – tại bãi' : 'Chưa đúc') : STATUS[s];
    return [i + 1, CAT_NAME[c.cat], c.loc, c.code, c.name, c.info || '', stTxt, p.done ? fmtDate(p.date) : '', c.type === 'girder' && k.done ? fmtDate(k.date) : '', c.type === 'pile' ? chk('sa', c.code) : '', c.type === 'pile' ? chk('pda', c.code) : '', c.type === 'pile' ? chk('km', c.code) : '', p.note || ''];
  })];
}
const sheetName = s => s.replace(/[\\/?*[\]:]/g, ' ').slice(0, 31);
function doExport(kind) {
  const stamp = D.replace(/-/g, '');
  if (kind === 'csv') { download(`tien-do-${S.active}_${stamp}.csv`, toCSV(trackRows(tab === 'table' ? tableRows() : comps, E.st, PROG, CAST)), 'text/csv;charset=utf-8'); return; }
  const W = [6, 16, 8, 12, 40, 18, 20, 16, 14, 12, 12, 12, 30];
  const sum = [['STT', 'Tên công trình', 'Lý trình', 'Số lượng dầm', 'Số mố/trụ', 'Cọc đã thi công', 'Tổng cọc', 'Bệ đã TC', 'Tổng bệ', 'Thân trụ (đốt) đã TC', 'Tổng đốt', 'Xà mũ đã TC', 'Tổng xà mũ', 'Dầm đã đúc', 'Dầm đã lắp', 'Dầm tại bãi', 'Tổng dầm', 'BMC đã TC', 'Tổng BMC', 'Siêu âm đã TH', 'Tổng cọc siêu âm', 'PDA đã TH (mố/trụ)', 'Tổng PDA', 'Khoan mùn đã TH', 'Tổng khoan mùn', 'Cảnh báo quá hạn', '% hoàn thành']];
  const sheets = [{ name: 'Tong hop', rows: sum, widths: [5, 24, 18, 30, 8, ...Array(21).fill(10), 10] }];
  for (const id of BRIDGE_IDS) {
    const b = S.bridges[id], m = modelOf(id), ev = evaluate(m.comps, b.prog, b.cast, D), s = statsFor(m.comps, ev.st), c = b.config;
    sum.push([c.stt, c.name, c.km, c.girderNote, c.supports.length, s.by.pile.done, s.by.pile.total, s.by.cap.done, s.by.cap.total, s.by.body.done, s.by.body.total, s.by.capbeam.done, s.by.capbeam.total,
      s.cast, s.by.girder.done, s.yard, s.by.girder.total, s.by.deck.done, s.by.deck.total, ...checkStats(id).sa, ...checkStats(id).pda, ...checkStats(id).km, warningsFor(id).filter(w => w.level === 'late').length, Math.round(s.project * 10) / 10]);
    sheets.push({ name: sheetName(`${c.stt}. ${c.name}`), rows: trackRows(m.comps, ev.st, b.prog, b.cast, b), widths: W });
  }
  const tests = [['Cầu', 'Vị trí', 'Đường kính cọc (m)', 'Số lượng cọc thí nghiệm (cọc)', 'Nội lực lớn nhất (kN)', 'Tải trọng thí nghiệm cọc (kN)', 'Sức chịu tải theo đất nền (kN)', 'Phương pháp thí nghiệm', 'Tên cọc thí nghiệm', 'Ngày thí nghiệm', 'Đơn vị thực hiện', 'Kết quả thí nghiệm', 'Trạng thái hồ sơ', 'Ghi chú'],
    ...S.tests.map(t => [S.bridges[t.bridge]?.config.name || t.bridge, t.loc, t.dia, num(t.count) ?? '', num(t.noiLuc) ?? '', num(t.taiTrongTN) ?? '', num(t.sucChiuTai) ?? '', t.method, t.pileCode, fmtDate(t.testDate), t.unitOrg, t.result, t.docStatus, t.note])];
  sheets.push({ name: 'Thi nghiem coc', rows: tests, widths: [18, 8, 10, 12, 14, 14, 14, 10, 12, 12, 18, 24, 14, 24] });
  download(`tien-do-9-cau-QNPK_${stamp}.xlsx`, toXLSX(sheets));
}
// v5.34 – sao lưu có mã hóa bằng mật khẩu (AES-GCM, src/crypto.ts); file cũ không mã hóa vẫn khôi phục được
async function saveBackupFile(name, obj, kind) {
  const pw = await askPassword('set', 'Mã hóa file sao lưu', 'File sao lưu chứa toàn bộ dữ liệu (có thể gồm thông tin nhân sự, giá trị thanh toán). Đặt mật khẩu để chỉ người biết mật khẩu mở được.');
  if (pw === null) return false;
  const meta = { kind, version: APP_VERSION, exportedAt: new Date().toISOString() };
  const body = pw ? await encryptJSON(obj, pw, meta) : obj;
  download(`${name}${pw ? '_mahoa' : ''}.json`, JSON.stringify(body, null, pw ? 0 : 1), 'application/json');
  try { localStorage.setItem('cau-last-backup', JSON.stringify({ at: meta.exportedAt, kind, enc: !!pw })); } catch (e) { }
  return true;
}
async function backup() {
  if (await saveBackupFile(`sao-luu-tien-do_${todayISO()}`, { app: 'cau-tien-do', version: APP_VERSION, exportedAt: new Date().toISOString(), ...S }, 'project')) toast('Đã tạo tệp sao lưu');
}
function restore(file) {
  const fr = new FileReader();
  fr.onload = async () => {
    try {
      let d = JSON.parse(fr.result);
      if (isEncrypted(d)) {
        let ok = false;
        for (let k = 0; k < 3 && !ok; k++) {
          const pw = await askPassword('ask', 'Mở file sao lưu đã mã hóa', `${d.exportedAt ? 'Tạo lúc ' + new Date(d.exportedAt).toLocaleString('vi-VN') + '. ' : ''}${k ? 'Sai mật khẩu – thử lại.' : ''}`);
          if (pw === null) return;
          try { d = await decryptJSON(d, pw); ok = true; } catch (e) { if (k === 2) throw e; }
        }
      }
      if (d.kind === 'all-projects') throw new Error('Đây là file sao lưu TẤT CẢ dự án (bản online). File này dùng để lưu trữ / khôi phục bởi Quản trị trên Firebase, không khôi phục vào một dự án được.');
      if (!d.bridges && !d.config) throw new Error('Tệp không đúng định dạng sao lưu của ứng dụng.');
      const nb = Object.keys(d.bridges || {}).length;
      if (!confirm(`Khôi phục dữ liệu từ tệp sao lưu?\n• Tạo lúc: ${d.exportedAt ? new Date(d.exportedAt).toLocaleString('vi-VN') : 'không rõ'} · phiên bản ${d.version || '?'}\n• Dự án: ${d.project?.projectName || '?'} · ${nb} hạng mục\n\nDữ liệu hiện tại trên thiết bị sẽ bị thay thế.`)) return;
      S = migrate(d); compCache.clear(); viewer.setColors(S.project.colors); fillBridgeSel(); useBridge(S.active); persist(); toast('Đã khôi phục dữ liệu');
    } catch (e) { alert('Không khôi phục được: ' + e.message); }
  };
  fr.readAsText(file);
}

// ================================================================ NHIỀU DỰ ÁN + NHẬP TỪ FILE MẪU
let IMPORT_MODE = 'update';
function projListHTML() {
  const L = regList(); if (!L.length) return '';
  return `<h4>Các dự án (${L.length})</h4><div class="tbl-wrap"><table class="grid compact"><thead><tr><th>#</th><th>Tên dự án</th><th>Ngày tạo</th><th></th></tr></thead><tbody>
   ${L.map((p, k) => `<tr class="${p.id === PID ? 'hl' : ''}"><td>${k + 1}</td><td><b>${esc(p.name || (p.id === PID ? S.project.projectName : p.id))}</b>${p.id === PID ? ' <span class="stag ok">đang mở</span>' : ''}</td><td>${p.createdAt ? fmtDate(p.createdAt.slice(0, 10)) : '–'}</td>
   <td class="nowrap">${p.id !== PID ? `<button class="btn xs" data-act="projOpen" data-id="${esc(p.id)}">Mở</button> ` : ''}<button class="btn xs ghost" data-act="projUp" data-id="${esc(p.id)}" title="Lên">▲</button><button class="btn xs ghost" data-act="projDown" data-id="${esc(p.id)}" title="Xuống">▼</button>
   ${p.id !== PID ? ` <button class="btn xs ghost danger" data-act="projDel" data-id="${esc(p.id)}">Xóa</button>` : ''}</td></tr>`).join('')}</tbody></table></div>`;
}
function newProjectDialog() {
  const dlg = $('#dlgHelp');
  dlg.innerHTML = `<div class="dlg-h"><h3>＋ Tạo dự án mới</h3><button class="btn ghost sm" data-close>✕</button></div><div class="imp-prev">
    <p>Dự án mới được tạo từ <b>file mẫu Excel</b> (thông tin dự án, các cầu, mố/trụ, cọc, PDA, khoan mùn). Các dự án đang có <b>giữ nguyên</b>.</p>
    <ol><li>Tải file mẫu trống → điền theo sheet HUONG_DAN.</li><li>Chọn file đã điền → xem trước → <b>Tạo dự án</b>.</li></ol>
    <div class="btns"><button class="btn ghost" id="npBlank">⬇ Tải file mẫu trống</button><button class="btn" id="npPick">📂 Chọn file đã điền…</button></div></div>`;
  dlg.querySelector('[data-close]').onclick = () => dlg.close();
  $('#npBlank').onclick = () => download('mau-du-an-trong.xlsx', templateXLSX(S, [], true), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  $('#npPick').onclick = () => { IMPORT_MODE = 'new'; dlg.close(); $('#fileTpl').click(); };
  dlg.showModal();
}
async function deleteProject(pid) {
  if (!isAdmin() || pid === PID || !REG?.[pid]) return;
  const name = REG[pid].name || pid;
  if (!confirm(`XÓA dự án "${name}" cùng toàn bộ cầu, số liệu tiến độ, thí nghiệm?\nKhông thể hoàn tác.`)) return;
  if (prompt(`Gõ chữ XOA để xác nhận xóa dự án "${name}":`) !== 'XOA') { toast('Đã hủy'); return; }
  try {
    if (ONLINE) {
      const d = await CLOUD.get(P.proj(pid)).catch(() => null);
      for (const id of d?.bridgeIds || []) { await CLOUD.del(P.br(id, pid)).catch(() => {}); await CLOUD.del(P.pg(id, pid)).catch(() => {}); }
      await CLOUD.del(P.proj(pid)).catch(() => {});
    } else await removeState(LKEY(pid));
    delete REG[pid]; await saveRegistry();
    fillProjSel(); renderSettings(); toast(`Đã xóa dự án ${name}`);
  } catch (e) { alert('Không xóa được: ' + (AUTH_ERR[e.code] || e.message)); }
}
const slug = t => (t || 'du-an').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/gi, 'd').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 24) || 'du-an';
async function importTemplate(file) {
  let res;
  try { const wb = await readXLSX(file); res = isTunnelWorkbook(wb) ? parseTunnelWorkbook(wb, PROJ_FIELDS) : parseTemplate(wb); } catch (e) { alert('Không đọc được file: ' + e.message); return; }
  const isNew = IMPORT_MODE === 'new';
  if (!isNew && !!res.tunnel !== TUNP()) res.errors.unshift(`File này là dự án ${res.tunnel ? 'HẦM' : 'CẦU'}, còn dự án đang mở là dự án ${TUNP() ? 'hầm' : 'cầu'} – hãy dùng "Tạo DỰ ÁN MỚI từ file mẫu".`);
  const dlg = $('#dlgHelp');
  const keep = new Set(isNew ? [] : res.cfgs?.filter(c => S.bridges[c.id]).map(c => c.id) || []);
  const removed = isNew ? [] : BRIDGE_IDS.filter(id => !res.cfgs?.some(c => c.id === id));
  const base = isNew ? { ...defaultProject(), orgHeader: S.project.orgHeader, orgReport: S.project.orgReport, signers: S.project.signers, logo: S.project.logo, colors: S.project.colors } : S.project;
  const PJ = { ...base, ...res.project, rules: { ...base.rules, ...(res.project?.rules || {}) } };
  if (res.tunnel) PJ.type = 'tunnel'; else delete PJ.type;
  if (isNew && !res.project?.projectName) PJ.projectName = 'Dự án mới ' + new Date().toLocaleDateString('vi-VN');
  const ok = !res.errors.length;
  const dup = isNew && regList().find(p => (p.name || '').trim().toLowerCase() === PJ.projectName.trim().toLowerCase());
  dlg.innerHTML = `<div class="dlg-h"><h3>${isNew ? '＋ Tạo dự án MỚI' : '🔄 Cập nhật dự án đang mở'} từ file: ${esc(file.name)}</h3><button class="btn ghost sm" data-close>✕</button></div><div class="imp-prev">
    ${res.errors.length ? `<div class="imp-err"><b>Lỗi – cần sửa file rồi chọn lại (${res.errors.length}):</b><ul>${res.errors.slice(0, 30).map(e => `<li>${esc(e)}</li>`).join('')}</ul></div>` : ''}
    ${res.warns.length ? `<div class="imp-warn"><b>Lưu ý:</b><ul>${res.warns.map(e => `<li>${esc(e)}</li>`).join('')}</ul></div>` : ''}
    ${dup ? `<div class="imp-warn">Đã có dự án cùng tên "<b>${esc(dup.name)}</b>". Nếu muốn sửa dự án đó, hãy mở nó rồi chọn <b>Cập nhật dự án đang mở</b>.</div>` : ''}
    ${ok ? `<p><b>${esc(PJ.projectName)}</b>${PJ.shortName ? ' · ' + esc(PJ.shortName) : ''}<br><span class="small muted">${esc(PJ.orgHeader || '')}${res.tunnel ? ' · dự án HẦM' : ` · hạn siêu âm ${PJ.rules.saDays} ngày · hạn PDA ${PJ.rules.pdaDays} ngày`}</span></p>
    ${res.tunnel ? `<div class="tbl-wrap"><table class="grid compact"><thead><tr><th>Mã</th><th>Ống hầm</th><th>Lý trình</th><th class="r">Chiều dài (m)</th><th class="r">Số block vỏ</th><th class="r">Tổng dài block (m)</th><th>Đoạn đã thi công trước</th><th>Trạng thái</th></tr></thead><tbody>
    ${res.cfgs.map(c => `<tr><td><b>${esc(c.id)}</b></td><td>${esc(c.name)}</td><td>${esc(c.km)}</td><td class="r">${(c.ch1 - c.ch0).toFixed(2)}</td><td class="r">${c.blocks.length}</td><td class="r">${c.blocks.reduce((a, b) => a + b.L, 0).toFixed(2)}</td><td class="small">${preLen(c) ? fmtM(preLen(c), 2) + ' m' + (c.pres?.length ? ` (${c.pres.length} đoạn)` : ` (${c.pre.at === 'end' ? 'cuối' : 'đầu'} hầm)`) : '–'}</td><td>${keep.has(c.id) ? '<span class="stag ok">cập nhật – giữ tiến độ</span>' : '<span class="stag">mới</span>'}</td></tr>`).join('')}</tbody></table></div>
    <p class="small muted">Theo dõi: lớp phòng nước + bê tông vỏ hầm theo block; CTB + bê tông mặt đường theo ngày (đoạn lý trình). Mô hình 3D theo mặt cắt ngang điển hình.</p>` : `<div class="tbl-wrap"><table class="grid compact"><thead><tr><th>Mã</th><th>Tên cầu</th><th>Lý trình</th><th class="r">Mố/trụ</th><th class="r">Cọc</th><th class="r">Mặt cắt SA</th><th class="r">Nhịp</th><th class="r">Dầm</th><th>PDA</th><th class="r">Khoan mùn</th><th>Trạng thái</th></tr></thead><tbody>
    ${res.cfgs.map(c => { const piles = c.supports.reduce((a, s) => a + s.piles, 0), sec = c.supports.reduce((a, s) => a + s.piles * saSecOf(c.id, s), 0), g = c.spans.length * Object.values(c.girders).reduce((a, b) => a + b, 0);
      return `<tr><td><b>${esc(c.id)}</b></td><td>${esc(c.name)}</td><td>${esc(c.km)}</td><td class="r">${c.supports.length}</td><td class="r">${piles}</td><td class="r">${sec}</td><td class="r">${c.spans.length}</td><td class="r">${g}</td><td>${esc(c.pda.join(', ') || '–')}</td><td class="r">${c.khoanMun.total}</td><td>${keep.has(c.id) ? '<span class="stag ok">cập nhật – giữ tiến độ</span>' : '<span class="stag">mới</span>'}</td></tr>`; }).join('')}</tbody></table></div>`}
    ${removed.length ? `<p class="imp-del">⚠ Sẽ <b>xóa</b> ${removed.length} cầu không có trong file (kèm số liệu tiến độ): ${removed.map(id => esc(S.bridges[id].config.name)).join(', ')}</p>` : ''}
    ${isNew ? `<p class="small muted">Dự án đang mở (<b>${esc(S.project.projectName)}</b>) và các dự án khác giữ nguyên. Sau khi tạo, ứng dụng chuyển sang dự án mới.</p>` : '<label class="chk"><input type="checkbox" id="impKeep" checked> Giữ số liệu tiến độ / thí nghiệm của các cầu trùng mã</label>'}
    <div class="btns"><button class="btn" id="impGo">✔ ${isNew ? 'Tạo dự án mới' : 'Áp dụng'} (${res.cfgs.length} cầu)</button><button class="btn ghost" data-close>Hủy</button></div>` : ''}</div>`;
  dlg.querySelectorAll('[data-close]').forEach(b => b.onclick = () => dlg.close());
  dlg.showModal();
  const go = $('#impGo'); if (!go) return;
  go.onclick = async () => {
    if (removed.length && !confirm(`Xóa ${removed.length} cầu khỏi dự án: ${removed.map(id => S.bridges[id].config.name).join(', ')}?`)) return;
    go.disabled = true; go.textContent = 'Đang áp dụng…';
    const keepProg = !isNew && $('#impKeep').checked, oldIds = [...BRIDGE_IDS], ids = res.cfgs.map(c => c.id);
    const bridges = {}, tests = [];
    for (const c of res.cfgs) {
      const old = keepProg && S.bridges[c.id];
      bridges[c.id] = { config: c, prog: old ? old.prog : {}, cast: old ? old.cast : {}, sa: old ? old.sa || {} : {}, pda: old ? old.pda || {} : {}, km: old ? old.km || {} : {}, wp: old ? old.wp || {} : {}, ctb: old ? old.ctb || {} : {}, btmd: old ? old.btmd || {} : {} };
      if (res.tunnel) for (const code of preCodes(c)) for (const k of ['prog', 'wp']) if (!bridges[c.id][k][code]) bridges[c.id][k][code] = { done: true, date: '', note: 'Đã thi công trước' };
      const olds = keepProg ? S.tests.filter(t => t.bridge === c.id) : [];
      const pdaSet = new Set(c.pda);
      tests.push(...olds.filter(t => pdaSet.has(t.loc) || pdaSet.has((t.loc || '').replace(/-(T|P)$/, '')) || t.testDate || t.pileCode));
      tests.push(...pileTestsFor([{ ...c, pda: c.pda.filter(l => !olds.some(t => t.loc === l || (t.loc || '').replace(/-(T|P)$/, '') === l)) }]));
    }
    const NS = { project: { ...PJ, custom: true, bridgeIds: ids }, bridges, tests, weights: isNew ? { ...DEFAULT_WEIGHTS } : S.weights, active: ids.includes(S.active) && !isNew ? S.active : ids[0], version: APP_VERSION };
    try {
      if (isNew) {
        let pid = slug(PJ.shortName || PJ.projectName); while (REG?.[pid] || pid === 'main') pid = slug(PJ.shortName || PJ.projectName).slice(0, 18) + '-' + Math.random().toString(36).slice(2, 6);
        if (ONLINE) await writeProjectCloud(pid, NS); else await saveState(NS, LKEY(pid));
        // dự án cũ (main) chưa có tên trong danh sách → ghi tên hiện tại
        if (REG[PID] && !REG[PID].name) REG[PID].name = S.project.projectName;
        REG[pid] = { name: PJ.projectName, order: Math.max(0, ...regList().map(x => x.order ?? 0)) + 1, createdAt: new Date().toISOString() };
        await saveRegistry();
        if (ONLINE) await CLOUD.addLogs([{ bridge: '', kind: 'project', code: 'create', before: '', after: ids.join(','), uid: ME.uid, email: ME.email, name: ME.name || ME.email }], P.logs(pid)).catch(() => {});
        toast('Đã tạo dự án mới – đang chuyển sang…'); setTimeout(() => switchProject(pid), 900);
        return;
      }
      if (ONLINE) {
        await writeProjectCloud(PID, NS, oldIds);
        await CLOUD.addLogs([{ bridge: '', kind: 'project', code: 'import', before: oldIds.join(','), after: ids.join(','), uid: ME.uid, email: ME.email, name: ME.name || ME.email }], P.logs()).catch(() => {});
        if (REG?.[PID]) { REG[PID].name = PJ.projectName; await saveRegistry().catch(() => {}); }
        toast('Đã cập nhật dự án trên máy chủ – đang tải lại…'); setTimeout(() => location.reload(), 1200);
        return;
      }
      S = NS; setBridgeIds(ids);
      compCache.clear(); dlg.close(); applyBranding(); fillBridgeSel(); useBridge(S.active); persist();
      toast(`Đã cập nhật dự án: ${ids.length} cầu`, 4000);
    } catch (e) { alert('Lỗi: ' + (AUTH_ERR[e.code] || e.message)); go.disabled = false; go.textContent = 'Thử lại'; }
  };
}

// ================================================================ HƯỚNG DẪN
function openHelp() {
  const dlg = $('#dlgHelp');
  dlg.innerHTML = `<div class="dlg-h"><h3>Hướng dẫn nhanh</h3><button class="btn ghost sm" data-close>✕</button></div>
  <div class="help">
   <h4>1. Chọn cầu</h4><p>Ô <b>Chọn cầu</b> ở đầu trang: chọn 1 trong ${NB()} cầu; mô hình 3D, bảng nhập, bãi đúc, báo cáo đổi theo cầu đó. Tab <b>Tổng hợp 9 cầu</b> xem toàn dự án.</p>
   <h4>2. Nhập tiến độ</h4>
   <ol><li>Tab <b>Nhập tiến độ</b> → chọn hạng mục: <b>Cọc · Bệ · Thân trụ (đốt) · Xà mũ · Dầm · Bản mặt cầu</b>.</li>
   <li>Mỗi dòng chọn <b>Đã thi công / Chưa thi công</b> và <b>ngày thi công</b>. Mô hình đổi màu đỏ ngay.</li>
   <li>Nhiều dòng cùng ngày: tích ô ☐ → chọn ngày → <b>✔ Đã thi công</b>.</li>
   <li>Hoặc trên <b>Mô hình 3D</b>: chạm cấu kiện → <b>✔ Đã thi công ngày …</b>.</li></ol>
   <p>Mỗi mố/trụ: 1 bệ, thân 3 đốt (mặc định, sửa ở Cài đặt → "Số đốt thân"; đốt 1 ở dưới), xà mũ 2 phần. Tên cọc theo bảng tổng hợp (C1…, CM1-1…) hoặc đặt lại ở Cài đặt.</p>
   <h4>3. Dầm</h4>
   <p>2 bước: <b>Đúc tại bãi</b> và <b>Lắp dầm</b>. Dầm đúc chưa lắp: nằm ở bãi đúc (màu cam), chưa hiện trên cầu. Dầm đã lắp: hiện trên nhịp; ở bãi đúc chỉ còn <b>bóng mờ</b> đánh dấu "đã lắp". Bãi đúc chia ô theo từng nhịp, đặt đối diện nhịp đó.</p>
   <h4>4. Thao tác mô hình 3D</h4><p>Kéo để xoay · nút <b>✋ Di chuyển</b> rồi kéo để rê (hoặc chuột phải, kéo 2 ngón, phím mũi tên, nút ◀▲▼▶) · cuộn chuột / chụm 2 ngón hoặc ＋ － để phóng to · nhấp đúp để đưa điểm vào giữa · ⌂ về toàn cảnh.</p>
   <h4>5. Xem tại một ngày</h4><p>Ô <b>Xem đến ngày</b>: cấu kiện có ngày thi công ≤ ngày đó mới tính "Đã thi công".</p>
   <h4>6. Sao lưu</h4><p>Dữ liệu chỉ lưu trên trình duyệt của <b>thiết bị này</b>. Bấm <b>Sao lưu JSON</b> định kỳ; <b>Cài đặt → Khôi phục từ JSON</b> để nạp lại hoặc chuyển máy.</p>
  </div>`;
  dlg.querySelector('[data-close]').onclick = () => dlg.close();
  dlg.showModal();
}

// ================================================================ SỰ KIỆN
function afterEdit() {
  recompute(false);
  if (tab === 'table') renderTable(); else if (tab === 'model') renderSide(); else render();
  refreshDialog();
  persist();
}
function bind() {
  // xem mô hình toàn màn hình (dự phòng bằng CSS nếu trình duyệt không hỗ trợ, VD iPhone)
  const fsHost = () => $('#viewer').parentElement;
  const fsOn = () => !!document.fullscreenElement || document.body.classList.contains('pseudo-fs');
  const fsLabel = () => { $('#fsBtn').textContent = fsOn() ? '✕ Thoát toàn màn hình' : '⛶ Toàn màn hình'; $$('[data-fs]').forEach(b => b.textContent = fsBtnTxt()); setTimeout(() => { viewer.resize(); TV?.resize(); RV?.resize(); }, 60); };
  // nút toàn màn hình của mô hình hầm / đường / toàn tuyến (data-fs = id khung mô hình)
  document.addEventListener('click', async e => {
    const b = e.target.closest('[data-fs]'); if (!b) return;
    const h = document.getElementById(b.dataset.fs);
    if (document.fullscreenElement) await document.exitFullscreen();
    else if (document.body.classList.contains('pseudo-fs')) { document.body.classList.remove('pseudo-fs'); $$('.fs-host').forEach(x => x.classList.remove('fs-host')); }
    else { try { if (!h.requestFullscreen) throw 0; await h.requestFullscreen(); } catch (er) { document.body.classList.add('pseudo-fs'); h.classList.add('fs-host'); } }
    fsLabel();
  });
  $('#fsBtn').addEventListener('click', async () => {
    if (document.fullscreenElement) await document.exitFullscreen();
    else if (document.body.classList.contains('pseudo-fs')) { document.body.classList.remove('pseudo-fs'); fsHost().classList.remove('fs-host'); }
    else {
      const h = fsHost();
      try { if (!h.requestFullscreen) throw 0; await h.requestFullscreen(); }
      catch (e) { document.body.classList.add('pseudo-fs'); h.classList.add('fs-host'); }
    }
    fsLabel();
  });
  document.addEventListener('fullscreenchange', fsLabel);
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && document.body.classList.contains('pseudo-fs')) { document.body.classList.remove('pseudo-fs'); $$('.fs-host').forEach(x => x.classList.remove('fs-host')); fsLabel(); } });
  $('#bridgeSel').addEventListener('change', e => { useBridge(e.target.value); });
  $('#tabs').addEventListener('click', e => { const b = e.target.closest('button[data-tab]'); if (b) setTab(b.dataset.tab); });
  $('#viewDate').addEventListener('change', e => { if (e.target.value) { D = e.target.value; recompute(); refreshDialog(); } });
  $('#btnToday').onclick = () => { D = todayISO(); $('#viewDate').value = D; recompute(); };
  $('#btnUndo').onclick = undoLast;
  $('#gSearch').addEventListener('input', gSearchShow);
  $('#gSearch').addEventListener('keydown', e => { if (e.key === 'Enter') { const a = $('#gRes a'); if (a) { e.preventDefault(); gGo(a.dataset.id, a.dataset.code, a.dataset.k); } } else if (e.key === 'Escape') { $('#gRes').hidden = true; } });
  document.addEventListener('click', e => { if (!e.target.closest('.gsearch')) $('#gRes').hidden = true; });
  document.addEventListener('keydown', e => { if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'z' && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName || '')) { e.preventDefault(); undoLast(); } });
  // chọn dãy dòng bằng Shift + bấm ô chọn
  document.addEventListener('click', e => {
    const cb = e.target.closest?.('input[data-sel]'); if (!cb) return;
    const cur = cb.dataset.sel;
    if (e.shiftKey && T.lastSel && T.lastSel !== cur) { const rows = tableRows().map(c => c.code), i = rows.indexOf(T.lastSel), j = rows.indexOf(cur);
      if (i >= 0 && j >= 0) for (const c of rows.slice(Math.min(i, j), Math.max(i, j) + 1)) cb.checked ? T.sel.add(c) : T.sel.delete(c); }
    T.lastSel = cur;
  }, true);
  $('#btnHelp').onclick = openHelp;
  $('#focusSel').addEventListener('change', e => { selected = null; viewer.select(null); applyFocus(e.target.value); });
  $('#isoChk').addEventListener('change', () => applyFocus(focusVal));
  $('#viewer').addEventListener('click', e => {
    const v = e.target.closest('[data-view]'); if (v) { viewer.view(v.dataset.view); return; }
    const n = e.target.closest('[data-nav]'); if (!n) return;
    const k = n.dataset.nav;
    if (k === 'rotate' || k === 'pan') { viewer.setMode(k); $$('#vNav .v-mode button').forEach(b => b.classList.toggle('on', b.dataset.nav === k)); toast(k === 'pan' ? 'Chế độ DI CHUYỂN: kéo để rê mô hình (chuột phải/2 ngón để xoay)' : 'Chế độ XOAY: kéo để xoay (chuột phải/2 ngón để di chuyển)'); }
    else if (k === 'home') applyFocus('all');
    else if (k === 'in') viewer.zoomBy(0.7); else if (k === 'out') viewer.zoomBy(1.4);
    else viewer.pan(k === 'left' ? -1 : k === 'right' ? 1 : 0, k === 'up' ? 1 : k === 'down' ? -1 : 0);
  });
  const onNav = e => {
    const n = e.target.closest('[data-tnav]'); if (!n) return;
    const V = tab === 'route' ? RV : TV; if (!V) return;
    const k = n.dataset.tnav;
    if (k === 'rotate' || k === 'pan') { V.setMode(k); $$('.v-nav .v-mode button').forEach(b => b.classList.toggle('on', b.dataset.tnav === k)); toast(k === 'pan' ? 'Chế độ RÊ: kéo để di chuyển mô hình (chuột phải / 2 ngón để xoay)' : 'Chế độ XOAY: kéo để xoay (chuột phải / 2 ngón để rê)'); }
    else if (k === 'home') V.fit(tab === 'route' ? RW.view : TW.view);
    else if (k === 'in') V.zoomBy(tab === 'route' ? 0.45 : 0.7); else if (k === 'out') V.zoomBy(tab === 'route' ? 2.2 : 1.4);
    else V.pan(k === 'left' ? -1 : k === 'right' ? 1 : 0, k === 'up' ? 1 : k === 'down' ? -1 : 0);
  };
  $('#host-t3d').addEventListener('click', onNav); $('#host-route').addEventListener('click', onNav);
  $('#layerList').addEventListener('change', e => { const k = e.target.dataset.layer; if (k) viewer.setLayer(k, e.target.checked); });
  $('#fileRestore').addEventListener('change', e => { if (e.target.files[0]) restore(e.target.files[0]); e.target.value = ''; });
  $('#fileTpl').addEventListener('change', e => { if (e.target.files[0]) importTemplate(e.target.files[0]); e.target.value = ''; });
  $('#fileLogo').addEventListener('change', async e => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; try { S.project.logo = await compressImage(f, 360, 0.85, 'image/png'); applyBranding(); persist(); renderSettings(); } catch (er) { toast('Không đọc được ảnh'); } });

  document.addEventListener('click', e => {
    const a = e.target.closest('[data-act]'); if (!a) return;
    const act = a.dataset.act, code = a.dataset.code;
    if (a.tagName === 'A') e.preventDefault();
    if (PT && staffClick(a, e) || PT && equipClick(a) || PT && (tasksClick(a) || samplesClick(a) || paymentsClick(a) || ptnHomeClick(a))) return;
    switch (act) {
      case 'cat': T.cat = a.dataset.k; T.loc = ''; T.st = ''; T.sel.clear(); renderTable(); break;
      case 'selAll': { const rows = tableRows(); if (a.checked) rows.forEach(c => T.sel.add(c.code)); else rows.forEach(c => T.sel.delete(c.code)); renderTable(); break; }
      case 'bulk': bulk(a.dataset.k); break;
      case 'show': selectComp(code, tab !== 'table'); break;
      case 'pick': selectComp(code); break;
      case 'gedit': openEditorDialog(code); break;
      case 'deselect': selected = null; viewer.select(null); renderSide(); break;
      case 'focus': selected = null; viewer.select(null); if (tab !== 'model') setTab('model'); applyFocus(a.dataset.val); break;
      case 'qdone': case 'qcast': case 'qundo': quick(code, act); refreshDialog(); break;
      case 'pileSave': if (ONLINE && !isAdmin()) { toast('Chỉ quản trị được thực hiện thao tác này.'); break; } {
        const d = num($('#pvD').value), L = num($('#pvL').value);
        if (d == null || d <= 0 || L == null || L < 0) { toast('Giá trị không hợp lệ'); break; }
        CF.pileOverrides[code] = { d, L }; changed(true); viewer.select(code); break;
      }
      case 'pileReset': if (ONLINE && !isAdmin()) { toast('Chỉ quản trị được thực hiện thao tác này.'); break; } delete CF.pileOverrides[code]; changed(true); break;
      case 'clearF': Object.assign(T, { loc: '', st: '', q: '' }); renderTable(); break;
      case 'xlsx': if (TUNP()) tunnelXlsx(); else if (LIN()) tunnelXlsx(TUBES(S.active)); else doExport('xlsx'); break;
      case 'tplBlankT': download('mau-du-an-ham-trong.xlsx', tunnelTemplateXLSX(S, [], PROJ_FIELDS, true), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'); break;
      case 'tWin': TW.len = +a.dataset.v; if (TW.len) { TW.at = TW.at ?? (CF.ch0 + TW.len / 2); TV.setRange(TW.at - TW.len / 2, TW.at + TW.len / 2); } else TV.setRange(null); renderT3D(); break;
      case 'tView': TW.view = a.dataset.v; if (TW.view === 'section') TV.setCutMode('none'); else if (TV.cutMode === 'none' && (TW.view === 'iso' || TW.view === 'portal' || TW.view === 'gate')) TV.setCutMode('work'); TV.fit(TW.view); renderT3D(); break;
      case 'tCutM': TV.setCutMode(a.dataset.v); renderT3D(); break;
      case 'tZoom': TV.zoomBy(+a.dataset.v); break;
      case 'tFocus': if (TSEL) { const b = tBlocks().find(x => x.code === TSEL); TW.len = TW.len && TW.len <= 150 ? TW.len : 60; TW.at = (b.s + b.e) / 2; TV.setRange(TW.at - TW.len / 2, TW.at + TW.len / 2); renderT3D(); } break;
      case 'tGo': { TSEL = a.dataset.code; const b = tBlocks().find(x => x.code === TSEL); if (b) { TW.len = 60; TW.at = (b.s + b.e) / 2; } setTab('t3d'); if (b) TV.setRange(TW.at - 30, TW.at + 30); TV.update(TST, TSEL); renderT3D(); break; }
      case 'tSub': TF.sub = a.dataset.k; TF.seg = null; renderTInput(); break;
      case 'tSeg': { const n = +a.dataset.v; if (n >= 0 && n < tSegs().length) { TF.seg = n; renderTInput(); } break; }
      case 'tSegGo': { const i = tIdxBlocks().findIndex(b => b.code === a.dataset.code); if (i >= 0) { TF.seg = Math.floor(i / TSEG); renderTInput(); } break; }
      case 'tSegAll': {
        if (!guard()) break;
        const k = a.dataset.k, on = a.dataset.v === '1', BR = S.bridges[S.active], store = k === 'lining' ? BR.prog : (BR.wp ||= {});
        if (!on && !confirm('Bỏ ghi nhận thi công cả phân đoạn này?')) break;
        for (const b of tSegs()[TF.seg]) { if (on) { if (!store[b.code]?.done) store[b.code] = { done: true, date: D, note: '' }; } else delete store[b.code]; }
        changed(); break;
      }
      case 'tRange': {
        if (!guard()) break;
        const k = a.dataset.k, L = tIdxBlocks(), i1 = L.findIndex(x => x.code === $('#tR1').value), i2 = L.findIndex(x => x.code === $('#tR2').value), d = $('#tRd').value;
        if (i1 < 0 || i2 < 0 || !d) { toast('Chọn block và ngày'); break; }
        const [a1, a2] = i1 <= i2 ? [i1, i2] : [i2, i1], BR = S.bridges[S.active], store = k === 'lining' ? BR.prog : (BR.wp ||= {});
        let n = 0;
        L.forEach((b, i) => { if (i >= a1 && i <= a2) { if (!store[b.code]?.done) { store[b.code] = { done: true, date: d, note: '' }; n++; } } else if ($('#tRx')?.checked) delete store[b.code]; });
        changed(); toast(`${k === 'wp' ? 'Lớp phòng nước' : 'Vỏ hầm'}: ${L[a1].name} → ${L[a2].name} · ghi mới ${n} block`, 4000); break;
      }
      case 'tGoKm': { TW.len = 150; TW.at = +a.dataset.v; setTab('t3d'); TV.setRange(TW.at - 75, TW.at + 75); renderT3D(); break; }
      case 'tBulk': {
        if (!guard()) break;
        const k = $('#tBk').value, bl = tBlocks().filter(x => !x.pre), i1 = bl.findIndex(x => x.code === $('#tB1').value), i2 = bl.findIndex(x => x.code === $('#tB2').value), d = $('#tBd').value;
        if (i1 < 0 || i2 < 0 || !d) { toast('Chọn block và ngày'); break; }
        const [a1, a2] = i1 <= i2 ? [i1, i2] : [i2, i1], BR = S.bridges[S.active], store = k === 'lining' ? BR.prog : (BR.wp ||= {});
        for (const x of bl.slice(a1, a2 + 1)) store[x.code] = { done: true, date: d, note: store[x.code]?.note || '' };
        changed(); toast(`Đã ghi ${a2 - a1 + 1} block ${k === 'lining' ? 'BT vỏ hầm' : 'lớp phòng nước'} ngày ${fmtDate(d)}`); break;
      }
      case 'tAdd': {
        if (!guard()) break;
        const k = a.dataset.k || $('#tK')?.value, d = $('#tD').value, f = parseKm($('#tFrom').value); let t2 = parseKm($('#tTo').value); const len = +$('#tLen').value;
        if (t2 == null && len > 0 && f != null) t2 = f + len;
        if (!d || f == null || t2 == null || Math.abs(t2 - f) < 0.01) { toast('Nhập ngày, từ lý trình và đến lý trình (hoặc chiều dài)', 4000); break; }
        if (Math.min(f, t2) < CF.ch0 - 0.5 || Math.max(f, t2) > CF.ch1 + 0.5) { toast(`Lý trình phải nằm trong ${CF.km}`, 4500); break; }
        const BR = S.bridges[S.active], lane = $('#tLane')?.value || ''; TF.lane = lane;
        if (!ctrRangeOK(Math.min(f, t2), Math.max(f, t2), lane)) break; (BR[k] ||= {})[uid()] = { date: d, from: +Math.min(f, t2).toFixed(2), to: +Math.max(f, t2).toFixed(2), note: $('#tNote').value.trim(), done: true, ...(lane ? { lane } : {}) };
        TF.k = k; TF.at = null; changed(); toast(`Đã thêm ${NM(k)} ${fmtM(Math.abs(t2 - f), 2)} m ngày ${fmtDate(d)}`); break;
      }
      case 'tube': useBridge(a.dataset.v); break;
      case 'scrollBr': $('#brSec')?.scrollIntoView({ behavior: 'smooth' }); break;
      case 'rAddAt': TF.sub = a.dataset.k; TF.at = +a.dataset.v; setTab('tinput'); break;
      case 'routeOpen': { const id = a.dataset.id; if (id === 'route') { setTab('route'); break; } useBridge(id); setTab(KIND() === 'bridge' ? 'model' : 't3d'); break; }
      case 'routeGo': RV?.fit(RW.view, +a.dataset.v, +a.dataset.s || 0); break;
      case 'pnApply': if (!isAdmin() && ONLINE) { toast('Chỉ quản trị được sửa cài đặt.'); break; } if (confirm(`Đổi tên toàn bộ cọc của ${CF.name} theo ${PN.mode === 'per' ? 'cách 2 (đánh lại từ 1 theo từng mố/trụ)' : 'cách 1 (tịnh tiến liên tục)'}?\n${pileSchemePreview(CF)}\n\nTiến độ, siêu âm, PDA, khoan mùn đã nhập sẽ chuyển theo tên mới.`)) renameAllPiles(S.active, pileSchemeFmts(CF)); break;
      case 'rSide': RW.side = !RW.side; try { localStorage.setItem('rSide', RW.side ? 'on' : 'off'); } catch { } renderRoute(); break;
      case 'rLeg': RW.leg = !RW.leg; renderRouteLegend(routeData()); break;
      case 'tDel': if (guard() && confirm('Xóa ngày thi công này?')) { delete S.bridges[S.active][a.dataset.k][a.dataset.id]; changed(); } break;
      case 'csv': doExport('csv'); break;
      case 'backup': backup(); break;
      case 'tplCur': if (TUNP()) { download(`mau-du-an-ham-${new Date().toISOString().slice(0, 10)}.xlsx`, tunnelTemplateXLSX(S, BRIDGE_IDS, PROJ_FIELDS), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'); break; } download(`mau-du-an-${new Date().toISOString().slice(0, 10)}.xlsx`, templateXLSX(S, BRIDGE_IDS), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'); break;
      case 'tplBlank': download('mau-du-an-trong.xlsx', templateXLSX(S, [], true), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'); break;
      case 'tplImport': if (!isAdmin()) { toast('Chỉ quản trị được nhập dự án.'); break; } IMPORT_MODE = 'update'; $('#fileTpl').click(); break;
      case 'tplNew': if (!isAdmin()) { toast('Chỉ quản trị được tạo dự án.'); break; } IMPORT_MODE = 'new'; $('#fileTpl').click(); break;
      case 'projOpen': switchProject(a.dataset.id); break;
      case 'projUp': case 'projDown': { const L = regList(), i = L.findIndex(x => x.id === a.dataset.id), j = i + (act === 'projUp' ? -1 : 1); if (j < 0 || j >= L.length) break; [L[i], L[j]] = [L[j], L[i]]; L.forEach((x, k) => REG[x.id].order = k); saveRegistry().then(() => { fillProjSel(); renderSettings(); }); break; }
      case 'projDel': deleteProject(a.dataset.id); break;
      case 'logoPick': $('#fileLogo').click(); break;
      case 'logoReset': S.project.logo = ''; applyBranding(); persist(); renderSettings(); break;
      case 'restore': if (ONLINE && !isAdmin()) { toast('Chỉ quản trị được thực hiện thao tác này.'); break; } $('#fileRestore').click(); break;
      case 'print': window.print(); break;
      case 'dyMode': DY.mode = a.dataset.k; if (DY.mode === 'all') DY.to = DY.from; renderDaily(); break;
      case 'dyQuick': { const t = todayISO(), k = +a.dataset.k; DY.mode = 'due'; DY.from = k === 1 ? addDays(t, 1) : t; DY.to = k === 7 ? addDays(t, 6) : DY.from; renderDaily(); break; }
      case 'dyXlsx': dailyXlsx(); break;
      case 'dyPrint': document.body.classList.add('print-daily'); window.print(); setTimeout(() => document.body.classList.remove('print-daily'), 500); break;
      case 'rpPer': setPeriod(a.dataset.k, a.dataset.k === 'custom' ? D : (RP.to && RP.to < D ? RP.to : D)); break;
      case 'rpPrev': setPeriod(RP.period, addDays(RP.from, -1)); break;
      case 'rpNext': setPeriod(RP.period, addDays(RP.to, 1)); break;
      case 'ovWarn': $('#ovWarn')?.scrollIntoView({ behavior: 'smooth', block: 'center' }); break;
      case 'snap': reportImg = viewer.snapshot(); renderReport(); break;
      case 'invAll': $$('.invBr').forEach(x => x.checked = a.dataset.v === '1'); break;
      case 'invMail': inviteMail(); break;
      case 'invite': {
        const em = ($('#invEmail').value || '').trim().toLowerCase();
        if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(em)) { toast('Email không hợp lệ'); break; }
        const role = $('#invRole').value, picked = role === 'editor' ? withTwins($$('.invBr:checked').map(x => x.value)) : [];
        if (role === 'editor' && !picked.length) { toast(`Hãy tích ít nhất 1 ${INV_KIND()} cho người nhập liệu`); break; }
        // giữ quyền ở các dự án khác nếu email đã được mời trước đó
        const old = INVITES.find(v => v.id === em), bridges = role === 'editor' ? [...(old?.bridges || []).filter(k => !OWN(k, INV.pid)), ...picked] : [];
        CLOUD.set('invites/' + em, { role, bridges, name: $('#invName').value.trim(), invitedBy: ME.email, at: new Date().toISOString() })
          .then(() => { toast('Đã mời ' + em + ' – bấm "Gửi email mời" để gửi link cho họ', 5000); INV.last = em; const u = USERS.find(x => (x.email || '').toLowerCase() === em); if (u && u.role === 'pending') userUpdate(u.id, { role, bridges }); })
          .catch(e => toast('Không mời được: ' + (AUTH_ERR[e.code] || e.message)));
        break;
      }
      case 'uninvite': if (confirm('Xóa lời mời ' + a.dataset.id + '? (không ảnh hưởng tài khoản đã đăng nhập)')) CLOUD.del('invites/' + a.dataset.id).catch(e => toast(AUTH_ERR[e.code] || e.message)); break;
      case 'qr': showQR(); break;
      case 'copyLink': navigator.clipboard?.writeText(appLink()).then(() => toast('Đã sao chép link'), () => toast(appLink())); break;
      case 'printQR': { const w = window.open('', '_blank'); if (!w) { toast('Trình duyệt chặn cửa sổ in'); break; } w.document.write(`<html><head><meta charset="utf-8"><title>Mã QR – Quản lý tiến độ</title></head><body style="font-family:Arial;text-align:center;padding:40px"><img src="${$('#hdrLogo').src}" style="height:90px"><h2>QUẢN LÝ TIẾN ĐỘ – ${esc((S.project.shortName || S.project.projectName).toUpperCase())}</h2><div style="width:340px;margin:20px auto">${$('.qr').innerHTML}</div><p style="font-size:20px">Quét mã → <b>Đăng nhập bằng Google</b> → nhập tiến độ</p><p>${esc(appLink())}</p><p style="color:#666">LAS-XD 58.042 · Công ty CP TVXD Hoàng Long</p></body></html>`); w.document.close(); printLater(w); break; }
      case 'logout': if (confirm('Đăng xuất khỏi tài khoản này?')) CLOUD.signOut().then(() => location.reload()); break;
      case 'fbSave': try { const c = parseConfigSnippet($('#fbCfg').value); localStorage.setItem('cau-fb-config', JSON.stringify(c)); toast('Đã lưu cấu hình – đang kết nối…'); setTimeout(() => location.reload(), 600); } catch (e) { alert(e.message); } break;
      case 'fbFile': { let c = null; try { c = ONLINE ? (window.CAU_FIREBASE_CONFIG?.apiKey ? window.CAU_FIREBASE_CONFIG : JSON.parse(localStorage.getItem('cau-fb-config'))) : parseConfigSnippet($('#fbCfg').value); } catch (e) { alert(e.message); break; }
        if (!c) { alert('Chưa có cấu hình.'); break; }
        download('cau-config.js', `// Cấu hình máy chủ Firebase cho ứng dụng theo dõi tiến độ 9 cầu – đặt cùng thư mục với index.html\nwindow.CAU_FIREBASE_CONFIG = ${JSON.stringify(c, null, 2)};\n`, 'text/javascript'); break; }
      case 'fbClear': if (confirm('Ngắt kết nối máy chủ trên trình duyệt này (quay về chế độ máy đơn)?')) { localStorage.removeItem('cau-fb-config'); location.reload(); } break;
      case 'openBridge': useBridge(a.dataset.id, false); setTab(LIN() ? 'tover' : 'overview'); break;
      case 'scrollWarn': $('#warnCard')?.scrollIntoView({ behavior: 'smooth' }); break;
      case 'testAdd': if (!guard(testFilter || S.active)) break; S.tests.push({ id: uid(), bridge: testFilter || S.active, loc: '', dia: 'D1,2m', count: 1, noiLuc: '', taiTrongTN: '', sucChiuTai: '', method: 'PDA', pileCode: '', testDate: '', unitOrg: '', result: '', docStatus: DOC_STATUS[0], note: '' }); persist(); renderTests(); break;
      case 'testDel': if (!guard(S.tests.find(t => t.id === a.dataset.id)?.bridge)) break; if (confirm('Xóa dòng thí nghiệm này?')) { S.tests = S.tests.filter(t => t.id !== a.dataset.id); persist(); renderTests(); } break;
      case 'xlPaste': xlDialog(); break;
      case 'rpXlsx': reportXLSX(); break;
      case 'gGo': gGo(a.dataset.id, a.dataset.code, a.dataset.k); break;
      case 'notifyAsk': if (!window.Notification) { toast('Trình duyệt này không hỗ trợ thông báo.'); break; } Notification.requestPermission().then(r => { toast(r === 'granted' ? 'Đã bật thông báo trên máy này' : 'Chưa được cho phép thông báo'); renderSettings(); }); break;
      case 'mpXlsx': multiXLSX(); break;
      case 'rpSnap3d': snap3D(); break;
      case 'rpNo3d': RP.img3d = ''; renderReport(); break;
      case 'rpMulti': RP.mode = RP.mode === 'multi' ? '' : 'multi'; if (RP.mode === 'multi') MP.data = null; renderReport(); break;
      case 'mpReload': MP.data = null; renderReport(); break;
      case 'routeInput': { const id = a.dataset.id; useBridge(id); if (KIND() === 'bridge') setTab('table'); else { if (a.dataset.v) { TF.at = +a.dataset.v; TF.lane = a.dataset.lane || ''; } setTab('tinput'); } break; }
      case 'cwAddCtr': { if (ONLINE && !isAdmin()) break; const k = ($('#cwNewK').value || '').trim().toUpperCase().replace(/[^A-Z0-9_]/g, ''); if (!k || CW.list[k]) { toast(k ? 'Mã đã có.' : 'Nhập mã nhà thầu mới.'); break; } CW.list[k] = { n: k, full: k, c: '#' + Math.floor(Math.random() * 0xffffff).toString(16).padStart(6, '0') }; renderSettings(); break; }
      case 'cwDelCtr': { const k = a.dataset.k, used = CW.road.some(r => r.list.includes(k)) || [CW.bridge, CW.tunnel, CW.hc].some(m => Object.values(m).some(l => l.includes(k))); if (used && !confirm(`${k} đang được giao phân đoạn / công trình – xóa và bỏ khỏi các phân đoạn đó?`)) break; delete CW.list[k]; for (const r of CW.road) r.list = r.list.filter(x => x !== k); for (const m of [CW.bridge, CW.tunnel, CW.hc]) for (const id of Object.keys(m)) { m[id] = m[id].filter(x => x !== k); if (!m[id].length) delete m[id]; } for (const c of Object.values(CW.list)) if (c.partner === k) delete c.partner; renderSettings(); break; }
      case 'cwAddSeg': { const last = CW.road[CW.road.length - 1]; CW.road.push({ from: last ? last.to : ROUTE_CH0, to: last ? last.to + 1000 : ROUTE_CH0 + 1000, list: [], tvgs: '', code: '', lane: '' }); renderSettings(); break; }
      case 'cwDelSeg': CW.road.splice(+a.dataset.i, 1); renderSettings(); break;
      case 'cwSave': if (ONLINE && !isAdmin()) break; cwSave(); break;
      case 'cwUndo': CW = null; renderSettings(); break;
      case 'cwReset': if (ONLINE && !isAdmin()) break; if (confirm('Khôi phục danh mục và phân đoạn nhà thầu về phân khai mặc định gói XL02? (Kế hoạch ngày bắt đầu / hoàn thành giữ nguyên)')) { delete S.project.ctrCat; S.project.ctrCat = ''; CW = null; changed(); renderSettings(); } break;
      case 'tview': T.view = a.dataset.k; try { localStorage.setItem('tView', T.view); } catch (e) { } renderTable(); break;
      case 'gcell': gridCell(a); break;
      case 'hist': showHistory(a.dataset.code); break;
      case 'sg': SG.k = a.dataset.k; try { localStorage.setItem('sgGrp', SG.k); } catch (e) { } renderSettings(); break;
      case 'resetRules': if (ONLINE && !isAdmin()) break; for (const k of ['saOn', 'pdaOn', 'kmOn', 'kdOn', 'seqOn', 'ctrOn']) delete S.project.rules[k]; changed(); renderSettings(); break;
      case 'reset3d': if (ONLINE && !isAdmin()) break; S.project.view3d = { ...V3D_DEF }; apply3D(); persist(); renderSettings(); break;
      case 'resetWeights': if (ONLINE && !isAdmin()) break; if (confirm('Đưa trọng số tính % về mặc định?')) { S.weights = { ...DEFAULT_WEIGHTS }; changed(); renderSettings(); } break;
      case 'cpCfg': if (ONLINE && !isAdmin()) break; copyConfig(); break;
      case 'backupAll': if (ONLINE && !isAdmin()) break; backupAll(); break;
      case 'resetColors': if (ONLINE && !isAdmin()) { toast('Chỉ quản trị được thực hiện thao tác này.'); break; } S.project.colors = defaultProject().colors; viewer.setColors(S.project.colors); changed(); break;
      case 'loadSample': if (ONLINE && !isAdmin()) { toast('Chỉ quản trị được thực hiện thao tác này.'); break; } if (confirm('Thay dữ liệu tiến độ của Cầu Gròi 1, Sông Ba, Cửa Tây 1 bằng dữ liệu mẫu?')) { const smp = sampleData(defaultBridges()); for (const id of ['GR1', 'SB', 'CT1']) for (const kd of ['prog', 'cast', 'sa', 'pda', 'km']) S.bridges[id][kd] = smp[id][kd]; useBridge(S.active); persist(); } break;
      case 'clearProg': if (ONLINE && !isAdmin()) { toast('Chỉ quản trị được thực hiện thao tác này.'); break; } if (confirm(`Xóa TOÀN BỘ dữ liệu thi công của ${CF.name}? Nên sao lưu JSON trước.`)) { for (const kd of ['prog', 'cast', 'sa', 'pda', 'km']) S.bridges[S.active][kd] = {}; useBridge(S.active); persist(); } break;
      case 'resetBridge': if (ONLINE && !isAdmin()) { toast('Chỉ quản trị được thực hiện thao tác này.'); break; } if (confirm(`Khôi phục cấu hình ${CF.name} (kích thước, nhịp, số dầm) theo bảng tổng hợp? Dữ liệu thi công giữ nguyên.`)) { const spec = defaultBridges()[S.active].config; spec.khoanMun = CF.khoanMun; S.bridges[S.active].config = spec; compCache.delete(S.active); useBridge(S.active); persist(); } break;
    }
  });
  document.addEventListener('input', e => {
    const t = e.target;
    if (PT && (staffInput(t) || equipInput(t) || tasksInput(t) || samplesInput(t) || paymentsInput(t))) return;
    if (t.id === 'fQ') { T.q = t.value; renderTable(); }
    if (t.id === 'tQ') { TF.q = t.value; renderTInput(); const q = $('#tQ'); q.focus(); q.setSelectionRange(q.value.length, q.value.length); }
    if (t.id === 'tPos') { TW.at = +t.value; $('#tPosT').textContent = fmtKm(TW.at, 0); clearTimeout(TW.tm); TW.tm = setTimeout(() => TV.setRange(TW.at - TW.len / 2, TW.at + TW.len / 2), 60); }
    if (t.dataset.t) { const x = S.tests.find(z => z.id === t.dataset.t); if (x && guard(x.bridge)) { x[t.dataset.k] = t.value; persist(); } }
  });
  document.addEventListener('change', e => {
    const t = e.target;
    if (PT && (staffChange(t) || equipChange(t) || tasksChange(t) || samplesChange(t) || paymentsChange(t))) return;
    if (t.classList.contains('cat3d')) { const v = t.value; if (v === 'route') setTab('route'); else { useBridge(v); setTab(KIND() === 'bridge' ? 'model' : 't3d'); } return; }
    if (t.dataset.rlayer) { RV?.setLayer(t.dataset.rlayer, t.checked); return; }
    if (t.id === 'rViewSel') { RW.view = t.value; RV?.fit(RW.view); return; }
    if (t.dataset.ctrp) { if (!isAdmin()) { toast('Chỉ quản trị được nhập kế hoạch nhà thầu.'); return; } ((S.project.contractors ||= {})[t.dataset.ctrp] ||= {})[t.dataset.k] = t.value; changed(); return; }
    if (t.id === 'rCtrMode' || t.id === 'rCtrF') { RW[t.id === 'rCtrMode' ? 'cm' : 'cf'] = t.value; if (RV) { RV.ctrMode = RW.cm; RV.ctrFilter = RW.cf; RV.update(); } return; }
    if (t.id === 'rBaseSel') { RW.base = t.value; try { localStorage.setItem('rBase', RW.base); } catch { } RV?.setBase(RW.base); return; }
    if (t.id === 'rExcl') {
      if (ONLINE && !isAdmin()) return;
      const out = [], bad = [];
      for (const ln of t.value.split(/\n/).map(x => x.trim()).filter(Boolean)) {
        const m = ln.match(/^((?:km)?\s*\d+\s*\+\s*\d+(?:[.,]\d+)?)\s*[-–]\s*((?:km)?\s*\d+\s*\+\s*\d+(?:[.,]\d+)?)\s*(.*)$/i);
        const a = m && parseKm(m[1].replace(/\s/g, '')), b = m && parseKm(m[2].replace(/\s/g, ''));
        if (a == null || b == null || b <= a) { bad.push(ln); continue; }
        const old = (CF.excl || []).find(x => Math.abs(x.from - a) < 0.01);
        out.push({ ...(old || {}), from: a, to: b, name: m[3].trim() || 'Công trình', kind: /hầm/i.test(m[3]) ? 'tunnel' : 'bridge' });
      }
      if (bad.length) { toast('Dòng không đọc được: ' + bad.join(' | '), 6000); return; }
      CF.excl = out.sort((x, y) => x.from - y.from); tunnelBuild(); changed(); toast(`Đã cập nhật ${out.length} đoạn không tính khối lượng`); return;
    }
    if (t.id === 'akBlockL') {
      if (ONLINE && !isAdmin()) return;
      const Lb = +t.value; if (!(Lb >= 4 && Lb <= 30)) { toast('Chiều dài block 4 – 30 m'); return; }
      const n = Math.max(1, Math.round((CF.ch1 - CF.ch0 - preLen(CF)) / Lb)), L = +((CF.ch1 - CF.ch0 - preLen(CF)) / n).toFixed(4);
      if (!confirm(`Chia lại ${n} block × ${L.toFixed(2)} m? (tiến độ giữ theo mã B1…B${n})`)) { render(); return; }
      for (const id of TUBES(S.active)) { const c = S.bridges[id].config; c.blocks = Array.from({ length: n }, (_, i) => ({ name: 'Block ' + (i + 1), code: 'B' + (i + 1), L, t: c.blocks[i]?.t || 30 })); c.blocksNote = `Chia đều ${n} block × ${L.toFixed(2)} m (chưa có bảng block thiết kế)`; }
      tunnelBuild(); changed(); return;
    }
    if (t.dataset.tb) { setTEntry(t.dataset.tb, t.dataset.code, t.value); return; }
    if (t.dataset.tst) { const BR = S.bridges[S.active], k = t.dataset.tst, store = k === 'lining' ? BR.prog : (BR.wp || {}); setTEntry(k, t.dataset.code, t.value === '1' ? (store[t.dataset.code]?.date || D) : ''); return; }
    if (t.id === 'tSegSel') { TF.seg = +t.value; renderTInput(); return; }
    if (t.id === 'invProj') { INV.pid = t.value; INV.email = $('#invEmail').value; INV.name = $('#invName').value; INV.role = $('#invRole').value; renderSettings(); return; }
    if (t.dataset.tseg) {
      if (!guard()) { render(); return; }
      const e = S.bridges[S.active][t.dataset.k]?.[t.dataset.tseg]; if (!e) return;
      const f = t.dataset.f;
      if (ctrRange() && !ctrRangeOK(Math.min(e.from, e.to), Math.max(e.from, e.to), e.lane || '')) { render(); return; }
      if (f === 'date') { if (!t.value) { render(); return; } e.date = t.value; }
      else if (f === 'note') e.note = t.value.trim();
      else if (f === 'lane') { if (t.value) e.lane = t.value; else delete e.lane; }
      else { const v = parseKm(t.value); if (v == null || v < CF.ch0 - 0.5 || v > CF.ch1 + 0.5) { toast(`Lý trình không hợp lệ (trong ${CF.km})`, 4000); render(); return; } const lo = Math.min(e.from, e.to), hi = Math.max(e.from, e.to); if (f === 'from') { e.from = v; e.to = hi; } else { e.from = lo; e.to = v; } if (e.to < e.from) [e.from, e.to] = [e.to, e.from]; }
      changed(); return;
    }
    if (t.dataset.tlayer) { TV.setLayer(t.dataset.tlayer, t.checked); return; }
    if (t.id === 'tCut') { TV.setCut(t.checked); return; }
    if (t.id === 'tViewSel') { TW.view = t.value; if (TW.view === 'section') TV.setCutMode('none'); else if (TV.cutMode === 'none' && (TW.view === 'iso' || TW.view === 'portal' || TW.view === 'gate')) TV.setCutMode('work'); TV.fit(TW.view); renderT3D(); return; }
    if (t.id === 'tCutSel') { TV.setCutMode(t.value); return; }
    if (t.id === 'tBlockSel') { TSEL = t.value || null; TV.update(TST, TSEL); renderT3DSide(); return; }
    if (t.id === 'tSt') { TF.st = t.value; renderTInput(); return; }
    if (t.id === 'tK') { TF.k = t.value; renderTInput(); return; }
    if (t.dataset.tcfg) { if (!isAdmin() && ONLINE) return; CF[t.dataset.tcfg] = t.value.trim() || CF[t.dataset.tcfg]; fillBridgeSel(); changed(); return; }
    // ghi nhận thi công (bảng, bảng bên mô hình, hộp thoại)
    if (t.dataset.kind && t.dataset.code) {
      if (!guard()) { render(); refreshDialog(); return; }
      const f = t.dataset.f;
      const patch = f === 'done' ? (t.value === '2' ? { done: true, res: 'kd' } : t.value === '1' ? { done: true, res: '' } : { done: false }) : f === 'date' ? (t.value ? { date: t.value } : { done: false }) : { note: t.value };
      setEntry(t.dataset.kind, t.dataset.code, patch);
      afterEdit(); logicToast([t.dataset.code]); return;
    }
    if (t.dataset.sel) { if (t.checked) T.sel.add(t.dataset.sel); else T.sel.delete(t.dataset.sel); renderTable(); return; }
    if (t.id === 'bulkDate') { T.bulkDate = t.value; return; }
    if (t.id === 'fLoc') { T.loc = t.value; renderTable(); return; }
    if (t.id === 'fSt') { T.st = t.value; renderTable(); return; }
    if (t.id === 'rpFrom' || t.id === 'rpTo') { RP[t.id === 'rpFrom' ? 'from' : 'to'] = t.value; renderReport(); return; }
    if (t.id === 'gSearch') return;
    if (t.id === 'rpCharts') { RP.charts = t.checked; renderReport(); return; }
    if (t.dataset.mpsel) { MP.sel[t.checked ? 'add' : 'delete'](t.dataset.mpsel); renderReport(); return; }
    if (t.id === 'rpMode') { RP.mode = t.value; const want = RP.mode.startsWith('x:') ? RP.mode.slice(2) : RP.mode === 'one' && !BRIDGE_IDS.includes(S.active) ? LASTB || BRIDGE_IDS[0] : null; if (want && want !== S.active) useBridge(want); else renderReport(); return; }
    if (t.id === 'rpBridge') { useBridge(t.value); return; }
    if (t.dataset.t && t.tagName === 'SELECT') { const x = S.tests.find(z => z.id === t.dataset.t); if (x && guard(x.bridge)) { x[t.dataset.k] = t.value; persist(); } return; }
    if (t.dataset.uptn) { userUpdate(t.dataset.uptn, { ptn: t.value || null }); return; }
    if (t.dataset.urole) { const u = USERS.find(z => z.id === t.dataset.urole); userUpdate(t.dataset.urole, { role: t.value, bridges: t.value === 'editor' ? (u?.bridges || []) : [] }); return; }
    if (t.dataset.uprojall) { const uid = t.dataset.uprojall; userUpdate(uid, { projects: t.checked ? null : regList().map(p => p.id) }); return; }
    if (t.dataset.uproj) { const uid = t.dataset.uproj, ids = $$(`input[data-uproj="${uid}"]:checked`).map(x => x.value); if (!ids.length) { toast('Cần chọn ít nhất 1 dự án.'); renderSettings(); return; } userUpdate(uid, { projects: ids }); return; }
    if (t.dataset.uctr) { const uid = t.dataset.uctr, u = USERS.find(x => x.id === uid), k = t.value, add = k ? ctrKeys(k) : [];
      userUpdate(uid, { ctr: k, bridges: [...new Set([...(u?.bridges || []), ...add])] }); if (k) toast(`Đã giao ${add.length} hạng mục của ${CTR[k].n || k}: ${add.map(x => S.bridges[unKey(x)]?.config.name || x).join(', ')}`, 5000); return; }
    if (t.dataset.ubr) { const uid = t.dataset.ubr; const ids = withTwins($$(`input[data-ubr="${uid}"]:checked`).map(x => x.value)); const u = USERS.find(x => x.id === uid); userUpdate(uid, { bridges: [...(u?.bridges || []).filter(k => !OWN(k)), ...ids] }); return; }
    if (t.id === 'logFilter') { logFilter = t.value; renderLogs(); return; }
    if (t.id === 'testFilter') { testFilter = t.value; renderTests(); return; }
    if (t.id === 'dyFrom' || t.id === 'dyTo') { if (!t.value) return; DY[t.id === 'dyFrom' ? 'from' : 'to'] = t.value; if (DY.to < DY.from || DY.mode === 'all') { if (t.id === 'dyFrom') DY.to = DY.from; else DY.from = DY.to; } renderDaily(); return; }
    if (t.id === 'dyBridge') { DY.bridge = t.value; renderDaily(); return; }
    if (t.id === 'projSel') { if (t.value === '__new') { t.value = PID; newProjectDialog(); } else if (t.value !== PID) switchProject(t.value); return; }
    if ((t.closest && t.closest('#tab-settings')) && !isAdmin()) { toast('Chỉ quản trị được sửa cài đặt.'); renderSettings(); return; }
    if (t.dataset.km) { S.bridges[t.dataset.km].config.khoanMun[t.dataset.k] = t.dataset.k === 'done' || t.dataset.k === 'total' ? Math.max(0, Math.round(+t.value || 0)) : t.value; changed(); return; }
    if (t.dataset.pj) { const v = t.value.trim(); if (t.dataset.pj === 'projectName' && !v) return; S.project[t.dataset.pj] = v; applyBranding(); persist(); return; }
    if (t.dataset.rule) { const v = Math.round(+t.value); if (!(v > 0)) return; (S.project.rules ||= {})[t.dataset.rule] = v; changed(); return; }
    if (t.dataset.cw) { const v = t.type === 'checkbox' ? t.checked : t.dataset.kmv ? parseKm(t.value) : t.value; if (t.dataset.kmv && v == null) { toast('Lý trình không hợp lệ'); return; } cwSet(t.dataset.cw, v); clearTimeout(cwT); cwT = setTimeout(() => { const card = $('.ctr-cat'); if (!card?.isConnected) return; const w = document.createElement('div'); w.innerHTML = ctrCatCardHTML(); const n = w.firstElementChild; n.dataset.sg = 'proj'; card.replaceWith(n); }, 0); return; }
    if (t.dataset.ruleon) { (S.project.rules ||= {})[t.dataset.ruleon] = t.checked; changed(); return; }
    if (t.dataset.v3d) { S.project.view3d = { ...V3(), [t.dataset.v3d]: t.type === 'range' ? +t.value : t.value }; if (t.type === 'range') { const b = $('#v3' + t.dataset.v3d); if (b) b.textContent = '×' + (+t.value).toFixed(2); } if (t.dataset.v3d === 'base' && RV) { let own = ''; try { own = localStorage.getItem('rBase') || ''; } catch (e) { } if (!own) { RW.base = t.value; RV.setBase(t.value); } } if (t.dataset.v3d === 'labels' && RV) RV.setLayer('labels', t.value !== 'off'); apply3D(); persist(); return; }
    if (t.dataset.pfmt != null) { renamePiles(S.active, +t.dataset.pfmt, t.value); return; }
    if (t.dataset.pn) { PN[t.dataset.pn] = t.value; const el = $('#pnPrev'); if (el) el.textContent = 'Xem trước: ' + pileSchemePreview(CF); return; }
    if (t.dataset.pdapile) {
      const sid = t.dataset.pdapile; let tr = S.tests.find(x => x.bridge === S.active && (x.loc === sid || (x.loc || '').replace(/-(T|P)$/, '') === sid));
      if (!tr) { S.tests.push(...pileTestsFor([{ ...CF, pda: [sid] }])); tr = S.tests[S.tests.length - 1]; }
      tr.pileCode = t.value; changed(); renderSettings(); toast(t.value ? `Cọc thử PDA ${sid}: ${t.value}` : `Cọc thử PDA ${sid}: tự động (cọc thi công đầu tiên)`); return;
    }
    if (t.dataset.pdasup) {
      const sid = t.dataset.pdasup, C0 = CF; C0.pda = (C0.pda || []).filter(x => x !== sid && x.replace(/-(T|P)$/, '') !== sid);
      if (t.checked) { C0.pda.push(sid); if (!S.tests.some(x => x.bridge === S.active && (x.loc === sid || x.loc.replace(/-(T|P)$/, '') === sid))) S.tests.push(...pileTestsFor([{ ...C0, pda: [sid] }])); }
      else S.tests = S.tests.filter(x => !(x.bridge === S.active && (x.loc === sid || x.loc.replace(/-(T|P)$/, '') === sid) && !x.testDate && !x.pileCode));
      changed(); return;
    }
    const C = CF;
    if (t.id === 'setName') { S.project.projectName = t.value.trim() || S.project.projectName; changed(); }
    else if (t.dataset.color) { S.project.colors[t.dataset.color] = t.value; viewer.setColors(S.project.colors); changed(); }
    else if (t.dataset.w) { S.weights[t.dataset.w] = Math.max(0, +t.value || 0); changed(); }
    else if (t.dataset.g) { const v = num(t.value); if (v == null) return; S.project.global[t.dataset.g] = v; compCache.clear(); changed(true); }
    else if (t.dataset.cf) {
      const k = t.dataset.cf;
      if (k === 'lineWidth') { const v = num(t.value); if (v == null || v <= 0) return; C.lineWidth = v; C.widthSrc = 'nguoidung'; }
      else C[k] = t.value;
      fillBridgeSel(); $('#bridgeSel').value = S.active; changed(true);
    }
    else if (t.dataset.gside != null) { const v = num(t.value); if (v == null || v < 1) return; C.girders[t.dataset.gside] = Math.round(v); C.girdersSrc = 'nguoidung'; changed(true); }
    else if (t.dataset.s != null) {
      const s = C.supports[+t.dataset.s], k = t.dataset.k, v = num(t.value); if (v == null) return;
      if (k === 'segs' && !(v >= 1 && v <= 12)) { toast('Số đốt thân từ 1 đến 12.'); renderSettings(); return; }
      s[k] = k === 'segs' ? Math.round(v) : v; if (s.src[k] !== undefined || k !== 'saSec') s.src[k] = 'nguoidung'; if (k === 'segs') compCache.clear(); changed(k !== 'saSec'); if (k === 'segs') renderSettings();
    }
    else if (t.dataset.sp != null) { const v = num(t.value); if (v == null || v <= 0) return; C.spans[+t.dataset.sp].L = v; C.spans[+t.dataset.sp].src = 'nguoidung'; changed(true); }
  });
}

// ================================================================ TRỰC TUYẾN (đăng nhập, đồng bộ, phân quyền)
const KINDS = ['prog', 'cast', 'sa', 'pda', 'km', 'wp', 'ctb', 'btmd', 'exc', 'shot', 'hco', 'k90', 'k95', 'k98', 'cpdd', 'btn'];
// ---- nhiều dự án: dự án "main" dùng đường dẫn gốc (tương thích bản cũ), dự án khác nằm trong projects/{pid}/…
let PID = 'main', REG = null;            // REG = { pid: { name, order, createdAt } }
const P = {
  proj: (pid = PID) => pid === 'main' ? 'project/main' : 'projects/' + pid,
  br: (id, pid = PID) => (pid === 'main' ? '' : `projects/${pid}/`) + 'bridges/' + id,
  pg: (id, pid = PID) => (pid === 'main' ? '' : `projects/${pid}/`) + 'progress/' + id,
  logs: (pid = PID) => (pid === 'main' ? '' : `projects/${pid}/`) + 'logs',
};
const BKEY = (id, pid = PID) => pid === 'main' ? id : pid + ':' + id;        // mã cầu trong quyền người dùng
const OWN = (k, pid = PID) => pid === 'main' ? !k.includes(':') : k.startsWith(pid + ':');
const unKey = k => k.includes(':') ? k.split(':').slice(1).join(':') : k;
const regList = () => Object.entries(REG || {}).map(([id, v]) => ({ id, ...v })).sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || (a.createdAt || '').localeCompare(b.createdAt || ''));
function switchProject(pid) { try { localStorage.setItem('cau-proj', pid); } catch (e) { } location.reload(); }
let SETUP_DONE = {};
async function saveRegistry() {
  if (ONLINE) return CLOUD.set('meta/registry', clone({ projects: REG, setupDone: SETUP_DONE }));
  try { localStorage.setItem('cau-projects', JSON.stringify(REG)); localStorage.setItem('cau-setup-done', JSON.stringify(SETUP_DONE)); } catch (e) { }
}
// TỰ ĐỘNG TẠO DỰ ÁN: setup/manifest.json (đưa lên cùng trang web) liệt kê các dự án dựng sẵn.
// Quản trị mở ứng dụng → dự án chưa có thì tự tạo 1 lần (đã tạo hoặc đã xóa thì không tạo lại).
let setupRunning = false;
// nâng cấp cấu hình ống hầm (giữ số liệu tiến độ): thay config, ghi các đoạn đã TC, bỏ mã cũ trong it.upgrade.drop
// bổ sung Hầm An Khê + đường tuyến chính (gói XL-02) vào dự án QN-PLK – giữ nguyên 9 cầu và số liệu
async function addQnplkExtras(it) {
  if (it.pid !== PID || TUNP()) return false;                 // chỉ chạy khi đang mở đúng dự án cầu
  const ex = qnplkExtras(BRIDGE_IDS.map(id => S.bridges[id].config)), add = Object.keys(ex).filter(id => !S.bridges[id]);
  if (ONLINE) {
    for (const id of add) {
      await CLOUD.set(P.br(id), clone({ config: encCfg(ex[id].config) }));
      const pp = { tests: {} }; for (const k of KINDS) pp[k] = ex[id][k] || {};
      await CLOUD.set(P.pg(id), clone(pp));
    }
    SETUP_DONE[it.pid + '@v'] = +it.version; await saveRegistry();
    if (add.length) await CLOUD.merge(P.proj(), { extraIds: [...XIDS, ...add] });   // các máy đang mở sẽ tự tải lại
  } else {
    for (const id of add) { S.bridges[id] = ex[id]; for (const k of KINDS) S.bridges[id][k] ||= {}; }
    setXIDS([...XIDS, ...add]); S.project.extraIds = [...XIDS];
    SETUP_DONE[it.pid + '@v'] = +it.version; await saveRegistry();
    persist(); fillBridgeSel(); applyTabsKind();
  }
  toast(it.upgrade.note || 'Đã bổ sung Hầm An Khê và hạng mục đường vào dự án', 8000);
  return true;
}
// Hầm An Khê thành 2 ống (hầm trái = AK giữ nguyên số liệu, hầm phải = AK2), lý trình Km39+800 – Km42+540, mặt cắt theo bản vẽ
async function upgradeAK2(it) {
  if (it.pid !== PID || TUNP() || !S.bridges.AK) return false;
  if (!S.bridges.AK2) {
    const ex = qnplkExtras([]), old = S.bridges.AK.config;
    S.bridges.AK.config = { ...old, ...ex.AK.config, items: old.items?.length ? old.items : ex.AK.config.items };
    S.bridges.AK2 = ex.AK2; for (const k of KINDS) S.bridges.AK2[k] ||= {};
    const rd = S.bridges.ROAD?.config; if (rd) rd.excl = (rd.excl || []).map(x => x.kind === 'tunnel' ? { ...x, from: ex.AK.config.ch0, to: ex.AK.config.ch1 } : x);
    const i = XIDS.indexOf('AK'); setXIDS([...XIDS.slice(0, i + 1), 'AK2', ...XIDS.slice(i + 1)]); S.project.extraIds = [...XIDS];
    fillBridgeSel(); $('#bridgeSel').value = S.active; applyTabsKind();
    if (LIN()) tunnelBuild();
    changed();
  }
  if (S.bridges.AK.config.name !== 'Hầm An Khê') { S.bridges.AK.config.name = 'Hầm An Khê'; if (S.bridges.AK2) S.bridges.AK2.config.name = 'Hầm An Khê – hầm phải'; fillBridgeSel(); $('#bridgeSel').value = PRIM(S.active); changed(); }
  SETUP_DONE[it.pid + '@v'] = +it.version; await saveRegistry();
  toast(it.upgrade.note || 'Đã cập nhật Hầm An Khê thành 2 ống', 8000);
  return true;
}
async function upgradeProject(it) {
  if (it.upgrade.builtin === 'qnplk-xl02') return addQnplkExtras(it);
  if (it.upgrade.builtin === 'qnplk-ak2') return upgradeAK2(it);
  const up = await fetch('setup/' + it.upgrade.file, { cache: 'no-store' }).then(r => r.json());
  const apply = (st) => {
    for (const [id, cfg] of Object.entries(up.configs)) {
      const b = st.bridges[id]; if (!b) continue;
      b.config = cfg; b.wp ||= {};
      for (const k of ['prog', 'wp']) { for (const c of it.upgrade.drop || []) delete b[k][c]; for (const c of up.preDone || []) if (!b[k][c]) b[k][c] = { done: true, date: '', note: 'Đã thi công trước' }; }
    }
    return st;
  };
  if (ONLINE) {
    for (const [id, cfg] of Object.entries(up.configs)) {
      await CLOUD.set(P.br(id, it.pid), clone({ config: encCfg(cfg) }));
      const patch = { prog: {}, wp: {} };
      for (const k of ['prog', 'wp']) { for (const c of it.upgrade.drop || []) patch[k][c] = DELETE; for (const c of up.preDone || []) patch[k][c] = { done: true, date: '', note: 'Đã thi công trước' }; }
      await CLOUD.merge(P.pg(id, it.pid), patch);
    }
  } else {
    if (it.pid === PID) apply(S); else { const r = await loadState(LKEY(it.pid)).catch(() => ({})); if (r.state) await saveState(apply(r.state), LKEY(it.pid)); }
    if (it.pid === PID) persist();
  }
  SETUP_DONE[it.pid + '@v'] = +it.version; await saveRegistry();
  toast(`Đã cập nhật dự án ${REG[it.pid]?.name || it.pid}: ${up.note || 'cấu hình mới'}`, 7000);
  if (it.pid === PID && LIN()) { tunnelBuild(); recompute(); }
}
async function autoSetup() {
  if (setupRunning || (ONLINE && !isAdmin()) || !/^https?:$/.test(location.protocol)) return;
  setupRunning = true;
  try {
    const man = await fetch('setup/manifest.json', { cache: 'no-store' }).then(r => r.ok ? r.json() : null).catch(() => null);
    for (const it of man?.projects || []) {
      // cập nhật cấu hình dự án đã tạo khi có phiên bản mới (vd. lý trình các đoạn đã thi công)
      if (it.pid && (REG?.[it.pid] || it.pid === PID) && it.upgrade && (+SETUP_DONE[it.pid + '@v'] || 1) < +it.version) { await upgradeProject(it); continue; }
      if (it.upgrade?.builtin) continue;
      if (!it.pid || SETUP_DONE[it.pid] || REG?.[it.pid]) continue;
      const st = await fetch('setup/' + it.file, { cache: 'no-store' }).then(r => r.json());
      st.project.bridgeIds = st.project.bridgeIds || Object.keys(st.bridges);
      for (const id of st.project.bridgeIds) for (const k of KINDS) st.bridges[id][k] ||= {};
      if (ONLINE) await writeProjectCloud(it.pid, st); else await saveState(st, LKEY(it.pid));
      REG[it.pid] = { name: st.project.projectName, order: Math.max(0, ...regList().map(x => x.order ?? 0)) + 1, createdAt: new Date().toISOString() };
      SETUP_DONE[it.pid] = new Date().toISOString(); if (it.version) SETUP_DONE[it.pid + '@v'] = +it.version;
      await saveRegistry();
      fillProjSel();
      toast(`Đã tự tạo dự án mới: ${st.project.projectName} – chọn ở ô "Dự án" đầu trang`, 7000);
    }
  } catch (e) { console.warn('autoSetup', e); if (e?.code === 'permission-denied') toast('Chưa tự tạo được dự án mới: máy chủ chưa có quy tắc Firestore cho nhiều dự án – hãy dán file firestore.rules mới (Firestore → Rules → Publish) rồi mở lại ứng dụng.', 10000); }
  setupRunning = false;
}
// ghi toàn bộ 1 dự án lên máy chủ
async function writeProjectCloud(pid, st, oldIds = []) {
  const bids = st.project.bridgeIds, xids = (st.project.extraIds || []).filter(x => st.bridges[x]), ids = [...bids, ...xids];
  for (const id of ids) {
    const b = st.bridges[id];
    await CLOUD.set(P.br(id, pid), clone({ config: encCfg(b.config) }));
    const pp = { tests: Object.fromEntries(st.tests.filter(t => t.bridge === id).map(t => [t.id, t])) };
    for (const k of KINDS) pp[k] = b[k] || {};
    await CLOUD.set(P.pg(id, pid), clone(pp));
  }
  for (const id of oldIds.filter(x => !ids.includes(x))) { await CLOUD.del(P.br(id, pid)).catch(() => {}); await CLOUD.del(P.pg(id, pid)).catch(() => {}); }
  await CLOUD.set(P.proj(pid), clone(projDoc(st.project, st.weights || DEFAULT_WEIGHTS, bids, xids)));
}
const KIND_LABEL = { wp: 'Lớp phòng nước', ctb: 'CTB', btmd: 'BT mặt đường', prog: 'Thi công / lắp dầm', cast: 'Đúc dầm', sa: 'Siêu âm', pda: 'PDA', km: 'Khoan mùn', tests: 'Thí nghiệm cọc' };
const ROLE_LABEL = { admin: 'Quản trị', editor: 'Nhập liệu', viewer: 'Chỉ xem', pending: 'Chờ duyệt' };
let CLOUD = null, ME = null, ONLINE = false, READY = false, BASE = null, BOOTED = false;
let INVITES = [], USERS = [], LOGS = [], logFilter = '', unsubs = [], deferRender = false, logSub = null;
function watchLogs() { if (logSub || !ONLINE) return; logSub = CLOUD.watchCol(P.logs(), l => { LOGS = l; if (tab === 'logs') renderLogs(); }, e => toast('Không đọc được nhật ký: ' + (AUTH_ERR[e.code] || e.message)), { orderBy: 't', limit: 200 }); }
const netState = { pending: new Set(), cache: true };

// Firestore không cho tên trường rỗng → khóa đơn nguyên '' (cầu không chia đơn nguyên) lưu thành '_'
const encCfg = c => ({ ...c, girders: Object.fromEntries(Object.entries(c.girders || {}).map(([k, v]) => [k || '_', v])) });
const decCfg = c => ({ ...c, girders: Object.fromEntries(Object.entries(c.girders || {}).map(([k, v]) => [k === '_' ? '' : k, v])) });
const stableJ = v => JSON.stringify(v, (k, x) => (x && typeof x === 'object' && !Array.isArray(x) ? Object.keys(x).sort().reduce((o, kk) => (o[kk] = x[kk], o), {}) : x));
const clone = v => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));
function canEdit(id) { return !ONLINE || ME?.role === 'admin' || (ME?.role === 'editor' && (ME.bridges || []).includes(BKEY(id))); }
// dự án được xem: users.projects = danh sách pid (thiếu / null = tất cả)
function canSeeProj(pid) { return !ONLINE || ME?.role === 'admin' || !Array.isArray(ME?.projects) || ME.projects.includes(pid); }
function isAdmin() { return !ONLINE || ME?.role === 'admin'; }
function guard(id = S.active) {
  if (canEdit(id)) return true;
  toast(ME?.role === 'viewer' ? 'Tài khoản chỉ xem – không được nhập số liệu.' : `Bạn chưa được giao nhập số liệu cho ${S.bridges[id]?.config.name || 'cầu này'}.`, 3500);
  return false;
}
function applyRO() { document.body.classList.toggle('ro', ONLINE && !canEdit(S.active)); }

// ảnh chụp phần dữ liệu cần đồng bộ
const PKEYS = ['type', 'projectName', 'shortName', 'orgHeader', 'orgReport', 'signers', 'rules', 'logo', 'colors', 'global', 'contractors', 'view3d', 'ctrCat', 'planStart', 'planEnd'];
function projDoc(P = S.project, W = S.weights, ids = BRIDGE_IDS, xids = XIDS) { const o = { weights: W, bridgeIds: [...ids], extraIds: [...xids] }; for (const k of PKEYS) o[k] = P[k] ?? ''; return o; }
function snapshotOf() {
  const out = { project: projDoc(), bridges: {} };
  for (const id of ALLIDS()) {
    const b = S.bridges[id];
    out.bridges[id] = { config: encCfg(b.config), tests: Object.fromEntries(S.tests.filter(t => t.bridge === id).map(t => [t.id, t])) };
    for (const k of KINDS) out.bridges[id][k] = b[k] || {};
  }
  return clone(out);
}
const entryTxt = e => e?.from != null ? `${fmtDate(e.date)} ${fmtKm(e.from, 0)}–${fmtKm(e.to, 0)} (${Math.abs(e.to - e.from).toFixed(1)} m)${e.lane ? (e.lane === 'T' ? ' làn trái' : ' làn phải') : ''}` : (e?.done ? 'Đã' + (e.date ? ' ' + fmtDate(e.date) : '') + (e.res === 'kd' ? ' – KHÔNG ĐẠT' : '') : 'Chưa') + (e?.note ? ` (${e.note})` : '');
// gửi phần thay đổi lên máy chủ (chỉ các mục khác so với bản đã nhận gần nhất)
function syncNow() {
  if (!ONLINE || !READY || !BASE) return;
  const cur = snapshotOf(), logs = [], jobs = [];
  if (isAdmin() && stableJ(cur.project) !== stableJ(BASE.project)) {
    jobs.push(CLOUD.set(P.proj(), cur.project));
    if (REG && REG[PID] && REG[PID].name !== S.project.projectName) { REG[PID].name = S.project.projectName; jobs.push(saveRegistry()); }
  }
  for (const id of ALLIDS()) {
    const c = cur.bridges[id], b = BASE.bridges[id] || {};
    if (isAdmin() && stableJ(c.config) !== stableJ(b.config)) jobs.push(CLOUD.set(P.br(id), { config: c.config }));
    const patch = {};
    for (const kd of [...KINDS, 'tests']) {
      const A = b[kd] || {}, B = c[kd] || {};
      for (const key of new Set([...Object.keys(A), ...Object.keys(B)])) {
        if (stableJ(A[key]) === stableJ(B[key])) continue;
        (patch[kd] ||= {})[key] = B[key] === undefined ? DELETE : B[key];
        if (kd !== 'tests') logs.push({ bridge: id, kind: kd, code: key, before: entryTxt(A[key]), after: entryTxt(B[key]) });
      }
    }
    if (Object.keys(patch).length) {
      if (canEdit(id)) jobs.push(CLOUD.merge(P.pg(id), patch));
      else logs.length = 0;
    }
  }
  BASE = cur;
  if (logs.length) jobs.push(CLOUD.addLogs(logs.map(l => ({ ...l, uid: ME.uid, email: ME.email, name: ME.name || ME.email })), P.logs()));
  if (jobs.length) {
    setNet();
    Promise.all(jobs).then(() => setNet()).catch(e => { toast('Không lưu được lên máy chủ: ' + (AUTH_ERR[e.code] || e.message), 6000); });
  }
}
function setNet() {
  const el = $('#saveInfo'); if (!el || !ONLINE) return;
  const off = !navigator.onLine;
  el.innerHTML = off ? '<b class="net off">● Mất mạng</b> – số liệu nhập được lưu tạm, sẽ tự gửi khi có mạng'
    : netState.pending.size ? '<b class="net wait">● Đang gửi…</b>' : `<b class="net on">● Đã đồng bộ</b> ${new Date().toLocaleTimeString('vi-VN')}`;
}

// nhận dữ liệu từ máy chủ
function applyRemote(kind, id, data, meta) {
  syncNow();                                   // gửi thay đổi cục bộ còn treo trước khi ghi đè
  if (meta) { if (meta.pending) netState.pending.add(kind + id); else netState.pending.delete(kind + id); }
  BASE ||= { project: {}, bridges: Object.fromEntries(ALLIDS().map(i => [i, {}])) };
  let geom = false;
  if (kind === 'project') {
    if (!data) return;
    if (READY && ((data.bridgeIds && stableJ(data.bridgeIds) !== stableJ(BRIDGE_IDS)) || stableJ(data.extraIds || []) !== stableJ(XIDS))) { toast('Quản trị đã cập nhật danh sách cầu – đang tải lại…'); setTimeout(() => location.reload(), 1200); return; }
    const p = defaultProject();
    S.project = { ...p, ...Object.fromEntries(PKEYS.filter(k => data[k] != null && data[k] !== '').map(k => [k, data[k]])), colors: { ...p.colors, ...(data.colors || {}) }, global: { ...p.global, ...(data.global || {}) }, rules: { ...p.rules, ...(data.rules || {}) } };
    if (REG?.[PID] && (!REG[PID].name || REG[PID].name === 'Dự án')) REG[PID].name = S.project.projectName;
    if (BOOTED) { applyBranding(); fillProjSel(); }
    S.weights = { ...DEFAULT_WEIGHTS, ...(data.weights || {}) };
    BASE.project = clone(snapshotOf().project);
    if (viewer) viewer.setColors(S.project.colors);
    compCache.clear(); geom = true;
  } else if (kind === 'bridge') {
    if (data?.config) { S.bridges[id].config = decCfg(data.config); compCache.delete(id); if (id === S.active) geom = true; }
    BASE.bridges[id].config = clone(encCfg(S.bridges[id].config));
  } else if (kind === 'progress') {
    for (const k of KINDS) S.bridges[id][k] = clone(data?.[k]) || {};
    if (UNDO.snap) UNDO.snap[id] = progOf(id);
    S.tests = S.tests.filter(t => t.bridge !== id).concat(Object.values(clone(data?.tests) || {}).sort((a, b) => (a.loc || '').localeCompare(b.loc || '', 'vi', { numeric: true })));
    for (const k of [...KINDS, 'tests']) BASE.bridges[id][k] = clone(snapshotOf().bridges[id][k]);
  }
  setNet();
  if (!BOOTED) return;
  if (kind !== 'progress' || id === S.active || tab === 'summary' || tab === 'tests' || tab === 'report') scheduleRender(geom);
}
let rTimer, rGeom = false;
function scheduleRender(geom) {
  rGeom ||= geom;
  clearTimeout(rTimer);
  rTimer = setTimeout(() => {
    const b = S.bridges[S.active]; CF = b.config; PROG = b.prog; CAST = b.cast;
    if (rGeom) { fillBridgeSel(); $('#bridgeSel').value = S.active; rebuildGeometry(); rGeom = false; }
    const a = document.activeElement;
    const editing = a && /INPUT|SELECT|TEXTAREA/.test(a.tagName) && a.closest('#tableArea, #dlgRecord, #tab-tests, #tab-settings, #sidePanel');
    recompute(!editing);
    deferRender = !!editing;
    if (BOOTED) { checkNewWarnings(); taskBadge(); }
  }, 120);
}

// ---------------------------------------------------------------- màn hình đăng nhập
function showAuth(mode, msg = '') {
  const el = $('#authScreen'); el.hidden = false; document.body.classList.add('auth-on');
  const logo = $('#hdrLogo').src;
  const srv = CLOUD.kind === 'mock' ? 'MÁY CHỦ GIẢ (chạy thử)' : 'Firebase · ' + esc(CLOUD.projectId);
  if (mode === 'pending') {
    el.innerHTML = `<div class="auth-card"><img src="${logo}" class="auth-logo" alt=""><div class="auth-lab">LAS-XD 58.042</div><h2>Đang chờ phê duyệt</h2>
      <p>Tài khoản <b>${esc(ME.email)}</b> đã đăng ký. Quản trị viên cần cấp quyền (nhập liệu / chỉ xem) trước khi bạn sử dụng. Trang sẽ tự mở khi được duyệt.</p>
      ${ME.invitedNoVerify ? '<p class="small"><b>Bạn đã được mời.</b> Hãy đăng xuất rồi chọn <b>Đăng nhập bằng Google</b> với email này để vào ngay, không phải chờ duyệt.</p>' : ''}
      <button class="btn ghost" data-auth="out">Đăng xuất</button><div class="auth-srv">${srv}</div></div>`;
  } else if (mode === 'wait') {
    el.innerHTML = `<div class="auth-card"><img src="${logo}" class="auth-logo" alt=""><div class="auth-lab">LAS-XD 58.042</div><h2>${msg || 'Đang tải dữ liệu…'}</h2><p class="muted">${esc(ME?.email || '')}</p><button class="btn ghost" data-auth="out">Đăng xuất</button><div class="auth-srv">${srv}</div></div>`;
  } else {
    const reg = mode === 'register';
    el.innerHTML = `<form class="auth-card" id="authForm"><img src="${logo}" class="auth-logo" alt=""><div class="auth-lab">LAS-XD 58.042 · Công ty CP TVXD Hoàng Long</div>
      <h2>${reg ? 'Đăng ký tài khoản' : 'Đăng nhập'}</h2><p class="muted">Theo dõi tiến độ thi công cầu</p>
      ${!reg && IN_APP() ? inAppHTML() : ''}
      ${!reg ? (GOOGLE_OK() ? `<button type="button" class="btn gbtn" data-auth="google"><svg viewBox="0 0 48 48" width="22" height="22"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg> Đăng nhập bằng Google</button><div class="or"><span>hoặc dùng email</span></div>`
        : '<div class="small muted">Đăng nhập Google chỉ dùng được khi mở ứng dụng bằng đường link web.</div>') : ''}
      ${reg ? '<label>Họ và tên<input name="name" required autocomplete="name"></label>' : ''}
      <label>Email<input name="email" type="email" required autocomplete="email"></label>
      <label>Mật khẩu<input name="pw" type="password" required minlength="6" autocomplete="${reg ? 'new-password' : 'current-password'}"></label>
      <div class="err" id="authErr">${esc(msg)}</div>
      <button class="btn" type="submit">${reg ? 'Đăng ký' : 'Đăng nhập'}</button>
      <div class="auth-links">${reg ? '<a href="#" data-auth="login">Đã có tài khoản? Đăng nhập</a>' : '<a href="#" data-auth="register">Chưa có tài khoản? Đăng ký</a> · <a href="#" data-auth="reset">Quên mật khẩu</a>'}</div>
      <div class="auth-srv">${srv}</div></form>`;
    $('#authForm').onsubmit = async e => {
      e.preventDefault();
      const f = Object.fromEntries(new FormData(e.target).entries());
      $('#authErr').textContent = 'Đang xử lý…';
      try { if (reg) await CLOUD.signUp(f.email.trim(), f.pw, f.name.trim()); else await CLOUD.signIn(f.email.trim(), f.pw); }
      catch (er) { $('#authErr').textContent = AUTH_ERR[er.code] || er.message; }
    };
  }
}
// trình duyệt nhúng trong Zalo / Facebook / Messenger… – Google cấm đăng nhập ở đây (lỗi 403 disallowed_useragent)
const IN_APP = () => /Zalo|FBAN|FBAV|FB_IAB|FBIOS|Messenger|Instagram|Line\/|MicroMessenger|TikTok|musical_ly|; wv\)/i.test(navigator.userAgent);
function inAppHTML() {
  const android = /Android/i.test(navigator.userAgent), url = appLink();
  const intent = 'intent://' + url.replace(/^https?:\/\//, '') + '#Intent;scheme=https;package=com.android.chrome;end';
  return `<div class="inapp"><b>⚠ Bạn đang mở link bên trong Zalo / Facebook.</b> Google không cho đăng nhập ở đây.
    ${android ? `<a class="btn" href="${intent}">Mở bằng Chrome</a>` : '<div>Bấm nút <b>⋯</b> hoặc <b>⬈</b> ở góc màn hình → <b>Mở bằng trình duyệt / Safari</b>.</div>'}
    <button type="button" class="btn ghost sm" data-auth="copy">Sao chép link</button><div class="small">rồi dán vào Chrome / Safari.</div></div>`;
}
const GOOGLE_OK = () => CLOUD?.kind === 'mock' || /^https?:$/.test(location.protocol);
function appLink() { return location.origin + location.pathname.replace(/index\.html$/, ''); }
async function showQR() {
  const url = appLink();
  const qrcode = (await import('qrcode-generator')).default; // tải khi cần (v5.37)
  const q = qrcode(0, 'M'); q.addData(url); q.make();
  const dlg = $('#dlgHelp');
  dlg.innerHTML = `<div class="dlg-h"><h3>📱 Mở ứng dụng trên điện thoại</h3><button class="btn ghost sm" data-close>✕</button></div>
   <div class="qr-box"><div class="qr">${q.createSvgTag({ cellSize: 6, margin: 2, scalable: true })}</div>
   <div><p>Quét mã bằng camera điện thoại hoặc Zalo → mở link → <b>Đăng nhập bằng Google</b>.</p>
   <p class="link"><b>${esc(url)}</b> <button class="btn xs ghost" data-act="copyLink">Sao chép link</button></p>
   <h4>Thêm vào màn hình chính (mở như ứng dụng)</h4>
   <ul><li><b>Android (Chrome / Cốc Cốc):</b> menu ⋮ → <i>Thêm vào màn hình chính</i>.</li><li><b>iPhone (Safari):</b> nút Chia sẻ ⬆ → <i>Thêm vào MH chính</i>.</li></ul>
   <p class="small muted">Ứng dụng nhớ đăng nhập – lần sau chỉ cần mở biểu tượng. In mã QR này dán ở lán trại / văn phòng hiện trường để mọi người cùng quét.</p>
   <button class="btn" data-act="printQR">🖨️ In mã QR</button></div></div>`;
  dlg.querySelector('[data-close]').onclick = () => dlg.close();
  dlg.showModal();
}
function hideAuth() { $('#authScreen').hidden = true; document.body.classList.remove('auth-on'); }

async function startOnline(cfg) {
  ONLINE = true;
  CLOUD = await createBackend(cfg);
  document.body.classList.add('online');
  $('#authScreen').addEventListener('click', async e => {
    const a = e.target.closest('[data-auth]'); if (!a) return; e.preventDefault();
    const k = a.dataset.auth;
    if (k === 'out') { await CLOUD.signOut(); location.reload(); }
    else if (k === 'copy') { const u = appLink(); (navigator.clipboard?.writeText(u) || Promise.reject()).then(() => toast('Đã sao chép: ' + u), () => prompt('Sao chép link này:', u)); }
    else if (k === 'google') { const er = $('#authErr'); if (er) er.textContent = 'Đang mở đăng nhập Google…'; try { await CLOUD.signInGoogle(); } catch (e2) { if (er) er.textContent = AUTH_ERR[e2.code] || e2.message; } }
    else if (k === 'reset') { const em = $('#authForm [name=email]').value.trim(); if (!em) { $('#authErr').textContent = 'Nhập email rồi bấm lại "Quên mật khẩu".'; return; } try { await CLOUD.resetPassword(em); $('#authErr').textContent = 'Đã gửi thư đặt lại mật khẩu tới ' + em; } catch (er) { $('#authErr').textContent = AUTH_ERR[er.code] || er.message; } }
    else showAuth(k);
  });
  window.addEventListener('online', setNet); window.addEventListener('offline', setNet);
  let started = false;
  CLOUD.onAuth(async u => {
    if (!u) { if (BOOTED) location.reload(); else showAuth('login'); return; }
    ME = { ...u };
    showAuth('wait', 'Đang kiểm tra tài khoản…');
    try {
      let ud = await CLOUD.get('users/' + u.uid).catch(() => null);
      const em = (u.email || '').toLowerCase();
      const inv = await CLOUD.get('invites/' + em).catch(() => null);   // được quản trị mời trước?
      if (!ud) {
        // thử nhận quyền quản trị (chỉ thành công với email quản trị ghi trong firestore.rules);
        // có lời mời + email đã xác thực (Google) → nhận ngay quyền được mời; còn lại → chờ duyệt
        const base = { email: u.email, name: u.name || inv?.name || u.email, bridges: [], createdAt: new Date().toISOString() };
        try { await CLOUD.set('users/' + u.uid, { ...base, role: 'admin' }); }
        catch (e) {
          try { if (!inv || !u.verified) throw 0; await CLOUD.set('users/' + u.uid, { ...base, role: inv.role, bridges: inv.bridges || [] }); }
          catch (e2) { await CLOUD.set('users/' + u.uid, { ...base, role: 'pending' }); }
        }
      } else if (ud.role === 'pending' && inv && u.verified) {
        await CLOUD.merge('users/' + u.uid, { role: inv.role, bridges: inv.bridges || [] }).catch(() => {});
      }
      ME.invitedNoVerify = !!(inv && !u.verified);
    } catch (e) { showAuth('wait', 'Lỗi tài khoản: ' + (AUTH_ERR[e.code] || e.message)); return; }
    unsubs.push(CLOUD.watch('users/' + u.uid, d => {
      if (!d) return;
      const prevRole = ME.role;
      ME = { ...ME, ...d, name: d.name || ME.name };
      if (!['admin', 'editor', 'viewer'].includes(ME.role)) { showAuth('pending'); return; }
      if (!started) { started = true; startData(); }
      else if (BOOTED && REG && !canSeeProj(PID)) { const v = regList().find(x => canSeeProj(x.id)); toast('Bạn không còn quyền xem dự án này – đang chuyển…'); setTimeout(() => v ? switchProject(v.id) : location.reload(), 1500); }
      else if (prevRole !== ME.role || BOOTED) { userChip(); applyRO(); applyStaffTab(); if (BOOTED) render(); }
    }, e => showAuth('wait', 'Không đọc được tài khoản: ' + (AUTH_ERR[e.code] || e.message))));
  });
}
const LKEY = (pid = PID) => pid === 'main' ? 'state' : 'state-' + pid;
function blankBridge(id) { return defaultBridge({ id, stt: 99, name: id, km: '', sup: [['M1', 0, 1], ['M2', 0, 1]], pda: [], khoanMun: 0, girders: { '': 1 } }); }
function startData() {
  showAuth('wait', 'Đang tải dữ liệu từ máy chủ…');
  let first = true;
  const onReg = d => {
    REG = d?.projects && Object.keys(d.projects).length ? d.projects : { main: { name: 'Dự án', order: 0 } };
    SETUP_DONE = d?.setupDone || {};
    if (first) {
      first = false;
      let want = ''; try { want = localStorage.getItem('cau-proj') || ''; } catch (e) { }
      // người nhập liệu mở lần đầu → vào dự án có cầu được giao
      const vis = regList().filter(p => canSeeProj(p.id));
      if (!vis.length) { showAuth('wait', 'Tài khoản của bạn chưa được giao dự án nào – liên hệ quản trị.'); return; }
      const mine = ME?.role === 'editor' && vis.find(p => (ME.bridges || []).some(k => OWN(k, p.id)));
      PID = REG[want] && canSeeProj(want) ? want : (mine || vis[0]).id;
      startProject();
    } else {
      if (!REG[PID]) { toast('Dự án đang mở đã bị xóa – chuyển sang dự án khác…'); setTimeout(() => switchProject(regList()[0].id), 1200); return; }
      if (BOOTED) fillProjSel();
    }
  };
  // quy tắc cũ chưa có meta/registry → coi như chỉ có 1 dự án
  unsubs.push(CLOUD.watch('meta/registry', d => onReg(d), () => onReg(null)));
}
function startProject() {
  S = { project: defaultProject(), bridges: {}, active: localStorage.getItem('cau-active') || 'GR1', tests: [], weights: { ...DEFAULT_WEIGHTS }, version: APP_VERSION };
  const got = new Set(); let need = 1e9, subscribed = false;
  const mark = key => { got.add(key); if (!READY && got.size >= need) { READY = true; BASE = snapshotOf(); hideAuth(); bootUI(); } };
  const err = e => toast('Lỗi đọc dữ liệu: ' + (AUTH_ERR[e.code] || e.message), 6000);
  let initAsked = false;
  unsubs.push(CLOUD.watch(P.proj(), (d, m) => {
    if (!d) {
      if (PID !== 'main') { const other = regList().find(x => x.id !== PID); showAuth('wait', 'Dự án này chưa có dữ liệu hoặc đã bị xóa.'); if (other && !READY) setTimeout(() => switchProject(other.id), 2500); return; }
      if (ME.role === 'admin') { if (!initAsked) { initAsked = true; askInit(); } }
      else showAuth('wait', 'Máy chủ chưa có dữ liệu – chờ quản trị khởi tạo.');
      return;
    }
    if (!subscribed) {
      // danh sách cầu lấy từ project/main (dự án cũ chưa có → 9 cầu mặc định)
      subscribed = true;
      setBridgeIds(Array.isArray(d.bridgeIds) && d.bridgeIds.length ? d.bridgeIds : DEFAULT_IDS);
      setXIDS(Array.isArray(d.extraIds) ? d.extraIds.filter(x => !BRIDGE_IDS.includes(x)) : []);
      const def = defaultBridges(), xdef = XIDS.length ? qnplkExtras([]) : {};
      for (const id of BRIDGE_IDS) S.bridges[id] = def[id] || { config: blankBridge(id), prog: {}, cast: {}, sa: {}, pda: {}, km: {} };
      for (const id of XIDS) S.bridges[id] = xdef[id] || { config: { ...blankBridge(id), type: 'road', ch0: 0, ch1: 1000, excl: [] }, prog: {}, cast: {}, sa: {}, pda: {}, km: {} };
      need = 1 + ALLIDS().length * 2;
      for (const id of ALLIDS()) {
        unsubs.push(CLOUD.watch(P.br(id), (d2, m2) => { applyRemote('bridge', id, d2, m2); mark('b' + id); }, err));
        unsubs.push(CLOUD.watch(P.pg(id), (d2, m2) => { applyRemote('progress', id, d2, m2); mark('p' + id); }, err));
      }
    }
    applyRemote('project', null, d, m); mark('project');
  }, err));
  if (ME.role === 'admin') unsubs.push(CLOUD.watchCol('invites', l => { INVITES = l; if (BOOTED && tab === 'settings') renderSettings(); }, () => {}));
  if (ME.role === 'admin') unsubs.push(CLOUD.watchCol('users', l => { USERS = l; if (BOOTED && tab === 'settings') renderSettings(); }, () => {}));
}
// quản trị khởi tạo dữ liệu lần đầu
async function askInit() {
  const { state } = await loadState(LKEY()).catch(() => ({}));
  const el = $('#authScreen'); el.hidden = false;
  el.innerHTML = `<div class="auth-card wide"><img src="${$('#hdrLogo').src}" class="auth-logo" alt=""><h2>Khởi tạo dữ liệu trên máy chủ</h2>
    <p>Máy chủ <b>${esc(CLOUD.projectId)}</b> chưa có dữ liệu. Bạn là quản trị – chọn dữ liệu ban đầu:</p>
    ${state ? `<button class="btn" data-init="local">⬆ Đưa dữ liệu đang có trên máy này lên máy chủ</button>` : ''}
    <button class="btn ${state ? 'ghost' : ''}" data-init="empty">Bắt đầu với 9 cầu Quy Nhơn – Pleiku (chưa có tiến độ) – có thể nhập dự án khác bằng file mẫu ở Cài đặt sau</button>
    <p class="small muted">Chỉ làm một lần. Sau đó mọi người dùng chung dữ liệu này.</p><div class="err" id="initErr"></div></div>`;
  el.querySelectorAll('[data-init]').forEach(b => b.onclick = async () => {
    $('#initErr').textContent = 'Đang tải lên…';
    try {
      const src = b.dataset.init === 'local' && state ? migrate(state) : (setBridgeIds(DEFAULT_IDS), { project: defaultProject(), bridges: defaultBridges(), tests: defaultPileTests(), weights: { ...DEFAULT_WEIGHTS } });
      src.project.bridgeIds = [...BRIDGE_IDS];
      await writeProjectCloud(PID, src);
      if (!REG || !REG[PID]) { REG = { ...(REG || {}), [PID]: { name: src.project.projectName, order: 0, createdAt: new Date().toISOString() } }; await saveRegistry().catch(() => {}); }
    } catch (e) { $('#initErr').textContent = 'Lỗi: ' + (AUTH_ERR[e.code] || e.message); }
  });
}
function userChip() {
  const el = $('#userChip'); if (!el) return;
  el.hidden = !ONLINE;
  if (!ONLINE || !ME) return;
  const br = ME.role === 'editor' ? ` · ${(ME.bridges || []).filter(k => OWN(k)).length} cầu` : '';
  el.innerHTML = `<span class="uc-id" title="Đang đăng nhập: ${esc(ME.email)}">👤 <span><b>${esc(ME.name && ME.name !== ME.email ? ME.name : ME.email.split('@')[0])}</b><small>${esc(ME.email)}</small></span></span> <span class="rl r-${ME.role}">${ROLE_LABEL[ME.role] || ME.role}${br}</span> ${GOOGLE_OK() && CLOUD.kind !== 'mock' || CLOUD.kind === 'mock' ? '<button class="btn xs ghost" data-act="qr" title="Mã QR / link để người khác mở trên điện thoại">📱 QR</button>' : ''} <button class="btn xs ghost" data-act="logout">Đăng xuất</button>`;
}

// ---------------------------------------------------------------- nhật ký
function renderLogs() {
  const el = $('#tab-logs'); if (!el) return;
  const list = LOGS.filter(l => !logFilter || l.bridge === logFilter);
  const ts = t => { const d = t?.toDate ? t.toDate() : t ? new Date(t) : null; return d ? d.toLocaleString('vi-VN') : '…'; };
  el.innerHTML = `<div class="card"><div class="page-h"><div><h2>Nhật ký cập nhật số liệu</h2><div class="muted">200 thay đổi gần nhất – ai nhập, lúc nào, thay đổi gì</div></div>
    <select id="logFilter"><option value="">Tất cả các cầu</option>${BRIDGE_IDS.map(id => `<option value="${id}" ${id === logFilter ? 'selected' : ''}>${esc(S.bridges[id].config.name)}</option>`).join('')}</select></div>
    <div class="tbl-wrap"><table class="grid compact"><thead><tr><th>Thời gian nhập</th><th>Người nhập</th><th>${TUNP() ? 'Ống hầm' : 'Cầu'}</th><th>Hạng mục</th><th>Mã</th><th>Trước</th><th>Sau</th></tr></thead><tbody>
    ${list.map(l => `<tr><td class="nowrap">${ts(l.t)}</td><td>${esc(l.name || l.email)}</td><td>${esc(S.bridges[l.bridge]?.config.name || l.bridge)}</td><td>${esc(TUNP() && l.kind === 'prog' ? 'BT vỏ hầm' : KIND_LABEL[l.kind] || l.kind)}</td><td class="code">${esc(l.code)}</td><td class="muted">${esc(l.before)}</td><td><b>${esc(l.after)}</b></td></tr>`).join('') || '<tr><td colspan="7" class="muted center">Chưa có thay đổi nào.</td></tr>'}
    </tbody></table></div></div>`;
}

// ---------------------------------------------------------------- quản lý người dùng + kết nối (trong Cài đặt)
// ---- mời người dùng: chọn dự án (ô sổ) → tích cầu / ống hầm của dự án đó
const INV = { pid: '', last: '' }, PBR = {};          // PBR[pid] = { kind, list:[{id,name,stt}] }
const INV_KIND = () => (PBR[INV.pid]?.kind || (TUNP() ? 'hầm' : 'cầu'));
function projBridges(pid) {
  if (pid === PID) return { kind: TUNP() ? 'hầm' : MIXED() ? 'cầu / hầm / đường' : 'cầu', list: ALLIDS().filter(id => !isSec(id)).map(id => ({ id, name: S.bridges[id].config.name, stt: S.bridges[id].config.stt })) };
  if (PBR[pid]) return PBR[pid];
  PBR[pid] = { kind: '…', list: null };
  (async () => {
    try {
      const d = await CLOUD.get(P.proj(pid)); const ids = [...(d?.bridgeIds?.length ? d.bridgeIds : pid === 'main' ? DEFAULT_IDS : []), ...(d?.extraIds || [])];
      const list = await Promise.all(ids.map(async id => { const b = await CLOUD.get(P.br(id, pid)).catch(() => null); return { id, name: b?.config?.name || id, stt: b?.config?.stt || '' }; }));
      PBR[pid] = { kind: d?.type === 'tunnel' ? 'hầm' : 'cầu', list };
    } catch (e) { PBR[pid] = { kind: 'cầu', list: [] }; }
    if (tab === 'settings') renderSettings();
  })();
  return PBR[pid];
}
function inviteFormHTML() {
  if (!INV.pid || !REG?.[INV.pid]) INV.pid = PID;
  const pb = projBridges(INV.pid), kind = pb.kind;
  return `<div class="inv-form2">
    <label>Email Gmail<input id="invEmail" type="email" placeholder="ten@gmail.com" value="${esc(INV.email || '')}"></label>
    <label>Họ tên<input id="invName" placeholder="không bắt buộc" value="${esc(INV.name || '')}"></label>
    <label>Vai trò<select id="invRole">${[['editor', 'Nhập liệu'], ['viewer', 'Chỉ xem'], ['admin', 'Quản trị']].map(([v, n]) => `<option value="${v}" ${INV.role === v ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
    <label>Dự án<select id="invProj">${regList().map(p => `<option value="${esc(p.id)}" ${p.id === INV.pid ? 'selected' : ''}>${esc(p.name || p.id)}</option>`).join('')}</select></label>
    <div class="inv-br"><div class="small"><b>${kind === 'hầm' ? 'Ống hầm' : kind === 'cầu' ? 'Cầu' : 'Hạng mục (cầu, hầm, đường)'} được nhập liệu</b> <span class="muted">(chỉ cần cho vai trò Nhập liệu)</span>
      <button type="button" class="btn xs ghost" data-act="invAll" data-v="1">Chọn tất cả</button><button type="button" class="btn xs ghost" data-act="invAll" data-v="0">Bỏ chọn</button></div>
      <div class="brs">${pb.list ? pb.list.map(b => `<label class="chk sm"><input type="checkbox" class="invBr" value="${esc(BKEY(b.id, INV.pid))}">${b.stt ? b.stt + '. ' : ''}${esc(b.name)}</label>`).join('') || '<span class="muted small">Dự án chưa có cầu/hầm.</span>' : '<span class="muted small">Đang tải danh sách…</span>'}</div></div>
    <div class="btns"><button class="btn" data-act="invite">✔ Mời</button><button class="btn ghost" data-act="invMail">✉️ Gửi email mời</button></div></div>`;
}
function invBridgesTxt(keys = []) {
  const by = {};
  for (const k of keys) { const pid = k.includes(':') ? k.split(':')[0] : 'main'; (by[pid] ||= []).push(unKey(k)); }
  return Object.entries(by).map(([pid, ids]) => { const pb = pid === PID ? projBridges(pid) : PBR[pid]; const nm = id => pb?.list?.find(b => b.id === id)?.name || id; return `<b>${esc(REG?.[pid]?.name || pid)}</b>: ${ids.map(nm).map(esc).join(', ')}`; }).join('<br>');
}
function inviteMail() {
  const em = ($('#invEmail')?.value || INV.last || '').trim(), name = ($('#invName')?.value || '').trim();
  const role = $('#invRole')?.value || 'editor', pn = REG?.[INV.pid]?.name || S.project.projectName;
  const brs = $$('.invBr:checked').map(x => x.parentElement.textContent.trim());
  const subj = `Mời tham gia theo dõi tiến độ – ${pn}`;
  const body = `Chào ${name || 'anh/chị'},\n\nAnh/chị được mời tham gia ứng dụng theo dõi tiến độ thi công:\n- Dự án: ${pn}\n- Quyền: ${ROLE_LABEL[role]}${role === 'editor' && brs.length ? '\n- ' + (INV_KIND() === 'hầm' ? 'Ống hầm' : 'Cầu') + ' được nhập liệu: ' + brs.join(', ') : ''}\n\nCách vào:\n1. Mở link: ${appLink()}\n2. Bấm "Đăng nhập bằng Google" và chọn đúng email ${em || '(email được mời)'}\n3. Chọn dự án ở ô "Dự án" đầu trang.\n\nNên mở bằng Chrome / Safari (không mở trong Zalo, Facebook). Trên điện thoại có thể "Thêm vào màn hình chính".\n\nTrân trọng,\n${ME?.name || ME?.email || ''}`;
  location.href = `mailto:${encodeURIComponent(em)}?subject=${encodeURIComponent(subj)}&body=${encodeURIComponent(body)}`;
}
function onlineSettingsHTML() {
  if (!ONLINE) {
    return `<div class="card wide"><h3>🌐 Kết nối trực tuyến (Firebase)</h3>
      <p class="small">Hiện đang ở <b>chế độ máy đơn</b> – dữ liệu chỉ nằm trên trình duyệt này. Để nhiều người cùng nhập và bạn theo dõi từ xa: tạo dự án Firebase theo tệp <b>HUONG-DAN-FIREBASE.md</b>, rồi dán đoạn <code>firebaseConfig</code> vào ô dưới.</p>
      <textarea id="fbCfg" rows="6" class="mono" placeholder='const firebaseConfig = {\n  apiKey: "…",\n  authDomain: "…firebaseapp.com",\n  projectId: "…",\n  …\n};'></textarea>
      <div class="btns"><button class="btn" data-act="fbSave">Kết nối máy chủ trên trình duyệt này</button><button class="btn ghost" data-act="fbFile">⬇ Tải tệp cau-config.js (để phát cho người dùng)</button>
      <a class="btn ghost" href="?mock=1">Thử với máy chủ giả</a></div></div>`;
  }
  const roleSel = u => `<select data-urole="${u.id}">${['pending', 'viewer', 'editor', 'admin'].map(r => `<option value="${r}" ${u.role === r ? 'selected' : ''}>${ROLE_LABEL[r]}</option>`).join('')}</select>`;
  const brChecks = u => ALLIDS().filter(id => !isSec(id)).map(id => `<label class="chk sm" title="${esc(S.bridges[id].config.name)}"><input type="checkbox" data-ubr="${u.id}" value="${BKEY(id)}" ${(u.bridges || []).includes(BKEY(id)) ? 'checked' : ''} ${u.role !== 'editor' ? 'disabled' : ''}>${S.bridges[id].config.stt}</label>`).join('');
  const projChecks = u => { const L = regList(); if (L.length < 2) return '<span class="muted small">–</span>'; const all = !Array.isArray(u.projects);
    return u.role === 'admin' ? '<span class="small muted">tất cả</span>' : `<label class="chk sm"><input type="checkbox" data-uprojall="${u.id}" ${all ? 'checked' : ''}> Tất cả</label>${L.map(p => `<label class="chk sm" title="${esc(p.name || p.id)}"><input type="checkbox" data-uproj="${u.id}" value="${esc(p.id)}" ${all || u.projects.includes(p.id) ? 'checked' : ''} ${all ? 'disabled' : ''}>${esc((p.name || p.id).replace(/^Dự án\s*/i, '').slice(0, 22))}</label>`).join('')}`; };
  const ctrSel = u => `<select data-uctr="${u.id}" ${u.role !== 'editor' ? 'disabled' : ''}><option value="">–</option>${ctrMain().map(k => `<option value="${k}" ${u.ctr === k ? 'selected' : ''}>${esc(CTR[k].n || k)}</option>`).join('')}</select>`;
  return `<div class="card wide"><h3>🌐 Kết nối trực tuyến</h3>
    <p class="small">Máy chủ: <b>${CLOUD.kind === 'mock' ? 'MÁY CHỦ GIẢ (chỉ để chạy thử, dữ liệu nằm trên trình duyệt này)' : 'Firebase – dự án ' + esc(CLOUD.projectId)}</b> · Bạn: <b>${esc(ME.email)}</b> (${ROLE_LABEL[ME.role]})</p>
    ${ME.role === 'admin' && CLOUD.kind !== 'mock' ? `<div class="btns"><button class="btn ghost" data-act="fbFile">⬇ Tải tệp cau-config.js</button>${localStorage.getItem('cau-fb-config') ? '<button class="btn ghost danger" data-act="fbClear">Ngắt kết nối trên trình duyệt này</button>' : ''}</div>` : ''}</div>
  ${ME.role === 'admin' ? `<div class="card wide"><h3>👥 Người dùng (${USERS.length})</h3>
    <p class="small muted">Người mới tự đăng ký trên trang đăng nhập → hiện ở đây với trạng thái "Chờ duyệt". Chọn vai trò: <b>Nhập liệu</b> (tích các cầu được giao, số = STT cầu), <b>Chỉ xem</b> (xem, không sửa), <b>Quản trị</b> (toàn quyền). <b>Nhà thầu</b>: chọn để tự giao toàn bộ cầu / hầm / đường thuộc phạm vi nhà thầu đó. <b>Dự án được xem</b>: bỏ "Tất cả" rồi tích các dự án người đó được mở (máy chủ chặn đọc dự án khác).</p>
    <div class="invite">
      <h4>✉️ Mời trước – người được mời đăng nhập bằng Google là vào ngay, không phải chờ duyệt</h4>
      ${inviteFormHTML()}
      ${INVITES.length ? `<table class="grid compact"><thead><tr><th>Email được mời</th><th>Họ tên</th><th>Vai trò</th><th>Dự án: cầu / hầm được nhập liệu</th><th>Đã đăng nhập?</th><th></th></tr></thead><tbody>${INVITES.map(v => `<tr><td>${esc(v.id)}</td><td>${esc(v.name || '')}</td><td>${ROLE_LABEL[v.role]}</td><td class="small">${v.role === 'editor' ? invBridgesTxt(v.bridges) : 'tất cả'}</td><td>${USERS.some(u => (u.email || '').toLowerCase() === v.id) ? '✔' : '–'}</td><td><button class="btn xs ghost danger" data-act="uninvite" data-id="${esc(v.id)}">Xóa</button></td></tr>`).join('')}</tbody></table>` : ''}
      <p class="small muted">Lời mời chỉ quyết định quyền lúc người đó đăng nhập <b>lần đầu</b>; sau đó sửa quyền ở bảng dưới. Người đăng ký bằng email + mật khẩu vẫn phải chờ duyệt.</p>
    </div>
    <div class="tbl-wrap"><table class="grid compact users"><thead><tr><th>Họ tên</th><th>Email</th><th>Vai trò</th><th>${MIXED() ? 'Cầu / hầm / đường' : 'Cầu'} được nhập liệu – dự án đang mở (STT)</th>${CTR_ON() ? '<th>Nhà thầu</th>' : ''}<th>Dự án được xem</th><th title="Vai trò trong các module phòng thí nghiệm">Vai trò PTN</th></tr></thead><tbody>
    ${USERS.sort((a, b) => (a.role === 'pending' ? -1 : 0) - (b.role === 'pending' ? -1 : 0) || (a.name || '').localeCompare(b.name || '')).map(u => `<tr class="${u.role === 'pending' ? 'r-cast' : ''}"><td><b>${esc(u.name)}</b></td><td>${esc(u.email)}</td><td>${u.id === ME.uid ? ROLE_LABEL[u.role] : roleSel(u)}</td><td class="brs">${brChecks(u)}</td>${CTR_ON() ? `<td>${ctrSel(u)}</td>` : ''}<td class="brs">${projChecks(u)}</td><td>${u.role === 'admin' ? '<span class="small muted">toàn quyền</span>' : `<select data-uptn="${u.id}" ${u.role === 'pending' ? 'disabled' : ''}><option value="">– Không –</option>${Object.entries(PTN_ROLES).map(([k, v]) => `<option value="${k}" ${u.ptn === k ? 'selected' : ''}>${v}</option>`).join('')}</select>`}</td></tr>`).join('')}
    </tbody></table></div>
    <details class="ptn-mx"><summary>🔐 Ma trận quyền module phòng thí nghiệm (áp dụng cả trong quy tắc Firebase)</summary>
    <table class="grid compact"><thead><tr><th>Quyền</th><th>Quản trị</th>${Object.values(PTN_ROLES).map(v => `<th>${v}</th>`).join('')}</tr></thead><tbody>${Object.entries(CAPS).map(([c, n]) => `<tr><td>${n}</td><td class="center">✔</td>${Object.keys(PTN_ROLES).map(k => `<td class="center">${MATRIX[k].includes(c) ? '✔' : ''}</td>`).join('')}</tr>`).join('')}</tbody></table>
    <p class="tiny muted">Thí nghiệm viên nhập kết quả nhưng không phát hành được phiếu và không sửa phiếu đã phát hành. Năm sinh, mã hệ thống, số chứng chỉ chỉ Quản trị và Trưởng PTN xem được. Giá trị thanh toán chỉ Quản trị, Kế toán (sửa) và Trưởng PTN (xem).</p></details></div>` : ''}`;
}
async function userUpdate(uid, patch) {
  try { await CLOUD.merge('users/' + uid, patch); toast('Đã cập nhật quyền người dùng'); }
  catch (e) { toast('Không cập nhật được: ' + (AUTH_ERR[e.code] || e.message)); }
}

// ================================================================ KHỞI ĐỘNG / CHUYỂN ĐỔI DỮ LIỆU
const NB = () => BRIDGE_IDS.length;
const DEF_LOGO = (() => { try { return document.getElementById('hdrLogo').getAttribute('src'); } catch (e) { return ''; } })();
function applyBranding() {
  const P = S.project;
  $('#projName').textContent = P.projectName;
  const lab = $('.brand-t .lab'); if (lab) { const [a, ...b] = (P.orgHeader || '').split('·'); lab.innerHTML = `${esc(a.trim())}${b.length ? ` <span>· ${esc(b.join('·').trim())}</span>` : ''}`; }
  $('#hdrLogo').src = P.logo || DEF_LOGO;
  document.title = 'Quản lý tiến độ';
  const tb = $('#tabs button[data-tab=summary]'); if (tb) tb.textContent = '🗂️ Tiến độ tổng thể';
}
function fillProjSel() {
  const sel = $('#projSel'); if (!sel || !REG) return;
  const L = regList().filter(p => canSeeProj(p.id));
  sel.innerHTML = L.map(p => `<option value="${esc(p.id)}" ${p.id === PID ? 'selected' : ''}>${esc(p.name || (p.id === PID ? S.project.projectName : p.id))}</option>`).join('')
    + (isAdmin() ? '<option value="__new">＋ Tạo dự án mới…</option>' : '');
  $('#projSelWrap').hidden = L.length < 2 && !isAdmin();
}
function fillBridgeSel() {
  const o = id => { const b = S.bridges[id].config; return `<option value="${id}">${BRIDGE_IDS.includes(id) ? b.stt + '. ' : ''}${esc(b.name)}</option>`; };
  $('#bridgeSel').innerHTML = MIXED() ? `<optgroup label="Cầu">${BRIDGE_IDS.map(o).join('')}</optgroup>${XOF('tunnel').length ? `<optgroup label="Hầm">${XOF('tunnel').map(o).join('')}</optgroup>` : ''}${XOF('road').length ? `<optgroup label="Đường">${XOF('road').map(o).join('')}</optgroup>` : ''}`
    : BRIDGE_IDS.map(o).join('');
}
function migrate(st) {
  if (st.bridges) {
    // phiên bản 3 trở lên
    const def = defaultBridges();
    const ids = Array.isArray(st.project?.bridgeIds) && st.project.bridgeIds.every(id => st.bridges[id]) ? st.project.bridgeIds
      : st.project?.custom ? Object.keys(st.bridges).sort((a, b) => (st.bridges[a].config.stt || 0) - (st.bridges[b].config.stt || 0)) : DEFAULT_IDS;
    setBridgeIds(ids);
    for (const id of BRIDGE_IDS) if (!st.bridges[id]) st.bridges[id] = def[id];
    st.project = Object.assign(defaultProject(), st.project || {});
    st.project.colors = Object.assign(defaultProject().colors, st.project.colors || {});
    st.project.global = Object.assign(defaultProject().global, st.project.global || {});
    st.project.rules = Object.assign(defaultProject().rules, st.project.rules || {});
    st.project.bridgeIds = [...BRIDGE_IDS];
    setXIDS((st.project.extraIds || []).filter(x => st.bridges[x] && !BRIDGE_IDS.includes(x)));
    st.project.extraIds = [...XIDS];
    st.tests = Array.isArray(st.tests) ? st.tests : defaultPileTests();
    st.weights = Object.assign({ ...DEFAULT_WEIGHTS }, st.weights || {});
    if (!ALLIDS().includes(st.active)) st.active = BRIDGE_IDS[0];
    for (const id of ALLIDS()) for (const kd of KINDS) st.bridges[id][kd] ||= {};
    return st;
  }
  // phiên bản 1–2 (1 cầu – Cầu Sông Ba): chuyển dữ liệu sang cầu SB
  const bridges = defaultBridges(), sb = bridges.SB;
  const proj = defaultProject();
  if (st.config?.colors) Object.assign(proj.colors, st.config.colors);
  if (proj.colors.done === '#2fa84f') proj.colors.done = '#d62828';
  const startOf = Object.fromEntries(sb.config.supports.map(s => [s.id, s.pileStart]));
  const mapCode = (old) => {
    let m;
    if ((m = old.match(/^(M\d|T\d+)-C(\d+)$/))) return startOf[m[1]] != null ? [`C${startOf[m[1]] + Number(m[2]) - 1}`] : [];
    if ((m = old.match(/^N0?(\d+)-D(\d+)$/))) return [`N${Number(m[1])}-D${m[2]}`];
    if ((m = old.match(/^N0?(\d+)-BMC/))) return [`N${Number(m[1])}-BMC`];
    if ((m = old.match(/^(M\d|T\d+)-BM-/))) return [`${m[1]}-BE`];
    if ((m = old.match(/^(M\d|T\d+)-(TT|MO)-/))) return [1, 2, 3].map(k => `${m[1]}-TD${k}`);
    if ((m = old.match(/^(M\d|T\d+)-XM-/))) return [`${m[1]}-XM1`, `${m[1]}-XM2`];
    return [];
  };
  const take = (from, to) => { for (const [k, e] of Object.entries(from || {})) for (const nk of mapCode(k)) if (e?.done && !to[nk]) to[nk] = { done: true, date: e.date || '', note: e.note || '' }; };
  let prog = st.prog || {};
  if (!st.prog && Array.isArray(st.records)) {
    prog = {};
    for (const r of st.records) if (r.actEnd && r.code && !/[*,;]/.test(r.code)) prog[r.code.toUpperCase()] = { done: true, date: r.actEnd };
  }
  take(prog, sb.prog); take(st.cast, sb.cast);
  const tests = defaultPileTests();
  if (Array.isArray(st.tests)) for (const t of st.tests) {
    const loc = (t.loc || '').replace(/^(Mố|Trụ)\s*/, '');
    const n = tests.find(x => x.bridge === 'SB' && x.loc === loc);
    if (n) for (const k of ['pileCode', 'testDate', 'unitOrg', 'result', 'docStatus', 'note']) if (t[k]) n[k] = t[k];
  }
  return { project: proj, bridges, active: 'SB', tests, weights: { ...DEFAULT_WEIGHTS }, version: APP_VERSION, savedAt: st.savedAt, migratedFrom: st.version || '1' };
}
async function init() {
  const cfg = readConfig();
  if (cfg) { startOnline(cfg); return; }
  try { REG = JSON.parse(localStorage.getItem('cau-projects') || 'null'); } catch (e) { REG = null; }
  if (!REG || !Object.keys(REG).length) REG = { main: { name: '', order: 0 } };
  let want = ''; try { want = localStorage.getItem('cau-proj') || ''; } catch (e) { }
  PID = REG[want] ? want : regList()[0].id;
  const { state, where } = await loadState(LKEY());
  storageWhere = where || '';
  const first = !state;
  if (first && PID !== 'main') { delete REG[PID]; saveRegistry(); switchProject('main'); return; }
  if (first) {
    S = { project: defaultProject(), bridges: sampleData(defaultBridges()), active: 'GR1', tests: defaultPileTests(), weights: { ...DEFAULT_WEIGHTS }, version: APP_VERSION };
  } else S = migrate(state);
  try { SETUP_DONE = JSON.parse(localStorage.getItem('cau-setup-done') || '{}'); } catch (e) { SETUP_DONE = {}; }
  if (REG[PID].name !== S.project.projectName) { REG[PID].name = S.project.projectName; saveRegistry(); }
  bootUI();
  persist();
  if (first) { openHelp(); toast('Đã tạo dữ liệu mẫu để dùng thử (Cầu Gròi 1, Sông Ba, Cửa Tây 1)', 4500); }
  else if (S.migratedFrom) { toast('Đã chuyển dữ liệu phiên bản cũ sang Cầu Sông Ba', 5000); delete S.migratedFrom; }
}
// khởi tạo các module PTN – chạy một lần, ngay sau khi tải xong src/ptn.js
function ptnBoot() {
  initStaff({ $, $$, esc, toast, toastUndo, todayISO, fmtDate, download, toXLSX, regList: () => regList(), isAdmin: () => isAdmin(), ONLINE: () => !!ONLINE, CLOUD: () => CLOUD, ME: () => ME, rerender: t => { if (tab === t) render(); }, settings: () => S.project.rules || {} });
  initEquip({ $, $$, esc, toast, todayISO, fmtDate, download, toXLSX, readXLSX, regList: () => regList(), isAdmin: () => isAdmin(), ONLINE: () => !!ONLINE, CLOUD: () => CLOUD, ME: () => ME, rerender: t => { if (tab === t) render(); }, settings: () => S.project.rules || {},
    org: () => ({ company: 'Công ty CP TVXD Hoàng Long', lab: 'Phòng thí nghiệm LAS-XD 58.042' }), downloadUrl: n => { const a = document.createElement('a'); a.href = new URL(n, location.href).href; a.download = n; document.body.appendChild(a); a.click(); a.remove(); } });
  initTasks({ $, esc, toast, todayISO, fmtDate, isAdmin: () => isAdmin(), ONLINE: () => !!ONLINE, CLOUD: () => CLOUD, ME: () => ME, PID: () => PID, rerender: t => { if (tab === t) render(); }, badge: () => taskBadge(),
    projShort: pid => { const n = (REG?.[pid]?.name || regList().find(p => p.id === pid)?.name || pid || '').replace(/^Dự án\s*/i, ''); return /quy nhơn/i.test(n) ? 'QN–PLK' : /hoài nhơn/i.test(n) ? 'QN–HN' : /cù mông/i.test(n) ? 'Hầm Cù Mông' : n.slice(0, 24) || 'PTN'; },
    locName: v => eqLocName(v), bname: id => S.bridges[id]?.config.name || id,
    bridgeWarnings: () => TUNP() ? [] : BRIDGE_IDS.flatMap(id => warningsFor(id)),
    seqWarnings: () => (TUNP() ? BRIDGE_IDS : [...XOF('tunnel'), ...XOF('road')]).flatMap(id => TUBES(id).flatMap(t => { const c = S.bridges[t].config; return tunnelWarnings(c, tunnelState(c, S.bridges[t], D)).map(w => ({ ...w, id: t, name: c.name + (c.tubeName && TUBES(id).length > 1 ? ' – ' + c.tubeName : '') })); })),
    ctrWarns: () => CTR_ON() ? ctrWarnings() : [],
    concreteDue: () => { const t0 = todayISO(), t7 = addDays(t0, 7), G = {}, have = sampledCodes(PID); for (const id of TUNP() ? [] : BRIDGE_IDS) for (const r of concreteSamples(id)) if (!have.has(id + '|' + r.code)) for (const [age, d] of [[3, r.d3], [7, r.d7], [28, r.d28]]) if (d && d >= t0 && d <= t7) { const g = G[id + d + age] ||= { id, name: S.bridges[id].config.name, d, age, n: 0, L: [] }; g.n++; g.L.push(r.code); } return Object.values(G).map(g => ({ ...g, codes: g.L.slice(0, 8).join(', ') + (g.L.length > 8 ? '…' : '') })); },
    goTo: go => { if (!go) return; if (go.kind === 'bridge') { useBridge(go.id); setTab('tests'); } else if (go.kind === 'lin') { useBridge(go.id); setTab('tinput'); } else if (go.kind === 'staff') { setTab('staff'); openStaff(go.id); } else if (go.kind === 'equip') { setTab('equip'); openEquip(go.id); } else if (go.kind === 'equipTr') { equipShowTransfers(); setTab('equip'); } else if (go.kind === 'sample') { setTab('samples'); openSample(go.id); } else if (go.kind === 'pay') { setTab('pay'); openPay(go.id); } else if (go.kind === 'tab') { if (go.bridge) DY.bridge = go.bridge; setTab(go.id); } } });
  const PSHORT = pid => { const n = (REG?.[pid]?.name || regList().find(p => p.id === pid)?.name || pid || '').replace(/^Dự án\s*/i, ''); return /quy nhơn/i.test(n) ? 'QN–PLK' : /hoài nhơn/i.test(n) ? 'QN–HN' : /cù mông/i.test(n) ? 'Hầm Cù Mông' : n.slice(0, 24) || 'PTN'; };
  initSamples({ $, esc, toast, toastUndo, todayISO, fmtDate, download, toXLSX, isAdmin: () => isAdmin(), ONLINE: () => !!ONLINE, CLOUD: () => CLOUD, ME: () => ME, PID: () => PID, regList: () => regList(), rerender: t => { if (tab === t) render(); }, badge: () => taskBadge(),
    projShort: PSHORT, projName: pid => (REG?.[pid]?.name || regList().find(p => p.id === pid)?.name || pid || ''), bname: id => (id && S.bridges[id]?.config.name) || id || '',
    itemsOf: pid => pid === PID ? ALLIDS().filter(id => S.bridges[id] && !isSec(id)).map(id => [id, S.bridges[id].config.name]) : [],
    compsOf: id => { const b = id && S.bridges[id]; if (!b) return []; if (KIND(b.config) === 'bridge') return modelOf(id).comps.map(c => c.code); if (b.config.type === 'tunnel') return layoutBlocks(b.config).filter(x => !x.pre).map(x => x.name); return []; },
    pours: () => (TUNP() ? BRIDGE_IDS : [...BRIDGE_IDS, ...XOF('tunnel')]).flatMap(id => concreteSamples(id).map(r => ({ hangMuc: id, code: r.code, d: r.d, item: r.item, girder: !!r.d3 }))) });
  initPtnReport({ esc, toast, todayISO, fmtDate, download, toXLSX, projShort: PSHORT, projName: pid => (REG?.[pid]?.name || regList().find(p => p.id === pid)?.name || pid || '') });
  initPtnHome({ $, esc, toast, todayISO, fmtDate, isAdmin: () => isAdmin(), approved: () => !ONLINE || ['admin', 'editor', 'viewer'].includes(ME?.role), ONLINE: () => !!ONLINE, CLOUD: () => CLOUD, ME: () => ME, regList: () => regList(), rerender: t => { if (tab === t) render(); }, badge: () => taskBadge(), setTab: t => setTab(t), projShort: PSHORT });
  initPayments({ $, esc, toast, toastUndo, todayISO, fmtDate, download, toXLSX, readXLSX, isAdmin: () => isAdmin(), ONLINE: () => !!ONLINE, CLOUD: () => CLOUD, ME: () => ME, PID: () => PID, regList: () => regList(), rerender: t => { if (tab === t) render(); }, badge: () => taskBadge(), projShort: PSHORT, projName: pid => (REG?.[pid]?.name || regList().find(p => p.id === pid)?.name || pid || ''), bname: id => (id && S.bridges[id]?.config.name) || id || '' });
  staffBindDrag();
  if (can('smp.r') && new URLSearchParams(location.search).get('mau')) setTimeout(() => { setTab('samples'); sampleDeepLink(); }, 700);
  if (can('equip.r') && new URLSearchParams(location.search).get('tb')) setTimeout(() => { setTab('equip'); equipDeepLink(); }, 600);
}
function bootUI() {
  $('#viewDate').value = D;
  setTimeout(() => checkNewWarnings(0), 2500);
  initShell({ setTab: t => setTab(t), tab: () => tab, redCount: () => { try { return can('tasks.r') ? openRedCount() : 0; } catch (e) { return 0; } }, canTasks: () => can('tasks.r') });
  viewer = lazyBridgeViewer(onPick, LAYERS); prefetch3d();
  initDataTables();
  apply3D();
  UNDO.snap = progSnap(); undoBtn();
  viewer.setColors(S.project.colors);
  viewer.attach($('#viewer'));
  if (window.innerWidth < 700) $('#legendBox').removeAttribute('open');
  fillBridgeSel(); fillProjSel();
  bind();
  initPerms({ ONLINE: () => !!ONLINE, ME: () => ME });
  applyStaffTab();
  if (ptnRole() !== 'none' || /[?&](tb|mau)=/.test(location.search)) setTimeout(() => loadPtn().catch(() => { }), 300);
  if (ONLINE) {
    $('#tabLogs').hidden = false;
    $('#noticeText').innerHTML = `🌐 <b>Trực tuyến</b> · đăng nhập: <b class="nt-mail">${esc(ME.email)}</b> (${ROLE_LABEL[ME.role] || ME.role}) – số liệu lưu trên máy chủ ${CLOUD.kind === 'mock' ? '<b>GIẢ (chạy thử)</b>' : 'Firebase'}, tự đồng bộ cho mọi người. Mất mạng vẫn nhập được, có mạng sẽ tự gửi.`;
    document.addEventListener('focusout', () => setTimeout(() => { if (deferRender && !(document.activeElement && /INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName))) { deferRender = false; render(); } }, 50));
  }
  BOOTED = true;
  userChip();
  setTimeout(autoSetup, 1500);
  let t0 = 'summary'; try { t0 = localStorage.getItem('cau-tab') || 'summary'; } catch (e) { }
  tab = $('#tab-' + t0) && !(t0 === 'logs' && !ONLINE) ? t0 : 'summary';
  useBridge(S.active, false);
  setTab(tab);
  setNet();
  window.__app = { get S() { return S; }, get E() { return E; }, get ME() { return ME; }, comps: () => comps, viewer: () => viewer, setDate: d => { D = d; $('#viewDate').value = d; recompute(); }, use: id => useBridge(id), sync: () => syncNow(), rv: () => RV };
}
init();

// ================================================================ v5.33 – CÀI NHƯ ỨNG DỤNG (PWA), DÙNG KHI MẤT MẠNG (GĐ9)
(function initPWA() {
  // service worker: lưu sẵn giao diện để mở được khi mất mạng (chỉ khi chạy trên https / localhost, có tệp sw.js cạnh index.html)
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost') && !/[?&]nosw=1/.test(location.search))
    navigator.serviceWorker.register('sw.js').then(reg => {
      reg.addEventListener('updatefound', () => { const w = reg.installing; w && w.addEventListener('statechange', () => { if (w.state === 'installed' && navigator.serviceWorker.controller) toast('Đã có bản cập nhật – tải lại trang (F5) để dùng bản mới.', 6000); }); });
    }).catch(() => { });
  // chip trạng thái mạng + số thay đổi chờ gửi
  const chip = document.createElement('div'); chip.id = 'netChip'; chip.hidden = true; document.body.appendChild(chip);
  const upd = () => {
    const off = navigator.onLine === false, n = PENDING.n;
    chip.hidden = !off && !n; chip.className = off ? 'off' : 'sync';
    chip.textContent = off ? `📴 Mất mạng – vẫn xem và nhập được${n ? ` · ${n} thay đổi chờ gửi` : ''}` : `⏳ Đang gửi ${n} thay đổi lên máy chủ…`;
  };
  addEventListener('online', () => { upd(); if (PENDING.n) toast('Đã có mạng lại – đang gửi các thay đổi đã nhập khi mất mạng.'); });
  addEventListener('offline', () => { upd(); toast('Mất mạng: dữ liệu đã tải vẫn xem được, thay đổi sẽ tự gửi khi có mạng.', 5000); });
  addEventListener('cloud-pending', upd);
  addEventListener('cloud-write-error', e => toast('Một thay đổi nhập lúc mất mạng không lưu được lên máy chủ: ' + (e.detail?.message || e.detail), 8000));
  upd();
  // nút "Cài ứng dụng" (Chrome / Edge / Android); iPhone: Chia sẻ → Thêm vào MH chính
  let ev = null; const btn = document.createElement('button'); btn.id = 'installBtn'; btn.className = 'btn sm'; btn.hidden = true; btn.textContent = '📲 Cài ứng dụng'; btn.title = 'Cài lên màn hình chính / máy tính, mở như ứng dụng riêng';
  document.body.appendChild(btn);
  addEventListener('beforeinstallprompt', e => { e.preventDefault(); ev = e; if (!localStorage.getItem('pwa-no')) btn.hidden = false; });
  btn.onclick = async () => { if (!ev) return; ev.prompt(); const r = await ev.userChoice.catch(() => null); if (r?.outcome !== 'accepted') localStorage.setItem('pwa-no', '1'); btn.hidden = true; ev = null; };
  addEventListener('appinstalled', () => { btn.hidden = true; toast('Đã cài ứng dụng.'); });
})();
// in sau khi trang in đã dựng xong – gọi từ trang mẹ để tương thích Content-Security-Policy (không dùng script nội tuyến)
function printLater(w) { setTimeout(() => { try { w.focus(); w.print(); } catch (e) { } }, 350); }
