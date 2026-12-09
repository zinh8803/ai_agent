import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { EmbeddingOptions, EmbeddingProvider, EmbeddingResult } from '@zinh8803/shared';
import { SqliteDatabaseManager } from '@zinh8803/storage';
import {
  Fts5KeywordRetriever,
  HybridRetriever,
  SemanticRetriever,
  TermCoverageReranker,
  buildFts5Query
} from './index.js';

class MockEmbeddingProvider implements EmbeddingProvider {
  public readonly name = 'mock-embedding';

  public async embed(options: EmbeddingOptions): Promise<EmbeddingResult> {
    const embeddings = options.texts.map((text) => {
      const lower = text.toLowerCase();
      // Semantic dimension 0: "authentication / đăng nhập / xác thực / mật khẩu"
      if (
        lower.includes('đăng nhập') ||
        lower.includes('xác thực') ||
        lower.includes('oauth2') ||
        lower.includes('login')
      ) {
        return [0.98, 0.02, 0.0];
      }
      // Semantic dimension 1: "caching / bộ nhớ đệm / redis"
      if (lower.includes('cache') || lower.includes('bộ nhớ đệm')) {
        return [0.02, 0.98, 0.0];
      }
      return [0.1, 0.1, 0.95];
    });

    return {
      model: options.model,
      dimensions: 3,
      embeddings
    };
  }
}

