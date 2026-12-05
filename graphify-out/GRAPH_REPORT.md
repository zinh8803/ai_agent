# Graph Report - agents  (2026-12-04)

## Corpus Check
- 123 files · ~59,860 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 4 file(s) not represented in the graph (top: (none) 2, .example 1, .css 1)

## Summary
- 1239 nodes · 2790 edges · 57 communities
- Extraction: 95% EXTRACTED · 5% INFERRED · 0% AMBIGUOUS · INFERRED: 141 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Community Hubs (Navigation)
- loaders.ts
- agent-runtime.ts
- ValidationError
- main.tsx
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
- vector-repository.ts
- Citations Package Manifest
- domain/tsconfig.json
- Providers Package Manifest
- Retrieval Package Manifest
- Core Package Manifest
- Shared Package Manifest
- server/package.json
- IndexingJob
- sdk/src/index.ts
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
- normalizeTextNfc
- KnowledgeBase
- ConsoleLogger
- StorageRepositories
- domain/src/index.ts
- NotFoundError
- ports.ts
- compilerOptions
- validation/package.json
- knowledge.test.ts
- TokenCounter
- server/tsconfig.json
- validation/tsconfig.json
- shared/src/index.ts
- tools/package.json
- memory/package.json
- repositories.ts
- memory/tsconfig.json
- tools/tsconfig.json

## God Nodes (most connected - your core abstractions)
1. `LocalKnowledgeRuntime` - 51 edges
2. `NotFoundError` - 42 edges
3. `ValidationError` - 39 edges
4. `nowIso()` - 36 edges
5. `ExecutionCancelledError` - 34 edges
6. `createApp()` - 31 edges
7. `KnowledgeBase` - 28 edges
8. `RetrievedChunk` - 28 edges
9. `AgentRuntime` - 25 edges
10. `StorageRepositories` - 25 edges

## Surprising Connections (you probably didn't know these)
- `ADR-002: Strict Acyclic DAG & SDK Composition Root` --semantically_similar_to--> `Layered & Hexagonal Port/Adapter Architecture`  [INFERRED] [semantically similar]
  handoff/DECISIONS.md → ARCHITECTURE.md
- `ADR-005: KB Filtering, Untrusted XML Sources & Citation Verification` --semantically_similar_to--> `ContextBuilder Anti-Prompt-Injection Isolation`  [INFERRED] [semantically similar]
  handoff/DECISIONS.md → ARCHITECTURE.md
- `createApp()` --calls--> `NotFoundError`  [EXTRACTED]
  apps/server/src/app.ts → packages/shared/src/errors.ts
- `AI Coding Agent Governance & Reading Order` --cites--> `ADR-002: Strict Acyclic DAG & SDK Composition Root`  [EXTRACTED]
  AGENTS.md → handoff/DECISIONS.md
- `CLAUDE.md Agent Entrypoint & Handoff Rule` --cites--> `Current State: Phase 1 Complete & Phase 2 Readiness`  [EXTRACTED]
  CLAUDE.md → handoff/CURRENT_STATE.md

## Import Cycles
- None detected.

## Hyperedges (group relationships)
- **Cross-Agent Session Handoff & Governance System** — agents_coding_agent_rules, claude_agent_entrypoint, handoff_readme_cross_agent_hub, handoff_current_state_phase_1_complete, handoff_worklog_execution_history [EXTRACTED 1.00]
- **Grounded RAG & Anti-Hallucination Defense Pipeline** — feature_domain_guard_core_002, feature_evidence_validation_core_003, feature_citation_engine_core_004, architecture_prompt_injection_defense, handoff_decisions_adr_005 [EXTRACTED 1.00]
- **Knowledge Ingestion, Chunking & Hybrid Search Pipeline** — feature_document_management_doc_001, feature_chunking_engine_know_001, feature_retrieval_engine_know_002, architecture_sqlite_schema, architecture_vector_sync_cache_invalidation [EXTRACTED 1.00]

## Communities (57 total, 0 thin omitted)

