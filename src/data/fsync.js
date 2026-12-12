// 6.1 – hàm Firestore dùng chung cho đồng bộ theo phần thay đổi (tách riêng để kiểm thử trên Emulator)
import { collection, query, where, onSnapshot, serverTimestamp, Timestamp } from 'firebase/firestore';

// tập PTN đồng bộ theo phần thay đổi: mọi lần ghi tự gắn _ts = giờ máy chủ (không phụ thuộc giờ máy người nhập)
export const SYNC_COLS = new Set(['equipment', 'calibrations', 'equipmentTransfers', 'testCatalog', 'staff', 'assignments', 'tasks', 'samples', 'payments', 'prices']);
// 6.2 – cấu hình / tiến độ công trình (bridges, progress; dự án gốc và projects/{p}/…): gắn updatedAt = giờ máy chủ
const STRUCT = new Set(['bridges', 'progress']);
export function stamp(path, data) {
  if (!data || typeof data !== 'object') return data;
  const seg = path.split('/');
  if (seg.length === 2 && SYNC_COLS.has(seg[0])) return { ...data, _ts: serverTimestamp() };
  // 6.11 – bản ghi tệp đính kèm: thời điểm ghi = giờ máy chủ (luật kiểm at == request.time)
  if (/^((ptn|staff)Attachments\/[^/]+|projects\/[^/]+\/attachments\/[^/]+)$/.test(path) && true) return data.deleted ? { ...data, delAt: serverTimestamp() } : { ...data, at: serverTimestamp() };
  if (path === 'dashboards/ptn') return { ...data, at: serverTimestamp() };
  if (path === 'dashboards/company') {   // 6.5: tóm tắt công ty – thời điểm cập nhật của dự án vừa ghi = giờ máy chủ
    const p = data.last, pr = data.projects || {};
    return { ...data, at: serverTimestamp(), projects: p && pr[p] ? { ...pr, [p]: { ...pr[p], at: serverTimestamp() } } : pr };
  }
  if ((seg.length === 2 && STRUCT.has(seg[0])) || (seg.length === 4 && seg[0] === 'projects' && STRUCT.has(seg[2]))) return { ...data, updatedAt: serverTimestamp() };
  return data;
}
// nghe các tài liệu có _ts ≥ mốc (mili giây)
export function watchSinceDb(db, name, sinceMs, cb, err, field = '_ts') {
  const q = query(collection(db, ...name.split('/')), where(field, '>=', Timestamp.fromMillis(sinceMs)));
  return onSnapshot(q, s => cb(s.docChanges().map(c => ({ type: c.type, id: c.doc.id, data: c.doc.data({ serverTimestamps: 'estimate' }) }))), err);
}
