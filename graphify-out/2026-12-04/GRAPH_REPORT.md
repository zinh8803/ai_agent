# Graph Report - agents  (2026-12-04)

## Corpus Check
- 109 files · ~49,038 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 3 file(s) not represented in the graph (top: (none) 2, .example 1)

## Summary
- 1084 nodes · 2458 edges · 66 communities (60 shown, 6 thin omitted)
- Extraction: 95% EXTRACTED · 5% INFERRED · 0% AMBIGUOUS · INFERRED: 115 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Community Hubs (Navigation)
- loaders.ts
- EventManagerPort
- ValidationError
- knowledge/package.json
- Architecture & Spec Concepts
- Root Workspace Tooling
- LocalKnowledgeRuntime
- SDK Package Manifest
- SqliteConversationRepository
- Document
- domain/package.json
- Base TypeScript Configuration
- CLI Package Manifest
- Agent Run Audit Repository
- Agent Configuration Repository
- Storage Package Manifest
- Citations Package Manifest
- domain/tsconfig.json
- Providers Package Manifest
- Retrieval Package Manifest
- Core Package Manifest
- Shared Package Manifest
- schemas.ts
- IndexingJob
- System Settings Repository
- ExecutionCancelledError
- Citations TypeScript Config
- CLI TypeScript Config
- Core TypeScript Config
- Knowledge TypeScript Config
- Providers TypeScript Config
- Retrieval TypeScript Config
- SDK TypeScript Config
- Shared TypeScript Config
- Storage TypeScript Config
- Prettier Formatting Config
- PNPM Workspace Build Rules
- Root TypeScript Project Config
- shared/src/index.ts
- KnowledgeBase
- ConsoleLogger
- StorageRepositories
- domain/src/index.ts
- NotFoundError
- ports.ts
- vector-repository.ts
- validation/package.json
- sdk/src/index.ts
- TokenCounter
- agent-runtime.ts
- errors.ts
- knowledge.test.ts
- validation/tsconfig.json
- VectorRepository
- shared/src/index.ts
- core.test.ts
- tools/package.json
- ConversationRepository
- memory/package.json
- tools/src/index.ts
- DocumentChunk
- validation/src/index.ts
- memory/tsconfig.json
- tools/tsconfig.json
- DeterministicTokenCounter
- AsyncSemaphore

## God Nodes (most connected - your core abstractions)
1. `LocalKnowledgeRuntime` - 46 edges
2. `NotFoundError` - 40 edges
3. `ValidationError` - 39 edges
4. `nowIso()` - 36 edges
5. `ExecutionCancelledError` - 34 edges
6. `RetrievedChunk` - 28 edges
7. `KnowledgeBase` - 27 edges
8. `AgentRuntime` - 25 edges
9. `StorageRepositories` - 25 edges
10. `createCliProgram()` - 22 edges

## Surprising Connections (you probably didn't know these)
- `ADR-002: Strict Acyclic DAG & SDK Composition Root` --semantically_similar_to--> `Layered & Hexagonal Port/Adapter Architecture`  [INFERRED] [semantically similar]
  handoff/DECISIONS.md → ARCHITECTURE.md
- `ADR-005: KB Filtering, Untrusted XML Sources & Citation Verification` --semantically_similar_to--> `ContextBuilder Anti-Prompt-Injection Isolation`  [INFERRED] [semantically similar]
  handoff/DECISIONS.md → ARCHITECTURE.md
- `AI Coding Agent Governance & Reading Order` --cites--> `ADR-002: Strict Acyclic DAG & SDK Composition Root`  [EXTRACTED]
  AGENTS.md → handoff/DECISIONS.md
- `CLAUDE.md Agent Entrypoint & Handoff Rule` --cites--> `Current State: Phase 1 Complete & Phase 2 Readiness`  [EXTRACTED]
  CLAUDE.md → handoff/CURRENT_STATE.md
- `ADR-001: @lka/* Pure ESM & tsc Build Strategy` --rationale_for--> `Monorepo Strict Acyclic Package DAG`  [INFERRED]
  handoff/DECISIONS.md → ARCHITECTURE.md

## Import Cycles
- None detected.

