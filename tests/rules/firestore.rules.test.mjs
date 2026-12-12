// Kiểm thử luật Firestore 6.0 trên Firebase Emulator.
// Chạy: npm run test:rules   (cần Java; CI GitHub Actions tự chạy)
import { readFileSync } from 'node:fs';
import { describe, it, beforeAll, afterAll, beforeEach } from 'vitest';
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { doc, getDoc, setDoc, updateDoc, deleteDoc, serverTimestamp, collection, addDoc, increment } from 'firebase/firestore';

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
  it('bản ứng dụng cũ ghi tiến độ không kèm giờ máy chủ: giai đoạn chuyển tiếp: tạm cho phép', () => assertSucceeds(updateDoc(doc(U('ed1'), 'progress', 'C1'), { prog: { x: 1 } })));
  it('chuyển tiếp: bản cũ ghi đè (set) xóa updatedAt cũ: tạm cho phép', () => env.withSecurityRulesDisabled(c => updateDoc(doc(c.firestore(), 'progress', 'C1'), { updatedAt: new Date(2026, 0, 1) })).then(() => assertSucceeds(setDoc(doc(U('ed1'), 'progress', 'C1'), { prog: { y: 1 } }))));
  it('chuyển tiếp: bản cũ ghi gộp giữ updatedAt cũ: tạm cho phép', () => env.withSecurityRulesDisabled(c => updateDoc(doc(c.firestore(), 'progress', 'C1'), { updatedAt: new Date(2026, 0, 1) })).then(() => assertSucceeds(updateDoc(doc(U('ed1'), 'progress', 'C1'), { prog: { z: 1 } }))));
  it('Tấn công: đặt updatedAt tương lai để giấu thay đổi', () => assertFails(updateDoc(doc(U('ed1'), 'progress', 'C1'), { prog: { x: 1 }, updatedAt: new Date(2030, 0, 1) })));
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

