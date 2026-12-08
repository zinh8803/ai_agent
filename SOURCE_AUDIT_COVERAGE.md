# Source audit coverage — 2026-12-08

This inventory separates automated whole-tree checks from targeted manual review. It is not a claim that every line has been manually audited. The original full-source task remains open wherever the table says static only.

The AST scan covers83 production TypeScript/TSX/MJS files (14,417 lines at scan time) under packages, apps, scripts and examples, excluding tests, declarations, generated builds and docs tooling configuration. It found0 explicit `any` keywords,0 undeclared external imports, and0 matches for the tested private-key/npm/GitHub-token patterns. A separate bounded scan covered263 tracked UTF-8 files with0 pattern matches. Assertions and non-null assertions are counted in the JSON evidence; these counts do not establish runtime validation.

Evidence: `/workspace/audit-evidence/source-review.json` (per-file SHA256/imports/assertion counts), `audit-source.mjs` (scan implementation), `tracked-secret-scan.json`. Files edited after the scan require refreshed hashes. Typechecking, ESLint and tests provide additional coverage, not proof of correctness.

## Manual review focus

- Runtime: scoped conversations, evidence provenance, provider timeout/cancellation, semaphore release, listener and callback cleanup. Stalled custom stream fix has regression evidence; arbitrary adapters remain trusted code.
- Storage/ingestion: transaction boundaries, stale migrations, native handle cleanup, cross-KB joins, incremental replacement, path validation. Interrupted-job recovery and full rebuild atomicity remain follow-up concerns.
- Server: Host/Origin/token gates, bounded body parsing, SSE ordering/cancellation, scoped document routes, restore semantics. Single-owner authorization applies; backups/data-directory ancestors are trusted. Graceful shutdown with background jobs still needs a dedicated integration check.
- CLI/tools: schema-backed agent/KB writes, FTS token quoting, tool permission/timeouts, SIGINT cleanup, pack path/size rules. CLI top-k parsing currently accepts numeric prefixes; direct SDK numeric-option and cache-mutation edge cases need further review.
- Packages: metadata, exports, declarations, dependency DAG, actual tarball contents, consumer import/CLI/Lite/citations and native load. Install hooks and final consumer resolution are reviewed separately.

## Per-file status

“Targeted manual” means the relevant controls above were inspected; it does not imply all possible defects are excluded. “Static only” requires further manual review for the requested full audit.

