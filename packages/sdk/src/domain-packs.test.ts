import { afterEach, describe, expect, it } from 'vitest';
import { mkdtemp, rm } from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { LocalKnowledgeRuntime, createDomainPackArchive } from './index.js';

const resources: Array<{ runtime: LocalKnowledgeRuntime; dir: string }> = [];
afterEach(async () => {
  for (const { runtime, dir } of resources.splice(0)) {
    runtime.close();
    await rm(dir, { recursive: true, force: true });
  }
});
export async function exampleArchive(extra: Record<string, string> = {}): Promise<Uint8Array> {
  return createDomainPackArchive(
    new Map(
      Object.entries({
        'manifest.json': JSON.stringify({
          id: 'local-guide',
          name: 'Local Guide',
          version: '1.0.0',
          description: 'Local guide',
          author: 'Contributors',
          license: 'MIT',
          supportedLanguages: ['en'],
          runtimeCompatibility: '^0.1.0 || ^0.2.0',
          defaultPolicies: { mode: 'lite' }
        }),
        'instructions.md': 'Use provided sources and cite [1].',
        LICENSE: 'MIT',
        'knowledge/guide.txt': 'The local runtime port is 4317.',
        'glossary.json': '[{"term":"FTS5","definition":"Full text search"}]',
        ...extra
      }).map(([name, content]) => [name, Buffer.from(content)])
    )
  );
}
async function setup() {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'lka-pack-'));
  const resource = { dir, runtime: new LocalKnowledgeRuntime({ dataDir: dir }) };
  resources.push(resource);
  return resource;
}
describe('Standalone Domain Pack SDK', () => {
  it('installs, answers offline, persists, exports the original archive, rebuilds and uninstalls in isolation', async () => {
    const resource = await setup();
    const runtime = resource.runtime;
    const other = runtime.createKnowledgeBase({ name: 'Personal documents' });
    const archive = await exampleArchive();
    const pack = await runtime.domainPacks.import(archive);
    const events: string[] = [];
    const unsubscribe = runtime.subscribeEvents((event) => events.push(event.type));
    const result = await runtime.ask({ agentId: pack.agentId!, question: 'local runtime port' });
    unsubscribe();
    expect(result.answer).toContain('4317');
    expect(result.citations[0]?.verified).toBe(true);
    expect(events).toContain('run_completed');
    expect(runtime.listDocuments(other.id)).toHaveLength(0);
    expect(Buffer.from(runtime.domainPacks.export(pack.id))).toEqual(Buffer.from(archive));
    await expect(runtime.domainPacks.import(archive)).rejects.toThrow(/already installed/);
    await runtime.domainPacks.rebuild(pack.id);
    runtime.close();
    resource.runtime = new LocalKnowledgeRuntime({ dataDir: resource.dir });
    expect(resource.runtime.domainPacks.list()).toHaveLength(1);
    await resource.runtime.domainPacks.uninstall(pack.id);
    expect(resource.runtime.domainPacks.list()).toHaveLength(0);
    expect(resource.runtime.listAgents()).toHaveLength(0);
    expect(resource.runtime.listKnowledgeBases().map((kb) => kb.id)).toEqual([other.id]);
  });
  it('rolls back partially imported documents on parsing failure and aborts without mutations', async () => {
    const { runtime } = await setup();
    await expect(
      runtime.domainPacks.import(await exampleArchive({ 'knowledge/bad.pdf': 'not a PDF' }))
    ).rejects.toThrow();
    expect(runtime.listKnowledgeBases()).toHaveLength(0);
    expect(runtime.repositories.documents.countAll()).toBe(0);
    expect(runtime.domainPacks.list()).toHaveLength(0);
    await expect(
      runtime.domainPacks.import(await exampleArchive(), { signal: AbortSignal.abort() })
    ).rejects.toThrow();
    expect(runtime.listKnowledgeBases()).toHaveLength(0);
  });
});
