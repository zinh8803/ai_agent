import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { CitationEngine } from '@zinh8803/citations';
import { DomainGuard } from '@zinh8803/domain';
import { EvidenceValidator } from '@zinh8803/validation';
import { Fts5KeywordRetriever } from '@zinh8803/retrieval';
import {
  type ChatCompletionOptions,
  type ChatCompletionResult,
  type ChatProvider,
  type ChatStreamDelta,
  ExecutionCancelledError,
  type ModelInfo,
  type OllamaStatus
} from '@zinh8803/shared';
import { SqliteDatabaseManager } from '@zinh8803/storage';
import { AgentRuntime } from './index.js';

class MockChatProvider implements ChatProvider {
  public readonly name = 'mock-ollama';
  public lastPromptMessages: ChatCompletionOptions['messages'] = [];

  constructor(
    private readonly responseTokens: string[],
    private readonly tokenDelayMs = 0
  ) {}

  public async checkStatus(): Promise<OllamaStatus> {
    return {
      available: true,
      baseUrl: 'http://127.0.0.1:11434',
      version: '0.6.2',
      models: [],
      errorMessage: null,
      guidance: null
    };
  }

  public async listModels(): Promise<ModelInfo[]> {
    return [];
  }

  public async hasModel(): Promise<boolean> {
    return true;
  }

  public async pullModel(): Promise<void> {}

  public async generate(options: ChatCompletionOptions): Promise<ChatCompletionResult> {
    this.lastPromptMessages = options.messages;
    return {
      content: this.responseTokens.join(''),
      model: options.model,
      promptTokens: 50,
      completionTokens: 15,
      durationMs: 10
    };
  }

  public async *stream(
    options: ChatCompletionOptions
  ): AsyncGenerator<ChatStreamDelta, void, unknown> {
    this.lastPromptMessages = options.messages;
    for (const tok of this.responseTokens) {
      if (options.signal?.aborted) {
        throw new ExecutionCancelledError();
      }
      if (this.tokenDelayMs > 0) {
        await new Promise((r) => setTimeout(r, this.tokenDelayMs));
      }
      if (options.signal?.aborted) {
        throw new ExecutionCancelledError();
      }
      yield { token: tok, done: false };
    }
    yield { token: '', done: true, promptTokens: 64, completionTokens: 18 };
  }
}

