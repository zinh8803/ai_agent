import { expect, it } from 'vitest';
import type { RetrievedChunk } from '@zinh8803/shared';
import { TermCoverageReranker } from './reranker.js';

it.each(['tai lieu tham khao', 'muc luc', 'noi dung chinh'])('does not penalize navigation explicitly requested without accents: %s', async query => {
  const content = ({ 'tai lieu tham khao': 'Tài liệu tham khảo', 'muc luc': 'Mục lục', 'noi dung chinh': 'Nội dung chính' })[query]!;
  const item: RetrievedChunk = { documentName: 'guide', score: 1, source: 'keyword', chunk: {
    id: 'chunk', knowledgeBaseId: 'kb', documentId: 'doc', chunkIndex: 0, content: `${content}\nEntry`, heading: null, pageNumber: null, startOffset: 0, endOffset: 20, tokenCount: 5, embeddingModelVersion: null, createdAt: ''
  } };
  const ranker = new TermCoverageReranker();
  const result = await ranker.rerank({ query, chunks: [item], topK: 1 });
  expect(result[0]!.score).toBeGreaterThanOrEqual(0.05);
  const unrelated = await ranker.rerank({ query: 'Explain encapsulation', chunks: [item], topK: 1 });
  expect(unrelated[0]!.score).toBeLessThan(0);
});
