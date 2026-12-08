import { readdir, readFile, mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, URL } from 'node:url';
import process from 'node:process';
import console from 'node:console';
import { spawnSync } from 'node:child_process';
import { gunzipSync } from 'node:zlib';
import { createHash } from 'node:crypto';

const root = fileURLToPath(new URL('../', import.meta.url));
const destination = path.join(root, 'release');
await mkdir(destination, { recursive: true });
const pnpm = process.env.npm_execpath;
if (!pnpm) throw new Error('Run this script with pnpm release:pack');
const artifacts = [];
const packages = new Map();
for (const directory of await readdir(path.join(root, 'packages'))) {
  const cwd = path.join(root, 'packages', directory);
  const source = JSON.parse(await readFile(path.join(cwd, 'package.json'), 'utf8'));
  if (packages.has(source.name)) throw new Error(`Duplicate package ${source.name}`);
  packages.set(source.name, { cwd, source });
}
// Changesets versions manifests; the Domain Pack compatibility contract must agree.
const { RUNTIME_VERSION } = await import('../packages/shared/dist/domain-pack.js');
if (RUNTIME_VERSION !== packages.get('@zinh8803/shared')?.source.version) {
  throw new Error('RUNTIME_VERSION differs from @zinh8803/shared version; update the runtime contract and rebuild before packing.');
}
const ordered = [];
const visiting = new Set();
const visited = new Set();
function visit(name) {
  if (visited.has(name)) return;
  if (visiting.has(name)) throw new Error(`Cyclic package dependency at ${name}`);
  visiting.add(name);
  const item = packages.get(name);
  for (const dependency of Object.keys(item.source.dependencies ?? {})) {
    if (!packages.has(dependency)) continue;
    if (packages.get(dependency).source.private) {
      throw new Error(`${name} depends on private package ${dependency}`);
    }
    visit(dependency);
  }
  visiting.delete(name);
  visited.add(name);
  ordered.push(item);
}
for (const [name, item] of packages) if (!item.source.private) visit(name);
for (const { cwd, source } of ordered) {
  const result = spawnSync(process.execPath, [pnpm, 'pack', '--pack-destination', destination], {
    cwd,
    encoding: 'utf8',
    windowsHide: true
  });
  if (result.status !== 0) throw new Error(result.stderr || result.stdout || 'pnpm pack failed');
  const filename = `${source.name.replace('@', '').replace('/', '-')}-${source.version}.tgz`;
  const data = await readFile(path.join(destination, filename));
  const tar = gunzipSync(data);
  const entries = new Map();
  for (let offset = 0; offset + 512 <= tar.length;) {
    const name = tar
      .subarray(offset, offset + 100)
      .toString()
      .replace(/\0.*$/su, '');
    if (!name) break;
    const size = parseInt(
      tar
        .subarray(offset + 124, offset + 136)
        .toString()
        .replace(/\0/g, '')
        .trim(),
      8
    );
    if (!Number.isSafeInteger(size) || size < 0 || offset + 512 + size > tar.length) throw new Error('Invalid tar size');
    entries.set(name, tar.subarray(offset + 512, offset + 512 + size));
    offset += 512 + Math.ceil(size / 512) * 512;
  }
  for (const required of [
    'package/package.json',
    'package/dist/index.js',
    'package/dist/index.d.ts',
    'package/LICENSE',
    'package/README.md'
  ])
    if (!entries.has(required)) throw new Error(`${source.name}: missing ${required}`);
  for (const name of entries.keys())
    if (/\.test\.|\.env|\.(?:db|sqlite)(?:$|-)|node_modules|\.lka-data|(?:^|\/)(?:backups|credentials|\.git)(?:\/|$)|\.(?:pem|key)$/u.test(name))
      throw new Error(`Unexpected package content: ${name}`);
  const manifest = JSON.parse(entries.get('package/package.json').toString());
  for (const version of Object.values(manifest.dependencies ?? {}))
    if (
      typeof version !== 'string' ||
      version.startsWith('workspace:') ||
      version.startsWith('file:')
    )
      throw new Error('Unresolved workspace dependency');
  if (manifest.private || manifest.publishConfig?.access !== 'public') {
    throw new Error(`Invalid publication configuration for ${source.name}`);
  }
  const targets = [manifest.main, manifest.types, ...Object.values(manifest.bin ?? {})];
  const collectExports = value => {
    if (typeof value === 'string') targets.push(value);
    else if (value && typeof value === 'object') Object.values(value).forEach(collectExports);
  };
  collectExports(manifest.exports);
  for (const target of targets) {
    if (typeof target !== 'string' || !entries.has(`package/${target.replace(/^\.\//u, '')}`)) {
      throw new Error(`Missing entry point ${target} in ${source.name}`);
    }
  }
  for (const [name, content] of entries) {
    if (/-----BEGIN (?:RSA |OPENSSH |EC )?PRIVATE KEY-----|npm_[A-Za-z0-9]{36}|ghp_[A-Za-z0-9]{36}/u.test(content.toString())) {
      throw new Error(`Potential credential in ${source.name}: ${name}`);
    }
  }
  artifacts.push({
    name: source.name,
    version: source.version,
    file: filename,
    bytes: data.length,
    sha256: createHash('sha256').update(data).digest('hex'),
    files: entries.size
  });
  console.log(`Packed and inspected ${source.name}`);
}
await writeFile(
  path.join(destination, 'manifest.json'),
  JSON.stringify({ generatedAt: new Date().toISOString(), published: false, artifacts }, null, 2) +
    '\n'
);
console.log(`${artifacts.length} local packages ready in release/; nothing published.`);
