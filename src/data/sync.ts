// 6.1 – ĐỒNG BỘ THEO PHẦN THAY ĐỔI cho các tập PTN (giảm lượt đọc Firestore)
// Trước 6.1: mỗi lần mở trang PTN, onSnapshot cả tập → đọc lại TOÀN BỘ tài liệu (≈ 1.500/lần).
// Từ 6.1:
//  1. Bộ đệm IndexedDB riêng cho từng (dự án Firebase, người dùng, tập dữ liệu) – hiện ngay khi mở trang, không tốn lượt đọc.
//  2. Tải đầy đủ tập chỉ khi chưa có bộ đệm hoặc bộ đệm quá FULL_DAYS ngày (để dọn tài liệu bị xóa cứng bởi bản cũ).
//  3. Sau đó chỉ lắng nghe tài liệu có _ts (giờ MÁY CHỦ, cloud-firebase.js tự gắn khi ghi) mới hơn lần đồng bộ trước.
//     → mỗi phiên đọc ≈ số tài liệu thay đổi (tối thiểu 1 lượt / tập).
//  Đăng xuất → xóa sạch bộ đệm trên máy (máy dùng chung ở trạm).
const DB_NAME = 'qltd-sync', STORE = 'cols', VER = 1;
export const FULL_DAYS = 7;
const MARGIN_MS = 5 * 60 * 1000;          // lùi 5 phút để không lọt tài liệu ghi sát thời điểm đồng bộ

type Doc = Record<string, any> & { id: string };
type Entry = { v: number; docs: Record<string, Doc>; last: number; full: number };

let dbp: Promise<IDBDatabase> | null = null;
function idb(): Promise<IDBDatabase> {
  return dbp ||= new Promise((res, rej) => {
    const r = indexedDB.open(DB_NAME, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE);
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  });
}
async function idbOp<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest): Promise<T | undefined> {
  try {
    const db = await idb();
    return await new Promise((res, rej) => { const q = fn(db.transaction(STORE, mode).objectStore(STORE)); q.onsuccess = () => res(q.result as T); q.onerror = () => rej(q.error); });
  } catch { return undefined; }           // trình duyệt chặn IndexedDB (ẩn danh…) → chạy không bộ đệm
}
export const idbGet = <T = any>(k: string) => idbOp<T>('readonly', s => s.get(k));
export const idbSet = (k: string, v: unknown) => idbOp('readwrite', s => s.put(v, k));
/** Xóa toàn bộ bộ đệm đồng bộ (gọi khi đăng xuất / khi Quản trị bấm "Tải lại toàn bộ") */
export async function syncClear(): Promise<void> { await idbOp('readwrite', s => s.clear()); }

// ---- thống kê để trang Hạn mức hiển thị
export const syncStats: Record<string, { full: number; delta: number; cached: number; lastFull: number }> = {};
(globalThis as any).__syncStats = syncStats;   // trang Hạn mức đọc mà không cần nạp mô-đun
const stat = (n: string) => (syncStats[n] ||= { full: 0, delta: 0, cached: 0, lastFull: 0 });

const tsMs = (v: any): number => v == null ? 0 : typeof v === 'number' ? v : typeof v.toMillis === 'function' ? v.toMillis() : typeof v.seconds === 'number' ? v.seconds * 1000 : Date.parse(v) || 0;
function clean(id: string, d: Record<string, any>, f = '_ts'): Doc { const o: Doc = { id, ...d }; if (o[f] != null) o[f] = tsMs(o[f]); if (f !== '_ts' && o._ts != null) o._ts = tsMs(o._ts); return o; }

export type SyncOpts = { dropDeleted?: boolean; onChange?: (ids: string[]) => void; field?: string; fullHours?: number; onFirst?: (list: Doc[]) => void; onDocs?: (docs: Record<string, Doc>) => void };
/**
 * Lắng nghe một tập theo phần thay đổi. Trả về hàm hủy.
 * cloud.kind !== 'firebase' (máy chủ giả, chế độ máy đơn) → dùng watchCol như cũ.
 */
export function syncCol(cloud: any, name: string, cb: (list: Doc[]) => void, err?: (e: any) => void, opt: SyncOpts = {}): () => void {
  if (!cloud || cloud.kind !== 'firebase' || typeof cloud.watchSince !== 'function')
    return cloud.watchCol(name, opt.dropDeleted ? (L: Doc[]) => cb(L.filter(d => d.deleted !== true)) : cb, err);
  let stop = false, unsub: (() => void) | null = null, saveT: any = 0, firstDone = false;
  const F = opt.field || '_ts', fullMs = (opt.fullHours ?? FULL_DAYS * 24) * 3600e3;
  const uid = cloud.auth?.currentUser?.uid || 'anon', key = `${cloud.projectId}|${uid}|${name}`;
  let E: Entry = { v: VER, docs: {}, last: 0, full: 0 };
  const emit = () => { const L0 = Object.values(E.docs), L = opt.dropDeleted ? L0.filter(d => d.deleted !== true) : L0; if (!firstDone) { firstDone = true; opt.onFirst?.(L); } cb(L); };
  const save = () => { clearTimeout(saveT); saveT = setTimeout(() => idbSet(key, E), 800); };
  (async () => {
    const c = await idbGet<Entry>(key);
    if (stop) return;
    if (c && c.v === VER && Date.now() - c.full < fullMs) { E = c; stat(name).cached = Object.keys(c.docs).length; emit(); }
    else {
      const L: Doc[] = await cloud.getCol(name);
      if (stop) return;
      E = { v: VER, docs: {}, last: 0, full: Date.now() };
      for (const d of L) { const o = clean(d.id, d, F); E.docs[o.id] = o; E.last = Math.max(E.last, typeof o[F] === 'number' ? o[F] : 0); }
      if (!E.last) E.last = Date.now() - MARGIN_MS;       // tập cũ chưa có _ts → bắt đầu tính từ bây giờ
      const s = stat(name); s.full += L.length; s.lastFull = E.full;
      idbSet(key, E); emit();
    }
    unsub = cloud.watchSince(name, Math.max(0, E.last - MARGIN_MS), (changes: { type: string; id: string; data: any }[]) => {
      if (!changes.length) return;
      const ids: string[] = [];
      for (const ch of changes) {
        if (ch.type === 'removed') continue;               // ra khỏi khoảng thời gian truy vấn, không phải bị xóa
        const o = clean(ch.id, ch.data, F); E.docs[o.id] = o; ids.push(o.id);
        if (typeof o[F] === 'number') E.last = Math.max(E.last, o[F]);
      }
      stat(name).delta += ids.length; save(); opt.onDocs?.(E.docs); emit(); opt.onChange?.(ids);
    }, (e: any) => err?.(e), F);
  })().catch(e => err?.(e));
  return () => { stop = true; clearTimeout(saveT); if (unsub) unsub(); };
}
