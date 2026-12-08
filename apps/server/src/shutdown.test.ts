import { createServer } from 'node:http';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { expect, it, vi } from 'vitest';
import { LocalKnowledgeRuntime } from '@zinh8803/sdk';
import { closeServerRuntime } from './shutdown.js';

it('waits for background reindex before closing SQLite and preserves the completed job', async () => {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'lka-shutdown-'));
  const runtime = new LocalKnowledgeRuntime({ dataDir: directory });
  const server = createServer();
  const gate = Promise.withResolvers<void>();
  let shutdown: Promise<void> | undefined;
  try {
    await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
    const kb = runtime.createKnowledgeBase({ name: 'Shutdown' });
    const imported = await runtime.importDocumentBuffer({ knowledgeBaseId: kb.id, filename: 'guide.txt', content: Buffer.from('Alpha port 4317.') });
    const original = runtime.ingestion.reindexDocument.bind(runtime.ingestion);
    vi.spyOn(runtime.ingestion, 'reindexDocument').mockImplementation(async id => { await gate.promise; return original(id); });
    const job = runtime.enqueueReindexDocument(imported.document.id);
    const close = vi.spyOn(runtime, 'close');
    shutdown = closeServerRuntime(server, runtime);
    // Observe immediately so regressions do not become detached rejections.
    void shutdown.catch(() => {});
    await new Promise<void>(resolve => setImmediate(resolve));
    expect(server.listening).toBe(false);
    expect(close).not.toHaveBeenCalled();
    gate.resolve();
    await shutdown;
    expect(close).toHaveBeenCalledTimes(1);
    const reopened = new LocalKnowledgeRuntime({ dataDir: directory });
    try {
      expect(reopened.listIndexingJobs(kb.id).find(item => item.id === job.id)?.status).toBe('Completed');
      expect(reopened.repositories.chunks.listByDocument(kb.id, imported.document.id)).toHaveLength(1);
    } finally { reopened.close(); }
  } finally {
    gate.resolve();
    await shutdown?.catch(() => {});
    server.close();
    await runtime.drainIndexingQueue().catch(() => {});
    runtime.close();
    await rm(directory, { recursive: true, force: true });
  }
});
