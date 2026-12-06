import type {
  Agent,
  AgentRun,
  AgentRunStep,
  AgentRunStepType,
  Citation,
  Conversation,
  CreateAgentInput,
  CreateKnowledgeBaseInput,
  Document,
  DocumentChunk,
  DocumentStatus,
  IndexingJob,
  IndexingJobType,
  KnowledgeBase,
  Message,
  MessageRole,
  ModelInfo,
  OllamaStatus,
  RetrievalOptions,
  RetrievalResult,
  RetrievedChunk,
  RuntimeEvent,
  RuntimeState,
  UpdateAgentInput,
  UpdateKnowledgeBaseInput
} from './types.js';

export interface Logger {
  debug(message: string, meta?: Record<string, unknown>): void;
  info(message: string, meta?: Record<string, unknown>): void;
  warn(message: string, meta?: Record<string, unknown>): void;
  error(message: string, meta?: Record<string, unknown>): void;
}

export interface TokenCounter {
  countTokens(text: string): number;
  truncateToTokens(text: string, maxTokens: number): string;
}

export interface ChatMessage {
  role: MessageRole;
  content: string;
}

export interface ChatCompletionOptions {
  model: string;
  messages: ChatMessage[];
  temperature?: number;
  contextLength?: number;
  maxOutputTokens?: number;
  timeoutMs?: number;
  signal?: AbortSignal;
}

export interface ChatCompletionResult {
  content: string;
  model: string;
  promptTokens: number | null;
  completionTokens: number | null;
  durationMs: number;
}

export interface ChatStreamDelta {
  token: string;
  done: boolean;
  promptTokens?: number | null;
  completionTokens?: number | null;
}

export interface PullModelOptions {
  model: string;
  confirmedByUser: boolean;
  signal?: AbortSignal;
  onProgress?: (status: string, completed?: number, total?: number) => void;
}

export interface ChatProvider {
  readonly name: string;
  checkStatus(signal?: AbortSignal): Promise<OllamaStatus>;
  listModels(signal?: AbortSignal): Promise<ModelInfo[]>;
  hasModel(modelName: string, signal?: AbortSignal): Promise<boolean>;
  pullModel(options: PullModelOptions): Promise<void>;
  generate(options: ChatCompletionOptions): Promise<ChatCompletionResult>;
  stream(options: ChatCompletionOptions): AsyncGenerator<ChatStreamDelta, void, unknown>;
}

export interface EmbeddingOptions {
  model: string;
  texts: string[];
  timeoutMs?: number;
  signal?: AbortSignal;
}

export interface EmbeddingResult {
  model: string;
  dimensions: number;
  embeddings: number[][];
}

export interface EmbeddingProvider {
  readonly name: string;
  embed(options: EmbeddingOptions): Promise<EmbeddingResult>;
}

export interface KnowledgeBaseRepository {
  create(input: CreateKnowledgeBaseInput): KnowledgeBase;
  findById(id: string): KnowledgeBase | null;
  findByName(name: string): KnowledgeBase | null;
  list(): KnowledgeBase[];
  update(id: string, input: UpdateKnowledgeBaseInput): KnowledgeBase;
  setEmbeddingIndexMetadata(
    id: string,
    embeddingModel: string | null,
    embeddingDimensions: number | null
  ): KnowledgeBase;
  incrementIndexVersion(id: string): number;
  delete(id: string): boolean;
}

export interface CreateDocumentRecordInput {
  knowledgeBaseId: string;
  name: string;
  format: Document['format'];
  sizeBytes: number;
  sha256: string;
  storagePath: string;
  language: Document['language'];
}

export interface DocumentRepository {
  create(input: CreateDocumentRecordInput): Document;
  findById(id: string): Document | null;
  findByChecksum(knowledgeBaseId: string, sha256: string): Document | null;
  findNormalizedDuplicates(knowledgeBaseId: string, documentId: string): Array<{ documentId: string; name: string }>;
  listByKnowledgeBase(knowledgeBaseId: string): Document[];
  updateStatus(id: string, status: DocumentStatus, errorMessage?: string | null): void;
  finalizeIngestion(params: {
    documentId: string;
    extractedText: string;
    chunks: Array<{
      chunkIndex: number;
      content: string;
      heading: string | null;
      pageNumber: number | null;
      startOffset: number;
      endOffset: number;
      tokenCount: number;
      embeddingModelVersion: string | null;
    }>;
  }): DocumentChunk[];
  delete(id: string): boolean;
  countAll(): number;
}

export interface ChunkRepository {
  listByDocument(knowledgeBaseId: string, documentId: string): DocumentChunk[];
  findByIds(knowledgeBaseId: string, chunkIds: string[]): DocumentChunk[];
  searchKeyword(params: {
    knowledgeBaseId: string;
    ftsQuery: string;
    limit: number;
  }): RetrievedChunk[];
}