describe('@zinh8803/core', () => {
  let dbManager: SqliteDatabaseManager;

  beforeEach(() => {
    dbManager = new SqliteDatabaseManager({ dbPath: ':memory:' });
  });

  afterEach(() => {
    dbManager.close();
  });

  it('enforces domain decisions offline and persists observable steps without invoking the model', async () => {
    const repos = dbManager.repositories;
    const kb = repos.knowledgeBases.create({ name: 'Yii2 Guide', domain: 'Yii2', language: 'en' });
    const agent = repos.agents.create({
      name: 'Expert',
      knowledgeBaseId: kb.id,
      language: 'en',
      strictDomainMode: true,
      allowGeneralKnowledge: true
    });
    let retrievalCalls = 0;
    const runtime = new AgentRuntime({
      repositories: repos,
      domainGuard: new DomainGuard(),
      citationEngine: new CitationEngine(repos.chunks),
      retriever: {
        async retrieve(options) {
          retrievalCalls++;
          return {
            query: options.query,
            normalizedQuery: options.query,
            mode: 'keyword',
            chunks: [],
            durationMs: 0
          };
        }
      }
    });
    const greeting = await runtime.ask({ agentId: agent.id, question: 'Hello!' });
    expect(greeting.answer).toContain('Hello!');
    expect(greeting.insufficientEvidence).toBe(false);
    expect(retrievalCalls).toBe(0);
    const clarification = await runtime.ask({ agentId: agent.id, question: 'Help me' });
    expect(clarification.answer).toContain('clarify');
    expect(retrievalCalls).toBe(0);
    const rejected = await runtime.ask({
      agentId: agent.id,
      question: 'Weather forecast tomorrow?'
    });
    expect(rejected.answer).toContain('outside my current knowledge scope');
    expect(rejected.citations).toEqual([]);
    const missing = await runtime.ask({ agentId: agent.id, question: 'Yii2 routing' });
    expect(missing.insufficientEvidence).toBe(true);
    expect(retrievalCalls).toBe(2);
    expect(
      repos.runs
        .listSteps(rejected.runId)
        .some((step) => step.type === 'analyze' && step.payload.classification === 'out_of_domain')
    ).toBe(true);
  });

  it('bounds Agent retrieval to three attempts and stops repeated rewrites', async () => {
    const repos = dbManager.repositories;
    const kb = repos.knowledgeBases.create({ name: 'Guide' });
    const agent = repos.agents.create({
      name: 'Expert',
      knowledgeBaseId: kb.id,
      mode: 'agent',
      maxRetrievalAttempts: 10
    });
    const citationEngine = new CitationEngine(repos.chunks);
    let calls = 0;
    const runtime = new AgentRuntime({
      repositories: repos,
      citationEngine,
      evidenceValidator: new EvidenceValidator(repos.chunks, citationEngine),
      queryRewriter: {
        async rewrite({ previousQueries }) {
          return `query ${previousQueries.length}`;
        }
      },
      retriever: {
        async retrieve({ query }) {
          calls++;
          return { query, normalizedQuery: query, mode: 'keyword', chunks: [], durationMs: 0 };
        }
      }
    });
    const result = await runtime.ask({ agentId: agent.id, question: 'missing topic' });
    expect(calls).toBe(3);
    expect(result.insufficientEvidence).toBe(true);
    expect(repos.runs.findById(result.runId)?.retrievalAttempts).toBe(3);
    const repeated = new AgentRuntime({
      repositories: repos,
      citationEngine,
      queryRewriter: {
        async rewrite() {
          return ' MISSING   TOPIC ';
        }
      },
      retriever: {
        async retrieve({ query }) {
          calls++;
          return { query, normalizedQuery: query, mode: 'keyword', chunks: [], durationMs: 0 };
        }
      }
    });
    await repeated.ask({ agentId: agent.id, question: 'missing topic' });
    expect(calls).toBe(4);
  });

  it('recovers evidence after rewriting and withholds unsupported Agent output', async () => {
    const repos = dbManager.repositories;
    const kb = repos.knowledgeBases.create({ name: 'Guide' });
    const doc = repos.documents.create({
      knowledgeBaseId: kb.id,
      name: 'guide.txt',
      format: 'txt',
      sizeBytes: 50,
      sha256: 'agent-test',
      storagePath: 'guide.txt',
      language: 'en'
    });
    const content = 'The API port is 4317.';
    repos.documents.finalizeIngestion({
      documentId: doc.id,
      extractedText: content,
      chunks: [
        {
          chunkIndex: 0,
          content,
          heading: null,
          pageNumber: null,
          startOffset: 0,
          endOffset: content.length,
          tokenCount: 8,
          embeddingModelVersion: null
        }
      ]
    });
    const search = new Fts5KeywordRetriever({ repositories: repos });
    const evidence = await search.retrieve({ knowledgeBaseId: kb.id, query: 'API port' });
    const agent = repos.agents.create({
      name: 'Expert',
      knowledgeBaseId: kb.id,
      mode: 'agent',
      language: 'en'
    });
    const citationEngine = new CitationEngine(repos.chunks);
    const validator = new EvidenceValidator(repos.chunks, citationEngine);
    expect(
      validator.beforeGeneration({
        knowledgeBaseId: 'foreign',
        question: 'port',
        chunks: evidence.chunks
      }).sufficient
    ).toBe(false);
    expect(
      validator.beforeGeneration({
        knowledgeBaseId: kb.id,
        question: 'port',
        chunks: evidence.chunks.map((item) => ({
          ...item,
          chunk: { ...item.chunk, content: 'Forged content' }
        }))
      }).sufficient
    ).toBe(false);
    expect(
      validator.afterGeneration({
        knowledgeBaseId: kb.id,
        question: 'port',
        chunks: evidence.chunks,
        answer: 'The API port is 4317 [99].'
      }).supported
    ).toBe(false);
    expect(
      validator.afterGeneration({
        knowledgeBaseId: kb.id,
        question: 'port',
        chunks: evidence.chunks,
        answer: 'The API port is 4317.'
      }).supported
    ).toBe(false);
    const createRuntime = (answer: string): AgentRuntime =>
      new AgentRuntime({
        repositories: repos,
        citationEngine,
        evidenceValidator: validator,
        queryRewriter: {
          async rewrite() {
            return 'API port';
          }
        },
        retriever: {
          async retrieve(options) {
            return options.query === 'unknown'
              ? {
                  query: options.query,
                  normalizedQuery: options.query,
                  mode: 'keyword',
                  chunks: [],
                  durationMs: 0
                }
              : evidence;
          }
        },
        chatProvider: new MockChatProvider([answer])
      });
    const good = await createRuntime('The API port is 4317 [1].').ask({
      agentId: agent.id,
      question: 'unknown'
    });
    expect(good.insufficientEvidence).toBe(false);
    expect(good.citations).toHaveLength(1);
    expect(repos.runs.findById(good.runId)?.retrievalAttempts).toBe(2);
    const tokens: string[] = [];
    const bad = await createRuntime('The API port is 9999 [1].').ask({
      agentId: agent.id,
      question: 'API port',
      onToken: (token) => tokens.push(token)
    });
    expect(bad.insufficientEvidence).toBe(true);
    expect(tokens.join('')).not.toContain('9999');
    expect(bad.citations).toEqual([]);
  });

  it('cancels a stuck rewrite and times out an adapter that ignores AbortSignal', async () => {
    const repos = dbManager.repositories;
    const kb = repos.knowledgeBases.create({ name: 'Guide' });
    const agent = repos.agents.create({ name: 'Expert', knowledgeBaseId: kb.id, mode: 'agent' });
    const controller = new AbortController();
    const runtime = new AgentRuntime({
      repositories: repos,
      citationEngine: new CitationEngine(repos.chunks),
      queryRewriter: {
        rewrite() {
          controller.abort();
          return new Promise(() => {});
        }
      },
      retriever: {
        async retrieve({ query }) {
          return { query, normalizedQuery: query, mode: 'keyword', chunks: [], durationMs: 0 };
        }
      }
    });
    await expect(
      runtime.ask({ agentId: agent.id, question: 'missing', signal: controller.signal })
    ).rejects.toBeInstanceOf(ExecutionCancelledError);
    const stuck = new AgentRuntime({
      repositories: repos,
      citationEngine: new CitationEngine(repos.chunks),
      defaultMaxExecutionTimeMs: 20,
      retriever: {
        retrieve() {
          return new Promise(() => {});
        }
      }
    });
    await expect(stuck.ask({ agentId: agent.id, question: 'missing' })).rejects.toMatchObject({
      code: 'EXECUTION_TIMEOUT'
    });
  });

  it.each(['cancel', 'timeout'])('bounds a stalled chat stream on %s and releases the run slot', async (mode) => {
    const repos = dbManager.repositories;
    const kb = repos.knowledgeBases.create({ name: 'Stream lifecycle' });
    const agent = repos.agents.create({ name: 'Stream', knowledgeBaseId: kb.id,
      strictDomainMode: false, allowGeneralKnowledge: true, requireCitations: false });
    const controller = new AbortController();
    const provider = new MockChatProvider([]);
    provider.stream = async function* () {
      if (mode === 'cancel') controller.abort();
      await new Promise<void>(() => {});
      yield { token: 'never', done: false };
    };
    const runtime = new AgentRuntime({ repositories: repos, chatProvider: provider,
      citationEngine: new CitationEngine(repos.chunks), defaultMaxExecutionTimeMs: 20,
      retriever: new Fts5KeywordRetriever({ repositories: repos }) });
    await expect(runtime.ask({ agentId: agent.id, question: 'hello', signal: controller.signal }))
      .rejects.toMatchObject({ code: mode === 'cancel' ? 'EXECUTION_CANCELLED' : 'EXECUTION_TIMEOUT' });
    const next = await runtime.ask({ agentId: agent.id, question: 'offline', modeOverride: 'lite' });
    expect(next.status).toBe('Completed');
  }, 1000);

  it('executes Standard Mode RAG with anti-prompt-injection context, streaming, and verified citations', async () => {
    const { knowledgeBases, documents, agents, chunks, runs } = dbManager.repositories;
    const kb = knowledgeBases.create({ name: 'Yii2 Docs', domain: 'PHP Yii2', language: 'vi' });
    const doc = documents.create({
      knowledgeBaseId: kb.id,
      name: 'yii2-security.md',
      format: 'md',
      sizeBytes: 300,
      sha256: 'hash-sec',
      storagePath: 'documents/kb/yii2-security.md',
      language: 'vi'
    });

    documents.finalizeIngestion({
      documentId: doc.id,
      extractedText:
        'Sử dụng Yii::$app->security->generatePasswordHash($password) để băm mật khẩu.',
      chunks: [
        {
          chunkIndex: 0,
          content:
            'Sử dụng Yii::$app->security->generatePasswordHash($password) để băm mật khẩu an toàn bằng bcrypt.',
          heading: 'Băm mật khẩu',
          pageNumber: null,
          startOffset: 0,
          endOffset: 97,
          tokenCount: 24,
          embeddingModelVersion: null
        }
      ]
    });

    const agent = agents.create({
      name: 'Yii2 Helper',
      knowledgeBaseId: kb.id,
      model: 'qwen3:4b',
      strictDomainMode: true,
      requireCitations: true
    });

    const mockProvider = new MockChatProvider([
      'Bạn dùng hàm `generatePasswordHash` ',
      'để băm mật khẩu an toàn [1].'
    ]);

    const runtime = new AgentRuntime({
      repositories: dbManager.repositories,
      retriever: new Fts5KeywordRetriever({ repositories: dbManager.repositories }),
      citationEngine: new CitationEngine(chunks),
      chatProvider: mockProvider
    });

    const streamedTokens: string[] = [];
    const result = await runtime.ask({
      agentId: agent.id,
      question: 'Làm sao băm mật khẩu password trong Yii2?',
      onToken: (t) => streamedTokens.push(t)
    });

    expect(streamedTokens.length).toBe(2);
    // Hallucinated [99] stripped, real [1] verified!
    expect(result.answer).toBe('Bạn dùng hàm `generatePasswordHash` để băm mật khẩu an toàn [1].');
    expect(result.citations).toHaveLength(1);
    expect(result.citations[0]?.documentName).toBe('yii2-security.md');
    expect(result.insufficientEvidence).toBe(false);

    // Check anti-injection system prompt & source wrapping
    expect(mockProvider.lastPromptMessages[0]?.content).toContain('PROMPT INJECTION');
    expect(mockProvider.lastPromptMessages[1]?.content).toContain('<source index="1"');

    // Run audit log recorded steps cleanly
    expect(runs.findById(result.runId)?.status).toBe('Completed');
    expect(runs.listSteps(result.runId).map((s) => s.type)).toEqual([
      'retrieve',
      'evaluate',
      'generate',
      'validate'
    ]);
  });

  it('works completely without Ollama in Lite Mode and reports insufficient knowledge when empty', async () => {
    const { knowledgeBases, documents, agents, chunks } = dbManager.repositories;
    const kb = knowledgeBases.create({ name: 'FAQ KB', language: 'vi' });
    const doc = documents.create({
      knowledgeBaseId: kb.id,
      name: 'faq.txt',
      format: 'txt',
      sizeBytes: 120,
      sha256: 'faq-1',
      storagePath: 'documents/kb/faq.txt',
      language: 'vi'
    });

    documents.finalizeIngestion({
      documentId: doc.id,
      extractedText: 'Cổng mặc định của REST API là 4317.',
      chunks: [
        {
          chunkIndex: 0,
          content: 'Cổng mặc định của REST API là 4317.',
          heading: null,
          pageNumber: null,
          startOffset: 0,
          endOffset: 35,
          tokenCount: 10,
          embeddingModelVersion: null
        }
      ]
    });

    const agent = agents.create({
      name: 'Lite Agent',
      knowledgeBaseId: kb.id,
      mode: 'lite'
    });

    const runtime = new AgentRuntime({
      repositories: dbManager.repositories,
      retriever: new Fts5KeywordRetriever({ repositories: dbManager.repositories }),
      citationEngine: new CitationEngine(chunks)
      // Notice: NO chatProvider passed at all!
    });

    const liteHit = await runtime.ask({
      agentId: agent.id,
      question: 'Cổng mặc định của REST API là bao nhiêu?'
    });
    expect(liteHit.answer).toContain('4317');
    expect(liteHit.citations).toHaveLength(1);
    expect(liteHit.insufficientEvidence).toBe(false);

    const noMatch = await runtime.ask({
      agentId: agent.id,
      question: 'Dự báo thời tiết ngày mai tại sao Hỏa?'
    });
    expect(noMatch.insufficientEvidence).toBe(true);
    expect(noMatch.citations).toHaveLength(0);
    expect(noMatch.answer).toContain('Không tìm thấy đủ thông tin');
  });

  it('cancels in-flight execution cleanly via AbortSignal and marks run Cancelled', async () => {
    const { knowledgeBases, documents, agents, chunks, runs } = dbManager.repositories;
    const kb = knowledgeBases.create({ name: 'Cancel KB' });
    const doc = documents.create({
      knowledgeBaseId: kb.id,
      name: 'doc.txt',
      format: 'txt',
      sizeBytes: 80,
      sha256: 'c-1',
      storagePath: 'documents/kb/doc.txt',
      language: 'en'
    });
    documents.finalizeIngestion({
      documentId: doc.id,
      extractedText: 'Cancellation test keyword.',
      chunks: [
        {
          chunkIndex: 0,
          content: 'Cancellation test keyword.',
          heading: null,
          pageNumber: null,
          startOffset: 0,
          endOffset: 26,
          tokenCount: 4,
          embeddingModelVersion: null
        }
      ]
    });

    const agent = agents.create({ name: 'Slow Agent', knowledgeBaseId: kb.id });
    const slowProvider = new MockChatProvider(['Part 1 ', 'Part 2 ', 'Part 3'], 40);

    const runtime = new AgentRuntime({
      repositories: dbManager.repositories,
      retriever: new Fts5KeywordRetriever({ repositories: dbManager.repositories }),
      citationEngine: new CitationEngine(chunks),
      chatProvider: slowProvider
    });

    const abortController = new AbortController();
    await expect(
      runtime.ask({
        agentId: agent.id,
        question: 'Cancellation test',
        signal: abortController.signal,
        onToken: () => abortController.abort()
      })
    ).rejects.toThrow(ExecutionCancelledError);

    const recentRuns = runs.listRecent(1);
    expect(recentRuns[0]?.status).toBe('Cancelled');
  });
});