| Source file | Lines | Review evidence |
| --- | ---: | --- |
| `apps/server/src/app.ts` | 645 | Targeted manual + static |
| `apps/server/src/main.ts` | 65 | Targeted manual + static |
| `apps/server/src/startup.ts` | 42 | Targeted manual + static |
| `apps/web/src/ai-config.tsx` | 107 | Static only |
| `apps/web/src/api.ts` | 135 | Static only |
| `apps/web/src/button.tsx` | 23 | Static only |
| `apps/web/src/document-inspection.tsx` | 69 | Static only |
| `apps/web/src/image-studio.tsx` | 486 | Static only |
| `apps/web/src/main.tsx` | 2144 | Static only |
| `apps/web/src/markdown.tsx` | 9 | Static only |
| `apps/web/src/navigation.ts` | 7 | Static only |
| `apps/web/vite.config.ts` | 13 | Static only |
| `examples/custom-tool.ts` | 34 | Static only |
| `examples/domain-pack.ts` | 23 | Static only |
| `examples/standalone.ts` | 38 | Static only |
| `packages/citations/src/index.ts` | 154 | Targeted manual + static |
| `packages/citations/src/source-context.ts` | 15 | Targeted manual + static |
| `packages/cli/src/bin.ts` | 6 | Static only |
| `packages/cli/src/cli-app.ts` | 557 | Targeted manual + static |
| `packages/cli/src/index.ts` | 2 | Static only |
| `packages/core/src/abortable.ts` | 31 | Targeted manual + static |
| `packages/core/src/agent-runtime.ts` | 853 | Targeted manual + static |
| `packages/core/src/context-builder.ts` | 164 | Static only |
| `packages/core/src/event-manager.ts` | 23 | Targeted manual + static |
| `packages/core/src/expanded-search.ts` | 8 | Static only |
| `packages/core/src/index.ts` | 5 | Static only |
| `packages/core/src/lifecycle.ts` | 77 | Targeted manual + static |
| `packages/domain/src/domain-pack.ts` | 248 | Targeted manual + static |
| `packages/domain/src/index.ts` | 114 | Static only |
| `packages/domain/src/pack-directory.ts` | 41 | Targeted manual + static |
| `packages/domain/src/question-interpreter.ts` | 76 | Static only |
| `packages/knowledge/src/chunker.ts` | 206 | Static only |
| `packages/knowledge/src/document-quality.ts` | 35 | Static only |
| `packages/knowledge/src/index.ts` | 7 | Static only |
| `packages/knowledge/src/indexing-queue.ts` | 137 | Targeted manual + static |
| `packages/knowledge/src/ingestion-service.ts` | 415 | Targeted manual + static |
| `packages/knowledge/src/loaders.ts` | 504 | Static only |
| `packages/knowledge/src/normalizer.ts` | 23 | Static only |
| `packages/memory/src/index.ts` | 87 | Targeted manual + static |
| `packages/providers/src/comfyui-provider.ts` | 253 | Targeted manual + static |
| `packages/providers/src/index.ts` | 5 | Static only |
| `packages/providers/src/ollama-embedding-provider.ts` | 216 | Targeted manual + static |
| `packages/providers/src/ollama-provider.ts` | 459 | Targeted manual + static |
| `packages/providers/src/thinking-filter.ts` | 96 | Static only |
| `packages/retrieval/src/hybrid-retriever.ts` | 299 | Targeted manual + static |
| `packages/retrieval/src/index.ts` | 6 | Static only |
| `packages/retrieval/src/keyword-retriever.ts` | 203 | Targeted manual + static |
| `packages/retrieval/src/query-rewriter.ts` | 33 | Static only |
| `packages/retrieval/src/reranker.ts` | 89 | Static only |
| `packages/retrieval/src/semantic-retriever.ts` | 115 | Targeted manual + static |
| `packages/sdk/src/domain-packs.ts` | 141 | Targeted manual + static |
| `packages/sdk/src/image-generation.ts` | 201 | Targeted manual + static |
| `packages/sdk/src/index.ts` | 420 | Targeted manual + static |
| `packages/shared/src/agent-services.ts` | 32 | Static only |
| `packages/shared/src/document-inspection.ts` | 25 | Static only |
| `packages/shared/src/domain-pack.ts` | 72 | Targeted manual + static |
| `packages/shared/src/domain.ts` | 22 | Static only |
| `packages/shared/src/errors.ts` | 139 | Static only |
| `packages/shared/src/evidence.ts` | 30 | Static only |
| `packages/shared/src/image-generation.ts` | 62 | Targeted manual + static |
| `packages/shared/src/index.ts` | 15 | Static only |
| `packages/shared/src/logger.ts` | 87 | Static only |
| `packages/shared/src/ports.ts` | 316 | Static only |
| `packages/shared/src/response-effort.ts` | 9 | Static only |
| `packages/shared/src/schemas.ts` | 99 | Targeted manual + static |
| `packages/shared/src/security.ts` | 79 | Targeted manual + static |
| `packages/shared/src/token-counter.ts` | 80 | Targeted manual + static |
| `packages/shared/src/types.ts` | 346 | Static only |
| `packages/storage/src/database.ts` | 110 | Targeted manual + static |
| `packages/storage/src/document-fingerprint.ts` | 8 | Static only |
| `packages/storage/src/domain-pack-repository.ts` | 85 | Static only |
| `packages/storage/src/file-storage.ts` | 75 | Targeted manual + static |
| `packages/storage/src/index.ts` | 7 | Static only |
| `packages/storage/src/indexing-job-repository.ts` | 155 | Targeted manual + static |
| `packages/storage/src/migrations/0001_initial.ts` | 257 | Static only |
| `packages/storage/src/repositories.ts` | 1112 | Static only |
| `packages/storage/src/vector-repository.ts` | 326 | Targeted manual + static |
| `packages/tools/src/index.ts` | 163 | Targeted manual + static |
| `packages/validation/src/index.ts` | 104 | Targeted manual + static |
| `scripts/benchmark.ts` | 176 | Static only |
| `scripts/evaluate-accuracy.ts` | 61 | Static only |
| `scripts/pack-release.mjs` | 126 | Targeted manual + static |
| `scripts/smoke-release.mjs` | 70 | Targeted manual + static |