export interface AgentRepository {
  create(input: CreateAgentInput): Agent;
  findById(id: string): Agent | null;
  findByName(name: string): Agent | null;
  list(): Agent[];
  update(id: string, input: UpdateAgentInput): Agent;
  delete(id: string): boolean;
}

export interface ConversationRepository {
  create(agentId: string, title?: string): Conversation;
  findById(id: string): Conversation | null;
  listByAgent(agentId?: string): Conversation[];
  updateTitle(id: string, title: string): void;
  updateSummary(id: string, summary: string): void;
  delete(id: string): boolean;
  addMessage(params: {
    conversationId: string;
    role: MessageRole;
    content: string;
    runId?: string | null;
    tokenCount: number;
  }): Message;
  listMessages(conversationId: string, limit?: number): Message[];
  saveCitations(messageId: string, citations: Omit<Citation, 'id' | 'messageId'>[]): Citation[];
  listCitationsByMessage(messageId: string): Citation[];
}

export interface RunRepository {
  create(params: {
    agentId: string;
    conversationId: string | null;
    mode: Agent['mode'];
    question: string;
  }): AgentRun;
  updateStatus(params: {
    runId: string;
    status: RuntimeState;
    retrievalAttempts?: number;
    toolCallCount?: number;
    promptTokens?: number | null;
    completionTokens?: number | null;
    durationMs?: number | null;
    errorMessage?: string | null;
  }): void;
  addStep(params: {
    runId: string;
    stepIndex: number;
    type: AgentRunStepType;
    payload: Record<string, unknown>;
    durationMs: number;
  }): AgentRunStep;
  findById(runId: string): AgentRun | null;
  listSteps(runId: string): AgentRunStep[];
  listRecent(limit?: number): AgentRun[];
  listPage(page: number, pageSize: number): { items: AgentRun[]; total: number; page: number; pageSize: number };
}

export interface SettingsRepository {
  get<T>(key: string): T | null;
  set<T>(key: string, value: T): void;
  listAll(): Record<string, unknown>;
}

export interface VectorRepository {
  isNativeVecLoaded(): boolean;
  upsertEmbeddings(params: {
    knowledgeBaseId: string;
    modelName: string;
    dimensions: number;
    items: Array<{
      chunkId: string;
      embedding: number[];
    }>;
  }): void;
  searchSemantic(params: {
    knowledgeBaseId: string;
    modelName: string;
    queryVector: number[];
    limit: number;
  }): RetrievedChunk[];
  deleteByDocument(documentId: string): void;
  deleteByKnowledgeBase(knowledgeBaseId: string): void;
  countByKnowledgeBase(knowledgeBaseId: string, modelName?: string): number;
}

export interface IndexingJobRepository {
  create(params: {
    knowledgeBaseId: string;
    documentId?: string | null;
    jobType: IndexingJobType;
  }): IndexingJob;
  findById(id: string): IndexingJob | null;
  listByKnowledgeBase(knowledgeBaseId: string, limit?: number): IndexingJob[];
  claimNextPending(): IndexingJob | null;
  updateProgress(id: string, progress: number): void;
  markCompleted(id: string): void;
  markFailed(id: string, errorMessage: string): void;
  retryFailed(id: string): IndexingJob;
}

export interface StorageRepositories {
  domainPacks: DomainPackRepository;
  knowledgeBases: KnowledgeBaseRepository;
  documents: DocumentRepository;
  chunks: ChunkRepository;
  vectors: VectorRepository;
  indexingJobs: IndexingJobRepository;
  agents: AgentRepository;
  conversations: ConversationRepository;
  runs: RunRepository;
  settings: SettingsRepository;
}

export interface Reranker {
  readonly name: string;
  rerank(params: {
    query: string;
    chunks: RetrievedChunk[];
    topK: number;
    signal?: AbortSignal;
  }): Promise<RetrievedChunk[]>;
}

export interface Retriever {
  retrieve(options: RetrievalOptions): Promise<RetrievalResult>;
}

export interface VerifiedCitationsResult {
  cleanedAnswer: string;
  citations: Omit<Citation, 'id' | 'messageId'>[];
  invalidCitationNumbers: number[];
}

export interface CitationEnginePort {
  formatSourcesForPrompt(chunks: RetrievedChunk[]): string;
  verifyAndExtract(params: {
    answer: string;
    knowledgeBaseId: string;
    retrievedChunks: RetrievedChunk[];
  }): VerifiedCitationsResult;
}

export type RuntimeEventListener = (event: RuntimeEvent) => void;

export interface EventManagerPort {
  emit(event: RuntimeEvent): void;
  subscribe(listener: RuntimeEventListener): () => void;
}
import type { DomainPackRepository } from './domain-pack.js';
