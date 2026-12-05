import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { SqliteDatabaseManager } from '@lka/storage';
import { CitationEngine } from './index.js';

describe('@lka/citations', () => {
  let dbManager: SqliteDatabaseManager;

  beforeEach(() => {
    dbManager = new SqliteDatabaseManager({ dbPath: ':memory:' });
  });

  afterEach(() => {
    dbManager.close();
  });

  it('verifies real citations against SQLite DB and strips hallucinated citation numbers', () => {
    const { knowledgeBases, documents, chunks } = dbManager.repositories;
    const kb = knowledgeBases.create({ name: 'Security KB' });
    const doc = documents.create({
      knowledgeBaseId: kb.id,
      name: 'security.md',
      format: 'md',
      sizeBytes: 150,
      sha256: 'sec-hash',
      storagePath: 'documents/kb/security.md',
      language: 'vi'
    });

    const savedChunks = documents.finalizeIngestion({
      documentId: doc.id,
      extractedText: 'API chỉ lắng nghe tại 127.0.0.1.',
      chunks: [
        {
          chunkIndex: 0,
          content: 'API mặc định chỉ lắng nghe tại 127.0.0.1 để bảo mật.',
          heading: 'Network Binding',
          pageNumber: null,
          startOffset: 0,
          endOffset: 52,
          tokenCount: 14,
          embeddingModelVersion: null
        }
      ]
    });

    const retrieved = [
      {
        chunk: savedChunks[0]!,
        documentName: 'security.md',
        score: 3.5,
        source: 'keyword' as const
      }
    ];

    const engine = new CitationEngine(chunks);
    const promptBlock = engine.formatSourcesForPrompt(retrieved);
    expect(promptBlock).toContain('<source index="1"');
    expect(promptBlock).toContain('heading="Network Binding"');

    // Answer includes valid [1], multi-bracket [1, 99], and a Markdown link [2](https://example.com)
    const result = engine.verifyAndExtract({
      answer:
        'API mặc định lắng nghe ở 127.0.0.1 [1, 99]. Xem thêm [2](https://example.com).',
      knowledgeBaseId: kb.id,
      retrievedChunks: retrieved
    });

    expect(result.citations).toHaveLength(1);
    expect(result.citations[0]?.citationIndex).toBe(1);
    expect(result.citations[0]?.chunkId).toBe(savedChunks[0]!.id);
    expect(result.invalidCitationNumbers).toEqual([99]);
    expect(result.cleanedAnswer).toBe(
      'API mặc định lắng nghe ở 127.0.0.1 [1]. Xem thêm [2](https://example.com).'
    );
  });
});
