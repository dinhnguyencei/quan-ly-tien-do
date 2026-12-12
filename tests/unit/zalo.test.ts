// 6.14 – tin tóm tắt gửi Zalo
import { describe, it, expect } from 'vitest';
// @ts-ignore – mô-đun JS
import { zaloText } from '../../src/home.js';
const o = { org: 'LAS-XD 58.042', day: '12/12/2026', name: 'Nguyễn A', fmtDate: (d: string) => d.split('-').reverse().join('/'), url: 'https://x/#/viec-cua-toi' };
describe('zaloText', () => {
  it('nhóm theo mức, có hạn, có liên kết', () => {
    const t = zaloText([{ level: 'late', text: 'C15 cần siêu âm', where: 'Cầu Gròi 1', due: '2026-12-01' }, { level: 'soon', text: 'TB01 hiệu chuẩn', where: 'Thiết bị', due: '2026-12-15' }, { level: 'info', text: 'TB02 chưa có ngày', where: '' }], o);
    expect(t).toBe(['[Quản lý tiến độ · LAS-XD 58.042] Việc cần làm 12/12/2026 – Nguyễn A', '', 'QUÁ HẠN (1):', '• C15 cần siêu âm – Cầu Gròi 1 (hạn 01/12/2026)', '', 'SẮP ĐẾN HẠN (≤ 7 ngày) (1):', '• TB01 hiệu chuẩn – Thiết bị (hạn 15/12/2026)', '', 'CẦN BỔ SUNG HỒ SƠ (1):', '• TB02 chưa có ngày', '', 'Xem chi tiết: https://x/#/viec-cua-toi'].join('\n'));
  });
  it('tối đa 20 dòng việc, báo số còn lại', () => {
    const L = Array.from({ length: 25 }, (_, i) => ({ level: 'late', text: 'Việc ' + i, where: '' }));
    const t = zaloText(L, o); expect(t.split('\n').filter(x => x.startsWith('• ')).length).toBe(20); expect(t).toContain('… và 5 việc khác.');
  });
});
