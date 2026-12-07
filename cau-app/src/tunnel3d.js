// Mô hình 3D hầm (sơ đồ minh họa theo mặt cắt ngang điển hình) – vỏ hầm theo block, lớp phòng nước,
// CTB (cấp phối đá dăm gia cố xi măng) và bê tông mặt đường theo đoạn lý trình đã thi công.
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { fmtKm } from './tunnel.js';

// mặt cắt (m): tâm vòm tại đường SI (y = 0); vòm trên R1 = 5,2; tường 2 bên R2 = 10,4; đáy kết cấu y = -2,7
// mặc định theo Hầm Cù Mông; hầm khác khai báo cfg.sec (vd. Hầm An Khê: vòm R5,6 m, tường R11,2 m, mặt đường rộng 11,25 m)
let R1 = 5.2, R2 = 10.4, YB = -2.7;
let Y_FILL = -2.62, Y_CTB0 = -2.62, Y_CTB1 = -2.44, Y_BT1 = -2.16;   // đắp trả hạt, CTB ~18 cm, BTMĐ ~28 cm (mặt đường cách SI ~2,2 m)
let ROAD_HW = 3.75, WALK_W = 0.75, WALK_H = 0.30;      // 2 làn 3,5 m + dải giữa 0,5 m; lề bộ hành 0,75 m mỗi bên
function setSection(sec = {}) {
  R1 = sec.R1 || 5.2; R2 = sec.R2 || 10.4; YB = sec.YB ?? -2.7;
  const ctb = sec.ctb || 0.18, bt = sec.bt || 0.28;
  Y_FILL = Y_CTB0 = YB + 0.08; Y_CTB1 = Y_CTB0 + ctb; Y_BT1 = Y_CTB1 + bt;
  ROAD_HW = sec.roadHW || 3.75; WALK_W = sec.walk || 0.75; WALK_H = 0.30;
}
export const TCOL = { lining: '#d62828', wp: '#0f8b8d', ctb: '#c9a227', btmd: '#3b4250', none: '#b8c1cb', shot: '#9aa6b2', shotOn: '#8e7cc3', exc: '#6e7681', walk: '#d9dee5', fill: '#b59b76' };

// đường biên trong của mặt cắt (từ chân tường phải → đỉnh → chân tường trái), lệch ra ngoài một khoảng off
function contour(off, n = 34) {
  const pts = [];
  // tường phải: tâm (-R1+... ) – cung R2 tâm (R1 - R2, 0) = (-5.2, 0)
  const cxR = R1 - R2, rr = R2 + off;
  const yb = YB, phB = Math.asin(Math.max(-1, yb / rr));
  for (let i = 0; i <= 8; i++) { const ph = phB + (0 - phB) * i / 8; pts.push([cxR + rr * Math.cos(ph), rr * Math.sin(ph)]); }
  for (let i = 1; i <= n; i++) { const th = Math.PI * i / n; pts.push([(R1 + off) * Math.cos(th), (R1 + off) * Math.sin(th)]); }
  for (let i = 1; i <= 8; i++) { const ph = 0 + (phB - 0) * i / 8; pts.push([-(cxR + rr * Math.cos(ph)), rr * Math.sin(ph)]); }
  return pts;
}
function bandShape(off0, off1) {
  const a = contour(off0), b = contour(off1).reverse();
  const s = new THREE.Shape();
  s.moveTo(a[0][0], a[0][1]); for (const p of a.slice(1)) s.lineTo(p[0], p[1]);
  for (const p of b) s.lineTo(p[0], p[1]);
  s.closePath();
  return s;
}
const halfWidthAt = y => { const cxR = R1 - R2; return cxR + Math.sqrt(R2 * R2 - y * y); };

function labelSprite(text, { size = 34, color = '#0b3b66', bg = 'rgba(255,255,255,.92)', k = 0.022, pill = false } = {}) {
  const c = document.createElement('canvas'), g = c.getContext('2d');
  if (pill) { g.font = `800 ${size}px Arial`; const w = Math.ceil(g.measureText(text).width) + size * 1.1, h = Math.round(size * 1.7); c.width = w + 8; c.height = h + 10; g.font = `800 ${size}px Arial`;
    g.shadowColor = 'rgba(0,0,0,.35)'; g.shadowBlur = 6; g.shadowOffsetY = 3; g.fillStyle = bg; g.beginPath(); g.roundRect(4, 2, w, h, h / 2); g.fill(); g.shadowColor = 'transparent';
    g.lineWidth = 3; g.strokeStyle = 'rgba(255,255,255,.9)'; g.stroke(); g.fillStyle = color; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 4 + w / 2, 2 + h / 2 + 1);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false, transparent: true })); sp.scale.set(c.width * k, c.height * k, 1); sp.renderOrder = 11; return sp; }
  g.font = `bold ${size}px Arial`; const w = Math.ceil(g.measureText(text).width) + 20;
  c.width = w; c.height = size + 16; g.font = `bold ${size}px Arial`;
  g.fillStyle = bg; g.fillRect(0, 0, w, c.height); g.fillStyle = color; g.textBaseline = 'middle'; g.fillText(text, 10, c.height / 2 + 1);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false, transparent: true }));
  sp.scale.set(w * k, c.height * k, 1); sp.renderOrder = 10;
  return sp;
}