// ===================== 6.3 – vai trò theo dự án + Ban giám đốc =====================
describe('6.3 – thành viên dự án, Ban giám đốc', () => {
  const seed = () => env.withSecurityRulesDisabled(async c => {
    const db = c.firestore();
    await setDoc(doc(db, 'users', 'pm1'), { email: 'pm1@x.vn', role: 'viewer', bridges: [], projects: [] });
    await setDoc(doc(db, 'users', 'nh1'), { email: 'nh1@x.vn', role: 'viewer', bridges: [], projects: [] });
    await setDoc(doc(db, 'users', 'xm1'), { email: 'xm1@x.vn', role: 'viewer', bridges: [], projects: [] });
    await setDoc(doc(db, 'users', 'bgd1'), { email: 'bgd1@x.vn', role: 'bgd', bridges: [] });
    await setDoc(doc(db, 'users', 'pend2'), { email: 'moi2@x.vn', role: 'pending', bridges: [] });
    await setDoc(doc(db, 'projects', 'qnhn', 'members', 'pm1@x.vn'), { email: 'pm1@x.vn', role: 'pda' });
    await setDoc(doc(db, 'projects', 'qnhn', 'members', 'nh1@x.vn'), { email: 'nh1@x.vn', role: 'nhap', sc: ['K57'] });
    await setDoc(doc(db, 'projects', 'qnhn', 'members', 'xm1@x.vn'), { email: 'xm1@x.vn', role: 'xem' });
    await setDoc(doc(db, 'projects', 'qnhn', 'members', 'moi@x.vn'), { email: 'moi@x.vn', role: 'nhap', sc: ['K57'] });
    await setDoc(doc(db, 'projects', 'qnhn', 'members', 'moi2@x.vn'), { email: 'moi2@x.vn', role: 'xem' });
    await setDoc(doc(db, 'projects', 'qnhn', 'members', 'cu@x.vn'), { email: 'cu@x.vn', role: '' });
    await setDoc(doc(db, 'projects', 'qnhn', 'members', 'pm2@x.vn'), { email: 'pm2@x.vn', role: 'pda' });
    await setDoc(doc(db, 'projects', 'qnhn', 'progress', 'K60'), { prog: {} });
    await setDoc(doc(db, 'projects', 'qnhn', 'bridges', 'K57'), { config: {} });
    await setDoc(doc(db, 'meta', 'registry'), { projects: { main: {}, qnhn: {} } });
  });
  beforeEach(seed);
  const P = (u, em) => as(u, em);
  const pg = { prog: { a: 1 }, updatedAt: serverTimestamp() };
  const mem = (role, sc) => ({ email: 'ai@x.vn', role, ...(sc ? { sc } : {}), by: 'pm1@x.vn', at: '2026-12-11' });

  it('phụ trách dự án xem dự án của mình', () => assertSucceeds(getDoc(doc(P('pm1', 'pm1@x.vn'), 'projects', 'qnhn'))));
  it('phụ trách dự án không xem dự án khác', () => assertFails(getDoc(doc(P('pm1', 'pm1@x.vn'), 'progress', 'C1'))));
  it('phụ trách dự án nhập mọi công trình của dự án', () => assertSucceeds(setDoc(doc(P('pm1', 'pm1@x.vn'), 'projects', 'qnhn', 'progress', 'K60'), pg)));
  it('phụ trách dự án sửa cấu hình công trình', () => assertSucceeds(setDoc(doc(P('pm1', 'pm1@x.vn'), 'projects', 'qnhn', 'bridges', 'K57'), { config: { name: 'K57' }, updatedAt: serverTimestamp() })));
  it('phụ trách dự án sửa thông tin dự án', () => assertSucceeds(updateDoc(doc(P('pm1', 'pm1@x.vn'), 'projects', 'qnhn'), { name: 'QN–HN (sửa)' })));
  it('phụ trách dự án không xóa dự án', () => assertFails(deleteDoc(doc(P('pm1', 'pm1@x.vn'), 'projects', 'qnhn'))));
  it('phụ trách dự án không xóa công trình', () => assertFails(deleteDoc(doc(P('pm1', 'pm1@x.vn'), 'projects', 'qnhn', 'bridges', 'K57'))));
  it('phụ trách dự án không ghi sang dự án khác', () => assertFails(setDoc(doc(P('pm1', 'pm1@x.vn'), 'projects', 'khac', 'progress', 'X1'), pg)));
  it('phụ trách dự án mời Nhập liệu', () => assertSucceeds(setDoc(doc(P('pm1', 'pm1@x.vn'), 'projects', 'qnhn', 'members', 'ai@x.vn'), mem('nhap', ['K57']))));
  it('phụ trách dự án mời Chỉ xem', () => assertSucceeds(setDoc(doc(P('pm1', 'pm1@x.vn'), 'projects', 'qnhn', 'members', 'ai@x.vn'), mem('xem'))));
  it('Tấn công: phụ trách dự án cấp quyền phụ trách', () => assertFails(setDoc(doc(P('pm1', 'pm1@x.vn'), 'projects', 'qnhn', 'members', 'ai@x.vn'), mem('pda'))));
  it('Tấn công: phụ trách dự án hạ quyền phụ trách khác', () => assertFails(setDoc(doc(P('pm1', 'pm1@x.vn'), 'projects', 'qnhn', 'members', 'pm2@x.vn'), { ...mem('xem'), email: 'pm2@x.vn' })));
  it('Tấn công: phụ trách dự án tự sửa mình', () => assertFails(setDoc(doc(P('pm1', 'pm1@x.vn'), 'projects', 'qnhn', 'members', 'pm1@x.vn'), { ...mem('xem'), email: 'pm1@x.vn' })));
  it('Tấn công: phụ trách dự án mời vào dự án khác', () => assertFails(setDoc(doc(P('pm1', 'pm1@x.vn'), 'projects', 'khac', 'members', 'ai@x.vn'), mem('xem'))));
  it('phụ trách dự án thu hồi thành viên (role rỗng)', () => assertSucceeds(updateDoc(doc(P('pm1', 'pm1@x.vn'), 'projects', 'qnhn', 'members', 'nh1@x.vn'), { role: '' })));
  it('phụ trách dự án không xóa cứng thành viên', () => assertFails(deleteDoc(doc(P('pm1', 'pm1@x.vn'), 'projects', 'qnhn', 'members', 'nh1@x.vn'))));
  it('thành viên: mã tài liệu phải trùng email', () => assertFails(setDoc(doc(U('admin1'), 'projects', 'qnhn', 'members', 'ai@x.vn'), { ...mem('xem'), email: 'khac@x.vn' })));
  it('quản trị gán phụ trách dự án', () => assertSucceeds(setDoc(doc(U('admin1'), 'projects', 'qnhn', 'members', 'ai@x.vn'), mem('pda'))));
  it('nhập liệu nhập đúng công trình được giao', () => assertSucceeds(setDoc(doc(P('nh1', 'nh1@x.vn'), 'projects', 'qnhn', 'progress', 'K57'), pg)));
  it('Tấn công: nhập liệu ghi công trình không được giao', () => assertFails(setDoc(doc(P('nh1', 'nh1@x.vn'), 'projects', 'qnhn', 'progress', 'K60'), pg)));
  it('Tấn công: nhập liệu sửa cấu hình công trình', () => assertFails(setDoc(doc(P('nh1', 'nh1@x.vn'), 'projects', 'qnhn', 'bridges', 'K57'), { config: {}, updatedAt: serverTimestamp() })));
  it('Tấn công: nhập liệu mời thành viên', () => assertFails(setDoc(doc(P('nh1', 'nh1@x.vn'), 'projects', 'qnhn', 'members', 'ai@x.vn'), mem('xem'))));
  it('Tấn công: nhập liệu tự mở rộng công trình được giao', () => assertFails(updateDoc(doc(P('nh1', 'nh1@x.vn'), 'projects', 'qnhn', 'members', 'nh1@x.vn'), { sc: ['K57', 'K60'] })));
  it('nhập liệu ghi nhật ký dự án', () => assertSucceeds(addDoc(collection(P('nh1', 'nh1@x.vn'), 'projects', 'qnhn', 'logs'), { uid: 'nh1', email: 'nh1@x.vn', kind: 'prog', code: 'K57', t: serverTimestamp() })));
  it('thành viên Chỉ xem đọc được', () => assertSucceeds(getDoc(doc(P('xm1', 'xm1@x.vn'), 'projects', 'qnhn', 'progress', 'K57'))));
  it('Tấn công: thành viên Chỉ xem ghi tiến độ', () => assertFails(setDoc(doc(P('xm1', 'xm1@x.vn'), 'projects', 'qnhn', 'progress', 'K57'), pg)));
  it('Tấn công: Chỉ xem ghi nhật ký', () => assertFails(addDoc(collection(P('xm1', 'xm1@x.vn'), 'projects', 'qnhn', 'logs'), { uid: 'xm1', email: 'xm1@x.vn', kind: 'prog', code: 'K57', t: serverTimestamp() })));
  it('thành viên xem danh sách thành viên dự án', () => assertSucceeds(getDoc(doc(P('xm1', 'xm1@x.vn'), 'projects', 'qnhn', 'members', 'pm1@x.vn'))));
  it('người ngoài không xem thành viên dự án', () => assertFails(getDoc(doc(U('view1'), 'projects', 'qnhn', 'members', 'pm1@x.vn'))));
  it('người được mời đọc thẻ thành viên của chính mình', () => assertSucceeds(getDoc(doc(as('n9', 'moi@x.vn'), 'projects', 'qnhn', 'members', 'moi@x.vn'))));
  it('người mới đọc danh sách dự án (registry)', () => assertSucceeds(getDoc(doc(as('n9', 'moi@x.vn'), 'meta', 'registry'))));
  it('người mới không đọc meta khác', () => assertFails(getDoc(doc(as('n9', 'moi@x.vn'), 'meta', 'khac'))));
  it('thành viên bị thu hồi không xem được', () => assertFails(getDoc(doc(as('cu', 'cu@x.vn'), 'projects', 'qnhn')))); // không có hồ sơ users → không duyệt
  it('người được phụ trách mời tạo tài khoản Chỉ xem', () => assertSucceeds(setDoc(doc(as('n9', 'moi@x.vn'), 'users', 'n9'), { email: 'moi@x.vn', role: 'viewer', bridges: [], projects: [], via: 'qnhn' })));
  it('Tấn công: người được mời tự lên Nhập liệu toàn cục', () => assertFails(setDoc(doc(as('n9', 'moi@x.vn'), 'users', 'n9'), { email: 'moi@x.vn', role: 'editor', bridges: [], projects: [], via: 'qnhn' })));
  it('Tấn công: người được mời tự xem mọi dự án', () => assertFails(setDoc(doc(as('n9', 'moi@x.vn'), 'users', 'n9'), { email: 'moi@x.vn', role: 'viewer', bridges: [], via: 'qnhn' })));
  it('Tấn công: không có thẻ thành viên mà khai via', () => assertFails(setDoc(doc(as('n8', 'la@x.vn'), 'users', 'n8'), { email: 'la@x.vn', role: 'viewer', bridges: [], projects: [], via: 'qnhn' })));
  it('Tấn công: thẻ thành viên đã thu hồi', () => assertFails(setDoc(doc(as('n7', 'cu@x.vn'), 'users', 'n7'), { email: 'cu@x.vn', role: 'viewer', bridges: [], projects: [], via: 'qnhn' })));
  it('người chờ duyệt có thẻ thành viên → Chỉ xem', () => assertSucceeds(updateDoc(doc(as('pend2', 'moi2@x.vn'), 'users', 'pend2'), { role: 'viewer', projects: [], via: 'qnhn' })));
  it('Tấn công: tự đặt role bgd', () => assertFails(setDoc(doc(as('n9', 'moi@x.vn'), 'users', 'n9'), { email: 'moi@x.vn', role: 'bgd', bridges: [] })));
  it('Ban giám đốc xem mọi dự án', () => Promise.all([assertSucceeds(getDoc(doc(as('bgd1', 'bgd1@x.vn'), 'progress', 'C1'))), assertSucceeds(getDoc(doc(as('bgd1', 'bgd1@x.vn'), 'projects', 'khac', 'progress', 'X1')))]));
  it('Ban giám đốc xem thanh toán, mẫu, thiết bị', () => Promise.all([assertSucceeds(getDoc(doc(as('bgd1', 'bgd1@x.vn'), 'payments', 'p1'))), assertSucceeds(getDoc(doc(as('bgd1', 'bgd1@x.vn'), 'samples', 's1'))), assertSucceeds(getDoc(doc(as('bgd1', 'bgd1@x.vn'), 'equipment', 'e1')))]));
  it('Ban giám đốc không xem thông tin cá nhân nhân sự', () => assertFails(getDoc(doc(as('bgd1', 'bgd1@x.vn'), 'staff', 'NV1', 'private', 'p'))));
  it('Tấn công: Ban giám đốc ghi tiến độ', () => assertFails(setDoc(doc(as('bgd1', 'bgd1@x.vn'), 'progress', 'C1'), pg)));
  it('Tấn công: Ban giám đốc ghi thanh toán', () => assertFails(setDoc(doc(as('bgd1', 'bgd1@x.vn'), 'payments', 'p9'), { id: 'p9', projectId: 'main', ngayDeNghi: '2026-12-01' })));
  it('Tấn công: Ban giám đốc có thẻ phụ trách vẫn không ghi', () => env.withSecurityRulesDisabled(c => setDoc(doc(c.firestore(), 'projects', 'qnhn', 'members', 'bgd1@x.vn'), { email: 'bgd1@x.vn', role: 'pda' })).then(() => assertFails(setDoc(doc(as('bgd1', 'bgd1@x.vn'), 'projects', 'qnhn', 'progress', 'K57'), pg))));
  it('quản trị cấp role bgd', () => assertSucceeds(updateDoc(doc(U('admin1'), 'users', 'view1'), { role: 'bgd' })));
  it('người dùng cũ (projects null) vẫn nhập như trước', () => assertSucceeds(setDoc(doc(U('ed1'), 'projects', 'qnhn', 'progress', 'K57'), pg)));
});

