// 6.16 – ma trận quyền phòng thí nghiệm (giao diện) – khớp với luật Firestore
import { describe, it, expect } from 'vitest';
import { initPerms, ptnRole, can } from '../../src/perms.ts';
const as = (me: any, online = true) => initPerms({ ONLINE: () => online, ME: () => me } as any);
describe('ptnRole / can', () => {
  it('máy đơn (ngoại tuyến) = toàn quyền', () => { as(null, false); expect(ptnRole()).toBe('admin'); expect(can('pay.w')).toBe(true); });
  it('chưa duyệt = không có quyền', () => { as({ role: 'pending', ptn: 'truong' }); expect(ptnRole()).toBe('none'); expect(can('smp.r')).toBe(false); });
  it('quản trị = toàn quyền', () => { as({ role: 'admin' }); expect(can('smp.issue')).toBe(true); });
  it('Ban giám đốc chỉ xem', () => { as({ role: 'bgd' }); expect(can('pay.r')).toBe(true); expect(can('pay.w')).toBe(false); expect(can('smp.w')).toBe(false); });
  it('Trưởng PTN duyệt phát hành, không lập thanh toán', () => { as({ role: 'viewer', ptn: 'truong' }); expect(can('smp.issue')).toBe(true); expect(can('pay.w')).toBe(false); expect(can('staff.priv')).toBe(true); });
  it('Thí nghiệm viên nhập kết quả, không duyệt, không xem thanh toán', () => { as({ role: 'viewer', ptn: 'tnv' }); expect(can('smp.w')).toBe(true); expect(can('smp.issue')).toBe(false); expect(can('pay.r')).toBe(false); });
  it('Kế toán lập thanh toán, không xem nhân sự', () => { as({ role: 'viewer', ptn: 'ketoan' }); expect(can('pay.w')).toBe(true); expect(can('staff.r')).toBe(false); });
  it('vai trò PTN lạ = không có quyền', () => { as({ role: 'editor', ptn: 'xyz' }); expect(ptnRole()).toBe('none'); });
});
