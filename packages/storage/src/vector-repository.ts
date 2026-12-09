import type Database from 'better-sqlite3';
import {
  type DocumentChunk,
  NotFoundError,
  type RetrievedChunk,
  ValidationError,
  VectorModelMismatchError,
  type VectorRepository,
  nowIso
} from '@zinh8803/shared';

interface ChunkWithDocRow {
  id: string;
  document_id: string;
  knowledge_base_id: string;
  chunk_index: number;
  content: string;
  heading: string | null;
  page_number: number | null;
  start_offset: number;
  end_offset: number;
  token_count: number;
  embedding_model_version: string | null;
  created_at: string;
  document_name: string;
}

function encodeFloat32Vector(vector: number[]): Buffer {
  const f32 = new Float32Array(vector);
  return Buffer.from(f32.buffer, f32.byteOffset, f32.byteLength);
}

function decodeFloat32Vector(blob: Buffer): Float32Array {
  return new Float32Array(blob.buffer, blob.byteOffset, blob.byteLength / Float32Array.BYTES_PER_ELEMENT);
}

function cosineSimilarity(a: Float32Array, b: Float32Array): number {
  if (a.length !== b.length || a.length === 0) {
    return 0;
  }
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    const va = a[i]!;
    const vb = b[i]!;
    dot += va * vb;
    normA += va * va;
    normB += vb * vb;
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  return denom === 0 ? 0 : dot / denom;
}

function mapChunk(row: ChunkWithDocRow): DocumentChunk {
  return {
    id: row.id,
    documentId: row.document_id,
    knowledgeBaseId: row.knowledge_base_id,
    chunkIndex: row.chunk_index,
    content: row.content,
    heading: row.heading,
    pageNumber: row.page_number,
    startOffset: row.start_offset,
    endOffset: row.end_offset,
    tokenCount: row.token_count,
    embeddingModelVersion: row.embedding_model_version,
    createdAt: row.created_at
  };
}

export class SqliteVectorRepository implements VectorRepository {
  constructor(
    private readonly db: Database.Database,
    private readonly nativeVecLoaded: boolean
  ) {}

  public isNativeVecLoaded(): boolean {
    return this.nativeVecLoaded;
  }

  public upsertEmbeddings(params: {
    knowledgeBaseId: string;
    modelName: string;
    dimensions: number;
    items: Array<{
      chunkId: string;
      embedding: number[];
    }>;
  }): void {
    if (params.items.length === 0) {
      return;
    }

    if (params.dimensions <= 0 || !Number.isInteger(params.dimensions)) {
      throw new ValidationError(`Invalid vector dimensions: ${params.dimensions}`);
    }

    const kbRow = this.db
      .prepare('SELECT id, embedding_model, embedding_dimensions FROM knowledge_bases WHERE id = ?')
      .get(params.knowledgeBaseId) as
      | { id: string; embedding_model: string | null; embedding_dimensions: number | null }
      | undefined;

    if (!kbRow) {
      throw new NotFoundError('KnowledgeBase', params.knowledgeBaseId);
    }

    // Prevent mixing incompatible vector models/dimensions in the same Knowledge Base
    const existingVectorCount = this.countByKnowledgeBase(params.knowledgeBaseId);
    if (existingVectorCount > 0) {
      if (kbRow.embedding_model && kbRow.embedding_model !== params.modelName) {
        throw new VectorModelMismatchError(
          params.knowledgeBaseId,
          kbRow.embedding_model,
          params.modelName
        );
      }
      if (kbRow.embedding_dimensions && kbRow.embedding_dimensions !== params.dimensions) {
        throw new VectorModelMismatchError(
          params.knowledgeBaseId,
          `${kbRow.embedding_model ?? 'unknown'}(${kbRow.embedding_dimensions}d)`,
          `${params.modelName}(${params.dimensions}d)`
        );
      }
    }

    const tx = this.db.transaction(() => {
      const now = nowIso();
      const upsertStmt = this.db.prepare(
        `INSERT INTO chunk_embeddings (chunk_id, knowledge_base_id, model_name, dimensions, vector_blob, created_at)
         VALUES (?, ?, ?, ?, ?, ?)
         ON CONFLICT(chunk_id) DO UPDATE SET
           knowledge_base_id = excluded.knowledge_base_id,
           model_name = excluded.model_name,
           dimensions = excluded.dimensions,
           vector_blob = excluded.vector_blob,
           created_at = excluded.created_at`
      );

      const updateChunkModelStmt = this.db.prepare(
        'UPDATE document_chunks SET embedding_model_version = ? WHERE id = ? AND knowledge_base_id = ?'
      );

      const scopedChunk = this.db.prepare(`SELECT dc.id FROM document_chunks dc
        JOIN documents d ON d.id = dc.document_id AND d.knowledge_base_id = dc.knowledge_base_id
        WHERE dc.id = ? AND dc.knowledge_base_id = ?`);
      for (const item of params.items) {
        if (!scopedChunk.get(item.chunkId, params.knowledgeBaseId)) {
          throw new NotFoundError('Chunk', item.chunkId);
        }
        if (item.embedding.length !== params.dimensions) {
          throw new ValidationError(
            `Embedding vector length (${item.embedding.length}) does not match declared dimensions (${params.dimensions}).`
          );
        }
        const blob = encodeFloat32Vector(item.embedding);
        upsertStmt.run(
          item.chunkId,
          params.knowledgeBaseId,
          params.modelName,
          params.dimensions,
          blob,
          now
        );
        updateChunkModelStmt.run(params.modelName, item.chunkId, params.knowledgeBaseId);
      }

      this.db
        .prepare(
          `UPDATE knowledge_bases
           SET embedding_model = ?, embedding_dimensions = ?, index_version = index_version + 1, updated_at = ?
           WHERE id = ?`
        )
        .run(params.modelName, params.dimensions, now, params.knowledgeBaseId);
    });

    tx();
  }

