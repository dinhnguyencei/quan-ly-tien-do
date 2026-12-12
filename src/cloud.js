// ============================================================================
//  KẾT NỐI TRỰC TUYẾN (Firebase Authentication + Cloud Firestore)
//  Một giao diện chung cho 2 "máy chủ":
//   - FirebaseBackend: dùng thật (cấu hình lấy từ cau-config.js hoặc Cài đặt)
//   - MockBackend:     máy chủ giả trong trình duyệt (?mock=1) – chỉ để chạy thử
//  Cấu trúc dữ liệu:
//   users/{uid}      { email, name, role: pending|viewer|editor|admin, bridges: [id] }
//   project/main     { projectName, colors, global, weights }
//   bridges/{id}     { config }                      – chỉ quản trị sửa
//   progress/{id}    { prog, cast, sa, pda, km, tests } – quản trị + người nhập được giao cầu
//   logs/{auto}      { t, uid, email, name, bridge, kind, code, before, after }
// ============================================================================
// v5.34: Firebase SDK (~570 KB) tách sang cloud-firebase.js, chỉ tải khi chạy chế độ online

export const DELETE = { __delete: true };

// v5.33 – dùng khi mất mạng: Firestore giữ thay đổi trong bộ nhớ máy (persistentLocalCache) và tự gửi khi có mạng lại.
// Lúc mất mạng lời hứa của setDoc chỉ xong khi máy chủ xác nhận → không chờ (trả về ngay), đếm số thay đổi chờ gửi,
// lỗi về sau (VD hết quyền) báo qua sự kiện 'cloud-write-error'.
export const PENDING = { n: 0 };
const emitP = () => { try { window.dispatchEvent(new CustomEvent('cloud-pending', { detail: PENDING.n })); } catch (e) { } };
export function trackW(p) {
  const off = typeof navigator !== 'undefined' && navigator.onLine === false;
  PENDING.n++; emitP();
  p.then(() => { PENDING.n--; emitP(); }, e => { PENDING.n--; emitP(); if (off) try { window.dispatchEvent(new CustomEvent('cloud-write-error', { detail: e })); } catch (x) { } });
  return off ? Promise.resolve() : p;
}

