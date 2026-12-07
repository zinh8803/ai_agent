export type LanguageCode = 'vi' | 'en' | 'auto';

export type OperatingMode = 'lite' | 'standard' | 'agent';

export type DocumentFormat = 'txt' | 'md' | 'pdf' | 'docx' | 'json' | 'csv' | 'html';

export type DocumentStatus =
  'Pending' | 'Parsing' | 'Chunking' | 'Embedding' | 'Indexing' | 'Ready' | 'Failed';

export type RuntimeState =
  | 'Idle'
  | 'Initializing'
  | 'Analyzing'
  | 'Retrieving'
  | 'Evaluating'
  | 'Generating'
  | 'Validating'
  | 'Completed'
  | 'Failed'
  | 'Cancelled';

export type DomainClassification =
  'in_domain' | 'out_of_domain' | 'ambiguous' | 'insufficient_knowledge' | 'conversational';

export type SearchMode = 'keyword' | 'semantic' | 'hybrid';

export type MessageRole = 'user' | 'assistant' | 'system';

export type AgentRunStepType =
  'analyze' | 'retrieve' | 'evaluate' | 'tool' | 'generate' | 'validate';

export interface KnowledgeBase {
  id: string;
  name: string;
  description: string;
  language: LanguageCode;
  domain: string;
  indexVersion: number;
  embeddingModel: string | null;
  embeddingDimensions: number | null;
  createdAt: string;
  updatedAt: string;
}

export interface CreateKnowledgeBaseInput {
  name: string;
  description?: string;
  language?: LanguageCode;
  domain?: string;
  embeddingModel?: string | null;
}

export interface UpdateKnowledgeBaseInput {
  name?: string;
  description?: string;
  language?: LanguageCode;
  domain?: string;
  embeddingModel?: string | null;
}

