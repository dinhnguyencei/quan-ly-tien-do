// ================================================================ 6.11 – ẢNH / TỆP ĐÍNH KÈM (hạng mục D)
// Nén trên máy (cạnh dài ≤ 1600 px, ≤ 300 KB, giữ ngày giờ chụp) → Apps Script Web App (kiểm tra Firebase ID token)
// → Google Drive công ty theo Dự án / Loại / Công trình / Mã → Firestore attachments/{id} chỉ lưu liên kết.
// Mất sóng: tệp đã nén nằm trong IndexedDB (hàng đợi), tự tải lên khi có mạng / mở lại ứng dụng.
// Đính kèm cho: comp (cấu kiện), sample (phép thử), equip (thiết bị – giấy hiệu chuẩn), staff (chứng chỉ), bbnt (biên bản nghiệm thu).
import { setHTML } from './ui/html';

let E = null, CFG = null, BUSY = false;
const DBN = 'qltd-attach', ST = 'q', MAXE = 1600, MAXB = 300 * 1024;
export function initAttach(env) { E = env; addEventListener('online', () => flush()); setTimeout(() => flush(), 8000); }
const esc = s => E.esc(s);
import { attKey as keyOf } from './ui/attach-panel.js';
export { keyOf };
// cấu kiện, biên bản nghiệm thu: thuộc dự án (quyền xem dự án) · thiết bị, nhân sự, phép thử: thuộc PTN
export const PROJ_KINDS = ['comp', 'bbnt'];
export const colOf = (kind, pid) => PROJ_KINDS.includes(kind) ? `projects/${pid}/attachments` : kind === 'staff' ? 'staffAttachments' : 'ptnAttachments';

// ---------------------------------------------------------------- IndexedDB hàng đợi
function db() { return new Promise((ok, no) => { const r = indexedDB.open(DBN, 1); r.onupgradeneeded = () => r.result.createObjectStore(ST, { keyPath: 'id' }); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); }); }
async function tx(mode, fn) { const d = await db(); return new Promise((ok, no) => { const t = d.transaction(ST, mode), s = t.objectStore(ST), r = fn(s); t.oncomplete = () => ok(r?.result); t.onerror = () => no(t.error); }); }
const qAll = () => tx('readonly', s => s.getAll());
const qPut = job => tx('readwrite', s => s.put(job));
const qDel = id => tx('readwrite', s => s.delete(id));
// cờ "còn tệp chờ" trên máy → lần mở ứng dụng sau tự nạp mô-đun và tải lên tiếp
async function markPend() { try { const n = (await qAll()).length; if (n) localStorage.setItem('att-pend', String(n)); else localStorage.removeItem('att-pend'); } catch (e) { } }
export async function pendingCount() { try { return (await qAll()).length; } catch (e) { return 0; } }

// ---------------------------------------------------------------- nén ảnh, ngày chụp
// ngày giờ chụp từ EXIF DateTimeOriginal (JPEG) – không có thì lấy ngày sửa tệp
async function takenAt(file) {
  try {
    if (file.type !== 'image/jpeg') return file.lastModified || Date.now();
    const b = new DataView(await file.slice(0, 128 * 1024).arrayBuffer());
    if (b.getUint16(0) !== 0xFFD8) return file.lastModified;
    let o = 2;
    while (o < b.byteLength - 4) {
      const m = b.getUint16(o), len = b.getUint16(o + 2);
      if (m === 0xFFE1 && b.getUint32(o + 4) === 0x45786966) {          // "Exif"
        const t = o + 10, le = b.getUint16(t) === 0x4949, g16 = p => b.getUint16(p, le), g32 = p => b.getUint32(p, le);
        const tag = (ifd, want) => { const n = g16(t + ifd); for (let i = 0; i < n; i++) { const e = t + ifd + 2 + i * 12; if (g16(e) === want) return g32(e + 8); } return 0; };
        const exif = tag(g32(t + 4), 0x8769); if (!exif) break;
        const p = tag(exif, 0x9003); if (!p) break;                       // DateTimeOriginal "YYYY:MM:DD HH:MM:SS"
        let s = ''; for (let i = 0; i < 19; i++) s += String.fromCharCode(b.getUint8(t + p + i));
        const m2 = /^(\d{4}):(\d{2}):(\d{2}) (\d{2}):(\d{2}):(\d{2})$/.exec(s); if (m2) return new Date(+m2[1], m2[2] - 1, +m2[3], +m2[4], +m2[5], +m2[6]).getTime();
        break;
      }
      o += 2 + len;
    }
  } catch (e) { }
  return file.lastModified || Date.now();
}
export async function compress(file) {
  if (file.type === 'application/pdf') { if (file.size > 8 * 1024 * 1024) throw new Error('PDF lớn hơn 8 MB'); return { blob: file, mime: file.type, taken: file.lastModified || Date.now() }; }
  if (!/^image\//.test(file.type)) throw new Error('Chỉ nhận ảnh hoặc PDF');
  const taken = await takenAt(file);
  const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
  const k = Math.min(1, MAXE / Math.max(bmp.width, bmp.height)), w = Math.round(bmp.width * k), h = Math.round(bmp.height * k);
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h; cv.getContext('2d').drawImage(bmp, 0, 0, w, h); bmp.close?.();
  let q = 0.82, blob;
  for (let i = 0; i < 7; i++) { blob = await new Promise(r => cv.toBlob(r, 'image/jpeg', q)); if (blob.size <= MAXB) break; q -= 0.08; }
  return { blob, mime: 'image/jpeg', taken, w, h };
}
const b64 = blob => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1]); r.onerror = () => no(r.error); r.readAsDataURL(blob); });

