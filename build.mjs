// BẢN MỘT TỆP (dự phòng): đóng gói toàn bộ ứng dụng thành 1 tệp HTML duy nhất → dist-single/index.html
// Dùng khi cần mở trực tiếp từ máy (file://), chép USB, gửi qua Zalo… Bản chính thức dùng Vite: npm run build → dist/
// Chạy: npm run build:single
import { build } from 'esbuild';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';

const r = await build({
  entryPoints: ['src/main.js'], bundle: true, minify: true, format: 'iife', outdir: 'dist-single/tmp',
  target: ['es2020'], write: false, legalComments: 'none', loader: { '.png': 'dataurl', '.webp': 'dataurl' },
});
const js = r.outputFiles.find(f => f.path.endsWith('.js')).text.replace(/<\/script/gi, '<\\/script');
const css = (r.outputFiles.find(f => f.path.endsWith('.css'))?.text) || readFileSync('src/style.css', 'utf8');
const b64 = f => 'data:image/png;base64,' + readFileSync(f).toString('base64');
const html = readFileSync('src/index.html', 'utf8')
  .replace('src="logo-hl.png"', () => `src="${b64('src/logo-hl.png')}"`)
  .replace('src="cover-hl.webp"', () => `src="data:image/webp;base64,${readFileSync('src/cover-hl.webp').toString('base64')}"`)
  .replace('<link rel="manifest" href="manifest.webmanifest">', '')
  .replace('</head>', () => `<style>\n${css}\n</style>\n</head>`)
  .replace('<script type="module" src="./main.js"></script>', () => `<script>\n/* Three.js (MIT License) © three.js authors – đóng gói kèm */\n${js}\n</script>`);
mkdirSync('dist-single', { recursive: true });
writeFileSync('dist-single/index.html', html);
console.log('dist-single/index.html', (html.length / 1024).toFixed(0), 'KB');
