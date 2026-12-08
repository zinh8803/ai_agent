import type Database from 'better-sqlite3';
import { documentFingerprint } from './document-fingerprint.js';
import {
  type Agent,
  type AgentRepository,
  type AgentRun,
  type AgentRunStep,
  type AgentRunStepType,
  type ChunkRepository,
  type Citation,
  type Conversation,
  type ConversationRepository,
  CreateAgentSchema,
  type CreateAgentInput,
  type CreateDocumentRecordInput,
  CreateKnowledgeBaseSchema,
  type CreateKnowledgeBaseInput,
  type Document,
  type DocumentChunk,
  type DocumentRepository,
  type DocumentStatus,
  type KnowledgeBase,
  type KnowledgeBaseRepository,
  type Message,
  type MessageRole,
  NotFoundError,
  type RetrievedChunk,
  type RunRepository,
  type RuntimeState,
  type SettingsRepository,
  type StorageRepositories,
  UpdateAgentSchema,
  type UpdateAgentInput,
  UpdateKnowledgeBaseSchema,
  type UpdateKnowledgeBaseInput,
  ValidationError,
  generateId,
  nowIso
} from '@zinh8803/shared';

interface KbRow {
  id: string;
  name: string;
  description: string;
  language: KnowledgeBase['language'];
  domain: string;
  index_version: number;
  embedding_model: string | null;
  embedding_dimensions: number | null;
  created_at: string;
  updated_at: string;
}

interface DocumentRow {
  id: string;
  knowledge_base_id: string;
  name: string;
  format: Document['format'];
  size_bytes: number;
  sha256: string;
  storage_path: string;
  extracted_text: string;
  language: Document['language'];
  chunk_count: number;
  version: number;
  status: DocumentStatus;
  error_message: string | null;
  created_at: string;
  updated_at: string;
}

interface ChunkRow {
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
}

interface AgentRow {
  id: string;
  name: string;
  description: string;
  avatar: string | null;
  system_instructions: string;
  knowledge_base_id: string;
  model: string;
  mode: Agent['mode'];
  language: Agent['language'];
  temperature: number;
  context_length: number;
  response_effort: Agent['responseEffort'];
  max_output_tokens: number;
  max_retrieval_attempts: number;
  strict_domain_mode: number;
  require_citations: number;
  allow_general_knowledge: number;
  enable_conversation_memory: number;
  enabled_tools_json: string;
  created_at: string;
  updated_at: string;
}

