import { expect, it } from 'vitest';
import { SqliteDatabaseManager } from '@zinh8803/storage';
import { CitationEngine } from '@zinh8803/citations';
import { EvidenceValidator } from '@zinh8803/validation';
import { OllamaChatProvider } from '@zinh8803/providers';
import { AgentRuntime } from './agent-runtime.js';

it.each(['valid', 'uncited', 'unseparated', 'no-source', 'many-sources', 'agent', 'missing-source'] as const)('separates expanded illustrations and enforces source evidence: %s', async kind => {
  const db = new SqliteDatabaseManager({ dbPath: ':memory:' });
  try {
    const repos = db.repositories;
    const kb = repos.knowledgeBases.create({ name: 'OOP', language: 'vi' });
    const doc = repos.documents.create({ knowledgeBaseId: kb.id, name: 'oop.txt', format: 'txt', sizeBytes: 80, sha256: 'oop', storagePath: 'oop', language: 'vi' });
    const text = 'Đóng gói bảo vệ trạng thái bên trong đối tượng. Xem [99] và [1].';
    const stored = repos.documents.finalizeIngestion({ documentId: doc.id, extractedText: text, chunks: Array.from({ length: ['many-sources', 'agent', 'missing-source'].includes(kind) ? 3 : 1 }, (_, index) => ({ chunkIndex: index, content: index === 2 ? 'Third source evidence [99].' : text, heading: null, pageNumber: null, startOffset: 0, endOffset: text.length, tokenCount: 20, embeddingModelVersion: null })) });
    const agent = repos.agents.create({ name: 'OOP', knowledgeBaseId: kb.id, mode: kind === 'agent' ? 'agent' : 'standard', language: 'vi', strictDomainMode: true, allowGeneralKnowledge: false, requireCitations: true });
    let calls = 0;
    const runtime = new AgentRuntime({ repositories: repos, citationEngine: new CitationEngine(repos.chunks), evidenceValidator: new EvidenceValidator(repos.chunks, new CitationEngine(repos.chunks)),
      retriever: { async retrieve(input) { return { query: input.query, normalizedQuery: input.query, mode: 'keyword', durationMs: 0, chunks: kind === 'no-source' ? [] : stored.map(chunk => ({ chunk, documentName: doc.name, score: 1, source: 'keyword' as const })) }; } },
      chatProvider: new OllamaChatProvider({ fetchFn: async (_url, init) => {
        calls++;
        const body = JSON.parse(String(init?.body)) as { messages: Array<{content: string}> };
        expect(body.messages[0]!.content).toContain('EXPANDED');
        expect(body.messages[0]!.content).not.toContain('STRICT GROUNDING');
        if (stored.length === 3) expect(body.messages.at(-1)?.content).toContain('Third source evidence');
        if (kind === 'missing-source') repos.documents.delete(doc.id);
        const content = kind === 'valid' ? 'Đóng gói bảo vệ trạng thái [1].\n<<<AI_EXPLANATION>>>\nUse BankAccount [2]. values[1]; matrix[0][2]; getItems()[3];\n```cs\nvar first = values[1];\n```' : kind === 'uncited' ? 'Unsupported foundation\n<<<AI_EXPLANATION>>>\nBankAccount' : 'Đóng gói [1]. BankAccount';
        return new Response(JSON.stringify({ message: { content }, done: true }) + '\n');
      } })
    });
    const tokens: string[] = [];
    const result = await runtime.ask({ agentId: agent.id, question: 'Ví dụ đóng gói?', answerStyle: 'expanded', onToken: token => tokens.push(token) });
    if (kind !== 'no-source' && kind !== 'missing-source') {
      expect(result.answer).toContain('Ví dụ do AI tạo');
      expect(result.answer).toContain('code chưa được chạy');
      if (kind === 'valid') expect(result.answer).toContain('values[1]');
      expect(result.answer.split('### Ví dụ do AI tạo')[1]).not.toContain('BankAccount [2]');
      expect(result.answer).toContain('Xem [99] và [1]');
      if (kind === 'valid') {
        expect(result.answer).toContain('values[1]; matrix[0][2]; getItems()[3]');
      }
      expect(result.citations).toHaveLength(stored.length);
      if (stored.length === 3) expect(result.answer).toContain('Third source evidence [99].');
      expect(repos.conversations.listMessages(result.conversationId).at(-1)?.content).toBe(result.answer);
    } else expect(result.answer).not.toContain('BankAccount');
    if (kind === 'no-source') expect(calls).toBe(0);
    else if (kind !== 'missing-source') expect(tokens).toEqual([]);
    expect(repos.agents.findById(agent.id)?.allowGeneralKnowledge).toBe(false);
    await expect(runtime.ask({ agentId: agent.id, question: 'example', answerStyle: 'expanded', modeOverride: 'lite' })).rejects.toThrow('Standard or Agent');
  } finally { db.close(); }
});
