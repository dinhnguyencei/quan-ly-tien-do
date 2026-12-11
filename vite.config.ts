// Vite – đóng gói ứng dụng (v5.34). Chạy: npm run dev (máy chủ thử), npm run build → dist/
import { defineConfig, type Plugin } from 'vite';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
const pkg = JSON.parse(readFileSync(resolve(__dirname, 'package.json'), 'utf8'));
const APP_VERSION = (readFileSync(resolve(__dirname, 'src/data.js'), 'utf8').match(/APP_VERSION = '([\d.]+)'/) || [])[1] || pkg.version;

// Sinh service worker từ pwa/sw.js: chèn phiên bản + danh sách tệp đã đóng gói để lưu sẵn (dùng khi mất mạng)
function serviceWorker(): Plugin {
  return {
    name: 'qltd-sw', apply: 'build',
    generateBundle(_o, bundle) {
      // 6.9.1: không tải sẵn Three.js và mô-đun 3D (≈ 170 KB gzip) – tải khi mở trang 3D, service worker lưu lại sau lần dùng đầu
      const LAZY = /^assets\/(three|model3d|tunnel3d|road3d|ctpay)-/;
      const assets = Object.keys(bundle).filter(f => !f.endsWith('.map') && f !== 'index.html' && !LAZY.test(f));
      const src = readFileSync(resolve(__dirname, 'pwa/sw.js'), 'utf8')
        .replace('__VERSION__', APP_VERSION).replace("'__ASSETS__'", assets.map(a => JSON.stringify(a)).join(', '));
      this.emitFile({ type: 'asset', fileName: 'sw.js', source: src });
    },
  };
}
export default defineConfig({
  root: 'src',
  base: './',                 // chạy được ở cả / và /beta/ trên GitHub Pages / Cloudflare Pages
  publicDir: '../public',     // manifest, biểu tượng – chép nguyên
  build: {
    outDir: '../dist', emptyOutDir: true, target: 'es2020', sourcemap: false, chunkSizeWarningLimit: 900,
    rollupOptions: {
      output: {
        // tách thư viện lớn thành tệp riêng → bản cập nhật ứng dụng không bắt tải lại thư viện (trình duyệt giữ bộ nhớ đệm)
        manualChunks(id) {
          if (id.includes('node_modules/three')) return 'three';
          if (id.includes('node_modules/firebase') || id.includes('node_modules/@firebase')) return 'firebase';
        },
      },
    },
  },
  plugins: [serviceWorker()],
});
