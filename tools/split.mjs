// Tách một số khai báo cấp cao nhất của main.js sang module tải động, thay tham chiếu tới biến/hàm còn lại ở main bằng E.<tên>
import { parse } from '@babel/parser'; import _t from '@babel/traverse'; import _g from '@babel/generator'; import * as t from '@babel/types';
import { readFileSync, writeFileSync } from 'fs';
const traverse = _t.default?.default || _t.default || _t; const generate = _g.default?.default || _g.default || _g;
const [file, outMod, modName, rangesArg, keepArg] = process.argv.slice(2);
const ranges = rangesArg.split(',').map(r => r.split('-').map(Number));
const keep = new Set((keepArg || '').split(',').filter(Boolean));
const src = readFileSync(file, 'utf8');
const ast = parse(src, { sourceType: 'module' });
const body = ast.program.body;
const inR = n => ranges.some(([a, b]) => n.loc.start.line >= a && n.loc.end.line < b);
const declNames = n => n.type === 'FunctionDeclaration' ? [n.id.name] : n.type === 'VariableDeclaration' ? n.declarations.flatMap(d => d.id.type === 'Identifier' ? [d.id.name] : []) : [];
const top = new Map(); for (const n of body) for (const k of declNames(n)) top.set(k, n);
const imports = new Map(); for (const n of body) if (n.type === 'ImportDeclaration') for (const s of n.specifiers) imports.set(s.local.name, { n, s });
const movedNodes = body.filter(n => (n.type === 'FunctionDeclaration' || n.type === 'VariableDeclaration') && inR(n) && !declNames(n).some(k => keep.has(k)));
const M = new Set(movedNodes.flatMap(declNames));
const movedSet = new Set(movedNodes);
// tham chiếu từ phần còn lại tới các tên bị chuyển
const ext = {}; const deps = new Set(); const usedImports = new Set(); const assigned = new Set();
traverse(ast, { Identifier(p) {
  const n = p.node.name; const b = p.scope.getBinding(n); if (!b) return;
  const isTop = b.scope.block === ast.program; if (!isTop) return;
  let topNode = p; while (topNode.parentPath && topNode.parentPath.node !== ast.program) topNode = topNode.parentPath;
  const inside = movedSet.has(topNode.node);
  if (p.parentPath.isImportSpecifier() || p.parentPath.isImportDefaultSpecifier()) return;
  if (p.key === 'id' && (p.parentPath.isFunctionDeclaration() || p.parentPath.isVariableDeclarator()) && p.parentPath.parentPath?.node === ast.program || (p.key === 'id' && topNode.node === p.parentPath.parentPath?.node)) { if (p.parentPath.node.id === p.node && (p.parentPath.isFunctionDeclaration() ? p.parentPath.parent === ast.program : p.parentPath.parentPath?.parent === ast.program)) return; }
  if (p.parentPath.isMemberExpression({ property: p.node }) && !p.parentPath.node.computed) return;
  if (p.parentPath.isObjectProperty({ key: p.node }) && !p.parentPath.node.computed && !p.parentPath.node.shorthand) return;
  if (inside) {
    if (M.has(n)) return;
    if (imports.has(n)) { usedImports.add(n); return; }
    deps.add(n);
    if (p.parentPath.isAssignmentExpression({ left: p.node }) || p.parentPath.isUpdateExpression()) assigned.add(n);
    // thay bằng E.n
    if (p.parentPath.isObjectProperty() && p.parentPath.node.shorthand) { p.parentPath.node.shorthand = false; p.parentPath.node.value = t.memberExpression(t.identifier('E'), t.identifier(n)); p.skip(); return; }
    p.replaceWith(t.memberExpression(t.identifier("E"), t.identifier(n))); p.skip();
  } else if (M.has(n)) (ext[n] ||= []).push(p.node.loc?.start.line);
} });
// module mới
const imp = {}; for (const n of usedImports) { const { n: d, s } = imports.get(n); (imp[d.source.value] ||= []).push(s); }
let out = `// Tự tách từ main.js (v5.38 – GĐ4) bằng công cụ split.mjs: chỉ tải khi mở tab tương ứng.\n// Tham chiếu tới biến / hàm còn ở main.js đi qua đối tượng E (getter/setter), giữ nguyên hành vi.\n`;
for (const [srcp, specs] of Object.entries(imp)) {
  const def = specs.find(s => s.type === 'ImportDefaultSpecifier'); const named = specs.filter(s => s.type === 'ImportSpecifier').map(s => s.imported.name === s.local.name ? s.local.name : `${s.imported.name} as ${s.local.name}`);
  out += `import ${[def ? def.local.name : '', named.length ? `{ ${named.join(', ')} }` : ''].filter(Boolean).join(', ')} from '${srcp}';\n`;
}
out += `let E = null;\nexport function init(env) { E = env; }\n`;
for (const n of movedNodes) out += generate(n, { retainLines: false }).code + '\n';
out += `export { ${[...M].filter(k => ext[k]).join(', ')} };\n`;
writeFileSync(outMod, out);
// main: bỏ các khai báo đã chuyển, thêm proxy + ENV
const isFn = k => top.get(k).type === 'FunctionDeclaration';
for (const k of Object.keys(ext)) if (!isFn(k)) { console.error('KHÔNG THỂ: biến dùng bên ngoài', k, ext[k]); process.exit(1); }
const dropRanges = movedNodes.map(n => [n.start, n.end]).sort((a, b) => b[0] - a[0]);
let main = src; for (const [a, b] of dropRanges) main = main.slice(0, a) + main.slice(b);
const kindOf = k => top.get(k)?.type === 'VariableDeclaration' ? top.get(k).kind : 'function';
const env = [...deps].map(k => (kindOf(k) === 'let' || kindOf(k) === 'var') ? `get ${k}() { return ${k}; }, set ${k}(v) { ${k} = v; }` : `get ${k}() { return ${k}; }`).join(',\n  ');
const V = modName.replace(/\W/g, '_');
let stub = `\n// ================================================================ v5.38 – phần "${modName}" tách sang src/${outMod.split('/').pop()} (tải khi cần)\nlet ${V}_M = null, ${V}_P = null;\nconst ${V}_ENV = {\n  ${env}\n};\nfunction ${V}_load() { return ${V}_P ||= import('./${outMod.split('/').pop()}').then(m => { m.init(${V}_ENV); ${V}_M = m; render(); return m; }).catch(e => { ${V}_P = null; toast('Không tải được phần này – kiểm tra mạng rồi thử lại.', 5000); throw e; }); }\n`;
for (const k of Object.keys(ext)) stub += `function ${k}(...a) { if (${V}_M) return ${V}_M.${k}(...a); ${V}_load().then(m => m.${k}(...a)).catch(() => { }); }\n`;
const anchor = main.indexOf('// ================================================================ SỰ KIỆN');
main = main.slice(0, anchor) + stub + '\n' + main.slice(anchor);
writeFileSync(file, main);
console.log('moved', M.size, [...M].join(' ')); console.log('ext', JSON.stringify(ext)); console.log('deps', deps.size, 'assigned', [...assigned].join(' ')); console.log('imports', [...usedImports].join(' '));