### Community 0 - "loaders.ts"
Cohesion: 0.06
Nodes (36): dependencies, csv-parse@^5.6.0, @lka/shared@workspace:*, @lka/storage@workspace:*, mammoth@^1.9.0, node-html-parser@^7.0.1, unpdf@^0.12.1, exports (+28 more)

### Community 1 - "agent-runtime.ts"
Cohesion: 0.06
Nodes (29): buildExcerpt(), CitationEngine, escapeXmlAttr(), normalizeMultiCitationBrackets(), abortable(), AgentRuntime, AsyncSemaphore, ContextBuilder (+21 more)

### Community 2 - "ValidationError"
Cohesion: 0.06
Nodes (24): MockChatProvider, OllamaEmbeddingProvider, OllamaEmbeddingProviderConfig, OllamaEmbedResponse, normalizeModelTag(), OllamaChatChunk, OllamaChatProvider, OllamaProviderConfig (+16 more)

### Community 3 - "main.tsx"
Cohesion: 0.05
Nodes (74): dependencies, class-variance-authority@^0.7.1, clsx@^2.1.1, @lka/shared@workspace:*, lucide-react@^0.468.0, @radix-ui/react-slot@^1.1.2, react@^19.0.0, react-dom@^19.0.0 (+66 more)

### Community 4 - "Architecture & Spec Concepts"
Cohesion: 0.06
Nodes (31): AI Coding Agent Governance & Reading Order, SQLite 14-Table Database Schema, LocalKnowledge Agent Technical Architecture, CLAUDE.md Agent Entrypoint & Handoff Rule, Agent Configuration & Persona (AGENT-001), Conversation Memory (CHAT-001), Core Agent Runtime (CORE-001), Developer SDK Specification (+23 more)

### Community 5 - "Root Workspace Tooling"
Cohesion: 0.06
Nodes (38): description, devDependencies, eslint@^9.21.0, @eslint/js@^9.21.0, prettier@^3.5.2, tsx@^4.19.3, @types/node@^22.13.5, typescript@^5.7.3 (+30 more)

### Community 6 - "LocalKnowledgeRuntime"
Cohesion: 0.05
Nodes (29): createApp(), empty, idSchema, readServerSettings(), ServerOptions, SettingsSchema, resources, setup() (+21 more)

### Community 7 - "SDK Package Manifest"
Cohesion: 0.08
Nodes (32): dependencies, @lka/citations@workspace:*, @lka/core@workspace:*, @lka/domain@workspace:*, @lka/knowledge@workspace:*, @lka/memory@workspace:*, @lka/providers@workspace:*, @lka/retrieval@workspace:* (+24 more)

### Community 8 - "SqliteConversationRepository"
Cohesion: 0.11
Nodes (5): ConversationMemory, ConversationRepository, Citation, Conversation, SqliteConversationRepository

### Community 9 - "Document"
Cohesion: 0.14
Nodes (8): CreateDocumentRecordInput, DocumentRepository, generateId(), Document, DocumentStatus, DocumentRow, mapDocumentRow(), SqliteDocumentRepository

### Community 10 - "domain/package.json"
Cohesion: 0.17
Nodes (12): dependencies, @lka/shared@workspace:*, exports, @lka/shared, main, name, scripts, build (+4 more)

### Community 11 - "Base TypeScript Configuration"
Cohesion: 0.10
Nodes (19): compilerOptions, declaration, declarationMap, esModuleInterop, forceConsistentCasingInFileNames, isolatedModules, lib, module (+11 more)

### Community 12 - "CLI Package Manifest"
Cohesion: 0.12
Nodes (18): bin, lka, dependencies, commander@^13.1.0, @lka/sdk@workspace:*, @lka/shared@workspace:*, exports, @lka/sdk (+10 more)

### Community 13 - "Agent Run Audit Repository"
Cohesion: 0.33
Nodes (3): RunRepository, AgentRun, SqliteRunRepository