// --------------------------------------------------------------- Máy chủ giả (chạy thử)
// Lưu trong localStorage, đồng bộ giữa các thẻ bằng BroadcastChannel; mỗi thẻ đăng nhập riêng (sessionStorage).
// Quy tắc quyền mô phỏng giống firestore.rules; email bắt đầu bằng "admin" là quản trị gốc.
class MockBackend {
  constructor() {
    this.kind = 'mock'; this.projectId = 'may-chu-gia';
    this.ch = new BroadcastChannel('cau-mock');
    this.ch.onmessage = e => setTimeout(() => this._fire(e.data.path), 60);   // chờ localStorage giữa các thẻ cập nhật
    this.subs = new Map(); this.authCbs = [];
  }
  _db() { try { return JSON.parse(localStorage.getItem('cau-mockdb') || '{"docs":{},"accounts":{},"logs":[]}'); } catch (e) { return { docs: {}, accounts: {}, logs: [] }; } }
  _save(db, path) { localStorage.setItem('cau-mockdb', JSON.stringify(db)); this.ch.postMessage({ path }); setTimeout(() => this._fire(path), 0); }
  _me() { try { return JSON.parse(sessionStorage.getItem('cau-mock-user') || 'null'); } catch (e) { return null; } }
  _role(db) { const u = this._me(); if (!u) return 'none'; if (/^admin/.test(u.email)) return 'admin'; return db.docs['users/' + u.uid]?.role || 'none'; }
  _check(path, write) {
    const db = this._db(), role = this._role(db), u = this._me();
    let [col, id] = path.split('/');
    // nhiều dự án: projects/{pid} ~ project ; projects/{pid}/bridges|progress|logs/{id}
    const pp = path.split('/');
    if (col === 'projects') { if (pp.length <= 2) col = 'project'; else { col = pp[2]; id = pp[1] + ':' + pp[3]; } }
    if (col === 'meta') { if (!write && id === 'registry' && u) return; if (write && role !== 'admin') { const e = new Error('Missing or insufficient permissions.'); e.code = 'permission-denied'; throw e; } col = 'project'; }
    // 6.3 – thành viên dự án (giống luật Firestore)
    const em = (u?.email || '').toLowerCase(), pidOf = () => pp[0] === 'projects' ? pp[1] : 'main';
    const mm = pid => (role !== 'bgd' && ['editor', 'viewer'].includes(role) && this._db().docs[`projects/${pid}/members/${em}`]) || {};
    const deny0 = () => { const e = new Error('Missing or insufficient permissions.'); e.code = 'permission-denied'; throw e; };
    // 6.11 – tệp đính kèm (giản lược: người đã duyệt đọc; trừ BGĐ / chỉ xem không ghi)
    if (col === 'attachments' || col === 'ptnAttachments' || col === 'staffAttachments') { if (col === 'staffAttachments' && role !== 'admin' && this._db().docs['users/' + u?.uid]?.ptn !== 'truong' && u?.ptn !== 'truong') deny0(); if (!['admin', 'editor', 'viewer', 'bgd'].includes(role)) deny0(); if (write && (role === 'bgd' || (role === 'viewer' && col === 'attachments' && !mm(pidOf()).role))) deny0(); return; }
    if (col === 'dashboards') {
      if (!write) { if (['admin', 'editor', 'viewer', 'bgd'].includes(role)) return; deny0(); }
      const lp = write?.last; if (id === 'company' && lp && (role === 'admin' || role === 'editor' || ['pda', 'nhap'].includes(mm(lp).role))) return;
      deny0();
    }
    if (col === 'members') {
      if (!u) deny0();
      if (!write) { if (role === 'admin' || pp[3] === em || ['editor', 'viewer', 'bgd'].includes(role)) return; deny0(); }
      if (role === 'admin') return;
      const cur = this._db().docs[path];
      if (mm(pp[1]).role === 'pda' && pp[3] !== em && ['nhap', 'xem', ''].includes(write?.role) && cur?.role !== 'pda') return;
      deny0();
    }
    if (['ptnInfo', 'payments', 'prices', 'samples', 'tasks', 'staff', 'assignments', 'auditLogs', 'equipment', 'calibrations', 'equipmentTransfers', 'testCatalog'].includes(col)) {
      // v5.30 – giống quy tắc Firestore: vai trò PTN users.ptn
      if (role === 'admin') return;
      const deny = () => { const e = new Error('Missing or insufficient permissions.'); e.code = 'permission-denied'; throw e; };
      const ok = ['editor', 'viewer'].includes(role), pr = ok ? (db.docs['users/' + u.uid]?.ptn || '') : '', IN = L => (ok && L.includes(pr)) || (!write && role === 'bgd' && !(col === 'staff' && pp.length > 2));
      const RW = { staff: [['truong', 'tnv', 'xem'], ['truong']], assignments: [['truong', 'tnv', 'xem'], ['truong']], equipment: [['truong', 'tnv', 'xem'], ['truong']], calibrations: [['truong', 'tnv', 'xem'], ['truong']], equipmentTransfers: [['truong', 'tnv', 'xem'], ['truong']],
        testCatalog: [null, ['truong']], tasks: [['truong', 'tnv', 'ketoan', 'xem'], ['truong', 'tnv']], payments: [['ketoan', 'truong'], ['ketoan']], prices: [['ketoan', 'truong'], ['ketoan']] };
      if (col === 'ptnInfo') { if (!write ? ok : false) return; deny(); }
      if (col === 'staff' && pp.length > 2) { if (IN(['truong'])) return; deny(); }
      if (col === 'auditLogs') { if (write && IN(['truong', 'tnv', 'ketoan', 'xem'])) return; deny(); }
      if (col === 'samples') {
        if (!write) { if (IN(['truong', 'tnv', 'ketoan', 'xem'])) return; deny(); }
        if (IN(['truong'])) return;
        const ni = d => !d || (d.status !== 'issued' && !d.deleted), cur = db.docs[path];
        if (IN(['tnv']) && ni(cur) && (write === true || ni(write))) return; deny();
      }
      const [r, w] = RW[col];
      if (!write) { if (r === null ? ok : IN(r)) return; deny(); }
      if (IN(w)) return; deny();
    }
    // 6.16 – khóa kỳ: người đã duyệt đọc, chỉ Quản trị ghi / xóa
    if (col === 'locks') { if (!write ? ['admin', 'editor', 'viewer', 'bgd'].includes(role) : role === 'admin') return; deny0(); }
    if (col === 'ctpay') { if (role === 'admin' || role === 'editor') return; const e = new Error('Missing or insufficient permissions.'); e.code = 'permission-denied'; throw e; }
    if (col === 'logs') { if (!write) { if (['admin', 'editor', 'viewer', 'bgd'].includes(role)) return; } else if (['admin', 'editor'].includes(role) || ['pda', 'nhap'].includes(mm(pidOf()).role)) return; const e = new Error('Missing or insufficient permissions.'); e.code = 'permission-denied'; throw e; }
    const err = () => { const e = new Error('Missing or insufficient permissions.'); e.code = 'permission-denied'; throw e; };
    if (!u) err();
    const inv = db.docs['invites/' + (u.email || '').toLowerCase()];
    if (col === 'invites') { if (role === 'admin' || (!write && id === (u.email || '').toLowerCase())) return; err(); }
    if (col === 'users') {
      if (id === u.uid && write && write.role === 'viewer' && write.via && Array.isArray(write.projects) && !write.projects.length && db.docs[`projects/${write.via}/members/${em}`]?.role) return;
      if (role === 'admin' || (id === u.uid && (!write || ['pending'].includes(write.role) || /^admin/.test(u.email)
        || (inv && u.verified && write.role === inv.role && JSON.stringify(write.bridges || []) === JSON.stringify(inv.bridges || []))))) return;
      err();
    }
    if (!write) { if (['admin', 'editor', 'viewer', 'bgd'].includes(role)) return; err(); }
    if (['project', 'bridges', 'progress'].includes(col) && pp[0] !== 'meta' && db.docs['meta/registry']?.projects?.[pidOf()]?.status === 'archived') err();
    if (col === 'project' || col === 'bridges') { if (role === 'admin' || (!write?.__del && mm(pidOf()).role === 'pda')) return; err(); }
    if (col === 'progress') { const m = mm(pidOf()), bid = pp[0] === 'projects' ? pp[3] : id; if (role === 'admin' || (role === 'editor' && (db.docs['users/' + u.uid]?.bridges || []).includes(id)) || (!write?.__del && (m.role === 'pda' || (m.role === 'nhap' && (m.sc || []).includes(bid))))) return; err(); }
    err();
  }
  _fire(path) {
    for (const [k, fns] of this.subs) if (k === path || path.startsWith(k + '/') || (k.startsWith('col:') && path.startsWith(k.slice(4)))) for (const f of fns) f();
  }
  onAuth(cb) { this.authCbs.push(cb); setTimeout(() => cb(this._me()), 0); return () => {}; }
  _auth(u) { if (u) sessionStorage.setItem('cau-mock-user', JSON.stringify(u)); else sessionStorage.removeItem('cau-mock-user'); this.authCbs.forEach(f => f(u)); }
  async signIn(email, pw) { const db = this._db(), a = db.accounts[email]; if (!a || a.pw !== pw) { const e = new Error('auth'); e.code = 'auth/invalid-credential'; throw e; } this._auth({ uid: a.uid, email, name: a.name }); }
  async signInGoogle() {
    const email = (prompt('MÁY CHỦ GIẢ – nhập email Gmail để giả lập đăng nhập Google:') || '').trim().toLowerCase(); if (!email) return;
    const db = this._db(); if (!db.accounts[email]) { db.accounts[email] = { uid: 'g' + Date.now().toString(36), pw: null, name: email.split('@')[0], google: true }; this._save(db, 'accounts'); }
    this._auth({ uid: db.accounts[email].uid, email, name: db.accounts[email].name, verified: true });
  }
  async signUp(email, pw, name) { const db = this._db(); if (db.accounts[email]) { const e = new Error('auth'); e.code = 'auth/email-already-in-use'; throw e; } if ((pw || '').length < 6) { const e = new Error('auth'); e.code = 'auth/weak-password'; throw e; } db.accounts[email] = { uid: 'u' + Date.now().toString(36), pw, name }; this._save(db, 'accounts'); this._auth({ uid: db.accounts[email].uid, email, name }); }
  async signOut() { this._auth(null); }
  async resetPassword() { }
  async get(path) { this._check(path); return this._db().docs[path] ?? null; }
  watch(path, cb, err) {
    const f = () => { try { this._check(path); cb(structuredClone(this._db().docs[path] ?? null), { fromCache: false, pending: false }); } catch (e) { err && err(e); } };
    this._sub(path, f); setTimeout(f, 0); return () => this._unsub(path, f);
  }
  async getCol(name) { this._check(name + '/x'); const n = name.split('/').length + 1; if (name === 'logs' || /(\/logs|Logs)$/.test(name)) return structuredClone(name === 'logs' ? this._db().logs : (this._db().logsBy?.[name] || [])).map((l, i) => ({ id: l.id || 'L' + i + '-' + l.t, ...l })); return Object.entries(this._db().docs).filter(([k]) => k.startsWith(name + '/') && k.split('/').length === n).map(([k, v]) => ({ id: k.split('/').pop(), ...structuredClone(v) })); }
  async queryCol(name, field, val) { this._check(name + '/x'); const db = this._db(); if (/(^|\/)(ptnA|staffA|a)ttachments$/.test(name)) return (await this.getCol(name)).filter(l => l[field] === val); const L = name === 'logs' ? db.logs : (db.logsBy?.[name] || []); return structuredClone(L.filter(l => l[field] === val)); }
  async idToken() { return 'mock-token'; }
  async flushUsage() { }
  logError() { return Promise.resolve(); }
  watchCol(name, cb, err) {
    const f = () => {
      try {
        if (name === 'logs' || name.endsWith('/logs')) { this._check(name + '/x'); const db = this._db(), L = name === 'logs' ? db.logs : (db.logsBy?.[name] || []); cb(L.slice(-300).reverse()); return; }
        this._check(name + '/x');
        const n = name.split('/').length + 1;
        cb(Object.entries(this._db().docs).filter(([k]) => k.startsWith(name + '/') && k.split('/').length === n).map(([k, v]) => ({ id: k.split('/').pop(), ...structuredClone(v) })));
      } catch (e) { err && err(e); }
    };
    this._sub('col:' + name, f); setTimeout(f, 0); return () => this._unsub('col:' + name, f);
  }
  _sub(k, f) { if (!this.subs.has(k)) this.subs.set(k, new Set()); this.subs.get(k).add(f); }
  _unsub(k, f) { this.subs.get(k)?.delete(f); }
  async setMany(list) { for (const [p, d] of list) await this.set(p, d); }
  async set(path, data) { this._check(path, data); const db = this._db(); db.docs[path] = strip(data); this._save(db, path); }
  async merge(path, data) {
    this._check(path, data); const db = this._db();
    db.docs[path] = deepMerge(db.docs[path] || {}, data); this._save(db, path);
  }
  async queryRange(name, field, from, to, lim = 1000) { const ms = v => v ? +new Date(v) : null, f = ms(from), t = ms(to); return (await this.getCol(name)).filter(l => { const x = +new Date(l[field]?.toDate ? l[field].toDate() : l[field]); return (f == null || x >= f) && (t == null || x < t); }).sort((a, b) => +new Date(b[field]) - +new Date(a[field])).slice(0, lim); }
  async delMany(paths) { const db = this._db(); for (const p of paths) { const [col, id] = [p.slice(0, p.lastIndexOf('/')), p.slice(p.lastIndexOf('/') + 1)]; const key = col === 'logs' ? 'logs' : null; if (key) db.logs = db.logs.filter((l, i) => (l.id || 'L' + i + '-' + l.t) !== id); else if (db.logsBy?.[col]) db.logsBy[col] = db.logsBy[col].filter((l, i) => (l.id || 'L' + i + '-' + l.t) !== id); } this._save(db, paths[0] || 'logs/x'); }
  async del(path) { this._check(path, { __del: true }); const db = this._db(); delete db.docs[path]; this._save(db, path); }
  async addLogs(list, col = 'logs') {
    this._check(col + '/x', {}); const db = this._db();
    const arr = col === 'logs' ? db.logs : ((db.logsBy ||= {})[col] ||= []);
    for (const l of list) arr.push({ ...l, t: Date.now() });
    if (col === 'logs') db.logs = arr.slice(-2000); else db.logsBy[col] = arr.slice(-2000);
    this._save(db, col + '/x');
  }
}
function strip(o) { if (o === DELETE) return undefined; if (o instanceof Date) return o.toISOString(); if (Array.isArray(o) || o === null || typeof o !== 'object') return o; const r = {}; for (const [k, v] of Object.entries(o)) if (v !== DELETE) r[k] = strip(v); return r; }
function deepMerge(a, b) {
  const r = { ...a };
  for (const [k, v] of Object.entries(b)) {
    if (v === DELETE) delete r[k];
    else if (v && typeof v === 'object' && !Array.isArray(v) && r[k] && typeof r[k] === 'object' && !Array.isArray(r[k])) r[k] = deepMerge(r[k], v);
    else r[k] = strip(v);
  }
  return r;
}

