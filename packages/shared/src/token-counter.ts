import type { TokenCounter } from './ports.js';
import { normalizeTextNfc } from './security.js';

function containsNonAscii(text: string): boolean {
  for (let i = 0; i < text.length; i++) {
    if (text.charCodeAt(i) > 127) {
      return true;
    }
  }
  return false;
}

/**
 * Deterministic, pure-TypeScript token counter calibrated for Vietnamese, English, and code.
 * Avoids heavy external tokenizer binaries while providing accurate chunk & context budgeting.
 */
export class DeterministicTokenCounter implements TokenCounter {
  public countTokens(text: string): number {
    if (!text) {
      return 0;
    }

    const normalized = normalizeTextNfc(text).trim();
    if (!normalized) {
      return 0;
    }

    // Split into words, CJK/special characters, and punctuation/operators
    const segments =
      normalized.match(/[\p{L}\p{N}_]+|[^\s\p{L}\p{N}_]/gu) ?? [];

    let count = 0;
    for (const seg of segments) {
      const hasNonAscii = containsNonAscii(seg);
      if (seg.length <= 4) {
        // Short English words, Vietnamese syllables (typically 2-6 chars), or punctuation
        // Non-ASCII diacritics in Vietnamese often split into ~1.25 subword tokens in BPE
        count += hasNonAscii ? 1.25 : 1;
      } else {
        // Longer identifiers or compound words split roughly every 4 characters
        const divisor = hasNonAscii ? 3.2 : 4;
        count += Math.ceil(seg.length / divisor);
      }
    }

    return Math.max(1, Math.ceil(count));
  }

  public truncateToTokens(text: string, maxTokens: number): string {
    if (maxTokens <= 0 || !text) {
      return '';
    }

    if (this.countTokens(text) <= maxTokens) {
      return text;
    }

    // Binary search by character index on NFC-normalized text
    const normalized = normalizeTextNfc(text);
    let low = 0;
    let high = normalized.length;
    let best = 0;

    while (low <= high) {
      const mid = Math.floor((low + high) / 2);
      const candidate = normalized.slice(0, mid);
      const tokens = this.countTokens(candidate);

      if (tokens <= maxTokens) {
        best = mid;
        low = mid + 1;
      } else {
        high = mid - 1;
      }
    }

    return normalized.slice(0, best).trimEnd();
  }
}
