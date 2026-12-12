// 6.12 – tóm tắt phòng thí nghiệm cho Bảng điều khiển công ty
import { describe, it, expect, beforeAll, vi } from 'vitest';
// @ts-ignore – mô-đun JS
import { initCompany, ptnSummary } from '../../src/company.js';

beforeAll(() => { vi.useFakeTimers(); vi.setSystemTime(new Date('2026-12-12T08:00:00')); initCompany({ todayISO: () => '2026-12-12', esc: (s: string) => s } as any); });
const reg = [{ id: 'qnhn', station: 'Quảng Ngãi' }, { id: 'plk', station: 'Gia Lai' }];
const PT = (o: any = {}) => ({
  equipData: () => ({ loaded: true, list: [{ tinhTrang: 'Tốt', s: 'expired' }, { tinhTrang: 'Tốt', s: 'soon' }, { tinhTrang: 'Tốt', s: 'ok' }, { tinhTrang: 'Thanh lý', s: 'na' }, { tinhTrang: 'Tốt', s: 'unknown' }, { tinhTrang: 'Tốt', s: 'tool' }] }),
  calStatus: (e: any) => e.s,
  staffData: () => ({ loaded: true, list: [{ trangThai: 'on', certs: [{ s: 'expired' }, { s: 'ok' }, { s: 'na' }] }, { trangThai: 'left', certs: [{ s: 'expired' }] }, { trangThai: 'on', certs: [{ s: 'soon' }] }] }),
  certStatus: (c: any) => c.s,
  samplesData: () => ({ loaded: true, list: [
    { projectId: 'qnhn', ngayLay: '2026-12-01', chiTieu: [1, 2] }, { projectId: 'plk', ngayLay: '2026-12-05', chiTieu: [] },
    { projectId: 'qnhn', ngayLay: '2026-11-20', chiTieu: [3] }, { projectId: 'x', ngayLay: '2026-12-02', chiTieu: [1] },
    { projectId: 'qnhn', ngayLay: '2025-11-30', chiTieu: [1] }, { projectId: 'qnhn', ngayLay: '2026-12-03', chiTieu: [1], deleted: true }] }),
  paymentsData: () => ({ loaded: true, pays: [
    { status: 'submitted', vat: 8, rows: [{ kl: '10', donGia: '1.000.000' }] }, { status: 'approved', vat: 0, rows: [{ kl: '2,5', donGia: 200000 }] },
    { status: 'paid', vat: 8, rows: [{ kl: 1, donGia: 999 }] }, { status: 'draft', rows: [{ kl: 1, donGia: 5 }] }, { status: 'approved', deleted: true, rows: [{ kl: 1, donGia: 7 }] }] }),
  ...o,
});
const all = () => true;

describe('ptnSummary', () => {
  it('thiết bị: bỏ thanh lý và dụng cụ không hiệu chuẩn', () => expect(ptnSummary(PT(), all, reg).eq).toEqual({ n: 4, expired: 1, soon: 1, unknown: 1 }));
  it('chứng chỉ: chỉ nhân sự đang làm, bỏ loại không phải chứng chỉ', () => expect(ptnSummary(PT(), all, reg).cert).toEqual({ n: 3, expired: 1, soon: 1 }));
  it('phép thử theo tháng × trạm, đếm theo chỉ tiêu, bỏ mẫu đã xóa và quá 12 tháng', () =>
    expect(ptnSummary(PT(), all, reg).tests.m).toEqual({ '2026-12': { 'Quảng Ngãi': 2, 'Gia Lai': 1, 'Khác': 1 }, '2026-11': { 'Quảng Ngãi': 1 } }));
  it('chờ thanh toán: đã trình + đã duyệt, có VAT, số kiểu Việt Nam', () => expect(ptnSummary(PT(), all, reg).pay).toEqual({ n: 2, pending: 10800000 + 500000 }));
  it('chỉ phần người dùng xem được', () => expect(Object.keys(ptnSummary(PT(), (c: string) => c === 'smp.r', reg))).toEqual(['tests']));
  it('dữ liệu chưa tải thì bỏ qua phần đó', () => expect(ptnSummary(PT({ equipData: () => ({ loaded: false, list: [] }) }), all, reg).eq).toBeUndefined());
});
