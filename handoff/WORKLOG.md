# WORKLOG — Nhật ký thực thi chi tiết

Mỗi lần hoàn thành một hạng mục, ghi nối tiếp vào cuối file này để các Agent sau nắm rõ lịch sử thay đổi.

---

### [2026-12-03] Khởi tạo kế hoạch & hệ thống Handoff
- **Thực hiện:**
  - Đọc toàn bộ `feature.md` (1096 dòng, 31 mục).
  - Kiểm tra môi trường: Windows, Node `v22.22.3`, pnpm `11.5.1`, git `2.54.0`.
  - Tạo `ARCHITECTURE.md`, `IMPLEMENTATION_PLAN.md`, `TASKS.md`.
  - Tạo thư mục `handoff/` (`README.md`, `CURRENT_STATE.md`, `DECISIONS.md`, `WORKLOG.md`) cùng `AGENTS.md` và `CLAUDE.md` ở gốc dự án để hỗ trợ bàn giao xuyên suốt giữa các agent (Antigravity, Claude Code, Codex).
- **Bước tiếp theo:** Khởi tạo cấu trúc Monorepo Phase 1 và cài đặt dependencies.

### [2026-12-03] Hoàn thành Task 1.1 — Monorepo & Tooling
- **Thực hiện:**
  - Tạo `pnpm-workspace.yaml` (dùng `allowBuilds` của pnpm 11 cho `better-sqlite3` & `esbuild`), `package.json` gốc, `tsconfig.base.json`, `eslint.config.js`, `.prettierrc.json`, `vitest.config.ts`, `.gitignore`, `.env.example`, `LICENSE`.
  - Tạo `package.json` + `tsconfig.json` cho 9 packages Phase 1 (`shared`, `storage`, `providers`, `knowledge`, `retrieval`, `citations`, `core`, `sdk`, `cli`).
  - Chạy `pnpm install` thành công (`better-sqlite3@11.10.0` prebuild hoàn tất trên Windows Node 22).
- **Bước tiếp theo:** Triển khai `@lka/shared` (`packages/shared`).

### [2026-12-03] Hoàn thành Task 1.2 — `@lka/shared`
- **Files đã tạo:** `packages/shared/src/{types.ts,ports.ts,errors.ts,schemas.ts,token-counter.ts,security.ts,logger.ts,index.ts,shared.test.ts}`.
- **Kiểm thử:** `pnpm --filter @lka/shared build` (pass) & `vitest run packages/shared/src/shared.test.ts` (5/5 tests pass).
- **Bước tiếp theo:** Triển khai `@lka/storage` (SQLite, migrations 14 bảng, FTS5, repositories, file storage).

### [2026-12-03] Hoàn thành Task 1.3 — `@lka/storage`
- **Files đã tạo:** `packages/storage/src/{migrations/0001_initial.ts,repositories.ts,database.ts,file-storage.ts,index.ts,storage.test.ts}`.
- **Kiểm thử:** `pnpm --filter @lka/storage build` (pass) & `vitest run packages/storage/src/storage.test.ts` (4/4 integration tests pass: KB isolation, FTS5 BM25, cascade delete, backup, path traversal guard).
- **Bước tiếp theo:** Triển khai `@lka/providers` (`OllamaChatProvider`, Qwen3 thinking filter, streaming, cancellation).

### [2026-12-03] Hoàn thành Task 1.4 — `@lka/providers`
- **Files đã tạo:** `packages/providers/src/{thinking-filter.ts,ollama-provider.ts,index.ts,providers.test.ts}`.
- **Kiểm thử:** `pnpm --filter @lka/providers build` (pass) & `vitest run packages/providers/src/providers.test.ts` (5/5 tests pass: streaming `<think>` filter, offline guidance, consent guard on pull, 404 model error, AbortSignal cancellation).
- **Bước tiếp theo:** Triển khai `@lka/knowledge` (TXT/MD loaders, normalizer, chunker, ingestion service).

### [2026-12-04] Hoàn thành Task 1.5 — `@lka/knowledge`
- **Files đã tạo:** `packages/knowledge/src/{normalizer.ts,loaders.ts,chunker.ts,ingestion-service.ts,index.ts,knowledge.test.ts}`.
- **Kiểm thử:** `pnpm --filter @lka/knowledge build` (pass) & `vitest run packages/knowledge/src/knowledge.test.ts` (3/3 tests pass: Markdown heading breadcrumbs, chunking overlap/bounds, 11-step ingestion + SHA-256 dedup + delete).
- **Bước tiếp theo:** Triển khai `@lka/retrieval` (FTS5 BM25 + query cache) và `@lka/citations` (DB-verified citations).

