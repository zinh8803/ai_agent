export interface Migration {
  id: number;
  name: string;
  sql: string;
}

export const MIGRATION_0001_INITIAL: Migration = {
  id: 1,
  name: '0001_initial',
  sql: `
    CREATE TABLE IF NOT EXISTS knowledge_bases (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL UNIQUE,
      description TEXT NOT NULL DEFAULT '',
      language TEXT NOT NULL DEFAULT 'auto',
      domain TEXT NOT NULL DEFAULT 'general',
      index_version INTEGER NOT NULL DEFAULT 1,
      embedding_model TEXT,
      embedding_dimensions INTEGER,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS documents (
      id TEXT PRIMARY KEY,
      knowledge_base_id TEXT NOT NULL REFERENCES knowledge_bases(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      format TEXT NOT NULL,
      size_bytes INTEGER NOT NULL,
      sha256 TEXT NOT NULL,
      storage_path TEXT NOT NULL,
      extracted_text TEXT NOT NULL DEFAULT '',
      language TEXT NOT NULL DEFAULT 'auto',
      chunk_count INTEGER NOT NULL DEFAULT 0,
      version INTEGER NOT NULL DEFAULT 1,
      status TEXT NOT NULL DEFAULT 'Pending',
      error_message TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      UNIQUE (knowledge_base_id, sha256)
    );

    CREATE INDEX IF NOT EXISTS idx_documents_kb_id ON documents(knowledge_base_id);
    CREATE INDEX IF NOT EXISTS idx_documents_status ON documents(status);

    CREATE TABLE IF NOT EXISTS document_chunks (
      id TEXT PRIMARY KEY,
      document_id TEXT NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
      knowledge_base_id TEXT NOT NULL REFERENCES knowledge_bases(id) ON DELETE CASCADE,
      chunk_index INTEGER NOT NULL,
      content TEXT NOT NULL,
      heading TEXT,
      page_number INTEGER,
      start_offset INTEGER NOT NULL,
      end_offset INTEGER NOT NULL,
      token_count INTEGER NOT NULL,
      embedding_model_version TEXT,
      created_at TEXT NOT NULL,
      UNIQUE (document_id, chunk_index)
    );

    CREATE INDEX IF NOT EXISTS idx_chunks_document_id ON document_chunks(document_id);
    CREATE INDEX IF NOT EXISTS idx_chunks_kb_id ON document_chunks(knowledge_base_id);

    CREATE TABLE IF NOT EXISTS chunk_embeddings (
      chunk_id TEXT PRIMARY KEY REFERENCES document_chunks(id) ON DELETE CASCADE,
      knowledge_base_id TEXT NOT NULL REFERENCES knowledge_bases(id) ON DELETE CASCADE,
      model_name TEXT NOT NULL,
      dimensions INTEGER NOT NULL,
      vector_blob BLOB NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_chunk_embeddings_kb_model
      ON chunk_embeddings(knowledge_base_id, model_name);

    CREATE VIRTUAL TABLE IF NOT EXISTS chunks_fts USING fts5(
      content,
      heading,
      chunk_id UNINDEXED,
      document_id UNINDEXED,
      knowledge_base_id UNINDEXED,
      tokenize = 'unicode61'
    );

    CREATE TRIGGER IF NOT EXISTS trg_document_chunks_ai
    AFTER INSERT ON document_chunks
    BEGIN
      INSERT INTO chunks_fts (content, heading, chunk_id, document_id, knowledge_base_id)
      VALUES (NEW.content, COALESCE(NEW.heading, ''), NEW.id, NEW.document_id, NEW.knowledge_base_id);
    END;

    CREATE TRIGGER IF NOT EXISTS trg_document_chunks_ad
    AFTER DELETE ON document_chunks
    BEGIN
      DELETE FROM chunks_fts WHERE chunk_id = OLD.id;
    END;

    CREATE TRIGGER IF NOT EXISTS trg_document_chunks_au
    AFTER UPDATE ON document_chunks
    BEGIN
      DELETE FROM chunks_fts WHERE chunk_id = OLD.id;
      INSERT INTO chunks_fts (content, heading, chunk_id, document_id, knowledge_base_id)
      VALUES (NEW.content, COALESCE(NEW.heading, ''), NEW.id, NEW.document_id, NEW.knowledge_base_id);
    END;

    CREATE TABLE IF NOT EXISTS agents (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL UNIQUE,
      description TEXT NOT NULL DEFAULT '',
      avatar TEXT,
      system_instructions TEXT NOT NULL,
      knowledge_base_id TEXT NOT NULL REFERENCES knowledge_bases(id) ON DELETE CASCADE,
      model TEXT NOT NULL,
      mode TEXT NOT NULL DEFAULT 'standard',
      language TEXT NOT NULL DEFAULT 'auto',
      temperature REAL NOT NULL DEFAULT 0.2,
      context_length INTEGER NOT NULL DEFAULT 8192,
      max_output_tokens INTEGER NOT NULL DEFAULT 1024,
      max_retrieval_attempts INTEGER NOT NULL DEFAULT 3,
      strict_domain_mode INTEGER NOT NULL DEFAULT 1,
      require_citations INTEGER NOT NULL DEFAULT 1,
      allow_general_knowledge INTEGER NOT NULL DEFAULT 0,
      enable_conversation_memory INTEGER NOT NULL DEFAULT 1,
      enabled_tools_json TEXT NOT NULL DEFAULT '[]',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_agents_kb_id ON agents(knowledge_base_id);

    CREATE TABLE IF NOT EXISTS conversations (
      id TEXT PRIMARY KEY,
      agent_id TEXT NOT NULL REFERENCES agents(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      summary TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_conversations_agent_id ON conversations(agent_id);

    CREATE TABLE IF NOT EXISTS messages (
      id TEXT PRIMARY KEY,
      conversation_id TEXT NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
      role TEXT NOT NULL,
      content TEXT NOT NULL,
      run_id TEXT,
      token_count INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_messages_conversation_id ON messages(conversation_id, created_at);

    CREATE TABLE IF NOT EXISTS citations (
      id TEXT PRIMARY KEY,
      message_id TEXT NOT NULL REFERENCES messages(id) ON DELETE CASCADE,
      citation_index INTEGER NOT NULL,
      document_id TEXT NOT NULL,
      document_name TEXT NOT NULL,
      chunk_id TEXT NOT NULL,
      heading TEXT,
      page_number INTEGER,
      excerpt TEXT NOT NULL,
      verified INTEGER NOT NULL DEFAULT 1
    );

    CREATE INDEX IF NOT EXISTS idx_citations_message_id ON citations(message_id);

    CREATE TABLE IF NOT EXISTS agent_runs (
      id TEXT PRIMARY KEY,
      agent_id TEXT NOT NULL REFERENCES agents(id) ON DELETE CASCADE,
      conversation_id TEXT REFERENCES conversations(id) ON DELETE SET NULL,
      mode TEXT NOT NULL,
      status TEXT NOT NULL,
      question TEXT NOT NULL,
      retrieval_attempts INTEGER NOT NULL DEFAULT 0,
      tool_call_count INTEGER NOT NULL DEFAULT 0,
      prompt_tokens INTEGER,
      completion_tokens INTEGER,
      duration_ms INTEGER,
      error_message TEXT,
      created_at TEXT NOT NULL,
      completed_at TEXT
    );

    CREATE INDEX IF NOT EXISTS idx_agent_runs_agent_id ON agent_runs(agent_id, created_at);

    CREATE TABLE IF NOT EXISTS agent_run_steps (
      id TEXT PRIMARY KEY,
      run_id TEXT NOT NULL REFERENCES agent_runs(id) ON DELETE CASCADE,
      step_index INTEGER NOT NULL,
      type TEXT NOT NULL,
      payload_json TEXT NOT NULL,
      duration_ms INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_agent_run_steps_run_id ON agent_run_steps(run_id, step_index);

    CREATE TABLE IF NOT EXISTS domain_packs (
      id TEXT PRIMARY KEY,
      pack_id TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      version TEXT NOT NULL,
      author TEXT NOT NULL DEFAULT '',
      license TEXT NOT NULL DEFAULT 'MIT',
      manifest_json TEXT NOT NULL,
      knowledge_base_id TEXT REFERENCES knowledge_bases(id) ON DELETE SET NULL,
      agent_id TEXT REFERENCES agents(id) ON DELETE SET NULL,
      installed_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS indexing_jobs (
      id TEXT PRIMARY KEY,
      knowledge_base_id TEXT NOT NULL REFERENCES knowledge_bases(id) ON DELETE CASCADE,
      document_id TEXT REFERENCES documents(id) ON DELETE CASCADE,
      job_type TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'Pending',
      progress INTEGER NOT NULL DEFAULT 0,
      attempts INTEGER NOT NULL DEFAULT 0,
      error_message TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_indexing_jobs_kb_status
      ON indexing_jobs(knowledge_base_id, status);

    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value_json TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
  `
};

export const ALL_MIGRATIONS: readonly Migration[] = [MIGRATION_0001_INITIAL, {
  id: 2,
  name: 'domain_pack_archive',
  sql: 'ALTER TABLE domain_packs ADD COLUMN archive BLOB;'
}, {
  id: 3,
  name: 'agent_response_effort',
  sql: "ALTER TABLE agents ADD COLUMN response_effort TEXT NOT NULL DEFAULT 'custom';"
}, {
  id: 4,
  name: 'global_run_history_order',
  sql: 'CREATE INDEX IF NOT EXISTS idx_agent_runs_created_id ON agent_runs(created_at DESC, id DESC);'
}, {
  id: 5,
  name: 'document_normalized_fingerprint',
  sql: `ALTER TABLE documents ADD COLUMN normalized_text_hash TEXT;
    UPDATE documents SET normalized_text_hash = lka_document_fingerprint(extracted_text);
    CREATE INDEX idx_documents_kb_fingerprint ON documents(knowledge_base_id, normalized_text_hash, status);`
}];
