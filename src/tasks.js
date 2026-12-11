import { can } from './perms.ts';
// ================================================================ CÔNG VIỆC CẦN XỬ LÝ (v5.27) – trung tâm cảnh báo
// Cảnh báo luôn được TÍNH LẠI từ dữ liệu gốc (tiến độ cọc, chứng chỉ, hiệu chuẩn, điều chuyển, lịch nén mẫu) → không lệch số liệu.
// Collection tasks/{key} chỉ lưu phần người dùng ghi: người xử lý, ghi chú, đã xử lý (ai, lúc nào), hoãn nhắc đến ngày.
// key = loại + đối tượng + hạn → gia hạn / hiệu chuẩn lại sinh việc mới, việc cũ tự biến mất.
import { staffWarnings, staffData, staffEnsure } from './staff.js';
import { equipWarnings, equipEnsure } from './equipment.js';
import { sampleWarnings, samplesEnsure } from './samples.js';
import { paymentWarnings, paymentsEnsure } from './payments.js';
import { ptnInfoWarnings, ptnInfoEnsure } from './ptnhome.js';
import { setHTML, insertHTML } from './ui/html';
import { syncCol, idbGet, idbSet } from './data/sync';
let C = null;
const TK = { rec: {}, loaded: false, loading: false, src: '', lv: '', who: '', st: 'open', q: '', unsub: null };
const LS = 'ptn-db';
const today = () => C.todayISO();
const daysTo = d => Math.round((Date.parse(d) - Date.parse(today())) / 864e5);
const esc = s => C.esc(s ?? '');
const keyOf = s => s.normalize('NFC').replace(/[\/#\[\]\s.]+/g, '_').slice(0, 300);
export function initTasks(ctx) { C = ctx; }
export const SRC_OLD = { coc: '🔩 Thí nghiệm cọc', kd: '❌ Không đạt', trinhtu: '🧱 Trình tự thi công', nhathau: '👷 Nhà thầu chậm', mau: '🧪 Nén mẫu bê tông', chungchi: '🎓 Chứng chỉ nhân sự', hieuchuan: '📏 Hiệu chuẩn thiết bị', hong: '🛠 Thiết bị hỏng', dieuchuyen: '🚚 Điều chuyển', thanhtoan: '💰 Thanh toán', hoso: '🏛 Hồ sơ PTN' };
export const SRC = { sieuam: 'Cọc cần siêu âm', pda: 'Cọc cần thí nghiệm PDA', khoanmun: 'Cọc cần khoan mùn', hieuchuan: 'Hiệu chuẩn thiết bị' };
const LV = { red: ['🔴', 'Quá hạn'], orange: ['🟠', 'Đến hạn ≤ 7 ngày'], yellow: ['🟡', 'Sắp đến hạn ≤ 30 ngày'] };
const byDays = d => d == null ? 'yellow' : d < 0 ? 'red' : d <= 7 ? 'orange' : 'yellow';

function load() {
  if (TK.loaded || TK.loading) return;
  if (!C.ONLINE()) { try { TK.rec = (JSON.parse(localStorage.getItem(LS) || '{}').tasks) || {}; } catch (e) { TK.rec = {}; } TK.loaded = true; return; }
  TK.loading = true;
  TK.unsub = syncCol(C.CLOUD(), 'tasks', L => { TK.rec = Object.fromEntries(L.map(x => [x.id, x])); TK.loaded = true; TK.loading = false; C.rerender('tasks'); C.badge(); }, () => { TK.loaded = true; TK.loading = false; C.rerender('tasks'); });
}
async function save(key, patch) {
  const me = C.ME() || {}, r = { ...(TK.rec[key] || {}), ...patch, updatedAt: new Date().toISOString(), updatedBy: me.email || 'local' };
  TK.rec[key] = { ...r, id: key };
  if (!C.ONLINE()) { let db = {}; try { db = JSON.parse(localStorage.getItem(LS) || '{}'); } catch (e) { } (db.tasks ||= {})[key] = r; localStorage.setItem(LS, JSON.stringify(db)); return; }
  const d = { ...r }; delete d.id; await C.CLOUD().set('tasks/' + key, d);
  try { await C.CLOUD().addLogs([{ uid: me.uid, email: me.email || '', name: me.name || '', col: 'tasks', docId: key, before: '', after: JSON.stringify(patch).slice(0, 2000) }], 'auditLogs'); } catch (e) { }
}

// ---------------------------------------------------------------- gom cảnh báo
export function collectTasks() {
  if (!C) return [];
  staffEnsure(); equipEnsure(); samplesEnsure(); paymentsEnsure(); ptnInfoEnsure();
  const out = [], pid = C.PID(), pn = C.projShort(pid);
  // v5.39 (đợt 12/2026): chỉ giữ cảnh báo quan trọng – cọc cần siêu âm, cọc cần PDA, cọc cần khoan mùn (dự án đang mở)
  // và thiết bị sắp đến hạn / quá hạn hiệu chuẩn. Bỏ cảnh báo nén mẫu, trình tự, nhà thầu, chứng chỉ, thanh toán…
  const KIND = { sa: 'sieuam', pda: 'pda', km: 'khoanmun' };
  for (const w of C.bridgeWarnings()) {
    if (!KIND[w.type]) continue;
    const d = w.due ? daysTo(w.due) : null, lv = w.level === 'late' || (d != null && d < 0) ? 'red' : byDays(d ?? 30);
    out.push({ key: keyOf(`${w.type}:${pid}:${w.bridge}:${w.loc}:${w.due || ''}`), src: KIND[w.type], level: lv, title: w.text, item: C.bname(w.bridge), code: w.loc || '', detail: w.type === 'km' ? (w.sub || '') : '', proj: pid, projN: pn, due: w.due || '', days: d, go: { kind: 'bridge', id: w.bridge, type: w.type, loc: w.loc } });
  }
  for (const w of equipWarnings()) {
    if (w.kind !== 'cal') continue;
    out.push({ key: keyOf(`cal:${w.id || ''}:${w.due || ''}`), src: 'hieuchuan', level: w.level === 'late' ? 'red' : byDays(w.days), title: w.text, item: 'Thiết bị', code: w.id || '', detail: '', proj: w.proj || '', projN: w.proj ? C.projShort(w.proj) : 'Phòng thí nghiệm', due: w.due || '', days: w.days ?? null, go: { kind: 'equip', id: w.id } });
  }
  const t = today();
  for (const x of out) { const r = TK.rec[x.key] || {}; x.rec = r; x.state = r.doneAt ? 'done' : r.snoozeUntil && r.snoozeUntil > t ? 'snoozed' : 'open'; }
  const R = { red: 0, orange: 1, yellow: 2 };
  return out.sort((a, b) => R[a.level] - R[b.level] || (a.due || '9').localeCompare(b.due || '9'));
}
// chuông thông báo: số cảnh báo đang mở đã quá hạn hoặc đến hạn trong 7 ngày (chỉ 4 loại trên)
export function openRedCount() { try { load(); return collectTasks().filter(x => x.state === 'open' && (x.level === 'red' || x.level === 'orange')).length; } catch (e) { return 0; } }

// ---------------------------------------------------------------- giao diện
export function renderTasks() {
  const host = C.$('#tab-tasks'); if (!host) return;
  if (!can('tasks.r')) { setHTML(host, '<div class="card"><p class="muted">Bạn chưa được cấp quyền xem Công việc cần xử lý.</p></div>'); return; }
  load();
  const all = collectTasks(), people = staffData().list.filter(s => s.trangThai !== 'left').sort((a, b) => a.hoTen.localeCompare(b.hoTen, 'vi'));
  const L = all.filter(x => (!TK.src || x.src === TK.src) && (!TK.lv || x.level === TK.lv) && (!TK.who || (x.rec.assignee || '') === (TK.who === '_none' ? '' : TK.who)) && (TK.st === 'all' || x.state === TK.st)
    && (!TK.q || `${x.title} ${x.detail} ${x.rec.note || ''}`.toLowerCase().includes(TK.q.toLowerCase())));
  const open = all.filter(x => x.state === 'open'), n = k => open.filter(x => x.level === k).length;
  const who = id => people.find(p => p.id === id);
  const row = x => `<div class="tk-row tk-${x.level} ${x.state !== 'open' ? 'tk-off' : ''}">
    <div class="tk-ic" title="${LV[x.level][1]}">${LV[x.level][0]}</div>
    <div class="tk-main"><div class="tk-t">${esc(x.title)}</div><div class="tk-m"><span class="tk-src">${SRC[x.src]}</span> · Dự án: <b>${esc(x.projN)}</b> · ${x.src === 'hieuchuan' ? 'Thiết bị' : 'Hạng mục'}: <b>${esc(x.item || '')}</b>${x.code ? ` · Mã: <b>${esc(x.code)}</b>` : ''}${x.due ? ` · Hạn: <b>${C.fmtDate(x.due)}</b>` : ''}${x.days != null ? ` · <b class="${x.days < 0 ? 'tk-late' : ''}">${x.days < 0 ? 'quá hạn ' + -x.days + ' ngày' : x.days === 0 ? 'đến hạn hôm nay' : 'còn ' + x.days + ' ngày'}</b>` : ''}${x.detail ? ` · <span class="muted">${esc(x.detail)}</span>` : ''}</div>
      ${x.state === 'done' ? `<div class="tk-m ok">✔ Đã xử lý bởi ${esc(x.rec.doneBy)} lúc ${new Date(x.rec.doneAt).toLocaleString('vi-VN')}</div>` : x.state === 'snoozed' ? `<div class="tk-m">⏰ Hoãn nhắc đến ${C.fmtDate(x.rec.snoozeUntil)}</div>` : ''}
      <div class="tk-act"><select data-tkwho="${esc(x.key)}"><option value="">– Giao cho –</option>${people.map(p => `<option value="${esc(p.id)}" ${x.rec.assignee === p.id ? 'selected' : ''}>${esc(p.hoTen)}</option>`).join('')}</select>
      <input data-tknote="${esc(x.key)}" value="${esc(x.rec.note || '')}" placeholder="Ghi chú xử lý…">
      ${x.state === 'done' ? `<button class="btn xs ghost" data-act="tkReopen" data-k="${esc(x.key)}">↺ Mở lại</button>` : `<button class="btn xs" data-act="tkDone" data-k="${esc(x.key)}">✔ Đã xử lý</button><button class="btn xs ghost" data-act="tkSnooze" data-k="${esc(x.key)}" data-d="1">⏰ 1 ngày</button><button class="btn xs ghost" data-act="tkSnooze" data-k="${esc(x.key)}" data-d="7">7 ngày</button>`}
      <button class="btn xs ghost" data-act="tkGo" data-k="${esc(x.key)}">→ Mở</button></div></div></div>`;
  setHTML(host, `
  <div class="kpis">
    ${['red', 'orange', 'yellow'].map(k => `<div class="kpi ${k === 'red' && n(k) ? 'bad' : k === 'orange' && n(k) ? 'warn' : ''}" data-act="tkLv" data-k="${k}" style="cursor:pointer"><b>${LV[k][0]} ${n(k)}</b><span>${LV[k][1]}</span></div>`).join('')}
    <div class="kpi"><b>${all.filter(x => x.state === 'done').length}</b><span>đã xử lý</span></div>
  </div>
  <div class="filters">
    <input type="search" id="tkQ" placeholder="Tìm nội dung, ghi chú…" value="${esc(TK.q)}">
    <select id="tkSrc"><option value="">Mọi loại</option>${Object.entries(SRC).map(([k, v]) => `<option value="${k}" ${TK.src === k ? 'selected' : ''}>${v} (${all.filter(x => x.src === k && x.state === 'open').length})</option>`).join('')}</select>
    <select id="tkLv"><option value="">Mọi mức</option>${Object.entries(LV).map(([k, v]) => `<option value="${k}" ${TK.lv === k ? 'selected' : ''}>${v[0]} ${v[1]}</option>`).join('')}</select>
    <select id="tkWho"><option value="">Mọi người xử lý</option><option value="_none" ${TK.who === '_none' ? 'selected' : ''}>Chưa giao</option>${people.map(p => `<option value="${esc(p.id)}" ${TK.who === p.id ? 'selected' : ''}>${esc(p.hoTen)}</option>`).join('')}</select>
    <span class="seg">${[['open', 'Cần xử lý'], ['snoozed', 'Đang hoãn'], ['done', 'Đã xử lý'], ['all', 'Tất cả']].map(([k, t]) => `<button class="btn sm ${TK.st === k ? '' : 'ghost'}" data-act="tkSt" data-k="${k}">${t}</button>`).join('')}</span>
  </div>
  <p class="small muted">Chỉ hiện cảnh báo quan trọng: cọc cần siêu âm (6 ngày sau cọc cuối của mố / trụ), cọc cần thí nghiệm PDA (21 ngày sau cọc đầu, các cọc được chọn), cọc cần khoan mùn – dự án đang mở (<b>${esc(C.projShort(C.PID()))}</b>, đổi ở ô Dự án); và thiết bị sắp đến hạn / quá hạn hiệu chuẩn (toàn phòng thí nghiệm). Cảnh báo tự mất khi số liệu được cập nhật. Bấm "Mở" để đến đúng chỗ cập nhật.</p>
  <div class="tk-list">${L.map(row).join('') || `<div class="card"><p class="muted">${TK.st === 'open' ? '✔ Không có việc cần xử lý.' : 'Không có mục phù hợp.'}</p></div>`}</div>`);
}

// ---------------------------------------------------------------- sự kiện
export function tasksClick(a) {
  const k = a.dataset.act; if (!/^tk/.test(k)) return false;
  const key = a.dataset.k, me = C.ME() || {};
  if (['tkDone', 'tkReopen', 'tkSnooze'].includes(k) && !can('tasks.w')) { C.toast('Bạn chỉ có quyền xem.'); return true; }
  switch (k) {
    case 'tkSt': TK.st = a.dataset.k; break;
    case 'tkLv': TK.lv = TK.lv === a.dataset.k ? '' : a.dataset.k; TK.st = 'open'; break;
    case 'tkDone': save(key, { doneAt: new Date().toISOString(), doneBy: me.name || me.email || 'local', snoozeUntil: '' }).then(() => { C.rerender('tasks'); C.badge(); C.toast('Đã đánh dấu đã xử lý'); }); return true;
    case 'tkReopen': save(key, { doneAt: '', doneBy: '' }).then(() => { C.rerender('tasks'); C.badge(); }); return true;
    case 'tkSnooze': { const d = new Date(Date.parse(today()) + +a.dataset.d * 864e5).toISOString().slice(0, 10); save(key, { snoozeUntil: d }).then(() => { C.rerender('tasks'); C.badge(); C.toast('Hoãn nhắc đến ' + C.fmtDate(d)); }); return true; }
    case 'tkGo': { const x = collectTasks().find(z => z.key === key); if (x) C.goTo(x.go); return true; }
    default: return false;
  }
  C.rerender('tasks'); return true;
}
export function tasksChange(t) {
  if (t.dataset.tkwho != null && !can('tasks.w')) { C.toast('Bạn chỉ có quyền xem.'); return true; }
  if (t.dataset.tkwho != null) { save(t.dataset.tkwho, { assignee: t.value }).then(() => C.toast(t.value ? 'Đã giao việc' : 'Đã bỏ giao')); return true; }
  if (t.dataset.tknote != null && !can('tasks.w')) return true;
  if (t.dataset.tknote != null) { save(t.dataset.tknote, { note: t.value.trim() }); return true; }
  const m = { tkSrc: 'src', tkLv: 'lv', tkWho: 'who' }[t.id]; if (!m) return false;
  TK[m] = t.value; C.rerender('tasks'); return true;
}
export function tasksInput(t) {
  if (t.id !== 'tkQ') return false;
  TK.q = t.value; const p = t.selectionStart; C.rerender('tasks'); const n = C.$('#tkQ'); if (n) { n.focus(); n.setSelectionRange(p, p); } return true;
}
