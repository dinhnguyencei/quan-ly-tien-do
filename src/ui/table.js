// ================================================================ 6.8 – BẢNG DỮ LIỆU DÙNG CHUNG (hạng mục C)
// Sắp xếp (bấm tiêu đề), lọc theo từng cột, chọn cột hiện (lưu trên máy), phân trang 50/100/200/Tất cả,
// cuộn ảo khi "Tất cả" > 300 dòng, cột đầu cố định, xuất Excel đúng phần đang lọc.
//
//   const t = dataTable({ id: 'logs', columns, exportName: 'nhat-ky', toXLSX, download });
//   t.render(hostEl, rows)      – gọi lại mỗi lần dữ liệu đổi (giữ trạng thái sắp xếp / lọc / trang)
// cột: { key, label, get: row => giá trị (sắp xếp, lọc, Excel), html?: row => SafeHTML (hiện trong ô), head?: () => HTML tiêu đề riêng,
//        sort?: false, export?: false,
//        filter: 'text' | 'select' | false, w?: '120px', nowrap?: bool, hide?: true (ẩn mặc định), num?: bool }
// Không dùng innerHTML ngoài html.ts – dựng chuỗi bằng html`` / esc rồi setHTML.
import { setHTML, escapeHTML as esc } from './html';

const ND = s => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[đĐ]/g, 'd').toLowerCase();
const VROW = 34, VBUF = 12, VMIN = 300;   // cuộn ảo: chiều cao dòng (px), số dòng đệm, ngưỡng
const PAGES = [50, 100, 200, 0];          // 0 = tất cả

