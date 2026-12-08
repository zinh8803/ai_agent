import { afterEach, describe, expect, it, vi } from 'vitest';
import { mkdtemp, rm, readFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { LocalKnowledgeRuntime, createDomainPackFromDirectory, type ChatProvider } from '@zinh8803/sdk';
import { fileURLToPath } from 'node:url';
import { createApp } from './app.js';
import { openServerRuntime } from './startup.js';

const resources: Array<{ runtime: LocalKnowledgeRuntime; dir: string }> = [];
afterEach(async () => {
  for (const item of resources.splice(0)) {
    item.runtime.close();
    await rm(item.dir, { recursive: true, force: true });
  }
});
async function setup(provider?: ChatProvider) {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'lka-api-'));
  const runtime = new LocalKnowledgeRuntime({
    dataDir: dir,
    dbPath: ':memory:',
    defaultSearchMode: 'keyword',
    chatProvider: provider
  });
  resources.push({ runtime, dir });
  return { runtime, dir, app: createApp(runtime) };
}
function json(method: string, body: unknown): RequestInit {
  return { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) };
}

describe('Phase 4 HTTP API', () => {
  it('requires the configured token before import, question and private-history access', async () => {
    const { runtime } = await setup();
    const app = createApp(runtime, { token: 'test-only-token-with-24-characters' });
    const kb = runtime.createKnowledgeBase({ name: 'Private KB marker' });
    const agent = runtime.createAgent({ name: 'Private', knowledgeBaseId: kb.id, mode: 'lite' });
    const askSpy = vi.spyOn(runtime, 'ask');
    const importSpy = vi.spyOn(runtime, 'importDocumentBuffer');
    for (const authorization of ['', 'Bearer wrong-token']) {
      const headers = { Authorization: authorization };
      for (const url of ['/api/knowledge-bases', '/api/conversations', '/api/runs/page']) {
        const response = await app.request(url, { headers });
        expect(response.status).toBe(401);
        expect(await response.text()).not.toContain('Private KB marker');
      }
      const request = json('POST', { question: 'private question' });
      expect((await app.request(`/api/agents/${agent.id}/stream`, { ...request, headers: { ...request.headers, ...headers } })).status).toBe(401);
      const form = new FormData(); form.set('file', new File(['secret'], 'private.txt'));
      expect((await app.request(`/api/knowledge-bases/${kb.id}/documents/import-stream`, { method: 'POST', headers, body: form })).status).toBe(401);
    }
    expect(askSpy).not.toHaveBeenCalled();
    expect(importSpy).not.toHaveBeenCalled();
    expect((await app.request('/api/knowledge-bases', { headers: { Authorization: 'Bearer test-only-token-with-24-characters' } })).status).toBe(200);
  });
  it('does not expose unexpected parser or filesystem errors in import SSE', async () => {
    const { app, runtime } = await setup();
    const kb = runtime.createKnowledgeBase({ name: 'Private' });
    vi.spyOn(runtime, 'importDocumentBuffer').mockRejectedValueOnce(new Error('C:/private/customer.txt SECRET_CONTENT'));
    const form = new FormData(); form.set('file', new File(['test'], 'source.txt'));
    const response = await app.request(`/api/knowledge-bases/${kb.id}/documents/import-stream`, { method: 'POST', body: form });
    const body = await response.text();
    expect(body).toContain('event: error');
    expect(body).not.toContain('PRIVATE');
    expect(body).not.toContain('SECRET_CONTENT');
    expect(body).not.toContain('customer.txt');
    expect(body).not.toContain('event: result');
  });
  it('rejects remote model endpoints without changing persisted settings', async () => {
    const { app, runtime } = await setup();
    for (const ollamaBaseUrl of ['https://example.com', 'http://192.168.1.20:11434', 'http://localhost/proxy']) {
      expect((await app.request('/api/system/settings', json('PATCH', { ollamaBaseUrl }))).status).toBe(400);
    }
    expect(runtime.repositories.settings.get('server')).toBeNull();
    expect((await app.request('/api/system/settings', json('PATCH', { ollamaBaseUrl: 'http://localhost:11434' }))).status).toBe(200);
  });
  it('blocks originless cross-site reads and uploads before accessing private data', async () => {
    const { app, runtime } = await setup();
    const kb = runtime.createKnowledgeBase({ name: 'Private' });
    for (const site of ['cross-site', 'same-site']) {
      const response = await app.request('/api/conversations', { headers: { 'Sec-Fetch-Site': site } });
      expect(response.status).toBe(403);
      expect(response.headers.get('Cache-Control')).toBe('no-store');
      const form = new FormData(); form.set('file', new File(['private text'], 'private.txt'));
      expect((await app.request(`/api/knowledge-bases/${kb.id}/documents/import-stream`, {
        method: 'POST', headers: { 'Sec-Fetch-Site': site }, body: form
      })).status).toBe(403);
    }
    expect(runtime.listDocuments(kb.id)).toHaveLength(0);
    expect((await app.request('/api/health', { headers: { Origin: 'http://localhost:5173', 'Sec-Fetch-Site': 'same-site' } })).status).toBe(200);
    const allowed = await app.request('/api/health', { headers: { 'Sec-Fetch-Site': 'same-origin' } });
    expect(allowed.status).toBe(200);
    expect(allowed.headers.get('Referrer-Policy')).toBe('no-referrer');
    expect(allowed.headers.get('Cross-Origin-Resource-Policy')).toBe('same-origin');
  });
  it('preserves expanded style through ask, regenerate and saved conversation', async () => {
    const { app, runtime } = await setup({ name: 'example-provider', async checkStatus() { throw new Error('unused'); }, async listModels() { return []; }, async hasModel() { return true; }, async pullModel() {}, async generate() { throw new Error('unused'); }, async *stream() { yield { token: 'Example: a private field and a public method.', done: true }; } });
    const kb = runtime.createKnowledgeBase({ name: 'OOP', language: 'en' });
    await runtime.importDocumentBuffer({ knowledgeBaseId: kb.id, filename: 'oop.txt', content: Buffer.from('Encapsulation protects internal state through methods.') });
    const agent = runtime.createAgent({ name: 'OOP', knowledgeBaseId: kb.id, mode: 'standard', language: 'en', strictDomainMode: false });
    const first = await app.request(`/api/agents/${agent.id}/ask`, json('POST', { question: 'Explain encapsulation and give an example', answerStyle: 'expanded' }));
    expect(first.status).toBe(200);
    const answer = await first.json();
    expect(answer.answer).toContain('AI-generated illustration');
    expect(answer.citations).toHaveLength(1);
    const regenerated = await app.request(`/api/conversations/${answer.conversationId}/regenerate`, json('POST', { answerStyle: 'expanded' }));
    expect(regenerated.status).toBe(200);
    expect((await regenerated.json()).answer).toContain('Example:');
    expect(runtime.repositories.conversations.listMessages(answer.conversationId).at(-1)?.content).toContain('AI-generated illustration');
    expect((await app.request(`/api/agents/${agent.id}/ask`, json('POST', { question: 'test', answerStyle: 'invalid' }))).status).toBe(400);
  });
  it('streams import stages and keeps historical citation scope after an agent changes KB', async () => {
    const { app, runtime } = await setup();
    const kb = runtime.createKnowledgeBase({ name: 'Original' });
    const other = runtime.createKnowledgeBase({ name: 'New' });
    const form = new FormData();
    form.set('file', new File(['A complete source passage for citation testing.'], 'source.txt'));
    const response = await app.request(`/api/knowledge-bases/${kb.id}/documents/import-stream`, { method: 'POST', body: form });
    const body = await response.text();
    expect(body).toContain('event: progress');
    expect(body).toContain('"percent":100');
    expect(body.indexOf('"stage":"complete"')).toBeLessThan(body.indexOf('event: result'));
    const doc = runtime.listDocuments(kb.id)[0]!;
    expect(doc.status).toBe('Ready');
    const chunk = runtime.repositories.chunks.listByDocument(kb.id, doc.id)[0]!;
    const agent = runtime.createAgent({ name: 'Moving agent', knowledgeBaseId: kb.id });
    const conversation = runtime.repositories.conversations.create(agent.id);
    const message = runtime.repositories.conversations.addMessage({ conversationId: conversation.id, role: 'assistant', content: 'Source [1]', tokenCount: 3 });
    // A legacy citation has no persisted KB field; recover it from its document.
    runtime.repositories.conversations.saveCitations(message.id, [{ citationIndex: 1, documentId: doc.id, documentName: doc.name, chunkId: chunk.id, heading: null, pageNumber: null, excerpt: chunk.content, verified: true }]);
    runtime.repositories.agents.update(agent.id, { knowledgeBaseId: other.id });
    const citation = runtime.repositories.conversations.listCitationsByMessage(message.id)[0]!;
    expect(citation.knowledgeBaseId).toBe(kb.id);
    expect((await app.request(`/api/documents/${doc.id}/source?knowledgeBaseId=${citation.knowledgeBaseId}&chunkId=${chunk.id}`)).status).toBe(200);
    expect((await app.request(`/api/documents/${doc.id}/source?knowledgeBaseId=${other.id}&chunkId=${chunk.id}`)).status).toBe(404);
    const duplicate = await app.request(`/api/knowledge-bases/${kb.id}/documents/import-stream`, { method: 'POST', body: form });
    const failed = await duplicate.text();
    expect(failed).toContain('event: error');
    expect(failed).not.toContain('event: result');
    expect(failed).not.toContain('"percent":100');
  });
  it('paginates all runs with stable ordering, bounds and backward compatibility', async () => {
    const { app, runtime } = await setup();
    expect(await (await app.request('/api/runs/page')).json()).toMatchObject({ items: [], total: 0, page: 1 });
    const kb = runtime.createKnowledgeBase({ name: 'History' });
    const agent = runtime.createAgent({ name: 'History', knowledgeBaseId: kb.id });
    for (let i = 0; i < 105; i++) runtime.repositories.runs.create({ agentId: agent.id, conversationId: null, mode: 'lite', question: `Question ${i}` });
    const ids: string[] = [];
    for (let page = 1; page <= 11; page++) {
      const result = await (await app.request(`/api/runs/page?page=${page}&pageSize=10`)).json();
      expect(result.total).toBe(105);
      expect(result.items).toHaveLength(page === 11 ? 5 : 10);
      ids.push(...result.items.map((run: { id: string }) => run.id));
    }
    expect(new Set(ids).size).toBe(105);
    expect(await (await app.request('/api/runs/page?page=999&pageSize=10')).json()).toMatchObject({ page: 11, total: 105 });
    expect(await (await app.request('/api/runs')).json()).toHaveLength(100);
    for (const query of ['page=0', 'page=-1', 'page=1.5', 'page=abc', 'pageSize=101', 'pageSize=0']) {
      expect((await app.request(`/api/runs/page?${query}`)).status).toBe(400);
    }
  });
  it('opens scoped source positions and quality warnings without exposing other KBs or stale chunks', async () => {
    const { app, runtime } = await setup();
    const kb = runtime.createKnowledgeBase({ name: 'Inspection' });
    const other = runtime.createKnowledgeBase({ name: 'Private' });
    const content = 'Sinh viên thực hiện: Lê Minh. Đây là đoạn tài liệu đủ dài để kiểm thử vị trí trích dẫn và việc cô lập kho kiến thức.';
    const imported = await runtime.importDocumentBuffer({ knowledgeBaseId: kb.id, filename: 'guide.txt', content: Buffer.from(content) });
    const duplicate = await runtime.importDocumentBuffer({ knowledgeBaseId: kb.id, filename: 'copy.txt', content: Buffer.from(`  ${content}\n`) });
    await runtime.importDocumentBuffer({ knowledgeBaseId: other.id, filename: 'secret.txt', content: Buffer.from(content) });
    const chunk = runtime.repositories.chunks.listByDocument(kb.id, imported.document.id)[0]!;
    const base = `/api/documents/${imported.document.id}`;
    const sourceUrl = `${base}/source?knowledgeBaseId=${kb.id}&chunkId=${chunk.id}`;
    const listSpy = vi.spyOn(runtime.repositories.documents, 'listByKnowledgeBase');
    const source = await (await app.request(sourceUrl)).json();
    expect(listSpy).not.toHaveBeenCalled();
    listSpy.mockRestore();
    expect(source.content).toBe(content);
    expect(source.startOffset).toBe(0);
    expect(source).not.toHaveProperty('storagePath');
    const qualityListSpy = vi.spyOn(runtime.repositories.documents, 'listByKnowledgeBase');
    const report = await (await app.request(`${base}/quality?knowledgeBaseId=${kb.id}`)).json();
    expect(qualityListSpy).not.toHaveBeenCalled();
    qualityListSpy.mockRestore();
    expect(report.duplicates).toEqual([{ documentId: duplicate.document.id, name: 'copy.txt' }]);
    expect((await app.request(`${base}/quality?knowledgeBaseId=${other.id}`)).status).toBe(404);
    expect((await app.request(`${base}/source?knowledgeBaseId=${other.id}&chunkId=${chunk.id}`)).status).toBe(404);
    expect((await app.request(`${base}/quality`)).status).toBe(400);
    await runtime.reindexDocument(imported.document.id);
    expect((await app.request(sourceUrl)).status).toBe(404);
  });
  it('installs, exports, rebuilds and removes a validated Domain Pack through HTTP', async () => {
    const { app, runtime } = await setup();
    const archive = await createDomainPackFromDirectory(
      fileURLToPath(new URL('../../../domain-packs/example/', import.meta.url))
    );
    const form = new FormData();
    form.set('file', new File([new Uint8Array(archive)], 'example.zip'));
    const imported = await app.request('/api/domain-packs/import', { method: 'POST', body: form });
    expect(imported.status).toBe(201);
    const pack = await imported.json();
    const listing = await (await app.request('/api/domain-packs')).json();
    expect(listing.supported).toBe(true);
    expect(listing.items).toHaveLength(1);
    const exported = await app.request(`/api/domain-packs/${pack.id}/export`);
    expect(exported.headers.get('Content-Type')).toBe('application/zip');
    expect(Buffer.from(await exported.arrayBuffer())).toEqual(Buffer.from(archive));
    expect(
      (await app.request(`/api/domain-packs/${pack.id}/rebuild`, json('POST', {}))).status
    ).toBe(200);
    expect((await app.request(`/api/domain-packs/${pack.id}`, { method: 'DELETE' })).status).toBe(
      200
    );
    expect(runtime.listKnowledgeBases()).toHaveLength(0);
    expect((await app.request(`/api/domain-packs/${pack.id}/export`)).status).toBe(404);
  });
  it('lists/tests models and streams ordered pull progress only after explicit consent', async () => {
    const { app, runtime } = await setup();
    vi.spyOn(runtime.chatProvider, 'listModels').mockResolvedValue([]);
    vi.spyOn(runtime.chatProvider, 'checkStatus').mockResolvedValue({
      available: false,
      baseUrl: 'http://127.0.0.1:11434',
      version: null,
      models: [],
      errorMessage: 'Offline',
      guidance: 'Start Ollama or use Lite Mode'
    });
    vi.spyOn(runtime.chatProvider, 'hasModel').mockResolvedValue(true);
    const pull = vi.spyOn(runtime.chatProvider, 'pullModel').mockImplementation(async (options) => {
      expect(options.confirmedByUser).toBe(true);
      options.onProgress?.('downloading', 1, 2);
      options.onProgress?.('success', 2, 2);
    });
    expect(await (await app.request('/api/models')).json()).toEqual([]);
    expect((await (await app.request('/api/models/status')).json()).available).toBe(false);
    expect(
      await (await app.request('/api/models/test', json('POST', { model: 'local' }))).json()
    ).toEqual({ available: true });
    expect((await app.request('/api/models/pull', json('POST', { model: 'local' }))).status).toBe(
      400
    );
    expect(pull).not.toHaveBeenCalled();
    const stream = await (
      await app.request(
        '/api/models/pull',
        json('POST', {
          model: 'local',
          confirmed: true
        })
      )
    ).text();
    expect(stream.indexOf('downloading')).toBeLessThan(stream.indexOf('success'));
    expect(stream.indexOf('success')).toBeLessThan(stream.indexOf('event: done'));
    expect(pull).toHaveBeenCalledOnce();
  });
  it('restores a staged snapshot at startup and preserves the pre-restore database', async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), 'lka-restore-'));
    const runtime = await openServerRuntime(dir);
    const resource = { runtime, dir };
    resources.push(resource);
    runtime.createKnowledgeBase({ name: 'Snapshot library' });
    const app = createApp(runtime);
    const backup = await app.request('/api/system/backup', json('POST', {}));
    await backup.arrayBuffer();
    runtime.createKnowledgeBase({ name: 'Created after backup' });
    expect(runtime.listKnowledgeBases()).toHaveLength(2);
    await app.request(
      '/api/system/restore',
      json('POST', {
        backupId: backup.headers.get('X-Backup-Id'),
        confirmed: true
      })
    );
    runtime.close();
    resource.runtime = await openServerRuntime(dir);
    expect(resource.runtime.listKnowledgeBases().map((kb) => kb.name)).toEqual([
      'Snapshot library'
    ]);
    await expect(readFile(path.join(dir, 'restore-pending.json'))).rejects.toThrow();
    const saved = new LocalKnowledgeRuntime({
      dataDir: dir,
      dbPath: path.join(dir, 'backups', 'before-restore.sqlite')
    });
    try {
      expect(saved.listKnowledgeBases()).toHaveLength(2);
    } finally {
      saved.close();
    }
  });
  it('runs the full library/agent/conversation lifecycle with verified citations and isolation', async () => {
    const { app, runtime } = await setup();
    const kb = await (
      await app.request('/api/knowledge-bases', json('POST', { name: 'Guide' }))
    ).json();
    const other = await (
      await app.request('/api/knowledge-bases', json('POST', { name: 'Other' }))
    ).json();
    const form = new FormData();
    form.set(
      'file',
      new File(['The local API port is 4317.'], 'guide.txt', { type: 'text/plain' })
    );
    const uploaded = await app.request(`/api/knowledge-bases/${kb.id}/documents`, {
      method: 'POST',
      body: form
    });
    expect(uploaded.status).toBe(201);
    const imported = await uploaded.json();
    expect(imported.document).not.toHaveProperty('storagePath');
    expect(
      (await app.request(`/api/documents/${imported.document.id}?knowledgeBaseId=${other.id}`))
        .status
    ).toBe(404);
    expect((await app.request(`/api/documents/${imported.document.id}`)).status).toBe(400);
    const reindex = await app.request(
      `/api/documents/${imported.document.id}/reindex?knowledgeBaseId=${kb.id}`,
      json('POST', {})
    );
    expect(reindex.status).toBe(202);
    await runtime.drainIndexingQueue();
    const jobs = await (await app.request(`/api/knowledge-bases/${kb.id}/jobs`)).json();
    expect(jobs[0].status).toBe('Completed');
    expect(
      (
        await (
          await app.request(
            `/api/documents/${imported.document.id}/chunks?knowledgeBaseId=${kb.id}`
          )
        ).json()
      ).length
    ).toBeGreaterThan(0);
    const agent = await (
      await app.request(
        '/api/agents',
        json('POST', { name: 'Local expert', knowledgeBaseId: kb.id, mode: 'lite', language: 'en' })
      )
    ).json();
    const answer = await (
      await app.request(`/api/agents/${agent.id}/ask`, json('POST', { question: 'API port' }))
    ).json();
    expect(answer.citations[0].verified).toBe(true);
    expect(answer.answer).toContain('4317');
    const streamed = await app.request(
      `/api/agents/${agent.id}/stream`,
      json('POST', { question: 'API port', conversationId: answer.conversationId })
    );
    expect(streamed.headers.get('Content-Type')).toContain('text/event-stream');
    expect(await streamed.text()).toContain('event: result');
    const messages = await (
      await app.request(`/api/conversations/${answer.conversationId}/messages`)
    ).json();
    expect(messages).toHaveLength(4);
    expect(messages[1].citations).toHaveLength(1);
    expect(
      (await app.request(`/api/conversations/${answer.conversationId}/export?format=markdown`))
        .status
    ).toBe(200);
    expect(
      (
        await app.request(
          `/api/conversations/${answer.conversationId}`,
          json('PATCH', { title: 'Saved' })
        )
      ).status
    ).toBe(200);
    const regeneratedResponse = await app.request(
      `/api/conversations/${answer.conversationId}/regenerate`,
      json('POST', { responseEffort: 'high', answerStyle: 'grounded' })
    );
    expect(regeneratedResponse.status).toBe(200);
    const regenerated = await regeneratedResponse.json();
    const regeneratedSteps = await (await app.request(`/api/runs/${regenerated.runId}/steps`)).json();
    expect(regeneratedSteps.find((step: { type: string }) => step.type === 'generate').payload.responseEffort).toBe('high');
    expect(regeneratedSteps.find((step: { type: string }) => step.type === 'generate').payload.answerStyle).toBe('grounded');
    expect(runtime.resolveAgent(agent.id).responseEffort).toBe('custom');
    expect((await app.request(`/api/agents/${agent.id}/ask`, json('POST', {
      question: 'port', responseEffort: 'invalid'
    }))).status).toBe(400);
    const steps = await (await app.request(`/api/runs/${answer.runId}/steps`)).json();
    expect(steps.some((step: { type: string }) => step.type === 'retrieve')).toBe(true);
    expect(
      (await app.request(`/api/agents/${agent.id}`, json('PATCH', { name: 'Updated' }))).status
    ).toBe(200);
    expect(
      (
        await app.request(`/api/documents/${imported.document.id}?knowledgeBaseId=${kb.id}`, {
          method: 'DELETE'
        })
      ).status
    ).toBe(200);
    const search = await (
      await app.request(`/api/knowledge-bases/${kb.id}/search`, json('POST', { query: 'API port' }))
    ).json();
    expect(search.chunks).toEqual([]);
    expect((await app.request(`/api/knowledge-bases/${kb.id}`, { method: 'DELETE' })).status).toBe(
      200
    );
  });
  it('validates inputs, origin/host/token and multipart body limits', async () => {
    const { app, runtime } = await setup();
    expect((await app.request('/api/agents', json('POST', {}))).status).toBe(400);
    expect(
      (
        await app.request('/api/knowledge-bases', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: '{'
        })
      ).status
    ).toBe(400);
    expect(
      (await app.request('/api/health', { headers: { Origin: 'https://evil.example' } })).status
    ).toBe(403);
    expect((await app.request('http://evil.example/api/health')).status).toBe(403);
    const preflight = await app.request('/api/agents', {
      method: 'OPTIONS',
      headers: { Origin: 'http://127.0.0.1:5173' }
    });
    expect(preflight.status).toBe(204);
    expect(preflight.headers.get('Access-Control-Allow-Origin')).toBe('http://127.0.0.1:5173');
    const secured = createApp(runtime, { token: 'secret' });
    expect((await secured.request('/api/health')).status).toBe(401);
    expect(
      (await secured.request('/api/health', { headers: { Authorization: 'Bearer secret' } })).status
    ).toBe(200);
    const tiny = createApp(runtime, { maxUploadBytes: 10 });
    expect(
      (await tiny.request('/api/knowledge-bases', json('POST', { name: 'Too large body' }))).status
    ).toBe(413);
    const kb = runtime.createKnowledgeBase({ name: 'A' });
    const bad = new FormData();
    bad.set('file', new File(['hello'], '../secret.txt'));
    expect(
      (await app.request(`/api/knowledge-bases/${kb.id}/documents`, { method: 'POST', body: bad }))
        .status
    ).toBe(400);
    expect(
      (await app.request('/api/models/pull', json('POST', { model: 'test', confirmed: false })))
        .status
    ).toBe(400);
    expect((await app.request('/api/domain-packs')).status).toBe(200);
    const emptyPack = new FormData();
    expect(
      (await app.request('/api/domain-packs/import', { method: 'POST', body: emptyPack })).status
    ).toBe(400);
  });
  it('persists settings, downloads snapshots, stages only known backup IDs and describes routes', async () => {
    const { app, dir } = await setup();
    expect(
      (
        await app.request(
          '/api/system/settings',
          json('PATCH', { chatModel: 'local-model', contextLength: 4096 })
        )
      ).status
    ).toBe(200);
    expect((await (await app.request('/api/system/settings')).json()).chatModel).toBe(
      'local-model'
    );
    expect((await app.request('/api/system/info')).status).toBe(200);
    const backup = await app.request('/api/system/backup', json('POST', {}));
    expect(backup.status).toBe(200);
    expect((await backup.arrayBuffer()).byteLength).toBeGreaterThan(100);
    const snapshots = await (await app.request('/api/system/backups')).json();
    expect(snapshots).toHaveLength(1);
    expect(
      (
        await app.request(
          '/api/system/restore',
          json('POST', { backupId: '../../x', confirmed: true })
        )
      ).status
    ).toBe(400);
    expect(
      (
        await app.request(
          '/api/system/restore',
          json('POST', { backupId: snapshots[0].id, confirmed: true })
        )
      ).status
    ).toBe(200);
    expect(
      JSON.parse(await readFile(path.join(dir, 'restore-pending.json'), 'utf8')).backupId
    ).toBe(snapshots[0].id);
    const spec = await (await app.request('/api/openapi.json')).json();
    expect(spec.openapi).toBe('3.0.3');
    expect(Object.keys(spec.paths).length).toBeGreaterThan(30);
    expect(
      spec.paths['/api/documents/{id}'].get.parameters.some(
        (parameter: { name: string }) => parameter.name === 'knowledgeBaseId'
      )
    ).toBe(true);
  });
  it('aborts model generation when an SSE reader disconnects', async () => {
    let aborted = false;
    const provider: ChatProvider = {
      name: 'test',
      async checkStatus() {
        throw new Error('unused');
      },
      async listModels() {
        return [];
      },
      async hasModel() {
        return true;
      },
      async pullModel() {},
      async generate() {
        throw new Error('unused');
      },
      async *stream(options) {
        yield { token: 'hello', done: false };
        await new Promise<void>((resolve) => {
          if (options.signal?.aborted) {
            aborted = true;
            resolve();
          } else
            options.signal?.addEventListener(
              'abort',
              () => {
                aborted = true;
                resolve();
              },
              { once: true }
            );
        });
      }
    };
    const { app, runtime } = await setup(provider);
    const kb = runtime.createKnowledgeBase({ name: 'A' });
    const agent = runtime.createAgent({
      name: 'Expert',
      knowledgeBaseId: kb.id,
      strictDomainMode: false,
      allowGeneralKnowledge: true,
      requireCitations: false
    });
    const response = await app.request(
      `/api/agents/${agent.id}/stream`,
      json('POST', { question: 'Tell me something' })
    );
    const reader = response.body!.getReader();
    expect((await reader.read()).done).toBe(false);
    await reader.cancel();
    await new Promise((resolve) => setTimeout(resolve, 30));
    expect(aborted).toBe(true);
    expect(runtime.repositories.runs.listRecent()[0]?.status).toBe('Cancelled');
  });
});