// ===================== 6.4 – dự án lưu trữ =====================
describe('6.4 – dự án lưu trữ chỉ đọc', () => {
  beforeEach(() => env.withSecurityRulesDisabled(async c => {
    const db = c.firestore();
    await setDoc(doc(db, 'meta', 'registry'), { projects: { main: { name: 'QN–PLK' }, qnhn: { name: 'QN–HN', status: 'archived' }, khac: { status: 'done' } } });
    await setDoc(doc(db, 'projects', 'qnhn', 'bridges', 'K57'), { config: {} });
  }));
  const pg = { prog: { a: 1 }, updatedAt: serverTimestamp() };
  it('Tấn công: nhập tiến độ dự án lưu trữ', () => assertFails(setDoc(doc(U('ed1'), 'projects', 'qnhn', 'progress', 'K57'), pg)));
  it('Tấn công: quản trị nhập tiến độ dự án lưu trữ', () => assertFails(setDoc(doc(U('admin1'), 'projects', 'qnhn', 'progress', 'K57'), pg)));
  it('Tấn công: sửa cấu hình công trình dự án lưu trữ', () => assertFails(setDoc(doc(U('admin1'), 'projects', 'qnhn', 'bridges', 'K57'), { config: {}, updatedAt: serverTimestamp() })));
  it('Tấn công: sửa thông tin dự án lưu trữ', () => assertFails(updateDoc(doc(U('admin1'), 'projects', 'qnhn'), { name: 'x' })));
  it('dự án lưu trữ vẫn đọc được', () => assertSucceeds(getDoc(doc(U('ed1'), 'projects', 'qnhn', 'progress', 'K57'))));
  it('quản trị bỏ lưu trữ (sửa registry)', () => assertSucceeds(setDoc(doc(U('admin1'), 'meta', 'registry'), { projects: { main: {}, qnhn: { status: 'done' } } })));
  it('Tấn công: người nhập liệu sửa registry để bỏ lưu trữ', () => assertFails(setDoc(doc(U('ed1'), 'meta', 'registry'), { projects: { qnhn: {} } })));
  it('dự án hoàn thành (chưa lưu trữ) vẫn nhập được', () => assertSucceeds(setDoc(doc(U('admin1'), 'projects', 'khac', 'progress', 'X1'), pg)));
  it('dự án gốc nhập bình thường khi có registry', () => assertSucceeds(setDoc(doc(U('ed1'), 'progress', 'C1'), pg)));
});

