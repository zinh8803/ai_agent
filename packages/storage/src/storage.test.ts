import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { SecurityError, VectorModelMismatchError } from '@zinh8803/shared';
import { LocalFileStorage, SqliteDatabaseManager } from './index.js';

describe('@zinh8803/storage', () => {
  let dbManager: SqliteDatabaseManager;
  let tempDir: string;

  beforeEach(async () => {
    dbManager = new SqliteDatabaseManager({ dbPath: ':memory:' });
    tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'lka-storage-test-'));
  });

  afterEach(async () => {
    dbManager.close();
    await fs.rm(tempDir, { recursive: true, force: true });
  });

  it('migrates existing agents without changing model or token settings and persists effort on reopen', () => {
    const dbPath = path.join(tempDir, 'legacy.sqlite');
    let database = new SqliteDatabaseManager({ dbPath });
    try {
      const kb = database.repositories.knowledgeBases.create({ name: 'Legacy' });
      const agent = database.repositories.agents.create({ name: 'Legacy', knowledgeBaseId: kb.id, model: 'local-model', maxOutputTokens: 777 });
      database.db.exec('ALTER TABLE agents DROP COLUMN response_effort; DELETE FROM schema_migrations WHERE id = 3;');
      database.close();
      database = new SqliteDatabaseManager({ dbPath });
      expect(database.repositories.agents.findById(agent.id)).toMatchObject({ responseEffort: 'custom', model: 'local-model', maxOutputTokens: 777 });
      database.repositories.agents.update(agent.id, { responseEffort: 'low' });
      database.close();
      database = new SqliteDatabaseManager({ dbPath });
      expect(database.repositories.agents.findById(agent.id)?.responseEffort).toBe('low');
    } finally { database.close(); }
  });

  it('upgrades history ordering index without losing runs and avoids a temporary sort', () => {
    const dbPath = path.join(tempDir, 'history.sqlite');
    let database = new SqliteDatabaseManager({ dbPath });
    try {
      const kb = database.repositories.knowledgeBases.create({ name: 'History' });
      const agent = database.repositories.agents.create({ name: 'History', knowledgeBaseId: kb.id });
      const run = database.repositories.runs.create({ agentId: agent.id, conversationId: null, question: 'existing', mode: 'lite' });
      database.db.exec('DROP INDEX idx_agent_runs_created_id; DELETE FROM schema_migrations WHERE id = 4;');
      database.close();
      database = new SqliteDatabaseManager({ dbPath });
      expect(database.repositories.runs.findById(run.id)?.question).toBe('existing');
      const plan = database.db.prepare('EXPLAIN QUERY PLAN SELECT id FROM agent_runs ORDER BY created_at DESC, id DESC LIMIT ? OFFSET ?').all(10, 20) as Array<{ detail: string }>;
      expect(plan.some(row => row.detail.includes('idx_agent_runs_created_id'))).toBe(true);
      expect(plan.some(row => row.detail.includes('TEMP B-TREE'))).toBe(false);
      database.close();
      database = new SqliteDatabaseManager({ dbPath });
      expect(database.repositories.runs.listPage(1, 10).total).toBe(1);
    } finally { database.close(); }
  });

  it('backfills normalized fingerprints and keeps duplicate checks indexed, scoped and current', () => {
    const dbPath = path.join(tempDir, 'fingerprints.sqlite');
    let database = new SqliteDatabaseManager({ dbPath });
    try {
      const repos = database.repositories;
      const kb = repos.knowledgeBases.create({ name: 'Files' });
      const other = repos.knowledgeBases.create({ name: 'Other' });
      const add = (scope: string, name: string, text: string) => {
        const doc = repos.documents.create({ knowledgeBaseId: scope, name, format: 'txt', sizeBytes: text.length, sha256: name, storagePath: name, language: 'vi' });
        repos.documents.finalizeIngestion({ documentId: doc.id, extractedText: text, chunks: [] });
        return doc.id;
      };
      const first = add(kb.id, 'first', 'Tài liệu đóng gói');
      const duplicate = add(kb.id, 'duplicate', '  Tài   liệu đóng gói \n'.normalize('NFD'));
      add(other.id, 'foreign', 'Tài liệu đóng gói');
      const empty = add(kb.id, 'empty', '   ');
      add(kb.id, 'empty2', '');
      database.db.exec('DROP INDEX idx_documents_kb_fingerprint; ALTER TABLE documents DROP COLUMN normalized_text_hash; DELETE FROM schema_migrations WHERE id = 5;');
      database.close();
      database = new SqliteDatabaseManager({ dbPath });
      const docs = database.repositories.documents;
      expect(docs.findNormalizedDuplicates(kb.id, first)).toEqual([{ documentId: duplicate, name: 'duplicate' }]);
      expect(docs.findNormalizedDuplicates(other.id, first)).toEqual([]);
      expect(docs.findNormalizedDuplicates(kb.id, empty)).toEqual([]);
      const plan = database.db.prepare(`EXPLAIN QUERY PLAN SELECT peer.id FROM documents target JOIN documents peer
        ON peer.knowledge_base_id = target.knowledge_base_id AND peer.normalized_text_hash = target.normalized_text_hash AND peer.status = 'Ready'
        WHERE target.id = ? AND target.knowledge_base_id = ? AND peer.id <> target.id`).all(first, kb.id) as Array<{detail: string}>;
      expect(plan.some(row => row.detail.includes('idx_documents_kb_fingerprint'))).toBe(true);
      docs.updateStatus(duplicate, 'Failed');
      expect(docs.findNormalizedDuplicates(kb.id, first)).toEqual([]);
      docs.finalizeIngestion({ documentId: duplicate, extractedText: 'Changed text', chunks: [] });
      expect(docs.findNormalizedDuplicates(kb.id, first)).toEqual([]);
      docs.finalizeIngestion({ documentId: duplicate, extractedText: 'Tài liệu đóng gói', chunks: [] });
      expect(docs.findNormalizedDuplicates(kb.id, first)).toHaveLength(1);
      database.close();
      database = new SqliteDatabaseManager({ dbPath });
      expect(database.repositories.documents.findNormalizedDuplicates(kb.id, first)).toHaveLength(1);
      database.repositories.documents.delete(duplicate);
      expect(database.repositories.documents.findNormalizedDuplicates(kb.id, first)).toEqual([]);
    } finally { database.close(); }
  });

  it('enforces strict Knowledge Base isolation across FTS5 keyword search and chunk lookup', () => {
    const { knowledgeBases, documents, chunks } = dbManager.repositories;

    const kbYii = knowledgeBases.create({
      name: 'Yii2 KB',
      domain: 'PHP Yii2',
      language: 'vi'
    });
    const kbLaravel = knowledgeBases.create({
      name: 'Laravel KB',
      domain: 'PHP Laravel',
      language: 'vi'
    });

    const docYii = documents.create({
      knowledgeBaseId: kbYii.id,
      name: 'yii2-active-record.md',
      format: 'md',
      sizeBytes: 200,
      sha256: 'hash-yii',
      storagePath: 'documents/yii/doc.md',
      language: 'vi'
    });

    documents.finalizeIngestion({
      documentId: docYii.id,
      extractedText: 'ActiveRecord trong Yii2 hỗ trợ truy vấn quan hệ cơ sở dữ liệu.',
      chunks: [
        {
          chunkIndex: 0,
          content: 'ActiveRecord trong Yii2 hỗ trợ truy vấn quan hệ cơ sở dữ liệu.',
          heading: 'ActiveRecord',
          pageNumber: null,
          startOffset: 0,
          endOffset: 62,
          tokenCount: 16,
          embeddingModelVersion: null
        }
      ]
    });

    const docLaravel = documents.create({
      knowledgeBaseId: kbLaravel.id,
      name: 'laravel-eloquent.md',
      format: 'md',
      sizeBytes: 200,
      sha256: 'hash-laravel',
      storagePath: 'documents/laravel/doc.md',
      language: 'vi'
    });

    documents.finalizeIngestion({
      documentId: docLaravel.id,
      extractedText: 'Eloquent ORM trong Laravel cũng hỗ trợ truy vấn quan hệ cơ sở dữ liệu.',
      chunks: [
        {
          chunkIndex: 0,
          content: 'Eloquent ORM trong Laravel cũng hỗ trợ truy vấn quan hệ cơ sở dữ liệu.',
          heading: 'Eloquent',
          pageNumber: null,
          startOffset: 0,
          endOffset: 70,
          tokenCount: 18,
          embeddingModelVersion: null
        }
      ]
    });

    const yiiResults = chunks.searchKeyword({
      knowledgeBaseId: kbYii.id,
      ftsQuery: '"cơ" OR "dữ" OR "ActiveRecord"',
      limit: 10
    });
    expect(yiiResults).toHaveLength(1);
    expect(yiiResults[0]?.documentName).toBe('yii2-active-record.md');
    expect(yiiResults[0]?.chunk.knowledgeBaseId).toBe(kbYii.id);

    // Trying to fetch KB A's chunk ID using KB B's context must return empty
    const leaked = chunks.findByIds(kbLaravel.id, [yiiResults[0]!.chunk.id]);
    expect(leaked).toHaveLength(0);
  });

  it('cascades deletes cleanly from document to chunks and FTS5 index', () => {
    const { knowledgeBases, documents, chunks } = dbManager.repositories;
    const kb = knowledgeBases.create({ name: 'Docs KB' });
    const doc = documents.create({
      knowledgeBaseId: kb.id,
      name: 'guide.txt',
      format: 'txt',
      sizeBytes: 120,
      sha256: 'abc123',
      storagePath: 'documents/kb/guide.txt',
      language: 'en'
    });

    documents.finalizeIngestion({
      documentId: doc.id,
      extractedText: 'UniqueKeywordAlpha for deletion verification.',
      chunks: [
        {
          chunkIndex: 0,
          content: 'UniqueKeywordAlpha for deletion verification.',
          heading: null,
          pageNumber: null,
          startOffset: 0,
          endOffset: 45,
          tokenCount: 8,
          embeddingModelVersion: null
        }
      ]
    });

    expect(
      chunks.searchKeyword({
        knowledgeBaseId: kb.id,
        ftsQuery: 'UniqueKeywordAlpha',
        limit: 5
      })
    ).toHaveLength(1);

    const deleted = documents.delete(doc.id);
    expect(deleted).toBe(true);

    expect(chunks.listByDocument(kb.id, doc.id)).toHaveLength(0);
    expect(
      chunks.searchKeyword({
        knowledgeBaseId: kb.id,
        ftsQuery: 'UniqueKeywordAlpha',
        limit: 5
      })
    ).toHaveLength(0);
  });

  it('persists agents, conversations, messages, citations, runs, and backups', async () => {
    const { knowledgeBases, agents, conversations, runs, settings } = dbManager.repositories;

    const kb = knowledgeBases.create({ name: 'Internal Policy' });
    const agent = agents.create({
      name: 'HR Assistant',
      knowledgeBaseId: kb.id,
      model: 'qwen3:4b'
    });

    const conv = conversations.create(agent.id, 'Hỏi về phép năm');
    const run = runs.create({
      agentId: agent.id,
      conversationId: conv.id,
      mode: 'standard',
      question: 'Nhân viên chính thức có bao nhiêu ngày phép?'
    });

    runs.addStep({
      runId: run.id,
      stepIndex: 0,
      type: 'retrieve',
      payload: { topK: 5, found: 2 },
      durationMs: 12
    });
    runs.updateStatus({
      runId: run.id,
      status: 'Completed',
      retrievalAttempts: 1,
      durationMs: 150
    });

    const assistantMsg = conversations.addMessage({
      conversationId: conv.id,
      role: 'assistant',
      content: 'Nhân viên có 12 ngày phép mỗi năm [1].',
      runId: run.id,
      tokenCount: 14
    });

    conversations.saveCitations(assistantMsg.id, [
      {
        citationIndex: 1,
        documentId: 'doc-1',
        documentName: 'policy.md',
        chunkId: 'chunk-1',
        heading: 'Nghỉ phép',
        pageNumber: null,
        excerpt: '12 ngày phép hưởng nguyên lương.',
        verified: true
      }
    ]);

    settings.set('ollama.baseUrl', 'http://127.0.0.1:11434');

    expect(conversations.listCitationsByMessage(assistantMsg.id)).toHaveLength(1);
    expect(runs.findById(run.id)?.status).toBe('Completed');
    expect(runs.listSteps(run.id)).toHaveLength(1);
    expect(settings.get<string>('ollama.baseUrl')).toBe('http://127.0.0.1:11434');

    const backupFile = path.join(tempDir, 'backup.db');
    await dbManager.backupTo(backupFile);
    const stat = await fs.stat(backupFile);
    expect(stat.size).toBeGreaterThan(0);
  });

  it('saves and deletes files safely via LocalFileStorage and blocks traversal', async () => {
    const fileStorage = new LocalFileStorage(tempDir);
    const relPath = await fileStorage.saveDocumentFile({
      knowledgeBaseId: 'kb-1',
      documentId: 'doc-1',
      originalFilename: 'notes.md',
      content: Buffer.from('# Hello', 'utf8')
    });

    const loaded = await fileStorage.readDocumentFile(relPath);
    expect(loaded.toString('utf8')).toBe('# Hello');

    await expect(fileStorage.readDocumentFile('../../outside.txt')).rejects.toThrow(SecurityError);

    await fileStorage.deleteDocumentFile(relPath);
    await expect(fileStorage.readDocumentFile(relPath)).rejects.toThrow();
  });

  it('performs sqlite-vec semantic search, enforces KB & model-version isolation, and cascades deletes', () => {
    const { knowledgeBases, documents, vectors } = dbManager.repositories;
    expect(vectors.isNativeVecLoaded()).toBe(true);

    const kbA = knowledgeBases.create({ name: 'Vector KB A', embeddingModel: 'bge-m3' });
    const kbB = knowledgeBases.create({ name: 'Vector KB B', embeddingModel: 'bge-m3' });

    const docA = documents.create({
      knowledgeBaseId: kbA.id,
      name: 'auth.md',
      format: 'md',
      sizeBytes: 200,
      sha256: 'vec-a',
      storagePath: 'documents/a/auth.md',
      language: 'vi'
    });
    const chunksA = documents.finalizeIngestion({
      documentId: docA.id,
      extractedText: 'Xác thực JWT và phiên đăng nhập',
      chunks: [
        {
          chunkIndex: 0,
          content: 'Xác thực người dùng bằng JSON Web Token.',
          heading: 'JWT',
          pageNumber: 1,
          startOffset: 0,
          endOffset: 40,
          tokenCount: 10,
          embeddingModelVersion: null
        },
        {
          chunkIndex: 1,
          content: 'Cấu hình kết nối máy in mạng nội bộ.',
          heading: 'Printer',
          pageNumber: 2,
          startOffset: 41,
          endOffset: 77,
          tokenCount: 9,
          embeddingModelVersion: null
        }
      ]
    });

    vectors.upsertEmbeddings({
      knowledgeBaseId: kbA.id,
      modelName: 'bge-m3',
      dimensions: 3,
      items: [
        { chunkId: chunksA[0]!.id, embedding: [0.95, 0.05, 0.0] },
        { chunkId: chunksA[1]!.id, embedding: [0.0, 0.05, 0.95] }
      ]
    });

    // Insert vector into KB B pointing in exact same direction as query — must NOT leak into KB A!
    const docB = documents.create({
      knowledgeBaseId: kbB.id,
      name: 'other-kb.md',
      format: 'md',
      sizeBytes: 100,
      sha256: 'vec-b',
      storagePath: 'documents/b/other.md',
      language: 'vi'
    });
    const chunksB = documents.finalizeIngestion({
      documentId: docB.id,
      extractedText: 'Bí mật của KB B',
      chunks: [
        {
          chunkIndex: 0,
          content: 'Bí mật của KB B không được lộ sang KB A.',
          heading: null,
          pageNumber: null,
          startOffset: 0,
          endOffset: 40,
          tokenCount: 10,
          embeddingModelVersion: null
        }
      ]
    });
    vectors.upsertEmbeddings({
      knowledgeBaseId: kbB.id,
      modelName: 'bge-m3',
      dimensions: 3,
      items: [{ chunkId: chunksB[0]!.id, embedding: [1.0, 0.0, 0.0] }]
    });

    const hits = vectors.searchSemantic({
      knowledgeBaseId: kbA.id,
      modelName: 'bge-m3',
      queryVector: [1.0, 0.0, 0.0],
      limit: 5
    });

    expect(hits).toHaveLength(2);
    expect(hits[0]?.chunk.id).toBe(chunksA[0]!.id);
    expect(hits[0]?.score).toBeGreaterThan(hits[1]!.score);
    expect(hits.every((h) => h.chunk.knowledgeBaseId === kbA.id)).toBe(true);

    // Prevent mixing vectors from a different model without rebuilding first
    expect(() =>
      vectors.upsertEmbeddings({
        knowledgeBaseId: kbA.id,
        modelName: 'nomic-embed-text',
        dimensions: 3,
        items: [{ chunkId: chunksA[0]!.id, embedding: [0.5, 0.5, 0.0] }]
      })
    ).toThrow(VectorModelMismatchError);

    expect(() =>
      vectors.searchSemantic({
        knowledgeBaseId: kbA.id,
        modelName: 'nomic-embed-text',
        queryVector: [1.0, 0.0, 0.0],
        limit: 5
      })
    ).toThrow(VectorModelMismatchError);

    // After purging KB vectors for rebuild, switching model succeeds cleanly
    vectors.deleteByKnowledgeBase(kbA.id);
    knowledgeBases.update(kbA.id, { embeddingModel: 'nomic-embed-text' });
    vectors.upsertEmbeddings({
      knowledgeBaseId: kbA.id,
      modelName: 'nomic-embed-text',
      dimensions: 3,
      items: [{ chunkId: chunksA[0]!.id, embedding: [0.8, 0.2, 0.0] }]
    });
    expect(vectors.countByKnowledgeBase(kbA.id, 'nomic-embed-text')).toBe(1);

    // Deleting document cascades to chunk_embeddings
    documents.delete(docA.id);
    expect(vectors.countByKnowledgeBase(kbA.id)).toBe(0);
  });

  it('supports JS cosine fallback and manages indexing_jobs lifecycle', () => {
    const fallbackDb = new SqliteDatabaseManager({
      dbPath: ':memory:',
      disableNativeVec: true
    });
    try {
      const { knowledgeBases, documents, vectors, indexingJobs } = fallbackDb.repositories;
      expect(vectors.isNativeVecLoaded()).toBe(false);

      const kb = knowledgeBases.create({ name: 'Fallback KB' });
      const doc = documents.create({
        knowledgeBaseId: kb.id,
        name: 'fallback.txt',
        format: 'txt',
        sizeBytes: 50,
        sha256: 'fb-1',
        storagePath: 'documents/fb/1.txt',
        language: 'en'
      });
      const saved = documents.finalizeIngestion({
        documentId: doc.id,
        extractedText: 'Fallback vector search works.',
        chunks: [
          {
            chunkIndex: 0,
            content: 'Fallback vector search works.',
            heading: null,
            pageNumber: null,
            startOffset: 0,
            endOffset: 29,
            tokenCount: 5,
            embeddingModelVersion: null
          }
        ]
      });
      vectors.upsertEmbeddings({
        knowledgeBaseId: kb.id,
        modelName: 'bge-m3',
        dimensions: 2,
        items: [{ chunkId: saved[0]!.id, embedding: [0.6, 0.8] }]
      });

      const res = vectors.searchSemantic({
        knowledgeBaseId: kb.id,
        modelName: 'bge-m3',
        queryVector: [0.6, 0.8],
        limit: 3
      });
      expect(res).toHaveLength(1);
      expect(res[0]?.score).toBeCloseTo(1.0, 4);

      // Test indexing_jobs queue transitions
      const job = indexingJobs.create({
        knowledgeBaseId: kb.id,
        documentId: doc.id,
        jobType: 'index'
      });
      expect(job.status).toBe('Pending');

      const claimed = indexingJobs.claimNextPending();
      expect(claimed?.id).toBe(job.id);
      expect(claimed?.status).toBe('Running');
      expect(claimed?.attempts).toBe(1);

      indexingJobs.updateProgress(job.id, 55);
      expect(indexingJobs.findById(job.id)?.progress).toBe(55);

      indexingJobs.markFailed(job.id, 'Temporary Ollama timeout');
      expect(indexingJobs.findById(job.id)?.status).toBe('Failed');

      const retried = indexingJobs.retryFailed(job.id);
      expect(retried.status).toBe('Pending');

      const claimedAgain = indexingJobs.claimNextPending();
      expect(claimedAgain?.attempts).toBe(2);
      indexingJobs.markCompleted(job.id);
      expect(indexingJobs.findById(job.id)?.status).toBe('Completed');
      expect(indexingJobs.findById(job.id)?.progress).toBe(100);
    } finally {
      fallbackDb.close();
    }
  });
});


it('rejects a storage directory symlink targeting another directory', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'lka-symlink-'));
  try {
    const storageRoot = path.join(root, 'storage');
    const outside = path.join(root, 'outside');
    await fs.mkdir(storageRoot);
    await fs.mkdir(outside);
    await fs.writeFile(path.join(outside, 'marker.txt'), 'private');
    await fs.symlink(outside, path.join(storageRoot, 'documents'), 'junction');
    const storage = new LocalFileStorage(storageRoot);
    await expect(storage.readDocumentFile('documents/marker.txt')).rejects.toBeInstanceOf(SecurityError);
    await expect(storage.saveDocumentFile({ knowledgeBaseId: 'kb', documentId: 'doc', originalFilename: 'new.txt', content: Buffer.from('data') })).rejects.toBeInstanceOf(SecurityError);
    await expect(storage.deleteDocumentFile('documents/marker.txt')).rejects.toBeInstanceOf(SecurityError);
    expect(await fs.readFile(path.join(outside, 'marker.txt'), 'utf8')).toBe('private');
  } finally {
    await fs.rm(root, { recursive: true, force: true });
  }
});
