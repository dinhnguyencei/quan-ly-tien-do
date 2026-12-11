// 6.0 – ĐIỂM GHI HTML DUY NHẤT CỦA ỨNG DỤNG
// Quy tắc (ESLint chặn): không gán innerHTML / outerHTML, không gọi insertAdjacentHTML ở bất kỳ tệp nào khác.
//  - Mã mới: dựng bằng thẻ html`…` – mọi giá trị chèn vào tự thoát ký tự (& < > " ').
//    Lồng html`…` trong html`…` hoặc dùng raw() cho đoạn HTML đã an toàn; mảng tự nối.
//  - setHTML(el, x): ghi vào phần tử. Chuỗi thường (mã cũ dựng bằng template + esc()) đi qua DOMPurify
//    để loại bỏ script, thuộc tính on*, liên kết javascript: – lớp chặn thứ hai nếu chỗ nào quên esc().
import DOMPurify from 'dompurify';

const SAFE = Symbol('safe-html');
export type SafeHTML = { readonly [SAFE]: true; readonly s: string; toString(): string };
const mk = (s: string): SafeHTML => ({ [SAFE]: true, s, toString: () => s });
const isSafe = (v: unknown): v is SafeHTML => !!v && typeof v === 'object' && (v as any)[SAFE] === true;

const ESC: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const escapeHTML = (v: unknown): string => String(v ?? '').replace(/[&<>"']/g, c => ESC[c]);

function part(v: unknown): string {
  if (v == null || v === false) return '';
  if (isSafe(v)) return v.s;
  if (Array.isArray(v)) return v.map(part).join('');
  return escapeHTML(v);
}
/** Thẻ dựng HTML an toàn: html`<b>${tenNguoiDung}</b>` */
export function html(strings: TemplateStringsArray, ...vals: unknown[]): SafeHTML {
  let s = strings[0];
  for (let i = 0; i < vals.length; i++) s += part(vals[i]) + strings[i + 1];
  return mk(s);
}
/** Đánh dấu một đoạn HTML là an toàn (chỉ dùng cho hằng số do lập trình viên viết, KHÔNG cho dữ liệu người dùng) */
export const raw = (s: string): SafeHTML => mk(s);

const PURIFY = {
  ADD_TAGS: ['dialog'], ADD_ATTR: ['target', 'open', 'aria-current', 'aria-expanded', 'aria-label', 'role', 'formnovalidate', 'referrerpolicy'],
  FORBID_TAGS: ['script', 'iframe', 'object', 'embed', 'base', 'meta', 'link'],
  ALLOW_DATA_ATTR: true,
} as const;
let purifyN = 0, purifyMs = 0;
function clean(s: string): string {
  const t = performance.now(); const out = DOMPurify.sanitize(s, PURIFY as any) as unknown as string;
  purifyN++; purifyMs += performance.now() - t; return out;
}
/** Ghi HTML vào phần tử – nơi DUY NHẤT trong mã được phép gán innerHTML */
export function setHTML(el: Element | null | undefined, x: SafeHTML | string | null | undefined): void {
  if (!el) return;
  // eslint-disable-next-line no-restricted-properties
  el.innerHTML = x == null ? '' : isSafe(x) ? x.s : clean(String(x));
}
/** Chèn HTML cạnh / trong phần tử (thay insertAdjacentHTML) */
export function insertHTML(el: Element | null | undefined, pos: InsertPosition, x: SafeHTML | string): void {
  if (!el) return;
  // eslint-disable-next-line no-restricted-syntax
  el.insertAdjacentHTML(pos, isSafe(x) ? x.s : clean(String(x)));
}
/** Thống kê để theo dõi hiệu năng lọc HTML (Quản trị → Hạn mức) */
export const purifyStats = () => ({ n: purifyN, ms: Math.round(purifyMs) });
