import { ToolRegistry, registerReadTools } from '@zinh8803/tools';
import { ConversationMemory } from '@zinh8803/memory';
import { EvidenceValidator } from '@zinh8803/validation';
import path from 'node:path';
import { CitationEngine, buildSourceContext } from '@zinh8803/citations';
import { AgentRuntime } from '@zinh8803/core';
import { DomainGuard, QuestionInterpreter } from '@zinh8803/domain';
import {
  BackgroundIndexingQueue,
  inspectDocumentQuality,
  DocumentIngestionService,
  type IngestBufferInput,
  type IngestResult,
  type RebuildVectorsResult
} from '@zinh8803/knowledge';
import { OllamaChatProvider, OllamaEmbeddingProvider, ComfyUiImageProvider } from '@zinh8803/providers';
import { ImageGenerationService } from './image-generation.js';
import { HybridRetriever, TermCoverageReranker, KeywordQueryRewriter } from '@zinh8803/retrieval';
import {
  type Agent,
  type AskOptions,
  type AskResult,
  type ChatProvider,
  type ChunkingConfig,
  ConsoleLogger,
  type Conversation,
  type CreateAgentInput,
  type CreateKnowledgeBaseInput,
  type Document,
  type DomainGuardPort,
  type EvidenceValidatorPort,
  type QueryRewriterPort,
  type QuestionInterpreterPort,
  type EmbeddingProvider,
  type IndexingJob,
  type KnowledgeBase,
  type LanguageCode,
  type LogLevel,
  type Logger,
  type Message,
  NoopLogger,
  NotFoundError,
  type OllamaStatus,
  type PullModelOptions,
  type Reranker,
  type RetrievalOptions,
  type RetrievalResult,
  type RuntimeEventListener,
  type SearchMode,
  type StorageRepositories
} from '@zinh8803/shared';
import { LocalFileStorage, SqliteDatabaseManager } from '@zinh8803/storage';
import { DomainPackService } from './domain-packs.js';

export interface LocalKnowledgeRuntimeConfig {
  /** Optional local image engine, independent from Ollama and knowledge retrieval. */
  imageProvider?: import('@zinh8803/shared').ImageGenerationProvider;
  comfyUiBaseUrl?: string;
  /** Base directory for SQLite DB and uploaded files. Defaults to LKA_DATA_DIR or ./.lka-data */
  dataDir?: string;
  /** Override SQLite path (e.g. ':memory:' for ephemeral/testing instances) */
  dbPath?: string;
  /** Loopback-only Ollama endpoint. Defaults to LKA_OLLAMA_BASE_URL or http://127.0.0.1:11434. */
  ollamaBaseUrl?: string;
  /** Inject a custom ChatProvider implementation */
  chatProvider?: ChatProvider;
  /** Override the offline lexical domain policy. */
  domainGuard?: DomainGuardPort;
  evidenceValidator?: EvidenceValidatorPort;
  queryRewriter?: QueryRewriterPort;
  questionInterpreter?: QuestionInterpreterPort;
  /** Inject a custom EmbeddingProvider implementation */
  embeddingProvider?: EmbeddingProvider;
  /** Default embedding model name (default: bge-m3) */
  defaultEmbeddingModel?: string;
  /** Default retrieval search mode (default: hybrid) */
  defaultSearchMode?: SearchMode;
  /** Enable local reranking on retrieved candidates (default: true) */
  enableReranking?: boolean;
  /** Inject a custom Reranker */
  reranker?: Reranker;
  /** Chunking configuration */
  chunking?: Partial<ChunkingConfig>;
  /** Maximum execution timeout in ms (default 120000) */
  maxExecutionTimeMs?: number;
  /** Maximum concurrent runs (default 1) */
  maxConcurrentRuns?: number;
  /** Log level (default 'silent' for embedded SDK, configurable) */
  logLevel?: LogLevel;
  logger?: Logger;
}

