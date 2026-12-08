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
import { initializeApp } from 'firebase/app';
import {
  getAuth, onAuthStateChanged, signInWithEmailAndPassword, createUserWithEmailAndPassword,
  signOut, sendPasswordResetEmail, updateProfile, setPersistence, browserLocalPersistence,
  GoogleAuthProvider, signInWithPopup, signInWithRedirect, getRedirectResult,
} from 'firebase/auth';
import {
  initializeFirestore, persistentLocalCache, persistentMultipleTabManager, memoryLocalCache,
  doc, collection, onSnapshot, setDoc, getDoc, deleteDoc, deleteField, serverTimestamp, writeBatch, query, orderBy, limit, getDocs, where,
} from 'firebase/firestore';

export const DELETE = { __delete: true };

// --------------------------------------------------------------- Firebase thật
class FirebaseBackend {
  constructor(config) {
    this.kind = 'firebase';
    this.projectId = config.projectId;
    this.app = initializeApp(config);
    this.auth = getAuth(this.app);
    setPersistence(this.auth, browserLocalPersistence).catch(() => {});
    try {
      this.db = initializeFirestore(this.app, { ignoreUndefinedProperties: true, localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) });
    } catch (e) {
      this.db = initializeFirestore(this.app, { ignoreUndefinedProperties: true, localCache: memoryLocalCache() });
    }
  }
  onAuth(cb) {
    getRedirectResult(this.auth).catch(e => this.redirectError = e);
    return onAuthStateChanged(this.auth, u => cb(u ? { uid: u.uid, email: u.email, name: u.displayName || '', verified: u.emailVerified } : null));
  }
  // Đăng nhập Google: thử cửa sổ bật lên, nếu bị chặn (thường gặp trên điện thoại) → chuyển trang
  async signInGoogle() {
    const p = new GoogleAuthProvider(); p.setCustomParameters({ prompt: 'select_account' });
    // chỉ dùng cửa sổ bật lên: kiểu chuyển trang (redirect) bị Safari/Chrome mới chặn khi trang không nằm trên firebaseapp.com
    return signInWithPopup(this.auth, p);
  }
  signIn(email, pw) { return signInWithEmailAndPassword(this.auth, email, pw); }
  async signUp(email, pw, name) { const c = await createUserWithEmailAndPassword(this.auth, email, pw); if (name) await updateProfile(c.user, { displayName: name }); return c; }
  signOut() { return signOut(this.auth); }
  resetPassword(email) { return sendPasswordResetEmail(this.auth, email); }
  ref(path) { return doc(this.db, ...path.split('/')); }
  async get(path) { const s = await getDoc(this.ref(path)); return s.exists() ? s.data() : null; }
  watch(path, cb, err) {
    return onSnapshot(this.ref(path), { includeMetadataChanges: true }, s => cb(s.exists() ? s.data() : null, { fromCache: s.metadata.fromCache, pending: s.metadata.hasPendingWrites }), err);
  }
  watchCol(name, cb, err, opts = {}) {
    let q = collection(this.db, ...name.split('/'));
    if (opts.orderBy) q = query(q, orderBy(opts.orderBy, 'desc'), limit(opts.limit || 300));
    return onSnapshot(q, s => cb(s.docs.map(d => ({ id: d.id, ...d.data() }))), err);
  }
  // đọc 1 lần cả collection (sao lưu, module PTN)
  async getCol(name) { const s = await getDocs(collection(this.db, ...name.split('/'))); return s.docs.map(d => ({ id: d.id, ...d.data() })); }
  // truy vấn 1 lần theo 1 trường (chỉ điều kiện bằng – không cần chỉ mục ghép)
  async queryCol(name, field, val, n = 200) { const s = await getDocs(query(collection(this.db, ...name.split('/')), where(field, '==', val), limit(n))); return s.docs.map(d => ({ id: d.id, ...d.data() })); }
  set(path, data) { return trackW(setDoc(this.ref(path), conv(data))); }
  merge(path, data) { return trackW(setDoc(this.ref(path), conv(data), { merge: true })); }
  del(path) { return trackW(deleteDoc(this.ref(path))); }
  async addLogs(list, col = 'logs') {
    for (let i = 0; i < list.length; i += 400) {
      const b = writeBatch(this.db);
      for (const l of list.slice(i, i + 400)) b.set(doc(collection(this.db, ...col.split('/'))), { ...l, t: serverTimestamp() });
      await trackW(b.commit());
    }
  }
}
// v5.33 – dùng khi mất mạng: Firestore giữ thay đổi trong bộ nhớ máy (persistentLocalCache) và tự gửi khi có mạng lại.
// Lúc mất mạng lời hứa của setDoc chỉ xong khi máy chủ xác nhận → không chờ (trả về ngay), đếm số thay đổi chờ gửi,
// lỗi về sau (VD hết quyền) báo qua sự kiện 'cloud-write-error'.
export const PENDING = { n: 0 };
const emitP = () => { try { window.dispatchEvent(new CustomEvent('cloud-pending', { detail: PENDING.n })); } catch (e) { } };
function trackW(p) {
  const off = typeof navigator !== 'undefined' && navigator.onLine === false;
  PENDING.n++; emitP();
  p.then(() => { PENDING.n--; emitP(); }, e => { PENDING.n--; emitP(); if (off) try { window.dispatchEvent(new CustomEvent('cloud-write-error', { detail: e })); } catch (x) { } });
  return off ? Promise.resolve() : p;
}
// chuyển DELETE → deleteField()
function conv(o) {
  if (o === DELETE || (o && o.__delete === true)) return deleteField();
  if (Array.isArray(o) || o === null || typeof o !== 'object') return o;
  const r = {}; for (const [k, v] of Object.entries(o)) r[k] = conv(v); return r;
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
    if (col === 'meta') col = 'project';
    if (['ptnInfo', 'payments', 'prices', 'samples', 'tasks', 'staff', 'assignments', 'auditLogs', 'equipment', 'calibrations', 'equipmentTransfers', 'testCatalog'].includes(col)) {
      // v5.30 – giống quy tắc Firestore: vai trò PTN users.ptn
      if (role === 'admin') return;
      const deny = () => { const e = new Error('Missing or insufficient permissions.'); e.code = 'permission-denied'; throw e; };
      const ok = ['editor', 'viewer'].includes(role), pr = ok ? (db.docs['users/' + u.uid]?.ptn || '') : '', IN = L => ok && L.includes(pr);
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
    if (col === 'logs') { if (!write) { if (['admin', 'editor', 'viewer'].includes(role)) return; } else if (['admin', 'editor'].includes(role)) return; const e = new Error('Missing or insufficient permissions.'); e.code = 'permission-denied'; throw e; }
    const err = () => { const e = new Error('Missing or insufficient permissions.'); e.code = 'permission-denied'; throw e; };
    if (!u) err();
    const inv = db.docs['invites/' + (u.email || '').toLowerCase()];
    if (col === 'invites') { if (role === 'admin' || (!write && id === (u.email || '').toLowerCase())) return; err(); }
    if (col === 'users') {
      if (role === 'admin' || (id === u.uid && (!write || ['pending'].includes(write.role) || /^admin/.test(u.email)
        || (inv && u.verified && write.role === inv.role && JSON.stringify(write.bridges || []) === JSON.stringify(inv.bridges || []))))) return;
      err();
    }
    if (!write) { if (['admin', 'editor', 'viewer'].includes(role)) return; err(); }
    if (col === 'project' || col === 'bridges') { if (role === 'admin') return; err(); }
    if (col === 'progress') { if (role === 'admin' || (role === 'editor' && (db.docs['users/' + u.uid]?.bridges || []).includes(id))) return; err(); }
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
  async getCol(name) { this._check(name + '/x'); const n = name.split('/').length + 1; if (name === 'logs' || name.endsWith('Logs')) return structuredClone(name === 'logs' ? this._db().logs : (this._db().logsBy?.[name] || [])); return Object.entries(this._db().docs).filter(([k]) => k.startsWith(name + '/') && k.split('/').length === n).map(([k, v]) => ({ id: k.split('/').pop(), ...structuredClone(v) })); }
  async queryCol(name, field, val) { this._check(name + '/x'); const db = this._db(), L = name === 'logs' ? db.logs : (db.logsBy?.[name] || []); return structuredClone(L.filter(l => l[field] === val)); }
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
  async set(path, data) { this._check(path, data); const db = this._db(); db.docs[path] = strip(data); this._save(db, path); }
  async merge(path, data) {
    this._check(path, data); const db = this._db();
    db.docs[path] = deepMerge(db.docs[path] || {}, data); this._save(db, path);
  }
  async del(path) { this._check(path, {}); const db = this._db(); delete db.docs[path]; this._save(db, path); }
  async addLogs(list, col = 'logs') {
    this._check(col + '/x', {}); const db = this._db();
    const arr = col === 'logs' ? db.logs : ((db.logsBy ||= {})[col] ||= []);
    for (const l of list) arr.push({ ...l, t: Date.now() });
    if (col === 'logs') db.logs = arr.slice(-2000); else db.logsBy[col] = arr.slice(-2000);
    this._save(db, col + '/x');
  }
}
function strip(o) { if (o === DELETE) return undefined; if (Array.isArray(o) || o === null || typeof o !== 'object') return o; const r = {}; for (const [k, v] of Object.entries(o)) if (v !== DELETE) r[k] = strip(v); return r; }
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
export function readConfig() {
  if (new URLSearchParams(location.search).has('mock')) return { mock: true };
  if (window.CAU_FIREBASE_CONFIG && window.CAU_FIREBASE_CONFIG.apiKey) return window.CAU_FIREBASE_CONFIG;
  try { const c = JSON.parse(localStorage.getItem('cau-fb-config') || 'null'); if (c && c.apiKey) return c; } catch (e) { }
  return null;
}
export function createBackend(cfg) { return cfg.mock ? new MockBackend() : new FirebaseBackend(cfg); }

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
  'auth/account-exists-with-different-credential': 'Email này đã đăng ký bằng mật khẩu – hãy đăng nhập bằng email + mật khẩu.',
};