## Hyperedges (group relationships)
- **Cross-Agent Session Handoff & Governance System** — agents_coding_agent_rules, claude_agent_entrypoint, handoff_readme_cross_agent_hub, handoff_current_state_phase_1_complete, handoff_worklog_execution_history [EXTRACTED 1.00]
- **Grounded RAG & Anti-Hallucination Defense Pipeline** — feature_domain_guard_core_002, feature_evidence_validation_core_003, feature_citation_engine_core_004, architecture_prompt_injection_defense, handoff_decisions_adr_005 [EXTRACTED 1.00]
- **Knowledge Ingestion, Chunking & Hybrid Search Pipeline** — feature_document_management_doc_001, feature_chunking_engine_know_001, feature_retrieval_engine_know_002, architecture_sqlite_schema, architecture_vector_sync_cache_invalidation [EXTRACTED 1.00]

## Communities (66 total, 6 thin omitted)

### Community 0 - "loaders.ts"
Cohesion: 0.12
Nodes (15): createDefaultDocumentLoaders(), CsvDocumentLoader, detectSupportedPhase1Format, DocumentLoader, DocxDocumentLoader, EXTENSION_TO_FORMAT, extractSectionsFromHtmlTree(), HtmlDocumentLoader (+7 more)

### Community 1 - "EventManagerPort"
Cohesion: 0.15
Nodes (7): EventManager, ALLOWED_TRANSITIONS, ExecutionLifecycle, EventManagerPort, RuntimeEventListener, RuntimeEvent, RuntimeState

### Community 2 - "ValidationError"
Cohesion: 0.08
Nodes (17): MockChatProvider, normalizeModelTag(), OllamaChatChunk, OllamaChatProvider, OllamaProviderConfig, OllamaTagsResponse, StreamingThinkingFilter, stripThinkingTags() (+9 more)

### Community 3 - "knowledge/package.json"
Cohesion: 0.11
Nodes (22): dependencies, csv-parse@^5.6.0, @lka/shared@workspace:*, @lka/storage@workspace:*, mammoth@^1.9.0, node-html-parser@^7.0.1, unpdf@^0.12.1, exports (+14 more)

### Community 4 - "Architecture & Spec Concepts"
Cohesion: 0.06
Nodes (31): AI Coding Agent Governance & Reading Order, SQLite 14-Table Database Schema, LocalKnowledge Agent Technical Architecture, CLAUDE.md Agent Entrypoint & Handoff Rule, Agent Configuration & Persona (AGENT-001), Conversation Memory (CHAT-001), Core Agent Runtime (CORE-001), Developer SDK Specification (+23 more)

### Community 5 - "Root Workspace Tooling"
Cohesion: 0.07
Nodes (35): description, devDependencies, eslint@^9.21.0, @eslint/js@^9.21.0, prettier@^3.5.2, tsx@^4.19.3, @types/node@^22.13.5, typescript@^5.7.3 (+27 more)

### Community 6 - "LocalKnowledgeRuntime"
Cohesion: 0.12
Nodes (9): CliIo, CreateCliOptions, createCliProgram(), defaultIo, runCli(), writeLine(), IngestResult, LocalKnowledgeRuntime (+1 more)

### Community 7 - "SDK Package Manifest"
Cohesion: 0.08
Nodes (32): dependencies, @lka/citations@workspace:*, @lka/core@workspace:*, @lka/domain@workspace:*, @lka/knowledge@workspace:*, @lka/memory@workspace:*, @lka/providers@workspace:*, @lka/retrieval@workspace:* (+24 more)

### Community 8 - "SqliteConversationRepository"
Cohesion: 0.14
Nodes (4): generateId(), Citation, Conversation, SqliteConversationRepository

### Community 9 - "Document"
Cohesion: 0.15
Nodes (9): CreateDocumentRecordInput, DocumentRepository, nowIso(), Document, DocumentStatus, ChunkRow, DocumentRow, mapDocumentRow() (+1 more)

### Community 10 - "domain/package.json"
Cohesion: 0.17
Nodes (12): dependencies, @lka/shared@workspace:*, exports, @lka/shared, main, name, scripts, build (+4 more)

