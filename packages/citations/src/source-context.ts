import { type Document, type DocumentChunk, type DocumentSourceContext, ValidationError } from '@zinh8803/shared';

export function buildSourceContext(document: Document, chunk: DocumentChunk): DocumentSourceContext {
  if (document.id !== chunk.documentId || document.knowledgeBaseId !== chunk.knowledgeBaseId) throw new ValidationError('Source does not belong to this document and knowledge base');
  const raw = document.extractedText.slice(chunk.startOffset, chunk.endOffset);
  const located = chunk.startOffset >= 0 && chunk.endOffset <= document.extractedText.length && chunk.endOffset > chunk.startOffset && raw.trim() === chunk.content;
  const start = located ? chunk.startOffset + raw.indexOf(chunk.content) : null;
  const end = start === null ? null : start + chunk.content.length;
  return { documentId: document.id, documentName: document.name, documentVersion: document.version,
    chunkId: chunk.id, heading: chunk.heading, pageNumber: chunk.pageNumber,
    before: start === null ? '' : document.extractedText.slice(Math.max(0, start - 800), start),
    content: chunk.content, after: end === null ? '' : document.extractedText.slice(end, end + 800),
    startOffset: start, endOffset: end };
}
