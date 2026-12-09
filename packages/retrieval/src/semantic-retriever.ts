import {
  type EmbeddingProvider,
  ExecutionCancelledError,
  NotFoundError,
  type RetrievalOptions,
  type RetrievalResult,
  type Retriever,
  type StorageRepositories,
  ValidationError,
  normalizeTextNfc
} from '@zinh8803/shared';
import { validateRetrievalOptions } from './input-validation.js';

export interface SemanticRetrieverOptions {
  repositories: StorageRepositories;
  embeddingProvider: EmbeddingProvider;
  defaultEmbeddingModel?: string;
  defaultCandidateCount?: number;
  defaultTopK?: number;
}

export class SemanticRetriever implements Retriever {
  private readonly repos: StorageRepositories;
  private readonly embeddingProvider: EmbeddingProvider;
  private readonly defaultEmbeddingModel: string;
  private readonly defaultCandidateCount: number;
  private readonly defaultTopK: number;

  constructor(options: SemanticRetrieverOptions) {
    this.repos = options.repositories;
    this.embeddingProvider = options.embeddingProvider;
    this.defaultEmbeddingModel =
      options.defaultEmbeddingModel ?? process.env.LKA_DEFAULT_EMBEDDING_MODEL ?? 'bge-m3';
    this.defaultCandidateCount = options.defaultCandidateCount ?? 20;
    this.defaultTopK = options.defaultTopK ?? 5;
  }

  public async retrieve(options: RetrievalOptions): Promise<RetrievalResult> {
    validateRetrievalOptions({ ...options, topK: options.topK ?? this.defaultTopK, candidateCount: options.candidateCount ?? this.defaultCandidateCount });
    if (options.signal?.aborted) {
      throw new ExecutionCancelledError();
    }

    const startedAt = Date.now();
    const kb = this.repos.knowledgeBases.findById(options.knowledgeBaseId);
    if (!kb) {
      throw new NotFoundError('KnowledgeBase', options.knowledgeBaseId);
    }

    const normalizedQuery = normalizeTextNfc(options.query).trim();
    if (!normalizedQuery) {
      return {
        query: options.query,
        normalizedQuery: '',
        mode: 'semantic',
        chunks: [],
        durationMs: Date.now() - startedAt
      };
    }

    const modelName = kb.embeddingModel ?? this.defaultEmbeddingModel;
    if (!modelName) {
      throw new ValidationError('No embedding model configured for Semantic Search.');
    }

    const vectorCount = this.repos.vectors.countByKnowledgeBase(kb.id);
    if (vectorCount === 0) {
      return {
        query: options.query,
        normalizedQuery,
        mode: 'semantic',
        chunks: [],
        durationMs: Date.now() - startedAt
      };
    }

    const embedRes = await this.embeddingProvider.embed({
      model: modelName,
      texts: [normalizedQuery],
      signal: options.signal
    });

    const queryVector = embedRes.embeddings[0];
    if (!queryVector || queryVector.length === 0) {
      return {
        query: options.query,
        normalizedQuery,
        mode: 'semantic',
        chunks: [],
        durationMs: Date.now() - startedAt
      };
    }

    const candidateCount = options.candidateCount ?? this.defaultCandidateCount;
    const topK = options.topK ?? this.defaultTopK;
    const threshold = options.relevanceThreshold;

    const rawMatches = this.repos.vectors.searchSemantic({
      knowledgeBaseId: kb.id,
      modelName,
      queryVector,
      limit: candidateCount
    });

    const filtered =
      threshold !== undefined ? rawMatches.filter((m) => m.score >= threshold) : rawMatches;

    return {
      query: options.query,
      normalizedQuery,
      mode: 'semantic',
      chunks: filtered.slice(0, topK),
      durationMs: Date.now() - startedAt
    };
  }
}
