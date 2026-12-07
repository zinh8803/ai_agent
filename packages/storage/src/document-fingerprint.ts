import { createHash } from 'node:crypto';

/** Same NFC/whitespace normalization as document quality checks; empty text is not a duplicate. */
export function documentFingerprint(text: string): string | null {
  const normalized = text.normalize('NFC').replace(/\s+/gu, ' ').trim();
  return normalized ? createHash('sha256').update(normalized).digest('hex') : null;
}