### Community 11 - "Base TypeScript Configuration"
Cohesion: 0.10
Nodes (19): compilerOptions, declaration, declarationMap, esModuleInterop, forceConsistentCasingInFileNames, isolatedModules, lib, module (+11 more)

### Community 12 - "CLI Package Manifest"
Cohesion: 0.12
Nodes (18): bin, lka, dependencies, commander@^13.1.0, @lka/sdk@workspace:*, @lka/shared@workspace:*, exports, @lka/shared (+10 more)

### Community 13 - "Agent Run Audit Repository"
Cohesion: 0.21
Nodes (5): RunRepository, AgentRun, AgentRunStep, AgentRunStepType, SqliteRunRepository

### Community 14 - "Agent Configuration Repository"
Cohesion: 0.20
Nodes (5): AgentRepository, Agent, AgentRow, mapAgentRow(), SqliteAgentRepository

### Community 15 - "Storage Package Manifest"
Cohesion: 0.12
Nodes (19): dependencies, better-sqlite3@^11.8.1, @lka/shared@workspace:*, sqlite-vec@^0.1.6, devDependencies, @types/better-sqlite3@^7.6.12, exports, @lka/shared (+11 more)

### Community 16 - "Citations Package Manifest"
Cohesion: 0.15
Nodes (14): dependencies, @lka/shared@workspace:*, @lka/storage@workspace:*, exports, @lka/shared, @lka/storage, main, name (+6 more)

### Community 17 - "domain/tsconfig.json"
Cohesion: 0.25
Nodes (7): compilerOptions, outDir, rootDir, exclude, extends, include, ../../tsconfig.base.json

### Community 18 - "Providers Package Manifest"
Cohesion: 0.15
Nodes (14): dependencies, @lka/shared@workspace:*, zod@^3.24.2, exports, @lka/shared, zod, main, name (+6 more)

### Community 19 - "Retrieval Package Manifest"
Cohesion: 0.15
Nodes (14): dependencies, @lka/shared@workspace:*, @lka/storage@workspace:*, exports, @lka/shared, @lka/storage, main, name (+6 more)

### Community 20 - "Core Package Manifest"
Cohesion: 0.17
Nodes (12): dependencies, @lka/shared@workspace:*, exports, @lka/shared, main, name, scripts, build (+4 more)

### Community 21 - "Shared Package Manifest"
Cohesion: 0.17
Nodes (12): dependencies, zod@^3.24.2, exports, zod, main, name, scripts, build (+4 more)

### Community 22 - "schemas.ts"
Cohesion: 0.18
Nodes (10): AskInputSchema, ChunkingConfigSchema, CreateAgentSchema, CreateKnowledgeBaseSchema, DocumentFormatSchema, LanguageCodeSchema, OperatingModeSchema, SearchModeSchema (+2 more)

### Community 23 - "IndexingJob"
Cohesion: 0.11
Nodes (7): IndexingJobRepository, IndexingJob, IndexingJobStatus, IndexingJobType, IndexingJobRow, mapJobRow(), SqliteIndexingJobRepository

### Community 25 - "ExecutionCancelledError"
Cohesion: 0.09
Nodes (28): DeterministicTestEmbeddingProvider, OllamaEmbeddingProvider, OllamaEmbeddingProviderConfig, OllamaEmbedResponse, fuseWithRrf(), HybridRetriever, HybridRetrieverOptions, buildFts5Query() (+20 more)

### Community 26 - "Citations TypeScript Config"
Cohesion: 0.25
Nodes (7): compilerOptions, outDir, rootDir, exclude, extends, include, ../../tsconfig.base.json

### Community 27 - "CLI TypeScript Config"
Cohesion: 0.25
Nodes (7): compilerOptions, outDir, rootDir, exclude, extends, include, ../../tsconfig.base.json

### Community 28 - "Core TypeScript Config"
Cohesion: 0.25
Nodes (7): compilerOptions, outDir, rootDir, exclude, extends, include, ../../tsconfig.base.json

### Community 29 - "Knowledge TypeScript Config"
Cohesion: 0.25
Nodes (7): compilerOptions, outDir, rootDir, exclude, extends, include, ../../tsconfig.base.json

