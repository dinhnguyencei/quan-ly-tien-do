// 6.1 – đồng bộ theo phần thay đổi trên Firestore Emulator: _ts giờ máy chủ, truy vấn _ts ≥ mốc, luật cho phép trường _ts
import { readFileSync } from 'node:fs';
import { describe, it, beforeAll, afterAll, expect } from 'vitest';
import { initializeTestEnvironment, assertSucceeds, assertFails } from '@firebase/rules-unit-testing';
import { doc, setDoc, getDoc } from 'firebase/firestore';
import { stamp, watchSinceDb } from '../../src/data/fsync.js';

let env;
const now = () => Math.floor(Date.now() / 1000);
const tok = email => ({ email, email_verified: true, firebase: { sign_in_provider: 'google.com' }, auth_time: now() - 60 });
const wait = ms => new Promise(r => setTimeout(r, ms));
beforeAll(async () => {
  env = await initializeTestEnvironment({ projectId: 'demo-tien-do-rules', firestore: { rules: readFileSync('firebase/firestore.rules', 'utf8'), host: '127.0.0.1', port: 8080 } });
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async c => {
    const db = c.firestore();
    await setDoc(doc(db, 'users', 'tr1'), { email: 'tr1@x.vn', role: 'viewer', bridges: [], ptn: 'truong' });
    await setDoc(doc(db, 'users', 'tnv1'), { email: 'tnv1@x.vn', role: 'viewer', bridges: [], ptn: 'tnv' });
    await setDoc(doc(db, 'users', 'kt1'), { email: 'kt1@x.vn', role: 'viewer', bridges: [], ptn: 'ketoan' });
  });
});
afterAll(async () => { await env?.cleanup(); });

describe('Đồng bộ theo phần thay đổi trên Emulator', () => {
  it('ghi có _ts giờ máy chủ được luật cho phép; truy vấn _ts ≥ mốc chỉ trả tài liệu mới', async () => {
    const db = env.authenticatedContext('tr1', tok('tr1@x.vn')).firestore();
    for (const id of ['e1', 'e2', 'e3']) await assertSucceeds(setDoc(doc(db, 'equipment', id), stamp('equipment/' + id, { id, ten: 'TB ' + id, updatedAt: new Date().toISOString() })));
    const snap = await getDoc(doc(db, 'equipment', 'e1')); expect(typeof snap.data()._ts.toMillis).toBe('function');
    const mid = Date.now() + 1000; await wait(1500);
    await setDoc(doc(db, 'equipment', 'e2'), stamp('equipment/e2', { id: 'e2', ten: 'Máy nén 2000 kN' }));
    const got = await new Promise((res, rej) => { const u = watchSinceDb(db, 'equipment', mid, ch => { u(); res(ch); }, rej); });
    expect(got.map(c => c.id)).toEqual(['e2']); expect(got[0].data.ten).toBe('Máy nén 2000 kN');
  });
  it('nghe thời gian thực nhận thay đổi mới', async () => {
    const db = env.authenticatedContext('tr1', tok('tr1@x.vn')).firestore();
    const seen = [];
    const u = watchSinceDb(db, 'equipment', Date.now() + 500, ch => seen.push(...ch.map(c => c.id)), e => { throw e; });
    await wait(1200); await setDoc(doc(db, 'equipment', 'e3'), stamp('equipment/e3', { id: 'e3', ten: 'Sửa' })); await wait(1500); u();
    expect(seen).toContain('e3');
  });
  it('quyền vẫn giữ: thí nghiệm viên nghe thanh toán bị chặn, kế toán được', async () => {
    const tn = env.authenticatedContext('tnv1', tok('tnv1@x.vn')).firestore();
    await assertFails(new Promise((res, rej) => { const u = watchSinceDb(tn, 'payments', 0, () => { u(); res(); }, rej); }));
    const kt = env.authenticatedContext('kt1', tok('kt1@x.vn')).firestore();
    await assertSucceeds(setDoc(doc(kt, 'prices', 'main'), stamp('prices/main', { items: {}, vat: 8, updatedAt: '2026-12-11', updatedBy: 'kt1@x.vn' })));
  });
  it('xóa mềm phân công (trưởng PTN) được luật cho phép', async () => {
    const db = env.authenticatedContext('tr1', tok('tr1@x.vn')).firestore();
    await assertSucceeds(setDoc(doc(db, 'assignments', 'a1'), stamp('assignments/a1', { staffId: 's1', duAn: 'main' })));
    await assertSucceeds(setDoc(doc(db, 'assignments', 'a1'), stamp('assignments/a1', { staffId: 's1', duAn: 'main', deleted: true, updatedAt: '2026-12-11' })));
  });
});

describe('6.2 – tiến độ công trình đồng bộ theo updatedAt giờ máy chủ', () => {
  it('stamp() gắn updatedAt cho progress / bridges, luật chấp nhận; truy vấn theo updatedAt trả đúng', async () => {
    await env.withSecurityRulesDisabled(async c => {
      const db = c.firestore();
      await setDoc(doc(db, 'users', 'ed9'), { email: 'ed9@x.vn', role: 'editor', bridges: ['P1', 'qn:K1'] });
      await setDoc(doc(db, 'progress', 'P1'), { prog: {} });
    });
    const db = env.authenticatedContext('ed9', tok('ed9@x.vn')).firestore();
    const t0 = Date.now() - 1000;
    await assertSucceeds(setDoc(doc(db, 'progress', 'P1'), stamp('progress/P1', { prog: { 'P1-C1': { done: true, date: '2026-12-11' } } }), { merge: true }));
    await assertSucceeds(setDoc(doc(db, 'projects', 'qn', 'progress', 'K1'), stamp('projects/qn/progress/K1', { prog: { a: { done: true } } }), { merge: true }));
    const got = await new Promise((res, rej) => { const u = watchSinceDb(db, 'progress', t0, ch => { u(); res(ch); }, rej, 'updatedAt'); });
    expect(got.map(c => c.id)).toContain('P1');
  });
});
