// 6.11 – khung "Ảnh / tệp đính kèm" (chỉ dựng HTML; danh sách + tải lên nằm ở attach.js, nạp khi cần)
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const attKey = (pid, kind, ref) => `${pid}|${kind}|${ref}`;
// ctx: { pid, projectName, kind: comp|bbnt|sample|equip|staff, ref, item?, itemName? }
export function attPanel(ctx, canAdd = true, title = 'Ảnh / tệp đính kèm') {
  queueMicrotask(() => dispatchEvent(new Event('att-refresh')));
  return `<div class="att" data-att="${esc(attKey(ctx.pid, ctx.kind, ctx.ref))}" data-ctx="${esc(JSON.stringify(ctx))}">
    <div class="att-h"><b>📎 ${esc(title)}</b>${canAdd ? `<label class="btn sm att-add">📷 Chụp / chọn ảnh, PDF<input type="file" accept="image/*,application/pdf" multiple hidden data-att-in></label>` : ''}</div>
    <div class="att-l"><span class="small muted">Đang tải…</span></div></div>`;
}
