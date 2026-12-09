import { type Document, type DocumentChunk, type DocumentQualityReport, nowIso } from '@zinh8803/shared';

/** Deterministic extraction checks, not a factual or completeness score. */
export function inspectDocumentQuality(document: Document, chunks: DocumentChunk[], peers: Document[], knownDuplicates?: DocumentQualityReport['duplicates']): DocumentQualityReport {
  const text = document.extractedText;
  const issues: DocumentQualityReport['issues'] = [];
  const normalized = (value: string) => value.normalize('NFC').replace(/\s+/gu, ' ').trim();
  const content = normalized(text);
  if (document.status !== 'Ready') issues.push({ code: 'not_ready', count: 1 });
  if (!content) issues.push({ code: 'empty_text', count: 1 });
  else if (content.length < 80) issues.push({ code: 'short_text', count: content.length });
  const replacementCount = (text.match(/\uFFFD/gu) ?? []).length;
  if (replacementCount) issues.push({ code: 'replacement_characters', count: replacementCount });
  const controls = [...text].filter(char => {
    const code = char.codePointAt(0)!;
    return (code < 32 && ![9, 10, 13].includes(code)) || code === 127;
  }).length;
  if (controls) issues.push({ code: 'control_characters', count: controls });
  // Use extracted paragraphs rather than overlapping chunks (overlap is intentional).
  const passages = new Map<string, number>();
  for (const paragraph of text.split(/\n\s*\n/gu)) {
    const key = normalized(paragraph);
    if (key.length >= 80) passages.set(key, (passages.get(key) ?? 0) + 1);
  }
  const repeated = [...passages.values()].filter(count => count >= 3).reduce((sum, count) => sum + count - 1, 0);
  if (repeated) issues.push({ code: 'repeated_passages', count: repeated });
  const duplicates = knownDuplicates ?? (content ? peers.filter(peer => peer.knowledgeBaseId === document.knowledgeBaseId && peer.id !== document.id && peer.status === 'Ready' && normalized(peer.extractedText) === content)
    .map(peer => ({ documentId: peer.id, name: peer.name })) : []);
  if (duplicates.length) issues.push({ code: 'duplicate_document', count: duplicates.length });
  const scopedChunks = chunks.filter(chunk => chunk.knowledgeBaseId === document.knowledgeBaseId && chunk.documentId === document.id);
  const invalid = scopedChunks.filter(chunk => chunk.startOffset < 0 || chunk.endOffset > text.length || chunk.endOffset <= chunk.startOffset || text.slice(chunk.startOffset, chunk.endOffset).trim() !== chunk.content).length;
  if (invalid) issues.push({ code: 'invalid_chunk_offsets', count: invalid });
  return { documentId: document.id, checkedAt: nowIso(), status: !content || document.status === 'Failed' ? 'error' : issues.length ? 'warning' : 'ok', characterCount: content.length, chunkCount: scopedChunks.length, issues, duplicates };
}
