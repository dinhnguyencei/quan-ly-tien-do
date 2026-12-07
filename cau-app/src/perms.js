// ================================================================ PHÂN QUYỀN MODULE PTN (v5.30) – GĐ3
// users/{uid}.ptn = vai trò trong các module phòng thí nghiệm, độc lập với vai trò theo dõi tiến độ (users.role):
//   truong (Trưởng PTN) · tnv (Thí nghiệm viên) · ketoan (Kế toán) · xem (Chỉ xem PTN) · thiếu = không dùng module PTN
// Quản trị (role admin) luôn có mọi quyền. Quy tắc Firestore (firebase/firestore.rules) áp dụng đúng ma trận này.
let G = { ONLINE: () => false, ME: () => null };
export const PTN_ROLES = { truong: 'Trưởng PTN', tnv: 'Thí nghiệm viên', ketoan: 'Kế toán', xem: 'Chỉ xem PTN' };
export const CAPS = {
  'staff.r': 'Xem nhân sự', 'staff.w': 'Sửa nhân sự, điều động', 'staff.priv': 'Xem/sửa năm sinh, mã hệ thống, số chứng chỉ',
  'equip.r': 'Xem thiết bị, danh mục phép thử', 'equip.w': 'Sửa thiết bị, hiệu chuẩn, điều chuyển',
  'smp.r': 'Xem sổ nhận mẫu', 'smp.w': 'Nhận mẫu, nhập kết quả', 'smp.issue': 'Duyệt – phát hành phiếu, xóa mẫu',
  'pay.r': 'Xem đơn giá, đợt thanh toán', 'pay.w': 'Lập / sửa đợt thanh toán, đơn giá',
  'tasks.r': 'Xem công việc cần xử lý', 'tasks.w': 'Giao việc, đánh dấu xong',
};
export const MATRIX = {
  truong: ['staff.r', 'staff.w', 'staff.priv', 'equip.r', 'equip.w', 'smp.r', 'smp.w', 'smp.issue', 'pay.r', 'tasks.r', 'tasks.w'],
  tnv: ['staff.r', 'equip.r', 'smp.r', 'smp.w', 'tasks.r', 'tasks.w'],
  ketoan: ['smp.r', 'pay.r', 'pay.w', 'tasks.r'],
  xem: ['staff.r', 'equip.r', 'smp.r', 'tasks.r'],
};
export function initPerms(ctx) { G = ctx; }
export function ptnRole() {
  if (!G.ONLINE()) return 'admin';
  const me = G.ME(); if (!me || !['admin', 'editor', 'viewer'].includes(me.role)) return 'none';
  return me.role === 'admin' ? 'admin' : (PTN_ROLES[me.ptn] ? me.ptn : 'none');
}
export function can(cap) { const r = ptnRole(); return r === 'admin' || (MATRIX[r] || []).includes(cap); }
export const anyPtn = () => ptnRole() !== 'none';
