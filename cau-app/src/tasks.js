import { can } from './perms.js';
// ================================================================ CÔNG VIỆC CẦN XỬ LÝ (v5.27) – trung tâm cảnh báo
// Cảnh báo luôn được TÍNH LẠI từ dữ liệu gốc (tiến độ cọc, chứng chỉ, hiệu chuẩn, điều chuyển, lịch nén mẫu) → không lệch số liệu.
// Collection tasks/{key} chỉ lưu phần người dùng ghi: người xử lý, ghi chú, đã xử lý (ai, lúc nào), hoãn nhắc đến ngày.
// key = loại + đối tượng + hạn → gia hạn / hiệu chuẩn lại sinh việc mới, việc cũ tự biến mất.
import { staffWarnings, staffData, staffEnsure } from './staff.js';
import { equipWarnings, equipEnsure } from './equipment.js';
import { sampleWarnings, samplesEnsure } from './samples.js';
import { paymentWarnings, paymentsEnsure } from './payments.js';
import { ptnInfoWarnings, ptnInfoEnsure } from './ptnhome.js';
let C = null;
const TK = { rec: {}, loaded: false, loading: false, src: '', lv: '', who: '', st: 'open', q: '', unsub: null };
const LS = 'ptn-db';
const today = () => C.todayISO();
const daysTo = d => Math.round((Date.parse(d) - Date.parse(today())) / 864e5);
const esc = s => C.esc(s ?? '');
const keyOf = s => s.normalize('NFC').replace(/[\/#\[\]\s.]+/g, '_').slice(0, 300);
export function initTasks(ctx) { C = ctx; }
export const SRC = { coc: '🔩 Thí nghiệm cọc', kd: '❌ Không đạt', trinhtu: '🧱 Trình tự thi công', nhathau: '👷 Nhà thầu chậm', mau: '🧪 Nén mẫu bê tông', chungchi: '🎓 Chứng chỉ nhân sự', hieuchuan: '📏 Hiệu chuẩn thiết bị', hong: '🛠 Thiết bị hỏng', dieuchuyen: '🚚 Điều chuyển', thanhtoan: '💰 Thanh toán', hoso: '🏛 Hồ sơ PTN' };
const LV = { red: ['🔴', 'Quá hạn'], orange: ['🟠', 'Đến hạn ≤ 7 ngày'], yellow: ['🟡', 'Sắp đến hạn ≤ 30 ngày'] };
const byDays = d => d == null ? 'yellow' : d < 0 ? 'red' : d <= 7 ? 'orange' : 'yellow';

function load() {
  if (TK.loaded || TK.loading) return;
  if (!C.ONLINE()) { try { TK.rec = (JSON.parse(localStorage.getItem(LS) || '{}').tasks) || {}; } catch (e) { TK.rec = {}; } TK.loaded = true; return; }
  TK.loading = true;
  TK.unsub = C.CLOUD().watchCol('tasks', L => { TK.rec = Object.fromEntries(L.map(x => [x.id, x])); TK.loaded = true; TK.loading = false; C.rerender('tasks'); C.badge(); }, () => { TK.loaded = true; TK.loading = false; C.rerender('tasks'); });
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
  // dự án đang mở: thí nghiệm cọc (SA / PDA / khoan mùn / Không đạt), trình tự, nhà thầu, lịch nén mẫu
  for (const w of C.bridgeWarnings()) out.push({ key: keyOf(`${w.type}:${pid}:${w.bridge}:${w.loc}:${w.type === 'kd' ? w.text : w.due || ''}`), src: w.type === 'kd' ? 'kd' : 'coc', level: w.type === 'kd' || w.level === 'late' ? 'red' : byDays(w.due ? daysTo(w.due) : 30), title: `${C.bname(w.bridge)} · ${w.text}`, detail: w.sub || '', proj: pid, projN: pn, due: w.due || '', go: { kind: 'bridge', id: w.bridge } });
  for (const w of C.seqWarnings()) out.push({ key: keyOf(`seq:${pid}:${w.id}:${w.text}`), src: 'trinhtu', level: w.level === 'late' ? 'red' : 'yellow', title: `${w.name} · ${w.text}`, detail: w.sub || '', proj: pid, projN: pn, go: { kind: 'lin', id: w.id } });
  for (const w of C.ctrWarns()) out.push({ key: keyOf(`ctr:${pid}:${w.text}`), src: 'nhathau', level: w.level === 'late' ? 'red' : 'orange', title: w.text, detail: '', proj: pid, projN: pn, go: { kind: 'tab', id: 'summary' } });
  for (const g of C.concreteDue()) out.push({ key: keyOf(`mau:${pid}:${g.id}:${g.d}:${g.age}`), src: 'mau', level: g.d === today() ? 'orange' : 'yellow', title: `${g.name}: ${g.n} mẫu đến tuổi nén ${g.age} ngày – ${C.fmtDate(g.d)}`, detail: g.codes, proj: pid, projN: pn, due: g.d, go: { kind: 'tab', id: 'daily', bridge: g.id } });
  // sổ nhận mẫu (mọi dự án): quá hạn chưa có kết quả, không đạt chưa xử lý, chờ duyệt
  for (const w of sampleWarnings()) out.push({ key: keyOf(`smp:${w.kind}:${w.id}:${w.due || ''}`), src: w.kind === 'kd' ? 'kd' : 'mau', level: w.level === 'late' ? 'red' : byDays(w.days), title: w.text, detail: w.kind === 'review' ? 'Duyệt và phát hành phiếu kết quả' : '', proj: w.proj, projN: C.projShort(w.proj), due: w.due || '', go: { kind: 'sample', id: w.id } });
  for (const w of ptnInfoWarnings()) out.push({ key: keyOf(`las:${w.due}`), src: 'hoso', level: w.level === 'late' ? 'red' : 'orange', title: w.text, detail: '', proj: '', projN: 'PTN', due: w.due, go: { kind: 'tab', id: 'ptnhome' } });
  for (const w of paymentWarnings()) out.push({ key: keyOf(`pay:${w.kind}:${w.id}`), src: 'thanhtoan', level: w.level === 'late' ? 'red' : byDays(w.days), title: w.text, detail: '', proj: w.proj, projN: C.projShort(w.proj), due: '', go: w.kind === 'pending' ? { kind: 'tab', id: 'pay' } : { kind: 'pay', id: w.id } });
  // toàn PTN: chứng chỉ, thiết bị
  for (const w of staffWarnings()) out.push({ key: keyOf(`cert:${w.maNV}:${w.text}`), src: 'chungchi', level: w.level === 'late' ? 'red' : /chưa có ngày hết hạn/.test(w.text) ? 'yellow' : byDays(w.days), title: w.text, detail: 'Cần thi / cấp lại chứng chỉ', proj: w.proj || '', projN: w.proj ? C.projShort(w.proj) : 'PTN', due: w.due || '', go: { kind: 'staff', id: w.maNV } });
  for (const w of equipWarnings()) out.push({ key: keyOf(`${w.kind}:${w.id || ''}:${w.text}`), src: { cal: 'hieuchuan', broken: 'hong', transfer: 'dieuchuyen' }[w.kind], level: w.kind === 'cal' ? (w.level === 'late' ? 'red' : byDays(w.days)) : w.level === 'late' ? 'red' : 'orange', title: w.text, detail: '', proj: w.proj || '', projN: w.proj ? C.locName(w.proj) : 'PTN', due: w.due || '', go: w.kind === 'transfer' ? { kind: 'equipTr' } : { kind: 'equip', id: w.id } });
  const t = today();
  for (const x of out) { const r = TK.rec[x.key] || {}; x.rec = r; x.state = r.doneAt ? 'done' : r.snoozeUntil && r.snoozeUntil > t ? 'snoozed' : 'open'; }
  const R = { red: 0, orange: 1, yellow: 2 };
  return out.sort((a, b) => R[a.level] - R[b.level] || (a.due || '9').localeCompare(b.due || '9'));
}
export function openRedCount() { try { load(); return collectTasks().filter(x => x.state === 'open' && x.level === 'red').length; } catch (e) { return 0; } }

// ---------------------------------------------------------------- giao diện
export function renderTasks() {
  const host = C.$('#tab-tasks'); if (!host) return;
  if (!can('tasks.r')) { host.innerHTML = '<div class="card"><p class="muted">Bạn chưa được cấp quyền xem Công việc cần xử lý.</p></div>'; return; }
  load();
  const all = collectTasks(), people = staffData().list.filter(s => s.trangThai !== 'left').sort((a, b) => a.hoTen.localeCompare(b.hoTen, 'vi'));
  const L = all.filter(x => (!TK.src || x.src === TK.src) && (!TK.lv || x.level === TK.lv) && (!TK.who || (x.rec.assignee || '') === (TK.who === '_none' ? '' : TK.who)) && (TK.st === 'all' || x.state === TK.st)
    && (!TK.q || `${x.title} ${x.detail} ${x.rec.note || ''}`.toLowerCase().includes(TK.q.toLowerCase())));
  const open = all.filter(x => x.state === 'open'), n = k => open.filter(x => x.level === k).length;
  const who = id => people.find(p => p.id === id);
  const row = x => `<div class="tk-row tk-${x.level} ${x.state !== 'open' ? 'tk-off' : ''}">
    <div class="tk-ic" title="${LV[x.level][1]}">${LV[x.level][0]}</div>
    <div class="tk-main"><div class="tk-t">${esc(x.title)}</div><div class="tk-m"><span class="tk-src">${SRC[x.src]}</span> · ${esc(x.projN)}${x.due ? ` · hạn ${C.fmtDate(x.due)}` : ''}${x.detail ? ` · <span class="muted">${esc(x.detail)}</span>` : ''}</div>
      ${x.state === 'done' ? `<div class="tk-m ok">✔ Đã xử lý bởi ${esc(x.rec.doneBy)} lúc ${new Date(x.rec.doneAt).toLocaleString('vi-VN')}</div>` : x.state === 'snoozed' ? `<div class="tk-m">⏰ Hoãn nhắc đến ${C.fmtDate(x.rec.snoozeUntil)}</div>` : ''}
      <div class="tk-act"><select data-tkwho="${esc(x.key)}"><option value="">– Giao cho –</option>${people.map(p => `<option value="${esc(p.id)}" ${x.rec.assignee === p.id ? 'selected' : ''}>${esc(p.hoTen)}</option>`).join('')}</select>
      <input data-tknote="${esc(x.key)}" value="${esc(x.rec.note || '')}" placeholder="Ghi chú xử lý…">
      ${x.state === 'done' ? `<button class="btn xs ghost" data-act="tkReopen" data-k="${esc(x.key)}">↺ Mở lại</button>` : `<button class="btn xs" data-act="tkDone" data-k="${esc(x.key)}">✔ Đã xử lý</button><button class="btn xs ghost" data-act="tkSnooze" data-k="${esc(x.key)}" data-d="1">⏰ 1 ngày</button><button class="btn xs ghost" data-act="tkSnooze" data-k="${esc(x.key)}" data-d="7">7 ngày</button>`}
      <button class="btn xs ghost" data-act="tkGo" data-k="${esc(x.key)}">→ Mở</button></div></div></div>`;
  host.innerHTML = `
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
  <p class="small muted">Thí nghiệm cọc, trình tự, nhà thầu, lịch nén mẫu: dự án đang mở (<b>${esc(C.projShort(C.PID()))}</b> – đổi ở ô Dự án). Chứng chỉ, thiết bị, điều chuyển: toàn PTN. Cảnh báo tự mất khi số liệu được cập nhật (đã siêu âm, đã hiệu chuẩn lại…).</p>
  <div class="tk-list">${L.map(row).join('') || `<div class="card"><p class="muted">${TK.st === 'open' ? '✔ Không có việc cần xử lý.' : 'Không có mục phù hợp.'}</p></div>`}</div>`;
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
