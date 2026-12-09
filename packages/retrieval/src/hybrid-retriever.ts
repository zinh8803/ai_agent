import {
  type EmbeddingProvider,
  ExecutionCancelledError,
  NotFoundError,
  type Reranker,
  type RetrievalOptions,
  type RetrievalResult,
  type RetrievedChunk,
  type Retriever,
  type SearchMode,
  type StorageRepositories,
  normalizeTextNfc
} from '@zinh8803/shared';
import { Fts5KeywordRetriever, buildFts5Query } from './keyword-retriever.js';
import { SemanticRetriever } from './semantic-retriever.js';
import { validateRetrievalOptions } from './input-validation.js';

export interface HybridRetrieverOptions {
  repositories: StorageRepositories;
  embeddingProvider?: EmbeddingProvider;
  defaultEmbeddingModel?: string;
  defaultMode?: SearchMode;
  defaultCandidateCount?: number;
  defaultTopK?: number;
  rrfK?: number;
  keywordWeight?: number;
  semanticWeight?: number;
  reranker?: Reranker;
  enableReranking?: boolean;
  maxCacheEntries?: number;
}

/**
 * Combines ranked lists using Reciprocal Rank Fusion (RRF):
 * score(d) = sum_i weight_i / (k + rank_i(d))
 */
export function fuseWithRrf(params: {
  keywordChunks: RetrievedChunk[];
  semanticChunks: RetrievedChunk[];
  rrfK?: number;
  keywordWeight?: number;
  semanticWeight?: number;
}): RetrievedChunk[] {
  const k = params.rrfK ?? 60;
  const kwWeight = params.keywordWeight ?? 1.0;
  const semWeight = params.semanticWeight ?? 1.0;

  const fusedMap = new Map<
    string,
    {
      item: RetrievedChunk;
      rrfScore: number;
      inKeyword: boolean;
      inSemantic: boolean;
    }
  >();

  params.keywordChunks.forEach((item, index) => {
    const rank = index + 1;
    const contribution = kwWeight / (k + rank);
    fusedMap.set(item.chunk.id, {
      item,
      rrfScore: contribution,
      inKeyword: true,
      inSemantic: false
    });
  });

  params.semanticChunks.forEach((item, index) => {
    const rank = index + 1;
    const contribution = semWeight / (k + rank);
    const existing = fusedMap.get(item.chunk.id);
    if (existing) {
      existing.rrfScore += contribution;
      existing.inSemantic = true;
    } else {
      fusedMap.set(item.chunk.id, {
        item,
        rrfScore: contribution,
        inKeyword: false,
        inSemantic: true
      });
    }
  });

  const merged: RetrievedChunk[] = [];
  for (const entry of fusedMap.values()) {
    const source: SearchMode =
      entry.inKeyword && entry.inSemantic
        ? 'hybrid'
        : entry.inSemantic
          ? 'semantic'
          : 'keyword';

    merged.push({
      chunk: entry.item.chunk,
      documentName: entry.item.documentName,
      score: entry.rrfScore,
      source
    });
  }

  merged.sort((a, b) => b.score - a.score);
  return merged;
}

export class HybridRetriever implements Retriever {
  private readonly repos: StorageRepositories;
  private readonly keywordRetriever: Fts5KeywordRetriever;
  private readonly semanticRetriever?: SemanticRetriever;
  private readonly defaultMode: SearchMode;
  private readonly defaultCandidateCount: number;
  private readonly defaultTopK: number;
  private readonly rrfK: number;
  private readonly keywordWeight: number;
  private readonly semanticWeight: number;
  private readonly reranker?: Reranker;
  private readonly enableReranking: boolean;
  private readonly maxCacheEntries: number;
  private readonly cache = new Map<string, RetrievalResult>();

