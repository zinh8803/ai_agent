import {
  ExecutionCancelledError,
  NotFoundError,
  type RetrievalOptions,
  type RetrievalResult,
  type Retriever,
  type StorageRepositories,
  normalizeTextNfc
} from '@zinh8803/shared';
import { validateRetrievalOptions } from './input-validation.js';

const STOP_WORDS = new Set([
  'biết',
  'know',
  'tell',
  'about',
  'me',
  'là',
  'của',
  'và',
  'có',
  'những',
  'các',
  'cho',
  'tôi',
  'bạn',
  'hãy',
  'làm',
  'sao',
  'thế',
  'nào',
  'gì',
  'ở',
  'đâu',
  'khi',
  'trong',
  'với',
  'được',
  'để',
  'như',
  'về',
  'một',
  'này',
  'đó',
  'the',
  'is',
  'are',
  'was',
  'were',
  'what',
  'how',
  'why',
  'when',
  'where',
  'who',
  'which',
  'to',
  'in',
  'on',
  'at',
  'of',
  'for',
  'and',
  'or',
  'with',
  'a',
  'an',
  'can',
  'do',
  'does'
]);

export function buildFts5Query(rawQuery: string): {
  normalizedQuery: string;
  ftsQuery: string;
  terms: string[];
} {
  const normalizedQuery = normalizeTextNfc(rawQuery).trim();
  if (!normalizedQuery) {
    return { normalizedQuery: '', ftsQuery: '', terms: [] };
  }

  const rawTokens = normalizedQuery.match(/[\p{L}\p{N}_]+/gu) ?? [];
  const lowerTokens = rawTokens.map((t) => t.toLowerCase());

  const filtered = lowerTokens.filter((t) => t.length > 1 && !STOP_WORDS.has(t));
  const effectiveTokens = filtered.length > 0 ? filtered : lowerTokens;

  const uniqueTerms = Array.from(new Set(effectiveTokens)).slice(0, 24);
  if (uniqueTerms.length === 0) {
    return { normalizedQuery, ftsQuery: '', terms: [] };
  }

  const escapedTerms = uniqueTerms.map((term) => `"${term.replace(/"/g, '""')}"`);
  return {
    normalizedQuery,
    ftsQuery: escapedTerms.join(' OR '),
    terms: uniqueTerms
  };
}

export interface KeywordRetrieverOptions {
  repositories: StorageRepositories;
  defaultCandidateCount?: number;
  defaultTopK?: number;
  maxCacheEntries?: number;
}

export class Fts5KeywordRetriever implements Retriever {
  private readonly repos: StorageRepositories;
  private readonly defaultCandidateCount: number;
  private readonly defaultTopK: number;
  private readonly maxCacheEntries: number;
  private readonly cache = new Map<string, RetrievalResult>();

  constructor(options: KeywordRetrieverOptions) {
    this.repos = options.repositories;
    this.defaultCandidateCount = options.defaultCandidateCount ?? 20;
    this.defaultTopK = options.defaultTopK ?? 5;
    this.maxCacheEntries = options.maxCacheEntries ?? 256;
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

    const candidateCount = options.candidateCount ?? this.defaultCandidateCount;
    const topK = options.topK ?? this.defaultTopK;
    const threshold = options.relevanceThreshold ?? 0;

    const { normalizedQuery, ftsQuery } = buildFts5Query(options.query);
    if (!ftsQuery) {
      return {
        query: options.query,
        normalizedQuery,
        mode: 'keyword',
        chunks: [],
        durationMs: Date.now() - startedAt
      };
    }

    const cacheKey = `${kb.id}:v${kb.indexVersion}:keyword:${ftsQuery}:${candidateCount}:${topK}:${threshold}`;
    const cached = this.cache.get(cacheKey);
    if (cached) {
      return {
        ...structuredClone(cached),
        query: options.query,
        normalizedQuery,
        durationMs: Date.now() - startedAt
      };
    }

    const rawMatches = this.repos.chunks.searchKeyword({
      knowledgeBaseId: kb.id,
      ftsQuery,
      limit: candidateCount
    });

    const seenChunkIds = new Set<string>();
    const deduped = [];
    for (const item of rawMatches) {
      if (seenChunkIds.has(item.chunk.id)) {
        continue;
      }
      if (item.score < threshold) {
        continue;
      }
      seenChunkIds.add(item.chunk.id);
      deduped.push(item);
      if (deduped.length >= topK) {
        break;
      }
    }

    const result: RetrievalResult = {
      query: options.query,
      normalizedQuery,
      mode: 'keyword',
      chunks: deduped,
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
  }
}
