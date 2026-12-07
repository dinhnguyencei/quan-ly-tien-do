// Mô hình 3D ĐƯỜNG (mặt cắt nền đắp nhiều lớp, duỗi thẳng theo lý trình) và mô hình TOÀN TUYẾN
// (mặt bằng tuyến theo bình đồ: đường, hầm, cầu – màu theo tiến độ).
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { TunnelViewer, TCOL } from './tunnel3d.js';
import { BridgeViewer } from './model3d.js';
import { fmtKm, mergeSegs, minusSegs } from './tunnel.js';
import { routeXY, routeSamples, ROUTE_CH0, ROUTE_CH1, UNDERPASSES, INTERCHANGES, CTR, CTR_ROAD, CTR_BRIDGE, CTR_TUNNEL, ctrTracked, ctrName, ctrIntervals } from './route.js';

// màu các lớp kết cấu đường (dưới → trên)
export const RCOL = { hco: '#6d4c41', k90: '#e53935', k95: '#fb8c00', k98: '#fdd835', cpdd: '#1e40af', ctb: '#00a99d', btn: '#111827' };
// mặt cắt minh họa (m): y = 0 là mặt đất tự nhiên; mái taluy 1:1,5
const SEC = {
  hco: [-0.3, 0, 'emb'], k90: [0, 1.5, 'emb'], k95: [1.5, 2.3, 'emb'], k98: [2.3, 2.8, 'emb'],
  cpdd: [2.8, 3.1, 11.9], ctb: [3.1, 3.3, 11.6], btn: [3.3, 3.45, 11.25],
};
const HW_TOP = 12.4, Y_TOP = 2.8, SLOPE = 1.5, Y_ROAD = 3.45;
const hwEmb = y => HW_TOP + (Y_TOP - y) * SLOPE;
// nửa bề rộng mặt cắt tại cao độ y: nền đắp taluy 1:1,5; kết cấu áo đường vát 1:1
const hwAt = y => y <= Y_TOP ? hwEmb(y) : HW_TOP - (y - Y_TOP);
function layerShape(k) {
  const [y0, y1, w] = SEC[k], s = new THREE.Shape();
  let a0, a1;
  if (k === 'hco') { a0 = a1 = hwEmb(0) + 0.6; }
  else if (w === 'emb') { a0 = hwEmb(y0); a1 = hwEmb(y1); }
  else { a0 = a1 = w; }
  s.moveTo(-a0, y0); s.lineTo(a0, y0); s.lineTo(a1, y1); s.lineTo(-a1, y1); s.closePath();
  return s;
}
function sprite(text, { size = 28, color = '#0b3b66', bg = 'rgba(255,255,255,.93)', k = 0.022, fixed = false, pill = false } = {}) {
  const c = document.createElement('canvas'), g = c.getContext('2d');
  if (pill) {
    const S = 2; g.font = `800 ${size * S}px Arial`; const w = Math.ceil(g.measureText(text).width) + size * S * 1.1, h = Math.round(size * S * 1.65);
    c.width = w + 12; c.height = h + 14; g.font = `800 ${size * S}px Arial`;
    g.shadowColor = 'rgba(0,0,0,.35)'; g.shadowBlur = 8; g.shadowOffsetY = 3; g.fillStyle = bg; g.beginPath(); g.roundRect(6, 3, w, h, h / 2); g.fill();
    g.shadowColor = 'transparent'; g.lineWidth = 3 * S; g.strokeStyle = 'rgba(255,255,255,.95)'; g.stroke();
    g.fillStyle = color; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 6 + w / 2, 3 + h / 2 + 1);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false, transparent: true, sizeAttenuation: !fixed, fog: false }));
    sp.scale.set(c.width * k / S, c.height * k / S, 1); sp.renderOrder = 10; return sp;
  }
  g.font = `bold ${size}px Arial`; const w = Math.ceil(g.measureText(text).width) + 20;
  c.width = w; c.height = size + 14; g.font = `bold ${size}px Arial`;
  g.fillStyle = bg; g.fillRect(0, 0, w, c.height); g.fillStyle = color; g.textBaseline = 'middle'; g.fillText(text, 10, c.height / 2 + 1);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false, transparent: true, sizeAttenuation: !fixed, fog: false }));
  sp.scale.set(w * k, c.height * k, 1); sp.renderOrder = 10;
  return sp;
}