describe('@zinh8803/retrieval', () => {
  let dbManager: SqliteDatabaseManager;

  beforeEach(() => {
    dbManager = new SqliteDatabaseManager({ dbPath: ':memory:' });
  });

  afterEach(() => {
    dbManager.close();
  });

  it('prefers explanations over navigation across files and avoids embedding only for strong phrases', async () => {
    const repos = dbManager.repositories;
    const kb = repos.knowledgeBases.create({ name: 'Mixed files', embeddingModel: 'bge-m3' });
    const texts = [
      'NỘI DUNG CHÍNH\nLập trình hướng đối tượng\nLớp và đối tượng\nTính kế thừa',
      'Lập trình hướng đối tượng có đặc điểm: đóng gói, kế thừa, đa hình.',
      'Lập trình hướng đối tượng có đặc điểm: đóng gói, kế thừa, đa hình.',
      'TÀI LIỆU THAM KHẢO\nLập trình hướng đối tượng, tác giả A, 2020.',
      'Quản lý bán hoa và quy trình giao hàng.'
    ];
    const provider = new MockEmbeddingProvider();
    for (const [index, text] of texts.entries()) {
      const doc = repos.documents.create({ knowledgeBaseId: kb.id, name: `file${index}.txt`, format: 'txt', sizeBytes: text.length, sha256: `fixture${index}`, storagePath: `fixture${index}`, language: 'vi' });
      const chunks = repos.documents.finalizeIngestion({ documentId: doc.id, extractedText: text, chunks: [{ chunkIndex: 0, content: text, heading: null, pageNumber: null, startOffset: 0, endOffset: text.length, tokenCount: 30, embeddingModelVersion: 'bge-m3' }] });
      repos.vectors.upsertEmbeddings({ knowledgeBaseId: kb.id, modelName: 'bge-m3', dimensions: 3, items: [{ chunkId: chunks[0]!.id, embedding: [0.1, 0.1, 0.95] }] });
    }
    const embed = vi.spyOn(provider, 'embed');
    const retriever = new HybridRetriever({ repositories: repos, embeddingProvider: provider, reranker: new TermCoverageReranker(), enableReranking: true });
    const result = await retriever.retrieve({ knowledgeBaseId: kb.id, query: 'bạn biết gì về lập trình hướng đối tượng', preferKeyword: true, topK: 2 });
    expect(result.mode).toBe('keyword');
    expect(result.chunks[0]!.chunk.content).toContain('đóng gói');
    expect(new Set(result.chunks.map(item => item.chunk.content)).size).toBe(result.chunks.length);
    expect(embed).not.toHaveBeenCalled();
    await retriever.retrieve({ knowledgeBaseId: kb.id, query: 'encapsulation principles', preferKeyword: true });
    expect(embed).toHaveBeenCalledTimes(1);
    await retriever.retrieve({ knowledgeBaseId: kb.id, query: 'bạn biết gì về lập trình hướng đối tượng', preferKeyword: false });
    expect(embed).toHaveBeenCalledTimes(2);
  });

  it('sanitizes special characters and builds safe FTS5 queries for Vietnamese and English', () => {
    const built = buildFts5Query('Làm thế nào cấu hình "schema cache" (SQLite) trong Yii2?!');
    expect(built.terms).toContain('cấu');
    expect(built.terms).toContain('schema');
    expect(built.terms).toContain('yii2');
    expect(built.ftsQuery).not.toContain('?');
    expect(built.ftsQuery).not.toContain('(');
  });

  it('ranks multi-term matches higher via BM25 and invalidates cache when index_version increments', async () => {
    const { knowledgeBases, documents } = dbManager.repositories;
    const kb = knowledgeBases.create({ name: 'Framework Docs' });

    const doc = documents.create({
      knowledgeBaseId: kb.id,
      name: 'caching.md',
      format: 'md',
      sizeBytes: 500,
      sha256: 'hash-1',
      storagePath: 'documents/kb/caching.md',
      language: 'vi'
    });

    documents.finalizeIngestion({
      documentId: doc.id,
      extractedText: 'Full text',
      chunks: [
        {
          chunkIndex: 0,
          content: 'Giới thiệu chung về bộ nhớ đệm cơ bản trong ứng dụng web.',
          heading: 'Giới thiệu',
          pageNumber: null,
          startOffset: 0,
          endOffset: 56,
          tokenCount: 15,
          embeddingModelVersion: null
        },
        {
          chunkIndex: 1,
          content: 'Để bật enableSchemaCache trong Yii2, cấu hình schemaCacheDuration bằng 3600 giây.',
          heading: 'Schema Cache trong Yii2',
          pageNumber: null,
          startOffset: 57,
          endOffset: 138,
          tokenCount: 22,
          embeddingModelVersion: null
        }
      ]
    });

    const retriever = new Fts5KeywordRetriever({ repositories: dbManager.repositories });
    const res = await retriever.retrieve({
      knowledgeBaseId: kb.id,
      query: 'Làm sao bật enableSchemaCache trong Yii2?',
      topK: 5
    });

    expect(res.chunks.length).toBeGreaterThanOrEqual(1);
    expect(res.chunks[0]?.chunk.heading).toBe('Schema Cache trong Yii2');

    documents.delete(doc.id);
    const afterDelete = await retriever.retrieve({
      knowledgeBaseId: kb.id,
      query: 'Làm sao bật enableSchemaCache trong Yii2?',
      topK: 5
    });
    expect(afterDelete.chunks).toHaveLength(0);
  });

  it('combines Keyword and Semantic search via Hybrid RRF (finding synonyms missed by keyword search) and supports Reranker', async () => {
    const { knowledgeBases, documents, vectors } = dbManager.repositories;
    const kb = knowledgeBases.create({ name: 'Hybrid KB', embeddingModel: 'bge-m3' });

    const doc = documents.create({
      knowledgeBaseId: kb.id,
      name: 'security-architecture.md',
      format: 'md',
      sizeBytes: 600,
      sha256: 'hyb-1',
      storagePath: 'documents/hyb/sec.md',
      language: 'vi'
    });

    // Chunk 0 uses "OAuth2 SSO" (no word "đăng nhập"), Chunk 1 mentions exact error code "ERR_AUTH_401"
    const saved = documents.finalizeIngestion({
      documentId: doc.id,
      extractedText: 'OAuth2 and ERR_AUTH_401',
      chunks: [
        {
          chunkIndex: 0,
          content: 'Hệ thống sử dụng giao thức OAuth2 SSO để cấp phiên truy cập tập trung.',
          heading: 'Xác thực OAuth2',
          pageNumber: 1,
          startOffset: 0,
          endOffset: 70,
          tokenCount: 18,
          embeddingModelVersion: null
        },
        {
          chunkIndex: 1,
          content: 'Mã lỗi ERR_AUTH_401 xảy ra khi token hết hạn hoặc chữ ký sai.',
          heading: 'Bảng mã lỗi',
          pageNumber: 2,
          startOffset: 71,
          endOffset: 133,
          tokenCount: 16,
          embeddingModelVersion: null
        },
        {
          chunkIndex: 2,
          content: 'Hướng dẫn sao lưu cơ sở dữ liệu hằng ngày ra ổ cứng rời.',
          heading: 'Sao lưu',
          pageNumber: 3,
          startOffset: 134,
          endOffset: 190,
          tokenCount: 14,
          embeddingModelVersion: null
        }
      ]
    });

    const embedProvider = new MockEmbeddingProvider();
    const embedded = await embedProvider.embed({
      model: 'bge-m3',
      texts: saved.map((c) => c.content)
    });

    vectors.upsertEmbeddings({
      knowledgeBaseId: kb.id,
      modelName: 'bge-m3',
      dimensions: embedded.dimensions,
      items: saved.map((chunk, idx) => ({
        chunkId: chunk.id,
        embedding: embedded.embeddings[idx]!
      }))
    });

    const semRetriever = new SemanticRetriever({
      repositories: dbManager.repositories,
      embeddingProvider: embedProvider
    });

    // Synonym query: "cơ chế đăng nhập" has zero exact keyword overlap with chunk 0 ("OAuth2 SSO"),
    // yet Semantic & Hybrid search find chunk 0!
    const semRes = await semRetriever.retrieve({
      knowledgeBaseId: kb.id,
      query: 'Cơ chế đăng nhập của hệ thống hoạt động ra sao?'
    });
    expect(semRes.chunks[0]?.chunk.id).toBe(saved[0]!.id);

    // Hybrid query combining semantic intent ("đăng nhập") + exact error code ("ERR_AUTH_401")
    const hybridRetriever = new HybridRetriever({
      repositories: dbManager.repositories,
      embeddingProvider: embedProvider,
      reranker: new TermCoverageReranker(),
      enableReranking: true
    });

    const hybRes = await hybridRetriever.retrieve({
      knowledgeBaseId: kb.id,
      query: 'Lỗi ERR_AUTH_401 khi đăng nhập là gì?',
      mode: 'hybrid',
      topK: 2
    });

    expect(hybRes.mode).toBe('hybrid');
    expect(hybRes.chunks).toHaveLength(2);
    const returnedIds = hybRes.chunks.map((c) => c.chunk.id);
    // Both the exact error-code chunk AND the semantic OAuth2 chunk are surfaced, while unrelated Backup chunk is excluded!
    expect(returnedIds).toContain(saved[0]!.id);
    expect(returnedIds).toContain(saved[1]!.id);
    expect(returnedIds).not.toContain(saved[2]!.id);
  });
});