### [2026-12-04] Hoàn thành Task 1.6 (`@lka/retrieval`) & Task 1.7 (`@lka/citations`)
- **Files đã tạo:**
  - `packages/retrieval/src/{index.ts,retrieval.test.ts}`
  - `packages/citations/src/{index.ts,citations.test.ts}`
- **Kiểm thử:** Cả hai package build sạch (`tsc`) & pass 3/3 tests (FTS5 query sanitizer, BM25 ranking + index_version cache invalidation, SQLite citation verification + stripping hallucinated citations).
- **Bước tiếp theo:** Triển khai `@lka/core` (`EventManager`, `ExecutionLifecycle`, `ContextBuilder`, `AgentRuntime`).

### [2026-12-04] Hoàn thành Task 1.8 — `@lka/core`
- **Files đã tạo:** `packages/core/src/{event-manager.ts,lifecycle.ts,context-builder.ts,agent-runtime.ts,index.ts,core.test.ts}`.
- **Kiểm thử:** `pnpm --filter @lka/core build` (pass, không phụ thuộc package hạ tầng) & `vitest run packages/core/src/core.test.ts` (3/3 tests pass: Standard RAG + anti-injection + citation verification, Lite Mode offline + insufficient knowledge, AbortSignal cancellation).
- **Bước tiếp theo:** Triển khai `@lka/sdk`, `@lka/cli`, E2E tests, `README.md` và chạy Phase 1 Gate.

### [2026-12-04] Hoàn thành Task 1.9, 1.10 & Cổng nghiệm thu Phase 1 (`pnpm verify`)
- **Files đã tạo/cập nhật:**
  - `packages/sdk/src/index.ts` (`LocalKnowledgeRuntime` & `createLocalKnowledgeRuntime`)
  - `packages/cli/src/{cli-app.ts,index.ts,bin.ts}` (`lka status | kb | doc | agent | ask`)
  - `tests/e2e/phase1-cli.test.ts` (E2E lifecycle test)
  - `README.md`, `package.json` (`pnpm verify`), `eslint.config.js`
- **Kiểm thử tổng thể (`pnpm verify`):**
  - `pnpm lint`: 0 errors, 0 warnings.
  - `pnpm typecheck`: 9/9 packages pass.
  - `pnpm test`: 8 test files, **24/24 tests pass**.
  - `pnpm build`: 9/9 packages build sạch ra `dist/`.
  - `pnpm lka status`: Chạy thực tế binary CLI thành công.
- **Trạng thái kết thúc phiên:** **Phase 1 — Core MVP ĐÃ HOÀN TẤT 100%**. Sẵn sàng bắt đầu **Phase 2 — Knowledge Engine**.

### [2026-12-04] Chạy `/graphify` & Hoàn thành `OllamaEmbeddingProvider` + `sqlite-vec` Storage (Phase 2.1–2.2)
- **`/graphify`:** Tạo hoàn chỉnh `graphify-out/{graph.json,graph.html,GRAPH_REPORT.md,manifest.json,cost.json}` (778 nodes, 1,608 edges, 38 communities, 0 import cycles).
- **`@lka/providers`:** Thêm `OllamaEmbeddingProvider` (batching + LRU cache + `AbortSignal`), 6/6 tests pass.
- **`@lka/storage`:** Tích hợp `sqlite-vec` native SIMD extension + JS cosine fallback (`SqliteVectorRepository`), kiểm tra `VectorModelMismatchError` chống trộn vector khác model, thêm `SqliteIndexingJobRepository`, 6/6 tests pass.
- **Bước tiếp theo:** Triển khai `SemanticRetriever`, `HybridRetriever` (RRF) & `Reranker` trong `@lka/retrieval`.

### [2026-12-04] Hoàn thành `@lka/retrieval` Phase 2 (Semantic, Hybrid RRF, Reranker)
- **Files đã tạo/cập nhật:** `packages/retrieval/src/{keyword-retriever.ts,semantic-retriever.ts,hybrid-retriever.ts,reranker.ts,index.ts,retrieval.test.ts}`.
- **Kiểm thử:** `pnpm --filter @lka/retrieval build` & `vitest run packages/retrieval/src/retrieval.test.ts` (3/3 tests pass: FTS5 sanitizer, BM25 + cache invalidation, Semantic synonym search + Hybrid RRF + Reranker).
- **Bước tiếp theo:** Mở rộng `@lka/knowledge` (PDF, DOCX, JSON, CSV, HTML loaders + Incremental Indexing + `BackgroundIndexingQueue`).