// ---------------------------------------------------------------- cấu hình (meta/attach – quản trị đặt URL Web App)
async function cfg() { if (CFG) return CFG; CFG = (await E.CLOUD().get('meta/attach').catch(() => null)) || {}; return CFG; }
export const resetCfg = () => { CFG = null; };

// ---------------------------------------------------------------- thêm tệp → hàng đợi → tải lên
export async function addFiles(files, ctx) {
  const c = await cfg(); if (!c.url) { E.toast('Chưa bật lưu ảnh: quản trị đặt địa chỉ Apps Script ở Cài đặt → Ảnh / tệp đính kèm.', 6000); return 0; }
  let n = 0;
  for (const f of files) {
    try {
      const z = await compress(f);
      await qPut({ id: 'a' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7), ...ctx, by: E.ME()?.email || '', blob: z.blob, mime: z.mime, taken: z.taken, size: z.blob.size, orig: f.name, tries: 0 });
      n++;
    } catch (e) { E.toast(`${f.name}: ${e.message}`, 5000); }
  }
  if (n) { markPend(); E.toast(`Đã nhận ${n} tệp – đang tải lên${navigator.onLine ? '' : ' khi có mạng'}…`, 3000); refreshPanels(); flush(); }
  return n;
}
export async function flush() {
  if (BUSY || !navigator.onLine || !E?.ONLINE()) return;
  BUSY = true;
  try {
    const c = await cfg(); if (!c.url) return;
    for (const j of await qAll()) {
      if (j.by && j.by !== E.ME()?.email) continue;                       // tệp của người khác trên máy dùng chung: đợi người đó
      try {
        const token = await E.CLOUD().idToken();
        const r = await fetch(c.url, { method: 'POST', redirect: 'follow', headers: { 'Content-Type': 'text/plain;charset=utf-8' },
          body: JSON.stringify({ idToken: token, pid: j.pid, projectName: j.projectName, kind: j.kind, item: j.itemName || '', ref: j.ref, mime: j.mime, data: await b64(j.blob), takenAt: j.taken, note: j.note || '' }) });
        const x = await r.json();
        if (!x.ok) throw new Error(x.error || 'lỗi Apps Script');
        const id = j.id;
        await E.CLOUD().set(`${colOf(j.kind, j.pid)}/${id}`, { key: keyOf(j.pid, j.kind, j.ref), pid: j.pid, kind: j.kind, ref: j.ref, item: j.item || '', name: x.name, fileId: x.fileId, url: x.url,
          thumb: x.thumb || '', mime: j.mime, size: x.size || j.size, takenAt: new Date(j.taken).toISOString(), by: (E.ME()?.email || '').toLowerCase(), note: j.note || '' });
        await qDel(id); LIST.delete(keyOf(j.pid, j.kind, j.ref));
      } catch (e) {
        j.tries = (j.tries || 0) + 1; j.err = String(e.message || e).slice(0, 200); await qPut(j);
        if (j.tries >= 3 && j.tries % 3 === 0) E.toast('Chưa tải được tệp lên: ' + j.err, 6000);
        if (/hợp lệ|hết hạn|phép/.test(j.err)) break;
      }
    }
  } finally { BUSY = false; markPend(); refreshPanels(); }
}

