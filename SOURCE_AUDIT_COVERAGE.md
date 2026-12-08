# Source audit coverage — 2026-12-08

## Current review scope

Targeted manual review now covers every production file in the inventory below (87 files). This closes the earlier static-only review backlog. It is a review of controls and failure paths, not a claim of exhaustive line-by-line correctness or absence of vulnerabilities. Third-party dependency source and real model accuracy are outside this source audit.

Reproduce the inventory with `node scripts/audit-source.mjs`. Committed evidence: [audit/source-review.json](audit/source-review.json), including LF-normalized SHA256, line counts and explicit-any AST counts (zero). Previous undeclared-import and secret scan results in the historical report are historical; the new inventory does not repeat those checks. Package scanning and compilation remain separate gates.

## Review focus and results

- Core, citations, validation, tools and memory: source identity, bounded context, permissions, cancellation, stream lifetime and conversation ownership; existing regressions cover these controls.
- Storage and ingestion: scoped reads/writes, transactions, migration locking, archive/path bounds and replacement failures. Added FTS document/chunk ownership matching, including a deliberately inconsistent historical database regression.
- Retrieval and CLI: bounded numeric options and cache ownership. Cached hits/misses now return independent copies; invalid counts and CLI numeric prefixes are rejected.
- Shared contracts and logger: schema/default behavior, exports, model compatibility, token estimation, nested metadata redaction and circular-reference handling. Redaction is key-based; callers must not place secrets in log messages or arbitrary unrecognized fields.
- Server: loopback/origin/token gates, SSE completion, upload bounds and graceful shutdown. Integration test pauses a real SQLite indexing job, closes HTTP, drains indexing and reopens persisted data.
- Web: API stream parsing, rendering, locale/navigation, model settings, import and image state. Conversation selection aborts stale requests; search results retain their originating KB. Source review/build and existing component tests were used; no new interactive browser QA is claimed.
- Providers and SDK: local endpoints, body timeout, cancellation, native lifecycle, image output paths and composition. Custom adapters remain trusted code.
- Examples and scripts: public imports, cleanup, benchmark claims, package closure/checksums/exports and independent consumer installation.

## Documented limitations

- Vector rebuild is incremental, not an atomic swap. Cancellation/provider failure may leave a partial vector index; original documents remain and keyword search is available. Retry rebuild after fixing the provider. Reindex failures can require retry before a document returns to Ready.
- Forced process termination is not graceful shutdown. A persisted Running job has no automatic lease recovery. Confirm no worker is running before scheduling replacement work; do not run competing writers against the same data directory.
- Storage ancestors are trusted. Existing symlinks are rejected, but concurrent malicious path replacement is not race-free.
- Parsing complex PDF/HTML is not process-isolated. Size/ZIP limits do not guarantee bounded CPU for every hostile file.
- Model-generated explanations remain unverified; citation integrity does not prove semantic correctness. No new real Ollama/ComfyUI or low-memory hardware benchmark is claimed.

## Per-file status

