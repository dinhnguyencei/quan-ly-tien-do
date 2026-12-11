// Kiểm thử luật Firestore 6.0 trên Firebase Emulator.
// Chạy: npm run test:rules   (cần Java; CI GitHub Actions tự chạy)
import { readFileSync } from 'node:fs';
import { describe, it, beforeAll, afterAll, beforeEach } from 'vitest';
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { doc, getDoc, setDoc, updateDoc, deleteDoc, serverTimestamp, collection, addDoc } from 'firebase/firestore';

const PROJECT = 'demo-tien-do-rules';
let env;
const now = () => Math.floor(Date.now() / 1000);
// token đăng nhập Google hợp lệ; ghi đè từng phần để thử ca xấu
const tok = (email, o = {}) => ({ email, email_verified: true, firebase: { sign_in_provider: 'google.com' }, auth_time: now() - 60, ...o });
const as = (uid, email, o) => env.authenticatedContext(uid, tok(email, o)).firestore();
const anon = () => env.unauthenticatedContext().firestore();

const USERS = {
  admin1: { email: 'admin1@x.vn', role: 'admin', bridges: [] },
  ed1: { email: 'ed1@x.vn', role: 'editor', bridges: ['C1', 'C3', 'qnhn:K57'] },
  view1: { email: 'view1@x.vn', role: 'viewer', bridges: [], projects: ['main'] },
  tnv1: { email: 'tnv1@x.vn', role: 'viewer', bridges: [], ptn: 'tnv' },
  kt1: { email: 'kt1@x.vn', role: 'viewer', bridges: [], ptn: 'ketoan' },
  tr1: { email: 'tr1@x.vn', role: 'viewer', bridges: [], ptn: 'truong' },
  off1: { email: 'off1@x.vn', role: 'editor', bridges: ['C1'], active: false },
  pend1: { email: 'pend1@x.vn', role: 'pending', bridges: [] },
};
const U = id => as(id, USERS[id].email);
const ROOT = () => as('RbdysFeLNvYegr9ofR9XHCnkbD63', 'lasxd1229xl3qnhn@gmail.com');

beforeAll(async () => {
  env = await initializeTestEnvironment({ projectId: PROJECT, firestore: { rules: readFileSync('firebase/firestore.rules', 'utf8'), host: '127.0.0.1', port: 8080 } });
});
afterAll(async () => { await env?.cleanup(); });
beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async c => {
    const db = c.firestore();
    for (const [id, u] of Object.entries(USERS)) await setDoc(doc(db, 'users', id), u);
    await setDoc(doc(db, 'invites', 'new@x.vn'), { role: 'editor', bridges: ['C1'], name: 'Người mới' });
    await setDoc(doc(db, 'progress', 'C1'), { prog: {} });
    await setDoc(doc(db, 'progress', 'C2'), { prog: {} });
    await setDoc(doc(db, 'progress', 'C3'), { prog: {}, cuKieu: 1 });
    await setDoc(doc(db, 'users', 'leg1'), { email: 'leg@x.vn', role: 'viewer', bridges: [], uid: 'leg1', photoURL: 'x' });
    await setDoc(doc(db, 'projects', 'qnhn'), { name: 'QN–HN' });
    await setDoc(doc(db, 'projects', 'qnhn', 'progress', 'K57'), { prog: {} });
    await setDoc(doc(db, 'projects', 'khac', 'progress', 'X1'), { prog: {} });
    await setDoc(doc(db, 'logs', 'l1'), { uid: 'ed1', kind: 'prog', code: 'C1-1' });
    await setDoc(doc(db, 'auditLogs', 'a1'), { uid: 'tr1', col: 'staff' });
    await setDoc(doc(db, 'samples', 's1'), { id: 's1', projectId: 'main', ngayLay: '2026-11-05', status: 'testing' });
    await setDoc(doc(db, 'samples', 's2'), { id: 's2', projectId: 'main', ngayLay: '2026-12-02', status: 'testing' });
    await setDoc(doc(db, 'payments', 'p1'), { id: 'p1', projectId: 'main', ngayDeNghi: '2026-11-20', status: 'submitted' });
    await setDoc(doc(db, 'locks', 'main_2026-11'), { projectId: 'main', month: '2026-11', reason: 'Nghiệm thu đợt 11', by: 'admin1@x.vn' });
  });
});

