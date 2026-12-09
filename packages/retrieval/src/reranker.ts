import {
  ExecutionCancelledError,
  type Reranker,
  type RetrievedChunk,
  normalizeTextNfc
} from '@zinh8803/shared';
import { buildFts5Query } from './keyword-retriever.js';

/**
 * Lightweight, deterministic local reranker that refines candidate ordering
 * using exact phrase match, heading coverage, and distinct query-term density.
 * Runs completely in-memory with zero extra LLM latency.
 */
export class TermCoverageReranker implements Reranker {
  public readonly name = 'term-coverage-reranker';

  public async rerank(params: {
    query: string;
    chunks: RetrievedChunk[];
    topK: number;
    signal?: AbortSignal;
  }): Promise<RetrievedChunk[]> {
    if (params.signal?.aborted) {
      throw new ExecutionCancelledError();
    }
    if (params.chunks.length === 0) {
      return [];
    }

    const normQuery = normalizeTextNfc(params.query).toLowerCase().trim();
    const queryTerms = Array.from(
      new Set(buildFts5Query(normQuery).terms)
    );

    if (queryTerms.length === 0) {
      return params.chunks.slice(0, params.topK);
    }

    const maxScore = Math.max(...params.chunks.map(item => Math.abs(item.score)), 0.000001);
    const rescored = params.chunks.map((item) => {
      const contentLower = normalizeTextNfc(item.chunk.content).toLowerCase();
      const headingLower = item.chunk.heading
        ? normalizeTextNfc(item.chunk.heading).toLowerCase()
        : '';

      const contentTerms = new Set(contentLower.match(/[\p{L}\p{N}_]+/gu) ?? []);
      const headingTerms = new Set(headingLower.match(/[\p{L}\p{N}_]+/gu) ?? []);
      let matchedTerms = 0;
      let headingMatches = 0;
      for (const term of queryTerms) {
        if (contentTerms.has(term)) {
          matchedTerms++;
        }
        if (headingLower && headingTerms.has(term)) {
          headingMatches++;
        }
      }

      const termCoverage = matchedTerms / queryTerms.length;
      const headingBoost = headingMatches / queryTerms.length;
      const exactPhraseBoost =
        normQuery.length >= 4 && contentLower.includes(normQuery) ? 0.25 : 0;

      const plain = contentLower.normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/g, 'd');
      const navigational = /(?:^|\n)\s*(?:muc luc|noi dung chinh|tai lieu tham khao|table of contents|references)\s*(?:\n|$)/u.test(plain);
      const plainQuery = normQuery.normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/g, 'd');
      const asksNavigation = /muc luc|noi dung chinh|tai lieu tham khao|table of contents|references/u.test(plainQuery);
      const explanatory = /\b(?:la|gom|bao gom|dac diem|dinh nghia|co nghia|is|means|consists)\b/u.test(plain);
      // Demote navigation-only pages; retain them when explicitly requested.
      const rerankedScore = 0.05 * item.score / maxScore + termCoverage * 0.35 + headingBoost * 0.2 + exactPhraseBoost
        + (explanatory && termCoverage >= 0.5 ? 0.08 : 0) - (navigational && !asksNavigation ? 0.4 : 0);

      return {
        ...item,
        score: rerankedScore
      };
    });

    rescored.sort((a, b) => b.score - a.score);
    const seen = new Set<string>();
    return rescored.filter(item => {
      const key = item.chunk.content.normalize('NFC').replace(/\s+/gu, ' ').trim();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    }).slice(0, params.topK);
  }
}