### [2026-12-04] Hoàn thành `@lka/knowledge`, `@lka/sdk`, `@lka/cli`, E2E Phase 2, `pnpm verify` & `graphify update .`
- **Files đã tạo/cập nhật:**
  - `packages/knowledge/src/{loaders.ts,ingestion-service.ts,indexing-queue.ts,index.ts,knowledge.test.ts}` (PDF kèm `page_number`, DOCX, HTML strip `<script>`, JSON, CSV, incremental indexing, rebuild vectors, `BackgroundIndexingQueue`)
  - `packages/core/src/agent-runtime.ts`, `packages/sdk/src/index.ts`, `packages/cli/src/cli-app.ts`
  - `tests/e2e/phase2-knowledge-engine.test.ts`, `README.md`
- **Kiểm thử tổng thể (`pnpm verify`):**
  - `pnpm build`: 9/9 packages pass.
  - `pnpm lint`: 0 errors, 0 warnings.
  - `pnpm typecheck`: 9/9 packages pass.
  - `pnpm test`: 9 test files, **30/30 tests pass**.
- **`graphify update .`:** Cập nhật đồ thị tri thức lên **915 nodes, 2,074 edges, 42 communities** (0 import cycles).
- **Trạng thái kết thúc phiên:** **Phase 2 — Knowledge Engine ĐÃ HOÀN TẤT 100%**. Sẵn sàng bắt đầu **Phase 3 — Agent Intelligence**.

### [2026-12-04] Phase 3 — Domain Guard và tích hợp runtime
- Đọc AGENTS.md và handoff/đặc tả; baseline `pnpm verify` pass 30/30 tests.
- Thêm `@lka/domain`, shared contracts, Vitest alias, workspace lockfile và SDK composition wiring. Core dùng port, không thêm dependency implementation.
- Phân loại 5 trạng thái, phản hồi VI/EN, Strict Mode không bị allowGeneralKnowledge ghi đè; greetings/clarification không gọi retrieval/model; lưu phân loại dưới dạng run steps.
- 14 unit tests Domain Guard + 1 integration test Core mới. Phát hiện và sửa hồi quy semantic cross-language trong E2E Phase 2; không dùng lexical overlap để loại semantic/hybrid hits.
- Giới hạn: phân loại offline dùng lexical heuristic; chưa xác minh claims hay đánh giá semantic intent. DomainGuardPort có thể thay thế qua SDK config.
- Kiểm thử cuối: `pnpm verify` pass build, lint, typecheck và **10 suites / 45 tests**.
- `graphify update .`: **955 nodes, 2,153 edges, 40 communities, không có import cycles**. Không gọi LLM/cloud.
- Bước tiếp theo: Query Rewrite, bounded retrieval loop và EvidenceValidator; Phase 3 chưa hoàn tất.


### [2026-12-04] Phase 3 — Query Rewrite, retrieval loop, EvidenceValidator
- Thêm shared ports, KeywordQueryRewriter offline, package @lka/validation và SDK wiring; Core vẫn chỉ phụ thuộc shared.
- Agent Mode retry tối đa 3 lần, chống lặp truy vấn, gộp/dedup evidence, KB isolation, lưu số lần thực và evaluate steps.
- Abortable waiting cho retrieval/rewrite; kiểm thử adapter không hợp tác và cancellation giữa retry.
- Validator đối chiếu DB, nguồn bị xóa/sửa/khác KB, mâu thuẫn số liệu cùng mẫu, citations và trích đoạn trực tiếp theo từng câu. Không tuyên bố xác minh ngữ nghĩa đầy đủ.
- Buffer Agent output đến khi validation hoàn tất; fallback không phát nội dung chưa xác minh. Bỏ tự gắn [1] khi thiếu citation; chỉ xác minh nguồn được đưa vào prompt.
- pnpm verify pass: build/lint/typecheck và 12 suites / 50 tests. E2E Phase 1/2 vẫn pass.
- graphify update .: 1,002 nodes / 2,265 edges / 56 communities, không có import cycles.
- Bước tiếp theo: ToolRegistry + 5 read-only tools, ConversationMemory, hoàn thiện Agent Mode và AI Evaluation Harness. Phase 3 Gate chưa hoàn tất.


