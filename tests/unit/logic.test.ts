// 6.16 – hàm tính toán cốt lõi: ngày, trạng thái cấu kiện, hạn siêu âm / PDA, % hoàn thành
import { describe, it, expect } from 'vitest';
// @ts-ignore – mô-đun JS
import { fmtDate, num, daysBetween, addDays, doneAt, evaluate, saDue, pdaDue, pctDone } from '../../src/logic.js';

describe('ngày', () => {
  it('định dạng dd/mm/yyyy', () => { expect(fmtDate('2026-12-05')).toBe('05/12/2026'); expect(fmtDate('')).toBe(''); });
  it('khoảng ngày qua tháng / năm nhuận', () => { expect(daysBetween('2026-12-25', '2027-01-04')).toBe(10); expect(daysBetween('2028-02-28', '2028-03-01')).toBe(2); });
  it('cộng ngày', () => { expect(addDays('2026-12-30', 6)).toBe('2027-01-05'); expect(addDays('2026-03-01', -1)).toBe('2026-02-28'); });
  it('số: rỗng / chữ → null', () => { expect(num('')).toBeNull(); expect(num('abc')).toBeNull(); expect(num('12.5')).toBe(12.5); expect(num(0)).toBe(0); });
});
describe('trạng thái cấu kiện', () => {
  it('đã thi công khi ngày ≤ ngày xem, không ngày thì luôn tính', () => {
    expect(doneAt({ done: true, date: '2026-12-01' }, '2026-12-01')).toBe(true);
    expect(doneAt({ done: true, date: '2026-12-02' }, '2026-12-01')).toBe(false);
    expect(doneAt({ done: true }, '2000-01-01')).toBe(true);
    expect(doneAt({ done: false, date: '2026-01-01' }, '2026-12-01')).toBe(false);
    expect(doneAt(undefined, '2026-12-01')).toBe(false);
  });
  it('dầm: đã gác / đã đúc nằm bãi / chưa đúc', () => {
    const comps = [{ code: 'D1', type: 'girder' }, { code: 'D2', type: 'girder' }, { code: 'D3', type: 'girder' }, { code: 'C1', type: 'pile' }];
    const r = evaluate(comps, { D1: { done: true, date: '2026-11-01' }, C1: { done: true } }, { D1: { done: true }, D2: { done: true, date: '2026-11-20' }, D3: { done: true, date: '2026-12-20' } }, '2026-12-01');
    expect(Object.fromEntries(r.st)).toEqual({ D1: 'done', D2: 'cast', D3: 'none', C1: 'done' });
    expect(r.yard).toEqual(['D2']); expect(r.yardDone).toEqual(['D1']);
  });
});
describe('hạn siêu âm (mặc định 6 ngày sau cọc cuối)', () => {
  it('còn hạn', () => expect(saDue('2026-12-01', '2026-12-04', 6)).toMatchObject({ level: 'due', days: 3, due: '2026-12-07', left: 3 }));
  it('đúng ngày hạn tính quá hạn', () => expect(saDue('2026-12-01', '2026-12-07', 6)).toMatchObject({ level: 'late', days: 6, over: 0 }));
  it('quá hạn', () => expect(saDue('2026-12-01', '2026-12-10', 6)).toMatchObject({ level: 'late', over: 3 }));
});
describe('hạn PDA (mặc định 21 ngày từ cọc đầu tiên)', () => {
  it('sớm', () => expect(pdaDue('2026-12-01', false, '2026-12-05', 21)).toEqual({ due: '2026-12-22', days: 4, status: 'ok' }));
  it('7 ngày trước hạn → sắp đến hạn', () => expect(pdaDue('2026-12-01', false, '2026-12-15', 21).status).toBe('due'));
  it('đến hạn → quá hạn', () => expect(pdaDue('2026-12-01', false, '2026-12-22', 21).status).toBe('late'));
  it('đã thí nghiệm', () => expect(pdaDue('2026-12-01', true, '2027-02-01', 21).status).toBe('done'));
  it('chưa có cọc', () => expect(pdaDue('', false, '2026-12-01', 21)).toEqual({ due: '', days: 0, status: 'wait' }));
});
describe('% hoàn thành', () => {
  const comps = [{ code: 'A', type: 'pile' }, { code: 'B', type: 'pile' }, { code: 'G', type: 'girder' }, { code: 'H', type: 'girder' }];
  it('đếm đều', () => expect(pctDone(comps, { A: { done: true }, G: { done: true } }, {}, '2026-12-01')).toBe(50));
  it('trọng số theo loại, dầm đúc tính nửa', () => expect(pctDone(comps, { A: { done: true } }, { G: { done: true } }, '2026-12-01', c => (c.type === 'girder' ? 3 : 1), 0.5)).toBeCloseTo((1 + 1.5) / 8 * 100));
  it('rỗng = 0', () => expect(pctDone([], {}, {}, '2026-12-01')).toBe(0));
});
