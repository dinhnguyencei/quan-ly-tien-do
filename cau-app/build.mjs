// Đóng gói toàn bộ ứng dụng thành 1 tệp HTML duy nhất: dist/index.html
// Chạy: npm install && node build.mjs
import { build } from 'esbuild';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';

const r = await build({
  entryPoints: ['src/main.js'], bundle: true, minify: true, format: 'iife',
  target: ['es2020'], write: false, legalComments: 'none',
});
const js = r.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
const css = readFileSync('src/style.css', 'utf8');
const b64 = f => 'data:image/png;base64,' + readFileSync(f).toString('base64');
const html = readFileSync('src/index.html', 'utf8')
  .replace('src="logo-full.png"', () => `src="${b64('src/logo-full.png')}"`)
  .replace('<!--CSS-->', () => `<style>\n${css}\n</style>`)
  .replace('<!--JS-->', () => `<script>\n/* Three.js (MIT License) © three.js authors – đóng gói kèm */\n${js}\n</script>`);
mkdirSync('dist', { recursive: true });
writeFileSync('dist/index.html', html);
console.log('dist/index.html', (html.length / 1024).toFixed(0), 'KB');