export function dataTable(opt) {
  const ST = { sort: opt.sort || null, dir: opt.dir || 1, f: {}, page: 0, size: opt.pageSize ?? 50, cols: null, menu: false };
  const LSK = 'tbl-cols-' + opt.id;
  try { const c = JSON.parse(localStorage.getItem(LSK) || 'null'); if (Array.isArray(c)) ST.cols = c; } catch (e) { }
  const visible = () => opt.columns.filter(c => ST.cols ? ST.cols.includes(c.key) : !c.hide);
  let host = null, rows = [], view = [];

  function apply() {
    let L = rows;
    for (const [k, v] of Object.entries(ST.f)) {
      if (v === '' || v == null) continue;
      const c = opt.columns.find(x => x.key === k); if (!c) continue;
      if (c.filter === 'select') L = L.filter(r => String(c.get(r) ?? '') === v);
      else { const q = ND(v); L = L.filter(r => ND(c.get(r)).includes(q)); }
    }
    if (ST.sort) {
      const c = opt.columns.find(x => x.key === ST.sort);
      if (c) { const g = c.sortVal || c.get; L = [...L].sort((a, b) => { const x = g(a), y = g(b); return ST.dir * (typeof x === 'number' && typeof y === 'number' ? x - y : String(x ?? '').localeCompare(String(y ?? ''), 'vi', { numeric: true })); }); }
    }
    view = L;
  }
  const cell = (c, r) => c.html ? c.html(r) : esc(c.get(r) ?? '');
  // data-label: tên cột – điện thoại (≤ 600 px) hiện bảng thành thẻ, mỗi ô kèm nhãn
  const rowHTML = (r, cols) => `<tr${opt.rowAttr ? ' ' + opt.rowAttr(r) : ''}>${cols.map((c, i) => `<td data-label="${esc(c.label)}" class="${i === 0 ? 'dt-first' : ''}${c.nowrap ? ' nowrap' : ''}${c.num ? ' num' : ''}">${cell(c, r)}</td>`).join('')}</tr>`;

  function draw() {
    if (!host) return;
    apply();
    const cols = visible(), n = view.length, size = ST.size, pages = size ? Math.max(1, Math.ceil(n / size)) : 1;
    if (ST.page >= pages) ST.page = pages - 1;
    const virt = !size && n > VMIN;
    const slice = size ? view.slice(ST.page * size, ST.page * size + size) : virt ? view.slice(0, 60) : view;
    const opts = c => [...new Set(rows.map(r => String(c.get(r) ?? '')).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'vi')).slice(0, 300);
    const head = cols.map((c, i) => `<th class="${i === 0 ? 'dt-first' : ''}" style="${c.w ? 'min-width:' + c.w : ''}">${c.head ? c.head() : c.sort === false ? esc(c.label) : `<button class="dt-sort" data-dt="sort" data-k="${esc(c.key)}" title="Sắp xếp">${esc(c.label)}<span class="dt-ar">${ST.sort === c.key ? (ST.dir > 0 ? '▲' : '▼') : '↕'}</span></button>`}</th>`).join('');
    const hasF = cols.some(c => c.filter !== false);
    const filt = cols.map((c, i) => `<th class="${i === 0 ? 'dt-first' : ''}">${c.filter === false ? '' : c.filter === 'select'
      ? `<select data-dt="f" data-k="${esc(c.key)}"><option value="">Tất cả</option>${opts(c).map(o => `<option ${ST.f[c.key] === o ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select>`
      : `<input data-dt="f" data-k="${esc(c.key)}" value="${esc(ST.f[c.key] || '')}" placeholder="Lọc…" aria-label="Lọc ${esc(c.label)}">`}</th>`).join('');
    const anyF = Object.values(ST.f).some(v => v);
    setHTML(host, `<div class="dt" data-dt-id="${esc(opt.id)}">
      <div class="dt-bar"><span class="small muted">${n.toLocaleString('vi-VN')}${n !== rows.length ? ' / ' + rows.length.toLocaleString('vi-VN') : ''} dòng${anyF ? ' (đang lọc)' : ''}</span>
        ${anyF ? '<button class="btn xs ghost" data-dt="clear">Xóa lọc</button>' : ''}
        <span class="dt-sp"></span>
        <label class="small">Mỗi trang <select data-dt="size">${PAGES.map(p => `<option value="${p}" ${size === p ? 'selected' : ''}>${p || 'Tất cả'}</option>`).join('')}</select></label>
        <span class="dt-colw"><button class="btn xs ghost" data-dt="cols" aria-expanded="${ST.menu}">Cột ▾</button>${ST.menu ? `<div class="dt-menu">${opt.columns.map(c => `<label class="chk sm"><input type="checkbox" data-dt="col" value="${esc(c.key)}" ${cols.includes(c) ? 'checked' : ''}> ${esc(c.label)}</label>`).join('')}<button class="btn xs ghost" data-dt="colreset">Mặc định</button></div>` : ''}</span>
        ${opt.toXLSX ? `<button class="btn xs" data-dt="xlsx" title="Xuất các dòng đang lọc ra Excel">⬇ Excel</button>` : ''}</div>
      <div class="tbl-wrap dt-wrap${virt ? ' dt-virt' : ''}"><table class="grid compact dt-t"><thead><tr>${head}</tr>${hasF ? `<tr class="dt-f">${filt}</tr>` : ''}</thead>
        <tbody>${slice.length ? (virt ? `<tr class="dt-pad" style="height:0"></tr>` : '') + slice.map(r => rowHTML(r, cols)).join('') + (virt ? `<tr class="dt-pad" style="height:${(n - slice.length) * VROW}px"></tr>` : '') : `<tr><td colspan="${cols.length}" class="dt-empty">${rows.length ? 'Không có dòng nào khớp bộ lọc.' : esc(opt.empty || 'Chưa có dữ liệu.')}</td></tr>`}</tbody></table></div>
      ${size && pages > 1 ? `<div class="dt-pg"><button class="btn xs ghost" data-dt="pg" data-v="0" ${ST.page ? '' : 'disabled'}>«</button><button class="btn xs ghost" data-dt="pg" data-v="${ST.page - 1}" ${ST.page ? '' : 'disabled'}>‹</button>
        <span class="small">Trang ${ST.page + 1} / ${pages}</span><button class="btn xs ghost" data-dt="pg" data-v="${ST.page + 1}" ${ST.page < pages - 1 ? '' : 'disabled'}>›</button><button class="btn xs ghost" data-dt="pg" data-v="${pages - 1}" ${ST.page < pages - 1 ? '' : 'disabled'}>»</button></div>` : ''}
    </div>`);
    if (virt) bindVirtual(cols);
  }
  // cuộn ảo: chỉ dựng các dòng đang nhìn thấy (+ đệm), 2 dòng đệm trên / dưới giữ chiều cao
  function bindVirtual(cols) {
    const wrap = host.querySelector('.dt-wrap'), tb = wrap?.querySelector('tbody'); if (!tb) return;
    let last = -1;
    const upd = () => {
      const top = Math.max(0, Math.floor(wrap.scrollTop / VROW) - VBUF), cnt = Math.ceil(wrap.clientHeight / VROW) + VBUF * 2;
      if (top === last) return; last = top;
      const sl = view.slice(top, top + cnt);
      // <tr> phải được làm sạch trong ngữ cảnh <table> (đứng rời sẽ bị bỏ) → dựng bảng tạm rồi chuyển dòng sang
      const tmp = document.createElement('div');
      setHTML(tmp, `<table><tbody><tr class="dt-pad" style="height:${top * VROW}px"></tr>${sl.map(r => rowHTML(r, cols)).join('')}<tr class="dt-pad" style="height:${Math.max(0, view.length - top - sl.length) * VROW}px"></tr></tbody></table>`);
      tb.replaceChildren(...tmp.querySelector('tbody').children);
    };
    wrap.addEventListener('scroll', () => requestAnimationFrame(upd), { passive: true });
    upd();
  }
  function exportXLSX() {
    const cols = visible().filter(c => c.export !== false);
    const data = [cols.map(c => c.label), ...view.map(r => cols.map(c => { const v = c.get(r); return v == null ? '' : v; }))];
    opt.download(`${opt.exportName || opt.id}.xlsx`, opt.toXLSX([{ name: (opt.sheet || 'Du lieu').slice(0, 31), rows: data, widths: cols.map(c => c.xw || 18) }]));
  }
  function onEvent(e) {
    const t = e.target.closest?.('[data-dt]'); if (!t || !host?.contains(t)) return;
    const k = t.dataset.dt;
    if (e.type === 'click') {
      if (k === 'sort') { const key = t.dataset.k; ST.dir = ST.sort === key ? -ST.dir : 1; ST.sort = key; ST.page = 0; draw(); }
      else if (k === 'pg') { ST.page = +t.dataset.v; draw(); host.querySelector('.dt-wrap')?.scrollIntoView({ block: 'nearest' }); }
      else if (k === 'clear') { ST.f = {}; ST.page = 0; draw(); }
      else if (k === 'cols') { ST.menu = !ST.menu; draw(); }
      else if (k === 'colreset') { ST.cols = null; try { localStorage.removeItem(LSK); } catch (er) { } draw(); }
      else if (k === 'xlsx') exportXLSX();
      return;
    }
    if (k === 'f') {
      ST.f[t.dataset.k] = t.value; ST.page = 0;
      if (e.type === 'input' && t.tagName === 'INPUT') { const pos = t.selectionStart, key = t.dataset.k; draw(); const ni = [...host.querySelectorAll('input[data-dt="f"]')].find(x => x.dataset.k === key); if (ni) { ni.focus(); try { ni.setSelectionRange(pos, pos); } catch (er) { } } }
      else if (e.type === 'change' && t.tagName === 'SELECT') draw();
    } else if (k === 'size' && e.type === 'change') { ST.size = +t.value; ST.page = 0; draw(); }
    else if (k === 'col' && e.type === 'change') {
      const keys = [...host.querySelectorAll('[data-dt="col"]:checked')].map(x => x.value);
      if (!keys.length) { t.checked = true; return; }
      ST.cols = keys; try { localStorage.setItem(LSK, JSON.stringify(keys)); } catch (er) { } draw();
    }
  }
  return {
    render(el, list) {
      if (host !== el) { host = el; for (const ev of ['click', 'input', 'change']) el.addEventListener(ev, onEvent); }
      rows = list || []; draw();
    },
    get view() { return view; },
    state: ST,
  };
}