### [2026-12-04] Phase 3 — Tools, Memory, integration và evaluation gate
- Thêm @lka/tools: registry generic strict schemas, read permission, timeout/cancellation, 5 scoped read tools; tests permission, invalid input/output, timeout và cross-KB.
- Thêm @lka/memory: bounded token window, extractive summary của recent history, JSON/Markdown export, rename/delete/ownership. SDK regenerate giữ các phiên bản assistant cũ, không lặp user message.
- Core tích hợp memory và explicit tool plan (cap 5), mặc định search_knowledge khi enabled; source IDs luôn xác minh lại qua scoped DB. Chưa triển khai native model-selected function calling.
- Sửa message timestamp ties bằng rowid để thứ tự hội thoại/regenerate ổn định.
- Evaluation fixture VI/EN + report.json: Recall@5, citation correctness, answer correctness, OOD rejection, insufficient handling, latency và process peak RSS. Không phải đánh giá model thực tế.
- pnpm verify PASS: 15 suites / 54 tests, lint/typecheck/build sạch. Rerun evaluation sau cải thiện metric answer equality cũng pass.
- graphify update .: 1,084 nodes / 2,458 edges / 66 communities.
- Phase 3 gate hoàn tất; Phase 4 và Phase 5 vẫn chưa triển khai.


### [2026-12-04] Phase 4 — API và Playground, trước gate cuối
- Tạo apps/server và apps/web, nối SDK hiện có; bổ sung scripts dev/start, dependencies và Vitest.
- Hono CRUD + SSE + OpenAPI, settings, model management, scoped documents/jobs/search, conversation export/regenerate, runtime inspector, database backup/restore staging.
- Host/Origin/CORS, bearer token cho LAN, body limit 50 MiB, upload filename guard, abort SSE khi disconnect.
- React/Tailwind với shadcn-style Button, 7 màn hình, VI/EN, themes, mobile; Markdown sanitize/highlight/lazy chunk.
- Browser QA hoàn tất các màn hình và luồng upload -> Lite chat -> citation; sửa effect cleanup gây trắng trang khi chat.
- Gate trung gian pass 58 tests; targeted tests mới pass 6/6, gồm thực thi restore snapshot và giữ database trước restore.
- Đang hoàn tất regression checks, tài liệu vận hành và gate cuối. Domain Pack mutations trả 501 có chủ đích đến Phase 5.


### [2026-12-04] Hoàn tất Phase 4 — gate và bàn giao
- Sửa startup resolve dataDir từ repo root, thống nhất LKA_SERVER_HOST/PORT, env defaults và persisted settings; tách startup.ts để kiểm thử restore thực.
- Sửa resource hook không tải sai endpoint khi chưa chọn KB; regenerate có busy/stop; Agent Builder nhận defaults từ Settings.
- Serialize SSE model progress; OpenAPI thêm auth, status codes, query parameters, SSE content types.
- `pnpm verify` PASS: 15 workspace projects build/typecheck, lint sạch, **17 suites / 61 tests**. Gồm API lifecycle/security/cancellation/models/reindex/settings/backup/startup restore và Markdown XSS; toàn bộ tests cũ pass.
- Production smoke từ working directory apps/server với dist/main.js và custom port: health, static frontend, OpenAPI, system/info/dataDir đều pass; process được dừng sau kiểm tra.
- `graphify update .` offline: **1,239 nodes / 2,790 edges / 57 communities / 0 import cycles**. Không gọi LLM/cloud; semantic labels cũ chưa refresh.
- README, .env.example, ARCHITECTURE, IMPLEMENTATION_PLAN, TASKS và handoff cập nhật. Phase 4 hoàn tất; Phase 5 chưa bắt đầu.
- Giới hạn: Domain Pack 501; About chờ repo/donate chính thức; backup SQLite không kèm file nguồn; browser QA Lite Mode, không benchmark model thực tế.


### [2026-12-04] Phase 5 — Domain Packs, SDK và tài liệu đang triển khai
- Người dùng xác nhận bản phát hành local, chưa có GitHub/funding URL; không publish npm/cloud.
- Domain Pack shared manifest/policies + domain parser với yauzl streaming limits, strict portable paths/symlink/type/version checks, nested DOCX bounds; archive writer và local directory builder.
- SQLite migration 2 lưu original archive BLOB; SDK DomainPackService install/rollback/export/rebuild/uninstall, dedicated KB/agent; CLI pack commands và HTTP multipart endpoints thay stub501; Web có quản lý packs ở Knowledge Base.
- SDK dependency build pass; examples TypeScript pass; 22 targeted tests pass (13 archive security + 2 SDK lifecycle/rollback + 7 API), docs VitePress1.6.4 build pass. Đang sửa lint scripts và chuẩn bị gate toàn workspace.
- VitePress docs local, examples bilingual pack, OSS docs/CI matrix/package metadata đã tạo. Chưa chạy CI remote vì chưa có repository.
- Người dùng cho phép tải bge-m3; download thành công. Lite benchmark đã chạy; Standard qwen3:4b+bge-m3 đang chạy trên host32GB, chưa được coi chứng nhận phần cứng8/16GB.