// ---------------------------------------------------------------- TOÀN TUYẾN (mặt bằng theo bình đồ)
// thứ tự "mức hoàn thành" của 1 đoạn hầm: hạng mục làm sau cùng đã có
const TUN_ORDER = ['exc', 'shot', 'wp', 'lining', 'ctb', 'btmd'];
export const STATE_COL = { none: '#c3cbd4', ...TCOL, exc: '#6e7681', shot: '#8e7cc3' };
export class RouteViewer extends TunnelViewer {
  constructor(onPick) {
    super(onPick);
    this.layers = { road: true, tunnel: true, bridge: true, hc: true, labels: true, other: true, none: true };
    this.sc = { w: 1, y: 1, x: 1 };       // hệ số phóng đại (Cài đặt → 3D): bề rộng tuyến, chiều cao, chiều dài cầu
    this.cutMode = 'none';
    const M = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: .8, metalness: .02, side: THREE.DoubleSide, ...o });
    // thao tác nhanh trên mô hình lớn: zoom theo vị trí con trỏ, tốc độ zoom / rê cao, giảm quán tính
    Object.assign(this.controls, { zoomSpeed: 1.5, panSpeed: 1.2, rotateSpeed: 1, dampingFactor: 0.25, zoomToCursor: true, screenSpacePanning: true, minDistance: 2 });
    // mặt phẳng cắt gần / xa theo khoảng cách → zoom cận cảnh tới từng cọc mà không bị cắt hình
    // mặc định kéo chuột / 1 ngón = RÊ (như bản đồ); chuột phải / 2 ngón = xoay; lăn chuột / chụm 2 ngón = zoom
    this.setMode('pan');
    // đang thao tác: giảm độ phân giải để mượt, thả tay vẽ lại nét
    this._hiPR = Math.min(2, window.devicePixelRatio || 1);
    const setPR = pr => { if (Math.abs(this.renderer.getPixelRatio() - pr) < 0.01) return; this.renderer.setPixelRatio(pr); this.resize(); };
    this.controls.addEventListener('start', () => { clearTimeout(this._prT); if (!this._fixPR) setPR(Math.min(1, this._hiPR)); });
    this.controls.addEventListener('end', () => { clearTimeout(this._prT); this._prT = setTimeout(() => { setPR(this._hiPR); this.dirty = true; }, 350); });
    this.dom.addEventListener('wheel', () => { if (!this._fixPR) setPR(Math.min(1, this._hiPR)); clearTimeout(this._prT); this._prT = setTimeout(() => { setPR(this._hiPR); this.dirty = true; }, 350); }, { passive: true });
    // rê chuột lên tên mố / trụ: hiện số cọc, bệ, thân, xà mũ đã thi công / tổng
    this.tip = document.createElement('div'); this.tip.className = 'sup-tip'; this.tip.hidden = true;
    let pend = null;
    this.dom.addEventListener('pointermove', e => { pend = e; if (this._tipRaf) return; this._tipRaf = requestAnimationFrame(() => { this._tipRaf = 0; this._hover(pend); }); });
    this.dom.addEventListener('pointerleave', () => { this.tip.hidden = true; });
    // nhấp đúp vào mô hình: phóng nhanh tới điểm đó (vd. 1 trụ, 1 nhóm cọc)
    this.dom.addEventListener('dblclick', e => {
      const r = this.dom.getBoundingClientRect(); this.mouse.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
      this.ray.setFromCamera(this.mouse, this.camera);
      const hit = this.ray.intersectObjects(this.root.children, true).find(h => h.object.isMesh) || null;
      const pt = hit ? hit.point : this.ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), new THREE.Vector3());
      if (!pt) return;
      const off = this.camera.position.clone().sub(this.controls.target).multiplyScalar(0.3);
      if (off.length() < 6) off.setLength(6);
      this.controls.target.copy(pt); this.camera.position.copy(pt).add(off); this.controls.update(); this.dirty = true;
    });
    this.controls.addEventListener('change', () => { const d = this.camera.position.distanceTo(this.controls.target), on = d < 2600, nr = d < 7000; if (on !== this._supOn || nr !== this._lodNear) { this._supOn = on; this._lodNear = nr; this._supVis(); } });
    this.controls.addEventListener('change', () => { const d = this.camera.position.distanceTo(this.controls.target), n = Math.max(0.05, d / 800), f = Math.max(d * 40, (this.ext || 20000) * 2.5); if (Math.abs(this.camera.near - n) / n > 0.2 || this.camera.far !== f) { this.camera.near = n; this.camera.far = f; this.camera.updateProjectionMatrix(); } });
    this.mats = new Map(); this.M = (c, o) => { const key = c + JSON.stringify(o || {}); if (!this.mats.has(key)) this.mats.set(key, M(c, o)); return this.mats.get(key); };
    this.renderer.setClearColor(0xe9f0f6);
    if (new.target === RouteViewer) {
      this.isRoute = true; this.base = 'terrain';
      this.renderer.setClearColor(0xdfeaf3);
      // la bàn + thước tỷ lệ mặt bằng; nhãn tự ẩn bớt khi chồng nhau (ưu tiên: đầu/cuối tuyến > hầm > cầu > Km)
      let raf = 0; const tick = () => { if (raf) return; raf = requestAnimationFrame(() => { raf = 0; this._overlay(); this._declutter(); }); };
      this.controls.addEventListener('change', tick); this._tick = tick;
      new ResizeObserver(tick).observe(this.dom);
    }
  }
  // ---- la bàn & thước tỷ lệ
  _overlay() {
    const host = this.dom.parentElement; if (!host) return;
    if (!this.ov || !this.ov.isConnected) { this.ov = document.createElement('div'); this.ov.className = 'rv-ov'; this.ov.innerHTML = '<div class="rv-n" title="Hướng Bắc"><i>▲</i><b>B</b></div><div class="rv-sc"><span class="rv-bar"></span><em></em></div>'; host.appendChild(this.ov); this._nav(host); }
    this._navSync();
    const t = this.controls.target, W = this.dom.clientWidth, H = this.dom.clientHeight; if (!W) return;
    const pr = v => { const q = v.clone().project(this.camera); return [(q.x + 1) / 2 * W, (1 - q.y) / 2 * H]; };
    const a = pr(t), n = pr(t.clone().add(new THREE.Vector3(0, 0, -100)));
    this.ov.querySelector('.rv-n').style.transform = `rotate(${Math.atan2(n[0] - a[0], -(n[1] - a[1])) * 180 / Math.PI}deg)`;
    const right = new THREE.Vector3().setFromMatrixColumn(this.camera.matrixWorld, 0).setY(0).normalize(), b = pr(t.clone().addScaledVector(right, 1000));
    const mpp = 1000 / Math.max(1e-6, Math.hypot(b[0] - a[0], b[1] - a[1]));
    const L = [5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 10000].filter(x => x / mpp <= 130).pop() || 5;
    this.ov.querySelector('.rv-bar').style.width = (L / mpp) + 'px'; this.ov.querySelector('.rv-sc em').textContent = L >= 1000 ? L / 1000 + ' km' : L + ' m';
  }
  // gộp các khối nhìn thấy trong nhóm theo vật liệu (giảm số lần vẽ – hầm chui 15 cái × 13 khối → vài khối); khối ẩn (để chọn) giữ nguyên
  _mergeGroup(G) {
    G.updateMatrixWorld(true);
    const bins = new Map(), keep = [];
    G.traverse(o => { if (!o.isMesh) return; if (!o.visible) { keep.push(o); return; } if (!bins.has(o.material)) bins.set(o.material, { list: [], ro: o.renderOrder }); const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone(); for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k); if (!g.attributes.normal) g.computeVertexNormals(); g.applyMatrix4(o.matrixWorld); bins.get(o.material).list.push(g); });
    for (const k of keep) { k.updateMatrixWorld(true); k.geometry = k.geometry.clone().applyMatrix4(k.matrixWorld); k.position.set(0, 0, 0); k.rotation.set(0, 0, 0); k.scale.set(1, 1, 1); }
    G.clear(); G.position.set(0, 0, 0); G.rotation.set(0, 0, 0); G.scale.set(1, 1, 1);
    for (const [mat, b] of bins) { const g = mergeGeometries(b.list); b.list.forEach(x => x.dispose()); if (!g) continue; const m = new THREE.Mesh(g, mat); m.renderOrder = b.ro; G.add(m); }
    for (const k of keep) G.add(k);
  }
  // tách 1 đoạn đường tại ranh giới phân đoạn nhà thầu (theo làn)
  _splitCtr(u, L) {
    const cut = [...new Set(CTR_ROAD.filter(x => !x[5] || !L || x[5] === L).flatMap(x => [x[0], x[1]]))].filter(c => c > u.a + 0.5 && c < u.b - 0.5).sort((a, b) => a - b);
    const pts = [u.a, ...cut, u.b]; return pts.slice(1).map((b, i) => ({ ...u, a: pts[i], b }));
  }
  // ---- THANH LÝ TRÌNH (kéo để bay dọc tuyến) + BẢN ĐỒ THU NHỎ (mặt bằng, bấm để tới)
  _nav(host) {
    if (!this._samp) { this._samp = []; for (let c = ROUTE_CH0; c <= ROUTE_CH1; c += 25) { const [x, y] = routeXY(c); this._samp.push([c, x - this.cx, -(y - this.cy)]); } }
    this.nav?.remove();
    const el = this.nav = document.createElement('div'); el.className = 'rv-nav';
    el.innerHTML = `<canvas class="rv-mm" width="220" height="140" title="Bản đồ thu nhỏ – bấm để tới vị trí"></canvas>
      <div class="rv-km"><span>${fmtKm(ROUTE_CH0, 0)}</span><input type="range" min="${ROUTE_CH0}" max="${ROUTE_CH1}" step="25" title="Kéo để di chuyển dọc tuyến"><span>${fmtKm(ROUTE_CH1, 0)}</span><b></b></div>`;
    host.appendChild(el);
    const rg = el.querySelector('input'); rg.addEventListener('input', () => this.goKm(+rg.value, true));
    const cv = el.querySelector('canvas');
    cv.addEventListener('click', e => { const r = cv.getBoundingClientRect(), [X, Z] = this._mmInv((e.clientX - r.left) * cv.width / r.width, (e.clientY - r.top) * cv.height / r.height); let best = null, bd = Infinity; for (const q of this._samp) { const d = (q[1] - X) ** 2 + (q[2] - Z) ** 2; if (d < bd) { bd = d; best = q; } } if (best) this.goKm(best[0]); });
  }
  _mmBox() { const xs = this._samp.map(q => q[1]), zs = this._samp.map(q => q[2]), x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs), k = Math.min(200 / (x1 - x0 || 1), 120 / (z1 - z0 || 1)); return { x0, z0, k, ox: (220 - (x1 - x0) * k) / 2, oz: (140 - (z1 - z0) * k) / 2 }; }
  _mmInv(px, py) { const b = this._mmB ||= this._mmBox(); return [(px - b.ox) / b.k + b.x0, (py - b.oz) / b.k + b.z0]; }
  _kmAt(v) { let best = ROUTE_CH0, bd = Infinity; for (const q of this._samp || []) { const d = (q[1] - v.x) ** 2 + (q[2] - v.z) ** 2; if (d < bd) { bd = d; best = q[0]; } } return best; }
  _navSync() {
    if (!this.nav || !this._samp) return;
    // tránh thanh công cụ (có thể xuống nhiều dòng khi màn hình hẹp): đặt ngay dưới phần tử phủ trên cùng của khung
    const host = this.nav.parentElement, hr = host.getBoundingClientRect(); let top = 12;
    for (const el of host.children) { if (el === this.nav || el === this.dom || el === this.ov || el === this.tip || el.tagName === 'CANVAS') continue; const r = el.getBoundingClientRect(); if (r.height && r.top - hr.top < 40 && r.right > hr.right - 240) top = Math.max(top, r.bottom - hr.top + 8); }
    if (this.nav._top !== top) { this.nav._top = top; this.nav.style.top = top + 'px'; }
    const t = this.controls.target, ch = this._kmAt(t), rg = this.nav.querySelector('input');
    if (document.activeElement !== rg) rg.value = ch;
    this.nav.querySelector('b').textContent = fmtKm(ch, 0);
    const cv = this.nav.querySelector('canvas'), c = cv.getContext('2d'), b = this._mmB ||= this._mmBox(), P = (x, z) => [b.ox + (x - b.x0) * b.k, b.oz + (z - b.z0) * b.k];
    c.clearRect(0, 0, 220, 140); c.fillStyle = 'rgba(255,255,255,.9)'; c.fillRect(0, 0, 220, 140);
    c.lineWidth = 3; c.strokeStyle = '#94a3b8'; c.beginPath(); this._samp.forEach((q, i) => { const [x, y] = P(q[1], q[2]); i ? c.lineTo(x, y) : c.moveTo(x, y); }); c.stroke();
    const seg = (a, z, col, w) => { c.lineWidth = w; c.strokeStyle = col; c.beginPath(); let f = true; for (const q of this._samp) if (q[0] >= a && q[0] <= z) { const [x, y] = P(q[1], q[2]); f ? c.moveTo(x, y) : c.lineTo(x, y); f = false; } c.stroke(); };
    for (const tn of this.data?.tgroups || []) seg(tn.cfg.ch0, tn.cfg.ch1, '#7c3aed', 5);
    for (const br of this.data?.bridges || []) { const [x, y] = P(...this._samp.reduce((m, q) => Math.abs(q[0] - br.km) < Math.abs(m[0] - br.km) ? q : m).slice(1)); c.fillStyle = br.pct > 0 ? '#c2410c' : '#1d4ed8'; c.beginPath(); c.arc(x, y, 3, 0, 7); c.fill(); }
    // vùng đang nhìn: vòng tròn theo khoảng cách camera
    const [tx, ty] = P(t.x, t.z), R = Math.max(3, Math.min(60, this.camera.position.distanceTo(t) * 0.5 * b.k));
    c.strokeStyle = '#dc2626'; c.lineWidth = 1.5; c.beginPath(); c.arc(tx, ty, R, 0, 7); c.stroke(); c.fillStyle = '#dc2626'; c.beginPath(); c.arc(tx, ty, 3, 0, 7); c.fill();
    c.fillStyle = '#0b3b66'; c.font = 'bold 10px system-ui'; c.fillText('Bản đồ tuyến', 6, 13);
  }
  // bay tới lý trình ch, giữ hướng nhìn; đang xa thì hạ xuống tầm nhìn đoạn ~2 km
  goKm(ch, keep = false) {
    const p = this._p(ch), t = this.controls.target, off = this.camera.position.clone().sub(t);
    if (!keep && off.length() > 4500) off.setLength(2600);
    t.set(p.x, t.y, p.z); this.camera.position.copy(t).add(off); this.controls.update(); this.dirty = true; this._tick?.();
  }
  // ---- ẩn bớt nhãn chồng lấn (theo khung chữ trên màn hình)
  _declutter() {
    const W = this.dom.clientWidth, H = this.dom.clientHeight; if (!W) return;
    const P11 = this.camera.projectionMatrix.elements[5], keep = [], L = [];
    this.labels.children.forEach(o => { if (o.isSprite && o.userData.pri != null) L.push(o); });
    if (this._supOn) this.root.traverse(o => { if (o.isSprite && o.userData.tip) { o.userData.pri = 0.5; L.push(o); } });
    L.sort((x, y) => y.userData.pri - x.userData.pri);
    const v = new THREE.Vector3();
    for (const sp of L) {
      sp.getWorldPosition(v); v.project(this.camera);
      const w = sp.scale.x * P11 * H / 2, h = sp.scale.y * P11 * H / 2, cx = (v.x + 1) / 2 * W - (sp.center.x - 0.5) * w, cy = (1 - v.y) / 2 * H + (sp.center.y - 0.5) * h;
      const g = this.labelPad ?? 3, r = [cx - w / 2 - g, cy - h / 2 - g, cx + w / 2 + g, cy + h / 2 + g];
      const far = sp.userData.near && this.camera.position.distanceTo(this.controls.target) > sp.userData.near;
      const ok = !far && v.z < 1 && !keep.some(q => r[0] < q[2] && r[2] > q[0] && r[1] < q[3] && r[3] > q[1]);
      if (ok) keep.push(r); sp.visible = ok; if (sp.userData.line) sp.userData.line.visible = ok;
    }
    this.dirty = true;
  }
  setCutMode() { }
  focusBlock() { }
  setRange() { this.fit(); }
  _scale() { }
  _p(ch) { const [x, y] = routeXY(ch); return new THREE.Vector3(x - this.cx, 0, -(y - this.cy)); }
  // dải băng theo tuyến từ lý trình a → b, nửa rộng hw, cao y0 → y1
  ribbon(a, b, hw, y0, y1, mat, off = 0) {
    const S = routeSamples(a, b), V = [], I = [];
    S.forEach((c, i) => {
      const p = this._p(c), q = this._p(Math.min(ROUTE_CH1, c + 5)), o = this._p(Math.max(ROUTE_CH0, c - 5));
      const t = q.sub(o).normalize(), n = new THREE.Vector3(-t.z, 0, t.x);
      const L = p.clone().addScaledVector(n, off + hw), R = p.clone().addScaledVector(n, off - hw);
      V.push(L.x, y1, L.z, R.x, y1, R.z, L.x, y0, L.z, R.x, y0, R.z);
      if (i) { const j = (i - 1) * 4, k = i * 4; I.push(j, k, j + 1, j + 1, k, k + 1, j + 2, j, k + 2, k + 2, j, k, j + 1, j + 3, k + 1, k + 1, j + 3, k + 3); }
    });
    const n = S.length - 1; I.push(0, 1, 2, 2, 1, 3, n * 4, n * 4 + 2, n * 4 + 1, n * 4 + 1, n * 4 + 2, n * 4 + 3);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(V, 3)); g.setIndex(I); g.computeVertexNormals();
    return new THREE.Mesh(g, mat);
  }
  // data: { road:{cfg,st}, tunnels:[{id,cfg,st}], bridges:[{id,name,km,from,to,pct,over}] }
  _center() {
    if (this.cx != null) return;
    const xs = [], ys = []; for (let c = ROUTE_CH0; c <= ROUTE_CH1; c += 500) { const [x, y] = routeXY(c); xs.push(x); ys.push(y); }
    this.cx = (Math.min(...xs) + Math.max(...xs)) / 2; this.cy = (Math.min(...ys) + Math.max(...ys)) / 2;
    this.ext = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys));
  }
  // lăng trụ hình thang chạy theo tuyến (a → b): đáy rộng 2·hw0 tại y0, mặt rộng 2·hw1 tại y1
  prism(a, b, hw0, hw1, y0, y1, mat) {
    const S = routeSamples(a, b), V = [];
    const ring = c => { const p = this._p(c), q = this._p(Math.min(ROUTE_CH1, c + 2)), o = this._p(Math.max(ROUTE_CH0, c - 2)); const t = q.sub(o).normalize(), n = new THREE.Vector3(-t.z, 0, t.x);
      return [[-hw0, y0], [hw0, y0], [hw1, y1], [-hw1, y1]].map(([d, y]) => new THREE.Vector3(p.x + n.x * d, y, p.z + n.z * d)); };
    const R = S.map(ring), tri = (A, B, C) => V.push(A.x, A.y, A.z, B.x, B.y, B.z, C.x, C.y, C.z), quad = (A, B, C, D) => { tri(A, B, C); tri(A, C, D); };
    for (let i = 1; i < R.length; i++) { const P = R[i - 1], Q = R[i]; for (let j = 0; j < 4; j++) { const k = (j + 1) % 4; quad(P[j], Q[j], Q[k], P[k]); } }
    const f = R[0], l = R[R.length - 1]; quad(f[0], f[3], f[2], f[1]); quad(l[0], l[1], l[2], l[3]);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(V, 3)); g.computeVertexNormals();
    return new THREE.Mesh(g, mat);
  }
  build(data) {
    this.data = data;
    this._center();
    this.update();
    this.fit('iso');
  }
  update(data = this.data) {
    if (!data) return;
    this.data = data;
    this.root.clear(); this.labels.clear(); this.slabels.clear();
    this.pickables = [];
    if (this.isRoute) this._terrain(data);
    const TER = this.isRoute && this.base !== 'grid';
    const SC = this.isRoute ? this.sc : { w: 1, y: 1, x: 1 }, HW = this.isRoute ? 80 * SC.w : 130, YF = 60 * SC.y;   // YF: cao độ mặt đường hoàn thiện = mặt cầu (mô hình toàn tuyến)
    const LY = this.isRoute ? (YF - 3) / Math.max(1, data.road?.st.items.length || 7) : 10;
    const BSC = { x: 1.6 * SC.x, y: 3 * SC.y, w: HW * 2 * 0.98, pr: this.isRoute ? 2.6 * SC.w : 2.2 };          // dọc cầu ×1,6; cao ×3; bề rộng cầu = bề rộng nền đường; cọc, cột ×2,2                                   // nửa bề rộng & chiều cao 1 lớp (đã phóng đại)
    // đường: mỗi đoạn tô theo lớp cao nhất đã thi công
    const r = data.road;
    if (r) {
      const keys = r.st.items, ex = mergeSegs([...(r.cfg.excl || []).filter(x => x.kind !== 'bridge').map(x => [x.from, x.to]), ...(data.bridges || []).filter(b => b.model).map(b => { const h = (b.model.length || 60) * BSC.x / 2; return [b.km - h, b.km + h]; })]);   // chừa chỗ cho mô hình cầu (phóng 1,6 lần dọc cầu)
      // các đoạn liên tục cùng "lớp cao nhất đã thi công" theo bộ đoạn segOf(k)
      const runsOf = segOf => {
        const pts = new Set([r.cfg.ch0, r.cfg.ch1]); for (const k of keys) for (const [a, b] of segOf(k)) { pts.add(a); pts.add(b); }
        for (const [a, b] of ex) { pts.add(a); pts.add(b); }
        const P = [...pts].sort((a, b) => a - b), runs = [];
        for (let i = 0; i < P.length - 1; i++) {
          const a = P[i], b = P[i + 1], m = (a + b) / 2; if (b - a < 0.5) continue;
          if (ex.some(([x, y]) => m > x && m < y)) continue;
          let top = -1; keys.forEach((k, j) => { if (segOf(k).some(([x, y]) => m >= x && m <= y)) top = j; });
          const l = runs[runs.length - 1];
          if (l && l.top === top && Math.abs(l.b - a) < 0.6) l.b = b; else runs.push({ a, b, top });
        }
        return runs;
      };
      const runs = runsOf(k => r.st[k] || []);
      if (this.layers.road && this.isRoute) { const cas = this.M('#16324f'); for (const u of runs) this.root.add(this.ribbon(u.a, u.b, HW * 1.22, -1, 2.5, cas)); }
      // toàn tuyến: 2 đơn nguyên (trái tuyến = bên trái theo chiều lý trình tăng), dải phân cách giữa
      const LN = this.isRoute && r.st.lane ? [['T', -1, 'trái tuyến'], ['P', 1, 'phải tuyến']] : [[null, 0, '']];
      const byCtr = this.isRoute && this.ctrOn && this.ctrMode === 'ctr', cf = this.ctrOn ? this.ctrFilter : '';
      const ctrAt = (m, L) => (CTR_ROAD.filter(x => m >= x[0] && m <= x[1] && (!x[5] || !L || x[5] === L)).pop() || [])[2] || [];
      const own = list => [...new Set(list.map(k => CTR[k]?.partner || k))];
      if (this.layers.road) for (const [L, sg, ln] of LN) {
        const rr = L ? runsOf(k => r.st.lane[L][k] || []) : runs, hw = L ? HW * 0.44 : HW, off = sg * HW * 0.54;
        for (const u0 of rr) for (const u of (byCtr || cf) ? this._splitCtr(u0, L) : [u0]) {
          const cl = (byCtr || cf) ? own(ctrAt((u.a + u.b) / 2, L)) : [], hit = !cf || cl.includes(cf);
          let col = u.top < 0 ? STATE_COL.none : RCOL[keys[u.top]];
          if (byCtr) { const k = cl.find(x => !CTR[x]?.ext) || cl[0]; col = k ? CTR[k].c : '#cbd5e1'; }
          if (!hit) col = '#e2e8f0';
          const m = this.ribbon(u.a, u.b, hw, 0, 3 + LY * (u.top + 1), this.M(col, !hit ? { transparent: true, opacity: .45, depthWrite: false } : byCtr ? { emissive: col, emissiveIntensity: .15 } : u.top < 0 ? (this.isRoute ? { color: '#e4e9ef' } : { transparent: true, opacity: .55 }) : { emissive: col, emissiveIntensity: this.isRoute ? .18 : 0 }), off);
          m.userData = { id: r.cfg.id, kind: 'road', lane: L, name: r.cfg.name + (ln ? ' – ' + ln : ''), info: u.top < 0 ? 'chưa thi công' : 'đến lớp ' + keys[u.top], layer: u.top < 0 ? '' : keys[u.top], a: u.a, b: u.b };
          this.root.add(m); this.pickables.push(m);
        }
      }
      if (this.layers.road && LN.length > 1) {
        const med = this.M('#6fa86a');
        for (const u of runs) this.root.add(this.ribbon(u.a, u.b, HW * 0.08, 0, 3.2, med));
        if (this.layers.labels) for (let c = ROUTE_CH0 + 600; c < ROUTE_CH1; c += 4000) for (const [, sg, ln] of LN) {
          const sp = this._lab((sg < 0 ? '◀ ' : '') + ln.toUpperCase() + (sg > 0 ? ' ▶' : ''), c, 22, '#334155', sg * HW * 1.9, 11, sg < 0 ? '#475569' : '#64748b', 1.2); if (sp) sp.userData.near = 5000;
        }
      }
    }
    // hầm: bán trụ theo tuyến, mỗi đoạn tô theo hạng mục làm sau cùng
    for (const t of data.tunnels || []) {
      const st = t.st, keys = TUN_ORDER.filter(k => st.items.includes(k));
      const segOf = k => (k === 'wp' || k === 'lining') ? mergeSegs(st.blocks.filter(b => st[k].get(b.code)).map(b => [b.s, b.e])) : st[k] || [];
      const S = Object.fromEntries(keys.map(k => [k, segOf(k)]));
      const pts = new Set([t.cfg.ch0, t.cfg.ch1]); for (const k of keys) for (const [a, b] of S[k]) { pts.add(a); pts.add(b); }
      const P = [...pts].sort((a, b) => a - b), runs = [];
      for (let i = 0; i < P.length - 1; i++) {
        const a = P[i], b = P[i + 1], m = (a + b) / 2; if (b - a < 0.3) continue;
        let top = -1; keys.forEach((k, j) => { if (S[k].some(([x, y]) => m >= x && m <= y)) top = j; });
        const l = runs[runs.length - 1]; if (l && l.top === top) l.b = b; else runs.push({ a, b, top });
      }
      if (this.layers.tunnel) for (const u of runs) {
        const col = u.top < 0 ? '#9aa1a8' : STATE_COL[keys[u.top]];
        const m = this.tube(u.a, u.b, t.cfg.side ? 120 : 170, this.M(col, u.top < 0 ? { flatShading: true } : {}), t.cfg.side === 'T' ? -130 * SC.w : t.cfg.side === 'P' ? 130 * SC.w : 0);   // 2 ống hầm song song
        m.userData = { id: t.id, name: t.cfg.name, info: u.top < 0 ? 'chưa đào' : 'đến ' + keys[u.top], a: u.a, b: u.b };
        this.root.add(m); this.pickables.push(m);
      }
      if (t.cfg.side !== 'P') { const gp = (data.tgroups || []).find(x => x.id === t.id)?.st.project ?? t.st.project; this._lab(`🚇 ${t.cfg.name} · ${gp.toFixed(0)}%${this.ctrOn && CTR_TUNNEL[t.id] ? ' · ' + ctrName(CTR_TUNNEL[t.id]) : ''}`, (t.cfg.ch0 + t.cfg.ch1) / 2, 760, '#6d28d9', -HW * 3, 17, '#6d28d9', 6); }
    }
    // cầu: mặt cầu cao trên tuyến + trụ; cầu vượt: dầm vắt ngang tuyến
    let side = 1;
    for (const b of (data.bridges || []).slice().sort((x, y) => x.km - y.km)) {
      if (!this.layers.bridge) break;
      side = -side;
      const col = new THREE.Color(STATE_COL.none).lerp(new THREE.Color(TCOL.lining), Math.min(1, b.pct / 100)).getStyle();
      const mat = this.M(col);
      let mesh;
      if (b.model) {
        // mô hình chi tiết cầu: cọc, bệ, thân, xà mũ, dầm, bản mặt cầu – tô màu theo trạng thái thi công
        const g = this.bridgeGroup(b, BSC), L = b.model.length || 60, p = this._p(b.km), t = this._p(b.km + 5).sub(this._p(b.km - 5)).normalize();
        // cầu uốn theo tim tuyến: mỗi điểm của mô hình (dọc cầu x, ngang cầu z) → lý trình km0 + x, lệch ngang z theo pháp tuyến
        this._alongRoute(g, b.km - L * BSC.x / 2);
        if (this.isRoute && g.userData.deckTop != null) g.position.y = YF - g.userData.deckTop * BSC.y;   // mặt cầu = mặt đường hoàn thiện
        g.traverse(o => { if (o.isMesh) { o.userData = { id: b.id, name: b.name, info: `${b.pct.toFixed(0)}% hoàn thành · đỏ = đã thi công, mờ = chưa thi công`, a: b.km - 60, b: b.km + 60 }; this.pickables.push(o); } });
        this.root.add(g);
        this._lab(`🌉 ${b.name} · ${b.pct.toFixed(0)}%${this.ctrOn && CTR_BRIDGE[b.id] ? ' · ' + ctrName(CTR_BRIDGE[b.id]) : ''}`, b.km, b.over ? 360 : 330, b.pct > 0 ? '#c2410c' : '#1d4ed8', side * HW * 5.5, 15, b.pct > 0 ? '#c2410c' : '#1d4ed8', 5.5);
        continue;
      }
      if (b.over) {
        const p = this._p(b.km), t = this._p(b.km + 5).sub(p).normalize(), n = new THREE.Vector3(-t.z, 0, t.x);
        mesh = new THREE.Mesh(new THREE.BoxGeometry(760, 24, 110), mat);
        mesh.position.set(p.x, 120, p.z); mesh.rotation.y = -Math.atan2(n.z, n.x);
        for (const s of [-280, 280]) { const pr = new THREE.Mesh(new THREE.BoxGeometry(30, 112, 30), this.M('#a9b6c4')); pr.position.set(p.x + n.x * s, 56, p.z + n.z * s); this.root.add(pr); }
      } else {
        const a = b.from, c = Math.max(b.to, b.from + 120);
        mesh = this.ribbon(a - (c - b.to) / 2, c - (c - b.to) / 2, HW * 1.15, 70, 92, mat);
        const n = Math.max(2, Math.round((c - a) / 120));
        for (let i = 0; i <= n; i++) { const p = this._p(a - (c - b.to) / 2 + (c - a) * i / n); const pr = new THREE.Mesh(new THREE.BoxGeometry(40, 70, 40), this.M('#a9b6c4')); pr.position.set(p.x, 35, p.z); this.root.add(pr); }
      }
      mesh.userData = { id: b.id, name: b.name, info: `${b.pct.toFixed(0)}% hoàn thành` };
      this.root.add(mesh); this.pickables.push(mesh);
      this._lab(`🌉 ${b.name.replace(/^Cầu /, '')} · ${b.pct.toFixed(0)}%`, b.km, b.over ? 260 : 190, '#b45309', side * HW * 5, 17, '#b45309');
    }
    // cột mốc Km
    if (this.layers.labels) for (let c = Math.ceil(ROUTE_CH0 / 1000) * 1000; c <= ROUTE_CH1; c += 1000) this._lab('Km' + c / 1000, c, 40, '#0b3b66', HW * 1.9, 15, '#0b3b66', c % 5000 ? 1 : 1.5);
    if (this.layers.labels) { this._lab('▶ ' + fmtKm(ROUTE_CH0, 0), ROUTE_CH0, 90, '#0b3b66', -HW * 3, 20, '#0f766e', 5); this._lab(fmtKm(ROUTE_CH1, 0) + ' ◀', ROUTE_CH1, 90, '#0b3b66', HW * 3, 20, '#0f766e', 5); }
    if (this.layers.road || this.layers.hc) this._xstruct({ a: ROUTE_CH0, b: ROUTE_CH1 + 200, W: 44 * SC.x, Lx: HW * 2.6, y0: 2, y1: 2 + 30 * SC.y, yg: 2, Ld: HW * 1.8, yR: YF, Hb: YF + 38, HWr: HW, lab: 30, k: 0.6 });
    const structs = [...(data.tgroups || []).filter(t => CTR_TUNNEL[t.id]).map(t => [t.cfg.ch0, t.cfg.ch1, CTR_TUNNEL[t.id], 'tunnel']),
      ...(data.bridges || []).filter(b => CTR_BRIDGE[b.id] && !b.over).map(b => { const L = (b.to - b.from) * BSC.x; return [b.km - L / 2, b.km + L / 2, CTR_BRIDGE[b.id], 'bridge']; })];
    this._ctrBands({ a: ROUTE_CH0, b: ROUTE_CH1, off: HW * 1.6, w: HW * 0.5, y: 1.5, labY: 150, labOff: HW * 3.2, near: 9000, structs });
    this._grid2(); this._supOn = undefined; this._supVis();
    this.dirty = true; this._tick?.();
  }
  // nhóm hình khối 1 cầu theo mô hình cấu kiện (trục x dọc cầu, y cao độ, z ngang cầu)
  bridgeGroup(b, S = { x: 1, y: 1, w: 25, pr: 1 }) {
    // gộp hình khối theo nhóm màu (1 lần vẽ / nhóm) để xoay, rê, zoom mượt
    const st = b.st || new Map(), bins = { done: [], none: [], ghost: [], pdone: [], pnone: [] };
    this._box ||= new THREE.BoxGeometry(1, 1, 1); this._cyl ||= new Map();
    // bề rộng mô hình cầu (theo bản mặt cầu / bệ) → hệ số ngang để cầu rộng bằng nền đường
    let W = 0; for (const c of b.model.comps) for (const q of c.boxes || []) W = Math.max(W, Math.abs(q[2]) + q[5] / 2); W = 2 * (W || 12.5);
    const SZ = S.w / W, SX = S.x, SY = S.y, PR = S.pr;
    const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), add = (bin, geo, x, y, z, sx = 1, sy = 1, sz = 1) => { const g = geo.clone(); g.applyMatrix4(M4.compose(new THREE.Vector3(x * SX, y * SY, z * SZ), Q, new THREE.Vector3(sx, sy, sz))); bins[bin].push(g); };
    for (const c of b.model.comps) {
      const d = st.get(c.code) === 'done', bin = d ? 'done' : 'none';
      if (!d && c.type !== 'pile') continue;                // chưa thi công: chỉ hiện bóng mờ cọc, không hiện bệ / thân / xà mũ / dầm / BMC
      if (c.type === 'pile') {
        const [x, y, z, dd, L] = c.cyl, k = dd + '_' + L; if (!this._cyl.has(k)) this._cyl.set(k, new THREE.CylinderGeometry(dd / 2, dd / 2, Math.max(0.1, L), 8));
        const PP = this.isRoute ? PR * 1.5 : PR; add(bin, this._cyl.get(k), x, y, z, PP, SY, PP); if (this.isRoute) add(d ? 'pdone' : 'pnone', this._cyl.get(k), x, y, z, PP, SY, PP);
      } else if (c.type === 'girder') {
        // dầm theo đúng loại tiết diện (I, Super T, hộp, bản) như mô hình từng cầu
        const [x, y, z, len, h, sc, kind] = c.girder; this._gcache ||= {};
        const gg = BridgeViewer.prototype._girderGeom.call(this._gcache, len, h, sc, kind || b.model.girderType || 'I');
        add(bin, gg, x, y, z, SX, SY, SZ);
      } else for (const q of [...(c.boxes || []), ...(c.prisms ? [] : c.rbox || [])]) add(bin, this._box, q[0], q[1], q[2], q[3] * (c.type === 'body' ? PR : SX), q[4] * SY, q[5] * (c.type === 'body' ? PR : SZ));
      for (const P of c.prisms || []) {     // xà mũ đầu búa: mặt cắt (z, y) đùn theo dọc cầu
        const sh = new THREE.Shape(); P.pts.forEach(([z, y], i) => i ? sh.lineTo(-z * SZ, y * SY) : sh.moveTo(-z * SZ, y * SY)); sh.closePath();
        const g = new THREE.ExtrudeGeometry(sh, { depth: P.t * SX, bevelEnabled: false }); g.translate(0, 0, -P.t * SX / 2); g.rotateY(Math.PI / 2); g.translate(P.x * SX, 0, 0); bins[bin].push(g);
      }
      for (const [x, y, z, dd, h] of c.cols || []) { const k = 'c' + dd + '_' + h; if (!this._cyl.has(k)) this._cyl.set(k, new THREE.CylinderGeometry(dd / 2, dd / 2, h, 24)); add(bin, this._cyl.get(k), x, y, z, PR, SY, PR); }
    }
    // đã thi công: đỏ đặc, viền đậm; chưa thi công: bóng mờ (mố trụ, cọc rõ hơn dầm / bản mặt)
    const G = new THREE.Group(), mats = { done: this.M(b.colors?.done || '#d62828', { roughness: .55, emissive: '#3a0000', emissiveIntensity: .25 }), none: this.M('#a9bccf', { transparent: true, opacity: .2, depthWrite: false }), ghost: this.M('#a9bccf', { transparent: true, opacity: .1, depthWrite: false }),
      // cọc nhìn xuyên (x-ray): luôn thấy qua mặt đất, bệ, dầm, mặt cầu → dễ kiểm soát cọc đã thi công
      pdone: new THREE.MeshBasicMaterial({ color: b.colors?.done || '#d62828', transparent: true, opacity: .95, depthTest: false, depthWrite: false }), pnone: new THREE.MeshBasicMaterial({ color: '#64748b', transparent: true, opacity: .32, depthTest: false, depthWrite: false }) };
    for (const [k, list] of Object.entries(bins)) if (list.length) {
      const g = mergeGeometries(list.map(x => x.index ? x.toNonIndexed() : x)); list.forEach(x => x.dispose());
      const m = new THREE.Mesh(g, mats[k]); m.renderOrder = k === 'done' ? 0 : k[0] === 'p' ? 7 : 2; G.add(m);
      if (k === 'ghost' || k[0] === 'p') continue;
      if (true) { const e = new THREE.LineSegments(new THREE.EdgesGeometry(g, 40), new THREE.LineBasicMaterial(k === 'done' ? { color: 0x5a0b0b, transparent: true, opacity: .45 } : { color: 0x7f93a8, transparent: true, opacity: .35, depthWrite: false })); e.renderOrder = 3; e.userData.lod = true; G.add(e); }
    }
    // tên mố / trụ (M1, T1, T1-T…) – nền xanh đậm (mố) / xanh dương (trụ), chữ trắng đậm; chỉ hiện khi xem gần
    let top = 0; for (const c of b.model.comps) for (const q of c.boxes || []) top = Math.max(top, q[1] + q[4] / 2);
    const LG = new THREE.Group(); LG.userData.supLabels = true;
    const seen = new Set();
    for (const l of b.model.labels || []) {
      if (l.kind === 'span') continue;
      const key = l.text.replace(/-[TP]$/, ''); if (seen.has(key + (l.kind === 'ab' ? '' : Math.round(l.z)))) continue; seen.add(key + (l.kind === 'ab' ? '' : Math.round(l.z)));
      const sp = sprite(l.text, { size: 30, color: '#ffffff', bg: l.kind === 'ab' ? '#0b3b66' : '#1565c0', k: 0.0006, fixed: true });
      const cs = b.model.comps.filter(c => c.loc === l.text), cnt = t => { const x = cs.filter(c => c.type === t); return x.length ? [x.filter(c => st.get(c.code) === 'done').length, x.length] : null; };
      sp.userData.tip = { title: `${b.name} – ${l.kind === 'ab' ? 'Mố' : 'Trụ'} ${l.text}`, rows: [['Cọc khoan nhồi', cnt('pile')], ['Bệ', cnt('cap')], ['Thân (đốt)', cnt('body')], ['Xà mũ', cnt('capbeam')]].filter(r => r[1]) };
      sp.center.set(0.5, 0); sp.position.set(l.x * SX, (top + 2.5) * SY, l.z * SZ); LG.add(sp);
      LG.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(l.x * SX, top * SY, l.z * SZ), new THREE.Vector3(l.x * SX, (top + 2.5) * SY, l.z * SZ)]), new THREE.LineBasicMaterial({ color: 0x1565c0 })));
    }
    G.add(LG);
    // cao độ mặt cầu (để đặt mặt cầu = mặt đường hoàn thiện)
    let dt = -Infinity; for (const c of b.model.comps) if (c.type === 'deck' && c.boxes?.[0]) { const q = c.boxes[0]; dt = Math.max(dt, q[1] + q[4] / 2); }
    if (isFinite(dt)) G.userData.deckTop = dt;
    return G;
  }
  _hover(e) {
    if (!this.tip.isConnected && this.dom.parentElement) this.dom.parentElement.appendChild(this.tip);
    if (e.buttons || !this._supOn) { this.tip.hidden = true; return; }
    const r = this.dom.getBoundingClientRect(); this.mouse.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    this.ray.setFromCamera(this.mouse, this.camera);
    const sps = []; this.root.traverse(o => { if (o.isSprite && o.userData.tip && o.parent?.visible) sps.push(o); });
    const hit = this.ray.intersectObjects(sps, false)[0];
    if (!hit) { this.tip.hidden = true; this.dom.style.cursor = ''; return; }
    const t = hit.object.userData.tip;
    this.tip.innerHTML = `<b>${t.title}</b>` + t.rows.map(([n, [d, a]]) => `<div class="st-r"><span>${n}</span><span class="st-b"><i style="width:${a ? 100 * d / a : 0}%"></i></span><b class="${d === a ? 'ok' : ''}">${d}/${a}</b></div>`).join('');
    this.tip.hidden = false; this.dom.style.cursor = 'pointer';
    const pr = this.dom.parentElement.getBoundingClientRect(), x = e.clientX - pr.left + 14, y = e.clientY - pr.top + 14;
    this.tip.style.left = Math.min(x, pr.width - 230) + 'px'; this.tip.style.top = Math.min(y, pr.height - 140) + 'px';
  }
  // tên mố / trụ chỉ hiện khi khoảng nhìn đủ gần (tránh rối khi xem toàn tuyến)
  _supVis() {
    const d = this.camera.position.distanceTo(this.controls.target), on = this.layers.labels !== false && d < 2600, near = d < 7000;
    this.root.traverse(o => { if (o.userData?.supLabels) o.visible = on; if (o.userData?.lod) o.visible = near; });
  }
  tube(a, b, R, mat, off = 0) {
    const S = routeSamples(a, b), V = [], I = [], N = 14;
    S.forEach((c, i) => {
      const p = this._p(c), q = this._p(Math.min(ROUTE_CH1, c + 5)), o = this._p(Math.max(ROUTE_CH0, c - 5));
      const t = q.sub(o).normalize(), n = new THREE.Vector3(-t.z, 0, t.x);
      for (let j = 0; j <= N; j++) { const th = Math.PI * j / N; V.push(p.x + n.x * (R * Math.cos(th) + off), R * Math.sin(th), p.z + n.z * (R * Math.cos(th) + off)); }
      if (i) for (let j = 0; j < N; j++) { const A = (i - 1) * (N + 1) + j, B = i * (N + 1) + j; I.push(A, B, A + 1, A + 1, B, B + 1); }
    });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(V, 3)); g.setIndex(I); g.computeVertexNormals();
    return new THREE.Mesh(g, mat);
  }
  _lab(txt, ch, y, color, off = 0, size = 26, bg, pri = 2) {
    if (!this.layers.labels) return;
    const p = this._p(ch), q = this._p(Math.min(ROUTE_CH1, ch + 5)).sub(this._p(Math.max(ROUTE_CH0, ch - 5))).normalize();
    const sp = sprite(txt, { size: this.isRoute ? size * (pri >= 2 ? 1.05 : 0.85) : size, color: bg ? '#ffffff' : color, bg: bg || 'rgba(255,255,255,.93)', k: 0.0007, fixed: true, pill: !!this.isRoute });
    const y0 = this.isRoute ? this._hAt(p.x + -q.z * off, p.z + q.x * off) : 0;
    sp.position.set(p.x + -q.z * off, y + y0, p.z + q.x * off); sp.center.set(0.5, 0); this.labels.add(sp);
    const ln = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(p.x, this.isRoute ? 4 : 0, p.z), new THREE.Vector3(sp.position.x, y0, sp.position.z), sp.position.clone()]), new THREE.LineBasicMaterial({ color, transparent: true, opacity: .7 }));
    this.labels.add(ln); sp.userData = { pri, line: ln };
    return sp;
  }
  _hAt(x, z) { return this.hAt ? Math.max(0, this.hAt(x, z)) : 0; }
  // PHÂN ĐOẠN NHÀ THẦU: dải màu 2 bên tuyến (đoạn làm chung: mỗi bên 1 màu), vạch ranh giới + nhãn đoạn
  // đoạn chỉ do nhà thầu không theo dõi (NBM, Dacinco): dải xám gạch chéo, nhãn "không theo dõi"
  _ctrBands(o) {
    if (this.layers.ctr === false || !this.ctrOn || this.ctrMode === 'prog') return;
    const cf = this.ctrFilter || '', own = k => CTR[k]?.partner || k;
    const W = (ch, off, y) => { const p = this._p(ch), t = this._p(ch + 5).sub(this._p(ch - 5)).normalize(); return [p.x - t.z * off, y, p.z + t.x * off]; };
    const lineM = new THREE.LineBasicMaterial({ color: 0x334155 });
    const HA = [], BL = [];      // gạch chéo đoạn không theo dõi + vạch ranh giới: gộp thành 1 lần vẽ mỗi loại
    for (const sg of [-1, 1]) for (const [a, b, list, kind, code] of ctrIntervals(o.a, o.b, o.structs || [], sg < 0 ? 'T' : 'P')) {
      if (!list.length) continue;
      const tr = ctrTracked(list), step = Math.max(4, (b - a) / 80);
      {
        const k = list[sg < 0 ? 0 : list.length - 1], P = []; for (let c = a; c <= b + 0.1; c += step) P.push(W(Math.min(c, b), sg * o.off, o.y));
        const dim = cf && !list.map(own).includes(cf);
        const band = this._rib(P, o.w, this.M(dim ? '#e2e8f0' : CTR[k].c, !dim && tr && !CTR[k].ext ? { emissive: CTR[k].c, emissiveIntensity: .15 } : { transparent: true, opacity: dim ? .35 : .5, depthWrite: false }), 0);
        band.userData = { kind: 'ctrseg', id: '', name: ctrName(list) + (tr ? '' : ' (không theo dõi)'), list, lane: sg < 0 ? 'T' : 'P', seg: kind, code, a, b };
        this.root.add(band); if (this.isRoute) this.pickables.push(band);
        if (!tr) for (let c = a; c < b; c += o.w * 1.2) { const p1 = W(c, sg * (o.off - o.w / 2), o.y + 0.3), p2 = W(Math.min(b, c + o.w * 0.8), sg * (o.off + o.w / 2), o.y + 0.3); HA.push(...p1, ...p2); }
      }
      BL.push(...W(a, sg * (o.off - o.w / 2), o.y + 0.2), ...W(a, sg * (o.off + o.w / 2), o.y + 0.2));   // vạch ranh giới
    }
    for (const [A, m] of [[HA, new THREE.LineBasicMaterial({ color: 0x64748b })], [BL, lineM]]) if (A.length) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(A, 3)); this.root.add(new THREE.LineSegments(g, m)); }
    // nhãn đoạn nhà thầu: chỉ tên nhà thầu, đặt phía sau tuyến
    if (this.layers.labels) for (const [a0, b0, list] of CTR_ROAD) {
      const a = Math.max(a0, o.a), b = Math.min(b0, o.b); if (b - a < (o.b - o.a) * 0.04) continue;
      if (!list.length) continue;
      const tr = ctrTracked(list), c = list.find(x => !CTR[x].ext) || list[0];
      const sp = this._lab(ctrName(list.filter(x => !CTR[x].ext).length ? list.filter(x => !CTR[x].ext) : list) + (tr ? '' : ' · không theo dõi'), (a + b) / 2, o.labY, CTR[c].c, -o.labOff, 13, tr ? CTR[c].c : '#94a3b8', 2.6); if (sp && o.near) sp.userData.near = o.near;
    }
  }
  // biến dạng nhóm mô hình (trục x dọc, z ngang) để bám đúng hướng & độ cong tuyến bắt đầu từ lý trình s0
  _alongRoute(G, s0) {
    const cache = new Map(), PN = s => { const k = Math.round(s * 2) / 2; if (!cache.has(k)) { const p = this._p(k), t = this._p(k + 3).sub(this._p(k - 3)).normalize(); cache.set(k, [p.x, p.z, -t.z, t.x]); } return cache.get(k); };
    const map = (v) => { const [px, pz, nx, nz] = PN(s0 + v.x); v.set(px + nx * v.z, v.y, pz + nz * v.z); return v; };
    G.updateMatrixWorld(true); const v = new THREE.Vector3(), objs = []; G.traverse(o => { if (o !== G) objs.push(o); });
    for (const o of objs) {
      if (o.isSprite) { v.setFromMatrixPosition(o.matrixWorld); map(v); o.position.copy(v); continue; }
      if (!o.geometry) continue;
      const g = o.geometry.clone(); g.applyMatrix4(o.matrixWorld); const pos = g.attributes.position;
      for (let i = 0; i < pos.count; i++) { v.fromBufferAttribute(pos, i); map(v); pos.setXYZ(i, v.x, v.y, v.z); }
      pos.needsUpdate = true; if (g.attributes.normal) g.computeVertexNormals(); o.geometry.dispose(); o.geometry = g;
      o.position.set(0, 0, 0); o.rotation.set(0, 0, 0); o.scale.set(1, 1, 1);
    }
    for (const o of objs) if (o.isGroup) { o.position.set(0, 0, 0); o.rotation.set(0, 0, 0); o.scale.set(1, 1, 1); }
  }
  // dải đường (ribbon) theo polyline cục bộ [[x, y, z]…], bề rộng w – dùng cho đường dân sinh, nhánh nút giao
  _rib(pts, w, mat, lift = 0) {
    const V = [], I = [];
    pts.forEach((p, i) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], dx = b[0] - a[0], dz = b[2] - a[2], L = Math.hypot(dx, dz) || 1, nx = -dz / L * w / 2, nz = dx / L * w / 2;
      V.push(p[0] + nx, p[1] + lift, p[2] + nz, p[0] - nx, p[1] + lift, p[2] - nz); if (i) { const k = (i - 1) * 2; I.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); } });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(V, 3)); g.setIndex(I); g.computeVertexNormals();
    const m = new THREE.Mesh(g, mat); m.material.side = THREE.DoubleSide; return m;
  }
  // HẦM CHUI DÂN SINH (khung hộp BTCT chui ngang dưới nền đường) + NÚT GIAO LIÊN THÔNG (cầu vượt đường ngang + 4 nhánh rẽ)
  // o: { a, b: phạm vi lý trình · W: bề rộng hầm theo dọc tuyến · Lx: chiều dài hầm (ngang tuyến) · y0, y1: đáy, đỉnh hầm · Ld: đường dân sinh
  //      yR: cao độ mặt đường cao tốc · Hb: cao độ cầu vượt · HWr: nửa bề rộng đường cao tốc · lab: hệ số nhãn }
  _xstruct(o) {
    const G = new THREE.Group(); this.root.add(G);
    const conc = this.M('#d7dce2', { roughness: .8 }), dark = this.M('#39424d'), asp = this.M('#6b7178', { roughness: .9 }), cas = this.M('#2b3440'), wl = this.M('#ffffff');
    const frame = (ch) => { const p = this._p(ch), t = this._p(ch + 5).sub(this._p(ch - 5)).normalize(); const g = new THREE.Group(); g.position.copy(p); g.rotation.y = -Math.atan2(t.z, t.x); G.add(g); return g; };
    for (const u of UNDERPASSES) {
      if (u.km < o.a || u.km > o.b || this.layers.hc === false) continue;
      const g = frame(u.km), W = o.W, H = o.y1 - o.y0, tw = W * 0.14, ts = H * 0.12, L = o.Lx;
      const bx = (w, h, d, x, y, z, m) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(x, y, z); g.add(b); return b; };
      for (const sg of [-1, 1]) bx(tw, H, L, sg * (W / 2 - tw / 2), o.y0 + H / 2, 0, conc);                // 2 tường bên
      bx(W, ts, L, 0, o.y1 - ts / 2, 0, conc); bx(W, ts, L, 0, o.y0 + ts / 2, 0, conc);                      // bản nắp, bản đáy
      for (const sg of [-1, 1]) { bx(W + tw * 2, H * 0.25, tw, 0, o.y1 + H * 0.05, sg * L / 2, conc);        // tường đầu + tường cánh xiên
        for (const sx of [-1, 1]) { const wg = bx(tw, H * 0.9, L * 0.22, sx * (W / 2 + tw * 0.2), o.y0 + H * 0.45, sg * (L / 2 + L * 0.09), conc); wg.rotation.y = sx * sg * 0.45; } }
      bx(W - 2 * tw, H - 2 * ts, L * 0.995, 0, o.y0 + H / 2, 0, this.M('#1f2630', { transparent: true, opacity: .55, depthWrite: false })).renderOrder = 3;   // lòng hầm tối
      // đường dân sinh xuyên qua hầm, dốc lên mặt đất 2 bên
      const yf = o.y0 + ts + 0.02, P = [];
      for (const sg of [-1, 1]) { const q = [[0, o.yg, sg * (L / 2 + o.Ld)], [0, o.yg, sg * (L / 2 + o.Ld * 0.55)], [0, yf, sg * (L / 2 + o.Ld * 0.1)], [0, yf, sg * L / 2]]; if (sg < 0) P.push(...q); else P.push(...q.reverse()); }
      g.add(this._rib(P, W * 0.72, asp, 0.05));
      if (this.isRoute) {   // 1 khối ẩn để bấm chọn (hình chi tiết được gộp chung cho nhẹ)
        const pk = new THREE.Mesh(new THREE.BoxGeometry(W * 1.6, H * 1.4, L * 1.3), this.M('#000000')); pk.visible = false; pk.position.set(0, o.y0 + H / 2, 0); g.add(pk);
        pk.userData = { id: 'hc', kind: 'hc', name: 'Hầm chui dân sinh ' + fmtKm(u.km, 0), info: `Khung BTCT ${String(u.w).replace('.', ',')} × ${String(u.h).replace('.', ',')} m · ${ctrName(u.ctr)}${ctrTracked(u.ctr) ? '' : ' (không theo dõi)'}`, a: u.km - 15, b: u.km + 15 }; this.pickables.push(pk);
      }
      if (this.layers.labels && o.labHC !== false) { const sp = this._lab('⛩ Hầm chui ' + fmtKm(u.km, 0) + (this.ctrOn ? ' · ' + ctrName(u.ctr) + (ctrTracked(u.ctr) ? '' : ' (không theo dõi)') : ''), u.km, o.y1 + o.lab * 0.9, '#0e7490', -o.HWr * 2.6, 13, '#0e7490', 2); if (sp && this.isRoute) sp.userData.near = 3200; }
    }
    // NÚT GIAO LIÊN THÔNG (theo sơ đồ): 2 đường gom song song 2 bên cao tốc (Km54+100 → Km54+800),
    // đầu phía Km54 nối vào cao tốc bằng nhánh cong bo tròn + nhánh rẽ xiên; cuối đường gom rẽ ra đường địa phương
    for (const n of INTERCHANGES) {
      if (n.km < o.a || n.km > o.b) continue;
      const W = (ch, off, y) => { const p = this._p(ch), t = this._p(ch + 5).sub(this._p(ch - 5)).normalize(); return [p.x - t.z * off, y, p.z + t.x * off]; };
      const bez = (A, C, B, N = 28) => Array.from({ length: N + 1 }, (_, i) => { const t = i / N; return [0, 1, 2].map(k => (1 - t) ** 2 * A[k] + 2 * (1 - t) * t * C[k] + t * t * B[k]); });
      const Off = o.HWr * 3.2, E = o.HWr * 1.1, wq = o.HWr * 0.62, yg = o.yg + 0.5, yR = o.yR;
      const gomM = this.M('#7c8794', { roughness: .9 }), rampM = this.M('#5f6b78', { roughness: .9 }), edgeM = this.M('#1f2a36'), lineM = this.M('#facc15');
      const road = (pts, w, m) => { this.root.add(this._rib(pts, w * 1.22, edgeM, -0.4)); this.root.add(this._rib(pts, w, m)); };
      for (const sg of [-1, 1]) {
        const ge = sg > 0 ? 54700 : 54800;                 // cuối đường gom
        // đường gom song song cao tốc
        const G = []; for (let c = 54150; c <= ge; c += 20) G.push(W(c, sg * Off, yg)); road(G, wq, gomM);
        this.root.add(this._rib(G, wq * 0.05, lineM, 0.2));
        // nhánh cong bo tròn ở đầu Km54: rời mép cao tốc, vòng ra rồi nhập đường gom
        road(bez(W(53960, sg * E, yR), W(54030, sg * Off * 1.05, (yR + yg) / 2), W(54150, sg * Off, yg)), wq * 0.85, rampM);
        // nhánh rẽ xiên: từ cao tốc (sau Km54+100) nhập vào đường gom
        road(bez(W(54120, sg * E, yR), W(54250, sg * E * 1.3, yR * 0.7 + yg * 0.3), W(54360, sg * Off, yg)), wq * 0.75, rampM);
        // cuối đường gom rẽ ra đường địa phương
        road(bez(W(ge - 20, sg * Off, yg), W(ge + 60, sg * Off, yg), W(ge + 90, sg * Off * 2.2, yg)), wq * 0.85, gomM);
        if (this.layers.labels) { const sp = this._lab(`Đường gom Km${sg > 0 ? '54+100' : '54+800'}`, sg > 0 ? 54450 : 54550, 25, '#475569', sg * Off * 1.6, 12, '#64748b', 2); if (sp && this.isRoute) sp.userData.near = 4000; }
      }
      // đảo phân cách xanh giữa cao tốc và đường gom
      for (const sg of [-1, 1]) { const I = []; for (let c = 54180; c <= 54650; c += 25) I.push(W(c, sg * (E + Off) / 2, yg - 0.3)); this.root.add(this._rib(I, (Off - E) * 0.55, this.M('#bcd9a5', { transparent: true, opacity: .6, depthWrite: false }), 0)); }
      if (this.layers.labels) this._lab('🔀 ' + n.name + ' · ' + fmtKm(n.km, 0), n.km, o.Hb + o.lab * 1.5, '#15803d', -o.HWr * 5, 15, '#15803d', 4);
    }
    if (this.isRoute) this._mergeGroup(G);
  }
  // chế độ nền: 'terrain' = phối cảnh đồi núi · 'grid' = chỉ công trình trên nền lưới
  setBase(m) { if (this.base === m) return; this.base = m; this._terKey = null; if (this.data) this.update(this.data); this.fit(this.view); }
  // ---- NỀN ĐỊA HÌNH: đồi thấp, hành lang tuyến san phẳng, núi phủ hầm (bóng mờ), sông dưới cầu, đường ngang dưới cầu vượt
  _terrain(data) {
    if (this.base === 'grid') { if (this._terKey !== 'grid') { this._terKey = 'grid'; this.hAt = null; this.scene.fog = null; this._grid0(); } return; }
    const key = JSON.stringify([(data.tunnels || []).map(t => [t.cfg.ch0, t.cfg.ch1]), (data.bridges || []).map(b => [b.km, b.from, b.to, !!b.over])]);
    if (this._terKey === key) return; this._terKey = key; this.grid.clear();
    const S = Math.ceil(this.ext * 1.35 / 1000) * 1000, NX = 170, smp = [];
    for (let c = ROUTE_CH0; c <= ROUTE_CH1; c += 60) { const p = this._p(c); smp.push([p.x, p.z, c]); }
    const near = (x, z) => { let d = 1e12, ch = 0; for (const [a, b, c] of smp) { const q = (a - x) ** 2 + (b - z) ** 2; if (q < d) { d = q; ch = c; } } return [Math.sqrt(d), ch]; };
    const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
    const tun = (data.tunnels || []).filter(t => t.cfg.side !== 'P').map(t => [t.cfg.ch0, t.cfg.ch1]);
    const tau = ch => Math.max(0, ...tun.map(([a, b]) => ss(a - 500, a + 150, ch) * (1 - ss(b - 150, b + 500, ch))));
    const mt = ch => { for (const [a, b] of tun) if (ch > a - 600 && ch < b + 600) { const t = Math.min(1, Math.max(0, (ch - a) / (b - a))); return 210 + 110 * Math.pow(Math.sin(Math.PI * t), 0.6); } return 0; };
    // sông: trục vuông góc tuyến tại cầu (uốn khúc nhẹ)
    const rivers = (data.bridges || []).filter(b => !b.over).map((b, i) => { const p = this._p(b.km), t = this._p(b.km + 5).sub(this._p(b.km - 5)).normalize(); const big = (b.to - b.from) > 300; return { p, t, n: new THREE.Vector3(-t.z, 0, t.x), w: big ? Math.max(160, (b.to - b.from) * 0.45) : Math.max(45, (b.to - b.from) * 0.35), ph: i * 1.7, len: big ? 1e9 : 2600 + 900 * (i % 3), A: big ? 260 : 120 + 60 * (i % 2), f: big ? 900 : 420 + 90 * i % 300 }; });
    const rU = (r, s) => r.A * Math.sin(s / r.f + r.ph) * ss(0, 500, Math.abs(s)) + 0.35 * r.A * Math.sin(s / (r.f * 0.37) + r.ph * 2) * ss(0, 500, Math.abs(s));
    const rW = (r, s) => r.w * (1 - ss(r.len * 0.55, r.len, Math.abs(s)) * 0.85);
    const rDist = (x, z, r) => { const dx = x - r.p.x, dz = z - r.p.z, s = dx * r.n.x + dz * r.n.z, u = dx * r.t.x + dz * r.t.z; return Math.abs(s) > r.len ? 1e9 : Math.abs(u - rU(r, s)) * r.w / rW(r, s); };
    const hills = (x, z) => { const n = 0.5 + 0.5 * (0.45 * Math.sin(x / 1900 + 1.3) * Math.sin(z / 1500 + 0.4) + 0.25 * Math.sin(x / 830 - z / 1100 + 2) + 0.15 * Math.sin((x + z) / 430) + 0.08 * Math.sin(x / 190 + 0.7) * Math.sin(z / 230) + 0.07 * Math.sin(z / 310 - x / 270)); return 10 + 210 * Math.pow(Math.max(0, n), 2); };
    const hAt = (x, z, dn) => { const [d, ch] = dn || near(x, z); let h = (hills(x, z) + tau(ch) * mt(ch)) * ss(300, 1300, d);
      for (const r of rivers) { const q = rDist(x, z, r); h *= ss(r.w * 0.5, r.w * 0.5 + 900, q); if (q < r.w * 0.5) h = -6; } return h; };
    this.hAt = (x, z) => hAt(x, z);
    // lưới địa hình
    const V = [], Cc = [], I = [], C = h => new THREE.Color(h), cBeige = C('#f4f1ea'), cL = C('#eef1e8'), cM = C('#d5dfca'), cH = C('#b5c6a6'), cT = C('#98ad8a'), col = new THREE.Color();
    for (let i = 0; i <= NX; i++) for (let j = 0; j <= NX; j++) {
      const x = -S / 2 + S * j / NX, z = -S / 2 + S * i / NX, dn = near(x, z), h = hAt(x, z, dn), q = Math.min(1, Math.max(0, h / 420));
      if (q < 0.35) col.copy(cL).lerp(cM, q / 0.35); else if (q < 0.7) col.copy(cM).lerp(cH, (q - 0.35) / 0.35); else col.copy(cH).lerp(cT, (q - 0.7) / 0.3);
      col.lerp(cBeige, 1 - ss(200, 420, dn[0]));
      V.push(x, h - 3, z); Cc.push(col.r, col.g, col.b);
      if (i && j) { const a = (i - 1) * (NX + 1) + j - 1, b = i * (NX + 1) + j - 1; I.push(a, b, a + 1, a + 1, b, b + 1); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(V, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(Cc, 3)); g.setIndex(I); g.computeVertexNormals();
    this.grid.add(new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0 })));
    // lưới km mờ trên nền (tham chiếu khoảng cách)
    const gl = []; for (let x = -S / 2; x <= S / 2; x += 1000) for (let z = -S / 2; z < S / 2; z += 250) gl.push(x, hAt(x, z) + 2, z, x, hAt(x, z + 250) + 2, z + 250);
    for (let z = -S / 2; z <= S / 2; z += 1000) for (let x = -S / 2; x < S / 2; x += 250) gl.push(x, hAt(x, z) + 2, z, x + 250, hAt(x + 250, z) + 2, z);
    const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(gl, 3));
    this.grid.add(new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: 0x5f7f56, transparent: true, opacity: .14, depthWrite: false })));
    // sông
    const wat = new THREE.MeshStandardMaterial({ color: '#9cc9e6', roughness: .3, metalness: 0, transparent: true, opacity: .8 });
    for (const r of rivers) {
      const P = [], Ir = [], N = 120;
      const sm = Math.min(S * 0.7, r.len); for (let i = 0; i <= N; i++) { const s = -sm + 2 * sm * i / N, c = r.p.clone().addScaledVector(r.n, s).addScaledVector(r.t, rU(r, s));
        for (const e of [-1, 1]) { const q = c.clone().addScaledVector(r.t, e * rW(r, s) * 0.5); P.push(q.x, -1, q.z); } if (i) { const a = (i - 1) * 2; Ir.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); } }
      const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); rg.setIndex(Ir); rg.computeVertexNormals(); this.grid.add(new THREE.Mesh(rg, wat));
    }
    // đường địa phương chui dưới cầu vượt
    const asp = new THREE.MeshStandardMaterial({ color: '#c3c8ce', roughness: .9 });
    for (const b of (data.bridges || []).filter(b => b.over)) {
      const p = this._p(b.km), t = this._p(b.km + 5).sub(this._p(b.km - 5)).normalize(), n = new THREE.Vector3(-t.z, 0, t.x), P = [], Ir = [], N = 60;
      for (let i = 0; i <= N; i++) { const s = -1800 + 3600 * i / N, c = p.clone().addScaledVector(n, s), h = Math.max(0, hAt(c.x, c.z)) + 3; for (const e of [-1, 1]) { const q = c.clone().addScaledVector(t, e * 35); P.push(q.x, h, q.z); } if (i) { const a = (i - 1) * 2; Ir.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); } }
      const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); rg.setIndex(Ir); rg.computeVertexNormals(); this.grid.add(new THREE.Mesh(rg, asp));
    }
    // núi phủ trên hầm: bóng mờ để thấy ống hầm bên trong
    const ghost = new THREE.MeshStandardMaterial({ color: '#9fb88f', transparent: true, opacity: .16, depthWrite: false, roughness: 1, side: THREE.DoubleSide });
    for (const [a, b] of tun) {
      const P = [], Ir = [], NZ = Math.max(20, Math.round((b - a) / 50)), NL = 24, Wd = 1100;
      for (let i = 0; i <= NZ; i++) { const ch = a + (b - a) * i / NZ, p = this._p(ch), t = this._p(Math.min(ROUTE_CH1, ch + 5)).sub(this._p(ch - 5)).normalize(), n = new THREE.Vector3(-t.z, 0, t.x), pk = mt(ch);
        for (let j = 0; j <= NL; j++) { const d = -Wd + 2 * Wd * j / NL, q = p.clone().addScaledVector(n, d), base = Math.max(0, hAt(q.x, q.z)), w = Math.pow(Math.max(0, 1 - (d / Wd) ** 2), 1.1), h = base + (pk + 25 * Math.sin(ch / 170 + d / 260) - base) * w; P.push(q.x, h, q.z); if (i && j) { const A = (i - 1) * (NL + 1) + j - 1, B = i * (NL + 1) + j - 1; Ir.push(A, B, A + 1, A + 1, B, B + 1); } } }
      const hg = new THREE.BufferGeometry(); hg.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); hg.setIndex(Ir); hg.computeVertexNormals();
      const hm = new THREE.Mesh(hg, ghost); hm.renderOrder = 5; this.grid.add(hm);
      this.grid.add(new THREE.LineSegments(new THREE.WireframeGeometry(hg), new THREE.LineBasicMaterial({ color: 0x4f7a43, transparent: true, opacity: .1, depthWrite: false })));
    }
    this.scene.fog = new THREE.Fog(0xdfeaf3, this.ext * 1.2, this.ext * 3.6);
  }
  _grid2() {
    if (this.isRoute) return this._terrain(this.data);
    this._grid0();
  }
  _grid0() {
    this.grid.clear();
    const S = Math.ceil(this.ext * 1.25 / 1000) * 1000, n = S / 500;
    const g = new THREE.GridHelper(S, n, 0x9fb3c8, 0xd3dde8); g.position.y = -2; g.material.transparent = true; g.material.opacity = .8;
    const plane = new THREE.Mesh(new THREE.PlaneGeometry(S, S), new THREE.MeshBasicMaterial({ color: 0xf4f7fb, transparent: true, opacity: .55, depthWrite: false })); plane.rotation.x = -Math.PI / 2; plane.position.y = -3;
    this.grid.add(plane, g);
  }
  fit(view = this.view || 'iso', at = null, span = 0) {
    this.view = view;
    const d = this.ext * (this.isRoute ? (this.base === 'grid' ? 0.76 : 0.85) : 0.9);
    let tgt = new THREE.Vector3(0, 0, 0), pos;
    if (at != null) { const p = this._p(at); tgt.copy(p).setY(40); const dd = span || 2200; pos = new THREE.Vector3(p.x + dd * 0.6, dd * 0.55, p.z + dd * 0.7); }
    else if (view === 'top') pos = new THREE.Vector3(0, d * 1.05, 1);
    else pos = new THREE.Vector3(0, d * (this.isRoute ? 0.55 : 0.95), d * (this.isRoute ? 0.82 : 0.5));
    this.camera.position.copy(pos); this.controls.target.copy(tgt);
    this.camera.near = 5; this.camera.far = d * 20; this.camera.updateProjectionMatrix();
    if (this.isRoute) this.controls.maxDistance = this.ext * 3;
    this.controls.update(); this.dirty = true; this._tick?.();
  }
  setLayer(k, v) { this.layers[k] = v; this.update(); }
  _pick(e) {
    const r = this.dom.getBoundingClientRect();
    this.mouse.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    this.ray.setFromCamera(this.mouse, this.camera);
    const hit = this.ray.intersectObjects(this.pickables || [], false)[0];
    this.onPick?.(hit ? hit.object.userData : null);
  }
}

