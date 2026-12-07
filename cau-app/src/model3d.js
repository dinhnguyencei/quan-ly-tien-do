// Mô hình 3D sơ đồ cầu (Three.js) – trực quan hóa tiến độ, không thay thế BIM
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
const mergeGeoms = (arr) => { const n = arr.map(g => g.index ? g.toNonIndexed() : g); n.forEach(g => { for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k); }); return mergeGeometries(n, false); };

export const LAYERS = [
  ['pile', 'Cọc khoan nhồi'], ['cap', 'Bệ'], ['body', 'Thân mố, trụ (3 đốt)'], ['capbeam', 'Xà mũ'],
  ['girder', 'Dầm đã lắp'], ['deck', 'Bản mặt cầu'], ['yard', 'Bãi đúc dầm'],
  ['checks', 'Đánh dấu siêu âm / PDA / khoan mùn'], ['labels', 'Nhãn mố, trụ, nhịp'], ['pileLabels', 'Nhãn tên cọc'], ['grid', 'Lưới nền'],
];

export class BridgeViewer {
  constructor(onPick) {
    this.onPick = onPick;
    this.renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    this.renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    this.renderer.setClearColor(0xe8eff6);
    this.renderer.shadowMap.enabled = true; this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.dom = this.renderer.domElement;
    this.dom.className = 'viewer-canvas';
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(40, 1, 0.5, 6000);
    this.controls = new OrbitControls(this.camera, this.dom);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.12;
    this.controls.screenSpacePanning = true;
    this.controls.zoomToCursor = true;
    this.controls.panSpeed = 1.2;
    this.dom.tabIndex = 0;
    this.controls.listenToKeyEvents(this.dom);
    this.controls.keyPanSpeed = 25;
    this.setMode('rotate');
    this.controls.addEventListener('change', () => (this.dirty = true));
    this.scene.add(new THREE.HemisphereLight(0xf4f8ff, 0x8d8270, 1.45));
    const fill = new THREE.DirectionalLight(0xffffff, 0.7); fill.position.set(300, 150, -250); this.scene.add(fill);
    const dl = new THREE.DirectionalLight(0xfff6e8, 2.0); dl.position.set(-200, 400, 300); this.scene.add(dl, dl.target); this.sun = dl;
    dl.castShadow = true; dl.shadow.mapSize.set(2048, 2048); dl.shadow.bias = -0.0004; dl.shadow.normalBias = 0.04;
    this.root = new THREE.Group(); this.scene.add(this.root);
    this.layerVis = Object.fromEntries(LAYERS.map(([k]) => [k, k !== 'pileLabels']));
    this.objects = new Map();
    this.mats = {}; this.ghost = {};
    this.edgeMat = new THREE.LineBasicMaterial({ color: 0x24313d, transparent: true, opacity: 0.2 });
    this.focusCodes = null; this.isolate = false; this.dirty = true;
    this._initPick();
    const loop = () => {
      requestAnimationFrame(loop);
      if (!this.dom.isConnected || !this.dom.clientWidth) return;
      const moved = this.controls.update();
      if (moved || this.dirty) { this.renderer.render(this.scene, this.camera); this.dirty = false; }
    };
    loop();
  }

  setColors(colors) {
    for (const k of ['done', 'none', 'cast', 'tested']) {
      const c = new THREE.Color(colors[k] || '#2fa84f');
      if (!this.mats[k]) {
        this.mats[k] = new THREE.MeshStandardMaterial({ color: c, roughness: 0.72, metalness: 0.04 });
        this.ghost[k] = new THREE.MeshStandardMaterial({ color: c, transparent: true, opacity: 0.1, depthWrite: false });
      } else { this.mats[k].color.copy(c); this.ghost[k].color.copy(c); }
    }
    // bóng mờ: dầm đã lắp – vị trí cũ tại bãi đúc
    if (!this.yardGhost) this.yardGhost = new THREE.MeshStandardMaterial({ transparent: true, opacity: 0.16, depthWrite: false, roughness: 1 });
    this.yardGhost.color.set(colors.cast);
    this.dirty = true;
  }

