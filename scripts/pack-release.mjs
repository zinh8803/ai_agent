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
for (const directory of await readdir(path.join(root, 'packages'))) {
  const cwd = path.join(root, 'packages', directory);
  const source = JSON.parse(await readFile(path.join(cwd, 'package.json'), 'utf8'));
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
    if (!Number.isFinite(size)) throw new Error('Invalid tar size');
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
    if (/\.test\.|\.env|\.db(?:$|-)|node_modules|\.lka-data/u.test(name))
      throw new Error(`Unexpected package content: ${name}`);
  const manifest = JSON.parse(entries.get('package/package.json').toString());
  for (const version of Object.values(manifest.dependencies ?? {}))
    if (
      typeof version !== 'string' ||
      version.startsWith('workspace:') ||
      version.startsWith('file:')
    )
      throw new Error('Unresolved workspace dependency');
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
