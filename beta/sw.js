// Service worker – Quản lý tiến độ / PTN LAS-XD 58.042 (v5.34 – sinh khi build)
// Lưu sẵn giao diện để mở được khi mất mạng. Dữ liệu do Firestore tự lưu trong máy (không qua đây).
// Trang và cấu hình: lấy mạng trước (luôn có bản mới), mất mạng thì dùng bản đã lưu. Không đụng tới yêu cầu sang tên miền khác (Firebase, Google).
const CACHE = 'qltd-6.7.1';
// tệp đã đóng gói (tên có mã băm – không đổi nội dung) do vite.config.ts chèn khi build
const ASSETS = ["assets/logo-hl-Dl0-BW4P.png", "assets/cover-hl-YeOeMRiN.webp", "assets/logo-hl-full-zRa4Nyje.png", "assets/logo-hl-sq-uE7CvPyw.png", "assets/index-D65gi0FO.css", "assets/firebase-DMh_t-Ct.js", "assets/three-BsUiBkQ7.js", "assets/index-CO2r7uvL.js", "assets/ptn-B-EpZUI3.js", "assets/ctpay-CLoQIK0m.js", "assets/wizard-BXZ-BvJX.js", "assets/tab-report-DfBpMsHy.js", "assets/home-DEQZMC7H.js", "assets/tab-settings-UY_vGsDg.js", "assets/tab-lin-D1_tiPie.js", "assets/qrcode-CYJuKUXm.js", "assets/road3d-1S368AfZ.js", "assets/model3d-DTkXbvtJ.js", "assets/tunnel3d-Y2A7yPLD.js", "assets/cloud-firebase-CIT-QIVc.js"];
const CORE = ['./', 'index.html', 'cau-config.js', ...ASSETS];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => Promise.all(CORE.map(u => c.add(u).catch(() => { })))).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(K => Promise.all(K.filter(k => k.startsWith('qltd-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
const timeout = (p, ms) => Promise.race([p, new Promise((_, rj) => setTimeout(() => rj(new Error('timeout')), ms))]);
self.addEventListener('fetch', e => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== 'GET' || u.origin !== location.origin) return;
  if (u.pathname.includes('/assets/')) { e.respondWith(caches.match(r).then(m => m || fetch(r).then(res => { if (res.ok) { const cp = res.clone(); caches.open(CACHE).then(c => c.put(r, cp)); } return res; }))); return; } // tệp có mã băm: lấy bộ nhớ đệm trước
  const nav = r.mode === 'navigate', fresh = nav || /(index\.html|cau-config\.js|manifest\.json|\.webmanifest)$/.test(u.pathname);
  if (fresh) {
    e.respondWith(timeout(fetch(r), 6000).then(res => { if (res.ok) { const cp = res.clone(); caches.open(CACHE).then(c => c.put(nav ? 'index.html' : r, cp)); } return res; })
      .catch(() => caches.match(nav ? 'index.html' : r, { ignoreSearch: true }).then(m => m || (nav ? caches.match('./') : new Response('', { status: 504 })))));
    return;
  }
  e.respondWith(caches.match(r, { ignoreSearch: true }).then(m => { const net = fetch(r).then(res => { if (res.ok) { const cp = res.clone(); caches.open(CACHE).then(c => c.put(r, cp)); } return res; }).catch(() => m); return m || net.then(x => x || new Response('', { status: 504 })); }));
});
