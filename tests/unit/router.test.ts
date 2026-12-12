import { describe, it, expect } from 'vitest';
import { buildHash, parseHash, SLUG } from '../../src/router.js';

describe('router – địa chỉ trang', () => {
  it('trang theo dự án + hạng mục', () => {
    expect(buildHash({ pid: 'qn-plk', tab: 'table', item: 'GR1' })).toBe('#/du-an/qn-plk/tien-do/GR1');
    expect(parseHash('#/du-an/qn-plk/tien-do/GR1')).toEqual({ pid: 'qn-plk', tab: 'table', item: 'GR1' });
  });
  it('trang không gắn hạng mục bỏ phần hạng mục', () => {
    expect(buildHash({ pid: 'p', tab: 'summary', item: 'GR1' })).toBe('#/du-an/p/tong-quan');
    expect(parseHash('#/du-an/p/tong-quan/GR1')).toEqual({ pid: 'p', tab: 'summary' });
  });
  it('phòng thí nghiệm, quản trị, báo cáo', () => {
    expect(buildHash({ pid: 'p', tab: 'equip' })).toBe('#/ptn/thiet-bi');
    expect(parseHash('#/ptn/thiet-bi')).toEqual({ tab: 'equip' });
    expect(parseHash('#/ptn')).toEqual({ tab: 'ptnhome' });
    expect(buildHash({ tab: 'settings' })).toBe('#/quan-tri/cai-dat');
    expect(parseHash('#/quan-tri/cai-dat')).toEqual({ tab: 'settings' });
    expect(parseHash('#/bao-cao')).toEqual({ tab: 'report' });
    expect(parseHash('#/bao-cao/cong-ty')).toEqual({ tab: 'company' });
    expect(buildHash({ tab: 'company', pid: 'x' })).toBe('#/bao-cao/cong-ty');
    expect(buildHash({ pid: 'p', tab: 'home' })).toBe('#/viec-cua-toi');
    expect(parseHash('#/viec-cua-toi')).toEqual({ tab: 'home' });
  });
  it('ngày xem cũ', () => {
    expect(buildHash({ pid: 'p', tab: 'model', item: 'SB', d: '2026-11-30' })).toBe('#/du-an/p/3d/SB?ngay=2026-11-30');
    expect(parseHash('#/du-an/p/3d/SB?ngay=2026-11-30')).toEqual({ pid: 'p', tab: 'model', item: 'SB', d: '2026-11-30' });
    expect(parseHash('#/du-an/p/3d?ngay=hom-qua')).toEqual({ pid: 'p', tab: 'model' });
  });
  it('tem QR nhập nhanh: hạng mục + mã cấu kiện', () => {
    expect(parseHash('#/du-an/main/nhap-nhanh/GR1?ma=T1-BE')).toEqual({ pid: 'main', tab: 'quick', item: 'GR1', code: 'T1-BE' });
    expect(parseHash('#/du-an/main/nhap-nhanh/GR1?ma=C%2015')).toEqual({ pid: 'main', tab: 'quick', item: 'GR1', code: 'C 15' });
  });
  it('mã có ký tự đặc biệt / tiếng Việt', () => {
    const h = buildHash({ pid: 'du an', tab: 'tover', item: 'Hầm 1' });
    expect(parseHash(h)).toEqual({ pid: 'du an', tab: 'tover', item: 'Hầm 1' });
  });
  it('địa chỉ lạ không làm hỏng', () => {
    for (const h of ['', '#', '#abc', '#/khong-co', '#/du-an', '#/du-an/p/trang-la', '#/quan-tri/xxx', '#/du-an/%E0%A4%A/tien-do'])
      expect(() => parseHash(h)).not.toThrow();
    expect(parseHash('#/du-an/p/trang-la')).toEqual({ pid: 'p' });
  });
  it('mọi trang dựng rồi đọc lại đúng', () => {
    for (const t of Object.keys(SLUG)) expect(parseHash(buildHash({ pid: 'x', tab: t })).tab).toBe(t);
  });
});
