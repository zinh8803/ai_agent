import { expect, it } from 'vitest';
import { SqliteDatabaseManager } from './database.js';

it.each([false, true])('rejects foreign chunks and filters inconsistent vectors (fallback=%s)', disableNativeVec => {
  const manager = new SqliteDatabaseManager({ dbPath: ':memory:', disableNativeVec });
  try {
    const { knowledgeBases, documents, vectors } = manager.repositories;
    const a = knowledgeBases.create({ name: 'A' });
    const b = knowledgeBases.create({ name: 'B' });
    const document = documents.create({ knowledgeBaseId: b.id, name: 'private.txt', format: 'txt', sizeBytes: 6, sha256: 'private', storagePath: 'private.txt', language: 'en' });
    const [chunk] = documents.finalizeIngestion({ documentId: document.id, extractedText: 'secret', chunks: [{
      chunkIndex: 0, content: 'secret', heading: null, pageNumber: null,
      startOffset: 0, endOffset: 6, tokenCount: 1, embeddingModelVersion: null
    }] });
    const input = { knowledgeBaseId: a.id, modelName: 'test', dimensions: 2,
      items: [{ chunkId: chunk!.id, embedding: [1, 0] }] };
    expect(() => vectors.upsertEmbeddings(input)).toThrow();
    expect(vectors.countByKnowledgeBase(a.id)).toBe(0);
    // Simulate an inconsistent row from an older release or external DB writer.
    manager.db.prepare('INSERT INTO chunk_embeddings (chunk_id, knowledge_base_id, model_name, dimensions, vector_blob, created_at) VALUES (?, ?, ?, ?, ?, ?)')
      .run(chunk!.id, a.id, 'test', 2, Buffer.from(new Float32Array([1, 0]).buffer), new Date().toISOString());
    expect(vectors.searchSemantic({ knowledgeBaseId: a.id, modelName: 'test', queryVector: [1, 0], limit: 5 })).toEqual([]);
    vectors.upsertEmbeddings({ ...input, knowledgeBaseId: b.id });
    expect(vectors.countByKnowledgeBase(b.id)).toBe(1);
    expect(vectors.searchSemantic({ knowledgeBaseId: b.id, modelName: 'test', queryVector: [1, 0], limit: 5 })[0]?.chunk.content).toBe('secret');
  } finally { manager.close(); }
});