export class LocalKnowledgeRuntime {
  public readonly images: ImageGenerationService;
  public getDocumentSource(knowledgeBaseId: string, documentId: string, chunkId: string) {
    const document = this.repositories.documents.findById(documentId);
    const chunk = this.repositories.chunks.findByIds(knowledgeBaseId, [chunkId]).find(item => item.documentId === documentId);
    if (!document || document.knowledgeBaseId !== knowledgeBaseId || !chunk) throw new NotFoundError('Document source', chunkId);
    return buildSourceContext(document, chunk);
  }

  public inspectDocument(knowledgeBaseId: string, documentId: string) {
    const document = this.repositories.documents.findById(documentId);
    if (!document || document.knowledgeBaseId !== knowledgeBaseId) throw new NotFoundError('Document', documentId);
    const duplicates = this.repositories.documents.findNormalizedDuplicates(knowledgeBaseId, documentId);
    return inspectDocumentQuality(document, this.repositories.chunks.listByDocument(knowledgeBaseId, documentId), [], duplicates);
  }
  public readonly dataDir: string;
  public readonly repositories: StorageRepositories;
  public readonly chatProvider: ChatProvider;
  public readonly embeddingProvider: EmbeddingProvider;
  public readonly ingestion: DocumentIngestionService;
  public readonly indexingQueue: BackgroundIndexingQueue;
  public readonly retriever: HybridRetriever;
  public readonly agentRuntime: AgentRuntime;
  public readonly tools: ToolRegistry;
  public readonly memory: ConversationMemory;
  public readonly domainPacks: DomainPackService;

  private readonly dbManager: SqliteDatabaseManager;
  private readonly fileStorage: LocalFileStorage;

  constructor(config: LocalKnowledgeRuntimeConfig = {}) {
    this.dataDir = path.resolve(
      config.dataDir ?? process.env.LKA_DATA_DIR ?? path.join(process.cwd(), '.lka-data')
    );

    const logger =
      config.logger ??
      (config.logLevel && config.logLevel !== 'silent'
        ? new ConsoleLogger(config.logLevel)
        : new NoopLogger());

    // Validate built-in network endpoints before opening any database resources.
    const ollamaUrl = config.ollamaBaseUrl ?? process.env.LKA_OLLAMA_BASE_URL;
    this.chatProvider =
      config.chatProvider ??
      new OllamaChatProvider({
        baseUrl: ollamaUrl
      });

    this.embeddingProvider =
      config.embeddingProvider ??
      new OllamaEmbeddingProvider({
        baseUrl: ollamaUrl,
        defaultModel: config.defaultEmbeddingModel
      });

    this.images = new ImageGenerationService(this.dataDir, config.imageProvider ?? new ComfyUiImageProvider({ baseUrl: config.comfyUiBaseUrl }));
    const dbPath = config.dbPath ?? path.join(this.dataDir, 'lka.db');
    this.dbManager = new SqliteDatabaseManager({ dbPath, logger });
    this.repositories = this.dbManager.repositories;
    this.fileStorage = new LocalFileStorage(path.join(this.dataDir, 'storage'));
    this.domainPacks = new DomainPackService(this);

    this.ingestion = new DocumentIngestionService({
      repositories: this.repositories,
      fileStorage: this.fileStorage,
      embeddingProvider: this.embeddingProvider,
      defaultEmbeddingModel: config.defaultEmbeddingModel,
      chunkingConfig: config.chunking,
      logger
    });

    this.indexingQueue = new BackgroundIndexingQueue({
      repositories: this.repositories,
      ingestionService: this.ingestion,
      logger
    });

    this.retriever = new HybridRetriever({
      repositories: this.repositories,
      embeddingProvider: this.embeddingProvider,
      defaultEmbeddingModel: config.defaultEmbeddingModel,
      defaultMode: config.defaultSearchMode ?? 'hybrid',
      reranker: config.reranker ?? new TermCoverageReranker(),
      enableReranking: config.enableReranking ?? true
    });

    this.tools = new ToolRegistry();
    registerReadTools(this.tools, this.repositories);
    this.memory = new ConversationMemory(this.repositories.conversations);
    const citationEngine = new CitationEngine(this.repositories.chunks);

    this.agentRuntime = new AgentRuntime({
      repositories: this.repositories,
      retriever: this.retriever,
      citationEngine,
      toolRegistry: this.tools,
      memory: this.memory,
      domainGuard: config.domainGuard ?? new DomainGuard(),
      evidenceValidator:
        config.evidenceValidator ?? new EvidenceValidator(this.repositories.chunks, citationEngine),
      queryRewriter: config.queryRewriter ?? new KeywordQueryRewriter(),
      questionInterpreter: config.questionInterpreter ?? new QuestionInterpreter(this.chatProvider),
      chatProvider: this.chatProvider,
      logger,
      defaultMaxExecutionTimeMs: config.maxExecutionTimeMs,
      maxConcurrentRuns: config.maxConcurrentRuns
    });
  }

