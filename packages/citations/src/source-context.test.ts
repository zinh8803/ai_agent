import { expect, it } from 'vitest';
import type { Document, DocumentChunk } from '@zinh8803/shared';
import { buildSourceContext } from './source-context.js';
const content = 'Nguyễn Văn A';
const text = `Tên cũ: ${content}\nTên được trích: ${content}\nNgữ cảnh sau.`;
const start = text.lastIndexOf(content);
const doc = { id: 'doc', knowledgeBaseId: 'kb', name: 'roles.txt', version: 2, extractedText: text } as Document;
const chunk = { id: 'chunk', documentId: 'doc', knowledgeBaseId: 'kb', content, startOffset: start, endOffset: start + content.length, heading: 'Vai trò', pageNumber: 3 } as DocumentChunk;
it('locates the exact repeated Unicode passage by stored offsets', () => {
  const result = buildSourceContext(doc, chunk);
  expect(result.startOffset).toBe(start);
  expect(result.before + result.content + result.after).toBe(text);
  expect(result.pageNumber).toBe(3);
});
it('does not guess positions when offsets are stale and rejects foreign scope', () => {
  expect(buildSourceContext(doc, { ...chunk, startOffset: 0 }).startOffset).toBeNull();
  expect(() => buildSourceContext(doc, { ...chunk, knowledgeBaseId: 'foreign' })).toThrow();
});
