// 6.16 – khóa kỳ: nhận biết tháng đã khóa, khóa / mở có lý do và nhật ký
import { describe, it, expect } from 'vitest';
// @ts-ignore – mô-đun JS
import { initLocks, locksEnsure, isLocked, lockMonth, unlockMonth, lockList } from '../../src/ptnlocks.js';
const docs: Record<string, any> = { 'locks/main_2026-11': { projectId: 'main', month: '2026-11', reason: 'NT đợt 5' } }, logs: any[] = [];
const cloud = {
  getCol: async (c: string) => Object.entries(docs).filter(([k]) => k.startsWith(c + '/')).map(([k, v]) => ({ id: k.split('/')[1], ...v })),
  set: async (p: string, d: any) => { docs[p] = d; }, del: async (p: string) => { delete docs[p]; }, addLogs: async (L: any[], col: string) => { logs.push(...L.map(l => ({ ...l, col2: col }))); },
};
initLocks({ ONLINE: () => true, CLOUD: () => cloud, ME: () => ({ uid: 'u1', email: 'AD@x.vn', name: 'Quản trị' }) });
describe('khóa kỳ', () => {
  it('nhận biết tháng đã khóa theo dự án + tháng của ngày', async () => {
    await locksEnsure(true);
    expect(isLocked('main', '2026-11-30')).toBe(true); expect(isLocked('main', '2026-12-01')).toBe(false); expect(isLocked('khac', '2026-11-10')).toBe(false); expect(isLocked('main', '')).toBe(false);
  });
  it('khóa: ghi tài liệu đúng mã, người khóa chữ thường, nhật ký có lý do', async () => {
    await lockMonth('main', '2026-12', 'Đã nghiệm thu đợt 6');
    expect(docs['locks/main_2026-12']).toMatchObject({ projectId: 'main', month: '2026-12', reason: 'Đã nghiệm thu đợt 6', by: 'ad@x.vn' });
    expect(logs.at(-1)).toMatchObject({ col: 'locks', docId: 'main_2026-12', reason: 'Đã nghiệm thu đợt 6', col2: 'auditLogs', before: 'null' });
    expect(isLocked('main', '2026-12-15')).toBe(true);
  });
  it('mở khóa: xóa tài liệu, nhật ký giữ bản trước', async () => {
    await unlockMonth('main_2026-11', 'Sửa sai khối lượng');
    expect(docs['locks/main_2026-11']).toBeUndefined(); expect(JSON.parse(logs.at(-1).before).reason).toBe('NT đợt 5'); expect(logs.at(-1).after).toBe('null');
    expect(lockList().map((k: any) => k.id)).toEqual(['main_2026-12']);
  });
});