// ===================== 6.5 – tóm tắt công ty dashboards/company =====================
describe('6.5 – tóm tắt công ty', () => {
  beforeEach(() => env.withSecurityRulesDisabled(async c => {
    const db = c.firestore();
    await setDoc(doc(db, 'meta', 'registry'), { projects: { main: {}, qnhn: { status: 'archived' }, khac: {} } });
    await setDoc(doc(db, 'users', 'pm1'), { email: 'pm1@x.vn', role: 'viewer', bridges: [], projects: [] });
    await setDoc(doc(db, 'users', 'bgd1'), { email: 'bgd1@x.vn', role: 'bgd', bridges: [] });
    await setDoc(doc(db, 'projects', 'khac', 'members', 'pm1@x.vn'), { email: 'pm1@x.vn', role: 'pda' });
    await setDoc(doc(db, 'dashboards', 'company'), { projects: { khac: { name: 'Khác', overall: 10, n: 2, warn: 0, by: 'a@x.vn' } }, last: 'khac' });
  }));
  const ts = serverTimestamp();
  const entry = (by, o = {}) => ({ name: 'X', type: 'Cầu', overall: 42.5, n: 9, warn: 1, by, at: serverTimestamp(), ...o });
  const W = (db, p, e, extra = {}) => setDoc(doc(db, 'dashboards', 'company'), { projects: { [p]: e }, last: p, at: serverTimestamp(), ...extra }, { merge: true });
  it('mọi người đã duyệt đọc tóm tắt (1 lượt)', () => assertSucceeds(getDoc(doc(as('bgd1', 'bgd1@x.vn'), 'dashboards', 'company'))));
  it('người chưa duyệt không đọc', () => assertFails(getDoc(doc(as('n9', 'la@x.vn'), 'dashboards', 'company'))));
  it('nhập liệu cập nhật mục dự án mình', () => assertSucceeds(W(U('ed1'), 'main', entry(USERS.ed1.email))));
  it('phụ trách dự án cập nhật mục dự án mình', () => assertSucceeds(W(as('pm1', 'pm1@x.vn'), 'khac', entry('pm1@x.vn'))));
  it('Tấn công: phụ trách dự án ghi mục dự án khác', () => assertFails(W(as('pm1', 'pm1@x.vn'), 'main', entry('pm1@x.vn'))));
  it('Tấn công: khai last một dự án nhưng sửa dự án khác', () => assertFails(setDoc(doc(as('pm1', 'pm1@x.vn'), 'dashboards', 'company'), { projects: { main: entry('pm1@x.vn') }, last: 'khac', at: ts }, { merge: true })));
  it('Tấn công: xóa mục dự án khác', () => assertFails(setDoc(doc(U('ed1'), 'dashboards', 'company'), { projects: { main: entry(USERS.ed1.email) }, last: 'main', at: ts })));
  it('Tấn công: mạo danh người ghi', () => assertFails(W(U('ed1'), 'main', entry('sep@x.vn'))));
  it('Tấn công: giờ tự đặt', () => assertFails(W(U('ed1'), 'main', entry(USERS.ed1.email, { at: new Date(2030, 0, 1) }))));
  it('Tấn công: thêm trường lạ', () => assertFails(W(U('ed1'), 'main', entry(USERS.ed1.email, { note: 'x' }))));
  it('Tấn công: Chỉ xem ghi tóm tắt', () => assertFails(W(U('view1'), 'main', entry(USERS.view1.email))));
  it('Tấn công: Ban giám đốc ghi tóm tắt', () => assertFails(W(as('bgd1', 'bgd1@x.vn'), 'main', entry('bgd1@x.vn'))));
  it('Tấn công: ghi tóm tắt dự án lưu trữ', () => assertFails(W(U('admin1'), 'qnhn', entry(USERS.admin1.email))));
  it('Tấn công: tài liệu dashboards khác', () => assertFails(setDoc(doc(U('admin1'), 'dashboards', 'khac'), { x: 1 })));
});

