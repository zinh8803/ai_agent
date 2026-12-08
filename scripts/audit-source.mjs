import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import console from 'node:console';
import { execFileSync } from 'node:child_process';
import ts from 'typescript';

// Bounded source inventory; never reads local data, environment files or npm credentials.
const paths = execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard'], { encoding: 'utf8' }).split(/\r?\n/u);
const files = [...new Set(paths)].filter(file => /^(packages\/[^/]+\/src\/|apps\/(server|web)\/src\/|examples\/|scripts\/)/u.test(file) || file === 'apps/web/vite.config.ts')
  .filter(file => /\.(?:ts|tsx|mjs)$/u.test(file) && !/\.(?:test|d)\.tsx?$/u.test(file)).sort();
const records = files.map(file => {
  const source = fs.readFileSync(file, 'utf8').replace(/\r\n/gu, '\n');
  const ast = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true);
  let explicitAny = 0;
  const visit = node => { if (node.kind === ts.SyntaxKind.AnyKeyword) explicitAny++; ts.forEachChild(node, visit); };
  visit(ast);
  return { file, lines: source.split('\n').length, sha256Lf: crypto.createHash('sha256').update(source).digest('hex'), explicitAny };
});
fs.mkdirSync('audit', { recursive: true });
fs.writeFileSync(path.join('audit', 'source-review.json'), JSON.stringify({ scope: 'Production source inventory; LF-normalized hashes; manual review recorded separately in SOURCE_AUDIT_COVERAGE.md', files: records }, null, 2) + '\n');
console.log(JSON.stringify({ files: records.length, lines: records.reduce((sum, file) => sum + file.lines, 0), explicitAny: records.reduce((sum, file) => sum + file.explicitAny, 0) }));