### Community 14 - "Agent Configuration Repository"
Cohesion: 0.20
Nodes (5): AgentRepository, Agent, AgentRow, mapAgentRow(), SqliteAgentRepository

### Community 15 - "vector-repository.ts"
Cohesion: 0.06
Nodes (27): VectorModelMismatchError, VectorRepository, dependencies, better-sqlite3@^11.8.1, @lka/shared@workspace:*, sqlite-vec@^0.1.6, devDependencies, @types/better-sqlite3@^7.6.12 (+19 more)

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

### Community 22 - "server/package.json"
Cohesion: 0.11
Nodes (23): dependencies, hono@^4.7.0, @hono/node-server@^1.19.0, @lka/sdk@workspace:*, @lka/shared@workspace:*, zod@^3.24.2, zod-to-json-schema@^3.24.0, devDependencies (+15 more)

### Community 23 - "IndexingJob"
Cohesion: 0.14
Nodes (8): IndexingJobRepository, nowIso(), IndexingJob, IndexingJobStatus, IndexingJobType, IndexingJobRow, mapJobRow(), SqliteIndexingJobRepository

### Community 24 - "sdk/src/index.ts"
Cohesion: 0.31
Nodes (6): DomainGuard, KeywordQueryRewriter, LocalKnowledgeRuntimeConfig, DomainGuardPort, QueryRewriterPort, LogLevel

### Community 25 - "ExecutionCancelledError"
Cohesion: 0.14
Nodes (17): fuseWithRrf(), HybridRetriever, HybridRetrieverOptions, buildFts5Query(), Fts5KeywordRetriever, KeywordRetrieverOptions, STOP_WORDS, TermCoverageReranker (+9 more)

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

### Community 38 - "normalizeTextNfc"
Cohesion: 0.14
Nodes (11): ConsentRequiredError, DuplicateDocumentError, ExecutionTimeoutError, LkaError, SecurityError, ChunkingConfigSchema, normalizeTextNfc(), resolveSafeChildPath() (+3 more)

### Community 39 - "KnowledgeBase"
Cohesion: 0.17
Nodes (5): KnowledgeBaseRepository, KnowledgeBase, KbRow, mapKbRow(), SqliteKnowledgeBaseRepository

### Community 40 - "ConsoleLogger"
Cohesion: 0.27
Nodes (4): ConsoleLogger, LEVEL_PRIORITY, redactMeta(), SENSITIVE_KEYS

### Community 41 - "StorageRepositories"
Cohesion: 0.14
Nodes (10): AgentRuntimeDependencies, BackgroundIndexingQueueOptions, DocumentIngestionService, DocumentIngestionServiceOptions, DocumentLoader, NoopLogger, Logger, StorageRepositories (+2 more)

### Community 42 - "domain/src/index.ts"
Cohesion: 0.27
Nodes (6): base, guard, normalize(), STOP_WORDS, terms(), DomainGuardInput

### Community 43 - "NotFoundError"
Cohesion: 0.22
Nodes (4): BackgroundIndexingQueue, detectDocumentFormat(), NotFoundError, ValidationError

### Community 44 - "ports.ts"
Cohesion: 0.16
Nodes (12): BuildContextParams, DomainGuardResult, ChatMessage, AgentRunStep, AgentRunStepType, CreateAgentInput, CreateKnowledgeBaseInput, DomainClassification (+4 more)

### Community 45 - "compilerOptions"
Cohesion: 0.20
Nodes (9): compilerOptions, jsx, lib, module, moduleResolution, noEmit, extends, include (+1 more)

### Community 46 - "validation/package.json"
Cohesion: 0.17
Nodes (12): dependencies, @lka/shared@workspace:*, exports, @lka/shared, main, name, scripts, build (+4 more)

### Community 47 - "knowledge.test.ts"
Cohesion: 0.16
Nodes (8): createSampleDocxBuffer(), createUncompressedZip(), DeterministicTestEmbeddingProvider, SqliteDatabaseOptions, ALL_MIGRATIONS, Migration, MIGRATION_0001_INITIAL, rootDir