// ---------------------------------------------------------------- 6.11 tệp đính kèm (liên kết Google Drive)
describe('6.11 Tệp đính kèm', () => {
  const A = (o = {}) => ({ key: 'qnhn|comp|K57-T1', pid: 'qnhn', kind: 'comp', ref: 'K57-T1', item: 'K57', name: 'K57-T1_20261211.jpg', fileId: 'abcDEF_123-x',
    url: 'https://drive.google.com/file/d/abcDEF_123-x/view', thumb: 'https://drive.google.com/thumbnail?id=abcDEF_123-x&sz=w400', mime: 'image/jpeg', size: 250000,
    takenAt: '2026-12-11T08:00:00.000Z', by: 'ed1@x.vn', note: '', at: serverTimestamp(), ...o });
  const P = { ...{}, key: 'ptn|equip|TB01', pid: 'ptn', kind: 'equip', ref: 'TB01', item: '' };
  const seed = (path, d) => env.withSecurityRulesDisabled(c => setDoc(doc(c.firestore(), ...path), d));
  it('kỹ sư nhập liệu thêm ảnh cấu kiện', () => assertSucceeds(setDoc(doc(U('ed1'), 'projects', 'qnhn', 'attachments', 'a1'), A())));
  it('ghi tên người khác bị chặn', () => assertFails(setDoc(doc(U('ed1'), 'projects', 'qnhn', 'attachments', 'a1'), A({ by: 'admin1@x.vn' }))));
  it('liên kết ngoài Google Drive bị chặn', () => assertFails(setDoc(doc(U('ed1'), 'projects', 'qnhn', 'attachments', 'a1'), A({ url: 'https://evil.example/x' }))));
  it('khóa không khớp dự án bị chặn', () => assertFails(setDoc(doc(U('ed1'), 'projects', 'qnhn', 'attachments', 'a1'), A({ key: 'khac|comp|K57-T1' }))));
  it('loại tệp lạ bị chặn', () => assertFails(setDoc(doc(U('ed1'), 'projects', 'qnhn', 'attachments', 'a1'), A({ mime: 'text/html' }))));
  it('người chỉ xem không thêm được', () => assertFails(setDoc(doc(U('view1'), 'projects', 'qnhn', 'attachments', 'a1'), A({ by: 'view1@x.vn' }))));
  it('Ban giám đốc không thêm được', async () => { await seed(['users', 'bgd1'], { email: 'bgd1@x.vn', role: 'bgd', bridges: [] }); await assertFails(setDoc(doc(as('bgd1', 'bgd1@x.vn'), 'projects', 'qnhn', 'attachments', 'a1'), A({ by: 'bgd1@x.vn' }))); });
  it('nhập liệu theo dự án (thành viên) thêm được', async () => {
    await seed(['users', 'm1'], { email: 'm1@x.vn', role: 'viewer', bridges: [], projects: [] });
    await seed(['projects', 'qnhn', 'members', 'm1@x.vn'], { role: 'nhap', sc: ['K57'] });
    await assertSucceeds(setDoc(doc(as('m1', 'm1@x.vn'), 'projects', 'qnhn', 'attachments', 'a1'), A({ by: 'm1@x.vn' })));
  });
  it('dự án lưu trữ không thêm được', async () => { await seed(['meta', 'registry'], { projects: { qnhn: { status: 'archived' } } }); await assertFails(setDoc(doc(U('ed1'), 'projects', 'qnhn', 'attachments', 'a1'), A())); });
  it('người xem được dự án đọc danh sách', async () => { await seed(['projects', 'main', 'attachments', 'a1'], A({ pid: 'main', key: 'main|comp|K57-T1' })); await assertSucceeds(getDoc(doc(U('view1'), 'projects', 'main', 'attachments', 'a1'))); });
  it('người không thuộc dự án không đọc được', async () => { await seed(['projects', 'qnhn', 'attachments', 'a1'], A()); await assertFails(getDoc(doc(U('view1'), 'projects', 'qnhn', 'attachments', 'a1'))); });
  it('người tải lên gỡ (xóa mềm) được', async () => { await seed(['projects', 'qnhn', 'attachments', 'a1'], A({ at: new Date() })); await assertSucceeds(updateDoc(doc(U('ed1'), 'projects', 'qnhn', 'attachments', 'a1'), { deleted: true, delBy: 'ed1@x.vn', delAt: serverTimestamp() })); });
  it('sửa liên kết sau khi tạo bị chặn', async () => { await seed(['projects', 'qnhn', 'attachments', 'a1'], A({ at: new Date() })); await assertFails(updateDoc(doc(U('ed1'), 'projects', 'qnhn', 'attachments', 'a1'), { url: 'https://drive.google.com/file/d/zzz/view' })); });
  it('người khác không gỡ được', async () => { await seed(['projects', 'qnhn', 'attachments', 'a1'], A({ at: new Date(), by: 'admin1@x.vn' })); await assertFails(updateDoc(doc(U('ed1'), 'projects', 'qnhn', 'attachments', 'a1'), { deleted: true, delBy: 'ed1@x.vn', delAt: serverTimestamp() })); });
  it('xóa hẳn bị chặn kể cả quản trị', async () => { await seed(['projects', 'qnhn', 'attachments', 'a1'], A({ at: new Date() })); await assertFails(deleteDoc(doc(U('admin1'), 'projects', 'qnhn', 'attachments', 'a1'))); });
  it('thí nghiệm viên thêm giấy hiệu chuẩn thiết bị', () => assertSucceeds(setDoc(doc(U('tnv1'), 'ptnAttachments', 'b1'), A({ ...P, by: 'tnv1@x.vn' }))));
  it('kế toán không thêm tệp PTN', () => assertFails(setDoc(doc(U('kt1'), 'ptnAttachments', 'b1'), A({ ...P, by: 'kt1@x.vn' }))));
  it('kế toán đọc tệp PTN', async () => { await seed(['ptnAttachments', 'b1'], A({ ...P })); await assertSucceeds(getDoc(doc(U('kt1'), 'ptnAttachments', 'b1'))); });
  it('kỹ sư ngoài PTN không đọc tệp PTN', async () => { await seed(['ptnAttachments', 'b1'], A({ ...P })); await assertFails(getDoc(doc(U('ed1'), 'ptnAttachments', 'b1'))); });
  it('trưởng PTN gỡ tệp của người khác', async () => { await seed(['ptnAttachments', 'b1'], A({ ...P, by: 'tnv1@x.vn', at: new Date() })); await assertSucceeds(updateDoc(doc(U('tr1'), 'ptnAttachments', 'b1'), { deleted: true, delBy: 'tr1@x.vn', delAt: serverTimestamp() })); });
});
describe('6.11 Tệp đính kèm nhân sự (thông tin cá nhân)', () => {
  const S = (o = {}) => ({ key: 'ptn|staff|HL-001', pid: 'ptn', kind: 'staff', ref: 'HL-001', item: '', name: 'HL-001.pdf', fileId: 'f1', url: 'https://drive.google.com/file/d/f1/view', thumb: '',
    mime: 'application/pdf', size: 100000, takenAt: '2026-12-11T08:00:00.000Z', by: 'tr1@x.vn', note: '', at: serverTimestamp(), ...o });
  it('trưởng PTN thêm bản chụp chứng chỉ', () => assertSucceeds(setDoc(doc(U('tr1'), 'staffAttachments', 'c1'), S())));
  it('thí nghiệm viên không thêm được', () => assertFails(setDoc(doc(U('tnv1'), 'staffAttachments', 'c1'), S({ by: 'tnv1@x.vn' }))));
  it('thí nghiệm viên không đọc được', async () => { await env.withSecurityRulesDisabled(c => setDoc(doc(c.firestore(), 'staffAttachments', 'c1'), S({ at: new Date() }))); await assertFails(getDoc(doc(U('tnv1'), 'staffAttachments', 'c1'))); });
  it('thiết bị không ghi vào ptnAttachments với kind staff', () => assertFails(setDoc(doc(U('tr1'), 'ptnAttachments', 'c1'), S())));
});