### Community 30 - "Providers TypeScript Config"
Cohesion: 0.25
Nodes (7): compilerOptions, outDir, rootDir, exclude, extends, include, ../../tsconfig.base.json

### Community 31 - "Retrieval TypeScript Config"
Cohesion: 0.25
Nodes (7): compilerOptions, outDir, rootDir, exclude, extends, include, ../../tsconfig.base.json

### Community 32 - "SDK TypeScript Config"
Cohesion: 0.25
Nodes (7): compilerOptions, outDir, rootDir, exclude, extends, include, ../../tsconfig.base.json

### Community 33 - "Shared TypeScript Config"
Cohesion: 0.25
Nodes (7): compilerOptions, outDir, rootDir, exclude, extends, include, ../../tsconfig.base.json

### Community 34 - "Storage TypeScript Config"
Cohesion: 0.25
Nodes (7): compilerOptions, outDir, rootDir, exclude, extends, include, ../../tsconfig.base.json

### Community 35 - "Prettier Formatting Config"
Cohesion: 0.33
Nodes (5): printWidth, semi, singleQuote, tabWidth, trailingComma

### Community 36 - "PNPM Workspace Build Rules"
Cohesion: 0.33
Nodes (5): allowBuilds, better-sqlite3, canvas, esbuild, packages

### Community 37 - "Root TypeScript Project Config"
Cohesion: 0.40
Nodes (4): extends, files, include, ./tsconfig.base.json

### Community 38 - "shared/src/index.ts"
Cohesion: 0.26
Nodes (3): SecurityError, resolveSafeChildPath(), sanitizeFilename()

### Community 39 - "KnowledgeBase"
Cohesion: 0.17
Nodes (5): KnowledgeBaseRepository, KnowledgeBase, KbRow, mapKbRow(), SqliteKnowledgeBaseRepository

### Community 40 - "ConsoleLogger"
Cohesion: 0.24
Nodes (5): ConsoleLogger, LEVEL_PRIORITY, LogLevel, redactMeta(), SENSITIVE_KEYS

### Community 41 - "StorageRepositories"
Cohesion: 0.16
Nodes (10): BackgroundIndexingQueue, BackgroundIndexingQueueOptions, DocumentIngestionService, DocumentIngestionServiceOptions, IngestBufferInput, detectTextLanguage(), NoopLogger, Logger (+2 more)

### Community 42 - "domain/src/index.ts"
Cohesion: 0.22
Nodes (11): base, guard, DomainGuard, normalize(), STOP_WORDS, terms(), DomainGuardInput, DomainGuardPort (+3 more)

### Community 43 - "NotFoundError"
Cohesion: 0.36
Nodes (3): detectDocumentFormat(), NotFoundError, ValidationError

### Community 44 - "ports.ts"
Cohesion: 0.28
Nodes (8): BuildContextParams, ChatMessage, CreateAgentInput, CreateKnowledgeBaseInput, Message, MessageRole, UpdateAgentInput, UpdateKnowledgeBaseInput

### Community 45 - "vector-repository.ts"
Cohesion: 0.22
Nodes (6): ChunkWithDocRow, cosineSimilarity(), decodeFloat32Vector(), encodeFloat32Vector(), mapChunk(), SqliteVectorRepository

### Community 46 - "validation/package.json"
Cohesion: 0.17
Nodes (12): dependencies, @lka/shared@workspace:*, exports, @lka/shared, main, name, scripts, build (+4 more)

### Community 47 - "sdk/src/index.ts"
Cohesion: 0.17
Nodes (7): RebuildVectorsResult, createLocalKnowledgeRuntime(), SqliteDatabaseManager, SqliteDatabaseOptions, ALL_MIGRATIONS, Migration, MIGRATION_0001_INITIAL

### Community 48 - "TokenCounter"
Cohesion: 0.29
Nodes (6): ChunkingEngine, GeneratedChunk, TextUnit, ParsedDocument, TokenCounter, ChunkingConfig

### Community 49 - "agent-runtime.ts"
Cohesion: 0.14
Nodes (8): abortable(), AgentRuntime, AgentRuntimeDependencies, ContextBuilder, ConversationMemoryPort, EvidenceValidatorPort, AskOptions, AskResult