  public async checkModelStatus(signal?: AbortSignal): Promise<OllamaStatus> {
    return this.chatProvider.checkStatus(signal);
  }

  public async pullModel(options: PullModelOptions): Promise<void> {
    return this.chatProvider.pullModel(options);
  }

  public createKnowledgeBase(input: CreateKnowledgeBaseInput): KnowledgeBase {
    return this.repositories.knowledgeBases.create(input);
  }

  public listKnowledgeBases(): KnowledgeBase[] {
    return this.repositories.knowledgeBases.list();
  }

  public resolveKnowledgeBase(idOrName: string): KnowledgeBase {
    const byId = this.repositories.knowledgeBases.findById(idOrName);
    if (byId) {
      return byId;
    }
    const byName = this.repositories.knowledgeBases.findByName(idOrName);
    if (byName) {
      return byName;
    }
    throw new NotFoundError('KnowledgeBase', idOrName);
  }

  public async deleteKnowledgeBase(idOrName: string): Promise<boolean> {
    const kb = this.resolveKnowledgeBase(idOrName);
    const deleted = this.repositories.knowledgeBases.delete(kb.id);
    if (deleted) {
      await this.fileStorage.deleteKnowledgeBaseDirectory(kb.id);
      this.retriever.clearCache();
    }
    return deleted;
  }

  public async importDocumentFile(params: {
    knowledgeBaseIdOrName: string;
    filePath: string;
    language?: LanguageCode;
    incremental?: boolean;
    signal?: AbortSignal;
  }): Promise<IngestResult> {
    const kb = this.resolveKnowledgeBase(params.knowledgeBaseIdOrName);
    const res = await this.ingestion.ingestFromFile({
      knowledgeBaseId: kb.id,
      filePath: params.filePath,
      language: params.language,
      incremental: params.incremental,
      signal: params.signal
    });
    this.retriever.clearCache();
    return res;
  }

  public async importDocumentBuffer(input: IngestBufferInput): Promise<IngestResult> {
    const res = await this.ingestion.ingestBuffer(input);
    this.retriever.clearCache();
    return res;
  }

  public listDocuments(knowledgeBaseIdOrName: string): Document[] {
    const kb = this.resolveKnowledgeBase(knowledgeBaseIdOrName);
    return this.repositories.documents.listByKnowledgeBase(kb.id);
  }

  public async deleteDocument(documentId: string): Promise<boolean> {
    const deleted = await this.ingestion.deleteDocument(documentId);
    if (deleted) {
      this.retriever.clearCache();
    }
    return deleted;
  }

  public async reindexDocument(documentId: string, signal?: AbortSignal): Promise<IngestResult> {
    const res = await this.ingestion.reindexDocument(documentId, signal);
    this.retriever.clearCache();
    return res;
  }

  public async rebuildKnowledgeBaseVectors(params: {
    knowledgeBaseIdOrName: string;
    embeddingModel?: string;
    signal?: AbortSignal;
  }): Promise<RebuildVectorsResult> {
    const kb = this.resolveKnowledgeBase(params.knowledgeBaseIdOrName);
    const res = await this.ingestion.rebuildKnowledgeBaseVectors({
      knowledgeBaseId: kb.id,
      embeddingModel: params.embeddingModel,
      signal: params.signal
    });
    this.retriever.clearCache();
    return res;
  }

  public enqueueReindexDocument(documentId: string): IndexingJob {
    return this.indexingQueue.enqueueReindexDocument(documentId);
  }