// --------------------------------------------------------------- chọn máy chủ
import { STRICT, FIREBASE } from './config';
export function readConfig() {
  // 6.0: bản chính / beta dùng cấu hình cố định trong mã – không máy chủ giả, không ghi đè từ trình duyệt
  if (STRICT) return FIREBASE;
  if (new URLSearchParams(location.search).has('mock')) return { mock: true };
  if (window.CAU_FIREBASE_CONFIG && window.CAU_FIREBASE_CONFIG.apiKey) return window.CAU_FIREBASE_CONFIG;
  try { const c = JSON.parse(localStorage.getItem('cau-fb-config') || 'null'); if (c && c.apiKey) return c; } catch (e) { }
  return null;
}
export async function createBackend(cfg) { if (cfg.mock) return new MockBackend(); const m = await import('./cloud-firebase.js'); return new m.FirebaseBackend(cfg); }

// Đọc đoạn "const firebaseConfig = { apiKey: "...", ... }" dán từ Firebase Console
export function parseConfigSnippet(txt) {
  const body = (txt.match(/\{[\s\S]*\}/) || [''])[0];
  const out = {};
  for (const m of body.matchAll(/["']?(\w+)["']?\s*:\s*["']([^"']*)["']/g)) out[m[1]] = m[2];
  if (!out.apiKey || !out.projectId || !out.authDomain) throw new Error('Không đọc được cấu hình: cần có apiKey, authDomain, projectId.');
  return out;
}

export const AUTH_ERR = {
  'auth/invalid-credential': 'Sai email hoặc mật khẩu.', 'auth/wrong-password': 'Sai email hoặc mật khẩu.', 'auth/user-not-found': 'Sai email hoặc mật khẩu.',
  'auth/invalid-email': 'Email không hợp lệ.', 'auth/email-already-in-use': 'Email này đã có tài khoản – hãy đăng nhập.',
  'auth/weak-password': 'Mật khẩu cần ít nhất 6 ký tự.', 'auth/too-many-requests': 'Thử sai quá nhiều lần, vui lòng đợi ít phút.',
  'auth/network-request-failed': 'Không kết nối được máy chủ – kiểm tra mạng.', 'auth/operation-not-allowed': 'Chưa bật đăng nhập Email/Mật khẩu trong Firebase Console.',
  'permission-denied': 'Không đủ quyền thực hiện thao tác này.',
  'auth/unauthorized-domain': 'Tên miền này chưa được phép đăng nhập Google. Quản trị vào Firebase → Authentication → Settings → Authorized domains → thêm: ' + location.hostname,
  'auth/popup-closed-by-user': 'Cửa sổ Google đã bị đóng trước khi xong. Bấm lại "Đăng nhập bằng Google".',
  'auth/popup-blocked': 'Trình duyệt chặn cửa sổ Google. Bấm lại nút; nếu vẫn bị chặn: cài đặt trình duyệt → cho phép cửa sổ bật lên (pop-up).',
  'auth/cancelled-popup-request': 'Bấm lại "Đăng nhập bằng Google" (chỉ bấm 1 lần).',
  'auth/web-storage-unsupported': 'Trình duyệt đang chặn cookie/bộ nhớ (chế độ ẩn danh?). Hãy mở bằng Chrome/Safari thường.',
  'auth/operation-not-supported-in-this-environment': 'Trình duyệt này không hỗ trợ đăng nhập Google. Hãy mở link bằng Chrome hoặc Safari.',
  'auth/internal-error': 'Lỗi đăng nhập Google. Nếu đang mở trong Zalo/Facebook, hãy mở link bằng Chrome hoặc Safari.',
  'auth/account-exists-with-different-credential': 'Email này từng đăng ký bằng mật khẩu. Ứng dụng chỉ còn đăng nhập Google – nhờ Quản trị xóa tài khoản cũ trong Firebase rồi đăng nhập lại bằng Google.',
};