  constructor(options: HybridRetrieverOptions) {
    this.repos = options.repositories;
    this.defaultMode = options.defaultMode ?? 'hybrid';
    this.defaultCandidateCount = options.defaultCandidateCount ?? 20;
    this.defaultTopK = options.defaultTopK ?? 5;
    this.rrfK = options.rrfK ?? 60;
    this.keywordWeight = options.keywordWeight ?? 1.0;
    this.semanticWeight = options.semanticWeight ?? 1.0;
    this.reranker = options.reranker;
    this.enableReranking = options.enableReranking ?? false;
    this.maxCacheEntries = options.maxCacheEntries ?? 256;

    this.keywordRetriever = new Fts5KeywordRetriever({
      repositories: options.repositories,
      defaultCandidateCount: this.defaultCandidateCount,
      defaultTopK: this.defaultCandidateCount
    });

    if (options.embeddingProvider) {
      this.semanticRetriever = new SemanticRetriever({
        repositories: options.repositories,
        embeddingProvider: options.embeddingProvider,
        defaultEmbeddingModel: options.defaultEmbeddingModel,
        defaultCandidateCount: this.defaultCandidateCount,
        defaultTopK: this.defaultCandidateCount
      });
    }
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
    const requestedMode = options.mode ?? this.defaultMode;
    const candidateCount = options.candidateCount ?? this.defaultCandidateCount;
    const topK = options.topK ?? this.defaultTopK;
    const threshold = options.relevanceThreshold;

    if (!normalizedQuery) {
      return {
        query: options.query,
        normalizedQuery: '',
        mode: requestedMode,
        chunks: [],
        durationMs: Date.now() - startedAt
      };
    }

    const hasVectors =
      Boolean(this.semanticRetriever) &&
      this.repos.vectors.countByKnowledgeBase(kb.id) > 0;

    // Gracefully degrade hybrid -> keyword when KB has no vector index yet
    const effectiveMode: SearchMode =
      requestedMode === 'hybrid' && !hasVectors ? 'keyword' : requestedMode;

    const cacheKey = `${kb.id}:v${kb.indexVersion}:${effectiveMode}:${normalizedQuery}:${candidateCount}:${topK}:${threshold ?? 'none'}:${this.enableReranking}:${Boolean(options.preferKeyword)}`;
    const cached = this.cache.get(cacheKey);
    if (cached) {
      return {
        ...structuredClone(cached),
        query: options.query,
        durationMs: Date.now() - startedAt
      };
    }

    let candidates: RetrievedChunk[] = [];
    let lexical: RetrievalResult | undefined;
    let usedLexicalFastPath = false;
    if (effectiveMode === 'hybrid' && options.preferKeyword) {
      lexical = await this.keywordRetriever.retrieve({ ...options, query: normalizedQuery, topK: candidateCount, candidateCount });
      const terms = buildFts5Query(normalizedQuery).terms;
      const phrase = terms.join(' ');
      const strong = terms.length >= 3 && lexical.chunks.some(item =>
        item.chunk.content.toLowerCase().replace(/\s+/gu, ' ').includes(phrase));
      if (strong) { candidates = lexical.chunks; usedLexicalFastPath = true; }
    }

    if (candidates.length) {
      // Strong lexical evidence avoids loading an embedding model in Low mode.
    } else if (effectiveMode === 'keyword') {
      const kwRes = await this.keywordRetriever.retrieve({
        knowledgeBaseId: kb.id,
        query: normalizedQuery,
        candidateCount,
        topK: candidateCount,
        signal: options.signal
      });
      candidates = kwRes.chunks;
    } else if (effectiveMode === 'semantic') {
      if (!this.semanticRetriever) {
        candidates = [];
      } else {
        const semRes = await this.semanticRetriever.retrieve({
          knowledgeBaseId: kb.id,
          query: normalizedQuery,
          candidateCount,
          topK: candidateCount,
          signal: options.signal
        });
        candidates = semRes.chunks;
      }
    } else {
      // Hybrid Search: run Keyword + Semantic in parallel, then fuse via RRF
      const [kwRes, semRes] = await Promise.all([
        lexical ? Promise.resolve(lexical) : this.keywordRetriever.retrieve({
          knowledgeBaseId: kb.id,
          query: normalizedQuery,
          candidateCount,
          topK: candidateCount,
          signal: options.signal
        }),
        this.semanticRetriever!.retrieve({
          knowledgeBaseId: kb.id,
          query: normalizedQuery,
          candidateCount,
          topK: candidateCount,
          signal: options.signal
        })
      ]);

      candidates = fuseWithRrf({
        keywordChunks: kwRes.chunks,
        semanticChunks: semRes.chunks,
        rrfK: this.rrfK,
        keywordWeight: this.keywordWeight,
        semanticWeight: this.semanticWeight
      });
    }

    if (threshold !== undefined) {
      candidates = candidates.filter((c) => c.score >= threshold);
    }

    let finalChunks: RetrievedChunk[];
    if (this.enableReranking && this.reranker && candidates.length > 1) {
      finalChunks = await this.reranker.rerank({
        query: normalizedQuery,
        chunks: candidates,
        topK,
        signal: options.signal
      });
    } else {
      finalChunks = candidates.slice(0, topK);
    }

    const result: RetrievalResult = {
      query: options.query,
      normalizedQuery,
      mode: usedLexicalFastPath ? 'keyword' : effectiveMode,
      chunks: finalChunks,
      durationMs: Date.now() - startedAt
    };

    if (this.cache.size >= this.maxCacheEntries) {
      const oldestKey = this.cache.keys().next().value;
      if (oldestKey !== undefined) {
        this.cache.delete(oldestKey);
      }
    }
    this.cache.set(cacheKey, structuredClone(result));

    return result;
  }

  public clearCache(): void {
    this.cache.clear();
    this.keywordRetriever.clearCache();
  }
}
