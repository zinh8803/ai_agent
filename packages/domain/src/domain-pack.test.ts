import { describe, expect, it } from 'vitest';
import { ZipFile } from 'yazl';
import {
  createDomainPackArchive,
  validateDomainPack,
  validatePackPath,
  PACK_LIMITS
} from './domain-pack.js';

const manifest = {
  id: 'local-guide',
  name: 'Local Guide',
  version: '1.0.0',
  description: 'Local runtime guide',
  author: 'Contributors',
  license: 'MIT',
  supportedLanguages: ['en'],
  runtimeCompatibility: '^0.1.0 || ^0.2.0',
  knowledgeDirectory: 'knowledge',
  instructionsPath: 'instructions.md',
  defaultPolicies: { mode: 'lite' }
};
function files(overrides: Record<string, string> = {}) {
  return new Map(
    Object.entries({
      'manifest.json': JSON.stringify(manifest),
      'instructions.md': 'Answer from sources with [1].',
      LICENSE: 'MIT',
      'knowledge/guide.md': '# Local Guide\n\nThe local runtime port is 4317.',
      ...overrides
    }).map(([name, content]) => [name, Buffer.from(content)])
  );
}
async function rawZip(
  entries: Array<{ name: string; content: Buffer; mode?: number; compress?: boolean }>
): Promise<Buffer> {
  const zip = new ZipFile();
  const chunks: Buffer[] = [];
  const done = new Promise<Buffer>((resolve, reject) => {
    zip.outputStream.on('data', (data: Buffer) => chunks.push(data));
    zip.on('error', reject);
    zip.outputStream.on('end', () => resolve(Buffer.concat(chunks)));
  });
  for (const entry of entries)
    zip.addBuffer(entry.content, entry.name, {
      mode: entry.mode,
      compress: entry.compress ?? false
    });
  zip.end();
  return done;
}
describe('Domain Pack archive boundary', () => {
  it('validates a portable pack, instructions, glossary and safe policy overrides', async () => {
    const archive = await createDomainPackArchive(
      files({
        'glossary.json': '[{"term":"FTS5","definition":"Local full text search"}]',
        'policies.json': '{"requireCitations":true}'
      })
    );
    const pack = await validateDomainPack(archive);
    expect(pack.manifest.id).toBe(manifest.id);
    expect(pack.documents).toHaveLength(1);
    expect(pack.policies).toMatchObject({ mode: 'lite', requireCitations: true });
    expect(pack.glossary[0]?.term).toBe('FTS5');
  });
  it.each([
    '../evil.txt',
    '/tmp/evil.txt',
    'C:/evil.txt',
    'knowledge\\evil.txt',
    'knowledge/NUL.txt',
    'knowledge/a. ',
    'knowledge/a:stream',
    'knowledge/./a.txt',
    'knowledge//a.txt'
  ])('rejects unsafe portable path %s', (name) => {
    expect(() => validatePackPath(name)).toThrow();
  });
  it('rejects actual traversal archives and symlink entries before import', async () => {
    const archive = await rawZip([{ name: 'xx/evil.txt', content: Buffer.from('bad') }]);
    let at = archive.indexOf('xx/evil.txt');
    while (at !== -1) {
      archive.write('../evil.txt', at);
      at = archive.indexOf('xx/evil.txt', at + 1);
    }
    await expect(validateDomainPack(archive)).rejects.toThrow();
    await expect(
      validateDomainPack(
        await rawZip([
          { name: 'knowledge/link.txt', content: Buffer.from('target'), mode: 0o120777 }
        ])
      )
    ).rejects.toThrow(/links/);
  });
  it('rejects executables, unknown paths, name collisions and malformed/incompatible metadata', async () => {
    for (const extra of [
      { 'knowledge/run.js': 'alert(1)' },
      { 'outside.txt': 'bad' },
      { 'knowledge/GUIDE.md': 'collision' },
      { 'policies.json': '{"shell":"cmd"}' },
      { 'manifest.json': JSON.stringify({ ...manifest, runtimeCompatibility: '>=99.0.0' }) },
      { 'manifest.json': JSON.stringify({ ...manifest, version: 'latest' }) }
    ]) {
      await expect(
        validateDomainPack(await createDomainPackArchive(files(extra)))
      ).rejects.toThrow();
    }
  });
  it('rejects bombs, false declared sizes, excessive entries and invalid ZIPs', async () => {
    await expect(
      validateDomainPack(
        await rawZip([
          { name: 'knowledge/bomb.txt', content: Buffer.alloc(100000, 'a'), compress: true }
        ])
      )
    ).rejects.toThrow(/ratio/);
    const oversized = await rawZip([{ name: 'knowledge/a.txt', content: Buffer.from('x') }]);
    const central = oversized.indexOf(Buffer.from([0x50, 0x4b, 0x01, 0x02]));
    oversized.writeUInt32LE(PACK_LIMITS.fileBytes + 1, central + 24);
    await expect(validateDomainPack(oversized)).rejects.toThrow();
    await expect(
      validateDomainPack(
        await rawZip(
          Array.from({ length: 513 }, (_, i) => ({
            name: `knowledge/${i}.txt`,
            content: Buffer.from('x')
          }))
        )
      )
    ).rejects.toThrow(/entries/);
    await expect(validateDomainPack(Buffer.from('invalid'))).rejects.toThrow();
    await expect(
      validateDomainPack(await createDomainPackArchive(files()), AbortSignal.abort())
    ).rejects.toThrow();
  });
});
