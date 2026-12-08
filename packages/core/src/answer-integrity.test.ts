import { expect, it } from 'vitest';
import { SqliteDatabaseManager } from '@zinh8803/storage';
import { CitationEngine } from '@zinh8803/citations';
import { OllamaChatProvider } from '@zinh8803/providers';
import { EvidenceValidator } from '@zinh8803/validation';
import { Fts5KeywordRetriever } from '@zinh8803/retrieval';
import { AgentRuntime } from './agent-runtime.js';

it.each(['ai làm luận văn này', 'ai hướng dẫn luận văn này'])('retrieves role evidence for %s without mixing knowledge bases', async (question) => {
  const db = new SqliteDatabaseManager({ dbPath: ':memory:' });
  try {
    const repos = db.repositories;
    const kb = repos.knowledgeBases.create({ name: 'Thesis', language: 'vi' });
    const foreign = repos.knowledgeBases.create({ name: 'Other thesis' });
    for (const [scope, content] of [
      [kb.id, 'Sinh viên thực hiện: Lê Minh. Giảng viên hướng dẫn: Trần An.'],
      [foreign.id, 'Tác giả: FOREIGN_AUTHOR. Giảng viên hướng dẫn: FOREIGN_SUPERVISOR.']
    ]) {
      const doc = repos.documents.create({ knowledgeBaseId: scope!, name: 'cover.txt', format: 'txt',
        sizeBytes: 100, sha256: scope!, storagePath: 'test', language: 'vi' });
      repos.documents.finalizeIngestion({ documentId: doc.id, extractedText: content!, chunks: [
        { chunkIndex: 0, content: content!, heading: null, pageNumber: null, startOffset: 0,
          endOffset: content!.length, tokenCount: 30, embeddingModelVersion: null }
      ] });
    }
    const agent = repos.agents.create({ name: 'Roles', knowledgeBaseId: kb.id, mode: 'standard', language: 'vi' });
    const runtime = new AgentRuntime({ repositories: repos, citationEngine: new CitationEngine(repos.chunks),
      retriever: new Fts5KeywordRetriever({ repositories: repos }),
      chatProvider: new OllamaChatProvider({ fetchFn: async (_url, init) => {
        const request = JSON.parse(String(init?.body)) as { messages: Array<{ content: string }> };
        const prompt = request.messages.map((message) => message.content).join('\n');
        expect(prompt).toContain('Sinh viên thực hiện: Lê Minh');
        expect(prompt).toContain('Giảng viên hướng dẫn: Trần An');
        expect(prompt).not.toContain('FOREIGN_AUTHOR');
        return new Response(JSON.stringify({ message: { content: 'Lê Minh [1].' }, done: true }) + '\n');
      } })
    });
    const result = await runtime.ask({ agentId: agent.id, question });
    expect(result.insufficientEvidence).toBe(false);
    expect(result.citations).toHaveLength(1);
    expect(repos.conversations.listMessages(result.conversationId, 10)[0]?.content).toBe(question);
  } finally { db.close(); }
});