describe('Phiên đăng nhập', () => {
  it('chưa đăng nhập không đọc được gì', () => assertFails(getDoc(doc(anon(), 'progress', 'C1'))));
  it('đăng nhập email/mật khẩu bị chặn', () => assertFails(getDoc(doc(as('ed1', 'ed1@x.vn', { firebase: { sign_in_provider: 'password' } }), 'progress', 'C1'))));
  it('email chưa xác minh bị chặn', () => assertFails(getDoc(doc(as('ed1', 'ed1@x.vn', { email_verified: false }), 'progress', 'C1'))));
  it('phiên quá 30 ngày bị chặn', () => assertFails(getDoc(doc(as('ed1', 'ed1@x.vn', { auth_time: now() - 31 * 86400 }), 'progress', 'C1'))));
  it('phiên hợp lệ đọc được', () => assertSucceeds(getDoc(doc(U('ed1'), 'progress', 'C1'))));
  it('tài khoản bị vô hiệu hóa (active=false) bị chặn ngay', () => assertFails(getDoc(doc(U('off1'), 'progress', 'C1'))));
  it('người chờ duyệt không đọc được tiến độ', () => assertFails(getDoc(doc(U('pend1'), 'progress', 'C1'))));
});

describe('Tấn công: tự nâng quyền', () => {
  it('nhập liệu tự đổi role thành admin', () => assertFails(updateDoc(doc(U('ed1'), 'users', 'ed1'), { role: 'admin' })));
  it('nhập liệu tự thêm cầu vào quyền của mình', () => assertFails(updateDoc(doc(U('ed1'), 'users', 'ed1'), { bridges: ['C1', 'C2'] })));
  it('người dùng tự gán vai trò PTN', () => assertFails(updateDoc(doc(U('view1'), 'users', 'view1'), { ptn: 'ketoan' })));
  it('người bị vô hiệu hóa tự bật lại active', () => assertFails(updateDoc(doc(U('off1'), 'users', 'off1'), { active: true })));
  it('người chờ duyệt tự lên editor khi không có lời mời', () => assertFails(updateDoc(doc(U('pend1'), 'users', 'pend1'), { role: 'editor' })));
  it('tài khoản mới tự tạo hồ sơ role admin', () => assertFails(setDoc(doc(as('n1', 'la@x.vn'), 'users', 'n1'), { email: 'la@x.vn', role: 'admin', bridges: [] })));
  it('tài khoản mới tự đặt active', () => assertFails(setDoc(doc(as('n1', 'la@x.vn'), 'users', 'n1'), { email: 'la@x.vn', role: 'pending', bridges: [], active: true })));
  it('tài khoản mới tạo hồ sơ chờ duyệt: được', () => assertSucceeds(setDoc(doc(as('n1', 'la@x.vn'), 'users', 'n1'), { email: 'la@x.vn', role: 'pending', bridges: [] })));
  it('tạo hồ sơ hộ người khác', () => assertFails(setDoc(doc(as('n1', 'la@x.vn'), 'users', 'n2'), { email: 'la@x.vn', role: 'pending', bridges: [] })));
  it('có lời mời: nhận đúng quyền được mời', () => assertSucceeds(setDoc(doc(as('n3', 'new@x.vn'), 'users', 'n3'), { email: 'new@x.vn', role: 'editor', bridges: ['C1'] })));
  it('có lời mời nhưng tự thêm cầu', () => assertFails(setDoc(doc(as('n3', 'new@x.vn'), 'users', 'n3'), { email: 'new@x.vn', role: 'editor', bridges: ['C1', 'C2'] })));
  it('tự sửa tên của mình: được', () => assertSucceeds(updateDoc(doc(U('ed1'), 'users', 'ed1'), { name: 'Nguyễn Văn A' })));
  it('quản trị gốc (UID) tạo hồ sơ quản trị: được', () => assertSucceeds(setDoc(doc(ROOT(), 'users', 'RbdysFeLNvYegr9ofR9XHCnkbD63'), { email: 'lasxd1229xl3qnhn@gmail.com', role: 'admin', bridges: [] })));
  it('email quản trị nhưng sai UID không tự lên quản trị', () => assertFails(setDoc(doc(as('khac', 'lasxd1229xl3qnhn@gmail.com'), 'users', 'khac'), { email: 'lasxd1229xl3qnhn@gmail.com', role: 'admin', bridges: [] })));
  it('hồ sơ cũ có trường lạ sẵn: quản trị vẫn sửa được quyền', () => assertSucceeds(updateDoc(doc(U('admin1'), 'users', 'leg1'), { role: 'editor' })));
  it('hồ sơ cũ có trường lạ sẵn: không thêm trường lạ mới', () => assertFails(updateDoc(doc(U('admin1'), 'users', 'leg1'), { khac: 2 })));
  it('tiến độ cũ có trường lạ sẵn: vẫn nhập được', () => assertSucceeds(updateDoc(doc(U('ed1'), 'progress', 'C3'), { prog: { a: 1 }, updatedAt: serverTimestamp() })));
  it('quản trị ghi trường lạ vào hồ sơ', () => assertFails(updateDoc(doc(U('admin1'), 'users', 'ed1'), { hack: 1 })));
  it('quản trị vô hiệu hóa người dùng: được', () => assertSucceeds(updateDoc(doc(U('admin1'), 'users', 'ed1'), { active: false, disabledReason: 'Nghỉ việc' })));
  it('không ai xóa cứng hồ sơ', () => assertFails(deleteDoc(doc(U('admin1'), 'users', 'ed1'))));
  it('người dùng không đọc hồ sơ người khác', () => assertFails(getDoc(doc(U('ed1'), 'users', 'view1'))));
  it('chỉ quản trị tạo lời mời', () => assertFails(setDoc(doc(U('ed1'), 'invites', 'b@x.vn'), { role: 'admin', bridges: [] })));
});

