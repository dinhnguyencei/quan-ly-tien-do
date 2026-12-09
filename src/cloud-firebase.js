// Kết nối Firebase thật (Auth + Firestore) – tách khỏi gói chính, tải động khi có cấu hình online (v5.34)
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
import { DELETE, trackW } from './cloud.js';

// --------------------------------------------------------------- Firebase thật
export class FirebaseBackend {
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
  // ghi nhiều tài liệu một lần (≤ 400 / lô) – nhanh hơn nhiều so với ghi từng tài liệu
  async setMany(list) { for (let i = 0; i < list.length; i += 400) { const b = writeBatch(this.db); for (const [path, data] of list.slice(i, i + 400)) b.set(this.ref(path), conv(data)); await trackW(b.commit()); } }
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

// chuyển DELETE → deleteField()
function conv(o) {
  if (o === DELETE || (o && o.__delete === true)) return deleteField();
  if (Array.isArray(o) || o === null || typeof o !== 'object') return o;
  const r = {}; for (const [k, v] of Object.entries(o)) r[k] = conv(v); return r;
}
