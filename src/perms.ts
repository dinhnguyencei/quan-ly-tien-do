// ================================================================ PHÂN QUYỀN MODULE PTN (v5.30; TypeScript từ v5.37) – GĐ3
// users/{uid}.ptn = vai trò trong các module phòng thí nghiệm, độc lập với vai trò theo dõi tiến độ (users.role):
//   truong (Trưởng PTN) · tnv (Thí nghiệm viên) · ketoan (Kế toán) · xem (Chỉ xem PTN) · thiếu = không dùng module PTN
// Quản trị (role admin) luôn có mọi quyền. Quy tắc Firestore (firebase/firestore.rules) áp dụng đúng ma trận này.
export type PtnRole = 'truong' | 'tnv' | 'ketoan' | 'xem';
export type Cap = 'staff.r' | 'staff.w' | 'staff.priv' | 'equip.r' | 'equip.w' | 'smp.r' | 'smp.w' | 'smp.issue' | 'pay.r' | 'pay.w' | 'tasks.r' | 'tasks.w';
interface Me { role?: string; ptn?: string }
let G: { ONLINE: () => boolean; ME: () => Me | null } = { ONLINE: () => false, ME: () => null };
export const PTN_ROLES: Record<PtnRole, string> = { truong: 'Trưởng PTN', tnv: 'Thí nghiệm viên', ketoan: 'Kế toán', xem: 'Chỉ xem PTN' };
export const CAPS: Record<Cap, string> = {
  'staff.r': 'Xem nhân sự', 'staff.w': 'Sửa nhân sự, điều động', 'staff.priv': 'Xem/sửa năm sinh, mã hệ thống, số chứng chỉ',
  'equip.r': 'Xem thiết bị, danh mục phép thử', 'equip.w': 'Sửa thiết bị, hiệu chuẩn, điều chuyển',
  'smp.r': 'Xem sổ nhận mẫu', 'smp.w': 'Nhận mẫu, nhập kết quả', 'smp.issue': 'Duyệt – phát hành phiếu, xóa mẫu',
  'pay.r': 'Xem đơn giá, đợt thanh toán', 'pay.w': 'Lập / sửa đợt thanh toán, đơn giá',
  'tasks.r': 'Xem công việc cần xử lý', 'tasks.w': 'Giao việc, đánh dấu xong',
};
export const MATRIX: Record<PtnRole, Cap[]> = {
  truong: ['staff.r', 'staff.w', 'staff.priv', 'equip.r', 'equip.w', 'smp.r', 'smp.w', 'smp.issue', 'pay.r', 'tasks.r', 'tasks.w'],
  tnv: ['staff.r', 'equip.r', 'smp.r', 'smp.w', 'tasks.r', 'tasks.w'],
  ketoan: ['smp.r', 'pay.r', 'pay.w', 'tasks.r'],
  xem: ['staff.r', 'equip.r', 'smp.r', 'tasks.r'],
};
export function initPerms(ctx: typeof G): void { G = ctx; }
// 6.3: Ban giám đốc (users.role = 'bgd') xem mọi dữ liệu PTN (trừ thông tin cá nhân), không sửa
export const BGD_CAPS: Cap[] = ['staff.r', 'equip.r', 'smp.r', 'pay.r', 'tasks.r'];
export const APPROVED = ['admin', 'editor', 'viewer', 'bgd'];
export function ptnRole(): PtnRole | 'admin' | 'bgd' | 'none' {
  if (!G.ONLINE()) return 'admin';
  const me = G.ME(); if (!me || !APPROVED.includes(me.role ?? '')) return 'none';
  if (me.role === 'admin') return 'admin';
  if (me.role === 'bgd') return 'bgd';
  return me.ptn && me.ptn in PTN_ROLES ? me.ptn as PtnRole : 'none';
}
export function can(cap: Cap): boolean { const r = ptnRole(); return r === 'admin' || (r === 'bgd' ? BGD_CAPS.includes(cap) : r !== 'none' && MATRIX[r].includes(cap)); }
export const anyPtn = () => ptnRole() !== 'none';
