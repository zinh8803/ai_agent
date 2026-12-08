import {
  ChunkingConfigSchema,
  type ChunkingConfig,
  DeterministicTokenCounter,
  type TokenCounter
} from '@zinh8803/shared';
import type { ParsedDocument } from './loaders.js';

export interface GeneratedChunk {
  chunkIndex: number;
  content: string;
  heading: string | null;
  pageNumber: number | null;
  startOffset: number;
  endOffset: number;
  tokenCount: number;
}

interface TextUnit {
  text: string;
  tokens: number;
  relStart: number;
  relEnd: number;
}

export class ChunkingEngine {
  private readonly config: ChunkingConfig;
  private readonly tokenCounter: TokenCounter;

  constructor(config?: Partial<ChunkingConfig>, tokenCounter?: TokenCounter) {
    this.config = ChunkingConfigSchema.parse({
      chunkSizeTokens: config?.chunkSizeTokens ?? 512,
      chunkOverlapTokens: config?.chunkOverlapTokens ?? 64
    });
    this.tokenCounter = tokenCounter ?? new DeterministicTokenCounter();
  }

  public chunkDocument(parsed: ParsedDocument): GeneratedChunk[] {
    const results: GeneratedChunk[] = [];
    let nextChunkIndex = 0;

    for (const section of parsed.sections) {
      const units = this.splitSectionIntoUnits(section.content);
      if (units.length === 0) {
        continue;
      }

      let windowUnits: TextUnit[] = [];
      let windowTokens = 0;

      const emitWindow = (): void => {
        if (windowUnits.length === 0) {
          return;
        }
        const first = windowUnits[0]!;
        const last = windowUnits[windowUnits.length - 1]!;
        const content = section.content.slice(first.relStart, last.relEnd).trim();
        if (content.length > 0) {
          results.push({
            chunkIndex: nextChunkIndex++,
            content,
            heading: section.heading,
            pageNumber: section.pageNumber,
            startOffset: section.startOffset + first.relStart,
            endOffset: section.startOffset + last.relEnd,
            tokenCount: this.tokenCounter.countTokens(content)
          });
        }
      };

      for (const unit of units) {
        if (
          windowUnits.length > 0 &&
          windowTokens + unit.tokens > this.config.chunkSizeTokens
        ) {
          emitWindow();

          // Build overlap window from trailing units of previous window
          const overlapUnits: TextUnit[] = [];
          let overlapTokens = 0;
          if (this.config.chunkOverlapTokens > 0) {
            for (let i = windowUnits.length - 1; i >= 0; i--) {
              const candidate = windowUnits[i]!;
              if (overlapTokens + candidate.tokens > this.config.chunkOverlapTokens) {
                break;
              }
              overlapUnits.unshift(candidate);
              overlapTokens += candidate.tokens;
            }
          }

          windowUnits = overlapUnits;
          windowTokens = overlapTokens;

          // Ensure the overlap + incoming unit doesn't still overflow chunkSizeTokens
          while (
            windowUnits.length > 0 &&
            windowTokens + unit.tokens > this.config.chunkSizeTokens
          ) {
            const dropped = windowUnits.shift()!;
            windowTokens -= dropped.tokens;
          }
        }

        windowUnits.push(unit);
        windowTokens += unit.tokens;
      }

      emitWindow();
    }

    return results;
  }

  private splitSectionIntoUnits(sectionText: string): TextUnit[] {
    const units: TextUnit[] = [];
    // Split by paragraph breaks (`\n\n+`) while tracking exact character offsets
    const paragraphRegex = /\n{2,}/g;
    let lastIdx = 0;
    let match: RegExpExecArray | null;

    const paragraphs: Array<{ text: string; start: number; end: number }> = [];
    while ((match = paragraphRegex.exec(sectionText)) !== null) {
      const slice = sectionText.slice(lastIdx, match.index);
      if (slice.trim().length > 0) {
        paragraphs.push({ text: slice, start: lastIdx, end: match.index });
      }
      lastIdx = match.index + match[0].length;
    }
    const tail = sectionText.slice(lastIdx);
    if (tail.trim().length > 0) {
      paragraphs.push({ text: tail, start: lastIdx, end: sectionText.length });
    }

    for (const para of paragraphs) {
      const paraTokens = this.tokenCounter.countTokens(para.text);
      if (paraTokens <= this.config.chunkSizeTokens) {
        units.push({
          text: para.text,
          tokens: paraTokens,
          relStart: para.start,
          relEnd: para.end
        });
      } else {
        units.push(...this.splitParagraphIntoSentences(para.text, para.start));
      }
    }

    return units;
  }

  private splitParagraphIntoSentences(paragraph: string, baseOffset: number): TextUnit[] {
    const units: TextUnit[] = [];
    const sentenceBoundaryRegex = /(?<=[.!?])\s+|\n+/g;
    let lastIdx = 0;
    let match: RegExpExecArray | null;

    const sentences: Array<{ text: string; start: number; end: number }> = [];
    while ((match = sentenceBoundaryRegex.exec(paragraph)) !== null) {
      const slice = paragraph.slice(lastIdx, match.index);
      if (slice.trim().length > 0) {
        sentences.push({ text: slice, start: lastIdx, end: match.index });
      }
      lastIdx = match.index + match[0].length;
    }
    const tail = paragraph.slice(lastIdx);
    if (tail.trim().length > 0) {
      sentences.push({ text: tail, start: lastIdx, end: paragraph.length });
    }

    for (const sent of sentences) {
      const tokens = this.tokenCounter.countTokens(sent.text);
      if (tokens <= this.config.chunkSizeTokens) {
        units.push({
          text: sent.text,
          tokens,
          relStart: baseOffset + sent.start,
          relEnd: baseOffset + sent.end
        });
      } else {
        // Hard fallback for extraordinarily long uninterrupted text (e.g. minified line)
        let cursor = 0;
        while (cursor < sent.text.length) {
          const remaining = sent.text.slice(cursor);
          let piece = this.tokenCounter.truncateToTokens(remaining, this.config.chunkSizeTokens);
          if (piece.length === 0) {
            piece = remaining.slice(0, Math.max(1, Math.min(remaining.length, 256)));
          }
          units.push({
            text: piece,
            tokens: this.tokenCounter.countTokens(piece),
            relStart: baseOffset + sent.start + cursor,
            relEnd: baseOffset + sent.start + cursor + piece.length
          });
          cursor += piece.length;
          while (cursor < sent.text.length && /\s/.test(sent.text[cursor]!)) {
            cursor++;
          }
        }
      }
    }

    return units;
  }
}
