// 6.13 – so sánh trước / sau của nhật ký phòng thí nghiệm
import { describe, it, expect } from 'vitest';
// @ts-ignore – mô-đun JS
import { diffOf } from '../../src/logs.js';
describe('diffOf', () => {
  it('chỉ trường thay đổi, bỏ trường kỹ thuật, sắp theo tên', () => {
    const a = JSON.stringify({ status: 'review', kq: { _: { giaTri: '30' } }, updatedAt: '1', x: 1 }), b = JSON.stringify({ status: 'checked', kq: { _: { giaTri: '30' } }, updatedAt: '2', checkBy: 't@x.vn', x: 1 });
    expect(diffOf(a, b)).toEqual([{ k: 'checkBy', a: '', b: 't@x.vn' }, { k: 'status', a: 'review', b: 'checked' }]);
  });
  it('tạo mới: trước = null', () => expect(diffOf('null', JSON.stringify({ ten: 'Máy nén' }))).toEqual([{ k: 'ten', a: '', b: 'Máy nén' }]));
  it('nội dung bị cắt (JSON hỏng) vẫn hiện', () => expect(diffOf('{"a":1', '{"a":2}')[0].k).toBe('(nội dung)'));
  it('giá trị đối tượng hiện dạng JSON', () => expect(diffOf(JSON.stringify({ kq: { a: 1 } }), JSON.stringify({ kq: { a: 2 } }))).toEqual([{ k: 'kq', a: '{"a":1}', b: '{"a":2}' }]));
});
