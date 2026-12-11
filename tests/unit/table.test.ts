// @vitest-environment jsdom
import { describe, it, expect, beforeEach } from 'vitest';
import { dataTable } from '../../src/ui/table.js';

const rows = Array.from({ length: 1000 }, (_, i) => ({ id: i, name: ['Trần Văn Đức', 'Nguyễn Thị Hà', 'Lê Minh'][i % 3], code: 'C' + (i % 40 + 1), n: i }));
const cols = [
  { key: 'id', label: 'STT', get: (r: any) => r.n, num: true },
  { key: 'name', label: 'Người', get: (r: any) => r.name, filter: 'select' },
  { key: 'code', label: 'Mã', get: (r: any) => r.code },
  { key: 'x', label: 'Ẩn', get: () => 'x', hide: true },
];
let host: HTMLElement, out: any;
const mk = (o = {}) => dataTable({ id: 't' + Math.random(), columns: cols, toXLSX: (s: any) => (out = s, new Uint8Array()), download: () => {}, ...o });
const bodyRows = () => host.querySelectorAll('tbody tr:not(.dt-pad)');
const fire = (el: Element, type: string) => el.dispatchEvent(new Event(type, { bubbles: true }));

describe('bảng dữ liệu dùng chung', () => {
  beforeEach(() => { document.body.textContent = ''; host = document.createElement('div'); document.body.append(host); localStorage.clear(); });
  it('phân trang 50 dòng mặc định, cột ẩn không hiện', () => {
    mk().render(host, rows);
    expect(bodyRows().length).toBe(50);
    expect(host.querySelector('.dt-pg span')!.textContent).toBe('Trang 1 / 20');
    expect([...host.querySelectorAll('thead tr:first-child th')].map(t => t.textContent!.replace(/[▲▼↕]/g, ''))).toEqual(['STT', 'Người', 'Mã']);
  });
  it('lọc chữ không dấu + lọc chọn', () => {
    const t = mk(); t.render(host, rows);
    const inp = host.querySelector('input[data-k=code]') as HTMLInputElement; inp.value = 'c1'; fire(inp, 'input');
    expect(t.view.every((r: any) => r.code.toLowerCase().includes('c1'))).toBe(true);
    const sel = host.querySelector('select[data-k=name]') as HTMLSelectElement; sel.value = 'Trần Văn Đức'; fire(sel, 'change');
    expect(t.view.length).toBeGreaterThan(0); expect(t.view.every((r: any) => r.name === 'Trần Văn Đức' && /c1/i.test(r.code))).toBe(true);
    const t2 = mk(); const h2 = document.createElement('div'); t2.render(h2, rows);
    const i2 = h2.querySelector('input[data-k=code]') as HTMLInputElement; i2.value = 'C40'; fire(i2, 'input'); expect(t2.view.length).toBe(25);
  });
  it('sắp xếp số và đảo chiều', () => {
    const t = mk(); t.render(host, rows);
    (host.querySelector('[data-dt=sort][data-k=id]') as HTMLElement).click(); expect(t.view[0].n).toBe(0);
    (host.querySelector('[data-dt=sort][data-k=id]') as HTMLElement).click(); expect(t.view[0].n).toBe(999);
  });
  it('"Tất cả" > 300 dòng → cuộn ảo, không dựng hết 1000 dòng', () => {
    const t = mk(); t.render(host, rows);
    const s = host.querySelector('[data-dt=size]') as HTMLSelectElement; s.value = '0'; fire(s, 'change');
    expect(host.querySelector('.dt-virt')).not.toBeNull();
    expect(bodyRows().length).toBeLessThan(120);
    const pads = host.querySelectorAll('tr.dt-pad'); expect(pads.length).toBe(2);
  });
  it('chọn cột lưu trên máy, không bỏ hết cột', () => {
    const id = 'cols-test'; const t = mk({ id }); t.render(host, rows);
    (host.querySelector('[data-dt=cols]') as HTMLElement).click();
    const x = host.querySelector('[data-dt=col][value=x]') as HTMLInputElement; x.checked = true; fire(x, 'change');
    expect(JSON.parse(localStorage.getItem('tbl-cols-' + id)!)).toContain('x');
    for (const c of host.querySelectorAll<HTMLInputElement>('[data-dt=col]')) { c.checked = false; fire(c, 'change'); }
    expect(host.querySelectorAll('[data-dt=col]:checked').length).toBeGreaterThan(0);
  });
  it('xuất Excel đúng phần đang lọc', () => {
    const t = mk(); t.render(host, rows);
    const sel = host.querySelector('select[data-k=name]') as HTMLSelectElement; sel.value = 'Lê Minh'; fire(sel, 'change');
    (host.querySelector('[data-dt=xlsx]') as HTMLElement).click();
    expect(out[0].rows.length).toBe(1 + t.view.length); expect(out[0].rows[0]).toEqual(['STT', 'Người', 'Mã']);
    expect(out[0].rows.slice(1).every((r: any[]) => r[1] === 'Lê Minh')).toBe(true);
  });
  it('dữ liệu có ký tự HTML được thoát', () => {
    mk().render(host, [{ n: 1, name: '<img src=x onerror=alert(1)>', code: '"><b>' }]);
    expect(host.querySelector('tbody img')).toBeNull(); expect(host.querySelector('tbody b')).toBeNull();
  });
});
