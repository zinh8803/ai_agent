import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { expect, it, vi } from 'vitest';
import { LocalKnowledgeRuntime } from './index.js';

it('keeps SQLite open until background indexing settles', async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'lka-close-'));
  const runtime = new LocalKnowledgeRuntime({ dataDir: dir });
  const gate = Promise.withResolvers<void>();
  try {
    const kb = runtime.createKnowledgeBase({ name: 'Lifecycle' });
    const imported = await runtime.importDocumentBuffer({
      knowledgeBaseId: kb.id, filename: 'science.txt',
      content: Buffer.from('Water freezes at zero degrees Celsius at standard pressure.')
    });
    const original = runtime.ingestion.reindexDocument.bind(runtime.ingestion);
    vi.spyOn(runtime.ingestion, 'reindexDocument').mockImplementation(async id => {
      await gate.promise;
      return original(id);
    });
    const job = runtime.enqueueReindexDocument(imported.document.id);
    expect(() => runtime.close()).toThrow(/await drainIndexingQueue/);
    expect(runtime.listKnowledgeBases()).toHaveLength(1);
    gate.resolve();
    await runtime.drainIndexingQueue();
    expect(runtime.listIndexingJobs(kb.id).find(item => item.id === job.id)?.status).toBe('Completed');
    runtime.close();
    runtime.close();
  } finally {
    gate.resolve();
    await runtime.drainIndexingQueue().catch(() => {});
    runtime.close();
    await rm(dir, { recursive: true, force: true });
  }
});

it('observes detached worker failures and lets drain report repository errors', async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'lka-worker-'));
  const runtime = new LocalKnowledgeRuntime({ dataDir: dir });
  try {
    const kb = runtime.createKnowledgeBase({ name: 'Worker failure' });
    const claim = vi.spyOn(runtime.repositories.indexingJobs, 'claimNextPending')
      .mockImplementation(() => { throw new Error('database unavailable'); });
    runtime.enqueueRebuildVectors(kb.id);
    await expect(runtime.drainIndexingQueue()).rejects.toThrow('database unavailable');
    runtime.enqueueRebuildVectors(kb.id);
    // Give unhandled-rejection reporting a turn; Vitest fails if one escapes.
    await new Promise<void>(resolve => setImmediate(resolve));
    expect(runtime.indexingQueue.isProcessing).toBe(false);
    claim.mockRestore();
  } finally {
    runtime.close();
    await rm(dir, { recursive: true, force: true });
  }
});
