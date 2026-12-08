import { ExecutionCancelledError, type QueryRewriterPort } from '@zinh8803/shared';

/** Bounded offline alternatives; preserves identifiers and never invents facts or synonyms. */
export class KeywordQueryRewriter implements QueryRewriterPort {
  public async rewrite(input: {
    question: string;
    previousQueries: readonly string[];
    signal?: AbortSignal;
  }): Promise<string | null> {
    if (input.signal?.aborted) throw new ExecutionCancelledError();
    const keywords = input.question
      .normalize('NFC')
      .replace(/\b(please|explain|how|does|what|is|the|can|you|tell|me|about)\b/giu, ' ')
      .replace(/(?:vui lòng|giải thích|làm thế nào|là gì|cho tôi|hãy)/giu, ' ')
      .replace(/[^\p{L}\p{N}_+#.-]+/gu, ' ')
      .trim()
      .replace(/\s+/gu, ' ');
    const words = keywords.split(' ').filter(Boolean);
    const candidates = [
      keywords,
      words.slice(0, Math.max(1, Math.ceil(words.length / 2))).join(' ')
    ];
    const key = (query: string): string =>
      query.normalize('NFC').trim().toLowerCase().replace(/\s+/gu, ' ');
    return (
      candidates.find(
        (candidate) =>
          candidate && !input.previousQueries.some((old) => key(old) === key(candidate))
      ) ?? null
    );
  }
}