describe('Tấn công: ghi sang dự án / cầu không được giao', () => {
  it('ghi cầu được giao: được', () => assertSucceeds(updateDoc(doc(U('ed1'), 'progress', 'C1'), { prog: { 'C1-1': { done: true, date: '2026-12-01' } }, updatedAt: serverTimestamp() })));
  it('ghi cầu không được giao', () => assertFails(updateDoc(doc(U('ed1'), 'progress', 'C2'), { prog: { x: 1 } })));
  it('ghi dự án khác được giao đúng cầu: được', () => assertSucceeds(updateDoc(doc(U('ed1'), 'projects', 'qnhn', 'progress', 'K57'), { prog: { a: 1 }, updatedAt: serverTimestamp() })));
  it('ghi dự án không được giao', () => assertFails(updateDoc(doc(U('ed1'), 'projects', 'khac', 'progress', 'X1'), { prog: { a: 1 } })));
  it('bản ứng dụng cũ ghi tiến độ không kèm giờ máy chủ: bị từ chối', () => assertFails(updateDoc(doc(U('ed1'), 'progress', 'C1'), { prog: { x: 1 } })));
  it('ghi tiến độ với giờ tự đặt: bị từ chối', () => assertFails(updateDoc(doc(U('ed1'), 'progress', 'C1'), { prog: { x: 1 }, updatedAt: '2026-12-01' })));
  it('quản trị sửa cấu hình cầu kèm giờ máy chủ: được', () => assertSucceeds(setDoc(doc(U('admin1'), 'bridges', 'C1'), { config: { name: 'Cầu C1' }, updatedAt: serverTimestamp() })));
  it('ghi trường lạ vào tiến độ', () => assertFails(updateDoc(doc(U('ed1'), 'progress', 'C1'), { hack: 1 })));
  it('người chỉ xem ghi tiến độ', () => assertFails(updateDoc(doc(U('view1'), 'progress', 'C1'), { prog: { a: 1 } })));
  it('người chỉ xem dự án main đọc dự án khác', () => assertFails(getDoc(doc(U('view1'), 'projects', 'qnhn', 'progress', 'K57'))));
  it('nhập liệu sửa cấu hình cầu', () => assertFails(setDoc(doc(U('ed1'), 'bridges', 'C1'), { config: {} })));
  it('nhập liệu xóa tiến độ', () => assertFails(deleteDoc(doc(U('ed1'), 'progress', 'C1'))));
});

describe('Tấn công: sửa nhật ký', () => {
  const log = uid => ({ uid, bridge: 'C1', kind: 'prog', code: 'C1-1', before: '', after: 'Đã', email: 'ed1@x.vn', name: 'A', t: serverTimestamp() });
  it('thêm nhật ký đúng người: được', () => assertSucceeds(addDoc(collection(U('ed1'), 'logs'), log('ed1'))));
  it('thêm nhật ký giả danh người khác', () => assertFails(addDoc(collection(U('ed1'), 'logs'), log('admin1'))));
  it('thêm nhật ký với thời gian tự đặt', () => assertFails(addDoc(collection(U('ed1'), 'logs'), { ...log('ed1'), t: '2020-01-01' })));
  it('sửa nhật ký', () => assertFails(updateDoc(doc(U('admin1'), 'logs', 'l1'), { after: 'x' })));
  it('xóa nhật ký', () => assertFails(deleteDoc(doc(U('admin1'), 'logs', 'l1'))));
  it('sửa nhật ký hệ thống', () => assertFails(updateDoc(doc(U('admin1'), 'auditLogs', 'a1'), { col: 'x' })));
  it('thí nghiệm viên đọc nhật ký hệ thống', () => assertFails(getDoc(doc(U('tnv1'), 'auditLogs', 'a1'))));
});

