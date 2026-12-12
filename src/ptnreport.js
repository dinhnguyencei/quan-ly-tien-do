// ================================================================ BÁO CÁO THÁNG PHÒNG THÍ NGHIỆM (v5.32) – GĐ8
// Gom số liệu các module (theo quyền người xem) → in / PDF, Word (.doc), Excel. Chỉ đọc, không ghi dữ liệu.
import { can } from './perms.ts';
import { staffData, certStatus } from './staff.js';
import { equipData, calStatus, locName, nextCal } from './equipment.js';
import { samplesData } from './samples.js';
import { paymentsData } from './payments.js';
import { ptnInfo } from './ptnhome.js';
let C = null;
export function initPtnReport(ctx) { C = ctx; }
const esc = s => C.esc(s ?? '');
const money = n => Math.round(+n || 0).toLocaleString('vi-VN');
const inM = (d, m) => (d || '').startsWith(m);
const GRPN = { XM: 'Xi măng', BT: 'Bê tông', CL: 'Cốt liệu', DAT: 'Đất, CPĐD', THEP: 'Thép', BTN: 'Bê tông nhựa', BK: 'Bột khoáng', NHUA: 'Nhựa đường', HT: 'Hiện trường', BEN: 'Bentonite', VUA: 'Vữa', KH: 'Khác' };
const lastDay = m => { const [y, mo] = m.split('-').map(Number); return new Date(Date.UTC(y, mo, 0)).toISOString().slice(0, 10); };
// ---------------------------------------------------------------- dữ liệu báo cáo: [{ title, note, head, rows }]
// 6.15: phạm vi báo cáo – '' = toàn PTN · '<pid>' = 1 dự án · 'tram:<tên trạm>' = các dự án do trạm đó phụ trách
const scopeOf = pid => { if (!pid) return null; if (!pid.startsWith('tram:')) return new Set([pid]); const t = pid.slice(5); return new Set(C.regList().filter(p => (p.station || '') === t).map(p => p.id)); };
export const scopeName = pid => !pid ? 'Toàn phòng thí nghiệm' : pid.startsWith('tram:') ? 'Trạm ' + pid.slice(5) : 'Dự án: ' + C.projName(pid);
export function buildReport(m, pid = '') {
  const SC = scopeOf(pid), S = [], end = lastDay(m), P = id => !SC || SC.has(id), cat = equipData().cat, catOf = id => cat.find(c => +c.id === +id);
  if (can('smp.r')) {
    const L = samplesData().list.filter(s => !s.deleted && P(s.projectId));
    const rec = L.filter(s => inM(s.ngayLay, m)), iss = L.filter(s => inM(s.ngayPhatHanh, m));
    const G = {}; for (const s of rec) { const k = s.projectId + '|' + (s.id.split('-')[1] || 'KH'); (G[k] ||= { p: s.projectId, g: s.id.split('-')[1] || 'KH', n: 0, ct: 0 }); G[k].n++; G[k].ct += (s.chiTieu || []).length; }
    // 6.15: toàn PTN → thêm bảng tổng hợp theo trạm (mẫu nhận, chỉ tiêu, phiếu phát hành)
    if (!pid) {
      const st = Object.fromEntries(C.regList().map(p => [p.id, p.station || 'Chưa gán trạm'])), T = {};
      for (const s of rec) { const k = st[s.projectId] || 'Chưa gán trạm'; (T[k] ||= [0, 0, 0]); T[k][0]++; T[k][1] += (s.chiTieu || []).length; }
      for (const s of iss) { const k = st[s.projectId] || 'Chưa gán trạm'; (T[k] ||= [0, 0, 0]); T[k][2]++; }
      S.push({ title: '0. Tổng hợp theo trạm', note: Object.keys(T).length ? '' : 'Không có mẫu trong tháng.', head: ['Trạm', 'Mẫu nhận', 'Chỉ tiêu', 'Phiếu phát hành'], rows: Object.entries(T).sort((a, b) => b[1][0] - a[1][0]).map(([k, v]) => [k, ...v]) });
    }
    S.push({ title: '1. Mẫu nhận trong tháng', note: `${rec.length} mẫu nhận · ${iss.length} phiếu kết quả phát hành`, head: ['Dự án', 'Nhóm vật liệu', 'Số mẫu', 'Số chỉ tiêu'],
      rows: Object.values(G).sort((a, b) => a.p.localeCompare(b.p) || a.g.localeCompare(b.g)).map(x => [C.projShort(x.p), GRPN[x.g] || x.g, x.n, x.ct]).concat(rec.length ? [['Cộng', '', rec.length, rec.reduce((s, x) => s + (x.chiTieu || []).length, 0)]] : []) });
    const kd = L.filter(s => s.ketLuan === 'kd' && (inM(s.ngayPhatHanh, m) || inM(s.updatedAt, m) || inM(s.ngayLay, m)));
    S.push({ title: '2. Mẫu không đạt', note: kd.length ? '' : 'Không có mẫu không đạt trong tháng.', head: ['Mã mẫu', 'Dự án', 'Cấu kiện / vị trí', 'Chỉ tiêu', 'Kết quả', 'Biện pháp xử lý'],
      rows: kd.map(s => [s.id, C.projShort(s.projectId), [s.maCK, s.viTri].filter(Boolean).join(' · '), (s.chiTieu || []).map(i => catOf(i)?.chiTieu || i).join('; '), Object.entries(s.kq || {}).filter(([, v]) => v?.giaTri).map(([a, v]) => (a === '_' ? '' : a + 'd: ') + v.giaTri).join('; '), s.xuLy || 'CHƯA CÓ'] ) });
    const late = L.filter(s => s.status !== 'issued' && (s.tuoi || []).some(a => { const d = new Date(Date.parse(s.ngayLay) + a * 864e5).toISOString().slice(0, 10); return d <= end && !s.kq?.[a]?.giaTri; }));
    S.push({ title: '3. Mẫu đến hạn nén chưa có kết quả (tính đến cuối tháng)', note: late.length ? '' : 'Không có.', head: ['Mã mẫu', 'Dự án', 'Cấu kiện', 'Ngày lấy', 'Tuổi chưa có kết quả'],
      rows: late.map(s => [s.id, C.projShort(s.projectId), s.maCK || '', C.fmtDate(s.ngayLay), (s.tuoi || []).filter(a => !s.kq?.[a]?.giaTri && new Date(Date.parse(s.ngayLay) + a * 864e5).toISOString().slice(0, 10) <= end).map(a => a + ' ngày').join(', ')]) });
  }
  if (can('equip.r')) {
    const E = equipData(), L = E.list.filter(e => e.tinhTrang !== 'Thanh lý' && P(e.viTri));
    const cal = E.cal.filter(c => inM(c.ngay, m) && L.some(e => e.id === c.maTB));
    S.push({ title: '4. Thiết bị hiệu chuẩn / kiểm định trong tháng', note: cal.length ? '' : 'Không có.', head: ['Mã TB', 'Tên thiết bị', 'Ngày', 'Đơn vị / số GCN', 'Hiệu lực đến'],
      rows: cal.map(c => { const e = L.find(x => x.id === c.maTB) || {}; return [c.maTB, e.ten || '', C.fmtDate(c.ngay), [c.donVi, c.soGCN].filter(Boolean).join(' · '), C.fmtDate(c.ngayHetHan)]; }) });
    const due = L.filter(e => { const st = calStatus(e); if (st === 'tool' || st === 'na') return false; const nx = nextCal(e); return st === 'expired' || st === 'unknown' || (nx && nx <= lastDay(nextM(m))); }).map(e => ({ ...e, ngayHetHan: nextCal(e) }));
    S.push({ title: '5. Thiết bị quá hạn hoặc đến hạn hiệu chuẩn trong tháng tới', note: due.length ? '' : 'Không có.', head: ['Mã TB', 'Tên thiết bị', 'Vị trí', 'Hiệu lực đến', 'Tình trạng'],
      rows: due.sort((a, b) => (a.ngayHetHan || '').localeCompare(b.ngayHetHan || '')).map(e => [e.id, e.ten, locName(e.viTri), e.ngayHetHan ? C.fmtDate(e.ngayHetHan) : 'chưa có', e.tinhTrang]) });
    const tr = E.tr.filter(t => inM(t.ngay, m) && (!SC || SC.has(t.to) || (t.items || []).some(i => SC.has(i.from))));
    S.push({ title: '6. Điều chuyển thiết bị trong tháng', note: tr.length ? '' : 'Không có.', head: ['Số phiếu', 'Ngày', 'Thiết bị', 'Đến', 'Trạng thái'],
      rows: tr.map(t => [t.soPhieu, C.fmtDate(t.ngay), (t.items || []).map(i => i.maTB).join(', '), locName(t.to), t.status === 'received' ? 'Đã nhận ' + C.fmtDate(t.ngayNhan) : 'Đang vận chuyển']) });
  }
  if (can('staff.r')) {
    const L = staffData().list.filter(s => s.trangThai !== 'left' && P(s.duAn)), end2 = lastDay(nextM(m));
    const cc = L.flatMap(s => (s.certs || []).filter(c => { const st = certStatus(c); return st === 'expired' || (st !== 'na' && c.ngayHetHan && c.ngayHetHan <= end2); }).map(c => [s.hoTen, C.projShort(s.duAn) || 'PTN chính', c.ten || c.loai || '', c.ngayHetHan ? C.fmtDate(c.ngayHetHan) : '', certStatus(c) === 'expired' ? 'Đã hết hạn' : 'Sắp hết hạn']));
    S.push({ title: '7. Nhân sự', note: `${L.length} người đang làm việc${pid ? (pid.startsWith('tram:') ? ' tại các dự án của trạm' : ' tại dự án') : ''}. Chứng chỉ hết hạn hoặc hết hạn đến cuối tháng tới:`, head: ['Họ tên', 'Nơi làm việc', 'Chứng chỉ', 'Hết hạn', 'Tình trạng'], rows: cc });
  }
  if (can('pay.r')) {
    const L = paymentsData().pays.filter(p => !p.deleted && P(p.projectId) && [p.ngayDeNghi, p.ngayDuyet, p.ngayTT].some(d => inM(d, m)));
    S.push({ title: '8. Nghiệm thu – thanh toán trong tháng', note: L.length ? '' : 'Không có đợt nào được trình, duyệt hoặc thanh toán trong tháng.', head: ['Dự án', 'Đợt', 'Giá trị (đ)', 'Trình', 'Duyệt', 'Thanh toán'],
      rows: L.map(p => [C.projShort(p.projectId), p.soDot, money(p.tongVat), C.fmtDate(p.ngayDeNghi), C.fmtDate(p.ngayDuyet), C.fmtDate(p.ngayTT)]) });
  }
  return S;
}
const nextM = m => { const [y, mo] = m.split('-').map(Number); return mo === 12 ? `${y + 1}-01` : `${y}-${String(mo + 1).padStart(2, '0')}`; };
const mLabel = m => `tháng ${+m.slice(5)}/${m.slice(0, 4)}`;
function html(m, pid, forWord) {
  const i = ptnInfo(), S = buildReport(m, pid);
  return `<!doctype html><html lang="vi"><head><meta charset="utf-8"><title>Báo cáo PTN ${mLabel(m)}</title><style>body{font-family:'Times New Roman',serif;font-size:12.5pt;margin:${forWord ? '0' : '15mm'}}h1{text-align:center;font-size:15pt;margin:12px 0 2px}h2{font-size:13pt;margin:16px 0 4px}table{border-collapse:collapse;width:100%;margin:4px 0}td,th{border:1px solid #000;padding:3px 6px;vertical-align:top}th{background:#eee}.hd td{border:none;text-align:center;font-weight:bold}.c{text-align:center}.note{margin:2px 0}.sg{margin-top:24px}.sg3 td{width:33.3%}@page{size:A4}</style></head><body>
  <table class="hd"><tr><td>${esc(i.congTy.toUpperCase())}<br>${esc(i.ten.toUpperCase())}<br>${esc(i.ma)}</td><td>CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM<br><u>Độc lập – Tự do – Hạnh phúc</u></td></tr></table>
  <h1>BÁO CÁO HOẠT ĐỘNG PHÒNG THÍ NGHIỆM ${mLabel(m).toUpperCase()}</h1><p class="c">${esc(scopeName(pid))} · Lập ngày ${C.fmtDate(C.todayISO())}</p>
  ${S.map(s => `<h2>${esc(s.title)}</h2>${s.note ? `<p class="note"><i>${esc(s.note)}</i></p>` : ''}${s.rows.length ? `<table><tr>${s.head.map(h => `<th>${esc(h)}</th>`).join('')}</tr>${s.rows.map(r => `<tr>${r.map(x => `<td>${esc(x)}</td>`).join('')}</tr>`).join('')}</table>` : ''}`).join('')}
  ${S.length ? '' : '<p>Bạn chưa có quyền xem mục nào của báo cáo.</p>'}
  <table class="hd sg sg3"><tr><td>NGƯỜI LẬP<br><br><br><br><br>${esc(C.ME()?.name || '')}</td><td>NGƯỜI KIỂM TRA</td><td>DUYỆT<br>TRƯỞNG PHÒNG THÍ NGHIỆM<br><br><br><br>${esc(i.truongPTN)}</td></tr></table></body></html>`;
}
export function reportPrint(m, pid) { const w = window.open('', '_blank'); if (!w) { C.toast('Trình duyệt chặn cửa sổ in.'); return; } w.document.write(html(m, pid, false)); w.document.close(); setTimeout(() => { try { w.focus(); w.print(); } catch (e) { } }, 350); }
export function reportWord(m, pid) {
  const blob = new Blob(['﻿', html(m, pid, true).replace('<html lang="vi">', '<html lang="vi" xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word">')], { type: 'application/msword' });
  C.download(`bao-cao-PTN_${m}${pid ? '_' + C.projShort(pid).replace(/\W+/g, '') : ''}.doc`, blob);
}
export function reportXlsx(m, pid) {
  const S = buildReport(m, pid), i = ptnInfo();
  const rows = [[`BÁO CÁO HOẠT ĐỘNG PHÒNG THÍ NGHIỆM ${i.ma} – ${mLabel(m).toUpperCase()}`], [scopeName(pid)], []];
  for (const s of S) { rows.push([s.title]); if (s.note) rows.push([s.note]); if (s.rows.length) { rows.push(s.head); rows.push(...s.rows); } rows.push([]); }
  C.download(`bao-cao-PTN_${m}.xlsx`, C.toXLSX([{ name: 'Bao cao ' + m, rows, widths: [22, 22, 28, 30, 18, 22] }]));
}
