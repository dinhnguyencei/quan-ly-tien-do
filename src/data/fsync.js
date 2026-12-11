// 6.1 – hàm Firestore dùng chung cho đồng bộ theo phần thay đổi (tách riêng để kiểm thử trên Emulator)
import { collection, query, where, onSnapshot, serverTimestamp, Timestamp } from 'firebase/firestore';

// tập PTN đồng bộ theo phần thay đổi: mọi lần ghi tự gắn _ts = giờ máy chủ (không phụ thuộc giờ máy người nhập)
export const SYNC_COLS = new Set(['equipment', 'calibrations', 'equipmentTransfers', 'testCatalog', 'staff', 'assignments', 'tasks', 'samples', 'payments', 'prices']);
export function stamp(path, data) {
  const seg = path.split('/');
  return seg.length === 2 && SYNC_COLS.has(seg[0]) && data && typeof data === 'object' ? { ...data, _ts: serverTimestamp() } : data;
}
// nghe các tài liệu có _ts ≥ mốc (mili giây)
export function watchSinceDb(db, name, sinceMs, cb, err) {
  const q = query(collection(db, ...name.split('/')), where('_ts', '>=', Timestamp.fromMillis(sinceMs)));
  return onSnapshot(q, s => cb(s.docChanges().map(c => ({ type: c.type, id: c.doc.id, data: c.doc.data({ serverTimestamps: 'estimate' }) }))), err);
}