| Source file | Lines | Review evidence |
| --- | ---: | --- |
| `apps/server/src/app.ts` | 645 | Targeted manual + AST inventory |
| `apps/server/src/main.ts` | 69 | Targeted manual + AST inventory |
| `apps/server/src/shutdown.ts` | 17 | Targeted manual + AST inventory |
| `apps/server/src/startup.ts` | 42 | Targeted manual + AST inventory |
| `apps/web/src/ai-config.tsx` | 107 | Targeted manual + AST inventory |
| `apps/web/src/api.ts` | 135 | Targeted manual + AST inventory |
| `apps/web/src/button.tsx` | 23 | Targeted manual + AST inventory |
| `apps/web/src/document-inspection.tsx` | 69 | Targeted manual + AST inventory |
| `apps/web/src/image-studio.tsx` | 486 | Targeted manual + AST inventory |
| `apps/web/src/main.tsx` | 2161 | Targeted manual + AST inventory |
| `apps/web/src/markdown.tsx` | 9 | Targeted manual + AST inventory |
| `apps/web/src/navigation.ts` | 7 | Targeted manual + AST inventory |
| `apps/web/vite.config.ts` | 13 | Targeted manual + AST inventory |
| `examples/custom-tool.ts` | 34 | Targeted manual + AST inventory |
| `examples/domain-pack.ts` | 23 | Targeted manual + AST inventory |
| `examples/standalone.ts` | 38 | Targeted manual + AST inventory |
| `packages/citations/src/index.ts` | 154 | Targeted manual + AST inventory |
| `packages/citations/src/source-context.ts` | 15 | Targeted manual + AST inventory |
| `packages/cli/src/bin.ts` | 6 | Targeted manual + AST inventory |
| `packages/cli/src/cli-app.ts` | 561 | Targeted manual + AST inventory |
| `packages/cli/src/index.ts` | 2 | Targeted manual + AST inventory |
| `packages/core/src/abortable.ts` | 31 | Targeted manual + AST inventory |
| `packages/core/src/agent-runtime.ts` | 853 | Targeted manual + AST inventory |
| `packages/core/src/context-builder.ts` | 164 | Targeted manual + AST inventory |
| `packages/core/src/event-manager.ts` | 23 | Targeted manual + AST inventory |
| `packages/core/src/expanded-search.ts` | 8 | Targeted manual + AST inventory |
| `packages/core/src/index.ts` | 5 | Targeted manual + AST inventory |
| `packages/core/src/lifecycle.ts` | 77 | Targeted manual + AST inventory |
| `packages/domain/src/domain-pack.ts` | 248 | Targeted manual + AST inventory |
| `packages/domain/src/index.ts` | 114 | Targeted manual + AST inventory |
| `packages/domain/src/pack-directory.ts` | 41 | Targeted manual + AST inventory |
| `packages/domain/src/question-interpreter.ts` | 76 | Targeted manual + AST inventory |
| `packages/knowledge/src/chunker.ts` | 206 | Targeted manual + AST inventory |
| `packages/knowledge/src/document-quality.ts` | 35 | Targeted manual + AST inventory |
| `packages/knowledge/src/docx-bounds.ts` | 63 | Targeted manual + AST inventory |
| `packages/knowledge/src/index.ts` | 7 | Targeted manual + AST inventory |
| `packages/knowledge/src/indexing-queue.ts` | 137 | Targeted manual + AST inventory |
| `packages/knowledge/src/ingestion-service.ts` | 415 | Targeted manual + AST inventory |
| `packages/knowledge/src/loaders.ts` | 506 | Targeted manual + AST inventory |
| `packages/knowledge/src/normalizer.ts` | 23 | Targeted manual + AST inventory |
| `packages/memory/src/index.ts` | 87 | Targeted manual + AST inventory |
| `packages/providers/src/comfyui-provider.ts` | 253 | Targeted manual + AST inventory |
| `packages/providers/src/index.ts` | 5 | Targeted manual + AST inventory |
| `packages/providers/src/ollama-embedding-provider.ts` | 216 | Targeted manual + AST inventory |
| `packages/providers/src/ollama-provider.ts` | 459 | Targeted manual + AST inventory |
| `packages/providers/src/thinking-filter.ts` | 96 | Targeted manual + AST inventory |
| `packages/retrieval/src/hybrid-retriever.ts` | 301 | Targeted manual + AST inventory |
| `packages/retrieval/src/index.ts` | 6 | Targeted manual + AST inventory |
| `packages/retrieval/src/input-validation.ts` | 15 | Targeted manual + AST inventory |
| `packages/retrieval/src/keyword-retriever.ts` | 206 | Targeted manual + AST inventory |
| `packages/retrieval/src/query-rewriter.ts` | 33 | Targeted manual + AST inventory |
| `packages/retrieval/src/reranker.ts` | 89 | Targeted manual + AST inventory |
| `packages/retrieval/src/semantic-retriever.ts` | 117 | Targeted manual + AST inventory |
| `packages/sdk/src/domain-packs.ts` | 141 | Targeted manual + AST inventory |
| `packages/sdk/src/image-generation.ts` | 201 | Targeted manual + AST inventory |
| `packages/sdk/src/index.ts` | 420 | Targeted manual + AST inventory |
| `packages/shared/src/agent-services.ts` | 32 | Targeted manual + AST inventory |
| `packages/shared/src/document-inspection.ts` | 25 | Targeted manual + AST inventory |
| `packages/shared/src/domain-pack.ts` | 72 | Targeted manual + AST inventory |
| `packages/shared/src/domain.ts` | 22 | Targeted manual + AST inventory |
| `packages/shared/src/errors.ts` | 139 | Targeted manual + AST inventory |
| `packages/shared/src/evidence.ts` | 30 | Targeted manual + AST inventory |
| `packages/shared/src/image-generation.ts` | 62 | Targeted manual + AST inventory |
| `packages/shared/src/index.ts` | 15 | Targeted manual + AST inventory |
| `packages/shared/src/logger.ts` | 94 | Targeted manual + AST inventory |
| `packages/shared/src/ports.ts` | 316 | Targeted manual + AST inventory |
| `packages/shared/src/response-effort.ts` | 9 | Targeted manual + AST inventory |
| `packages/shared/src/schemas.ts` | 99 | Targeted manual + AST inventory |
| `packages/shared/src/security.ts` | 79 | Targeted manual + AST inventory |
| `packages/shared/src/token-counter.ts` | 80 | Targeted manual + AST inventory |
| `packages/shared/src/types.ts` | 346 | Targeted manual + AST inventory |
| `packages/storage/src/database.ts` | 110 | Targeted manual + AST inventory |
| `packages/storage/src/document-fingerprint.ts` | 8 | Targeted manual + AST inventory |
| `packages/storage/src/domain-pack-repository.ts` | 85 | Targeted manual + AST inventory |
| `packages/storage/src/file-storage.ts` | 75 | Targeted manual + AST inventory |
| `packages/storage/src/index.ts` | 7 | Targeted manual + AST inventory |
| `packages/storage/src/indexing-job-repository.ts` | 155 | Targeted manual + AST inventory |
| `packages/storage/src/migrations/0001_initial.ts` | 257 | Targeted manual + AST inventory |
| `packages/storage/src/repositories.ts` | 1112 | Targeted manual + AST inventory |
| `packages/storage/src/vector-repository.ts` | 326 | Targeted manual + AST inventory |
| `packages/tools/src/index.ts` | 163 | Targeted manual + AST inventory |
| `packages/validation/src/index.ts` | 104 | Targeted manual + AST inventory |
| `scripts/audit-source.mjs` | 23 | Targeted manual + AST inventory |
| `scripts/benchmark.ts` | 176 | Targeted manual + AST inventory |
| `scripts/evaluate-accuracy.ts` | 61 | Targeted manual + AST inventory |
| `scripts/pack-release.mjs` | 131 | Targeted manual + AST inventory |
| `scripts/smoke-release.mjs` | 70 | Targeted manual + AST inventory |
