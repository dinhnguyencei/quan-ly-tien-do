// Hằng số màu / lớp của các mô hình 3D – tách khỏi module Three.js để giao diện dùng được mà không phải tải 3D (v5.34)
export const LAYERS = [
  ['pile', 'Cọc khoan nhồi'], ['cap', 'Bệ'], ['body', 'Thân mố, trụ (3 đốt)'], ['capbeam', 'Xà mũ'],
  ['girder', 'Dầm đã lắp'], ['deck', 'Bản mặt cầu'], ['yard', 'Bãi đúc dầm'],
  ['checks', 'Đánh dấu siêu âm / PDA / khoan mùn'], ['labels', 'Nhãn mố, trụ, nhịp'], ['pileLabels', 'Nhãn tên cọc'], ['grid', 'Lưới nền'],
];
export const TCOL = { lining: '#d62828', wp: '#0f8b8d', ctb: '#c9a227', btmd: '#3b4250', none: '#b8c1cb', shot: '#9aa6b2', shotOn: '#8e7cc3', exc: '#6e7681', walk: '#d9dee5', fill: '#b59b76' };
export const RCOL = { hco: '#6d4c41', k90: '#e53935', k95: '#fb8c00', k98: '#fdd835', cpdd: '#1e40af', ctb: '#00a99d', btn: '#111827' };
export const STATE_COL = { none: '#c3cbd4', ...TCOL, exc: '#6e7681', shot: '#8e7cc3' };