  public searchSemantic(params: {
    knowledgeBaseId: string;
    modelName: string;
    queryVector: number[];
    limit: number;
  }): RetrievedChunk[] {
    if (params.queryVector.length === 0 || params.limit <= 0) {
      return [];
    }

    const kbRow = this.db
      .prepare('SELECT id, embedding_model, embedding_dimensions FROM knowledge_bases WHERE id = ?')
      .get(params.knowledgeBaseId) as
      | { id: string; embedding_model: string | null; embedding_dimensions: number | null }
      | undefined;

    if (!kbRow) {
      throw new NotFoundError('KnowledgeBase', params.knowledgeBaseId);
    }

    if (
      kbRow.embedding_model &&
      kbRow.embedding_model !== params.modelName &&
      this.countByKnowledgeBase(params.knowledgeBaseId) > 0
    ) {
      throw new VectorModelMismatchError(
        params.knowledgeBaseId,
        kbRow.embedding_model,
        params.modelName
      );
    }

    const dimensions = params.queryVector.length;
    const queryBlob = encodeFloat32Vector(params.queryVector);

    if (this.nativeVecLoaded) {
      const rows = this.db
        .prepare(
          `SELECT
             dc.*,
             d.name AS document_name,
             (1.0 - vec_distance_cosine(ce.vector_blob, ?)) AS similarity_score
           FROM chunk_embeddings ce
           JOIN document_chunks dc ON dc.id = ce.chunk_id AND dc.knowledge_base_id = ce.knowledge_base_id
           JOIN documents d ON d.id = dc.document_id AND d.knowledge_base_id = dc.knowledge_base_id
           WHERE ce.knowledge_base_id = ?
             AND ce.model_name = ?
             AND ce.dimensions = ?
             AND d.status = 'Ready'
           ORDER BY vec_distance_cosine(ce.vector_blob, ?) ASC
           LIMIT ?`
        )
        .all(
          queryBlob,
          params.knowledgeBaseId,
          params.modelName,
          dimensions,
          queryBlob,
          params.limit
        ) as Array<ChunkWithDocRow & { similarity_score: number }>;

      return rows.map((row) => ({
        chunk: mapChunk(row),
        documentName: row.document_name,
        score: Number.isFinite(row.similarity_score) ? row.similarity_score : 0,
        source: 'semantic'
      }));
    }

    // Pure-JS exact cosine fallback when native extension is unavailable
    const rows = this.db
      .prepare(
        `SELECT
           dc.*,
           d.name AS document_name,
           ce.vector_blob
         FROM chunk_embeddings ce
         JOIN document_chunks dc ON dc.id = ce.chunk_id AND dc.knowledge_base_id = ce.knowledge_base_id
         JOIN documents d ON d.id = dc.document_id AND d.knowledge_base_id = dc.knowledge_base_id
         WHERE ce.knowledge_base_id = ?
           AND ce.model_name = ?
           AND ce.dimensions = ?
           AND d.status = 'Ready'`
      )
      .all(params.knowledgeBaseId, params.modelName, dimensions) as Array<
      ChunkWithDocRow & { vector_blob: Buffer }
    >;

    const queryF32 = new Float32Array(params.queryVector);
    const scored = rows.map((row) => {
      const vec = decodeFloat32Vector(row.vector_blob);
      return {
        chunk: mapChunk(row),
        documentName: row.document_name,
        score: cosineSimilarity(queryF32, vec),
        source: 'semantic' as const
      };
    });

    scored.sort((a, b) => b.score - a.score);
    return scored.slice(0, params.limit);
  }

  public deleteByDocument(documentId: string): void {
    this.db
      .prepare(
        `DELETE FROM chunk_embeddings
         WHERE chunk_id IN (SELECT id FROM document_chunks WHERE document_id = ?)`
      )
      .run(documentId);
  }

  public deleteByKnowledgeBase(knowledgeBaseId: string): void {
    const tx = this.db.transaction(() => {
      const now = nowIso();
      this.db.prepare('DELETE FROM chunk_embeddings WHERE knowledge_base_id = ?').run(knowledgeBaseId);
      this.db
        .prepare('UPDATE document_chunks SET embedding_model_version = NULL WHERE knowledge_base_id = ?')
        .run(knowledgeBaseId);
      this.db
        .prepare(
          `UPDATE knowledge_bases
           SET embedding_dimensions = NULL, index_version = index_version + 1, updated_at = ?
           WHERE id = ?`
        )
        .run(now, knowledgeBaseId);
    });
    tx();
  }

  public countByKnowledgeBase(knowledgeBaseId: string, modelName?: string): number {
    if (modelName) {
      const row = this.db
        .prepare(
          'SELECT COUNT(*) AS count FROM chunk_embeddings WHERE knowledge_base_id = ? AND model_name = ?'
        )
        .get(knowledgeBaseId, modelName) as { count: number };
      return row.count;
    }
    const row = this.db
      .prepare('SELECT COUNT(*) AS count FROM chunk_embeddings WHERE knowledge_base_id = ?')
      .get(knowledgeBaseId) as { count: number };
    return row.count;
  }
}