### Community 50 - "errors.ts"
Cohesion: 0.25
Nodes (5): ConsentRequiredError, DuplicateDocumentError, ExecutionTimeoutError, LkaError, VectorModelMismatchError

### Community 52 - "validation/tsconfig.json"
Cohesion: 0.25
Nodes (7): compilerOptions, outDir, rootDir, exclude, extends, include, ../../tsconfig.base.json

### Community 54 - "shared/src/index.ts"
Cohesion: 0.13
Nodes (4): KeywordQueryRewriter, QueryRewriterPort, vitest, rootDir

### Community 55 - "core.test.ts"
Cohesion: 0.17
Nodes (6): buildExcerpt(), CitationEngine, escapeXmlAttr(), normalizeMultiCitationBrackets(), ChunkRepository, CitationEnginePort

### Community 56 - "tools/package.json"
Cohesion: 0.15
Nodes (14): dependencies, @lka/shared@workspace:*, zod@^3.24.2, exports, @lka/shared, zod, main, name (+6 more)

### Community 58 - "memory/package.json"
Cohesion: 0.17
Nodes (12): dependencies, @lka/shared@workspace:*, exports, @lka/shared, main, name, scripts, build (+4 more)

### Community 59 - "tools/src/index.ts"
Cohesion: 0.26
Nodes (5): ToolContext, ToolDefinition, ToolRegistryPort, registerReadTools(), ToolRegistry

### Community 60 - "DocumentChunk"
Cohesion: 0.19
Nodes (4): DocumentChunk, createSqliteRepositories(), mapChunkRow(), SqliteChunkRepository

### Community 61 - "validation/src/index.ts"
Cohesion: 0.33
Nodes (7): AnswerAssessment, EvidenceAssessment, EvidenceInput, VerifiedCitationsResult, EvidenceValidator, normalize(), db

### Community 62 - "memory/tsconfig.json"
Cohesion: 0.25
Nodes (7): compilerOptions, outDir, rootDir, exclude, extends, include, ../../tsconfig.base.json

### Community 63 - "tools/tsconfig.json"
Cohesion: 0.25
Nodes (7): compilerOptions, outDir, rootDir, exclude, extends, include, ../../tsconfig.base.json

## Knowledge Gaps
- **21 isolated node(s):** `../../tsconfig.base.json`, `../../tsconfig.base.json`, `../../tsconfig.base.json`, `../../tsconfig.base.json`, `../../tsconfig.base.json` (+16 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 358 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **6 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `ValidationError` connect `NotFoundError` to `loaders.ts`, `EventManagerPort`, `LocalKnowledgeRuntime`, `KnowledgeBase`, `StorageRepositories`, `Document`, `vector-repository.ts`, `Agent Configuration Repository`, `agent-runtime.ts`, `errors.ts`, `knowledge.test.ts`, `shared/src/index.ts`, `IndexingJob`, `ExecutionCancelledError`, `tools/src/index.ts`, `ConversationRepository`?**
  _High betweenness centrality (0.056) - this node is a cross-community bridge._
- **What connects `../../tsconfig.base.json`, `../../tsconfig.base.json`, `../../tsconfig.base.json` to the rest of the system?**
  _21 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `loaders.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.11742424242424243 - nodes in this community are weakly interconnected._
- **Why does `vitest` connect `shared/src/index.ts` to `Root Workspace Tooling`, `shared/src/index.ts`, `domain/src/index.ts`, `sdk/src/index.ts`, `knowledge.test.ts`, `core.test.ts`, `ExecutionCancelledError`, `tools/src/index.ts`, `validation/src/index.ts`?**
  _High betweenness centrality (0.040) - this node is a cross-community bridge._
- **Should `ValidationError` be split into smaller, more focused modules?**
  _Cohesion score 0.08 - nodes in this community are weakly interconnected._
- **Why does `commander` connect `CLI Package Manifest` to `LocalKnowledgeRuntime`?**
  _High betweenness centrality (0.024) - this node is a cross-community bridge._
- **Should `knowledge/package.json` be split into smaller, more focused modules?**
  _Cohesion score 0.11067193675889328 - nodes in this community are weakly interconnected._