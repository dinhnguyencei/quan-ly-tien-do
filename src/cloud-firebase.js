// Kết nối Firebase thật (Auth + Firestore) – tách khỏi gói chính, tải động khi có cấu hình online (v5.34)
import { initializeApp } from 'firebase/app';
import {
  getAuth, onAuthStateChanged, signOut, setPersistence, browserLocalPersistence,
  GoogleAuthProvider, signInWithPopup, getRedirectResult,
} from 'firebase/auth';
import {
  initializeFirestore, persistentLocalCache, persistentMultipleTabManager, memoryLocalCache,
  doc, collection, onSnapshot, setDoc, getDoc, deleteDoc, deleteField, serverTimestamp, writeBatch, query, orderBy, limit, getDocs, where, Timestamp,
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
    // 6.0 – App Check (reCAPTCHA v3): bật khi đã khai báo site key trong src/config.ts; thời hạn token đặt 7 ngày trong Firebase Console
    if (APP_CHECK_SITE_KEY) import('firebase/app-check').then(m => { try { m.initializeAppCheck(this.app, { provider: new m.ReCaptchaV3Provider(APP_CHECK_SITE_KEY), isTokenAutoRefreshEnabled: true }); } catch (e) { console.warn('App Check', e); } });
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
  resetPassword() { return this.signIn(); }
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
  set(path, data) { return trackW(setDoc(this.ref(path), stamp(path, conv(data)))); }
  // ghi nhiều tài liệu một lần (≤ 400 / lô) – nhanh hơn nhiều so với ghi từng tài liệu
  async setMany(list) { for (let i = 0; i < list.length; i += 400) { const b = writeBatch(this.db); for (const [path, data] of list.slice(i, i + 400)) b.set(this.ref(path), stamp(path, conv(data))); await trackW(b.commit()); } }
  merge(path, data) { return trackW(setDoc(this.ref(path), stamp(path, conv(data)), { merge: true })); }
  // 6.1 – nghe các tài liệu có _ts (giờ máy chủ) ≥ mốc; dùng cho đồng bộ theo phần thay đổi (src/data/sync.ts)
  watchSince(name, sinceMs, cb, err) { return watchSinceDb(this.db, name, sinceMs, cb, err); }
  del(path) { return trackW(deleteDoc(this.ref(path))); }
  async addLogs(list, col = 'logs') {
    for (let i = 0; i < list.length; i += 400) {
      const b = writeBatch(this.db);
      for (const l of list.slice(i, i + 400)) b.set(doc(collection(this.db, ...col.split('/'))), { ...l, t: serverTimestamp() });
      await trackW(b.commit());
    }
  }
}

// chuyển DELETE → deleteField()
function conv(o) {
  if (o === DELETE || (o && o.__delete === true)) return deleteField();
  if (Array.isArray(o) || o === null || typeof o !== 'object' || o instanceof Date || o instanceof Timestamp) return o;
  const r = {}; for (const [k, v] of Object.entries(o)) r[k] = conv(v); return r;
}

