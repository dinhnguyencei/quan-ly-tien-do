// 6.0 – SAO LƯU TỰ ĐỘNG TOÀN BỘ FIRESTORE (chạy bằng GitHub Actions, 2 giờ sáng Chủ nhật)
// Biến môi trường (GitHub Secrets – KHÔNG ghi vào mã):
//   FIREBASE_SERVICE_ACCOUNT  nội dung JSON khóa service account (quyền Cloud Datastore User / Viewer)
//   BACKUP_PASSWORD           mật khẩu mã hóa (≥ 12 ký tự) – mở lại bằng nút "Khôi phục" trong Cài đặt
//   DRIVE_WEBAPP_URL          địa chỉ Web App Google Apps Script (apps-script/backup-drive.gs)
//   DRIVE_WEBAPP_TOKEN        chuỗi bí mật dùng chung với Apps Script
// Lượt đọc Firestore = số tài liệu (ước tính 3.000–5.000/lần) – nằm trong hạn mức 50.000/ngày.
import { initializeApp, cert } from 'firebase-admin/app';
import { getFirestore, Timestamp } from 'firebase-admin/firestore';
import { webcrypto as crypto } from 'node:crypto';
import { writeFileSync } from 'node:fs';

const need = k => { const v = process.env[k]; if (!v) { console.error('Thiếu biến môi trường ' + k); process.exit(2); } return v; };
const sa = JSON.parse(need('FIREBASE_SERVICE_ACCOUNT'));
const PW = need('BACKUP_PASSWORD');
if (PW.length < 12) { console.error('BACKUP_PASSWORD cần ít nhất 12 ký tự'); process.exit(2); }
initializeApp({ credential: cert(sa) });
const db = getFirestore();

// Timestamp → { __ts: ISO } để JSON hóa và khôi phục đúng kiểu
const enc = v => v instanceof Timestamp ? { __ts: v.toDate().toISOString() }
  : Array.isArray(v) ? v.map(enc) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, enc(x)])) : v;

const docs = {}; let n = 0;
async function walk(ref) {
  const snap = await ref.get();
  for (const d of snap.docs) {
    docs[d.ref.path] = enc(d.data()); n++;
    for (const sub of await d.ref.listCollections()) await walk(sub);
  }
}
for (const c of await db.listCollections()) await walk(c);
// tài liệu "ảo" (chỉ có tập con, không có dữ liệu) – vd projects/{p} chưa ghi: duyệt riêng
for (const p of await db.collection('projects').listDocuments()) {
  if (!docs[p.path]) for (const sub of await p.listCollections()) await walk(sub);
}
const payload = { app: 'cau-tien-do', kind: 'firestore-full', version: process.env.APP_VERSION || '', exportedAt: new Date().toISOString(), project: sa.project_id, count: n, docs };

// mã hóa – cùng thông số với src/crypto.ts để ứng dụng giải mã được
const te = new TextEncoder(), ITER = 600000;
const b64 = u => Buffer.from(u).toString('base64');
const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
const base = await crypto.subtle.importKey('raw', te.encode(PW.normalize('NFC')), 'PBKDF2', false, ['deriveKey']);
const key = await crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: ITER }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt']);
const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, te.encode(JSON.stringify(payload))));
const env = { app: 'cau-tien-do', enc: 'AES-GCM-256', kdf: 'PBKDF2-SHA256', iter: ITER, salt: b64(salt), iv: b64(iv), data: b64(ct), kind: 'firestore-full', version: payload.version, exportedAt: payload.exportedAt, hint: `${n} tài liệu` };
const name = `sao-luu-firestore_${sa.project_id}_${payload.exportedAt.slice(0, 10)}.json`;
const body = JSON.stringify(env);
writeFileSync(name, body);
console.log(`Đã xuất ${n} tài liệu, ${(body.length / 1048576).toFixed(2)} MB (đã mã hóa): ${name}`);

// đẩy lên Google Drive công ty qua Apps Script (giữ 8 bản mới nhất)
if (process.env.DRIVE_WEBAPP_URL) {
  const r = await fetch(process.env.DRIVE_WEBAPP_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain' },
    body: JSON.stringify({ token: need('DRIVE_WEBAPP_TOKEN'), name, keep: 8, content: body }), redirect: 'follow' });
  const t = await r.text();
  if (!r.ok || !/"ok":true/.test(t)) { console.error('Tải lên Drive lỗi:', r.status, t.slice(0, 300)); process.exit(1); }
  console.log('Đã lưu lên Google Drive:', t.slice(0, 200));
}
