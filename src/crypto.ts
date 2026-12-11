import { setHTML, insertHTML } from './ui/html';
// ================================================================ MÃ HÓA FILE SAO LƯU BẰNG MẬT KHẨU (v5.34)
// Web Crypto API có sẵn trong trình duyệt (không thư viện ngoài):
//   khóa = PBKDF2-SHA256(mật khẩu, salt ngẫu nhiên 16 byte, 600 000 vòng) → AES-GCM 256 bit, IV ngẫu nhiên 12 byte.
// AES-GCM vừa mã hóa vừa chống sửa: sai mật khẩu hoặc file bị sửa → giải mã báo lỗi, không ra dữ liệu rác.
// Mật khẩu KHÔNG được lưu ở đâu cả – quên mật khẩu là không mở được file.
export interface EncEnvelope {
  app: 'cau-tien-do'; enc: 'AES-GCM-256'; kdf: 'PBKDF2-SHA256'; iter: number;
  salt: string; iv: string; data: string; // base64
  kind?: string; version?: string; exportedAt?: string; hint?: string;
}
const ITER = 600_000;
const te = new TextEncoder(), td = new TextDecoder();
const b64 = (u: Uint8Array) => { let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000)); return btoa(s); };
const unb64 = (s: string): Uint8Array<ArrayBuffer> => Uint8Array.from(atob(s), c => c.charCodeAt(0)) as Uint8Array<ArrayBuffer>;
async function deriveKey(pw: string, salt: Uint8Array<ArrayBuffer>, iter: number): Promise<CryptoKey> {
  const base = await crypto.subtle.importKey('raw', te.encode(pw.normalize('NFC')), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: iter }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
export const isEncrypted = (o: any): o is EncEnvelope => !!o && o.enc === 'AES-GCM-256' && typeof o.data === 'string';
/** Mã hóa một đối tượng JSON; các trường meta (kind, version, exportedAt, hint) để nguyên cho dễ nhận biết file. */
export async function encryptJSON(obj: unknown, pw: string, meta: Partial<EncEnvelope> = {}): Promise<EncEnvelope> {
  if (!crypto?.subtle) throw new Error('Trình duyệt không hỗ trợ mã hóa (cần mở trang qua https).');
  const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveKey(pw, salt, ITER);
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, te.encode(JSON.stringify(obj))));
  return { app: 'cau-tien-do', enc: 'AES-GCM-256', kdf: 'PBKDF2-SHA256', iter: ITER, salt: b64(salt), iv: b64(iv), data: b64(ct), ...meta };
}
export async function decryptJSON<T = any>(env: EncEnvelope, pw: string): Promise<T> {
  if (!crypto?.subtle) throw new Error('Trình duyệt không hỗ trợ giải mã (cần mở trang qua https).');
  const key = await deriveKey(pw, unb64(env.salt), env.iter || ITER);
  let pt: ArrayBuffer;
  try { pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(env.iv) }, key, unb64(env.data)); }
  catch { throw new Error('Sai mật khẩu hoặc file sao lưu đã bị thay đổi.'); }
  return JSON.parse(td.decode(pt));
}
/** Đánh giá nhanh độ mạnh mật khẩu – chỉ để nhắc người dùng. */
export function pwStrength(pw: string): { ok: boolean; msg: string } {
  if (pw.length < 8) return { ok: false, msg: 'Mật khẩu cần ít nhất 8 ký tự.' };
  const kinds = [/[a-z]/, /[A-Z]/, /\d/, /[^A-Za-z0-9]/].filter(r => r.test(pw)).length;
  return kinds >= 3 || pw.length >= 14 ? { ok: true, msg: 'Mật khẩu tốt.' } : { ok: true, msg: 'Nên trộn chữ hoa, chữ thường, số và ký tự đặc biệt.' };
}
/**
 * Hộp thoại hỏi mật khẩu. mode 'set': đặt mật khẩu mới (nhập 2 lần, cho phép bỏ qua = không mã hóa → trả '').
 * mode 'ask': mở file đã mã hóa. Hủy → null.
 */
export function askPassword(mode: 'set' | 'ask', title: string, note = ''): Promise<string | null> {
  return new Promise(res => {
    let d = document.getElementById('dlgPw') as HTMLDialogElement | null;
    if (!d) { d = document.createElement('dialog'); d.id = 'dlgPw'; d.className = 'dlg-pw'; document.body.appendChild(d); }
    setHTML(d, `<form method="dialog" class="pw-f"><h3>🔐 ${title}</h3>${note ? `<p class="small muted">${note}</p>` : ''}
      <label>Mật khẩu<input type="password" id="pw1" autocomplete="${mode === 'set' ? 'new-password' : 'current-password'}" required></label>
      ${mode === 'set' ? '<label>Nhập lại mật khẩu<input type="password" id="pw2" autocomplete="new-password"></label><p class="tiny" id="pwMsg"></p><p class="tiny muted">Mật khẩu không được lưu ở đâu. Quên mật khẩu thì không mở được file – hãy ghi lại ở nơi an toàn.</p>' : '<p class="tiny" id="pwMsg"></p>'}
      <div class="btns"><button class="btn ok" value="ok">${mode === 'set' ? 'Mã hóa và tải về' : 'Mở file'}</button>${mode === 'set' ? '<button class="btn ghost" value="plain" formnovalidate>Không mã hóa</button>' : ''}<button class="btn ghost" value="cancel" formnovalidate>Hủy</button></div></form>`);
    const p1 = d.querySelector('#pw1') as HTMLInputElement, p2 = d.querySelector('#pw2') as HTMLInputElement | null, msg = d.querySelector('#pwMsg') as HTMLElement;
    p1.oninput = () => { if (mode === 'set') msg.textContent = pwStrength(p1.value).msg; };
    d.querySelector('form')!.onsubmit = (e: SubmitEvent) => {
      const v = (e.submitter as HTMLButtonElement)?.value;
      if (v === 'cancel') { res(null); return; }
      if (v === 'plain') { if (confirm('Tải file sao lưu KHÔNG mã hóa? Ai có file đều đọc được toàn bộ dữ liệu.')) res(''); else { e.preventDefault(); } return; }
      if (mode === 'set') {
        const st = pwStrength(p1.value);
        if (!st.ok) { e.preventDefault(); msg.textContent = st.msg; return; }
        if (p2 && p1.value !== p2.value) { e.preventDefault(); msg.textContent = 'Hai lần nhập không khớp.'; return; }
      }
      res(p1.value);
    };
    d.onclose = () => { if (d!.returnValue === '' ) res(null); };
    d.showModal(); p1.focus();
  });
}