// ---------------------------------------------------------------- ĐƯỜNG CAO TỐC – theo hình dạng tuyến (bình đồ)
// toàn tuyến: phóng đại bề rộng, chiều cao; đoạn ≤ 1 km: gần tỉ lệ thật
export class RoadViewer extends RouteViewer {
  constructor(onPick) {
    super(onPick);
    this.layers = { hco: true, k90: true, k95: true, k98: true, cpdd: true, ctb: true, btn: true, none: true, other: true, labels: true };
    this.renderer.setClearColor(0xeef3f8);
    this.view = 'iso'; this.setMode('rotate');
    // nhãn tự ẩn bớt khi chồng nhau
    let raf = 0; const tick = () => { if (raf) return; raf = requestAnimationFrame(() => { raf = 0; this._declutter(); }); };
    this.controls.addEventListener('change', tick); this._tick = tick;
  }
  build(cfg) { this.cfg = cfg; this.ch0 = cfg.ch0; this.ch1 = cfg.ch1; this.blocks = []; this._center(); this.range = null; if (this.st) this.update(this.st, this.sel); this.fit(); }
  setRange(a, b) { this.range = a == null ? null : [Math.max(this.ch0, a), Math.min(this.ch1, b)]; if (this.st) this.update(this.st, this.sel); this.fit(); }
  _win() { return this.range ? this.range : [this.ch0, this.ch1]; }
  // mô hình duỗi thẳng: lý trình chạy theo trục x; toàn tuyến thu ngắn chiều dọc (~1,4 km), phóng đại bề rộng, chiều cao
  // tỷ lệ: toàn tuyến dài ~9 km mô hình (gần thực hơn), bề rộng ×8, chiều cao ×10 → tuyến thon dài, đúng tương quan chiều dài
  _ex() { const [a, b] = this._win(), L = b - a; this.kx = L > 1500 ? (L > 5000 ? 9000 : 3200) / L : 1; this.xm = (a + b) / 2; return L > 5000 ? [8, 10] : L > 1500 ? [2.6, 4] : L > 600 ? [1.3, 1.6] : [1, 1]; }
  _p(ch) { return new THREE.Vector3((ch - (this.xm ?? ch)) * (this.kx || 1), 0, 0); }
  update(st, sel) {
    if (!st || !this.cfg) return;
    this.st = st; this.sel = sel;
    this.root.clear(); this.labels.clear(); this.pickables = [];
    const [a, b] = this._win(), [Eh, Ev] = this._ex(), L = b - a;
    const ex = mergeSegs((this.cfg.excl || []).map(x => [x.from, x.to]), this.ch0, this.ch1);
    const all = minusSegs([[a, b]], ex), clip = segs => mergeSegs(segs, a, b);
    const edgeM = new THREE.LineBasicMaterial({ color: 0x000000, transparent: true, opacity: .22 });
    for (const k of Object.keys(SEC)) {
      if (!st.items.includes(k)) continue;
      const [y0, y1, w] = SEC[k];
      const hw0 = k === 'hco' ? hwAt(0) + 0.8 : hwAt(y0), hw1 = k === 'hco' ? hw0 : hwAt(y1);   // khuôn hình thang, lớp trên nối tiếp lớp dưới
      const done = clip(st[k] || []);
      const put = (s, e, mat, d) => {
        if (e - s < 0.05) return;
        const m = this.prism(s, e, hw0 * Eh, hw1 * Eh, y0 * Ev, y1 * Ev, mat); m.userData = { k, a: s, b: e, done: d };
        this.root.add(m); this.pickables.push(m);
        if (d && L <= 1500) { const ed = new THREE.LineSegments(new THREE.EdgesGeometry(m.geometry, 35), edgeM); this.root.add(ed); }
      };
      const isSel = (s, e) => sel && sel.k === k && sel.ch >= s && sel.ch <= e;
      if (this.layers[k]) for (const [s, e] of done) put(s, e, isSel(s, e) ? this.M('#ffd400', { emissive: '#ffb000', emissiveIntensity: .4 }) : this.M(RCOL[k]), true);
      if (this.layers.none && k === 'hco') for (const [s, e] of minusSegs(clip(all), done)) put(s, e, this.M('#c9d2dc'), false);
    }
    // bóng mờ khuôn đường còn lại: từ mặt lớp cao nhất đã làm lên tới mặt đường hoàn thiện
    if (this.layers.none) {
      const keys = Object.keys(SEC).filter(k => st.items.includes(k)), segs = Object.fromEntries(keys.map(k => [k, clip(st[k] || [])]));
      const pts = new Set([a, b]); for (const k of keys) for (const [x, y] of segs[k]) { pts.add(x); pts.add(y); } for (const [x, y] of ex) { pts.add(Math.max(a, Math.min(b, x))); pts.add(Math.max(a, Math.min(b, y))); }
      const P = [...pts].sort((x, y) => x - y), runs = [];
      for (let i = 0; i < P.length - 1; i++) {
        const x = P[i], y = P[i + 1], m = (x + y) / 2; if (y - x < 0.05 || ex.some(([u, v]) => m > u && m < v)) continue;
        let top = -1; keys.forEach((k, j) => { if (segs[k].some(([u, v]) => m >= u && m <= v)) top = j; });
        const l = runs[runs.length - 1]; if (l && l.top === top && Math.abs(l.b - x) < 0.05) l.b = y; else runs.push({ a: x, b: y, top });
      }
      const gm = this.M('#9fb0c2', { transparent: true, opacity: .22, depthWrite: false }), gl = new THREE.LineBasicMaterial({ color: 0x5b6b7b, transparent: true, opacity: .45 });
      for (const r of runs) {
        if (r.top === keys.length - 1) continue;
        const y0 = (r.top < 0 ? 0 : SEC[keys[r.top]][1]) * Ev + 0.02, y1 = Y_ROAD * Ev;
        const yy = r.top < 0 ? 0 : SEC[keys[r.top]][1]; const m = this.prism(r.a, r.b, hwAt(yy) * Eh, hwAt(Y_ROAD) * Eh, y0, y1, gm); m.renderOrder = 2; this.root.add(m);
        if (L <= 1500 || r.b - r.a > L / 60) { const ed = new THREE.LineSegments(new THREE.EdgesGeometry(m.geometry, 30), gl); this.root.add(ed); }
      }
    }
    // cầu, hầm trên tuyến (không tính khối lượng đường) – thể hiện gọn: bản mặt cầu mỏng + trụ nhỏ; hầm: ống mờ
    if (this.layers.other) for (const x of this.cfg.excl || []) {
      const s = Math.max(a, x.from), e = Math.min(b, x.to); if (e - s < 0.5) continue;
      if (x.kind === 'tunnel') {
        const m = this.tube(s, e, 7 * Eh, this.M('#8d99a6', { transparent: true, opacity: .4, depthWrite: false })); m.position.y = -0.3 * Ev; this.root.add(m);
        this.root.add(this.prism(s, e, HW_TOP * Eh * 0.6, HW_TOP * Eh * 0.6, -0.3 * Ev, 0.2 * Ev, this.M('#b8a98f')));
      } else {
        this.root.add(this.prism(s, e, HW_TOP * Eh, HW_TOP * Eh, (Y_ROAD - 0.9) * Ev, (Y_ROAD + 0.1) * Ev, this.M('#8fa3b8')));
        const n = Math.max(1, Math.round((e - s) / (L > 1500 ? 300 : 33)));
        for (let i = 0; i <= n; i++) { const p = this._p(s + (e - s) * i / n), h = (Y_ROAD - 0.9) * Ev; const pr = new THREE.Mesh(new THREE.CylinderGeometry(0.9 * Eh, 0.9 * Eh, h, 12), this.M('#b3c0cd')); pr.position.set(p.x, h / 2, p.z); this.root.add(pr); }
      }
    }
    const HB = HW_TOP * Eh, structs = this.ctrOn ? (this.cfg.excl || []).map(x => x.kind === 'tunnel' ? [x.from, x.to, CTR_TUNNEL.AK, 'tunnel'] : CTR_BRIDGE[x.ref] ? [x.from, x.to, CTR_BRIDGE[x.ref], 'bridge'] : null).filter(Boolean) : [];
    if (this.layers.other) this._ctrBands({ a, b, off: HB * 1.75, w: HB * 0.32, y: 0.05, labY: 6 * Ev, labOff: HB * 3.4, structs });
    // hầm chui dân sinh, nút giao liên thông (thu gọn)
    if (this.layers.other) { const hwb = hwAt(0) * Eh; this._xstruct({ a: a - 1, b: b + 80, W: Math.max(6.5 * Eh * 0.8, 7.8 * (this.kx || 1)), Lx: hwb * 2.2, y0: (Y_ROAD - 0.5 - 5.2) * Ev, y1: (Y_ROAD - 0.5) * Ev, yg: 0, Ld: hwb * 1.2, yR: Y_ROAD * Ev, Hb: (Y_ROAD + 5) * Ev, HWr: HB * 0.7, lab: 2 * Ev, labHC: L <= 2500 }); }
    // lý trình: thước chia trên mặt đất phía trước tuyến (không đè lên mô hình); tên cầu, hầm: phía sau tuyến
    if (this.layers.labels) {
      this._ruler(a, b, HB * 3.3, L > 8000 ? 500 : L > 2500 ? 500 : L > 700 ? 100 : 50);
      let n = 0;
      for (const x of this.cfg.excl || []) { const m = (x.from + x.to) / 2; if (m >= a && m <= b) this._lab3((x.kind === 'tunnel' ? '🚇 ' : '🌉 ') + x.name.replace(/^Cầu /, '') + (this.ctrOn ? ' · ' + ctrName(x.kind === 'tunnel' ? CTR_TUNNEL.AK : CTR_BRIDGE[x.ref] || []) : ''), m, (Y_ROAD + 2) * Ev, x.kind === 'tunnel' ? '#5d4636' : '#0b3b66', -HB * (2.4 + (n++ % 2) * 0.9), 13); }
    }
    this.dirty = true; this._tick?.();
  }
  _lab3(...a) { const sp = this._lab(...a); if (sp) sp.userData.pri = 3; return sp; }
  // thước lý trình nằm trên mặt đất song song tuyến: vạch chia + chữ phẳng (nhìn rõ, không che mô hình)
  _ruler(a, b, off, step) {
    const kx = this.kx || 1, P = [], h = Math.max(1.2, Math.min(step * kx * (step >= 500 ? 0.17 : 0.11), 90)), lm = new THREE.LineBasicMaterial({ color: 0x334155 });
    const y = 0.15, p0 = this._p(a), p1 = this._p(b); P.push(p0.x, y, off, p1.x, y, off);
    const sub = step / 5;
    for (let q = Math.ceil(a / sub) * sub; q <= b + 0.01; q += sub) { const x = this._p(q).x, big = Math.abs(q / step - Math.round(q / step)) < 1e-6; P.push(x, y, off, x, y, off + h * (big ? 0.55 : 0.25)); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); this.root.add(new THREE.LineSegments(g, lm));
    const txt = (t, x, bold) => { const c = document.createElement('canvas'), k = c.getContext('2d'), fs = 64; k.font = `${bold ? 800 : 700} ${fs}px Arial`; const w = Math.ceil(k.measureText(t).width) + 16; c.width = w; c.height = fs + 16;
      k.font = `${bold ? 800 : 700} ${fs}px Arial`; k.fillStyle = bold ? '#0b3b66' : '#334155'; k.textBaseline = 'middle'; k.fillText(t, 8, c.height / 2 + 2);
      const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 8;
      const m = new THREE.Mesh(new THREE.PlaneGeometry(h * c.width / c.height, h), new THREE.MeshBasicMaterial({ map: tx, transparent: true, depthWrite: false }));
      m.rotation.x = -Math.PI / 2; m.position.set(x, y + 0.05, off + h * 1.25); m.renderOrder = 3; this.root.add(m); };
    for (let q = Math.ceil(a / step) * step; q <= b + 0.01; q += step) txt(fmtKm(q, 0), this._p(q).x, q % 1000 === 0);
  }
  fit(view = this.view || 'iso') {
    this.view = view;
    const [a, b] = this._win(), [Eh, Ev] = this._ex();
    const pts = routeSamples(a, b).map(c => this._p(c)), box = new THREE.Box3().setFromPoints(pts);
    const c = box.getCenter(new THREE.Vector3()), sz = box.getSize(new THREE.Vector3()), s = Math.max(70 * Eh, sz.x, sz.z) * 1.05;
    const mid = (a + b) / 2, t = this._p(Math.min(this.ch1, mid + 3)).sub(this._p(Math.max(this.ch0, mid - 3))).normalize(), n = new THREE.Vector3(-t.z, 0, t.x);
    let pos, tgt = c.clone().setY(2 * Ev);
    if (view === 'top') pos = new THREE.Vector3(c.x, s * 1.15, c.z + 0.01);
    else if (view === 'side') pos = c.clone().addScaledVector(n.z > 0 ? n : n.clone().negate(), s * 0.95).setY(s * 0.18);
    else if (view === 'section') { const p = this._p(a), ta = this._p(Math.min(this.ch1, a + 3)).sub(p).normalize(); pos = p.clone().addScaledVector(ta, -32 * Eh).setY(4 * Ev + 2); tgt = p.clone().addScaledVector(ta, 15 * Eh).setY(1.6 * Ev); }
    else if (!this.range || b - a > 5000) { pos = c.clone().add(new THREE.Vector3(0, s * 0.42, s * 0.8)); tgt = c.clone().setZ(c.z + 40 * Eh); }
    else { const m = n.z > 0 ? n : n.clone().negate(); pos = c.clone().addScaledVector(m, s * 0.55).add(new THREE.Vector3(0, s * 0.55, 0)).addScaledVector(t, -s * 0.25); }
    this.labels.visible = this.layers.labels && view !== 'section';
    this.camera.position.copy(pos); this.controls.target.copy(tgt);
    this.camera.near = Math.max(0.2, s / 2000); this.camera.far = s * 30; this.camera.updateProjectionMatrix();
    this.grid.clear();
    const G = Math.ceil(s * 1.6 / 10) * 10, cell = G > 4000 ? 500 : G > 800 ? 50 : 10;
    const g = new THREE.GridHelper(G, Math.max(4, Math.round(G / cell)), 0x9fb3c8, 0xd3dde8); g.position.set(c.x, -0.35 * Ev - 0.3, c.z); g.material.transparent = true; g.material.opacity = .8;
    const pl = new THREE.Mesh(new THREE.PlaneGeometry(G, G), new THREE.MeshBasicMaterial({ color: 0xf4f7fb })); pl.rotation.x = -Math.PI / 2; pl.position.set(c.x, -0.35 * Ev - 0.32, c.z);
    this.grid.add(pl, g);
    this.controls.update(); this.dirty = true; this._tick?.();
  }
  setLayer(k, v) { this.layers[k] = v; if (this.st) this.update(this.st, this.sel); }
  _pick(e) {
    const r = this.dom.getBoundingClientRect();
    this.mouse.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    this.ray.setFromCamera(this.mouse, this.camera);
    const hit = this.ray.intersectObjects(this.pickables || [], false)[0];
    if (!hit) { this.onPick?.(null); return; }
    const u = hit.object.userData, st = Math.max(0.5, (u.b - u.a) / 400); let best = u.a, bd = Infinity;
    for (let c = u.a; c <= u.b; c += st) { const p = this._p(c), d = (p.x - hit.point.x) ** 2 + (p.z - hit.point.z) ** 2; if (d < bd) { bd = d; best = c; } }
    this.onPick?.({ k: u.k, ch: best });
  }
}