  public enqueueRebuildVectors(
    knowledgeBaseIdOrName: string,
    embeddingModel?: string
  ): IndexingJob {
    const kb = this.resolveKnowledgeBase(knowledgeBaseIdOrName);
    return this.indexingQueue.enqueueRebuildVectors(kb.id, embeddingModel);
  }

  public listIndexingJobs(knowledgeBaseIdOrName: string, limit?: number): IndexingJob[] {
    const kb = this.resolveKnowledgeBase(knowledgeBaseIdOrName);
    return this.repositories.indexingJobs.listByKnowledgeBase(kb.id, limit);
  }

  public retryIndexingJob(jobId: string): IndexingJob {
    return this.indexingQueue.retryFailedJob(jobId);
  }

  public async drainIndexingQueue(): Promise<void> {
    await this.indexingQueue.drain();
    this.retriever.clearCache();
  }

  public async searchKnowledge(options: RetrievalOptions): Promise<RetrievalResult> {
    return this.retriever.retrieve(options);
  }

  public createAgent(input: CreateAgentInput): Agent {
    const kb = this.resolveKnowledgeBase(input.knowledgeBaseId);
    return this.repositories.agents.create({
      ...input,
      knowledgeBaseId: kb.id
    });
  }

  public listAgents(): Agent[] {
    return this.repositories.agents.list();
  }

  public resolveAgent(idOrName: string): Agent {
    const byId = this.repositories.agents.findById(idOrName);
    if (byId) {
      return byId;
    }
    const byName = this.repositories.agents.findByName(idOrName);
    if (byName) {
      return byName;
    }
    throw new NotFoundError('Agent', idOrName);
  }

  public deleteAgent(idOrName: string): boolean {
    const agent = this.resolveAgent(idOrName);
    return this.repositories.agents.delete(agent.id);
  }

  public async ask(options: AskOptions): Promise<AskResult> {
    const agent = this.resolveAgent(options.agentId);
    return this.agentRuntime.ask({
      ...options,
      agentId: agent.id
    });
  }

  public async regenerate(
    conversationId: string,
    agentId: string,
    signal?: AbortSignal,
    responseEffort?: AskOptions['responseEffort'],
    answerStyle?: AskOptions['answerStyle']
  ): Promise<AskResult> {
    const question = this.memory.regenerationQuestion(conversationId, agentId);
    return this.ask({ agentId, conversationId, question, signal, responseEffort, answerStyle, regenerate: true });
  }

  public cancelRun(runId: string): boolean {
    return this.agentRuntime.cancelRun(runId);
  }

  public listConversations(agentId?: string): Conversation[] {
    return this.repositories.conversations.listByAgent(agentId);
  }

  public getConversationMessages(conversationId: string, limit?: number): Message[] {
    return this.repositories.conversations.listMessages(conversationId, limit);
  }

  public subscribeEvents(listener: RuntimeEventListener): () => void {
    return this.agentRuntime.getEventManager().subscribe(listener);
  }

  public async backupDatabase(destinationPath: string): Promise<void> {
    await this.dbManager.backupTo(destinationPath);
  }

  /** Finish outstanding operations and await drainIndexingQueue() before closing. */
  public close(): void {
    if (this.indexingQueue.isProcessing) {
      throw new Error('Cannot close while indexing is active; await drainIndexingQueue() first.');
    }
    this.images.close();
    this.dbManager.close();
  }
}

export function createLocalKnowledgeRuntime(
  config?: LocalKnowledgeRuntimeConfig
): LocalKnowledgeRuntime {
  return new LocalKnowledgeRuntime(config);
}

export * from '@zinh8803/shared';
export { DomainPackService, type ImportDomainPackOptions } from './domain-packs.js';
export { validateDomainPack, createDomainPackArchive, createDomainPackFromDirectory, PACK_LIMITS } from '@zinh8803/domain';
export type { ValidatedDomainPack } from '@zinh8803/domain';
export { ToolRegistry } from '@zinh8803/tools';
export { ImageGenerationService } from './image-generation.js';