### Community 48 - "TokenCounter"
Cohesion: 0.20
Nodes (10): ChunkingEngine, GeneratedChunk, TextUnit, IngestBufferInput, RebuildVectorsResult, ParsedDocument, detectTextLanguage(), TokenCounter (+2 more)

### Community 49 - "server/tsconfig.json"
Cohesion: 0.25
Nodes (7): compilerOptions, outDir, rootDir, exclude, extends, include, ../../tsconfig.base.json

### Community 52 - "validation/tsconfig.json"
Cohesion: 0.25
Nodes (7): compilerOptions, outDir, rootDir, exclude, extends, include, ../../tsconfig.base.json

### Community 54 - "shared/src/index.ts"
Cohesion: 0.13
Nodes (5): ToolDefinition, ToolRegistryPort, registerReadTools(), ToolRegistry, vitest

### Community 56 - "tools/package.json"
Cohesion: 0.15
Nodes (14): dependencies, @lka/shared@workspace:*, zod@^3.24.2, exports, @lka/shared, zod, main, name (+6 more)

### Community 58 - "memory/package.json"
Cohesion: 0.17
Nodes (12): dependencies, @lka/shared@workspace:*, exports, @lka/shared, main, name, scripts, build (+4 more)

### Community 60 - "repositories.ts"
Cohesion: 0.09
Nodes (14): SettingsRepository, CreateAgentSchema, CreateKnowledgeBaseSchema, DocumentFormatSchema, LanguageCodeSchema, OperatingModeSchema, UpdateAgentSchema, UpdateKnowledgeBaseSchema (+6 more)

### Community 62 - "memory/tsconfig.json"
Cohesion: 0.25
Nodes (7): compilerOptions, outDir, rootDir, exclude, extends, include, ../../tsconfig.base.json

### Community 63 - "tools/tsconfig.json"
Cohesion: 0.25
Nodes (7): compilerOptions, outDir, rootDir, exclude, extends, include, ../../tsconfig.base.json

## Knowledge Gaps
- **23 isolated node(s):** `../../tsconfig.base.json`, `../../tsconfig.base.json`, `../../tsconfig.base.json`, `../../tsconfig.base.json`, `../../tsconfig.base.json` (+18 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 417 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `vitest` connect `shared/src/index.ts` to `agent-runtime.ts`, `ValidationError`, `main.tsx`, `Root Workspace Tooling`, `LocalKnowledgeRuntime`, `normalizeTextNfc`, `StorageRepositories`, `domain/src/index.ts`, `knowledge.test.ts`, `sdk/src/index.ts`, `ExecutionCancelledError`?**
  _High betweenness centrality (0.061) - this node is a cross-community bridge._
- **What connects `../../tsconfig.base.json`, `../../tsconfig.base.json`, `../../tsconfig.base.json` to the rest of the system?**
  _23 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `loaders.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.05870020964360587 - nodes in this community are weakly interconnected._
- **Why does `ValidationError` connect `NotFoundError` to `loaders.ts`, `agent-runtime.ts`, `ValidationError`, `LocalKnowledgeRuntime`, `normalizeTextNfc`, `SqliteConversationRepository`, `KnowledgeBase`, `Agent Configuration Repository`, `knowledge.test.ts`, `TokenCounter`, `vector-repository.ts`, `shared/src/index.ts`, `IndexingJob`, `ExecutionCancelledError`, `repositories.ts`?**
  _High betweenness centrality (0.033) - this node is a cross-community bridge._
- **Should `agent-runtime.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.05693693693693694 - nodes in this community are weakly interconnected._
- **Why does `better-sqlite3` connect `vector-repository.ts` to `IndexingJob`, `repositories.ts`, `knowledge.test.ts`?**
  _High betweenness centrality (0.025) - this node is a cross-community bridge._
- **Should `ValidationError` be split into smaller, more focused modules?**
  _Cohesion score 0.05754475703324808 - nodes in this community are weakly interconnected._