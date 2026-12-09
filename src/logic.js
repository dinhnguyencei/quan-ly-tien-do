// Trạng thái đơn giản: Đã thi công / Chưa thi công, theo NGÀY THI CÔNG so với ngày xem.
export const todayISO = () => {
  const d = new Date(); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
};
export const fmtDate = s => (s ? s.split('-').reverse().join('/') : '');
export const num = v => (v === '' || v == null || isNaN(Number(v)) ? null : Number(v));
export const daysBetween = (a, b) => Math.round((new Date(b + 'T00:00:00Z') - new Date(a + 'T00:00:00Z')) / 86400000);
export function addDays(iso, n) { const d = new Date(iso + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }

// Một mục đã thi công tại ngày D: đánh dấu "đã thi công" và ngày thi công ≤ D (không có ngày → luôn tính)
export const doneAt = (e, D) => !!(e && e.done && (!e.date || e.date <= D));

// Trạng thái từng cấu kiện tại ngày D
//  - cấu kiện thường: done | none
//  - dầm: done (đã gác) | cast (đã đúc, nằm tại bãi) | none (chưa đúc)
export function evaluate(comps, prog, cast, D) {
  const st = new Map(), yard = [], yardDone = [];
  for (const c of comps) {
    const p = doneAt(prog[c.code], D);
    if (c.type === 'girder') {
      if (p) { st.set(c.code, 'done'); yardDone.push(c.code); }
      else if (doneAt(cast[c.code], D)) { st.set(c.code, 'cast'); yard.push(c.code); }
      else st.set(c.code, 'none');
    } else st.set(c.code, p ? 'done' : 'none');
  }
  return { st, yard, yardDone, compMap: new Map(comps.map(c => [c.code, c])) };
}
