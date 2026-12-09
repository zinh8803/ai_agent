import type {
  ChunkRepository,
  Citation,
  CitationEnginePort,
  RetrievedChunk,
  VerifiedCitationsResult
} from '@zinh8803/shared';

function escapeXmlAttr(val: string): string {
  return val
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function buildExcerpt(content: string, maxChars = 240): string {
  const compact = content.replace(/\s+/g, ' ').trim();
  if (compact.length <= maxChars) {
    return compact;
  }
  return `${compact.slice(0, maxChars - 1).trimEnd()}…`;
}

/**
 * Expands multi-number bracket citations like `[1, 2]` or `[1, 3, 4]` into `[1] [2]`
 * while leaving Markdown links `[text](url)` untouched.
 */
function normalizeMultiCitationBrackets(answer: string): string {
  return answer.replace(/\[(\d+(?:\s*,\s*\d+)+)\](?!\()/g, (_full, inner: string) => {
    const nums = inner
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    return nums.map((n) => `[${n}]`).join(' ');
  });
}

export class CitationEngine implements CitationEnginePort {
  constructor(private readonly chunkRepository: ChunkRepository) {}

  public formatSourcesForPrompt(chunks: RetrievedChunk[]): string {
    if (chunks.length === 0) {
      return '';
    }

    return chunks
      .map((rc, idx) => {
        const sourceNum = idx + 1;
        const attrs = [
          `index="${sourceNum}"`,
          `document_id="${escapeXmlAttr(rc.chunk.documentId)}"`,
          `document_name="${escapeXmlAttr(rc.documentName)}"`,
          `chunk_id="${escapeXmlAttr(rc.chunk.id)}"`
        ];
        if (rc.chunk.heading) {
          attrs.push(`heading="${escapeXmlAttr(rc.chunk.heading)}"`);
        }
        if (rc.chunk.pageNumber !== null) {
          attrs.push(`page="${rc.chunk.pageNumber}"`);
        }
        return `[${sourceNum}]
<source ${attrs.join(' ')}>\n${escapeXmlAttr(rc.chunk.content)}\n</source>`;
      })
      .join('\n\n');
  }

  public verifyAndExtract(params: {
    answer: string;
    knowledgeBaseId: string;
    retrievedChunks: RetrievedChunk[];
  }): VerifiedCitationsResult {
    const normalizedAnswer = normalizeMultiCitationBrackets(params.answer);
    const bracketRegex = /\[(\d+)\](?!\()/g;

    // Collect referenced 1-based indices in order of appearance
    const referencedIndices: number[] = [];
    let match: RegExpExecArray | null;
    while ((match = bracketRegex.exec(normalizedAnswer)) !== null) {
      const idx = Number.parseInt(match[1]!, 10);
      if (Number.isInteger(idx) && !referencedIndices.includes(idx)) {
        referencedIndices.push(idx);
      }
    }

    if (referencedIndices.length === 0) {
      return {
        cleanedAnswer: normalizedAnswer.trim(),
        citations: [],
        invalidCitationNumbers: []
      };
    }

    // Verify referenced chunks actually exist in SQLite for this exact Knowledge Base
    const candidateChunkIds = referencedIndices
      .map((idx) => params.retrievedChunks[idx - 1]?.chunk.id)
      .filter((id): id is string => Boolean(id));

    const dbChunks = this.chunkRepository.findByIds(params.knowledgeBaseId, candidateChunkIds);
    const verifiedDbChunkMap = new Map(dbChunks.map((c) => [c.id, c]));

    const validCitations: Omit<Citation, 'id' | 'messageId'>[] = [];
    const validIndexSet = new Set<number>();
    const invalidCitationNumbers: number[] = [];

    for (const citationNum of referencedIndices) {
      const retrieved = params.retrievedChunks[citationNum - 1];
      if (!retrieved) {
        invalidCitationNumbers.push(citationNum);
        continue;
      }

      const dbChunk = verifiedDbChunkMap.get(retrieved.chunk.id);
      if (!dbChunk || dbChunk.knowledgeBaseId !== params.knowledgeBaseId ||
        retrieved.chunk.knowledgeBaseId !== params.knowledgeBaseId ||
        dbChunk.content !== retrieved.chunk.content || dbChunk.documentId !== retrieved.chunk.documentId ||
        dbChunk.pageNumber !== retrieved.chunk.pageNumber || dbChunk.heading !== retrieved.chunk.heading) {
        invalidCitationNumbers.push(citationNum);
        continue;
      }

      validIndexSet.add(citationNum);
      validCitations.push({
        knowledgeBaseId: dbChunk.knowledgeBaseId,
        citationIndex: citationNum,
        documentId: dbChunk.documentId,
        documentName: retrieved.documentName,
        chunkId: dbChunk.id,
        heading: dbChunk.heading,
        pageNumber: dbChunk.pageNumber,
        excerpt: buildExcerpt(dbChunk.content),
        verified: true
      });
    }

    // Remove hallucinated/unverified citation brackets from cleanedAnswer
    const cleanedAnswer = normalizedAnswer
      .replace(/\[(\d+)\](?!\()/g, (full, numStr: string) => {
        const num = Number.parseInt(numStr, 10);
        return validIndexSet.has(num) ? full : '';
      })
      .replace(/[ \t]{2,}/g, ' ')
      .replace(/ +([.,;!?])/g, '$1')
      .trim();

    return {
      cleanedAnswer,
      citations: validCitations.sort((a, b) => a.citationIndex - b.citationIndex),
      invalidCitationNumbers
    };
  }
}
export * from './source-context.js';