// ---------------------------------------------------------------- 6.12 quy trình duyệt kết quả thí nghiệm
describe('6.12 – quy trình duyệt mẫu thí nghiệm', () => {
  const base = { projectId: 'main', ngayLay: '2026-12-01', chiTieu: [1], kq: { _: { giaTri: '30', dat: true } }, kqBy: 'tnv1@x.vn', ketLuan: 'dat' };
  const seed = (o) => env.withSecurityRulesDisabled(c => setDoc(doc(c.firestore(), 'samples', 'S1'), { ...base, ...o }));
  beforeEach(() => env.withSecurityRulesDisabled(async c => {
    await setDoc(doc(c.firestore(), 'users', 'tnv2'), { email: 'tnv2@x.vn', role: 'viewer', bridges: [], ptn: 'tnv' });
  }));
  const upd = (db, o) => setDoc(doc(db, 'samples', 'S1'), o);
  it('nhập kết quả phải ghi đúng người nhập', async () => { await seed({ status: 'testing', kq: {} }); await assertFails(upd(U('tnv1'), { ...base, status: 'testing', kqBy: 'khac@x.vn' })); });
  it('nhập kết quả, gửi kiểm tra', async () => { await seed({ status: 'testing', kq: {} }); await assertSucceeds(upd(U('tnv1'), { ...base, status: 'review' })); });
  it('người khác kiểm tra', async () => { await seed({ status: 'review' }); await assertSucceeds(upd(as('tnv2', 'tnv2@x.vn'), { ...base, status: 'checked', checkBy: 'tnv2@x.vn' })); });
  it('Tấn công: người nhập tự kiểm tra', async () => { await seed({ status: 'review' }); await assertFails(upd(U('tnv1'), { ...base, status: 'checked', checkBy: 'tnv1@x.vn' })); });
  it('Tấn công: kiểm tra ghi tên người khác', async () => { await seed({ status: 'review' }); await assertFails(upd(as('tnv2', 'tnv2@x.vn'), { ...base, status: 'checked', checkBy: 'tr1@x.vn' })); });
  it('Trưởng PTN duyệt sau khi đã kiểm tra', async () => { await seed({ status: 'checked', checkBy: 'tnv2@x.vn' }); await assertSucceeds(upd(U('tr1'), { ...base, status: 'issued', checkBy: 'tnv2@x.vn', duyetBy: 'tr1@x.vn' })); });
  it('Tấn công: duyệt khi chưa kiểm tra', async () => { await seed({ status: 'review' }); await assertFails(upd(U('tr1'), { ...base, status: 'issued', duyetBy: 'tr1@x.vn' })); });
  it('Tấn công: người nhập kết quả tự duyệt', async () => { await seed({ status: 'checked', kqBy: 'tr1@x.vn', checkBy: 'tnv2@x.vn' }); await assertFails(upd(U('tr1'), { ...base, kqBy: 'tr1@x.vn', status: 'issued', checkBy: 'tnv2@x.vn', duyetBy: 'tr1@x.vn' })); });
  it('Tấn công: sửa kết quả rồi duyệt luôn', async () => { await seed({ status: 'checked', checkBy: 'tnv2@x.vn' }); await assertFails(upd(U('tr1'), { ...base, kq: { _: { giaTri: '35', dat: true } }, kqBy: 'tr1@x.vn', status: 'issued', duyetBy: 'tr1@x.vn' })); });
  it('Tấn công: sửa kết quả đã phát hành mà giữ trạng thái phát hành', async () => { await seed({ status: 'issued', duyetBy: 'tr1@x.vn' }); await assertFails(upd(U('tr1'), { ...base, kq: { _: { giaTri: '35', dat: true } }, kqBy: 'tr1@x.vn', status: 'issued', duyetBy: 'tr1@x.vn' })); });
  it('Tấn công: trả lại không có lý do', async () => { await seed({ status: 'review' }); await assertFails(upd(as('tnv2', 'tnv2@x.vn'), { ...base, status: 'testing' })); });
  it('trả lại có lý do', async () => { await seed({ status: 'review' }); await assertSucceeds(upd(as('tnv2', 'tnv2@x.vn'), { ...base, status: 'testing', traLai: { lyDo: 'Sai đơn vị kết quả', by: 'tnv2@x.vn', at: '2026-12-12' } })); });
  it('Tấn công: trả lại mạo danh', async () => { await seed({ status: 'checked', checkBy: 'tnv2@x.vn' }); await assertFails(upd(U('tr1'), { ...base, status: 'testing', traLai: { lyDo: 'Sai đơn vị kết quả', by: 'tnv2@x.vn' } })); });
  it('Tấn công: tạo mẫu ở trạng thái đã phát hành', () => assertFails(setDoc(doc(U('tr1'), 'samples', 'S9'), { ...base, kqBy: 'tr1@x.vn', status: 'issued' })));
});

