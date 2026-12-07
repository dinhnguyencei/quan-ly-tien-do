// Kiểm thử quy tắc Firestore – ma trận quyền PTN (v5.30)
// Chạy: npm i @firebase/rules-unit-testing firebase && firebase emulators:exec --only firestore "node rules.test.mjs"
import { initializeTestEnvironment, assertSucceeds, assertFails } from '@firebase/rules-unit-testing';
import { readFileSync } from 'node:fs';
import { doc, getDoc, setDoc, updateDoc } from 'firebase/firestore';

const env = await initializeTestEnvironment({ projectId: 'tien-do-test', firestore: { rules: readFileSync('firestore.rules', 'utf8'), host: '127.0.0.1', port: 8085 } });
const U = { admin: { role: 'admin' }, truong: { role: 'viewer', ptn: 'truong' }, tnv: { role: 'editor', ptn: 'tnv' }, ketoan: { role: 'viewer', ptn: 'ketoan' }, xem: { role: 'viewer', ptn: 'xem' }, none: { role: 'viewer' }, pending: { role: 'pending', ptn: 'truong' } };
await env.withSecurityRulesDisabled(async c => {
  const db = c.firestore();
  for (const [k, v] of Object.entries(U)) await setDoc(doc(db, 'users/' + k), { email: k + '@x.vn', name: k, bridges: [], ...v });
  await setDoc(doc(db, 'staff/HL-1'), { hoTen: 'A' }); await setDoc(doc(db, 'staff/HL-1/private/info'), { namSinh: 1990 });
  await setDoc(doc(db, 'equipment/NEN-01'), { ten: 'Máy nén' });
  await setDoc(doc(db, 'samples/S1'), { status: 'testing' }); await setDoc(doc(db, 'samples/S2'), { status: 'issued' });
  await setDoc(doc(db, 'payments/P1'), { soDot: 1 }); await setDoc(doc(db, 'prices/main'), { items: {} });
});
const as = k => env.authenticatedContext(k, { email: k + '@x.vn', email_verified: true }).firestore();
let pass = 0, fail = 0;
const T = async (name, ok, p) => { try { await (ok ? assertSucceeds(p) : assertFails(p)); pass++; } catch (e) { fail++; console.log('✗', name); } };
// đọc
for (const [k, read] of Object.entries({ admin: 1, truong: 1, tnv: 1, ketoan: 0, xem: 1, none: 0, pending: 0 })) await T(`${k} đọc staff`, read, getDoc(doc(as(k), 'staff/HL-1')));
for (const [k, read] of Object.entries({ admin: 1, truong: 1, tnv: 0, ketoan: 0, xem: 0 })) await T(`${k} đọc private`, read, getDoc(doc(as(k), 'staff/HL-1/private/info')));
for (const [k, read] of Object.entries({ admin: 1, truong: 1, tnv: 0, ketoan: 1, xem: 0 })) await T(`${k} đọc payments`, read, getDoc(doc(as(k), 'payments/P1')));
for (const [k, read] of Object.entries({ admin: 1, truong: 1, tnv: 1, ketoan: 1, xem: 1, none: 0 })) await T(`${k} đọc samples`, read, getDoc(doc(as(k), 'samples/S1')));
// ghi
await T('truong sửa thiết bị', 1, updateDoc(doc(as('truong'), 'equipment/NEN-01'), { ten: 'x' }));
await T('tnv sửa thiết bị', 0, updateDoc(doc(as('tnv'), 'equipment/NEN-01'), { ten: 'x' }));
await T('tnv nhập kết quả', 1, updateDoc(doc(as('tnv'), 'samples/S1'), { status: 'review' }));
await T('tnv phát hành', 0, updateDoc(doc(as('tnv'), 'samples/S1'), { status: 'issued' }));
await T('tnv sửa phiếu đã phát hành', 0, updateDoc(doc(as('tnv'), 'samples/S2'), { ketLuan: 'dat' }));
await T('tnv xóa mềm', 0, updateDoc(doc(as('tnv'), 'samples/S1'), { deleted: true }));
await T('tnv tạo mẫu', 1, setDoc(doc(as('tnv'), 'samples/S3'), { status: 'received' }));
await T('xem tạo mẫu', 0, setDoc(doc(as('xem'), 'samples/S4'), { status: 'received' }));
await T('truong phát hành', 1, updateDoc(doc(as('truong'), 'samples/S1'), { status: 'issued' }));
await T('ketoan sửa đơn giá', 1, setDoc(doc(as('ketoan'), 'prices/main'), { items: { 22: { donGia: 1 } } }));
await T('truong sửa đơn giá', 0, setDoc(doc(as('truong'), 'prices/main'), { items: {} }));
await T('ketoan lập đợt', 1, setDoc(doc(as('ketoan'), 'payments/P2'), { soDot: 2 }));
await T('tự cấp vai trò PTN khi đăng ký', 0, setDoc(doc(as('newbie'), 'users/newbie'), { email: 'newbie@x.vn', role: 'pending', ptn: 'truong' }));
await T('đăng ký bình thường', 1, setDoc(doc(as('newbie2'), 'users/newbie2'), { email: 'newbie2@x.vn', role: 'pending' }));
await T('nhật ký đúng uid', 1, setDoc(doc(as('tnv'), 'auditLogs/L1'), { uid: 'tnv' }));
await T('nhật ký giả uid', 0, setDoc(doc(as('tnv'), 'auditLogs/L2'), { uid: 'admin' }));
await T('tnv đọc nhật ký', 0, getDoc(doc(as('tnv'), 'auditLogs/L1')));
console.log(`Kết quả: ${pass} đạt, ${fail} không đạt`);
await env.cleanup(); process.exit(fail ? 1 : 0);
