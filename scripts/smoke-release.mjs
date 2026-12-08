import { mkdir, mkdtemp, readFile, writeFile, rm } from 'node:fs/promises';
import { fileURLToPath, URL } from 'node:url';
import { createRequire } from 'node:module';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import os from 'node:os';
import { createHash } from 'node:crypto';
import process from 'node:process';
import console from 'node:console';

const root = fileURLToPath(new URL('../', import.meta.url));
const output = path.join(root, 'release');
const manifest = JSON.parse(await readFile(path.join(output, 'manifest.json'), 'utf8'));
for (const artifact of manifest.artifacts) {
  if (path.basename(artifact.file) !== artifact.file) throw new Error('Invalid artifact filename');
  const data = await readFile(path.join(output, artifact.file));
  if (createHash('sha256').update(data).digest('hex') !== artifact.sha256) {
    throw new Error(`Artifact checksum mismatch for ${artifact.name}`);
  }
}
const pnpm = process.env.npm_execpath;
if (!pnpm) throw new Error('Run pnpm release:smoke');
const directory = await mkdtemp(path.join(os.tmpdir(), 'lka-artifact-smoke-'));
const local = Object.fromEntries(manifest.artifacts.map(item => [item.name, `file:${path.join(output, item.file).replaceAll('\\', '/')}`]));
const run = (args) => {
  const result = spawnSync(process.execPath, args, { cwd: directory, encoding: 'utf8', windowsHide: true, timeout: 180000 });
  if (result.status !== 0) throw new Error(result.stderr || result.stdout || result.error?.message || 'Release smoke failed');
  return result.stdout;
};
let failure = null;
try {
  await writeFile(path.join(directory, 'package.json'), JSON.stringify({ name: 'lka-artifact-consumer', private: true, type: 'module', dependencies: local }));
  await writeFile(path.join(directory, 'pnpm-workspace.yaml'), `packages: []\noverrides:\n${Object.entries(local).map(([name, file]) => `  '${name}': '${file.replaceAll("'", "''")}'`).join('\n')}\nallowBuilds:\n  better-sqlite3: true\n  canvas: false\n  esbuild: true\n`);
  run([pnpm, 'install']);
  await writeFile(path.join(directory, 'consumer.mts'), `
import { createLocalKnowledgeRuntime, type AskResult, type ChatProvider, type ToolDefinition } from '@zinh8803/sdk';
import assert from 'node:assert/strict';
const runtime = createLocalKnowledgeRuntime({dataDir: './data'});
try {
  assert.equal(runtime.repositories.vectors.isNativeVecLoaded(), true, 'sqlite-vec native extension must load');
  const kb = runtime.createKnowledgeBase({name:'Packed SDK'});
  await runtime.importDocumentBuffer({knowledgeBaseId:kb.id,filename:'guide.txt',content:Buffer.from('The local release port is 4317.')});
  const agent = runtime.createAgent({name:'Packed agent',knowledgeBaseId:kb.id,mode:'lite'});
  const answer: AskResult = await runtime.ask({agentId:agent.id,question:'local release port'});
  assert.ok(answer.answer.includes('4317')); assert.ok(answer.citations[0]?.verified);
  assert.equal(runtime.domainPacks.list().length,0);
  await assert.rejects(runtime.ask({agentId:'missing',question:'test'}), {code:'NOT_FOUND'});
  const conversationsBefore = runtime.listConversations().length;
  await assert.rejects(runtime.ask({agentId:agent.id,question:'cancelled',signal:AbortSignal.abort()}), {code:'EXECUTION_CANCELLED'});
  assert.equal(runtime.listConversations().length, conversationsBefore);
  const next = await runtime.ask({agentId:agent.id,question:'local release port'});
  assert.ok(next.citations[0]?.verified);

  type PublicContracts = [ChatProvider, ToolDefinition];
  const contractCheck: PublicContracts | null = null; void contractCheck;
  console.log('Packed SDK runtime, native storage, citation, errors/cancellation and public declarations pass');
} finally { runtime.close(); }
`);
  const require = createRequire(import.meta.url);
  run([require.resolve('typescript/bin/tsc'), '--module', 'NodeNext', '--moduleResolution', 'NodeNext', '--target', 'ES2022', '--strict', '--skipLibCheck', '--types', 'node', '--typeRoots', path.join(root, 'node_modules/@types'), '--outDir', './compiled', 'consumer.mts']);
  console.log(run(['compiled/consumer.mjs']).trim());
  console.log(run(['node_modules/@zinh8803/cli/dist/bin.js', '--help']).trim());
} catch (error) { failure = error instanceof Error ? error.message : String(error); process.exitCode = 1; console.error(failure); }
finally {
  await mkdir(output, { recursive: true });
  await writeFile(path.join(output, 'smoke-report.json'), JSON.stringify({ checkedAt: new Date().toISOString(), platform: process.platform, node: process.version, passed: failure === null, failure }, null, 2) + '\n');
  if (path.dirname(directory) !== os.tmpdir() || !path.basename(directory).startsWith('lka-artifact-smoke-')) console.error('Unexpected path; keeping smoke directory');
  else await rm(directory, { recursive: true, force: true });
}