// ---------------------------------------------------------------- 6.13 giữ nhật ký 12 tháng
describe('6.13 – xóa nhật ký cũ hơn 12 tháng', () => {
  const old = new Date(Date.now() - 400 * 864e5), recent = new Date(Date.now() - 100 * 864e5);
  beforeEach(() => env.withSecurityRulesDisabled(async c => {
    const db = c.firestore();
    await setDoc(doc(db, 'logs', 'old'), { bridge: 'C1', kind: 'prog', code: 'x', t: old });
    await setDoc(doc(db, 'logs', 'new'), { bridge: 'C1', kind: 'prog', code: 'x', t: recent });
    await setDoc(doc(db, 'projects', 'qnhn', 'logs', 'old'), { bridge: 'K57', kind: 'prog', code: 'x', t: old });
    await setDoc(doc(db, 'auditLogs', 'old'), { col: 'samples', t: old });
    await setDoc(doc(db, 'auditLogs', 'new'), { col: 'samples', t: recent });
  }));
  it('Quản trị xóa nhật ký tiến độ cũ hơn 12 tháng', () => assertSucceeds(deleteDoc(doc(U('admin1'), 'logs', 'old'))));
  it('Quản trị xóa nhật ký dự án cũ hơn 12 tháng', () => assertSucceeds(deleteDoc(doc(U('admin1'), 'projects', 'qnhn', 'logs', 'old'))));
  it('Quản trị xóa nhật ký PTN cũ hơn 12 tháng', () => assertSucceeds(deleteDoc(doc(U('admin1'), 'auditLogs', 'old'))));
  it('Tấn công: xóa nhật ký chưa đủ 12 tháng', () => assertFails(deleteDoc(doc(U('admin1'), 'logs', 'new'))));
  it('Tấn công: xóa nhật ký PTN chưa đủ 12 tháng', () => assertFails(deleteDoc(doc(U('admin1'), 'auditLogs', 'new'))));
  it('Tấn công: người nhập liệu xóa nhật ký cũ', () => assertFails(deleteDoc(doc(U('ed1'), 'logs', 'old'))));
  it('Tấn công: sửa nhật ký cũ', () => assertFails(updateDoc(doc(U('admin1'), 'logs', 'old'), { code: 'y' })));
});

