import { expect, it } from 'vitest';
import { writeFileSync } from 'node:fs';
import { SqliteDatabaseManager } from '@zinh8803/storage';
import { Fts5KeywordRetriever, KeywordQueryRewriter } from '@zinh8803/retrieval';
import { CitationEngine } from '@zinh8803/citations';
import { DomainGuard } from '@zinh8803/domain';
import { EvidenceValidator } from '@zinh8803/validation';
import { ToolRegistry, registerReadTools } from '@zinh8803/tools';
import { ConversationMemory } from '@zinh8803/memory';
import { AgentRuntime } from '@zinh8803/core';
import type { ChatProvider } from '@zinh8803/shared';

it('evaluates bilingual retrieval, citations, refusal, tool execution and regeneration', async () => {
  const db = new SqliteDatabaseManager({ dbPath: ':memory:' });
  try {
    const repos = db.repositories;
    const kb = repos.knowledgeBases.create({ name: 'API', domain: 'API', language: 'en' });
    const fixtures = [
      { question: 'API port', answer: 'The API port is 4317.', name: 'port.txt' },
      { question: 'API mã hóa', answer: 'API sử dụng mã hóa TLS.', name: 'tls.txt' }
    ];
    for (const fixture of fixtures) {
      const doc = repos.documents.create({
        knowledgeBaseId: kb.id,
        name: fixture.name,
        format: 'txt',
        sha256: fixture.name,
        storagePath: fixture.name,
        sizeBytes: 50,
        language: 'en'
      });
      repos.documents.finalizeIngestion({
        documentId: doc.id,
        extractedText: fixture.answer,
        chunks: [
          {
            chunkIndex: 0,
            content: fixture.answer,
            heading: null,
            pageNumber: null,
            startOffset: 0,
            endOffset: fixture.answer.length,
            tokenCount: 10,
            embeddingModelVersion: null
          }
        ]
      });
    }
    // Deterministic fixture provider measures plumbing, not real model quality.
    let response = '';
    const provider: ChatProvider = {
      name: 'evaluation-fixture',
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
      async *stream() {
        yield { token: response, done: true };
      }
    };
    const citations = new CitationEngine(repos.chunks);
    const tools = new ToolRegistry();
    registerReadTools(tools, repos);
    const memory = new ConversationMemory(repos.conversations);
    const runtime = new AgentRuntime({
      repositories: repos,
      retriever: new Fts5KeywordRetriever({ repositories: repos }),
      citationEngine: citations,
      chatProvider: provider,
      domainGuard: new DomainGuard(),
      evidenceValidator: new EvidenceValidator(repos.chunks, citations),
      queryRewriter: new KeywordQueryRewriter(),
      toolRegistry: tools,
      memory
    });
    const agent = repos.agents.create({
      name: 'Expert',
      knowledgeBaseId: kb.id,
      mode: 'agent',
      language: 'en',
      enabledTools: ['search_knowledge']
    });
    let recall = 0;
    let correctCitations = 0;
    let correctAnswers = 0;
    const latencies: number[] = [];
    for (const fixture of fixtures) {
      const ranked = await new Fts5KeywordRetriever({ repositories: repos }).retrieve({
        knowledgeBaseId: kb.id,
        query: fixture.question
      });
      const index = ranked.chunks.findIndex((chunk) => chunk.documentName === fixture.name) + 1;
      // Tool evidence order is stable by SQLite ranking and matches retrieval.
      response = `${fixture.answer.replace(/\.$/u, '')} [${index}].`;
      const result = await runtime.ask({
        agentId: agent.id,
        question: fixture.question,
        toolCalls: []
      });
      recall += Number(result.retrievedChunks.some((chunk) => chunk.documentName === fixture.name));
      correctCitations += Number(
        result.citations.some(
          (citation) => citation.documentName === fixture.name && citation.verified
        )
      );
      correctAnswers += Number(result.answer.replace(/\s*\[\d+\]/gu, '').trim() === fixture.answer);
      latencies.push(result.durationMs);
      const before = repos.conversations
        .listMessages(result.conversationId)
        .filter((message) => message.role === 'user').length;
      await runtime.ask({
        agentId: agent.id,
        conversationId: result.conversationId,
        question: fixture.question,
        regenerate: true,
        toolCalls: []
      });
      expect(
        repos.conversations
          .listMessages(result.conversationId)
          .filter((message) => message.role === 'user')
      ).toHaveLength(before);
    }
    const out = await runtime.ask({ agentId: agent.id, question: 'Weather tomorrow?' });
    const insufficient = await runtime.ask({
      agentId: agent.id,
      question: 'API nonexistentfeature',
      toolCalls: []
    });
    await expect(
      runtime.ask({
        agentId: agent.id,
        question: 'API',
        toolCalls: Array.from({ length: 6 }, () => ({
          name: 'search_knowledge',
          input: { query: 'API' }
        }))
      })
    ).rejects.toThrow();
    expect(repos.runs.findById(out.runId)?.toolCallCount).toBe(1);
    const report = {
      kind: 'deterministic-fixture-not-model-benchmark',
      cases: fixtures.length,
      recallAt5: recall / fixtures.length,
      citationCorrectness: correctCitations / fixtures.length,
      answerCorrectness: correctAnswers / fixtures.length,
      outOfDomainRejection: Number(out.answer.includes('outside')),
      insufficientEvidenceHandling: Number(insufficient.insufficientEvidence),
      latencyMs: latencies,
      processPeakRssKiB: process.resourceUsage().maxRSS
    };
    writeFileSync(new URL('./report.json', import.meta.url), JSON.stringify(report, null, 2));
    expect(report.recallAt5).toBe(1);
    expect(report.citationCorrectness).toBe(1);
    expect(report.answerCorrectness).toBe(1);
    expect(report.outOfDomainRejection).toBe(1);
    expect(report.insufficientEvidenceHandling).toBe(1);
  } finally {
    db.close();
  }
});