  attach(host) {
    if (this.dom.parentElement !== host) host.prepend(this.dom);
    if (!this._ro) this._ro = new ResizeObserver(() => this.resize());
    this._ro.disconnect(); this._ro.observe(host);
    this.resize();
  }
  resize() {
    const host = this.dom.parentElement; if (!host) return;
    const w = host.clientWidth, h = host.clientHeight;
    if (!w || !h) return;
    this.renderer.setSize(w, h, false);
    this.dom.style.width = w + 'px'; this.dom.style.height = h + 'px';
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
    this.dirty = true;
  }

  // ---- hình học
  _girderGeom(len, h, sc, type) {
    this._gc = this._gc || new Map();
    const key = [len.toFixed(2), h, sc.toFixed(2), type].join('_');
    if (this._gc.has(key)) return this._gc.get(key);
    let g;
    if (type === 'superT') {
      // dầm Super T (minh họa): cánh trên rộng, 2 sườn xiên, bầu dưới hẹp, lòng rỗng hình thang
      const w = Math.max(1.2, sc * 0.98), tf = 0.13, bw = w * 0.42, tw = w * 0.7, bt = 0.2, t = 0.12;
      const s = new THREE.Shape();
      s.moveTo(-bw / 2, 0); s.lineTo(bw / 2, 0); s.lineTo(tw / 2, h - tf); s.lineTo(w / 2, h - tf); s.lineTo(w / 2, h); s.lineTo(-w / 2, h); s.lineTo(-w / 2, h - tf); s.lineTo(-tw / 2, h - tf); s.closePath();
      const k = (h - tf - 0.05 - bt) / (h - tf), hole = new THREE.Path();
      hole.moveTo(-bw / 2 + t, bt); hole.lineTo(bw / 2 - t, bt); hole.lineTo(bw / 2 - t + (tw - bw) / 2 * k, h - tf - 0.05); hole.lineTo(-bw / 2 + t - (tw - bw) / 2 * k, h - tf - 0.05); hole.closePath(); s.holes.push(hole);
      g = new THREE.ExtrudeGeometry(s, { depth: len, bevelEnabled: false });
      g.translate(0, -h / 2, -len / 2);
    } else if (type === 'box' || type === 'slab') {
      // dầm hộp / dầm bản rỗng (minh họa): tiết diện chữ nhật vát góc
      const w = type === 'box' ? Math.max(1, sc * 0.98) : Math.max(0.5, sc * 0.95), hh = type === 'box' ? h : Math.min(h, 0.85), ch = Math.min(0.25, w * 0.12);
      const s = new THREE.Shape();
      s.moveTo(-w / 2 + ch, 0); s.lineTo(w / 2 - ch, 0); s.lineTo(w / 2, ch); s.lineTo(w / 2, hh); s.lineTo(-w / 2, hh); s.lineTo(-w / 2, ch); s.closePath();
      if (type === 'box') { const hole = new THREE.Path(); const t = 0.25; hole.moveTo(-w / 2 + t, t); hole.lineTo(w / 2 - t, t); hole.lineTo(w / 2 - t, hh - t); hole.lineTo(-w / 2 + t, hh - t); hole.closePath(); s.holes.push(hole); }
      g = new THREE.ExtrudeGeometry(s, { depth: len, bevelEnabled: false });
      g.translate(0, -hh / 2, -len / 2);
    } else {
      // dầm I (minh họa): bầu dưới, sườn, cánh trên vát, đầu dầm mở rộng sườn
      const sec = (w) => {
        const s = new THREE.Shape();
        const bf = 0.65 * sc, bt = 0.2, bch = 0.15, tf = 1.1 * sc, tt = 0.13, tch = 0.12, ch = 0.03;
        const pts = [[-bf / 2 + ch, 0], [bf / 2 - ch, 0], [bf / 2, ch], [bf / 2, bt], [w / 2, bt + bch], [w / 2, h - tt - tch], [tf / 2 - 0.1 * sc, h - tt - 0.03], [tf / 2, h - tt],
          [tf / 2, h], [-tf / 2, h], [-tf / 2, h - tt], [-tf / 2 + 0.1 * sc, h - tt - 0.03], [-w / 2, h - tt - tch], [-w / 2, bt + bch], [-bf / 2, bt], [-bf / 2, ch]];
        s.moveTo(...pts[0]); for (const p of pts.slice(1)) s.lineTo(...p); s.closePath();
        return s;
      };
      const endL = Math.min(1.2, len * 0.04);
      const mid = new THREE.ExtrudeGeometry(sec(0.2 * Math.max(0.7, sc)), { depth: len - 2 * endL, bevelEnabled: false }); mid.translate(0, 0, endL);
      const e1 = new THREE.ExtrudeGeometry(sec(0.65 * sc), { depth: endL, bevelEnabled: false });
      const e2 = e1.clone(); e2.translate(0, 0, len - endL);
      g = mergeGeoms([mid, e1, e2]);
      g.translate(0, -h / 2, -len / 2);
    }
    g.rotateY(Math.PI / 2); g.computeVertexNormals();
    this._gc.set(key, g);
    return g;
  }
  // nền đường đắp đầu cầu + mặt đường dẫn, taluy 1:1,5 (minh họa, không tính tiến độ)
  _env(model, G, gY) {
    if (!model.ends || !isFinite(gY)) return;
    const env = new THREE.Group(); env.userData.type = 'env'; this.root.add(env); this.env = env;
    const W = (model.totalW || 12) + 1, yT = (model.roadY || G.topLevel + G.girderH + 0.5), Hh = Math.max(0.5, yT - gY), Lr = 45;
    const earth = new THREE.MeshStandardMaterial({ color: 0xb9a57f, roughness: 1, transparent: true, opacity: 0.32, depthWrite: false }),
      asph = new THREE.MeshStandardMaterial({ color: 0x5b6169, roughness: 0.9 }), line = new THREE.MeshBasicMaterial({ color: 0xffffff });
    for (const [x0, dir] of model.ends) {
      const xa = x0 + dir * 1.2, sh = new THREE.Shape(), b = W / 2 + Hh * 1.5;
      sh.moveTo(-b, gY); sh.lineTo(b, gY); sh.lineTo(W / 2, yT - 0.25); sh.lineTo(-W / 2, yT - 0.25); sh.closePath();
      const g = new THREE.ExtrudeGeometry(sh, { depth: Lr, bevelEnabled: false }); g.translate(0, 0, dir < 0 ? -Lr : 0);
      const m = new THREE.Mesh(g, earth); m.rotation.y = Math.PI / 2; m.position.x = xa; m.raycast = () => {}; m.renderOrder = 1; env.add(m);
      const rd = new THREE.Mesh(new THREE.BoxGeometry(Lr, 0.25, W - 1), asph); rd.position.set(xa + dir * Lr / 2, yT - 0.12, 0); rd.receiveShadow = true; rd.raycast = () => {}; env.add(rd);
      for (const sg of [-1, 0, 1]) for (let u = sg ? 0 : 1; u < Lr - 1; u += sg ? Lr : 6) { const ln = new THREE.Mesh(new THREE.BoxGeometry(sg ? Lr : 3, 0.02, 0.15), line); ln.position.set(xa + dir * (u + (sg ? Lr : 3) / 2), yT + 0.02, sg * (W / 2 - 1)); ln.raycast = () => {}; env.add(ln); }
    }
  }
  _edges(geo) {
    this._ec = this._ec || new Map();
    if (!this._ec.has(geo)) this._ec.set(geo, new THREE.EdgesGeometry(geo, 28));
    const l = new THREE.LineSegments(this._ec.get(geo), this.edgeMat);
    l.userData.isEdge = true; l.raycast = () => {};
    return l;
  }
  _sprite(text, h, fg, bg) {
    const c = document.createElement('canvas'), ctx = c.getContext('2d');
    const fs = 48; ctx.font = `bold ${fs}px system-ui, Arial`;
    const w = Math.ceil(ctx.measureText(text).width) + 28;
    c.width = w; c.height = fs + 22;
    ctx.font = `bold ${fs}px system-ui, Arial`;
    ctx.fillStyle = bg; ctx.beginPath(); ctx.roundRect ? ctx.roundRect(0, 0, w, c.height, 14) : ctx.rect(0, 0, w, c.height); ctx.fill();
    ctx.fillStyle = fg; ctx.textBaseline = 'middle'; ctx.textAlign = 'center'; ctx.fillText(text, w / 2, c.height / 2 + 2);
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true }));
    sp.scale.set(h * w / c.height, h, 1); sp.renderOrder = 10; sp.userData.isLabel = true;
    return sp;
  }

  // model = { comps, labels, totalW, yardZ0, yardDepth, length }, G = thông số chung
  build(model, G) {
    this.root.traverse(o => { if (o.material && o.material.map) { o.material.map.dispose(); o.material.dispose(); } if (o.geometry && !o.userData.sharedGeom) o.geometry.dispose(); });
    this.root.clear(); this.objects.clear(); this._gc = new Map(); this._ec = new Map();
    this.focusCodes = null; this.focusLoc = null; this.select(null);
    this.labelGroup = new THREE.Group(); this.pileLabelGroup = new THREE.Group();
    this.root.add(this.labelGroup, this.pileLabelGroup);
    const boxGeo = new THREE.BoxGeometry(1, 1, 1);
    const cylCache = new Map();
    const mk = (geo, type, code, edges = true) => {
      const m = new THREE.Mesh(geo, this.mats.none);
      m.castShadow = type !== 'pile'; m.receiveShadow = true;
      m.userData = { code, type, sharedGeom: true };
      if (edges) m.add(this._edges(geo));
      return m;
    };
    let minY = Infinity;
    this.yardSlots = new Map(); this.pileInfo = new Map();
    this.checkGroup = new THREE.Group(); this.root.add(this.checkGroup);
    for (const c of model.comps) {
      let obj;
      if (c.type === 'pile') {
        const [x, y, z, d, L] = c.cyl;
        const key = d + '_' + L;
        if (!cylCache.has(key)) cylCache.set(key, new THREE.CylinderGeometry(d / 2, d / 2, Math.max(0.1, L), 24));
        obj = mk(cylCache.get(key), c.type, c.code, false); obj.position.set(x, y, z);
        this.pileInfo.set(c.code, { x, top: y + L / 2, z, d });
        minY = Math.min(minY, y - L / 2);
        const lbl = this._sprite(c.code, 0.9, '#0b3b66', 'rgba(255,255,255,.88)');
        lbl.position.set(x, y - L / 2 - 0.9, z); lbl.userData.loc = c.loc; this.pileLabelGroup.add(lbl);
      } else if (c.type === 'girder') {
        const [x, y, z, len, h, sc, kind] = c.girder;
        obj = mk(this._girderGeom(len, h, sc, kind), c.type, c.code); obj.position.set(x, y, z);
        this.yardSlots.set(c.code, { ...c.yard, h, sc, kind });
      } else {
        obj = new THREE.Group(); obj.userData = { code: c.code, type: c.type };
        for (const b of c.boxes || []) { const m = mk(boxGeo, c.type, c.code); m.position.set(b[0], b[1], b[2]); m.scale.set(b[3], b[4], b[5]); obj.add(m); }
        for (const P of c.prisms || []) {        // khối lăng trụ (xà mũ đầu búa): mặt cắt ngang (z, y) đùn theo dọc cầu
          const sh = new THREE.Shape(); P.pts.forEach(([z, y], i) => i ? sh.lineTo(-z, y) : sh.moveTo(-z, y)); sh.closePath();
          const g = new THREE.ExtrudeGeometry(sh, { depth: P.t, bevelEnabled: false }); g.translate(0, 0, -P.t / 2);
          const m = mk(g, c.type, c.code); m.userData.sharedGeom = false; m.rotation.y = Math.PI / 2; m.position.x = P.x; obj.add(m);
        }
        for (const [x, y, z, d, h] of c.cols || []) {        // cột tròn (thân trụ)
          const key = 'col' + d + '_' + h; if (!cylCache.has(key)) cylCache.set(key, new THREE.CylinderGeometry(d / 2, d / 2, h, 40));
          const m = mk(cylCache.get(key), c.type, c.code, false); m.position.set(x, y, z); obj.add(m);
          const ring = new THREE.LineSegments(new THREE.EdgesGeometry(cylCache.get(key), 60), this.edgeMat); ring.userData.isEdge = true; ring.raycast = () => {}; m.add(ring);
        }
      }
      obj.userData.loc = c.loc;
      this.objects.set(c.code, obj);
      this.root.add(obj);
    }
    // nhãn
    const top = G.topLevel + G.girderH + 4;
    for (const l of model.labels) {
      const sp = l.kind === 'span' ? this._sprite(l.text, 2.4, '#0b3b66', 'rgba(255,255,255,.9)') : this._sprite(l.text, 2.6, '#ffffff', l.kind === 'ab' ? '#0b3b66' : '#1f6fd1');
      sp.position.set(l.x, l.kind === 'span' ? top : top + 3, l.z); this.labelGroup.add(sp);
    }
    const L = model.length || 100;
    const span = Math.max(L, 80) + 120;
    this.grid = new THREE.GridHelper(Math.ceil(span / 10) * 10, Math.ceil(span / 10), 0xb8c6d4, 0xd5dee8);
    this.grid.position.set(L / 2, isFinite(minY) ? minY - 1 : 0, 0);
    this.root.add(this.grid);
    // mặt đất tự nhiên (trong mờ) ở cao độ đỉnh bệ – thấy rõ cọc bên dưới
    const tops = [...this.pileInfo.values()].map(p => p.top).sort((a, b) => a - b), gY = tops.length ? tops[Math.floor(tops.length / 2)] + G.pileCapH : 0;
    const gnd = new THREE.Mesh(new THREE.PlaneGeometry(Math.ceil(span / 10) * 10, Math.max(60, (model.totalW || 12) + 70)), new THREE.MeshStandardMaterial({ color: 0xc9b896, transparent: true, opacity: 0.22, depthWrite: false, roughness: 1, side: THREE.DoubleSide }));
    gnd.rotation.x = -Math.PI / 2; gnd.position.set(L / 2, gY + 0.01, 0); gnd.renderOrder = 1; gnd.raycast = () => {}; this.root.add(gnd); this.ground = gnd;
    const sc = new THREE.Mesh(gnd.geometry, new THREE.ShadowMaterial({ opacity: 0.22, depthWrite: false })); sc.rotation.x = -Math.PI / 2; sc.position.set(L / 2, gY + 0.03, 0); sc.receiveShadow = true; sc.raycast = () => {}; sc.renderOrder = 2; this.root.add(sc);
    const sun = this.sun, R = Math.max(span, 60) * 0.6; sun.position.set(L / 2 - 120, gY + 260, 160); sun.target.position.set(L / 2, gY, 0);
    Object.assign(sun.shadow.camera, { left: -R, right: R, top: R, bottom: -R, near: 10, far: 900 }); sun.shadow.camera.updateProjectionMatrix();
    const gl = new THREE.LineSegments(new THREE.EdgesGeometry(gnd.geometry), new THREE.LineBasicMaterial({ color: 0x9c8a66, transparent: true, opacity: 0.5 })); gl.rotation.x = -Math.PI / 2; gl.position.copy(gnd.position); gl.raycast = () => {}; this.root.add(gl);
    // BÃI ĐÚC DẦM: mỗi nhịp 1 ô bãi đặt đối diện nhịp đó, các vị trí dầm xếp theo phương ngang cầu
    this.yardY = isFinite(gY) ? gY + 0.05 : G.topLevel - G.capBeamH - 9;
    this.yard = new THREE.Group(); this.yard.userData.type = 'yard';
    const padMat = new THREE.MeshStandardMaterial({ color: 0xdccfb2, roughness: 1 });
    const slotMat = new THREE.MeshStandardMaterial({ color: 0xc4b48f, roughness: 1 });
    const bays = new Map();
    for (const [code, sl] of this.yardSlots) {
      const loc = code.split('-')[0];
      const b = bays.get(loc) || { x: sl.x, len: sl.len, zmin: sl.z, zmax: sl.z };
      b.zmin = Math.min(b.zmin, sl.z); b.zmax = Math.max(b.zmax, sl.z); bays.set(loc, b);
      const mark = new THREE.Mesh(new THREE.BoxGeometry(sl.len, 0.04, Math.min(0.8, sl.sc + 0.2)), slotMat);
      mark.position.set(sl.x, this.yardY + 0.02, sl.z); this.yard.add(mark);
      for (const sx of [-1, 1]) { const k = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.25, Math.max(1, sl.sc + 0.3)), slotMat); k.position.set(sl.x + sx * (sl.len / 2 - 1), this.yardY + 0.125, sl.z); this.yard.add(k); }
    }
    for (const [loc, b] of bays) {
      const pad = new THREE.Mesh(new THREE.BoxGeometry(b.len + 1.2, 0.3, b.zmax - b.zmin + 6), padMat);
      pad.position.set(b.x, this.yardY - 0.15, (b.zmin + b.zmax) / 2); pad.userData.isPad = true; this.yard.add(pad);
      const lb = this._sprite('Bãi ' + loc, 2.2, '#4a3300', 'rgba(255,236,196,.95)');
      lb.position.set(b.x, this.yardY + 6, b.zmin - 3); this.yard.add(lb);
    }
    this.yardItems = new THREE.Group(); this.yard.add(this.yardItems);
    this.root.add(this.yard);
    this.applyVisibility();
    this.view('iso', true);
    this.dirty = true;
  }

  // st: Map mã → done|none|cast ; yardCast = dầm đúc chưa lắp ; yardDone = dầm đã lắp (bóng mờ tại bãi)
  updateStatus(st, yardCast = [], yardDone = []) {
    this.compStatus = st;
    this._applyMaterials();
    this.setYard(yardCast, yardDone);
    this.applyVisibility();
  }
  setYard(cast, done) {
    if (!this.yardItems) return;
    for (const o of [...this.yardItems.children]) if (o.material?.map) { o.material.map.dispose(); o.material.dispose(); }
    this.yardItems.clear();
    const put = (code, ghost) => {
      const sl = this.yardSlots.get(code); if (!sl) return;
      const geo = this._girderGeom(sl.len, sl.h, sl.sc, sl.kind);
      const m = new THREE.Mesh(geo, ghost ? this.yardGhost : this.mats.cast);
      m.position.set(sl.x, this.yardY + 0.25 + sl.h / 2, sl.z);
      m.userData = { code, type: 'yard', sharedGeom: true, yard: true, ghost };
      if (!ghost) m.add(this._edges(geo));
      this.yardItems.add(m);
      const lb = this._sprite(sl.label + (ghost ? ' ✓ đã lắp' : ''), 0.9, ghost ? '#6b7785' : '#4a3300', ghost ? 'rgba(255,255,255,.7)' : 'rgba(255,255,255,.92)');
      lb.position.set(sl.x - sl.len / 2 + (ghost ? 3.2 : 1.8), this.yardY + sl.h + 0.9, sl.z);
      this.yardItems.add(lb);
    };
    for (const c of done) put(c, true);
    for (const c of cast) put(c, false);
    this.dirty = true;
  }
  _applyMaterials() {
    if (!this.compStatus) return;
    for (const [code, obj] of this.objects) {
      const st = this.compStatus.get(code) || 'none';
      const ghost = this.focusCodes && this.isolate && !this.focusCodes.has(code);
      const k = st === 'done' ? (this.tested?.has(code) ? 'tested' : 'done') : 'none';
      const mat = ghost ? this.ghost[k] : this.mats[k];
      obj.traverse(o => { if (o.isMesh) o.material = mat; if (o.userData.isEdge) o.visible = !ghost; });
      obj.userData.ghost = ghost;
    }
    this.dirty = true;
  }
  // vòng màu dưới đầu cọc: xanh = siêu âm, tím = PDA, xanh ngọc = khoan mùn (xếp từ trên xuống)
  setChecks(map) {
    if (!this.checkGroup) return;
    this.checkGroup.clear();
    // cọc đã thí nghiệm (siêu âm / PDA / khoan mùn) → đổi màu cả thân cọc
    this.tested = new Set(Object.entries(map).filter(([, ck]) => ck.sa || ck.pda || ck.km).map(([c]) => c));
    this._applyMaterials();
    if (!this.checkMats) {
      this.checkMats = { sa: new THREE.MeshStandardMaterial({ color: 0x1f6fd1, roughness: 0.5 }), pda: new THREE.MeshStandardMaterial({ color: 0x7a3fc2, roughness: 0.5 }), km: new THREE.MeshStandardMaterial({ color: 0x0f9d8a, roughness: 0.5 }) };
      this.ringGeo = new Map();
    }
    for (const [code, ck] of Object.entries(map)) {
      const p = this.pileInfo.get(code); if (!p) continue;
      let k = 0;
      for (const t of ['sa', 'pda', 'km']) {
        if (!ck[t]) continue;
        const key = p.d.toFixed(2);
        if (!this.ringGeo.has(key)) this.ringGeo.set(key, new THREE.CylinderGeometry(p.d / 2 + 0.13, p.d / 2 + 0.13, 0.32, 24));
        const m = new THREE.Mesh(this.ringGeo.get(key), this.checkMats[t]);
        m.position.set(p.x, p.top - 0.35 - k * 0.45, p.z);
        m.userData = { code, type: 'pile', isRing: true, sharedGeom: true };
        this.checkGroup.add(m); k++;
      }
    }
    this.applyVisibility();
  }
  setLayer(k, on) { this.layerVis[k] = on; this.applyVisibility(); }
  applyVisibility() {
    for (const [code, obj] of this.objects) {
      const t = obj.userData.type;
      const built = (t === 'girder' || t === 'deck') ? this.compStatus?.get(code) === 'done' : true;
      obj.visible = !!this.layerVis[t] && !!built;
    }
    if (this.labelGroup) this.labelGroup.visible = this.layerVis.labels;
    if (this.pileLabelGroup) {
      this.pileLabelGroup.visible = this.layerVis.pileLabels;
      for (const l of this.pileLabelGroup.children) l.visible = !this.focusLoc || l.userData.loc === this.focusLoc;
    }
    if (this.grid) this.grid.visible = this.layerVis.grid;
    if (this.checkGroup) {
      this.checkGroup.visible = this.layerVis.checks;
      for (const r of this.checkGroup.children) { const o = this.objects.get(r.userData.code); r.visible = !!o && o.visible && !o.userData.ghost; }
    }
    if (this.yard) this.yard.visible = this.layerVis.yard;
    this.dirty = true;
  }

  select(code) {
    if (this.selHelper) { this.scene.remove(this.selHelper); this.selHelper.dispose?.(); this.selHelper = null; }
    let obj = code && this.objects.get(code);
    if (obj && !obj.visible && this.yardItems) obj = this.yardItems.children.find(o => o.isMesh && o.userData.code === code) || obj;
    if (obj && obj.visible !== false) {
      this.selHelper = new THREE.BoxHelper(obj, 0xffd400);
      this.selHelper.material.depthTest = false; this.selHelper.renderOrder = 20;
      this.scene.add(this.selHelper);
    }
    this.dirty = true;
  }

  focus(codes, isolate, loc) {
    this.focusCodes = codes === 'yard' ? null : codes; this.isolate = isolate; this.focusLoc = codes === 'yard' ? null : loc || null;
    this._applyMaterials(); this.applyVisibility();
    const box = new THREE.Box3();
    if (codes === 'yard') {
      if (this.yardItems.children.length) box.expandByObject(this.yardItems); else box.expandByObject(this.yard);
      box.expandByScalar(10); this.fitBox(box, 'iso'); return;
    }
    if (codes && codes.size) for (const c of codes) { const o = this.objects.get(c); if (o) box.expandByObject(o); }
    else { for (const o of this.objects.values()) box.expandByObject(o); if (this.yard?.visible) box.expandByObject(this.yard); }
    if (!box.isEmpty()) this.fitBox(box, codes ? 'iso' : this._lastView || 'iso');
  }
  fitBox(box, dirName = 'iso') {
    const c = box.getCenter(new THREE.Vector3());
    const size = box.getSize(new THREE.Vector3());
    const vt = Math.tan((this.camera.fov * Math.PI / 180) / 2), ht = vt * this.camera.aspect;
    const horiz = Math.max(size.x, size.z), long = horiz > 150 && horiz > size.y * 4;
    const dist = long ? Math.max(horiz / 2 / ht * 1.12, size.y / 2 / vt * 1.3, 8) : Math.max(size.length() / 2 / Math.min(vt, ht) * 1.25, 12);
    const dirs = { iso: new THREE.Vector3(-0.55, 0.45, 0.75), side: new THREE.Vector3(0, 0.05, 1), top: new THREE.Vector3(0, 1, 0.001), front: new THREE.Vector3(-1, 0.15, 0.001) };
    const d = (dirs[dirName] || dirs.iso).clone().normalize();
    this.controls.target.copy(c);
    this.camera.position.copy(c).addScaledVector(d, dist);
    this.camera.near = Math.max(0.1, dist / 500); this.camera.far = dist * 20;
    this.camera.updateProjectionMatrix();
    this.controls.update(); this.dirty = true;
  }
  view(name, all) {
    this._lastView = name;
    const box = new THREE.Box3();
    if (!all && this.focusCodes && this.focusCodes.size) for (const c of this.focusCodes) { const o = this.objects.get(c); if (o) box.expandByObject(o); }
    else { for (const o of this.objects.values()) box.expandByObject(o); if (this.yard?.visible) box.expandByObject(this.yard); }
    if (!box.isEmpty()) this.fitBox(box, name);
  }

  // ---- điều hướng
  setMode(m) {
    this.mode = m;
    const C = this.controls;
    if (m === 'pan') { C.mouseButtons = { LEFT: THREE.MOUSE.PAN, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.ROTATE }; C.touches = { ONE: THREE.TOUCH.PAN, TWO: THREE.TOUCH.DOLLY_ROTATE }; }
    else { C.mouseButtons = { LEFT: THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.PAN }; C.touches = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN }; }
  }
  pan(dx, dy) {
    const cam = this.camera, t = this.controls.target;
    const h = 2 * cam.position.distanceTo(t) * Math.tan(cam.fov * Math.PI / 360);
    const right = new THREE.Vector3().setFromMatrixColumn(cam.matrix, 0), up = new THREE.Vector3().setFromMatrixColumn(cam.matrix, 1);
    const off = right.multiplyScalar(dx * h * cam.aspect * 0.25).add(up.multiplyScalar(dy * h * 0.25));
    cam.position.add(off); t.add(off); this.controls.update(); this.dirty = true;
  }
  zoomBy(f) {
    const cam = this.camera, t = this.controls.target;
    const v = cam.position.clone().sub(t).multiplyScalar(f);
    if (v.length() < 3) return;
    cam.position.copy(t).add(v); this.controls.update(); this.dirty = true;
  }
  centerOn(p) { const off = p.clone().sub(this.controls.target); this.camera.position.add(off); this.controls.target.copy(p); this.controls.update(); this.dirty = true; }

  _initPick() {
    const ray = new THREE.Raycaster();
    const ndc = e => { const r = this.dom.getBoundingClientRect(); return new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1); };
    let down = null;
    this.dom.addEventListener('pointerdown', e => { down = [e.clientX, e.clientY]; this.dom.focus({ preventScroll: true }); });
    this.dom.addEventListener('dblclick', e => {
      ray.setFromCamera(ndc(e), this.camera);
      const hit = ray.intersectObjects(this.root.children, true).find(h => h.object.isMesh && !h.object.userData.isLabel && isShown(h.object));
      if (hit) this.centerOn(hit.point);
    });
    const isShown = o => { while (o) { if (!o.visible) return false; o = o.parent; } return true; };
    this.dom.addEventListener('pointerup', e => {
      if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 6) return;
      ray.setFromCamera(ndc(e), this.camera);
      const targets = [];
      for (const o of this.objects.values()) if (o.visible && !o.userData.ghost) targets.push(o);
      if (this.yard?.visible) for (const o of this.yardItems.children) if (o.isMesh) targets.push(o);
      const hit = ray.intersectObjects(targets, true).find(h => !h.object.userData.isLabel && !h.object.userData.isEdge);
      const code = hit ? hit.object.userData.code : null;
      this.select(code); this.onPick(code);
    });
  }
  snapshot() { this.renderer.render(this.scene, this.camera); return this.dom.toDataURL('image/png'); }
}
