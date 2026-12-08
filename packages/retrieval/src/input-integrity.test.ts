import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SqliteDatabaseManager } from '@zinh8803/storage';
import { Fts5KeywordRetriever, HybridRetriever, SemanticRetriever } from './index.js';

describe('public retrieval input and cache integrity', () => {
  let db: SqliteDatabaseManager;
  let knowledgeBaseId: string;
  beforeEach(() => {
    db = new SqliteDatabaseManager({ dbPath: ':memory:' });
    knowledgeBaseId = db.repositories.knowledgeBases.create({ name: 'Scoped corpus' }).id;
    const document = db.repositories.documents.create({ knowledgeBaseId, name: 'guide.txt', format: 'txt', sizeBytes: 16, sha256: 'fixture', storagePath: 'fixture', language: 'en' });
    db.repositories.documents.finalizeIngestion({ documentId: document.id, extractedText: 'Alpha port 4317.', chunks: [{ chunkIndex: 0, content: 'Alpha port 4317.', heading: null, pageNumber: null, startOffset: 0, endOffset: 16, tokenCount: 4, embeddingModelVersion: null }] });
  });
  afterEach(() => db.close());

  it('filters inconsistent historical document ownership in keyword search', () => {
    const foreign = db.repositories.knowledgeBases.create({ name: 'Foreign' });
    const search = () => db.repositories.chunks.searchKeyword({ knowledgeBaseId, ftsQuery: 'Alpha', limit: 5 });
    expect(search()).toHaveLength(1);
    db.db.prepare('UPDATE documents SET knowledge_base_id = ? WHERE knowledge_base_id = ?').run(foreign.id, knowledgeBaseId);
    expect(search()).toEqual([]);
  });

  it.each(['keyword', 'hybrid'] as const)('keeps %s cache isolated from caller mutations on misses and hits', async mode => {
    const retriever = mode === 'keyword' ? new Fts5KeywordRetriever({ repositories: db.repositories }) : new HybridRetriever({ repositories: db.repositories });
    const input = { knowledgeBaseId, query: 'Alpha' };
    const first = await retriever.retrieve(input);
    first.chunks[0]!.chunk.content = 'Tampered source';
    first.chunks[0]!.chunk.knowledgeBaseId = 'foreign-kb';
    const second = await retriever.retrieve(input);
    expect(second.chunks[0]!.chunk.content).toBe('Alpha port 4317.');
    expect(second.chunks[0]!.chunk.knowledgeBaseId).toBe(knowledgeBaseId);
    second.chunks.length = 0;
    expect((await retriever.retrieve(input)).chunks).toHaveLength(1);
    if (mode === 'keyword') {
      expect((await retriever.retrieve({ ...input, query: 'the Alpha' })).normalizedQuery).toBe('the Alpha');
    }
  });

  it.each(['keyword', 'hybrid', 'semantic'] as const)('rejects invalid numeric options before %s queries or embedding', async mode => {
    const embed = vi.fn();
    const options = { repositories: db.repositories, embeddingProvider: { name: 'test', embed } };
    const retriever = mode === 'keyword' ? new Fts5KeywordRetriever(options) : mode === 'hybrid' ? new HybridRetriever(options) : new SemanticRetriever(options);
    const search = vi.spyOn(db.repositories.chunks, 'searchKeyword');
    for (const key of ['topK', 'candidateCount']) {
      for (const value of [0, -1, 1.5, NaN, Infinity, 1001]) {
        await expect(retriever.retrieve({ knowledgeBaseId, query: 'Alpha', [key]: value })).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });
      }
    }
    await expect(retriever.retrieve({ knowledgeBaseId, query: 'Alpha', relevanceThreshold: NaN })).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });
    expect(search).not.toHaveBeenCalled();
    expect(embed).not.toHaveBeenCalled();
  });
});