// ---------------------------------------------------------------- khung hiển thị (gắn vào hồ sơ cấu kiện, thiết bị, mẫu…)
const LIST = new Map();   // key → { list, at }
export async function refreshPanels() {
  const els = document.querySelectorAll('.att[data-att]'); if (!els.length) return;
  const c = await cfg().catch(() => ({}));
  if (!c.url) {   // chưa bật: không đọc danh sách (không tốn lượt đọc), ẩn nút thêm
    for (const el of els) { el.querySelector('.att-add')?.remove(); const box = el.querySelector('.att-l'); if (box) setHTML(box, '<span class="small muted">Chức năng đính kèm chưa bật (quản trị: Cài đặt → 📎 Ảnh / tệp đính kèm).</span>'); }
    return;
  }
  for (const el of els) {
    const k = el.dataset.att, ctx = JSON.parse(el.dataset.ctx);
    let L = LIST.get(k);
    if (!L || Date.now() - L.at > 60000) {
      try { L = { list: (await E.CLOUD().queryCol(colOf(ctx.kind, ctx.pid), 'key', k)).filter(a => !a.deleted), at: Date.now() }; } catch (e) { L = { list: [], at: Date.now(), err: e.code === 'permission-denied' ? 'chưa có quyền xem' : e.message }; }
      LIST.set(k, L);
    }
    const Q = (await qAll().catch(() => [])).filter(j => keyOf(j.pid, j.kind, j.ref) === k);
    const box = el.querySelector('.att-l'), me = (E.ME()?.email || '').toLowerCase(); if (!box) continue;
    setHTML(box, `${L.list.sort((a, b) => (b.takenAt || '').localeCompare(a.takenAt || '')).map(a => `<a class="att-i" href="${esc(a.url)}" target="_blank" rel="noopener" title="${esc(a.name)} · ${esc(a.by)} · ${esc(E.fmtDate((a.takenAt || '').slice(0, 10)))}">
        ${a.thumb ? `<img src="${esc(a.thumb)}" alt="${esc(a.name)}" loading="lazy" referrerpolicy="no-referrer" width="96" height="72">` : '<span class="att-pdf">PDF</span>'}<small>${esc(E.fmtDate((a.takenAt || '').slice(0, 10)))}${a.by === me ? ` <button class="att-x" data-act="attDel" data-col="${esc(colOf(ctx.kind, ctx.pid))}" data-id="${esc(a.id)}" title="Gỡ tệp này (tệp vẫn còn trên Drive)" aria-label="Gỡ tệp">✕</button>` : ''}</small></a>`).join('')}
      ${Q.map(j => `<span class="att-i att-q" title="${esc(j.err || 'Chờ tải lên')}"><span class="att-pdf">${j.err ? '⚠' : '⏳'}</span><small>${j.err ? 'lỗi – thử lại' : 'chờ tải lên'}</small></span>`).join('')}
      ${!L.list.length && !Q.length ? `<span class="small muted">${L.err ? 'Không đọc được danh sách: ' + esc(L.err) : 'Chưa có tệp.'}</span>` : ''}`);
  }
}
export function attachChange(t) {
  if (!t.matches?.('[data-att-in]')) return false;
  const el = t.closest('.att'), ctx = JSON.parse(el.dataset.ctx);
  const files = [...t.files]; t.value = '';
  if (files.length) addFiles(files, ctx).then(() => LIST.delete(el.dataset.att));
  return true;
}

// gỡ tệp (xóa mềm): ẩn khỏi ứng dụng, tệp vẫn ở Drive; luật chỉ cho người tải lên / người quản lý
export async function attDel(a) {
  if (!confirm('Gỡ tệp này khỏi hồ sơ? (Tệp vẫn còn trong Google Drive công ty.)')) return;
  try { await E.CLOUD().merge(`${a.dataset.col}/${a.dataset.id}`, { deleted: true, delBy: (E.ME()?.email || '').toLowerCase() }); LIST.clear(); refreshPanels(); E.toast('Đã gỡ tệp.'); }
  catch (e) { E.toast('Không gỡ được: ' + e.message, 5000); }
}