export class TunnelViewer {
  constructor(onPick) {
    this.onPick = onPick;
    this.renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    this.renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    this.renderer.setClearColor(0xeef3f8);
    this.renderer.localClippingEnabled = true;
    this.dom = this.renderer.domElement; this.dom.className = 'viewer-canvas';
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(40, 1, 0.5, 20000);
    this.controls = new OrbitControls(this.camera, this.dom);
    this.controls.enableDamping = true; this.controls.addEventListener('change', () => this.dirty = true);
    this.scene.add(new THREE.HemisphereLight(0xffffff, 0x8899aa, 1.1));
    const dl = new THREE.DirectionalLight(0xffffff, 1.3); dl.position.set(30, 60, 40); this.scene.add(dl);
    this.root = new THREE.Group(); this.scene.add(this.root);
    this.labels = new THREE.Group(); this.scene.add(this.labels);
    this.slabels = new THREE.Group(); this.scene.add(this.slabels);
    this.flabels = new THREE.Group(); this.scene.add(this.flabels);      // nhãn gương đào      // nhãn lý trình mặt thi công (vỏ hầm, lớp phòng nước)
    this.cut = new THREE.Plane(new THREE.Vector3(-1, 0, 0), 0);           // cắt dọc: bỏ nửa phải (x > 0)
    this.cutY = new THREE.Plane(new THREE.Vector3(0, -1, 0), 0);          // dùng cùng cut → khuyết 1/4 (x > 0 và y > 0)
    this.cutOn = true; this.cutMode = 'quarter';
    this.grid = new THREE.Group(); this.scene.add(this.grid);
    this.layers = { mountain: true, exc: true, shot: true, lining: true, wp: true, ctb: true, btmd: true, none: true, other: true, labels: true };
    const M = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: .75, metalness: .02, side: THREE.DoubleSide, clippingPlanes: [this.cut], ...o });
    this.archMats = []; this.roadMats = [];
    this.mat = {
      lining: M(TCOL.lining), wp: M(TCOL.wp), ctb: M(TCOL.ctb), btmd: M(TCOL.btmd),
      lining0: M(TCOL.none, { transparent: true, opacity: .16, depthWrite: false }), wp0: M(TCOL.none, { transparent: true, opacity: .10, depthWrite: false }),
      road0: M(TCOL.none, { transparent: true, opacity: .35 }), sel: M('#ffd400', { emissive: '#ffb000', emissiveIntensity: .45 }),
      shot: M(TCOL.shot, { transparent: true, opacity: .22, depthWrite: false }), shotOn: M(TCOL.shotOn), rock: new THREE.MeshStandardMaterial({ color: '#ffffff', vertexColors: true, roughness: 1, metalness: 0, flatShading: true, transparent: true, opacity: .38, depthWrite: false }), face: new THREE.MeshStandardMaterial({ color: '#5c6269', roughness: 1, side: THREE.DoubleSide }), walk: M(TCOL.walk), fill: M(TCOL.fill, { transparent: true, opacity: .55 }),
    };
    const LM = (c, o = 1) => new THREE.LineBasicMaterial({ color: c, transparent: o < 1, opacity: o, clippingPlanes: [this.cut] });
    this.lmat = { on: LM('#7a1414'), off: LM('#8593a1', .55), wpOn: LM('#0a5c5e') };
    this.lmat.rock = new THREE.LineBasicMaterial({ color: '#41474e', transparent: true, opacity: .55 });
    const m = this.mat;
    this.archMats = [m.lining, m.wp, m.lining0, m.wp0, m.sel, m.shot, m.shotOn, ...Object.values(this.lmat)];
    this.roadMats = [m.ctb, m.btmd, m.road0, m.walk, m.fill];
    // bản sao luôn cắt dọc 1/2 – dùng cho vùng đã thi công vỏ (chế độ 'work')
    const C = mt => { const c = mt.clone(); c.clippingPlanes = [this.cut]; c.clipIntersection = false; return c; };
    this.cm = { lining: C(m.lining), wp: C(m.wp), lining0: C(m.lining0), wp0: C(m.wp0), sel: C(m.sel), shot: C(m.shot), shotOn: C(m.shotOn) };
    this.cl = { on: C(this.lmat.on), off: C(this.lmat.off), wpOn: C(this.lmat.wpOn) };
    this.workAhead = 2;                                   // khuyết thêm 2 block phía trước mặt thi công
    this.setCutMode('work');
    this.ray = new THREE.Raycaster(); this.mouse = new THREE.Vector2();
    this.bendU = { uBA: { value: 0 }, uBL: { value: 1 } }; this._bent = new WeakSet();
    let down = null;
    this.dom.addEventListener('pointerdown', e => down = [e.clientX, e.clientY]);
    this.dom.addEventListener('pointerup', e => { if (down && Math.hypot(e.clientX - down[0], e.clientY - down[1]) < 5) this._pick(e); down = null; });
    const loop = () => { requestAnimationFrame(loop); this.controls.update(); if (this.dirty && this.dom.isConnected) { this.renderer.render(this.scene, this.camera); this.dirty = false; } };
    loop();
  }
  attach(host) {
    if (this.dom.parentElement !== host) host.prepend(this.dom);
    if (!this._ro) this._ro = new ResizeObserver(() => this.resize());
    this._ro.disconnect(); this._ro.observe(host); this.resize();
  }
  resize() {
    const h = this.dom.parentElement; if (!h) return;
    const W = h.clientWidth, H = h.clientHeight; if (!W || !H) return;
    this.renderer.setSize(W, H, false); this.dom.style.width = W + 'px'; this.dom.style.height = H + 'px';
    this.camera.aspect = W / H; this.camera.updateProjectionMatrix(); this.dirty = true;
  }
  _z(ch) { return -(ch - this.ch0); }
  // khối đá chưa đào: mặt cắt theo đường đào (vòm + tường cong) khép đáy, đùn dọc hầm
  _rockShape() {
    const tMax = Math.max(0.3, ...(this.blocks || []).map(b => (b.t || 30) / 100)), pts = contour(tMax + 0.32, 40), yb = YB - 0.45, sh = new THREE.Shape();
    sh.moveTo(pts[0][0], yb); for (const p of pts) sh.lineTo(p[0], p[1]); sh.lineTo(pts[pts.length - 1][0], yb); sh.closePath();
    return sh;
  }
  // khối đá xù xì: chia nhỏ theo chiều dọc, xô lệch ngẫu nhiên (cố định theo tọa độ) các đỉnh mặt ngoài, tô sắc độ nâu khác nhau
  _rockGeo(L) {
    // khối đá phân lớp (thớ đá nằm nghiêng nhẹ), mặt ngoài gồ ghề nhẹ
    const steps = Math.max(1, Math.min(200, Math.round(L / 6)));
    const g = new THREE.ExtrudeGeometry(this._rockShape(), { depth: L, bevelEnabled: false, curveSegments: 1, steps });
    const P = g.attributes.position, yb = YB - 0.45, col = new Float32Array(P.count * 3);
    const TONES = ['#a4a9af', '#b9bdc2', '#959aa0', '#adb1b6', '#8c9197'].map(c => new THREE.Color(c));
    const h = (x, y, z) => { const v = Math.sin(x * 12.9898 + y * 78.233 + z * 37.719) * 43758.5453; return v - Math.floor(v); };
    for (let i = 0; i < P.count; i++) {
      const x = P.getX(i), y = P.getY(i), z = P.getZ(i), kx = Math.round(x * 20) / 20, ky = Math.round(y * 20) / 20, kz = Math.round(z * 20) / 20;
      if (y > yb + 0.05) { const r = Math.hypot(x, Math.max(0, y)) || 1, d = (h(kx, ky, kz) - 0.5) * 0.18; P.setXYZ(i, x + x / r * d, y + Math.max(0, y) / r * d, z); }
      const band = Math.floor((y - yb + 0.1 * x) / 1.1), c = TONES[((band % TONES.length) + TONES.length) % TONES.length];
      col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.computeVertexNormals();
    return g;
  }

  // blocks: [{code, s, e, t}] (lý trình mét), ch0/ch1
  // twin: ống hầm song song (vd. Hầm An Khê – hầm trái / hầm phải) {cfg, blocks, x, name, stFn}
  setTwin(t) { this.twin = t || null; }
  build(cfg, blocks) {
    setSection(cfg.sec);
    this.cfg = cfg;
    this.root.clear(); this.labels.clear();
    this.ch0 = cfg.ch0; this.ch1 = cfg.ch1; this.blocks = blocks; this.blockMap = new Map(blocks.map(b => [b.code, b]));
    this.rock = new THREE.Group(); this.root.add(this.rock);
    this.meshes = new Map(); this.wpMeshes = new Map();
    const geoCache = new Map();
    const geo = (key, mk) => { if (!geoCache.has(key)) geoCache.set(key, mk()); return geoCache.get(key); };
    for (const b of blocks) {
      const L = b.e - b.s, t = (b.t || 30) / 100;
      const Lg = Math.max(0.05, L - 0.06);                // khe nối giữa các block
      const gl = geo(`l${Lg.toFixed(3)}_${t}`, () => new THREE.ExtrudeGeometry(bandShape(0, t), { depth: Lg, bevelEnabled: false, curveSegments: 1 }));
      const gw = geo(`w${Lg.toFixed(3)}_${t}`, () => new THREE.ExtrudeGeometry(bandShape(t, t + 0.08), { depth: Lg, bevelEnabled: false, curveSegments: 1 }));
      const ge = geo(`e${Lg.toFixed(3)}_${t}`, () => new THREE.EdgesGeometry(gl, 25));
      const m = new THREE.Mesh(gl, this.mat.lining0); m.position.z = this._z(b.e) + 0.03; m.userData = { code: b.code, kind: 'lining' };
      const w = new THREE.Mesh(gw, this.mat.wp0); w.position.z = m.position.z; w.userData = { code: b.code, kind: 'wp' };
      const ed = new THREE.LineSegments(ge, this.lmat.off); ed.position.z = m.position.z; m.userData.edge = ed;
      const gwe = geo(`we${Lg.toFixed(3)}_${t}`, () => new THREE.EdgesGeometry(gw, 25));
      const ew = new THREE.LineSegments(gwe, this.lmat.wpOn); ew.position.z = m.position.z; w.userData.edge = ew;
      const tS = (b.t || 30) / 100 + 0.08;
      const gs = geo(`s${(L).toFixed(3)}_${tS}`, () => new THREE.ExtrudeGeometry(bandShape(tS + 0.01, tS + 0.16), { depth: L, bevelEnabled: false, curveSegments: 1 }));
      const sh = new THREE.Mesh(gs, this.mat.shot); sh.position.z = this._z(b.e); m.userData.shot = sh;
      this.root.add(m, w, ed, ew, sh); this.meshes.set(b.code, m); this.wpMeshes.set(b.code, w);
    }
    // các lớp cố định theo mặt cắt: bê tông phun, đắp trả vật liệu hạt, lề bộ hành 2 bên
    const Ltot = this.ch1 - this.ch0, tMax = Math.max(...blocks.map(b => (b.t || 30) / 100));
    this.static = new THREE.Group(); this.root.add(this.static);
    const box = (w, h, x, y, mat) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, Ltot), mat); m.position.set(x, y, this._z(this.ch0) - Ltot / 2); return m; };
    const hwF = halfWidthAt(Y_FILL) - 0.02, xw = ROAD_HW + WALK_W / 2;
    this.static.add(box(hwF * 2, Y_FILL - YB, 0, (YB + Y_FILL) / 2, this.mat.fill),
      box(WALK_W, WALK_H + (Y_BT1 - Y_CTB1), xw, Y_CTB1 + (WALK_H + Y_BT1 - Y_CTB1) / 2, this.mat.walk), box(WALK_W, WALK_H + (Y_BT1 - Y_CTB1), -xw, Y_CTB1 + (WALK_H + Y_BT1 - Y_CTB1) / 2, this.mat.walk));
    // nền đường (khung xám toàn tuyến) + đường SI
    this.road = new THREE.Group(); this.root.add(this.road);
    this._buildTwin(geo);
    this._buildMountain();
    this._hillSz = null; this.mtn = null;
    this._scale();
    this._ticks();
    this._bendAll();
    this.fit();
  }
  // ống hầm song song + các ngách ngang cứu hỏa nối 2 ống
  _buildTwin(geo) {
    this.twinG = null; const T = this.twin; if (!T) return;
    const M = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: .75, metalness: .02, side: THREE.DoubleSide, ...o });
    this.tm ||= { lining: M(TCOL.lining), lining0: M(TCOL.none, { transparent: true, opacity: .16, depthWrite: false }), wp: M(TCOL.wp), wp0: M(TCOL.none, { transparent: true, opacity: .08, depthWrite: false }),
      shotOn: M(TCOL.shotOn), shot: M(TCOL.shot, { transparent: true, opacity: .2, depthWrite: false }), ctb: M(TCOL.ctb), btmd: M(TCOL.btmd), road0: M(TCOL.none, { transparent: true, opacity: .35 }), walk: M(TCOL.walk), fill: M(TCOL.fill, { transparent: true, opacity: .55 }),
      cross: M('#c3ccd6', { transparent: true, opacity: .6 }), crossE: new THREE.LineBasicMaterial({ color: 0x5b6b7b, transparent: true, opacity: .6 }), on: new THREE.LineBasicMaterial({ color: 0x7a1414 }), off: new THREE.LineBasicMaterial({ color: 0x8593a1, transparent: true, opacity: .45 }) };
    const g = new THREE.Group(); g.position.x = T.x; this.root.add(g); this.twinG = g;
    T.meshes = new Map(); T.blockMap = new Map(T.blocks.map(b => [b.code, b]));
    for (const b of T.blocks) {
      const L = b.e - b.s, t = (b.t || 30) / 100, Lg = Math.max(0.05, L - 0.06), z = this._z(b.e) + 0.03;
      const gl = geo(`l${Lg.toFixed(3)}_${t}`, () => new THREE.ExtrudeGeometry(bandShape(0, t), { depth: Lg, bevelEnabled: false, curveSegments: 1 }));
      const gw = geo(`w${Lg.toFixed(3)}_${t}`, () => new THREE.ExtrudeGeometry(bandShape(t, t + 0.08), { depth: Lg, bevelEnabled: false, curveSegments: 1 }));
      const tS = t + 0.08, gs = geo(`s${L.toFixed(3)}_${tS}`, () => new THREE.ExtrudeGeometry(bandShape(tS + 0.01, tS + 0.16), { depth: L, bevelEnabled: false, curveSegments: 1 }));
      const ge = geo(`e${Lg.toFixed(3)}_${t}`, () => new THREE.EdgesGeometry(gl, 25));
      const m = new THREE.Mesh(gl, this.tm.lining0), w = new THREE.Mesh(gw, this.tm.wp0), sh = new THREE.Mesh(gs, this.tm.shot), ed = new THREE.LineSegments(ge, this.tm.off);
      for (const o of [m, w, ed]) o.position.z = z; sh.position.z = this._z(b.e);
      g.add(m, w, sh, ed); T.meshes.set(b.code, { m, w, sh, ed });
    }
    const Ltot = this.ch1 - this.ch0, box = (w, h, x, y, mat) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, Ltot), mat); m.position.set(x, y, this._z(this.ch0) - Ltot / 2); return m; };
    const xw = ROAD_HW + WALK_W / 2;
    T.static = new THREE.Group(); g.add(T.static);
    T.static.add(box((halfWidthAt(Y_FILL) - 0.02) * 2, Y_FILL - YB, 0, (YB + Y_FILL) / 2, this.tm.fill), box(WALK_W, WALK_H + (Y_BT1 - Y_CTB1), xw, Y_CTB1 + (WALK_H + Y_BT1 - Y_CTB1) / 2, this.tm.walk), box(WALK_W, WALK_H + (Y_BT1 - Y_CTB1), -xw, Y_CTB1 + (WALK_H + Y_BT1 - Y_CTB1) / 2, this.tm.walk));
    T.rock = new THREE.Group(); T.road = new THREE.Group(); g.add(T.rock, T.road);
    // ngách ngang: rộng ~4,4 m, cao ~4,6 m (tường thẳng + vòm), nối mặt trong 2 ống hầm
    this.crossG = new THREE.Group(); this.root.add(this.crossG);
    const hw = halfWidthAt(Y_BT1) - 0.2, xa = Math.sign(T.x) * hw, xb = T.x - Math.sign(T.x) * hw, Lx = Math.abs(xb - xa);
    const sh = new THREE.Shape(), W2 = 2.2, Hw = 2.4; sh.moveTo(-W2, 0); sh.lineTo(W2, 0); sh.lineTo(W2, Hw); sh.absarc(0, Hw, W2, 0, Math.PI, false); sh.lineTo(-W2, 0);
    const cg = new THREE.ExtrudeGeometry(sh, { depth: Lx, bevelEnabled: false, curveSegments: 10 }), ce = new THREE.EdgesGeometry(cg, 30);
    (this.cfg.cross || []).forEach((ch, i) => {
      if (ch < this.ch0 || ch > this.ch1) return;
      const m = new THREE.Mesh(cg, this.tm.cross), e = new THREE.LineSegments(ce, this.tm.crossE);
      for (const o of [m, e]) { o.rotation.y = Math.sign(T.x) > 0 ? Math.PI / 2 : -Math.PI / 2; o.position.set(xa, Y_BT1, this._z(ch)); }
      this.crossG.add(m, e);
    });
  }
  // CỬA HẦM 2 đầu (tham khảo phối cảnh cửa hầm Đèo Cả): tường đầu hầm ốp đá, vòm cửa bê tông, mái taluy
  // giật cấp có cơ (mái cơ – hiển thị bóng mờ, khung dầm), tường chắn 2 bên, đường dẫn 2 ống + dải phân cách xanh.
  // Không vẽ khối núi. Cửa hầm đặt ngoài nhóm root (không bị thu ngắn chiều dọc khi xem toàn hầm).
  _buildMountain() {
    this.mtn = this.trees = null;
    if (this.portalG) this.scene.remove(this.portalG);
    this.portalG = null; this.portalEnds = [];
    const c = this.cfg; if (!(c.twin || c.portal)) return;
    const P = new THREE.Group(); this.scene.add(P); this.portalG = P;
    const tMax = Math.max(0.3, ...(this.blocks || []).map(b => (b.t || 30) / 100));
    const xs = [0, ...(this.twin ? [this.twin.x] : [])], hwT = R1 + tMax + 0.9, yg = YB - 0.36, crown = R1 + tMax + 0.45, yH = crown + 3.2;
    const xa = Math.min(...xs) - hwT - 5, xb = Math.max(...xs) + hwT + 5, yardL = 28, roadL = 90;
    this.slopeTop = yH + 3 * 4.5; this.slopeD = 3 * 4.2 - 1.5;
    const conc = new THREE.MeshStandardMaterial({ color: '#d5d9de', roughness: .8, side: THREE.DoubleSide }),
      stone = new THREE.MeshStandardMaterial({ color: '#a39c90', roughness: 1, side: THREE.DoubleSide }),
      asph = new THREE.MeshStandardMaterial({ color: '#4b5058', roughness: .9 }), white = new THREE.MeshBasicMaterial({ color: '#ffffff' }),
      yellow = new THREE.MeshBasicMaterial({ color: '#f2c200' }), pave = new THREE.MeshStandardMaterial({ color: '#c9ced4', roughness: 1 }),
      grass = new THREE.MeshStandardMaterial({ color: '#7fae4a', roughness: 1 }), tree = new THREE.MeshStandardMaterial({ color: '#3f7a2a', roughness: .9, flatShading: true }),
      trunk = new THREE.MeshStandardMaterial({ color: '#7a5a3a' }),
      ghost = new THREE.MeshStandardMaterial({ color: '#8fb393', transparent: true, opacity: .3, depthWrite: false, side: THREE.DoubleSide, roughness: 1 }),
      lat = new THREE.LineBasicMaterial({ color: 0x4f6f58, transparent: true, opacity: .5 }), crest = new THREE.LineBasicMaterial({ color: 0x2f4a38, transparent: true, opacity: .85 });
    // mái taluy giật cấp: chiều cao mỗi cấp 4,5 m, mái 1:0,6, cơ rộng 1,5 m, 3 cấp
    const Ht = 4.5, run = 2.7, bench = 1.5, NT = 3, Pd = run + bench, Dmax = NT * Pd - bench + 0.01;
    const terr = D => { if (D <= 0) return 0; const n = Math.min(NT - 1, Math.floor(D / Pd)), r = D - n * Pd; return n * Ht + Math.min(r / run, 1) * Ht; };
    // v: khoảng cách vào trong núi tính từ mặt tường đầu (âm = phía ngoài cửa hầm)
    const toe = v => v >= 0 ? yH : yg + (yH - yg) * Math.max(0, 1 + v / yardL);
    const Dist = (x, v) => Math.hypot(Math.max(xa - x, 0, x - xb), Math.max(v, 0));
    const step = 0.6, x0 = xa - Dmax - 2, x1 = xb + Dmax + 2, v0 = -yardL, v1 = Dmax + 2;
    const axis = (a, b, keys) => { const o = []; for (let q = a; q < b; q += step) o.push(q); o.push(b, ...keys); return [...new Set(o.map(q => Math.round(q * 1000) / 1000))].sort((p, q) => p - q); };
    const XA = axis(x0, x1, [xa, xb]), VA = axis(v0, v1, [0]), NX = XA.length - 1, NV = VA.length - 1;
    const mkSlope = o => {
      const V = [], I = [], ok = [], slope = [];
      for (let i = 0; i <= NV; i++) for (let j = 0; j <= NX; j++) {
        const x = XA[j], v = VA[i], D = Math.min(Dist(x, v), Dmax), out = v < 0 && x > xa + 0.01 && x < xb - 0.01;
        ok.push(!out); const r = D - Math.min(NT - 1, Math.floor(D / Pd)) * Pd; slope.push(r < run);
        V.push(x, toe(Math.min(v, 0)) + terr(D), -o * v);
      }
      const id = (i, j) => i * (NX + 1) + j;
      for (let i = 0; i < NV; i++) for (let j = 0; j < NX; j++) { const a = id(i, j), b = id(i, j + 1), c2 = id(i + 1, j), d = id(i + 1, j + 1); if (ok[a] && ok[b] && ok[c2] && ok[d]) I.push(a, c2, b, b, c2, d); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(V, 3)); g.setIndex(I); g.computeVertexNormals();
      const grp = new THREE.Group(), m = new THREE.Mesh(g, ghost); m.renderOrder = 2; grp.add(m);
      // khung dầm trên mặt mái (mỗi 3,2 m) + đường mép cơ
      const L = [], k = 5, pt = q => [V[q * 3], V[q * 3 + 1], V[q * 3 + 2]];
      for (let i = 0; i <= NV; i++) for (let j = 0; j < NX; j++) { const a = id(i, j), b = id(i, j + 1); if (ok[a] && ok[b] && slope[a] && slope[b] && i % k === 0) L.push(...pt(a), ...pt(b)); }
      for (let i = 0; i < NV; i++) for (let j = 0; j <= NX; j++) { const a = id(i, j), b = id(i + 1, j); if (ok[a] && ok[b] && slope[a] && slope[b] && j % k === 0) L.push(...pt(a), ...pt(b)); }
      const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(L, 3)); grp.add(new THREE.LineSegments(lg, lat));
      grp.add(new THREE.LineSegments(new THREE.EdgesGeometry(g, 28), crest));
      return grp;
    };
    // tường đầu hầm ốp đá (có lỗ cửa hầm)
    const wallSh = new THREE.Shape(); wallSh.moveTo(xa, yg); wallSh.lineTo(xb, yg); wallSh.lineTo(xb, yH); wallSh.lineTo(xa, yH); wallSh.closePath();
    for (const x of xs) { const h = new THREE.Path(), cp = contour(tMax + 0.9, 30); h.moveTo(x + cp[0][0], yg + 0.01); for (const q of cp) h.lineTo(x + q[0], q[1]); h.lineTo(x + cp[cp.length - 1][0], yg + 0.01); h.closePath(); wallSh.holes.push(h); }
    const wallG = new THREE.ExtrudeGeometry(wallSh, { depth: 1.2, bevelEnabled: false, curveSegments: 1 });
    const ring = new THREE.ExtrudeGeometry(bandShape(tMax + 0.08, tMax + 1.0), { depth: 1.8, bevelEnabled: false, curveSegments: 1 });
    const capG = new THREE.BoxGeometry(xb - xa + 1, 0.6, 1.8);
    for (const [ch, o] of [[this.ch0, 1], [this.ch1, -1]]) {       // o = +1: phía ngoài cửa hầm là +z
      const E = new THREE.Group(); E.userData.ch = ch; P.add(E); this.portalEnds.push(E);
      E.add(mkSlope(o));
      const w = new THREE.Mesh(wallG, stone); w.position.z = o > 0 ? -1.2 : 0; E.add(w);
      const cap = new THREE.Mesh(capG, conc); cap.position.set((xa + xb) / 2, yH + 0.3, -o * 0.3); E.add(cap);
      for (const x of xs) { const r = new THREE.Mesh(ring, conc); r.position.set(x, 0, o > 0 ? 0 : -1.8); E.add(r); }
      // tường chắn 2 bên sân cửa hầm (cao dần về phía cửa hầm)
      for (const xw of [xa, xb]) { const sh = new THREE.Shape(); sh.moveTo(0, yg); sh.lineTo(yardL, yg); sh.lineTo(0, yH); sh.closePath();
        const g = new THREE.ExtrudeGeometry(sh, { depth: 0.8, bevelEnabled: false }); const m = new THREE.Mesh(g, conc); m.rotation.y = o > 0 ? -Math.PI / 2 : Math.PI / 2; m.position.set(xw + (xw === xa ? -0.8 : 0) + (o > 0 ? 0.8 : 0), 0, 0); E.add(m); }
      // sân cửa hầm lát + đường dẫn 2 ống + dải phân cách trồng cây
      const yard = new THREE.Mesh(new THREE.BoxGeometry(xb - xa, 0.2, yardL), pave); yard.position.set((xa + xb) / 2, yg + 0.1, o * yardL / 2); E.add(yard);
      const rw = ROAD_HW * 2 + 1.5;
      for (const x of xs) {
        const rd = new THREE.Mesh(new THREE.BoxGeometry(rw, Y_BT1 - yg, roadL), asph); rd.position.set(x, (yg + Y_BT1) / 2, o * roadL / 2); E.add(rd);
        for (const dx of [-ROAD_HW, ROAD_HW]) { const e = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.03, roadL), white); e.position.set(x + dx, Y_BT1 + 0.02, o * roadL / 2); E.add(e); }
        for (let u = 2; u < roadL - 3; u += 9) { const d = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.03, 4.5), u < yardL ? yellow : white); d.position.set(x, Y_BT1 + 0.02, o * (u + 2.25)); E.add(d); }
      }
      if (xs.length > 1) {
        const ma = Math.min(...xs) + rw / 2 + 1, mb = Math.max(...xs) - rw / 2 - 1, mw = mb - ma;
        const md = new THREE.Mesh(new THREE.BoxGeometry(mw, 0.5, roadL - 4), grass); md.position.set((ma + mb) / 2, yg + 0.25, o * (roadL / 2 + 2)); E.add(md);
        const kerb = new THREE.Mesh(new THREE.BoxGeometry(mw + 0.4, 0.45, 0.4), conc); kerb.position.set((ma + mb) / 2, yg + 0.22, o * 3.8); E.add(kerb);
        const cone = new THREE.ConeGeometry(1.4, 4.5, 7), stem = new THREE.CylinderGeometry(0.18, 0.25, 1.6, 6);
        for (let u = 8; u < roadL - 6; u += 7) for (const f of [0.28, 0.72]) {
          const x = ma + mw * f + ((u * 7) % 3 - 1) * 0.6, t = new THREE.Mesh(stem, trunk), cn = new THREE.Mesh(cone, tree);
          t.position.set(x, yg + 1.3, o * u); cn.position.set(x, yg + 4.2, o * u); E.add(t, cn);
        }
      }
    }
    this._placePortals();
  }
  _placePortals() { for (const E of this.portalEnds || []) { const z = this._z(E.userData.ch) * (this.sz || 1); E.position.set(this._bo(z), 0, z); E.rotation.y = Math.atan(this._dbo(z)); } }
  // TUYẾN CONG: uốn toàn bộ mô hình theo chiều dọc (lệch ngang dạng chữ S, 2 đầu tiếp tuyến thẳng) ngay trong shader.
  // Mặt cắt khuyết (clipping) vẫn tính theo tọa độ chưa uốn → luôn cắt đúng tim ống hầm.
  _bo(z) { const t = Math.min(1, Math.max(0, -z / this.bendU.uBL.value)); return this.bendU.uBA.value * t * t; }
  _dbo(z) { const Lz = this.bendU.uBL.value, t = Math.min(1, Math.max(0, -z / Lz)); return -this.bendU.uBA.value * 2 * t / Lz; }
  _bendMat(m) {
    if (!m || this._bent.has(m)) return; this._bent.add(m);
    const U = this.bendU, H = 'uniform float uBA; uniform float uBL;\nfloat bendOff(float z){ float t = clamp(-z / uBL, 0., 1.); return uBA * t * t; }\n';
    m.onBeforeCompile = sh => {
      Object.assign(sh.uniforms, U);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + H);
      if (m.isSpriteMaterial) sh.vertexShader = sh.vertexShader.replace('vec4 mvPosition = modelViewMatrix[ 3 ];', 'vec4 bwS = modelMatrix[ 3 ]; bwS.x += bendOff(bwS.z); vec4 mvPosition = viewMatrix * bwS;');
      else sh.vertexShader = sh.vertexShader.replace('#include <project_vertex>', `vec4 mvPosition = vec4( transformed, 1.0 );
#ifdef USE_INSTANCING
  mvPosition = instanceMatrix * mvPosition;
#endif
vec4 bwP = modelMatrix * mvPosition; bwP.x += bendOff(bwP.z);
mvPosition = modelViewMatrix * mvPosition;
gl_Position = projectionMatrix * viewMatrix * bwP;`);
    };
    m.customProgramCacheKey = () => 'bend-' + m.type; m.needsUpdate = true;
  }
  _bendAll() {
    for (const G of [this.root, this.labels, this.slabels, this.flabels]) G?.traverse(o => { if (!o.material) return; o.frustumCulled = false; (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => this._bendMat(m)); });
  }
  // KHỐI NÚI dọc theo hầm, cắt dọc theo tim ống phía sau (mặt cắt thấy lớp đất phủ + các lớp đá), 2 đầu lùi vào sau mái taluy cửa hầm.
  // Phần dưới mặt cắt để hở → thấy rõ 2 ống hầm. Bật/tắt bằng lớp "Khối núi".
  _buildHill() {
    if (this.mtn) this.root.remove(this.mtn);
    this.mtn = this.trees = null; this._hillSz = this.sz;
    const c = this.cfg; if (!c || !(c.twin || c.mountain)) return;
    const g = new THREE.Group(); this.root.add(g); this.mtn = g; g.visible = this.layers.mountain && this.view !== 'section';
    const sz = this.sz || 1, tMax = Math.max(0.3, ...(this.blocks || []).map(b => (b.t || 30) / 100)), hwT = R1 + tMax + 0.9;
    const crown = R1 + tMax + 0.45, yb = YB - 0.36, xf = this.twin ? this.twin.x : 0, xs = xf - hwT - 1.5, xb = xf - 70;
    const din = ((this.slopeD || 12) + 1) / sz, a0 = this.ch0 + din, a1 = this.ch1 - din, L = a1 - a0; if (L <= 10) return;
    const top0 = (this.slopeTop || crown + 16) - 3;
    const nz = (a, b) => Math.sin(a * 0.0713 + b * 0.391) * 0.6 + Math.sin(a * 0.0217 - b * 0.173) * 0.9 + Math.sin(a * 0.31 + b * 1.7) * 0.25;
    // dãy núi thấp, nhiều đỉnh cao thấp khác nhau; sống núi lệch về phía sau mặt cắt
    const PK = [[0.1, 9, 0.05], [0.24, 24, 0.055], [0.37, 8, 0.045], [0.5, 30, 0.065], [0.63, 13, 0.05], [0.76, 22, 0.05], [0.9, 11, 0.045]];
    const H = (ch, x) => { const t = (ch - a0) / L, u = (xf - x) / (xf - xb), pr = Math.pow(Math.max(0, Math.sin(Math.PI * t)), 0.5);
      const ridge = 0.35 + 0.65 * Math.exp(-(((u - 0.55 - 0.15 * Math.sin(t * 9)) / 0.35) ** 2));
      let pk = 0; for (const [c0, h, w] of PK) pk += h * Math.exp(-(((t - c0) / w) ** 2)) * (0.75 + 0.25 * Math.cos(u * 5 + c0 * 20));
      return top0 + pr * (2 + pk * ridge) + u * 3 + nz(ch, x) * (0.6 + 1.2 * pr); };
    const C = h => new THREE.Color(h), SOIL = C('#c98a4b'), GL = C('#4f8a3c'), GM = C('#78ad4c'), GH = C('#a9c86a'), CLIFF = C('#b3a58c'), RK = [C('#c2b296'), C('#a8957a'), C('#cdbfa6'), C('#94826b'), C('#b6a487')];
    const rockCol = (ch, y) => RK[((Math.floor((y - yb + ch * 0.006) / 3.2) % 5) + 5) % 5];
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0, flatShading: true, side: THREE.DoubleSide });
    const NZ = Math.min(220, Math.max(40, Math.round(L * sz / 4))), NX = 14, chs = Array.from({ length: NZ + 1 }, (_, i) => a0 + L * i / NZ);
    // bề mặt lưới tổng quát: P(i, k) → [x, y, ch, màu]
    const sheet = (ni, nk, P) => { const V = [], Cc = [], I = [];
      for (let i = 0; i <= ni; i++) for (let k = 0; k <= nk; k++) { const [x, y, ch, col] = P(i, k); V.push(x, y, this._z(ch)); Cc.push(col.r, col.g, col.b); if (i && k) { const a = (i - 1) * (nk + 1) + k - 1, b = i * (nk + 1) + k - 1; I.push(a, b, a + 1, a + 1, b, b + 1); } }
      const gg = new THREE.BufferGeometry(); gg.setAttribute('position', new THREE.Float32BufferAttribute(V, 3)); gg.setAttribute('color', new THREE.Float32BufferAttribute(Cc, 3)); gg.setIndex(I); gg.computeVertexNormals(); g.add(new THREE.Mesh(gg, mat)); };
    const strat = (ch, y, top) => top - y < 2.5 ? SOIL : rockCol(ch, y);
    // mặt địa hình (cỏ)
    let hMax = top0 + 1; for (const ch of chs) for (let k = 0; k <= NX; k++) hMax = Math.max(hMax, H(ch, xf + (xb - xf) * k / NX));
    sheet(NZ, NX, (i, k) => { const ch = chs[i], x = xf + (xb - xf) * k / NX, y = H(ch, x), q = Math.min(1, Math.max(0, (y - top0) / (hMax - top0) + nz(ch * 2.3, x * 1.7) * 0.08));
      const col = q < 0.5 ? GL.clone().lerp(GM, q * 2) : GM.clone().lerp(GH, (q - 0.5) * 2); if (q > 0.88) col.lerp(CLIFF, (q - 0.88) * 4); if (k === 0) col.lerp(SOIL, 0.45); return [x, y, ch, col]; });
    // mặt cắt dọc tại tim ống phía sau: từ đỉnh vòm lên mặt đất
    const K = 22;
    sheet(NZ, K, (i, k) => { const ch = chs[i], top = H(ch, xf), y = crown + (top - crown) * k / K; return [xf + 0.02, y, ch, strat(ch, y, top)]; });
    // gờ mặt cắt trên đỉnh vòm + vách đá cạnh ống
    sheet(NZ, 1, (i, k) => [k ? xs : xf, crown, chs[i], rockCol(chs[i], crown)]);
    sheet(NZ, 6, (i, k) => { const y = yb + (crown - yb) * k / 6; return [xs, y, chs[i], rockCol(chs[i], y)]; });
    // 2 mặt đầu + mặt sau
    for (const ch of [a0, a1]) sheet(NX, K, (j, k) => { const x = xf + (xb - xf) * j / NX, y0 = x > xs + 0.01 ? crown : yb, top = H(ch, x), y = y0 + (top - y0) * k / K; return [x, y, ch, strat(ch, y, top)]; });
    sheet(NZ, K, (i, k) => { const ch = chs[i], top = H(ch, xb), y = yb + (top - yb) * k / K; return [xb, y, ch, rockCol(ch, y)]; });
    // cây trên núi
    const nT = Math.min(160, Math.round(L * sz / 4)), tg = new THREE.ConeGeometry(1.8, 5, 6); tg.translate(0, 2.5, 0);
    const trees = new THREE.InstancedMesh(tg, new THREE.MeshStandardMaterial({ color: '#2f6b34', roughness: .9, flatShading: true }), nT);
    this.treePos = [];
    for (let i = 0; i < nT; i++) { const r1 = Math.abs((Math.sin(i * 12.9898) * 43758.5453) % 1), r2 = Math.abs((Math.sin(i * 78.233) * 12345.678) % 1); const ch = a0 + L * (0.03 + 0.94 * r1), x = xb + 4 + (xf - 6 - xb) * r2; this.treePos.push([x, H(ch, x) - 0.4, this._z(ch), 0.7 + (r1 * 7 % 1) * 0.7]); }
    this.trees = trees; g.add(trees); this._treeScale();
  }
  _treeScale() {
    if (!this.trees) return; const m = new THREE.Matrix4(), sz = this.sz || 1;
    this.treePos.forEach(([x, y, z, k], i) => { m.makeScale(k, k, k / sz); m.setPosition(x, y, z); this.trees.setMatrixAt(i, m); });
    this.trees.instanceMatrix.needsUpdate = true;
  }
  // đào hầm: đoạn đã đào chưa phun = vỏ đá lộ (nâu nhạt); gương đào = mặt cam + nhãn lý trình
  _excDecor(g, st, xOff = 0) {
    const items = st.items || []; if (!items.includes('exc') || !this.layers.exc) return;
    const X = this.xm ||= { exposed: new THREE.MeshStandardMaterial({ color: '#c3c7cc', roughness: 1, flatShading: true, side: THREE.DoubleSide, transparent: true, opacity: .55, depthWrite: false }), face: new THREE.MeshStandardMaterial({ color: '#8d949c', transparent: true, opacity: .35, side: THREE.DoubleSide, depthWrite: false }), ring: new THREE.LineBasicMaterial({ color: '#e65100' }) };
    const tMax = Math.max(0.3, ...(this.blocks || []).map(b => (b.t || 30) / 100)), tS = tMax + 0.08;
    const minus = (A, B) => { const out = []; for (const [s, e] of A) { let c = s; for (const [a, b] of B || []) { if (b <= c || a >= e) continue; if (a > c) out.push([c, a]); c = Math.max(c, b); } if (c < e) out.push([c, e]); } return out; };
    for (const [s, e] of items.includes('shot') ? minus(st.exc || [], st.shot) : st.exc || []) {
      const L = e - s; if (L < 0.2) continue;
      const m = new THREE.Mesh(new THREE.ExtrudeGeometry(bandShape(tS + 0.17, tS + 0.3), { depth: L, bevelEnabled: false, curveSegments: 1 }), X.exposed); m.position.z = this._z(e); g.add(m);
    }
    const sh = this._rockShape(), pts = sh.getPoints(), faces = [];
    for (const [s, e] of st.exc || []) { if (s > this.ch0 + 0.5) faces.push(s); if (e < this.ch1 - 0.5) faces.push(e); }
    for (const ch of faces) {
      const f = new THREE.Mesh(new THREE.ShapeGeometry(sh), X.face); f.position.z = this._z(ch) + 0.03; g.add(f);
      const ln = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(pts.map(p => new THREE.Vector3(p.x, p.y, 0))), X.ring); ln.position.z = f.position.z; g.add(ln);
      const sp = labelSprite('⛏ Gương đào ' + fmtKm(ch, 0), { size: 24, k: (this.lk || 0.022) * 0.6, color: '#ffffff', bg: '#e65100' }); sp.center.set(0.5, 0); sp.position.set(xOff, R1 + 1.2, this._z(ch)); this.flabels.add(sp);
    }
  }
  _updateTwin() {
    const T = this.twin; if (!T || !this.twinG) return;
    const st = T.stFn?.(); if (!st) return; T.st = st;
    const cover = (segs, b) => { const m = (b.s + b.e) / 2; return (segs || []).some(([x, y]) => m >= x && m <= y); };
    for (const [code, o] of T.meshes) {
      const d = st.lining.get(code), w = st.wp.get(code), b = T.blockMap.get(code);
      o.m.material = d ? this.tm.lining : this.tm.lining0; o.m.visible = d ? this.layers.lining : this.layers.none;
      o.ed.material = d ? this.tm.on : this.tm.off; o.ed.visible = o.m.visible;
      o.w.material = w ? this.tm.wp : this.tm.wp0; o.w.visible = w ? this.layers.wp : this.layers.none && !d;
      const on = st.items?.includes('shot') && cover(st.shot, b); o.sh.material = on ? this.tm.shotOn : this.tm.shot; o.sh.visible = on ? this.layers.shot : this.layers.none;
    }
    T.static.visible = this.layers.other; this.crossG.visible = this.layers.other;
    T.rock.clear();
    if (st.items?.includes('exc') && this.layers.exc) { let c = this.ch0; const rk = (a, b) => { const L = b - a; if (L < 0.2) return; const mm = new THREE.Mesh(this._rockGeo(L), this.mat.rock); mm.position.z = this._z(b); T.rock.add(mm); }; for (const [s, e] of st.exc || []) { if (s > c) rk(c, s); c = Math.max(c, e); } if (c < this.ch1) rk(c, this.ch1); }
    this._excDecor(T.rock, st, T.x);
    T.road.clear();
    const slab = (s, e, y0, y1, mat, hwFix) => { const L = e - s; if (L <= 0.01) return; const hw = hwFix || halfWidthAt(y1) - 0.05; const m = new THREE.Mesh(new THREE.BoxGeometry(hw * 2, y1 - y0, L), mat); m.position.set(0, (y0 + y1) / 2, this._z(s) - L / 2); T.road.add(m); };
    if (this.layers.ctb) for (const [s, e] of st.ctb) slab(s, e, Y_CTB0, Y_CTB1, this.tm.ctb);
    if (this.layers.btmd) for (const [s, e] of st.btmd) slab(s, e, Y_CTB1, Y_BT1, this.tm.btmd, ROAD_HW);
  }
  _ticks() {
    this.labels.clear();
    if (!this.layers.labels) return;
    const span = this.ch1 - this.ch0, step = 500;          // chỉ lý trình đầu, cuối hầm và các mốc 500 m
    const a = this.range ? this.range[0] : this.ch0, b = this.range ? this.range[1] : this.ch1;
    const k = 0.022 * Math.max(1, ((b - a) * (this.range ? 1 : Math.min(1, 140 / span))) / 45);
    this.lk = k;
    // lý trình chẵn: đặt dưới chân hầm (trên nền lưới), có vạch mốc
    const tickM = new THREE.LineBasicMaterial({ color: 0x5b6b7b }), yg = YB - 0.33;
    const special = [this.ch0, this.ch1];
    // mốc lý trình 500 m (+ đầu, cuối hầm): nhãn nổi dạng viên thuốc, đặt dưới chân ống hầm phía trước, có cọc mốc
    const xl = R2 * 0.55 + 4, pk = 0.0155 * Math.max(1.3, (b - a) * (this.sz || 1) / 45), post = new THREE.LineBasicMaterial({ color: 0x0b3b66 });
    const mark = (q, txt, bg) => {
      const sp = labelSprite(txt, { size: 30, k: pk, color: '#ffffff', bg, pill: true }); sp.center.set(0.5, 1.05); sp.position.set(xl, yg, this._z(q)); this.labels.add(sp);
      this.labels.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(R2 * 0.55 - 0.6, yg + 0.01, this._z(q)), new THREE.Vector3(xl, yg + 0.01, this._z(q)), new THREE.Vector3(xl, yg + 1.6, this._z(q))]), post));
    };
    for (let q = Math.ceil(a / step) * step; q <= b; q += step) {
      if (special.some(x => Math.abs(x - q) < step * 0.4)) continue;
      mark(q, 'Km' + Math.floor(q / 1000) + '+' + String(Math.round(q % 1000)).padStart(3, '0'), '#0b3b66');
    }
    if (this.showBlockNames && this.range && this.range[1] - this.range[0] <= 400) for (const bl of this.blocks) {
      if (bl.e < a || bl.s > b) continue;
      const sp = labelSprite(bl.name || bl.code, { size: 26, color: '#33475b', k: k * 0.75 }); sp.position.set(0, R1 + 0.9, this._z((bl.s + bl.e) / 2)); this.labels.add(sp);
    }
    for (const ch of [this.ch0, this.ch1]) if (ch >= a - 1 && ch <= b + 1) mark(ch, (ch === this.ch0 ? '▶ ' : '') + fmtKm(ch, 0) + (ch === this.ch1 ? ' ◀' : ''), '#c25400');
    if (this.twin) {
      const zc = this._z(a + Math.min(40, (b - a) * 0.06));
      for (const [x, n] of [[0, this.cfg.tubeName || this.cfg.name], [this.twin.x, this.twin.name]]) { const sp = labelSprite(n, { size: 30, k: k * 1.1, color: '#ffffff', bg: x === 0 ? '#0b3b66' : '#5b6b7b' }); sp.center.set(0.5, 0); sp.position.set(x, R1 + 2.2, zc); this.labels.add(sp); }
      if (this.range) (this.cfg.cross || []).forEach((ch, i) => { if (ch < a || ch > b) return; const sp = labelSprite(`Ngách ${i + 1}`, { size: 24, k: k * 0.8, color: '#33475b' }); sp.center.set(0.5, 0); sp.position.set(this.twin.x / 2, Y_BT1 + 5.4, this._z(ch)); this.labels.add(sp); });
    }
    this._bendAll();
    this.dirty = true;
  }
  _leader(g, ch, y0, y1, color) { g.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, y0, this._z(ch)), new THREE.Vector3(0, y1, this._z(ch))]), new THREE.LineBasicMaterial({ color }))); }
  // lý trình cuối của các đoạn vỏ hầm / lớp phòng nước đã thi công
  _ends(key) { const out = [], B = this.blocks || []; for (let i = 0; i < B.length; i++) if (this.st[key].get(B[i].code) && !this.st[key].get(B[i + 1]?.code) && B[i].e < this.ch1 - 0.5) out.push(B[i].e); return out; }
  // nhãn lý trình dưới chân hầm (cùng kiểu Km2+000), chữ màu theo hạng mục; row: hàng xếp chồng xuống dưới
  _footLabel(g, ch, txt, color, row) {
    const k = this.lk || 0.022, yg = YB - 0.33;
    const sp = labelSprite(txt, { size: 28, k, color, bg: 'rgba(244,247,251,.95)' });
    sp.center.set(0.5, 1.15 + row * 1.25); sp.position.set(7.4, yg, this._z(ch)); g.add(sp);
    g.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(5.4, yg + 0.01, this._z(ch)), new THREE.Vector3(7.4, yg + 0.01, this._z(ch))]), new THREE.LineBasicMaterial({ color })));
  }
  // lý trình cuối của các đoạn vỏ hầm / lớp phòng nước đã thi công (mặt thi công)
  _statusLabels() {
    this.slabels.clear();
    if (!this.layers.labels || !this.st) return;
    queueMicrotask(() => this._bendAll());
    const a = this.range ? this.range[0] : this.ch0, b = this.range ? this.range[1] : this.ch1;
    const L = this._ends('lining'), W = this._ends('wp'), gap = (b - a) * 0.05;
    const near = ch => [this.ch0, this.ch1].some(x => Math.abs(x - ch) < gap) || Math.abs(ch - Math.round(ch / 500) * 500) < gap ? 1.6 : 0;
    for (const ch of L) if (ch >= a - 1 && ch <= b + 1) this._footLabel(this.slabels, ch, fmtKm(ch, 0), '#c62828', near(ch));
    for (const ch of W) if (ch >= a - 1 && ch <= b + 1) this._footLabel(this.slabels, ch, fmtKm(ch, 0), '#0b7a7c', near(ch) + (L.some(x => Math.abs(x - ch) < gap) ? 1.25 : 0));
    this.dirty = true;
  }
  // st: { lining: Map(code→bool), wp: Map, ctb: [[s,e]...], btmd: [[s,e]...] }, sel: code
  update(st, sel) {
    this.st = st; this.sel = sel;
    const Z = this.cutMode === 'work' ? this._workZone(st) : new Set();
    this.zone = Z;
    for (const [code, m] of this.meshes) {
      const d = st.lining.get(code), z = Z.has(code), M = z ? this.cm : this.mat, Lm = z ? this.cl : this.lmat;
      m.material = code === sel ? M.sel : d ? M.lining : M.lining0;
      m.visible = d ? this.layers.lining : this.layers.none;
      const e = m.userData.edge; e.material = d ? Lm.on : Lm.off; e.visible = m.visible || (this.layers.none && !d);
      const sh = m.userData.shot; sh.material = z ? this.cm.shot : this.mat.shot; sh.visible = this.layers.other;
    }
    if (this.static) this.static.visible = this.layers.other;
    // hầm có theo dõi đào hầm / phun bê tông (vd. Hầm An Khê)
    const items = st.items || [], cover = (segs, b) => { const m = (b.s + b.e) / 2; return (segs || []).some(([x, y]) => m >= x && m <= y); };
    if (items.includes('shot')) for (const [code, m] of this.meshes) {
      const b = this.blockMap.get(code), on = cover(st.shot, b), z = Z.has(code), sh = m.userData.shot;
      sh.material = on ? (z ? this.cm.shotOn : this.mat.shotOn) : (z ? this.cm.shot : this.mat.shot); sh.visible = on ? this.layers.shot : this.layers.none;
    }
    this.rock.clear();
    if (items.includes('exc') && this.layers.exc) {
      let c = this.ch0; const rk = (a, b) => { const L = b - a; if (L < 0.2) return; const g = this._rockGeo(L); const mm = new THREE.Mesh(g, this.mat.rock); mm.position.z = this._z(b); this.rock.add(mm); 
      };
      for (const [s, e] of st.exc || []) { if (s > c) rk(c, s); c = Math.max(c, e); }
      if (c < this.ch1) rk(c, this.ch1);
    }
    this.flabels.clear(); this._excDecor(this.rock, st, 0);
    if (this.portalG) this.portalG.visible = this.layers.other && this.view !== 'section';
    if (this.mtn) this.mtn.visible = this.layers.mountain && this.view !== 'section';
    for (const [code, m] of this.wpMeshes) { const d = st.wp.get(code), z = Z.has(code); m.material = d ? (z ? this.cm.wp : this.mat.wp) : (z ? this.cm.wp0 : this.mat.wp0); m.visible = d ? this.layers.wp : this.layers.none && !st.lining.get(code); m.userData.edge.material = z ? this.cl.wpOn : this.lmat.wpOn; m.userData.edge.visible = d && m.visible; }
    // mặt đường: các đoạn đã thi công + phần còn lại màu xám
    this.road.clear();
    const slab = (s, e, y0, y1, mat, hwFix) => {
      const L = e - s; if (L <= 0.01) return;
      const hw = hwFix || halfWidthAt(y1) - 0.05;
      const g = new THREE.BoxGeometry(hw * 2, y1 - y0, L); const m = new THREE.Mesh(g, mat);
      m.position.set(0, (y0 + y1) / 2, this._z(s) - L / 2); this.road.add(m);
    };
    const gaps = segs => { const out = []; let c = this.ch0; for (const [s, e] of segs) { if (s > c) out.push([c, s]); c = Math.max(c, e); } if (c < this.ch1) out.push([c, this.ch1]); return out; };
    if (this.layers.ctb) for (const [s, e] of st.ctb) slab(s, e, Y_CTB0, Y_CTB1, this.mat.ctb);
    if (this.layers.btmd) for (const [s, e] of st.btmd) slab(s, e, Y_CTB1, Y_BT1, this.mat.btmd, ROAD_HW);
    if (this.layers.none) { for (const [s, e] of gaps(st.ctb)) slab(s, e, Y_CTB0, Y_CTB1 - 0.02, this.mat.road0); for (const [s, e] of gaps(st.btmd)) slab(s, e, Y_CTB1, Y_BT1 - 0.02, this.mat.lining0, ROAD_HW); }
    // vạch sơn mặt đường trên đoạn đã đổ BTMĐ
    if (this.layers.btmd) for (const [s, e] of st.btmd) for (const x of [-ROAD_HW + 0.15, 0, ROAD_HW - 0.15]) { const L = e - s; if (L < 0.5) continue; const m = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.01, L), this.mat.walk); m.position.set(x, Y_BT1 + 0.006, this._z(s) - L / 2); this.road.add(m); }
    this._updateTwin();
    this._bendAll();
    this.dirty = true;
  }
  setLayer(k, v) { this.layers[k] = v; if (k === 'labels') this._ticks(); if (this.st) this.update(this.st, this.sel); }
  setCut(v) { this.setCutMode(v ? (this.cutMode === 'none' ? 'quarter' : this.cutMode) : 'none'); }
  // 'none' nguyên khối | 'half' cắt dọc 1/2 | 'quarter' khuyết 1/4 (thấy các lớp bên trong)
  // 'work': chỉ khuyết 1/2 vỏ hầm ở đoạn đã thi công (+2 block phía trước), phần còn lại nguyên khối
  setCutMode(mode) {
    this.cutMode = mode; this.cutOn = mode !== 'none';
    for (const mt of this.archMats) { mt.clippingPlanes = mode === 'none' || mode === 'work' ? [] : mode === 'half' ? [this.cut] : [this.cut, this.cutY]; mt.clipIntersection = mode === 'quarter'; mt.needsUpdate = true; }
    for (const mt of this.roadMats) { mt.clippingPlanes = mode === 'half' ? [this.cut] : []; mt.needsUpdate = true; }
    if (this.st) this.update(this.st, this.sel);
    this.dirty = true;
  }
  _workZone(st) {
    const Z = new Set(), B = this.blocks;
    for (let i = 0; i < B.length; i++) if (st.lining.get(B[i].code)) {
      Z.add(B[i].code);
      if (!st.lining.get(B[i + 1]?.code)) for (let k = 1; k <= this.workAhead && B[i + k]; k++) Z.add(B[i + k].code);
    }
    return Z;
  }
  setMode(m) {
    this.mode = m; const C = this.controls;
    if (m === 'pan') { C.mouseButtons = { LEFT: THREE.MOUSE.PAN, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.ROTATE }; C.touches = { ONE: THREE.TOUCH.PAN, TWO: THREE.TOUCH.DOLLY_ROTATE }; }
    else { C.mouseButtons = { LEFT: THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.PAN }; C.touches = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN }; }
  }
  pan(dx, dy) {
    const cam = this.camera, t = this.controls.target;
    const h = 2 * cam.position.distanceTo(t) * Math.tan(cam.fov * Math.PI / 360);
    const right = new THREE.Vector3().setFromMatrixColumn(cam.matrix, 0), up = new THREE.Vector3().setFromMatrixColumn(cam.matrix, 1);
    const off = right.multiplyScalar(dx * h * cam.aspect * 0.2).add(up.multiplyScalar(dy * h * 0.2));
    cam.position.add(off); t.add(off); this.controls.update(); this.dirty = true;
  }
  // nền lưới theo khung đang xem (ô 5 m khi xem đoạn, ô ~10 m quy đổi khi xem toàn hầm)
  _grid(a, b, sz) {
    this.grid.clear();
    const L = (b - a) * sz + 40, W = Math.max(60, Math.min(400, L * 0.5)) + Math.abs(this.twin?.x || 0) + (this.range ? 0 : this.bendU.uBA.value), zc = this._z((a + b) / 2) * sz, xc = (this.twin?.x || 0) / 2;
    const cell = this.range ? (L > 300 ? 10 : 5) : 5;
    const n = Math.max(4, Math.round(Math.max(L, W) / cell));
    const g = new THREE.GridHelper(n * cell, n, 0x9fb3c8, 0xd3dde8); g.position.set(xc, YB - 0.35, zc);
    g.material.transparent = true; g.material.opacity = 0.85;
    const plane = new THREE.Mesh(new THREE.PlaneGeometry(n * cell, n * cell), new THREE.MeshBasicMaterial({ color: 0xf4f7fb }));
    plane.rotation.x = -Math.PI / 2; plane.position.set(xc, YB - 0.37, zc);
    this.grid.add(plane, g);
  }
  // khung xem: toàn hầm hoặc đoạn [a,b]
  setRange(a, b) { this.range = a == null ? null : [Math.max(this.ch0, a), Math.min(this.ch1, b)]; this._scale(); this._ticks(); this.fit(); }
  // xem toàn hầm: thu ngắn chiều dọc để thấy rõ màu tiến độ (sơ đồ)
  _scale() { const L = this.ch1 - this.ch0; this.sz = this.range ? 1 : Math.min(1, (this.twin ? 520 : 140) / L); this.root.scale.z = this.labels.scale.z = this.slabels.scale.z = this.flabels.scale.z = this.sz; this._treeScale();
    const cv = this.cfg && (this.cfg.twin || this.cfg.curve); this.bendU.uBL.value = Math.max(1, L * this.sz); this.bendU.uBA.value = cv ? (this.cfg.curveA ?? 42) : 0;
    if (this._hillSz !== this.sz) this._buildHill();
    this._placePortals?.(); this._bendAll?.(); this.dirty = true; }
  fit(view = this.view || 'iso') {
    this.view = view;
    this.labels.visible = this.slabels.visible = this.flabels.visible = this.layers.labels && view !== 'section' && view !== 'portal' && view !== 'gate';
    const a = this.range ? this.range[0] : this.ch0, b = this.range ? this.range[1] : this.ch1;
    const sz = this.sz || 1, L = (b - a) * sz, zc = this._z((a + b) / 2) * sz;
    this._grid(a, b, sz);
    const tw = Math.abs(this.twin?.x || 0), xc = (this.twin?.x || 0) / 2;
    const d = Math.max(30 + tw, L * (this.range ? 1.05 : this.twin ? 1.12 : 1.0));
    const tgt = new THREE.Vector3(xc, -0.5, zc);
    let pos;
    if (view === 'side') pos = new THREE.Vector3(xc + d * 1.05, 3, zc);
    else if (view === 'top') pos = new THREE.Vector3(xc + 0.01, d * 1.15, zc);
    else if (view === 'gate' && this.portalEnds?.length) { const zf = this._z(this.ch0) * sz; pos = new THREE.Vector3(xc + 34, 52, zf + 118); tgt.set(xc, 9, zf - 18); }
    else if (view === 'portal') { pos = new THREE.Vector3(2.5, 1.5, this._z(a) * sz + 22); tgt.set(0, -0.5, this._z(a) * sz - 25); }
    else if (view === 'section') { pos = new THREE.Vector3(xc, 0.6, this._z(a) * sz + 17 + tw * 1.6); tgt.set(xc, 0.2, this._z(a) * sz - 10); }
    else { if (!this.range) tgt.z = zc + L * 0.08; pos = new THREE.Vector3(xc + d * 0.7, d * 0.42, tgt.z + d * 0.56); }
    const bo = this._bo(tgt.z); pos.x += bo; tgt.x += bo; this.grid.position.x = this._bo(zc);
    this.camera.position.copy(pos); this.controls.target.copy(tgt);
    if (this.portalG) this.portalG.visible = this.layers.other && view !== 'section';
    if (this.mtn) this.mtn.visible = this.layers.mountain && view !== 'section';
    this.camera.near = Math.max(0.2, d / 400); this.camera.far = Math.max(5000, d * 20); this.camera.updateProjectionMatrix();
    this.controls.update(); this.dirty = true;
  }
  focusBlock(code, win = 80) { const b = this.blocks.find(x => x.code === code); if (!b) return; const m = (b.s + b.e) / 2; this.setRange(m - win / 2, m + win / 2); }
  zoomBy(f) { const t = this.controls.target, p = this.camera.position; p.sub(t).multiplyScalar(f).add(t); this.controls.update(); this.dirty = true; }
  _pick(e) {
    const r = this.dom.getBoundingClientRect();
    this.mouse.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    this.ray.setFromCamera(this.mouse, this.camera);
    const objs = [...this.meshes.values(), ...this.wpMeshes.values()].filter(m => m.visible);
    let hits = [];
    if (!this.bendU.uBA.value) hits = this.ray.intersectObjects(objs, false);
    else { const o = this.ray.ray.origin.clone(), dir = this.ray.ray.direction.clone(), far = this.camera.far, n = 400, stp = Math.min(far, 4 * this.camera.position.distanceTo(this.controls.target)) / n;
      for (let i = 0; i < n && !hits.length; i++) { const A = o.clone().addScaledVector(dir, i * stp), B = o.clone().addScaledVector(dir, (i + 1) * stp); A.x -= this._bo(A.z); B.x -= this._bo(B.z); const dd = B.clone().sub(A), len = dd.length(); this.ray.set(A, dd.normalize()); this.ray.far = len; hits = this.ray.intersectObjects(objs, false); }
      this.ray.far = Infinity; }
    const hit = hits
      .find(h => this.cutMode === 'none' || (this.cutMode === 'work' ? (!this.zone?.has(h.object.userData.code) || h.point.x <= 0.01) : this.cutMode === 'half' ? h.point.x <= 0.01 : !(h.point.x > 0.01 && h.point.y > 0.01)));
    this.onPick?.(hit ? hit.object.userData.code : null);
  }
  snapshot() { this.renderer.render(this.scene, this.camera); return this.dom.toDataURL('image/png'); }
}
