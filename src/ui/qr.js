// 6.9.1 – thư viện mã QR (qrcode-generator, MIT) tải khi cần, không nằm trong lần tải đầu
let QR = null, P = null;
export const loadQR = () => (P ||= import('qrcode-generator').then(m => { QR = m.default || m; return QR; }).catch(e => { P = null; throw e; }));
export const qrReady = () => !!QR;
/** SVG mã QR – chưa tải thư viện thì trả '' (gọi loadQR() trước, hoặc dùng qrSvgAsync) */
export function qrSvg(text, cell = 4, margin = 2) {
  if (!QR) { loadQR().catch(() => { }); return ''; }
  const q = QR(0, 'M'); q.addData(text); q.make(); return q.createSvgTag({ cellSize: cell, margin, scalable: true });
}
export const qrSvgAsync = async (text, cell, margin) => { await loadQR(); return qrSvg(text, cell, margin); };