// ---------------------------------------------------------------- 6.16 vận hành: lượt đọc / ghi theo ngày, lỗi trình duyệt
describe('6.16 – ops (hạn mức, lỗi)', () => {
  const U1 = db => setDoc(doc(db, 'ops', 'usage-2026-12-12'), { r: increment(120), w: increment(5), at: serverTimestamp() }, { merge: true });
  const ER = (db, k, o = {}) => setDoc(doc(db, 'ops', 'errors-2026-12-12', 'e', k), { msg: 'x is undefined', src: '/assets/a.js:1', page: 'home', ver: '6.16.0', n: increment(1), at: serverTimestamp(), ...o }, { merge: true });
  it('người đã duyệt cộng dồn lượt đọc / ghi', async () => { await assertSucceeds(U1(U('view1'))); await assertSucceeds(U1(U('ed1'))); });
  it('Tấn công: giảm số đếm', async () => { await env.withSecurityRulesDisabled(c => setDoc(doc(c.firestore(), 'ops', 'usage-2026-12-12'), { r: 500, w: 10 })); await assertFails(setDoc(doc(U('ed1'), 'ops', 'usage-2026-12-12'), { r: 1, w: 10, at: serverTimestamp() }, { merge: true })); });
  it('Tấn công: cộng quá 20.000 một lần', () => assertFails(setDoc(doc(U('ed1'), 'ops', 'usage-2026-12-12'), { r: increment(50000), w: increment(1), at: serverTimestamp() }, { merge: true })));
  it('Tấn công: trường lạ', () => assertFails(setDoc(doc(U('ed1'), 'ops', 'usage-2026-12-12'), { r: increment(1), w: increment(1), x: 1, at: serverTimestamp() }, { merge: true })));
  it('Tấn công: tên tài liệu lạ', () => assertFails(setDoc(doc(U('ed1'), 'ops', 'khac'), { r: increment(1), w: increment(1), at: serverTimestamp() }, { merge: true })));
  it('ghi lỗi trình duyệt (cộng 1)', async () => { await assertSucceeds(ER(U('ed1'), 'k1')); await assertSucceeds(ER(U('view1'), 'k1')); });
  it('Tấn công: đặt số lần tùy ý', () => assertFails(ER(U('ed1'), 'k2', { n: 999 })));
  it('Tấn công: nội dung lỗi quá dài', () => assertFails(ER(U('ed1'), 'k3', { msg: 'x'.repeat(400) })));
  it('Tấn công: người chưa duyệt ghi', () => assertFails(U1(as('n9', 'la@x.vn'))));
  it('Tấn công: mã lỗi lạ', () => assertFails(ER(U('ed1'), 'KHAC_LA')));
  it('Tấn công: người thường đọc lỗi', () => assertFails(getDoc(doc(U('ed1'), 'ops', 'errors-2026-12-12', 'e', 'k1'))));
  it('chỉ Quản trị đọc', async () => { await env.withSecurityRulesDisabled(c => setDoc(doc(c.firestore(), 'ops', 'usage-2026-12-12'), { r: 5, w: 1 })); await assertSucceeds(getDoc(doc(U('admin1'), 'ops', 'usage-2026-12-12'))); await assertFails(getDoc(doc(U('ed1'), 'ops', 'usage-2026-12-12'))); });
});