export interface Document {
  id: string;
  knowledgeBaseId: string;
  name: string;
  format: DocumentFormat;
  sizeBytes: number;
  sha256: string;
  storagePath: string;
  extractedText: string;
  language: LanguageCode;
  chunkCount: number;
  version: number;
  status: DocumentStatus;
  errorMessage: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface DocumentChunk {
  id: string;
  documentId: string;
  knowledgeBaseId: string;
  chunkIndex: number;
  content: string;
  heading: string | null;
  pageNumber: number | null;
  startOffset: number;
  endOffset: number;
  tokenCount: number;
  embeddingModelVersion: string | null;
  createdAt: string;
}

export interface RetrievedChunk {
  chunk: DocumentChunk;
  documentName: string;
  score: number;
  source: SearchMode;
}

export interface ChunkingConfig {
  chunkSizeTokens: number;
  chunkOverlapTokens: number;
}

export interface RetrievalOptions {
  /** Skip query embedding only for a strong multi-term phrase match. */
  preferKeyword?: boolean;
  knowledgeBaseId: string;
  query: string;
  mode?: SearchMode;
  candidateCount?: number;
  topK?: number;
  relevanceThreshold?: number;
  signal?: AbortSignal;
}

export interface RetrievalResult {
  query: string;
  normalizedQuery: string;
  mode: SearchMode;
  chunks: RetrievedChunk[];
  durationMs: number;
}

export interface Agent {
  responseEffort?: import('./response-effort.js').ResponseEffort;
  id: string;
  name: string;
  description: string;
  avatar: string | null;
  systemInstructions: string;
  knowledgeBaseId: string;
  model: string;
  mode: OperatingMode;
  language: LanguageCode;
  temperature: number;
  contextLength: number;
  maxOutputTokens: number;
  maxRetrievalAttempts: number;
  strictDomainMode: boolean;
  requireCitations: boolean;
  allowGeneralKnowledge: boolean;
  enableConversationMemory: boolean;
  enabledTools: string[];
  createdAt: string;
  updatedAt: string;
}

export interface CreateAgentInput {
  responseEffort?: import('./response-effort.js').ResponseEffort;
  name: string;
  description?: string;
  avatar?: string | null;
  systemInstructions?: string;
  knowledgeBaseId: string;
  model?: string;
  mode?: OperatingMode;
  language?: LanguageCode;
  temperature?: number;
  contextLength?: number;
  maxOutputTokens?: number;
  maxRetrievalAttempts?: number;
  strictDomainMode?: boolean;
  requireCitations?: boolean;
  allowGeneralKnowledge?: boolean;
  enableConversationMemory?: boolean;
  enabledTools?: string[];
}

export interface UpdateAgentInput {
  responseEffort?: import('./response-effort.js').ResponseEffort;
  name?: string;
  description?: string;
  avatar?: string | null;
  systemInstructions?: string;
  knowledgeBaseId?: string;
  model?: string;
  mode?: OperatingMode;
  language?: LanguageCode;
  temperature?: number;
  contextLength?: number;
  maxOutputTokens?: number;
  maxRetrievalAttempts?: number;
  strictDomainMode?: boolean;
  requireCitations?: boolean;
  allowGeneralKnowledge?: boolean;
  enableConversationMemory?: boolean;
  enabledTools?: string[];
}

export interface Conversation {
  id: string;
  agentId: string;
  title: string;
  summary: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface Message {
  id: string;
  conversationId: string;
  role: MessageRole;
  content: string;
  runId: string | null;
  tokenCount: number;
  createdAt: string;
}

export interface Citation {
  /** Original source scope, independent of the agent current knowledge base. */
  knowledgeBaseId?: string;
  id: string;
  messageId: string | null;
  citationIndex: number;
  documentId: string;
  documentName: string;
  chunkId: string;
  heading: string | null;
  pageNumber: number | null;
  excerpt: string;
  verified: boolean;
}

export interface AgentRun {
  id: string;
  agentId: string;
  conversationId: string | null;
  mode: OperatingMode;
  status: RuntimeState;
  question: string;
  retrievalAttempts: number;
  toolCallCount: number;
  promptTokens: number | null;
  completionTokens: number | null;
  durationMs: number | null;
  errorMessage: string | null;
  createdAt: string;
  completedAt: string | null;
}

export interface AgentRunStep {
  id: string;
  runId: string;
  stepIndex: number;
  type: AgentRunStepType;
  payload: Record<string, unknown>;
  durationMs: number;
  createdAt: string;
}

export interface ModelInfo {
  name: string;
  sizeBytes: number;
  digest: string;
  family: string | null;
  parameterSize: string | null;
  quantizationLevel: string | null;
  modifiedAt: string;
}

export interface OllamaStatus {
  available: boolean;
  baseUrl: string;
  version: string | null;
  models: ModelInfo[];
  errorMessage: string | null;
  guidance: string | null;
}

export type AnswerStyle = 'grounded' | 'expanded';

export interface AskOptions {
  answerStyle?: AnswerStyle;
  responseEffort?: import('./response-effort.js').ResponseEffort;
  regenerate?: boolean;
  /** Explicit read-tool plan; Agent Mode only, at most five calls. */
  toolCalls?: Array<{ name: string; input: unknown }>;
  agentId: string;
  question: string;
  conversationId?: string;
  modeOverride?: OperatingMode;
  searchMode?: SearchMode;
  topK?: number;
  maxExecutionTimeMs?: number;
  signal?: AbortSignal;
  onToken?: (token: string) => void;
}

export interface AskResult {
  runId: string;
  conversationId: string;
  messageId: string;
  answer: string;
  citations: Citation[];
  retrievedChunks: RetrievedChunk[];
  mode: OperatingMode;
  status: RuntimeState;
  insufficientEvidence: boolean;
  durationMs: number;
  tokenUsage: {
    promptTokens: number | null;
    completionTokens: number | null;
  };
}

export interface RuntimeEvent {
  type:
    | 'state_changed'
    | 'retrieval_completed'
    | 'token'
    | 'citations_verified'
    | 'run_completed'
    | 'run_failed'
    | 'run_cancelled';
  runId: string;
  timestamp: string;
  data: Record<string, unknown>;
}

export type IndexingJobType = 'index' | 'reindex' | 'rebuild_vectors';

export type IndexingJobStatus = 'Pending' | 'Running' | 'Completed' | 'Failed';

export interface IndexingJob {
  id: string;
  knowledgeBaseId: string;
  documentId: string | null;
  jobType: IndexingJobType;
  status: IndexingJobStatus;
  progress: number;
  attempts: number;
  errorMessage: string | null;
  createdAt: string;
  updatedAt: string;
}

/** Stage-based estimate; 100 is emitted only after indexes are saved. */
export interface ImportProgress {
  stage: 'parsing' | 'chunking' | 'embedding' | 'indexing' | 'complete';
  percent: number;
  completedChunks?: number;
  totalChunks?: number;
}