describe('Tấn công: đọc / ghi thanh toán khi không phải kế toán', () => {
  it('thí nghiệm viên đọc thanh toán', () => assertFails(getDoc(doc(U('tnv1'), 'payments', 'p1'))));
  it('nhập liệu tiến độ đọc thanh toán', () => assertFails(getDoc(doc(U('ed1'), 'payments', 'p1'))));
  it('kế toán đọc thanh toán: được', () => assertSucceeds(getDoc(doc(U('kt1'), 'payments', 'p1'))));
  it('trưởng PTN đọc thanh toán: được', () => assertSucceeds(getDoc(doc(U('tr1'), 'payments', 'p1'))));
  it('trưởng PTN sửa thanh toán', () => assertFails(updateDoc(doc(U('tr1'), 'payments', 'p1'), { status: 'paid' })));
  it('thí nghiệm viên đọc đơn giá', () => assertFails(getDoc(doc(U('tnv1'), 'prices', 'main'))));
  it('xóa cứng đợt thanh toán', () => assertFails(deleteDoc(doc(U('kt1'), 'payments', 'p1'))));
});

describe('Tấn công: sửa số liệu kỳ đã khóa', () => {
  it('thí nghiệm viên sửa mẫu tháng đã khóa', () => assertFails(updateDoc(doc(U('tnv1'), 'samples', 's1'), { status: 'review' })));
  it('trưởng PTN sửa mẫu tháng đã khóa', () => assertFails(updateDoc(doc(U('tr1'), 'samples', 's1'), { status: 'issued' })));
  it('chuyển mẫu tháng mở sang tháng đã khóa', () => assertFails(updateDoc(doc(U('tr1'), 'samples', 's2'), { ngayLay: '2026-11-30' })));
  it('sửa mẫu tháng chưa khóa: được', () => assertSucceeds(updateDoc(doc(U('tnv1'), 'samples', 's2'), { status: 'review' })));
  it('quản trị sửa mẫu tháng đã khóa: được', () => assertSucceeds(updateDoc(doc(U('admin1'), 'samples', 's1'), { status: 'review' })));
  it('kế toán sửa đợt thanh toán tháng đã khóa', () => assertFails(updateDoc(doc(U('kt1'), 'payments', 'p1'), { status: 'approved' })));
  it('kế toán tự mở khóa kỳ', () => assertFails(deleteDoc(doc(U('kt1'), 'locks', 'main_2026-11'))));
  it('quản trị khóa kỳ không ghi lý do', () => assertFails(setDoc(doc(U('admin1'), 'locks', 'main_2026-12'), { projectId: 'main', month: '2026-12', reason: '' })));
  it('quản trị khóa kỳ có lý do: được', () => assertSucceeds(setDoc(doc(U('admin1'), 'locks', 'main_2026-12'), { projectId: 'main', month: '2026-12', reason: 'Nghiệm thu đợt 12' })));
  it('thí nghiệm viên phát hành phiếu', () => assertFails(updateDoc(doc(U('tnv1'), 'samples', 's2'), { status: 'issued' })));
});

describe('Ma trận vai trò PTN × tập dữ liệu', () => {
  const read = { staff: ['tr1', 'tnv1'], equipment: ['tr1', 'tnv1'], tasks: ['tr1', 'tnv1', 'kt1'], samples: ['tr1', 'tnv1', 'kt1'], payments: ['tr1', 'kt1'] };
  const deny = { staff: ['kt1', 'ed1', 'view1'], equipment: ['kt1', 'ed1'], tasks: ['ed1', 'view1'], samples: ['ed1', 'view1'], payments: ['tnv1', 'ed1', 'view1'] };
  for (const [col, ids] of Object.entries(read)) for (const id of ids) it(`${id} đọc ${col}: được`, () => assertSucceeds(getDoc(doc(U(id), col, 'z'))));
  for (const [col, ids] of Object.entries(deny)) for (const id of ids) it(`${id} đọc ${col}: bị chặn`, () => assertFails(getDoc(doc(U(id), col, 'z'))));
  it('thí nghiệm viên sửa thiết bị', () => assertFails(setDoc(doc(U('tnv1'), 'equipment', 'e1'), { id: 'e1' })));
  it('trưởng PTN sửa thiết bị: được', () => assertSucceeds(setDoc(doc(U('tr1'), 'equipment', 'e1'), { id: 'e1', ten: 'Máy nén' })));
  it('trưởng PTN xóa cứng thiết bị', () => assertFails(deleteDoc(doc(U('tr1'), 'equipment', 'e1'))));
  it('tập không khai báo bị từ chối', () => assertFails(getDoc(doc(U('admin1'), 'bimat', 'x'))));
});
