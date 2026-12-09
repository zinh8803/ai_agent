import type {
  AnswerAssessment,
  ChunkRepository,
  CitationEnginePort,
  EvidenceAssessment,
  EvidenceInput,
  EvidenceValidatorPort
} from '@zinh8803/shared';

const normalize = (text: string): string =>
  text.normalize('NFC').toLowerCase().replace(/\s+/gu, ' ').trim();

/** Conservative, deterministic checks. Semantic paraphrases require a replacement port. */
export class EvidenceValidator implements EvidenceValidatorPort {
  constructor(
    private readonly repository: ChunkRepository,
    private readonly citations: CitationEnginePort
  ) {}

  public beforeGeneration(input: EvidenceInput): EvidenceAssessment {
    const stored = new Map(
      this.repository
        .findByIds(
          input.knowledgeBaseId,
          input.chunks.map(({ chunk }) => chunk.id)
        )
        .map((chunk) => [chunk.id, chunk])
    );
    const issues: string[] = [];
    const seen = new Set<string>();
    const chunks = input.chunks.filter(({ chunk }) => {
      const actual = stored.get(chunk.id);
      if (
        chunk.knowledgeBaseId !== input.knowledgeBaseId ||
        !actual ||
        actual.content !== chunk.content ||
        actual.documentId !== chunk.documentId
      ) {
        issues.push('invalid_source');
        return false;
      }
      if (!actual.content.trim() || seen.has(chunk.id)) return false;
      seen.add(chunk.id);
      return true;
    });
    if (!chunks.length) issues.push('no_evidence');
    // Detect direct numeric disagreements in identically worded assertions.
    const facts = new Map<string, string>();
    for (const { chunk } of chunks) {
      for (const sentence of chunk.content.split(/(?<=[.!?])\s+|\n+/u)) {
        const value = normalize(sentence);
        if (!/\d/u.test(value) || !/\p{L}/u.test(value)) continue;
        // Numbered chapters, figures and workflow steps are not factual contradictions.
        // Only compare explicit declarative numeric assertions; still a heuristic.
        if (!/(?:\b(?:is|are|equals|has)\b|(?:^|\s)(?:là|bằng|có)(?:\s|$))/u.test(value)) continue;
        const key = value.replace(/\d+(?:[.,]\d+)?/gu, '#');
        const previous = facts.get(key);
        if (previous && previous !== value) issues.push('conflicting_evidence');
        facts.set(key, value);
      }
    }
    return {
      sufficient: chunks.length > 0 && issues.length === 0,
      chunks,
      issues: [...new Set(issues)]
    };
  }

  public afterGeneration(input: EvidenceInput & { answer: string }): AnswerAssessment {
    const evidence = this.beforeGeneration(input);
    const verification = this.citations.verifyAndExtract({
      answer: input.answer,
      knowledgeBaseId: input.knowledgeBaseId,
      retrievedChunks: input.chunks
    });
    const issues = [...evidence.issues];
    if (verification.invalidCitationNumbers.length) issues.push('invalid_citation');
    const claims = verification.cleanedAnswer
      .split(/(?<=[.!?])\s+|\n+/u)
      .filter((line) => line.trim());
    if (!claims.length) issues.push('empty_answer');
    for (const claim of claims) {
      const indices = [...claim.matchAll(/\[(\d+)\]/gu)].map((match) => Number(match[1]));
      const text = normalize(
        claim
          .replace(/\[\d+\]/gu, '')
          .replace(/[.!?]+$/u, '')
          .replace(/^[-*]\s*/u, '')
      );
      const supported = indices.some((index) => {
        const source = input.chunks[index - 1];
        return (
          source &&
          verification.citations.some((citation) => citation.citationIndex === index) &&
          normalize(source.chunk.content).includes(text) &&
          text.length > 0
        );
      });
      if (!supported) issues.push('unverified_claim');
    }
    return { supported: issues.length === 0, issues: [...new Set(issues)], verification };
  }
}
