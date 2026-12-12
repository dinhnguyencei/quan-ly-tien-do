// Kết nối Firebase thật (Auth + Firestore) – tách khỏi gói chính, tải động khi có cấu hình online (v5.34)
import { initializeApp } from 'firebase/app';
import {
  getAuth, onAuthStateChanged, signOut, setPersistence, browserLocalPersistence,
  GoogleAuthProvider, signInWithPopup, getRedirectResult,
} from 'firebase/auth';
import {
  initializeFirestore, persistentLocalCache, persistentMultipleTabManager, memoryLocalCache,
  doc, collection, onSnapshot, setDoc, getDoc, deleteDoc, deleteField, serverTimestamp, writeBatch, query, orderBy, limit, getDocs, where, Timestamp, increment,
} from 'firebase/firestore';
import { DELETE, trackW } from './cloud.js';
import { APP_CHECK_SITE_KEY } from './config';
import { stamp, watchSinceDb } from './data/fsync.js';

// --------------------------------------------------------------- Firebase thật
export class FirebaseBackend {
  constructor(config) {
    this.kind = 'firebase';
    this.projectId = config.projectId;
    this.app = initializeApp(config);
    // 6.17.2 – App Check dùng Fraud Defense (reCAPTCHA Enterprise): Firebase đã ngừng cho đăng ký reCAPTCHA v3 cổ điển. Bật khi đã khai báo site key trong src/config.ts; thời hạn token 7 ngày đặt trong Firebase Console
    if (APP_CHECK_SITE_KEY) import('firebase/app-check').then(m => { try { m.initializeAppCheck(this.app, { provider: new m.ReCaptchaEnterpriseProvider(APP_CHECK_SITE_KEY), isTokenAutoRefreshEnabled: true }); } catch (e) { console.warn('App Check', e); } });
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
    return onAuthStateChanged(this.auth, u => cb(u ? { uid: u.uid, email: u.email, name: u.displayName || '', verified: u.emailVerified,
      provider: u.providerData?.[0]?.providerId || '', lastSignIn: Date.parse(u.metadata?.lastSignInTime || '') || Date.now() } : null));
  }
  // Đăng nhập Google: thử cửa sổ bật lên, nếu bị chặn (thường gặp trên điện thoại) → chuyển trang
  async signInGoogle() {
    const p = new GoogleAuthProvider(); p.setCustomParameters({ prompt: 'select_account' });
    // chỉ dùng cửa sổ bật lên: kiểu chuyển trang (redirect) bị Safari/Chrome mới chặn khi trang không nằm trên firebaseapp.com
    return signInWithPopup(this.auth, p);
  }
  // 6.0: bỏ đăng nhập / đăng ký email + mật khẩu – chỉ Google
  signIn() { return Promise.reject(Object.assign(new Error('Chỉ đăng nhập bằng Google.'), { code: 'auth/operation-not-allowed' })); }
  signUp() { return this.signIn(); }
  signOut() { return signOut(this.auth); }
  // 6.11 – mã xác thực ngắn hạn của chính người đang đăng nhập, gửi cho Apps Script tải ảnh lên Drive
  idToken() { return this.auth.currentUser ? this.auth.currentUser.getIdToken() : Promise.reject(new Error('Chưa đăng nhập')); }
  resetPassword() { return this.signIn(); }
  ref(path) { return doc(this.db, ...path.split('/')); }
  async get(path) { const s = await getDoc(this.ref(path)); if (!s.metadata.fromCache) R(path, 1); return s.exists() ? s.data() : null; }
  watch(path, cb, err) {
    let last = null;
    return onSnapshot(this.ref(path), { includeMetadataChanges: true }, s => {
      if (!s.metadata.fromCache && !s.metadata.hasPendingWrites && s.metadata !== last) { last = s.metadata; R(path, 1); }
      cb(s.exists() ? s.data() : null, { fromCache: s.metadata.fromCache, pending: s.metadata.hasPendingWrites });
    }, err);
  }
  watchCol(name, cb, err, opts = {}) {
    let q = collection(this.db, ...name.split('/'));
    if (opts.orderBy) q = query(q, orderBy(opts.orderBy, 'desc'), limit(opts.limit || 300));
    return onSnapshot(q, s => { if (!s.metadata.fromCache) R(name, Math.max(1, s.docChanges().length)); cb(s.docs.map(d => ({ id: d.id, ...d.data() }))); }, err);
  }
  // 6.13 – nhật ký theo khoảng thời gian (field ≥ from, < to; mới nhất trước) – đọc 1 lần, không nghe liên tục
  async queryRange(name, field, from, to, lim = 1000) {
    const cs = [orderBy(field, 'desc'), limit(lim)];
    if (from) cs.unshift(where(field, '>=', from)); if (to) cs.unshift(where(field, '<', to));
    const s = await getDocs(query(collection(this.db, ...name.split('/')), ...cs)); R(name, Math.max(1, s.size)); return s.docs.map(d => ({ id: d.id, ...d.data() }));
  }
  // 6.13 – xóa nhiều tài liệu (≤ 400 / lô) – chỉ dùng cho dọn nhật ký đã sao lưu (luật chỉ cho Quản trị xóa nhật ký > 12 tháng)
  async delMany(paths) { W(paths[0] || '', paths.length); for (let i = 0; i < paths.length; i += 400) { const b = writeBatch(this.db); for (const p of paths.slice(i, i + 400)) b.delete(this.ref(p)); await trackW(b.commit()); } }
  // đọc 1 lần cả collection (sao lưu, module PTN)
  async getCol(name) { const s = await getDocs(collection(this.db, ...name.split('/'))); R(name, Math.max(1, s.size)); return s.docs.map(d => ({ id: d.id, ...d.data() })); }
  get usage() { return USAGE; }
  // 6.16 – vận hành: cộng dồn lượt đọc / ghi của máy này vào ops/usage-{ngày} (≤ 1 lần / 2 giờ + khi ẩn trang) → Cài đặt thấy số cả hệ thống
  async flushUsage(day) {
    const r = USAGE.reads - USAGE.sentR, w = USAGE.writes - USAGE.sentW; if (r < 1 && w < 1) return;
    USAGE.sentR = USAGE.reads; USAGE.sentW = USAGE.writes;
    try { await setDoc(this.ref('ops/usage-' + day), { r: increment(r), w: increment(w + 1), at: serverTimestamp() }, { merge: true }); }
    catch (e) { USAGE.sentR -= r; USAGE.sentW -= w; }
  }
  // 6.16 – lỗi trình duyệt gộp theo ngày: ops/errors-{ngày}/e/{mã lỗi} = { msg, src, page, ver, n (cộng dồn), at }
  logError(day, key, o) { return setDoc(this.ref(`ops/errors-${day}/e/${key}`), { ...o, n: increment(1), at: serverTimestamp() }, { merge: true }).catch(() => { }); }
  // truy vấn 1 lần theo 1 trường (chỉ điều kiện bằng – không cần chỉ mục ghép)
  async queryCol(name, field, val, n = 200) { const s = await getDocs(query(collection(this.db, ...name.split('/')), where(field, '==', val), limit(n))); R(name, Math.max(1, s.size)); return s.docs.map(d => ({ id: d.id, ...d.data() })); }
  set(path, data) { W(path, 1); return trackW(setDoc(this.ref(path), stamp(path, conv(data)))); }
  // ghi nhiều tài liệu một lần (≤ 400 / lô) – nhanh hơn nhiều so với ghi từng tài liệu
  async setMany(list) { W(list[0]?.[0] || '', list.length); for (let i = 0; i < list.length; i += 400) { const b = writeBatch(this.db); for (const [path, data] of list.slice(i, i + 400)) b.set(this.ref(path), stamp(path, conv(data))); await trackW(b.commit()); } }
  merge(path, data) { W(path, 1); return trackW(setDoc(this.ref(path), stamp(path, conv(data)), { merge: true })); }
  // 6.1 – nghe các tài liệu có _ts (giờ máy chủ) ≥ mốc; dùng cho đồng bộ theo phần thay đổi (src/data/sync.ts)
  watchSince(name, sinceMs, cb, err, field = '_ts') { let first = true; return watchSinceDb(this.db, name, sinceMs, ch => { R(name, first ? Math.max(1, ch.length) : ch.length); first = false; cb(ch); }, err, field); }
  del(path) { W(path, 1); return trackW(deleteDoc(this.ref(path))); }
  async addLogs(list, col = 'logs') {
    W(col + '/x', list.length);
    for (let i = 0; i < list.length; i += 400) {
      const b = writeBatch(this.db);
      for (const l of list.slice(i, i + 400)) b.set(doc(collection(this.db, ...col.split('/'))), { ...l, t: serverTimestamp() });
      await trackW(b.commit());
    }
  }
}

// 6.1 – bộ đếm lượt đọc / ghi Firestore phía trình duyệt (ước tính, phiên hiện tại) – xem Cài đặt → Hạn mức sử dụng
const USAGE = { since: Date.now(), reads: 0, writes: 0, byCol: {}, sentR: 0, sentW: 0 };
const top = p => p.split('/').filter((_, i) => i % 2 === 0).slice(0, 2).join('/') || p;
function R(path, n) { if (!n) return; USAGE.reads += n; const k = top(path); (USAGE.byCol[k] ||= { r: 0, w: 0 }).r += n; }
function W(path, n) { if (!n) return; USAGE.writes += n; const k = top(path); (USAGE.byCol[k] ||= { r: 0, w: 0 }).w += n; }
// chuyển DELETE → deleteField()
function conv(o) {
  if (o === DELETE || (o && o.__delete === true)) return deleteField();
  if (Array.isArray(o) || o === null || typeof o !== 'object' || o instanceof Date || o instanceof Timestamp) return o;
  const r = {}; for (const [k, v] of Object.entries(o)) r[k] = conv(v); return r;
}

