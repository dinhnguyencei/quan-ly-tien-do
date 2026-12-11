// 6.1 – kiểm thử đồng bộ theo phần thay đổi (src/data/sync.ts) với máy chủ giả trong bộ nhớ
import 'fake-indexeddb/auto';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { syncCol, syncClear, syncStats, FULL_DAYS } from '../../src/data/sync';

type D = Record<string, any>;
function fakeCloud(docs: Record<string, D>) {
  const subs: { since: number; cb: (c: any[]) => void }[] = [];
  const c = {
    kind: 'firebase', projectId: 'p', auth: { currentUser: { uid: 'u1' } }, reads: 0, fulls: 0,
    async getCol() { c.fulls++; const L = Object.entries(docs).map(([id, d]) => ({ id, ...d })); c.reads += L.length; return L; },
    watchSince(_n: string, since: number, cb: (c: any[]) => void) {
      const s = { since, cb }; subs.push(s);
      const init = Object.entries(docs).filter(([, d]) => (d._ts || 0) >= since).map(([id, d]) => ({ type: 'added', id, data: d }));
      c.reads += Math.max(1, init.length);                 // Firestore tính tối thiểu 1 lượt / truy vấn
      setTimeout(() => cb(init), 0);
      return () => { subs.splice(subs.indexOf(s), 1); };
    },
    write(id: string, d: D) { docs[id] = { ...d, _ts: Date.now() }; for (const s of subs) { c.reads++; s.cb([{ type: 'modified', id, data: docs[id] }]); } },
  };
  return c;
}
const tick = (ms = 30) => new Promise(r => setTimeout(r, ms));
const T0 = Date.now() - 30 * 864e5;

beforeEach(async () => { await syncClear(); for (const k of Object.keys(syncStats)) delete syncStats[k]; });

describe('Đồng bộ PTN theo phần thay đổi', () => {
  it('lần đầu tải đầy đủ, lần sau chỉ đọc phần thay đổi', async () => {
    const docs: Record<string, D> = {}; for (let i = 0; i < 300; i++) docs['e' + i] = { ten: 'TB ' + i, _ts: T0 + i * 60000 };
    const c1 = fakeCloud(docs); let got: any[] = [];
    const u1 = syncCol(c1, 'equipment', L => got = L); await tick(1000);
    expect(got.length).toBe(300); expect(c1.fulls).toBe(1); u1();
    const c2 = fakeCloud(docs); let got2: any[] = [];
    const u2 = syncCol(c2, 'equipment', L => got2 = L); await tick(100);
    expect(got2.length).toBe(300); expect(c2.fulls).toBe(0);
    expect(c2.reads).toBeLessThanOrEqual(6);            // 300 → ≤ 6 lượt (chỉ tài liệu trong 5 phút lùi an toàn)
    c2.write('e5', { ten: 'Máy nén 2000 kN' }); await tick();
    expect(got2.find(x => x.id === 'e5').ten).toBe('Máy nén 2000 kN'); u2();
  });
  it('thay đổi lúc vắng mặt được nhận khi mở lại', async () => {
    const docs: Record<string, D> = { a: { v: 1, _ts: T0 }, b: { v: 1, _ts: T0 } };
    const c1 = fakeCloud(docs); const u1 = syncCol(c1, 'samples', () => { }); await tick(1000); u1();
    docs.b = { v: 2, _ts: Date.now() };                 // người khác sửa khi máy này đóng
    const c2 = fakeCloud(docs); let got: any[] = [];
    const u2 = syncCol(c2, 'samples', L => got = L); await tick(1000);
    expect(got.find(x => x.id === 'b').v).toBe(2); expect(c2.fulls).toBe(0); u2();
  });
  it('bộ đệm quá 7 ngày → tải lại đầy đủ (dọn tài liệu bị xóa cứng)', async () => {
    const docs: Record<string, D> = { a: { _ts: T0 }, b: { _ts: T0 } };
    const c1 = fakeCloud(docs); const u1 = syncCol(c1, 'calibrations', () => { }); await tick(1000); u1();
    delete docs.b;
    const now = Date.now(); const sp = vi.spyOn(Date, 'now').mockReturnValue(now + (FULL_DAYS + 1) * 864e5);
    const c2 = fakeCloud(docs); let got: any[] = [];
    const u2 = syncCol(c2, 'calibrations', L => got = L); await tick(1000);
    sp.mockRestore();
    expect(c2.fulls).toBe(1); expect(got.map(x => x.id)).toEqual(['a']); u2();
  });
  it('phân công đã xóa mềm không hiện', async () => {
    const docs: Record<string, D> = { a: { _ts: T0 }, b: { _ts: T0, deleted: true } };
    let got: any[] = []; const u = syncCol(fakeCloud(docs), 'assignments', L => got = L, undefined, { dropDeleted: true }); await tick(1000);
    expect(got.map(x => x.id)).toEqual(['a']); u();
  });
  it('đăng xuất xóa bộ đệm', async () => {
    const docs: Record<string, D> = { a: { _ts: T0 } };
    const u1 = syncCol(fakeCloud(docs), 'staff', () => { }); await tick(1000); u1();
    await syncClear();
    const c2 = fakeCloud(docs); const u2 = syncCol(c2, 'staff', () => { }); await tick(1000);
    expect(c2.fulls).toBe(1); u2();
  });
  it('máy chủ giả / chế độ máy đơn dùng watchCol như cũ', () => {
    const calls: string[] = []; const mock = { kind: 'mock', watchCol: (n: string) => { calls.push(n); return () => { }; } };
    syncCol(mock, 'tasks', () => { }); expect(calls).toEqual(['tasks']);
  });
});
