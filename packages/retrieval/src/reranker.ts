import {
  ExecutionCancelledError,
  type Reranker,
  type RetrievedChunk,
  normalizeTextNfc
} from '@lka/shared';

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
      new Set((normQuery.match(/[\p{L}\p{N}_]+/gu) ?? []).filter((t) => t.length > 1))
    );

    if (queryTerms.length === 0) {
      return params.chunks.slice(0, params.topK);
    }

    const rescored = params.chunks.map((item) => {
      const contentLower = normalizeTextNfc(item.chunk.content).toLowerCase();
      const headingLower = item.chunk.heading
        ? normalizeTextNfc(item.chunk.heading).toLowerCase()
        : '';

      let matchedTerms = 0;
      let headingMatches = 0;
      for (const term of queryTerms) {
        if (contentLower.includes(term)) {
          matchedTerms++;
        }
        if (headingLower && headingLower.includes(term)) {
          headingMatches++;
        }
      }

      const termCoverage = matchedTerms / queryTerms.length;
      const headingBoost = headingMatches / queryTerms.length;
      const exactPhraseBoost =
        normQuery.length >= 4 && contentLower.includes(normQuery) ? 0.25 : 0;

      // Combine base retrieval score with bounded lexical/heading boosts
      const rerankedScore =
        item.score + termCoverage * 0.35 + headingBoost * 0.2 + exactPhraseBoost;

      return {
        ...item,
        score: rerankedScore
      };
    });

    rescored.sort((a, b) => b.score - a.score);
    return rescored.slice(0, params.topK);
  }
}