function mapKbRow(row: KbRow): KnowledgeBase {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    language: row.language,
    domain: row.domain,
    indexVersion: row.index_version,
    embeddingModel: row.embedding_model,
    embeddingDimensions: row.embedding_dimensions,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

function mapDocumentRow(row: DocumentRow): Document {
  return {
    id: row.id,
    knowledgeBaseId: row.knowledge_base_id,
    name: row.name,
    format: row.format,
    sizeBytes: row.size_bytes,
    sha256: row.sha256,
    storagePath: row.storage_path,
    extractedText: row.extracted_text,
    language: row.language,
    chunkCount: row.chunk_count,
    version: row.version,
    status: row.status,
    errorMessage: row.error_message,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

function mapChunkRow(row: ChunkRow): DocumentChunk {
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

function mapAgentRow(row: AgentRow): Agent {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    avatar: row.avatar,
    systemInstructions: row.system_instructions,
    knowledgeBaseId: row.knowledge_base_id,
    model: row.model,
    mode: row.mode,
    language: row.language,
    temperature: row.temperature,
    contextLength: row.context_length,
    responseEffort: row.response_effort ?? 'custom',
    maxOutputTokens: row.max_output_tokens,
    maxRetrievalAttempts: row.max_retrieval_attempts,
    strictDomainMode: row.strict_domain_mode === 1,
    requireCitations: row.require_citations === 1,
    allowGeneralKnowledge: row.allow_general_knowledge === 1,
    enableConversationMemory: row.enable_conversation_memory === 1,
    enabledTools: JSON.parse(row.enabled_tools_json) as string[],
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

class SqliteKnowledgeBaseRepository implements KnowledgeBaseRepository {
  constructor(private readonly db: Database.Database) {}

  public create(rawInput: CreateKnowledgeBaseInput): KnowledgeBase {
    const input = CreateKnowledgeBaseSchema.parse(rawInput);
    const existing = this.findByName(input.name);
    if (existing) {
      throw new ValidationError(`Knowledge Base with name "${input.name}" already exists.`);
    }

    const id = generateId();
    const now = nowIso();
    this.db
      .prepare(
        `INSERT INTO knowledge_bases
         (id, name, description, language, domain, index_version, embedding_model, embedding_dimensions, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, 1, ?, NULL, ?, ?)`
      )
      .run(id, input.name, input.description, input.language, input.domain, input.embeddingModel, now, now);

    return this.findById(id)!;
  }

  public findById(id: string): KnowledgeBase | null {
    const row = this.db.prepare('SELECT * FROM knowledge_bases WHERE id = ?').get(id) as KbRow | undefined;
    return row ? mapKbRow(row) : null;
  }

  public findByName(name: string): KnowledgeBase | null {
    const row = this.db.prepare('SELECT * FROM knowledge_bases WHERE name = ?').get(name) as KbRow | undefined;
    return row ? mapKbRow(row) : null;
  }

  public list(): KnowledgeBase[] {
    const rows = this.db
      .prepare('SELECT * FROM knowledge_bases ORDER BY created_at DESC')
      .all() as KbRow[];
    return rows.map(mapKbRow);
  }

  public update(id: string, rawInput: UpdateKnowledgeBaseInput): KnowledgeBase {
    const current = this.findById(id);
    if (!current) {
      throw new NotFoundError('KnowledgeBase', id);
    }

    const input = UpdateKnowledgeBaseSchema.parse(rawInput);
    const now = nowIso();
    this.db
      .prepare(
        `UPDATE knowledge_bases
         SET name = ?, description = ?, language = ?, domain = ?, embedding_model = ?, updated_at = ?
         WHERE id = ?`
      )
      .run(
        input.name ?? current.name,
        input.description ?? current.description,
        input.language ?? current.language,
        input.domain ?? current.domain,
        input.embeddingModel !== undefined ? input.embeddingModel : current.embeddingModel,
        now,
        id
      );

    return this.findById(id)!;
  }

  public setEmbeddingIndexMetadata(
    id: string,
    embeddingModel: string | null,
    embeddingDimensions: number | null
  ): KnowledgeBase {
    const current = this.findById(id);
    if (!current) {
      throw new NotFoundError('KnowledgeBase', id);
    }
    const now = nowIso();
    this.db
      .prepare(
        `UPDATE knowledge_bases
         SET embedding_model = ?, embedding_dimensions = ?, index_version = index_version + 1, updated_at = ?
         WHERE id = ?`
      )
      .run(embeddingModel, embeddingDimensions, now, id);
    return this.findById(id)!;
  }

  public incrementIndexVersion(id: string): number {
    const now = nowIso();
    const result = this.db
      .prepare('UPDATE knowledge_bases SET index_version = index_version + 1, updated_at = ? WHERE id = ?')
      .run(now, id);
    if (result.changes === 0) {
      throw new NotFoundError('KnowledgeBase', id);
    }
    return this.findById(id)!.indexVersion;
  }

  public delete(id: string): boolean {
    const result = this.db.prepare('DELETE FROM knowledge_bases WHERE id = ?').run(id);
    return result.changes > 0;
  }
}

class SqliteDocumentRepository implements DocumentRepository {
  constructor(private readonly db: Database.Database) {}

  public create(input: CreateDocumentRecordInput): Document {
    const id = generateId();
    const now = nowIso();
    this.db
      .prepare(
        `INSERT INTO documents
         (id, knowledge_base_id, name, format, size_bytes, sha256, storage_path, extracted_text, language, chunk_count, version, status, error_message, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, '', ?, 0, 1, 'Pending', NULL, ?, ?)`
      )
      .run(
        id,
        input.knowledgeBaseId,
        input.name,
        input.format,
        input.sizeBytes,
        input.sha256,
        input.storagePath,
        input.language,
        now,
        now
      );

    return this.findById(id)!;
  }

  public findById(id: string): Document | null {
    const row = this.db.prepare('SELECT * FROM documents WHERE id = ?').get(id) as DocumentRow | undefined;
    return row ? mapDocumentRow(row) : null;
  }

  public findNormalizedDuplicates(knowledgeBaseId: string, documentId: string): Array<{ documentId: string; name: string }> {
    return this.db.prepare(`SELECT peer.id AS documentId, peer.name FROM documents target
      JOIN documents peer ON peer.knowledge_base_id = target.knowledge_base_id
        AND peer.normalized_text_hash = target.normalized_text_hash AND peer.status = 'Ready'
      WHERE target.id = ? AND target.knowledge_base_id = ? AND peer.id <> target.id
      ORDER BY peer.created_at DESC, peer.id DESC`).all(documentId, knowledgeBaseId) as Array<{ documentId: string; name: string }>;
  }

  public findByChecksum(knowledgeBaseId: string, sha256: string): Document | null {
    const row = this.db
      .prepare('SELECT * FROM documents WHERE knowledge_base_id = ? AND sha256 = ?')
      .get(knowledgeBaseId, sha256) as DocumentRow | undefined;
    return row ? mapDocumentRow(row) : null;
  }

  public listByKnowledgeBase(knowledgeBaseId: string): Document[] {
    const rows = this.db
      .prepare('SELECT * FROM documents WHERE knowledge_base_id = ? ORDER BY created_at DESC')
      .all(knowledgeBaseId) as DocumentRow[];
    return rows.map(mapDocumentRow);
  }

  public updateStatus(id: string, status: DocumentStatus, errorMessage: string | null = null): void {
    const now = nowIso();
    this.db
      .prepare('UPDATE documents SET status = ?, error_message = ?, updated_at = ? WHERE id = ?')
      .run(status, errorMessage, now, id);
  }

  public finalizeIngestion(params: {
    documentId: string;
    extractedText: string;
    chunks: Array<{
      chunkIndex: number;
      content: string;
      heading: string | null;
      pageNumber: number | null;
      startOffset: number;
      endOffset: number;
      tokenCount: number;
      embeddingModelVersion: string | null;
    }>;
  }): DocumentChunk[] {
    const doc = this.findById(params.documentId);
    if (!doc) {
      throw new NotFoundError('Document', params.documentId);
    }

    const tx = this.db.transaction(() => {
      const now = nowIso();
      this.db.prepare('DELETE FROM document_chunks WHERE document_id = ?').run(doc.id);

      const insertChunkStmt = this.db.prepare(
        `INSERT INTO document_chunks
         (id, document_id, knowledge_base_id, chunk_index, content, heading, page_number, start_offset, end_offset, token_count, embedding_model_version, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      );

      const createdChunks: DocumentChunk[] = [];
      for (const ch of params.chunks) {
        const chunkId = generateId();
        insertChunkStmt.run(
          chunkId,
          doc.id,
          doc.knowledgeBaseId,
          ch.chunkIndex,
          ch.content,
          ch.heading,
          ch.pageNumber,
          ch.startOffset,
          ch.endOffset,
          ch.tokenCount,
          ch.embeddingModelVersion,
          now
        );
        createdChunks.push({
          id: chunkId,
          documentId: doc.id,
          knowledgeBaseId: doc.knowledgeBaseId,
          chunkIndex: ch.chunkIndex,
          content: ch.content,
          heading: ch.heading,
          pageNumber: ch.pageNumber,
          startOffset: ch.startOffset,
          endOffset: ch.endOffset,
          tokenCount: ch.tokenCount,
          embeddingModelVersion: ch.embeddingModelVersion,
          createdAt: now
        });
      }

      this.db
        .prepare(
          `UPDATE documents
           SET extracted_text = ?, normalized_text_hash = ?, chunk_count = ?, status = 'Ready', error_message = NULL, updated_at = ?
           WHERE id = ?`
        )
        .run(params.extractedText, documentFingerprint(params.extractedText), createdChunks.length, now, doc.id);

      this.db
        .prepare('UPDATE knowledge_bases SET index_version = index_version + 1, updated_at = ? WHERE id = ?')
        .run(now, doc.knowledgeBaseId);

      return createdChunks;
    });

    return tx();
  }

  public delete(id: string): boolean {
    const doc = this.findById(id);
    if (!doc) {
      return false;
    }

    const tx = this.db.transaction(() => {
      const now = nowIso();
      // Explicit cleanup of FTS entries in addition to cascade trigger for defense in depth
      this.db.prepare('DELETE FROM chunks_fts WHERE document_id = ?').run(id);
      const res = this.db.prepare('DELETE FROM documents WHERE id = ?').run(id);
      if (res.changes > 0) {
        this.db
          .prepare('UPDATE knowledge_bases SET index_version = index_version + 1, updated_at = ? WHERE id = ?')
          .run(now, doc.knowledgeBaseId);
      }
      return res.changes > 0;
    });

    return tx();
  }

  public countAll(): number {
    const row = this.db.prepare('SELECT COUNT(*) AS count FROM documents').get() as { count: number };
    return row.count;
  }
}

class SqliteChunkRepository implements ChunkRepository {
  constructor(private readonly db: Database.Database) {}

  public listByDocument(knowledgeBaseId: string, documentId: string): DocumentChunk[] {
    const rows = this.db
      .prepare(
        `SELECT * FROM document_chunks
         WHERE knowledge_base_id = ? AND document_id = ?
         ORDER BY chunk_index ASC`
      )
      .all(knowledgeBaseId, documentId) as ChunkRow[];
    return rows.map(mapChunkRow);
  }

  public findByIds(knowledgeBaseId: string, chunkIds: string[]): DocumentChunk[] {
    if (chunkIds.length === 0) {
      return [];
    }
    const placeholders = chunkIds.map(() => '?').join(', ');
    const rows = this.db
      .prepare(
        `SELECT * FROM document_chunks
         WHERE knowledge_base_id = ? AND id IN (${placeholders})`
      )
      .all(knowledgeBaseId, ...chunkIds) as ChunkRow[];
    return rows.map(mapChunkRow);
  }

  public searchKeyword(params: {
    knowledgeBaseId: string;
    ftsQuery: string;
    limit: number;
  }): RetrievedChunk[] {
    if (!params.ftsQuery.trim()) {
      return [];
    }

    const rows = this.db
      .prepare(
        `SELECT
           dc.*,
           d.name AS document_name,
           (-bm25(chunks_fts, 1.0, 2.0)) AS bm25_score
         FROM chunks_fts
         JOIN document_chunks dc ON dc.id = chunks_fts.chunk_id
         JOIN documents d ON d.id = dc.document_id AND d.knowledge_base_id = dc.knowledge_base_id
         WHERE chunks_fts MATCH ?
           AND dc.knowledge_base_id = ?
           AND d.status = 'Ready'
         ORDER BY bm25(chunks_fts, 1.0, 2.0) ASC
         LIMIT ?`
      )
      .all(params.ftsQuery, params.knowledgeBaseId, params.limit) as Array<
      ChunkRow & { document_name: string; bm25_score: number }
    >;

    return rows.map((row) => ({
      chunk: mapChunkRow(row),
      documentName: row.document_name,
      score: Number.isFinite(row.bm25_score) ? row.bm25_score : 0,
      source: 'keyword'
    }));
  }
}

class SqliteAgentRepository implements AgentRepository {
  constructor(private readonly db: Database.Database) {}

  public create(rawInput: CreateAgentInput): Agent {
    const input = CreateAgentSchema.parse(rawInput);

    const kb = this.db.prepare('SELECT id FROM knowledge_bases WHERE id = ?').get(input.knowledgeBaseId);
    if (!kb) {
      throw new NotFoundError('KnowledgeBase', input.knowledgeBaseId);
    }

    if (this.findByName(input.name)) {
      throw new ValidationError(`Agent with name "${input.name}" already exists.`);
    }

    const id = generateId();
    const now = nowIso();
    this.db
      .prepare(
        `INSERT INTO agents
         (id, name, description, avatar, system_instructions, knowledge_base_id, model, mode, language,
          temperature, context_length, max_output_tokens, max_retrieval_attempts,
          strict_domain_mode, require_citations, allow_general_knowledge, enable_conversation_memory,
          enabled_tools_json, created_at, updated_at, response_effort)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        id,
        input.name,
        input.description,
        input.avatar,
        input.systemInstructions,
        input.knowledgeBaseId,
        input.model,
        input.mode,
        input.language,
        input.temperature,
        input.contextLength,
        input.maxOutputTokens,
        input.maxRetrievalAttempts,
        input.strictDomainMode ? 1 : 0,
        input.requireCitations ? 1 : 0,
        input.allowGeneralKnowledge ? 1 : 0,
        input.enableConversationMemory ? 1 : 0,
        JSON.stringify(input.enabledTools),
        now,
        now,
        input.responseEffort
      );

    return this.findById(id)!;
  }

  public findById(id: string): Agent | null {
    const row = this.db.prepare('SELECT * FROM agents WHERE id = ?').get(id) as AgentRow | undefined;
    return row ? mapAgentRow(row) : null;
  }

  public findByName(name: string): Agent | null {
    const row = this.db.prepare('SELECT * FROM agents WHERE name = ?').get(name) as AgentRow | undefined;
    return row ? mapAgentRow(row) : null;
  }

  public list(): Agent[] {
    const rows = this.db.prepare('SELECT * FROM agents ORDER BY created_at DESC').all() as AgentRow[];
    return rows.map(mapAgentRow);
  }

  public update(id: string, rawInput: UpdateAgentInput): Agent {
    const current = this.findById(id);
    if (!current) {
      throw new NotFoundError('Agent', id);
    }

    const input = UpdateAgentSchema.parse(rawInput);
    if (input.knowledgeBaseId && input.knowledgeBaseId !== current.knowledgeBaseId) {
      const kb = this.db.prepare('SELECT id FROM knowledge_bases WHERE id = ?').get(input.knowledgeBaseId);
      if (!kb) {
        throw new NotFoundError('KnowledgeBase', input.knowledgeBaseId);
      }
    }

    const now = nowIso();
    this.db
      .prepare(
        `UPDATE agents
         SET name = ?, description = ?, avatar = ?, system_instructions = ?, knowledge_base_id = ?,
             model = ?, mode = ?, language = ?, temperature = ?, context_length = ?,
             max_output_tokens = ?, max_retrieval_attempts = ?, strict_domain_mode = ?,
             require_citations = ?, allow_general_knowledge = ?, enable_conversation_memory = ?,
             enabled_tools_json = ?, updated_at = ?, response_effort = ?
         WHERE id = ?`
      )
      .run(
        input.name ?? current.name,
        input.description ?? current.description,
        input.avatar !== undefined ? input.avatar : current.avatar,
        input.systemInstructions ?? current.systemInstructions,
        input.knowledgeBaseId ?? current.knowledgeBaseId,
        input.model ?? current.model,
        input.mode ?? current.mode,
        input.language ?? current.language,
        input.temperature ?? current.temperature,
        input.contextLength ?? current.contextLength,
        input.maxOutputTokens ?? current.maxOutputTokens,
        input.maxRetrievalAttempts ?? current.maxRetrievalAttempts,
        (input.strictDomainMode ?? current.strictDomainMode) ? 1 : 0,
        (input.requireCitations ?? current.requireCitations) ? 1 : 0,
        (input.allowGeneralKnowledge ?? current.allowGeneralKnowledge) ? 1 : 0,
        (input.enableConversationMemory ?? current.enableConversationMemory) ? 1 : 0,
        JSON.stringify(input.enabledTools ?? current.enabledTools),
        now,
        input.responseEffort ?? current.responseEffort ?? 'custom',
        id
      );

    return this.findById(id)!;
  }

  public delete(id: string): boolean {
    const res = this.db.prepare('DELETE FROM agents WHERE id = ?').run(id);
    return res.changes > 0;
  }
}

class SqliteConversationRepository implements ConversationRepository {
  constructor(private readonly db: Database.Database) {}

  public create(agentId: string, title = 'Cuộc hội thoại mới'): Conversation {
    const id = generateId();
    const now = nowIso();
    this.db
      .prepare(
        'INSERT INTO conversations (id, agent_id, title, summary, created_at, updated_at) VALUES (?, ?, ?, NULL, ?, ?)'
      )
      .run(id, agentId, title, now, now);

    return this.findById(id)!;
  }

  public findById(id: string): Conversation | null {
    const row = this.db.prepare('SELECT * FROM conversations WHERE id = ?').get(id) as
      | {
          id: string;
          agent_id: string;
          title: string;
          summary: string | null;
          created_at: string;
          updated_at: string;
        }
      | undefined;

    if (!row) {
      return null;
    }
    return {
      id: row.id,
      agentId: row.agent_id,
      title: row.title,
      summary: row.summary,
      createdAt: row.created_at,
      updatedAt: row.updated_at
    };
  }

  public listByAgent(agentId?: string): Conversation[] {
    const rows = (
      agentId
        ? this.db
            .prepare('SELECT * FROM conversations WHERE agent_id = ? ORDER BY updated_at DESC')
            .all(agentId)
        : this.db.prepare('SELECT * FROM conversations ORDER BY updated_at DESC').all()
    ) as Array<{
      id: string;
      agent_id: string;
      title: string;
      summary: string | null;
      created_at: string;
      updated_at: string;
    }>;

    return rows.map((row) => ({
      id: row.id,
      agentId: row.agent_id,
      title: row.title,
      summary: row.summary,
      createdAt: row.created_at,
      updatedAt: row.updated_at
    }));
  }

  public updateTitle(id: string, title: string): void {
    this.db
      .prepare('UPDATE conversations SET title = ?, updated_at = ? WHERE id = ?')
      .run(title, nowIso(), id);
  }

  public updateSummary(id: string, summary: string): void {
    this.db
      .prepare('UPDATE conversations SET summary = ?, updated_at = ? WHERE id = ?')
      .run(summary, nowIso(), id);
  }

  public delete(id: string): boolean {
    const res = this.db.prepare('DELETE FROM conversations WHERE id = ?').run(id);
    return res.changes > 0;
  }

  public addMessage(params: {
    conversationId: string;
    role: MessageRole;
    content: string;
    runId?: string | null;
    tokenCount: number;
  }): Message {
    const id = generateId();
    const now = nowIso();
    const tx = this.db.transaction(() => {
      this.db
        .prepare(
          `INSERT INTO messages (id, conversation_id, role, content, run_id, token_count, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          id,
          params.conversationId,
          params.role,
          params.content,
          params.runId ?? null,
          params.tokenCount,
          now
        );
      this.db
        .prepare('UPDATE conversations SET updated_at = ? WHERE id = ?')
        .run(now, params.conversationId);
    });
    tx();

    return {
      id,
      conversationId: params.conversationId,
      role: params.role,
      content: params.content,
      runId: params.runId ?? null,
      tokenCount: params.tokenCount,
      createdAt: now
    };
  }

  public listMessages(conversationId: string, limit = 100): Message[] {
    const rows = this.db
      .prepare(
        `SELECT * FROM (
           SELECT *, rowid AS insertion_order FROM messages WHERE conversation_id = ? ORDER BY created_at DESC, rowid DESC LIMIT ?
         ) ORDER BY created_at ASC, insertion_order ASC`
      )
      .all(conversationId, limit) as Array<{
      id: string;
      conversation_id: string;
      role: MessageRole;
      content: string;
      run_id: string | null;
      token_count: number;
      created_at: string;
    }>;

    return rows.map((row) => ({
      id: row.id,
      conversationId: row.conversation_id,
      role: row.role,
      content: row.content,
      runId: row.run_id,
      tokenCount: row.token_count,
      createdAt: row.created_at
    }));
  }

  public saveCitations(
    messageId: string,
    citations: Omit<Citation, 'id' | 'messageId'>[]
  ): Citation[] {
    const insertStmt = this.db.prepare(
      `INSERT INTO citations
       (id, message_id, citation_index, document_id, document_name, chunk_id, heading, page_number, excerpt, verified)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );

    const tx = this.db.transaction(() => {
      const saved: Citation[] = [];
      for (const c of citations) {
        const id = generateId();
        insertStmt.run(
          id,
          messageId,
          c.citationIndex,
          c.documentId,
          c.documentName,
          c.chunkId,
          c.heading,
          c.pageNumber,
          c.excerpt,
          c.verified ? 1 : 0
        );
        saved.push({
          ...c,
          id,
          messageId
        });
      }
      return saved;
    });

    return tx();
  }

  public listCitationsByMessage(messageId: string): Citation[] {
    const rows = this.db
      .prepare('SELECT c.*, d.knowledge_base_id FROM citations c LEFT JOIN documents d ON d.id = c.document_id WHERE c.message_id = ? ORDER BY c.citation_index ASC')
      .all(messageId) as Array<{
      knowledge_base_id: string | null;
      id: string;
      message_id: string;
      citation_index: number;
      document_id: string;
      document_name: string;
      chunk_id: string;
      heading: string | null;
      page_number: number | null;
      excerpt: string;
      verified: number;
    }>;

    return rows.map((row) => ({
      knowledgeBaseId: row.knowledge_base_id ?? undefined,
      id: row.id,
      messageId: row.message_id,
      citationIndex: row.citation_index,
      documentId: row.document_id,
      documentName: row.document_name,
      chunkId: row.chunk_id,
      heading: row.heading,
      pageNumber: row.page_number,
      excerpt: row.excerpt,
      verified: row.verified === 1
    }));
  }
}

class SqliteRunRepository implements RunRepository {
  constructor(private readonly db: Database.Database) {}

  public create(params: {
    agentId: string;
    conversationId: string | null;
    mode: Agent['mode'];
    question: string;
  }): AgentRun {
    const id = generateId();
    const now = nowIso();
    this.db
      .prepare(
        `INSERT INTO agent_runs
         (id, agent_id, conversation_id, mode, status, question, retrieval_attempts, tool_call_count, created_at)
         VALUES (?, ?, ?, ?, 'Initializing', ?, 0, 0, ?)`
      )
      .run(id, params.agentId, params.conversationId, params.mode, params.question, now);

    return this.findById(id)!;
  }

  public updateStatus(params: {
    runId: string;
    status: RuntimeState;
    retrievalAttempts?: number;
    toolCallCount?: number;
    promptTokens?: number | null;
    completionTokens?: number | null;
    durationMs?: number | null;
    errorMessage?: string | null;
  }): void {
    const current = this.findById(params.runId);
    if (!current) {
      return;
    }

    const isTerminal =
      params.status === 'Completed' || params.status === 'Failed' || params.status === 'Cancelled';
    const completedAt = isTerminal ? nowIso() : current.completedAt;

    this.db
      .prepare(
        `UPDATE agent_runs
         SET status = ?, retrieval_attempts = ?, tool_call_count = ?, prompt_tokens = ?,
             completion_tokens = ?, duration_ms = ?, error_message = ?, completed_at = ?
         WHERE id = ?`
      )
      .run(
        params.status,
        params.retrievalAttempts ?? current.retrievalAttempts,
        params.toolCallCount ?? current.toolCallCount,
        params.promptTokens !== undefined ? params.promptTokens : current.promptTokens,
        params.completionTokens !== undefined ? params.completionTokens : current.completionTokens,
        params.durationMs !== undefined ? params.durationMs : current.durationMs,
        params.errorMessage !== undefined ? params.errorMessage : current.errorMessage,
        completedAt,
        params.runId
      );
  }

  public addStep(params: {
    runId: string;
    stepIndex: number;
    type: AgentRunStepType;
    payload: Record<string, unknown>;
    durationMs: number;
  }): AgentRunStep {
    const id = generateId();
    const now = nowIso();
    this.db
      .prepare(
        `INSERT INTO agent_run_steps (id, run_id, step_index, type, payload_json, duration_ms, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        id,
        params.runId,
        params.stepIndex,
        params.type,
        JSON.stringify(params.payload),
        params.durationMs,
        now
      );

    return {
      id,
      runId: params.runId,
      stepIndex: params.stepIndex,
      type: params.type,
      payload: params.payload,
      durationMs: params.durationMs,
      createdAt: now
    };
  }

  public findById(runId: string): AgentRun | null {
    const row = this.db.prepare('SELECT * FROM agent_runs WHERE id = ?').get(runId) as
      | {
          id: string;
          agent_id: string;
          conversation_id: string | null;
          mode: Agent['mode'];
          status: RuntimeState;
          question: string;
          retrieval_attempts: number;
          tool_call_count: number;
          prompt_tokens: number | null;
          completion_tokens: number | null;
          duration_ms: number | null;
          error_message: string | null;
          created_at: string;
          completed_at: string | null;
        }
      | undefined;

    if (!row) {
      return null;
    }

    return {
      id: row.id,
      agentId: row.agent_id,
      conversationId: row.conversation_id,
      mode: row.mode,
      status: row.status,
      question: row.question,
      retrievalAttempts: row.retrieval_attempts,
      toolCallCount: row.tool_call_count,
      promptTokens: row.prompt_tokens,
      completionTokens: row.completion_tokens,
      durationMs: row.duration_ms,
      errorMessage: row.error_message,
      createdAt: row.created_at,
      completedAt: row.completed_at
    };
  }

  public listSteps(runId: string): AgentRunStep[] {
    const rows = this.db
      .prepare('SELECT * FROM agent_run_steps WHERE run_id = ? ORDER BY step_index ASC')
      .all(runId) as Array<{
      id: string;
      run_id: string;
      step_index: number;
      type: AgentRunStepType;
      payload_json: string;
      duration_ms: number;
      created_at: string;
    }>;

    return rows.map((row) => ({
      id: row.id,
      runId: row.run_id,
      stepIndex: row.step_index,
      type: row.type,
      payload: JSON.parse(row.payload_json) as Record<string, unknown>,
      durationMs: row.duration_ms,
      createdAt: row.created_at
    }));
  }

  public listPage(page: number, pageSize: number) {
    const { total } = this.db.prepare('SELECT COUNT(*) AS total FROM agent_runs').get() as { total: number };
    const currentPage = Math.min(page, Math.max(1, Math.ceil(total / pageSize)));
    const rows = this.db.prepare('SELECT id FROM agent_runs ORDER BY created_at DESC, id DESC LIMIT ? OFFSET ?')
      .all(pageSize, (currentPage - 1) * pageSize) as Array<{ id: string }>;
    return { items: rows.map(row => this.findById(row.id)!).filter(Boolean), total, page: currentPage, pageSize };
  }

  public listRecent(limit = 50): AgentRun[] {
    const rows = this.db
      .prepare('SELECT id FROM agent_runs ORDER BY created_at DESC LIMIT ?')
      .all(limit) as Array<{ id: string }>;
    return rows.map((r) => this.findById(r.id)!).filter(Boolean);
  }
}

class SqliteSettingsRepository implements SettingsRepository {
  constructor(private readonly db: Database.Database) {}

  public get<T>(key: string): T | null {
    const row = this.db.prepare('SELECT value_json FROM settings WHERE key = ?').get(key) as
      | { value_json: string }
      | undefined;
    if (!row) {
      return null;
    }
    return JSON.parse(row.value_json) as T;
  }

  public set<T>(key: string, value: T): void {
    const now = nowIso();
    this.db
      .prepare(
        `INSERT INTO settings (key, value_json, updated_at)
         VALUES (?, ?, ?)
         ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = excluded.updated_at`
      )
      .run(key, JSON.stringify(value), now);
  }

  public listAll(): Record<string, unknown> {
    const rows = this.db.prepare('SELECT key, value_json FROM settings').all() as Array<{
      key: string;
      value_json: string;
    }>;
    const out: Record<string, unknown> = {};
    for (const row of rows) {
      out[row.key] = JSON.parse(row.value_json);
    }
    return out;
  }
}

import { SqliteIndexingJobRepository } from './indexing-job-repository.js';
import { SqliteVectorRepository } from './vector-repository.js';
import { SqliteDomainPackRepository } from './domain-pack-repository.js';

export function createSqliteRepositories(
  db: Database.Database,
  nativeVecLoaded = false
): StorageRepositories {
  return {
    domainPacks: new SqliteDomainPackRepository(db),
    knowledgeBases: new SqliteKnowledgeBaseRepository(db),
    documents: new SqliteDocumentRepository(db),
    chunks: new SqliteChunkRepository(db),
    vectors: new SqliteVectorRepository(db, nativeVecLoaded),
    indexingJobs: new SqliteIndexingJobRepository(db),
    agents: new SqliteAgentRepository(db),
    conversations: new SqliteConversationRepository(db),
    runs: new SqliteRunRepository(db),
    settings: new SqliteSettingsRepository(db)
  };
}
