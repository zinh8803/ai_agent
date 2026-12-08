import { expect, it } from 'vitest';
import { SqliteDatabaseManager } from '@zinh8803/storage';
import { CitationEngine } from '@zinh8803/citations';
import { AgentRuntime } from './agent-runtime.js';

it('retrieves with interpreted text in the same KB while persisting the original user question', async () => {
  const db = new SqliteDatabaseManager({ dbPath: ':memory:' });
  try {
    const repos = db.repositories;
    const kb = repos.knowledgeBases.create({ name: 'Flowers' });
    const agent = repos.agents.create({ name: 'Assistant', knowledgeBaseId: kb.id, mode: 'lite' });
    const queries: string[] = [];
    const runtime = new AgentRuntime({ repositories: repos, citationEngine: new CitationEngine(repos.chunks),
      questionInterpreter: { async interpret(input) {
        expect(input.useModel).toBe(false);
        return { question: 'tóm tắt luận văn', needsClarification: false };
      } },
      retriever: { async retrieve(input) {
        expect(input.knowledgeBaseId).toBe(kb.id);
        queries.push(input.query);
        return { query: input.query, normalizedQuery: input.query, mode: 'keyword', chunks: [], durationMs: 0 };
      } }
    });
    const result = await runtime.ask({ agentId: agent.id, question: 'tomtat luanvan' });
    expect(queries).toEqual(['tóm tắt luận văn']);
    expect(repos.conversations.listMessages(result.conversationId, 10)[0]?.content).toBe('tomtat luanvan');
    expect(repos.runs.findById(result.runId)?.question).toBe('tomtat luanvan');
    expect(repos.runs.listSteps(result.runId).some((step) => step.type === 'analyze')).toBe(true);
  } finally { db.close(); }
});
it('asks for clarification before retrieval for an ambiguous technical abbreviation', async () => {
  const db = new SqliteDatabaseManager({ dbPath: ':memory:' });
  try {
    const repos = db.repositories;
    const kb = repos.knowledgeBases.create({ name: 'Guide', language: 'vi' });
    const agent = repos.agents.create({ name: 'Assistant', knowledgeBaseId: kb.id, mode: 'standard', language: 'vi' });
    const runtime = new AgentRuntime({ repositories: repos, citationEngine: new CitationEngine(repos.chunks),
      questionInterpreter: { async interpret() { return { question: 'PT', needsClarification: true }; } },
      retriever: { async retrieve() { throw new Error('Must not retrieve guessed meaning'); } }
    });
    const result = await runtime.ask({ agentId: agent.id, question: 'PT là gì?' });
    expect(result.answer).toContain('viết rõ');
    expect(result.citations).toEqual([]);
    expect(result.status).toBe('Completed');
  } finally { db.close(); }
});
