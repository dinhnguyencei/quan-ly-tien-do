import { parse } from '@babel/parser'; import _t from '@babel/traverse'; import { readFileSync } from 'fs';
const traverse = _t.default?.default || _t.default || _t;
const src = readFileSync('/home/claude/cau-app/src/main.js', 'utf8');
const ast = parse(src, { sourceType: 'module', plugins: [] });
const top = new Map(); // name -> node
for (const n of ast.program.body) {
  if (n.type === 'FunctionDeclaration') top.set(n.id.name, { kind: 'fn', n });
  if (n.type === 'VariableDeclaration') for (const d of n.declarations) if (d.id.type === 'Identifier') top.set(d.id.name, { kind: n.kind, n: d, line: n.loc.start.line });
}
const lineOf = name => top.get(name)?.n.loc.start.line;
// sections by line
const [from, to] = process.argv.slice(2).map(Number);
const inSec = new Set([...top].filter(([k, v]) => v.n.loc.start.line >= from && v.n.loc.end.line <= to).map(([k]) => k));
console.log('moved', [...inSec].join(' '));
// external callers of moved names
const ext = {};
traverse(ast, { Identifier(p) { const n = p.node.name; if (!inSec.has(n) || !p.isReferencedIdentifier()) return; const b = p.scope.getBinding(n); if (b && b.scope.block !== ast.program) return; const l = p.node.loc.start.line; if (l >= from && l <= to) return; (ext[n] ||= []).push(l); } });
console.log('external refs', JSON.stringify(ext));
// free top-level names used inside
const used = new Set();
traverse(ast, { Identifier(p) { const l = p.node.loc.start.line; if (l < from || l > to) return; const n = p.node.name; if (!top.has(n) || inSec.has(n)) return; if (!(p.isReferencedIdentifier() || p.parentPath.isAssignmentExpression({ left: p.node }) || p.parentPath.isUpdateExpression())) return; const b = p.scope.getBinding(n); if (b && b.scope.block !== ast.program) return; used.add(n); } });
console.log('deps', used.size, [...used].join(' '));
