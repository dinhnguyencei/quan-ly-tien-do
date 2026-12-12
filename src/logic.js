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

// ---------------------------------------------------------------- 6.16 – quy tắc hạn thí nghiệm cọc (tách ra để kiểm thử)
// Siêu âm: hạn = ngày hoàn thiện cọc cuối của mố / trụ + saDays; đến ngày hạn trở đi là quá hạn ('late'), trước đó 'due'.
export function saDue(lastPile, D, saDays) {
  const days = daysBetween(lastPile, D), due = addDays(lastPile, saDays);
  return { days, due, level: days >= saDays ? 'late' : 'due', left: saDays - days, over: days - saDays };
}
// PDA: hạn = ngày thi công cọc đầu tiên + pdaDays; 'late' từ ngày hạn, 'due' trong 7 ngày trước hạn, 'ok' sớm hơn; 'wait' chưa có cọc; 'done' đã thí nghiệm.
export function pdaDue(firstPile, done, D, pdaDays) {
  const due = firstPile ? addDays(firstPile, pdaDays) : '', days = firstPile ? daysBetween(firstPile, D) : 0;
  const status = done ? 'done' : !firstPile ? 'wait' : days >= pdaDays ? 'late' : days >= pdaDays - 7 ? 'due' : 'ok';
  return { due, days, status };
}
// % hoàn thành một tập cấu kiện tại ngày D theo trọng số (mặc định 1): dầm đã đúc chưa gác tính castW (0 = không tính)
export function pctDone(comps, prog, cast, D, weight = () => 1, castW = 0) {
  let tot = 0, got = 0;
  for (const c of comps) { const w = weight(c) || 0; tot += w; if (doneAt(prog[c.code], D)) got += w; else if (c.type === 'girder' && castW && doneAt(cast?.[c.code], D)) got += w * castW; }
  return tot ? got / tot * 100 : 0;
}
