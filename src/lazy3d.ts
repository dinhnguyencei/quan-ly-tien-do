// ================================================================ TẢI MÔ HÌNH 3D THEO NHU CẦU (v5.34)
// Three.js (~600 KB) không còn nằm trong gói chính: chỉ tải khi mở tab 3D, hoặc tải trước lúc trình duyệt rảnh
// (để lần sau / lúc mất mạng vẫn có sẵn trong bộ nhớ đệm của service worker).
type Mod = Record<string, any>;
const LOADERS: Record<string, () => Promise<Mod>> = {
  bridge: () => import('./model3d.js'),
  tunnel: () => import('./tunnel3d.js'),
  road: () => import('./road3d.js'), // gồm RoadViewer + RouteViewer (dùng lại 2 module trên)
};
export const M3: Record<string, Mod | undefined> = {};
const P: Record<string, Promise<Mod>> = {};
export function load3d(k: keyof typeof LOADERS | string): Promise<Mod> {
  return (P[k] ||= LOADERS[k]().then(m => (M3[k] = m)).catch(e => { delete P[k]; throw e; }));
}
/** (Không còn dùng từ 6.9.1 – 3D chỉ tải khi mở trang 3D.) Tải trước toàn bộ module 3D khi trình duyệt rảnh. */
export function prefetch3d(delay = 2500): void {
  const run = () => { for (const k of Object.keys(LOADERS)) load3d(k).catch(() => { }); };
  setTimeout(() => ('requestIdleCallback' in window ? (window as any).requestIdleCallback(run, { timeout: 8000 }) : run()), delay);
}
// Các lệnh chỉ cần lần gọi cuối cùng (vẽ lại toàn bộ) – gọi trước khi tải xong thì chỉ giữ lần cuối.
// Các lệnh main.js gọi trên trình xem cầu (cập nhật khi main.js dùng thêm lệnh mới)
const METHODS = new Set(['load', 'build', 'updateStatus', 'setChecks', 'resize', 'setLayer', 'focus', 'select', 'setColors', 'view', 'setMode', 'zoomBy', 'pan', 'attach']);
const LAST_ONLY = new Set(['build', 'updateStatus', 'setChecks', 'setColors', 'attach', 'resize']);
/**
 * Trình xem cầu "lười": nhận mọi lệnh ngay, xếp hàng chờ, tải Three.js rồi chạy lại đúng thứ tự.
 * Đọc layerVis trước khi tải xong → trả trạng thái mặc định (giống trình xem thật).
 */
export function lazyBridgeViewer(onPick: (code: string | null) => void, layers: [string, string][]): any {
  let real: any = null;
  const queue: [string, any[]][] = [];
  const layerVis: Record<string, boolean> = Object.fromEntries(layers.map(([k]) => [k, k !== 'pileLabels']));
  const flush = () => {
    real = new M3.bridge!.BridgeViewer(onPick);
    const last = new Map<string, number>(); queue.forEach(([k], i) => { if (LAST_ONLY.has(k)) last.set(k, i); });
    const run = ([k, a]: [string, any[]]) => { try { if (k === '__set') real[a[0]] = a[1]; else real[k](...a); } catch (e) { console.warn('3D', k, e); } };
    // 1) các lệnh dựng (lần cuối của mỗi loại, đúng thứ tự gọi) → 2) các lệnh thao tác (chọn, lớp, góc nhìn…) theo thứ tự
    queue.forEach((q, i) => { if (LAST_ONLY.has(q[0]) && last.get(q[0]) === i) run(q); });
    queue.forEach(q => { if (!LAST_ONLY.has(q[0])) run(q); });
    queue.length = 0;
  };
  const ensure = () => { if (!P.bridge || !M3.bridge) load3d('bridge').then(() => { if (!real) flush(); }).catch(() => { }); };
  return new Proxy({}, {
    get(_t, k: string) {
      if (real) { if (k === 'load') return () => { }; const v = real[k]; return typeof v === 'function' ? v.bind(real) : v; }
      if (k === 'layerVis') return layerVis;
      if (k === 'ready') return false;
      if (k === 'snapshot') return () => null; // chưa có hình 3D
      if (!METHODS.has(k)) return undefined;   // thuộc tính (renderer, scene…) chưa có khi chưa tải
      // 6.9.1: chỉ tải Three.js khi trang có mô hình được mở (viewer.load()) – các lệnh trước đó xếp hàng chờ
      if (k === 'load') return () => ensure();
      return (...a: any[]) => { if (k === 'setLayer') layerVis[a[0]] = !!a[1]; queue.push([k, a]); };
    },
    set(_t, k: string, v) { if (real) real[k] = v; else queue.push(['__set', [k, v]]); return true; },
  });
}

/** 6.9.1: tỉ lệ điểm ảnh cho 3D – máy yếu (≤ 4 nhân hoặc ≤ 4 GB RAM) tối đa 1,25 để vẽ mượt. */
export function devPR(): number {
  const n = (navigator as any).hardwareConcurrency || 8, mem = (navigator as any).deviceMemory || 8;
  return Math.min(n <= 4 || mem <= 4 ? 1.25 : 2, window.devicePixelRatio || 1);
}
