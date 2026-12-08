import { expect, it } from 'vitest';
import type { Document, DocumentChunk } from '@zinh8803/shared';
import { inspectDocumentQuality } from './document-quality.js';
const text = 'Tài liệu có nội dung đủ dài để kiểm tra việc đọc văn bản tiếng Việt và đối chiếu với dữ liệu đã lập chỉ mục.';
const doc: Document = { id: 'doc', knowledgeBaseId: 'kb', name: 'guide.txt', format: 'txt', sizeBytes: 200, sha256: 'hash', storagePath: 'unused', extractedText: text, language: 'vi', chunkCount: 1, version: 1, status: 'Ready', errorMessage: null, createdAt: '', updatedAt: '' };
const chunk: DocumentChunk = { id: 'chunk', documentId: doc.id, knowledgeBaseId: doc.knowledgeBaseId, chunkIndex: 0, content: text, heading: null, pageNumber: null, startOffset: 0, endOffset: text.length, tokenCount: 35, embeddingModelVersion: null, createdAt: '' };
it('reports clean Vietnamese text without treating chunk overlap as duplicate passages', () => {
  const report = inspectDocumentQuality(doc, [chunk, { ...chunk, id: 'overlap' }], [doc]);
  expect(report.status).toBe('ok');
  expect(report.issues).toEqual([]);
});
it('finds whitespace-normalized duplicates only within the same KB', () => {
  const report = inspectDocumentQuality(doc, [chunk], [doc, { ...doc, id: 'other', name: 'copy.txt', extractedText: ` ${text.replaceAll(' ', '  ')}\n` }, { ...doc, id: 'secret', knowledgeBaseId: 'foreign' }]);
  expect(report.duplicates).toEqual([{ documentId: 'other', name: 'copy.txt' }]);
  expect(report.status).toBe('warning');
});
it('flags repeated paragraphs, corrupt characters and invalid positions', () => {
  const report = inspectDocumentQuality({ ...doc, extractedText: [text, text, text, '\uFFFD\u0001'].join('\n\n') }, [{ ...chunk, startOffset: 5 }], []);
  expect(report.issues.map(issue => issue.code)).toEqual(expect.arrayContaining(['replacement_characters', 'control_characters', 'repeated_passages', 'invalid_chunk_offsets']));
});
it('reports empty failed extraction and treats short documents as warnings, not factual failures', () => {
  expect(inspectDocumentQuality({ ...doc, status: 'Failed', extractedText: '' }, [], []).status).toBe('error');
  expect(inspectDocumentQuality({ ...doc, extractedText: 'Ghi chú ngắn.' }, [], []).issues).toContainEqual({ code: 'short_text', count: 13 });
});