it.each(['The port is 9999.', 'The port is 9999 [99].'])('falls back to actual source excerpts when required citations fail: %s', async (answer) => {
  const db = new SqliteDatabaseManager({ dbPath: ':memory:' });
  try {
    const repos = db.repositories;
    const kb = repos.knowledgeBases.create({ name: 'Guide', language: 'en' });
    const doc = repos.documents.create({ knowledgeBaseId: kb.id, name: 'guide.txt', format: 'txt',
      sizeBytes: 30, sha256: 'test', storagePath: 'test', language: 'en' });
    const chunks = repos.documents.finalizeIngestion({ documentId: doc.id, extractedText: 'The port is 4317.', chunks: [
      { chunkIndex: 0, content: 'The port is 4317.', heading: null, pageNumber: null, startOffset: 0,
        endOffset: 17, tokenCount: 5, embeddingModelVersion: null }
    ] });
    const agent = repos.agents.create({ name: 'Guide', knowledgeBaseId: kb.id, mode: 'standard', language: 'en', requireCitations: true });
    const runtime = new AgentRuntime({ repositories: repos, citationEngine: new CitationEngine(repos.chunks),
      retriever: { async retrieve({ query }) { return { query, normalizedQuery: query, mode: 'keyword',
        chunks: [{ chunk: chunks[0]!, documentName: doc.name, score: 1, source: 'keyword' }], durationMs: 0 }; } },
      chatProvider: new OllamaChatProvider({ fetchFn: async () => new Response(JSON.stringify({ message: { content: answer }, done: true }) + '\n') })
    });
    const result = await runtime.ask({ agentId: agent.id, question: 'port' });
    expect(result.answer).not.toContain('9999');
    expect(result.answer).toContain('4317');
    expect(result.answer).toContain('original source excerpts');
    expect(result.citations).toHaveLength(1);
    expect(result.citations[0]?.verified).toBe(true);
    expect(repos.conversations.listMessages(result.conversationId, 10).at(-1)?.content).toBe(result.answer);
  } finally { db.close(); }
});
it('does not generate an unsourced answer when citations are required even with general knowledge allowed', async () => {
  const db = new SqliteDatabaseManager({ dbPath: ':memory:' });
  try {
    const repos = db.repositories;
    const kb = repos.knowledgeBases.create({ name: 'Guide' });
    const agent = repos.agents.create({ name: 'Guide', knowledgeBaseId: kb.id, mode: 'standard',
      allowGeneralKnowledge: true, strictDomainMode: false, requireCitations: true });
    const runtime = new AgentRuntime({ repositories: repos, citationEngine: new CitationEngine(repos.chunks),
      retriever: { async retrieve({ query }) { return { query, normalizedQuery: query, mode: 'keyword', chunks: [], durationMs: 0 }; } },
      chatProvider: new OllamaChatProvider({ fetchFn: async () => { throw new Error('Generation must not run'); } })
    });
    const result = await runtime.ask({ agentId: agent.id, question: 'unknown' });
    expect(result.insufficientEvidence).toBe(true);
    expect(result.citations).toEqual([]);
  } finally { db.close(); }
});

it('does not block Standard summaries on numeric heuristics while still validating sources', async () => {
  const db = new SqliteDatabaseManager({ dbPath: ':memory:' });
  try {
    const repos = db.repositories;
    const kb = repos.knowledgeBases.create({ name: 'Thesis', language: 'en' });
    const content = 'The port is 4317. The port is 9999.';
    const doc = repos.documents.create({ knowledgeBaseId: kb.id, name: 'guide.txt', format: 'txt',
      sizeBytes: 50, sha256: 'numeric', storagePath: 'numeric', language: 'en' });
    const stored = repos.documents.finalizeIngestion({ documentId: doc.id, extractedText: content, chunks: [
      { chunkIndex: 0, content, heading: null, pageNumber: null, startOffset: 0, endOffset: content.length,
        tokenCount: 15, embeddingModelVersion: null }
    ] });
    const citationEngine = new CitationEngine(repos.chunks);
    const agent = repos.agents.create({ name: 'Summary', knowledgeBaseId: kb.id, mode: 'standard',
      strictDomainMode: true, requireCitations: true, language: 'en' });
    const runtime = new AgentRuntime({ repositories: repos, citationEngine,
      evidenceValidator: new EvidenceValidator(repos.chunks, citationEngine),
      retriever: { async retrieve({ query }) { expect(query).toBe('Thesis mục tiêu phạm vi kết quả kết luận'); return { query, normalizedQuery: query, mode: 'keyword',
        chunks: [{ chunk: stored[0]!, documentName: doc.name, score: 1, source: 'keyword' }], durationMs: 0 }; } },
      chatProvider: new OllamaChatProvider({ fetchFn: async () => new Response(JSON.stringify({
        message: { content: 'The source gives two different ports and needs clarification [1].' }, done: true
      }) + '\n') })
    });
    const result = await runtime.ask({ agentId: agent.id, question: 'Tóm tắt những ý chính' });
    expect(result.insufficientEvidence).toBe(false);
    expect(result.answer).toContain('two different ports');
    expect(result.citations).toHaveLength(1);
  } finally { db.close(); }
});
