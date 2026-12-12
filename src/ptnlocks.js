// ================================================================ 6.16 – KHÓA KỲ (hạng mục E)
// locks/{projectId}_{yyyy-mm}: { projectId, month, reason, by, at } – luật Firestore chặn sửa mẫu (theo ngày lấy mẫu) và
// đợt thanh toán (theo ngày đề nghị) của tháng đã khóa; chỉ Quản trị khóa / mở, bắt buộc lý do, ghi auditLogs.
// Phía giao diện: tải danh sách khóa 1 lần (giữ 10 phút) để báo trước "tháng đã khóa" thay vì để máy chủ từ chối.
let C = null, L = null, AT = 0, BUSY = null;
export function initLocks(ctx) { C = ctx; }
export const locksReady = () => !!C;
export function locksEnsure(force) {
  if (!C?.ONLINE() || (!force && L && Date.now() - AT < 600000)) return BUSY || Promise.resolve(L || []);
  return BUSY ||= C.CLOUD().getCol('locks').then(x => { L = x; AT = Date.now(); return L; }).catch(() => (L ||= [])).finally(() => { BUSY = null; });
}
export const lockList = () => L || [];
export const isLocked = (pid, date) => !!(pid && date && date.length >= 7 && (L || []).some(k => k.id === `${pid}_${date.slice(0, 7)}`));
export async function lockMonth(pid, month, reason) {
  const me = C.ME() || {}, key = `${pid}_${month}`, doc = { projectId: pid, month, reason, by: (me.email || '').toLowerCase(), at: new Date().toISOString() };
  await C.CLOUD().set('locks/' + key, doc);
  await C.CLOUD().addLogs([{ uid: me.uid, email: me.email || '', name: me.name || '', col: 'locks', docId: key, before: 'null', after: JSON.stringify(doc), reason }], 'auditLogs').catch(() => { });
  await locksEnsure(true);
}
export async function unlockMonth(key, reason) {
  const me = C.ME() || {}, before = (L || []).find(k => k.id === key);
  await C.CLOUD().del('locks/' + key);
  await C.CLOUD().addLogs([{ uid: me.uid, email: me.email || '', name: me.name || '', col: 'locks', docId: key, before: JSON.stringify(before || null), after: 'null', reason }], 'auditLogs').catch(() => { });
  await locksEnsure(true);
}
