import { expect, it } from 'vitest';
import { SqliteDatabaseManager } from '@zinh8803/storage';
import { CitationEngine } from '@zinh8803/citations';
import { OllamaChatProvider } from '@zinh8803/providers';
import { type ResponseEffort } from '@zinh8803/shared';
import { AgentRuntime } from './agent-runtime.js';

it.each<[ResponseEffort, number, number, number]>([
  ['low', 2, 4096, 512], ['medium', 5, 8192, 1024], ['high', 8, 16384, 2048], ['custom', 5, 6000, 700]
])('persists %s and applies its real retrieval/generation budgets', async (effort, topK, context, output) => {
  const db = new SqliteDatabaseManager({ dbPath: ':memory:' });
  try {
    const repos = db.repositories;
    const kb = repos.knowledgeBases.create({ name: 'Guide' });
    const doc = repos.documents.create({ knowledgeBaseId: kb.id, name: 'guide.txt', format: 'txt', sizeBytes: 40, sha256: 'guide', storagePath: 'guide', language: 'en' });
    const stored = repos.documents.finalizeIngestion({ documentId: doc.id, extractedText: 'The port is 4317.', chunks: [{ chunkIndex: 0, content: 'The port is 4317.', heading: null, pageNumber: null, startOffset: 0, endOffset: 17, tokenCount: 8, embeddingModelVersion: null }] });
    const created = repos.agents.create({ name: 'Guide', knowledgeBaseId: kb.id, contextLength: 6000, maxOutputTokens: 700 });
    expect(created.responseEffort).toBe('custom');
    repos.agents.update(created.id, { responseEffort: effort });
    expect(repos.agents.findById(created.id)?.responseEffort).toBe(effort);
    const runtime = new AgentRuntime({ repositories: repos, citationEngine: new CitationEngine(repos.chunks),
      retriever: { async retrieve(input) {
        expect(input.topK).toBe(topK);
        expect(input.knowledgeBaseId).toBe(kb.id);
        return { query: input.query, normalizedQuery: input.query, mode: 'keyword', durationMs: 0,
          chunks: [{ chunk: stored[0]!, documentName: doc.name, score: 1, source: 'keyword' }] };
      } },
      chatProvider: new OllamaChatProvider({ fetchFn: async (_url, init) => {
        const body = JSON.parse(String(init?.body)) as { options: { num_ctx: number; num_predict: number } };
        expect(body.options.num_ctx).toBe(context);
        expect(body.options.num_predict).toBe(output);
        return new Response(JSON.stringify({ message: { content: 'The port is 4317 [1].' }, done: true }) + '\n');
      } })
    });
    const result = await runtime.ask({ agentId: created.id, question: 'port?' });
    expect(result.citations).toHaveLength(1);
    expect(repos.agents.findById(created.id)?.maxOutputTokens).toBe(700);
    repos.agents.update(created.id, { responseEffort: 'custom' });
    const overridden = await runtime.ask({ agentId: created.id, question: 'port?', responseEffort: effort });
    expect(overridden.citations).toHaveLength(1);
    expect(repos.agents.findById(created.id)?.responseEffort).toBe('custom');
    expect(() => repos.agents.update(created.id, { responseEffort: 'invalid' as ResponseEffort })).toThrow();
  } finally { db.close(); }
});
