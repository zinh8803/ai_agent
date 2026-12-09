# WORKLOG — Nhật ký thực thi chi tiết

## 2026-12-07 — Image feature review fixes
- Local review of664899a found completed-image metadata unreadable with maximum JSON-escaped prompts and missing PNG returning ENOENT/HTTP500. Two regression tests failed before fixes. Increased bounded metadata limit to64KiB and return404 for missing PNG; other I/O failures remain errors. Final pnpm verify PASS: build/lint/typecheck,38suites/184tests on Node22. No real engine test or user-data changes.

## 2026-12-07 — Local image generation implementation
- Branch codex/local-image-generation from fetched main9b01e1c. User confirmed local AI images from text, no installed engine. GPU query Intel UHD620; no model download or installation.
- Implemented fixed ComfyUI checkpoint workflow + shared input/port contracts, bounded local PNG requests, SDK job/gallery service, protected HTTP API and /images page with setup and output controls. EN/VI setup/privacy/API guides included.
-15 targeted tests pass: node/input limits, remote endpoint rejection, job-scoped output/path checks, cancellation without global interrupt, error/oversize rejection, persistence/delete/timeout, HTTP auth/origin, initial UI state. Final pnpm verify PASS on Node22.22.3:38 suites/182 tests plus build/lint/typecheck/docs.
- Browser QA: offline/setup/form states at1440x1000 dark and390x844 light; no horizontal overflow. Finish review found stale polling error after recovery, fixed with separate polling error state; documenter confirmed incumbent UI conventions. Reviews inspected source; live engine generation is not certified. No engine/model installation, user-server restart, commit or push.

## 2026-12-07 — Client import/question privacy review
- Local MR diff e624d46..7a81369 reviewed for data flows. Fixed new import SSE raw exception disclosure; hardened existing provider endpoint/redirect boundary, browser API redirects, originless cross-site requests and upload metadata.
- SECURITY.md and EN/VI docs distinguish local storage/provider processing from true tenant authorization; record persisted history/backups, lack of application encryption and trusted local service/custom-provider limits.
- Added real loopback redirect, endpoint validation, API token/origin and error-redaction regressions. Full gate initially hit Node24 vs SQLite Node22 ABI mismatch; official checksum-verified Node22 downloaded only under ignored QA directory for rerun.
- Final pnpm verify PASS34suites/167tests, build/lint/typecheck/docs clean. Real redirect target received zero requests for chat, stream and embedding. No user documents sent externally, no data/config mutation or server restart. Generated eval report restored. No browser UI/packet-capture or remote CI certification.
- User subsequently requested commit/push to codex/development. Delivery includes reviewed security changes/tests/docs/handoff; ignored QA binaries/logs and generated evaluation report excluded. Git history records delivery outcome.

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

### [2026-12-05] Kiểm thử và sửa CI
- pnpm verify PASS: 19 suites /77 tests, lint/typecheck/build sạch.
- Xác minh pnpm11.5.1 yêu cầu Node>=22.13; CI matrix Node20 sai. Chuyển22/24, setup Node trước pnpm rồi cấu hình cache. Chưa có GitHub run/log nên không claim remote CI pass.
- Thêm apps/docs/vi/data-guide.md: sử dụng, nguồn Yii2/OpenStax/Data.gov và tài liệu nội bộ, chuẩn hóa dữ liệu, kiểm tra citation, đóng gói.

### [2026-12-05] Chốt bản phát hành local Phase5
-13tarballs inspected + isolated consumer smoke PASS; examples PASS; production HTTP smoke web/docs/VI guide/packs/OpenAPI PASS.
- Browser inspected docs home/VI guide and Domain Pack import controls; preview stopped.
- Real Standard benchmark completed5/5 with Qwen3:4b+bge-m3: median37819.35ms,p9548215.45ms,Node peak98.07MiB; all samples expected-port +verified citation. Lite median4.20ms. Host32GB, not8/16GB certification.
- RELEASE_CHECKLIST20 criteria evidence, README, TASKS, architecture/decisions and CURRENT_STATE updated. CI remote/hardware-specific gates remain unchecked honestly.
- graphify offline1609nodes/3290edges/111communities.

### [2026-12-05] Final regression và remote CI audit
- Loại type-only import cycle SDK bằng DomainPackHost contract; Graphify1625nodes/3318edges/111communities, không còn import cycles.
- Final pnpm verify PASS build/lint/typecheck và19suites/77tests. Tarballs được đóng sau thay đổi; release/smoke-report.json passed=true, kiểm tra native SQLite/SDK/citations/declarations.
- Remote hiện là https://github.com/zinh8803/ai_agent.git. gh chưa cài; GitHub Actions API không xác thực trả404. Sửa ghi chú trước đó về chưa có remote; chưa khẳng định nguyên nhân lỗi remote từ log không truy cập được.
- Xác minh lại nguồn dữ liệu chính thức Yii2, OpenStax, Data.gov; hướng dẫn sử dụng/data-guide sẵn có.

### [2026-12-05] Fix disappearing streamed summary
- Read local run metadata: summary failed after120008ms with120000ms timeout. Existing persisted messages remain present; unfinished old output was never saved.
- Keep partial stream in UI labeled incomplete/unverified/unsaved; establish conversation ID before generation and detect silent EOF. No runtime timeout change or user-data mutation.
- Added five streaming regression tests (timeout, EOF, abort, network failure, success). pnpm verify PASS20suites/82tests, build/lint/typecheck clean. Browser interaction not exercised in this fix.

### [2026-12-05] Response language and Qwen3 compatibility
- Live KB/agent both vi; user instructions already request Vietnamese. Added explicit response-language prompt and consistent Agent/KB precedence, UI answer-language label.
- Real model experiments found think:false leaking untagged English reasoning; no_think/prefill/template alias did not resolve. Temporary alias removed; original models unchanged. Structured think:true returned Vietnamese final greeting while reasoning stayed separate; provider now requests this for qwen3 tags and ignores thinking.
- Empty final output now errors instead of empty completed answer. Full verify PASS21suites/89tests. No user records modified.

- Real-provider summary probe with1536 output tokens exhausted thinking budget without final answer; new explicit no-final-answer error verified. A short greeting with structured thinking did return Vietnamese. Full real-model summary success is NOT claimed. Consider a non-thinking model or larger output/time budget; no downloads/config mutations performed.

### [2026-12-05] Restore usable summaries with non-thinking local model
- Latest user run cancelled after431653ms with Qwen3/output4096. Acknowledged think:true workaround caused long silent waits.
- Explicit user approval: download qwen2.5:3b and switch vinh if tested successfully. Installed model, tested against5 real KB chunks, then PATCHed only agent.model.
- HTTP streaming summary completed in21.497s, first token18.482s,2 citations, saved conversation f24ab5d0-e99f-491b-90fb-361b369d7081. Initial cold direct probe91s; performance depends on load/context.
- Added elapsed waiting indicator and notice after30s. Full verify PASS89tests/21suites, build/lint/typecheck clean. No changes to user files, KB, embeddings or existing history.

### [2026-12-06] Social responses and input understanding
- Added scoped QuestionInterpreterPort/domain implementation/SDK wiring, short-input typo/abbreviation interpretation, deterministic phrase splitting and separate greeting/thanks/goodbye/OK responses. Original user text preserved, interpreted query audited.
- Added24 regression tests covering social prefixes, malformed model JSON, numerical/negation changes, cancellation/deadline, Lite no-model behavior, scoped retrieval and ambiguous clarification. Full verify PASS23suites/113tests.
- Real Qwen2.5 probes showed imperfect spacing/expansion; tightened prompt and bounded known-phrase splitting. Final isolated SDK smoke: xinchao/tks immediate, tomtatluanvanbanhoa returns Vietnamese summary8.7s (no valid citation), CSDL question13.6s with1citation. No claim of universal normalization/grounding.

### [2026-12-06] Accuracy and answer-integrity audit
- Fixed uncited final answers despite requireCitations, stale/forged source acceptance, source delimiter breakout, truncated-stream success and incomplete thinking filtering. Added source-excerpt fallback and provisional-output labels; CLI now emits changed final text.
- Extended pre-generation source checks exposed an IP/decimal false conflict in existing validator; fixed sentence splitting and numeric-only fragments. Updated SSE cancellation fixture to explicitly allow citation-free generation.
- Full verify PASS24suites/121tests; tests include source-content/metadata tampering, citation fallback/no-evidence, truncated output, thinking case/truncation and IP regression.
- New reproducible pnpm evaluate:accuracy run on real Qwen2.5:7/7 fixture conditions,2source-excerpt fallbacks. It tests substring/provenance/abstention/isolation, not universal semantic correctness. Report benchmarks/accuracy-local.json. No user DB/config mutations.

### [2026-12-06] Fix overblocking actual thesis questions
- Inspected live run5d446b80: retrieval5chunks, evaluate conflicting_evidence, model never invoked. Reproduced false positives Chương4/5, Hình3-1/3-2, quay lại bước1/2, numbered validation steps.
- Removed heuristic-conflict hard refusal for Standard while retaining source-integrity validation; narrowed declarative numeric comparison and added actual document-pattern regression fixtures. verify122/122pass.
- Replayed exact summary against real source chunks with model in isolated in-memory runtime:35.2s,3citations, successful Vietnamese answer. Restarted only verified project server when no recent active request; user data/config unchanged.
- Improved generic-summary retrieval with KB name/objectives/scope/results and explicit concise citation-format reminder. Repeated full verify:122/122 pass. Final real HTTP stream on rebuilt server6988 completed37.629s, first token30.364s,5 Vietnamese points,2 verified citations; conversation309b31a2-a5cd-459a-b4bb-1e627fb5bf52 persisted successfully. One point still uses document structure from TOC; provenance validation does not guarantee semantic accuracy.

### [2026-12-06] Authorship confusion and lost DOCX role labels
- User reported advisor and student incorrectly grouped as authors. Inspected run597601ad and original DOCX XML: labels “Người hướng dẫn”/“Sinh viên thực hiện” exist, but HTML tree walker dropped plain text adjacent to bold names.
- Preserve mixed-inline blocks in DOCX/HTML; regression covers labels, nested formatting, offsets, nested blocks and script removal. Enrich scoped authorship retrieval with role terms; prompt requires direct answers, distinguishes roles and treats past assistant answers as non-evidence. No hardcoded author names in runtime and no model weight changes.
- Full pnpm verify PASS24suites/126tests. Original file parses with both role/name pairs restored. Before reindex, created SQLite backup aaa02b0e-1891-4f5d-a735-f1f4e1c046c1 and .phase5-preview/before-docx-label-fix.sqlite. Restarted idle server31764, queued reindex e82ffc7d-f957-402c-a6c9-14b390491092. Await final live model checks before claiming semantic fix.
- Reindex completed Ready95chunks. Fresh two-question HTTP test passed: student NGÔ QUỐC VINH27.875s, supervisor ThS.Nguyễn Trường An35.185s; each cites restored cover. Conversation242c6723-de82-46e9-aa59-4284623f5037; .phase5-preview/authorship-live.json. Original first second-question probe timed out across a long session gap; fresh replay successful. Also preserve bare text around nested HTML blocks; final full gate running.
- Final full gate passed126/126 with nested-block regression; restarted idle server as PID42536 to load final parser. No model training or personal-name hardcoding. Real answer grammar still slightly repetitive (“là Sinh viên thực hiện”), but tested roles are correct and cited.

### [2026-12-06] Effort controls, local model selection and beginner guide
- Added agent responseEffort schema/types/storage/migration3/domain-pack policy and runtime budgets with observability. New web agents Standard+Low; existing agents preserved as custom. Added four real-provider-request budget tests and legacy migration/reopen regression; pnpm verify131/131 pass.
- Added beginner configuration guide, Low/Medium/High explanations and advanced settings disclosure, local model selects in Agent Builder and Settings, model refresh/download/progress/abort/error handling. Download SSE requires completion, otherwise surfaces interruption. Removed duplicate old download form. Browser-safe shared preset export removed Node builtin bundling warnings; final cleanup lint/web build/typecheck pass.
- CUA local browser unavailable; no interactive UI test claimed. API/model list confirmed qwen2.5:3b,bge-m3:latest,qwen3:4b. No new models downloaded. Backup71cff77b before migration, restarted idle server35596.
- Temporary QA agent Low tested on real thesis via HTTP: correct author,16.429s,2selectedsources,1verifiedcitation,1853prompttokens/22generatedtokens. Saved .phase5-preview/low-effort-result.json, deleted only newly created QA agent. Original user agents/config preserved.

### [2026-12-06] Effort selector directly in chat
- Added compact Low/Medium/High/agent-default select beneath chat input beside Send, with responsive toolbar. Choice applies to send and regeneration without updating saved agent settings; locked while streaming, resets on agent switch.
- AskInput/AskOptions/Core and SDK/regenerate HTTP accept validated per-request responseEffort. Regression covers overriding all budgets without mutation and HTTP regeneration override/invalid value rejection. Full verify PASS25suites/131tests. Browser interaction remains unverified because local browser access unavailable.

### [2026-12-06] Screen URLs and Vietnamese docs navigation
- Replaced page-only state navigation with pathname initialization, pushState/popstate and real sidebar links for all7screens. App links to docs locale matching UI.
- Found only2Vietnamese docs pages sharing English sidebar. Added all missing Vietnamese pages/home, English data-guide counterpart, locale-specific menus/footer and fixed cross-language quickstart links.
- Full verify PASS27suites/133tests; final docs build pass. Live HTTP7app routes and12vi docs pages returned200 with correct Vietnamese lang/sidebar. Existing server6660 serves new static build; no restart/data changes. Browser interaction not exercised.

### [2026-12-06] Pre-commit review
- Reviewed accumulated runtime/provider/source parsing/citation, effort configuration, API and navigation changes. No new blocking defect found in reviewed paths. Moved preset import into the main import group; ignore generated tarballs. Secret-pattern scan found no matching credentials in source/docs/scripts/benchmarks.
- Repeated pnpm verify: build/lint/typecheck and133tests PASS. git diff --check clean. Remote main matched local base ba9bca6 before commit. Commit scope excludes generated graphify-out changes, local databases/backups/preview files and tarballs. Interactive browser QA and remote CI remain unverified.

## 2026-12-06 — Features2/4: source context and document quality
- Added shared contracts, citations source resolver, knowledge quality inspector, SDK methods and two KB-scoped GET routes; no migration or new dependency.
- Web citation modal highlights exact indexed passage with context, handles stale sources honestly; document preview includes local quality check with actionable bilingual warnings. Added EN/VI data-guide usage.
- Full verify140/140 across29suites; build/lint/typecheck pass. Additional final web/docs builds and diff whitespace check pass. Unit/HTTP regressions cover Unicode positions, repeated text, wrong KB, reindex stale IDs, normalized duplicates and malformed extraction.
- Restarted verified local server6660 →40636 after ensuring no recent active requests. Real thesis source/content match; quality86546characters/95chunks/no warning. Read-only smoke, no user data/config mutation. Browser interaction not exercised because local browser access unavailable.

## 2026-12-06 — Paginated run history
- Implemented RunRepository.listPage + validated GET /api/runs/page, deterministic created_at/id ordering, bounded page size, last-page clamping; legacy endpoint preserved.
- Bilingual web controls10/20/50 rows, previous/next, totals/loading and existing actions, selected-page polling.
- Full verify141/141 (29suites), build/lint/typecheck pass;105-run regression tests pagination and input bounds. Live pages distinct after safe server restart PID36840. No data migration or user-data mutation.

## Git delivery — 2026-12-06
- User requested commit/push of source inspection, document quality and run-history pagination to codex/development. Latest gate141/141 plus live HTTP smoke passed; commit excludes unrelated graphify-out artifacts and generated tests/eval/report.json. Commit/push result is recorded in Git history.

## 2026-12-06 — PR1 review, import progress and multi-file answers
- Reviewed PR1 via authenticated GitHub API: Copilot quota prevented review; actual actionable Codex P2 fixed with original citation KB recovery (legacy included). No review comment posted or thread auto-resolved.
- Implemented SSE stage percentages,16-chunk embedding batches, per-file errors and continued batch import; EOF/error never becomes successful completion. Added bilingual usage docs.
- Diagnosed actual OOP question: retrieval202ms vs generation80.235s; title/contents occupied Low's2sources. Local reranking now prioritizes explanation, deduplicates exact passages; Low strong-phrase fast path skips unnecessary embedding while preserving semantic fallback. Explicit source markers improved citation compliance.
- Final pnpm verify PASS30suites/146tests: build/lint/typecheck/tests. Isolated real4docs/825chunks Qwen2.5 Low:7.492s,2verifiedcitations, no extractive fallback. One warm-model sample, not a general latency/accuracy claim; no user history/config/document changes.
- Safe server restart after scope/active-request checks: PID17292 →36560,4317, same .lka-data. Live health/search smoke passed. Browser interactive QA not performed. Existing staged graphify-out deletions belong to other work and must remain outside this commit.

## 2026-12-07 — Expanded explanation mode
- Added request-level grounded/expanded selector beside effort, propagated through ask/SSE/regenerate/SDK; record style in run steps, reset on agent change, reject expanded for Lite.
- App separates source-verified original excerpts from labelled generated explanations/examples. Source verification does not certify generated code; code not executed. Missing evidence prevents generation; generated prose cannot supply documentary citations. No model/config changes or migration.
- Topic-focused search for explicit example requests avoids generic example-format words; original question preserved for generation. English/Vietnamese docs updated.
- Full verify152/152 across32suites, build/lint/typecheck/docs pass. HTTP ask/regenerate/history, invalid style, no-source, Lite rejection, prose citation stripping/code-array preservation and query focus tested. Real isolated4docs/825chunks Qwen2.5 Medium:21.294s,2sourcecitations, C# example plus explanation. Example quality remains fallible (public-setter explanation inconsistency observed); not certified correct code.
- Server refreshed safely PID13856 on4317; health pass. User files/history/config untouched by isolated QA. Commit/push requested; excluded pre-existing staged graphify-out deletions and generated eval report.

## 2026-12-07 — Six Copilot review findings fixed
- PR1 review at4e299be: discussions4817894394/4410/4421/4440/4452/4466 addressed. Source bracket references now remain literal, all fitted generation sources are displayed/verified, stale sources block expanded output, and unfenced array/call indexing survives prose-citation cleanup.
- Accentless navigation queries retain matching reference pages. Source endpoint/SDK fetch by document ID and validate KB without enumerating the KB. Migration4 adds global history ordering index.
- Regression coverage: Standard/Agent expanded references[99], third source, source deletion during generation, unfenced values[1]/matrix[0][2]/getItems()[3], accentless navigation, no whole-KB list call, legacy migration/reopen/retained runs/EXPLAIN no temp sort. Full verify159/159 (33suites), build/lint/typecheck/docs pass.
- Backup857f6d07-a23d-4dad-bd70-bffb51f6115b, safe restart PID28756 on4317; health/history smoke pass. No model config changes. No GitHub review comments posted or threads auto-resolved; fixes pushed via requested commit.

## 2026-12-07 — New Copilot review fixed
- Addressed4817951702 with normalized document fingerprints and scoped indexed duplicate lookup; removed full-corpus body read from SDK quality checks.
- Added migration/reopen, Unicode, whitespace, empty, scope, status, reindex/delete and query-plan regressions; HTTP quality test rejects a corpus listing. pnpm verify passed33suites/160tests plus build/lint/typecheck.
- Rechecked4817894466: history index already present from49f9ce9; live query plan uses covering index without temporary sort.
- Backup c29d4a62-81b6-41b2-bc1f-860b2cc0a7dc; restarted verified server as PID13316 after checking no recent active runs. Migration5 backfilled4/4local docs; real thesis quality endpoint ok/95chunks. No model or document-content changes; no GitHub review messages posted.

## npm release audit — 2026-12-08

- Initial audit and release preparation recorded in NPM_RELEASE_AUDIT.md. Verdict NOT READY TO PUBLISH. Full production-source review, dependency remediation/license review, Node22 and remote OS matrix, scope ownership and OIDC configuration remain open.
- Added npm repository/homepage/bugs metadata to 13 packages, aligned Node engines/READMEs to >=22.13, documented npm CLI/SDK usage.
- Fixed truncated model-pull success reporting with regression test. External temporary artifact consumer now installs from registry when cache is incomplete, checks CLI help, and is included in CI.
- Final Linux Node24.22.3 pnpm verify passes 34 files/168 tests; 13 tarballs packed and external SDK/native SQLite/Lite/citations/types/CLI smoke passes. Registry returns404 for all names; scope ownership unverified. pnpm audit reports43 advisories including3Critical/23High, pending compatibility upgrades.

## Audit continuation — 2026-12-08
- Provider body lifetime timeout and stream cancellation fixed; real HTTP stalled-body regression passes. Existing storage symlink/junction components rejected; race-free filesystem access is not claimed.
- Updated Vitest/unpdf/csv-parse/Hono adapter with lockfile. Audit drops43→10 (0Critical,2High); Zod3 and docs Vite5/esbuild remain flagged.
- Linux Node24 frozen install, verify34files/170tests,13tarballs and external consumer smoke pass. Full-source/license/Node22/OS/scope/OIDC review remains open in NPM_RELEASE_AUDIT.md.

## Dependency migration and Node22 evidence — 2026-12-08
- Zod4.6.7 and VitePress Vite6.4.6 override resolve remaining advisories. pnpm audit reports0 at all severities. Public schema compatibility change documented in CHANGELOG; native OpenAPI conversion replaces zod-to-json-schema.
- Explicit update schemas preserve omitted fields despite Zod4 defaults. Regression added; verify34files/171tests passes on Linux Node24.22.3.
-13tarballs and external consumer smoke pass on Linux Node24.22.3 and Node22.22.3 (official Node binary SHA256 verified). Node22 smoke covers native SQLite/SDK/CLI/types, not the entire unit suite.
- Artifact smoke now verifies SHA256 before installing. Full-source audit, license adjudication and remote Windows/macOS checks remain incomplete. Scope ownership/OIDC setup remains external. Verdict NOT READY TO PUBLISH.

## Release tooling and ingestion safeguard — 2026-12-08
- Changesets3.1.0 configured and validated with13minor changes planned. Versions not applied. Pack now validates dependency order/cycles/private targets and all exported entry points, with artifact path/credential scans.
- Fixed High-severity incremental-import loss: retain existing Ready document until new processing succeeds. Embedding-failure regression checks source/chunks/record preservation.
- Final Linux Node24 verify34files/172tests,13tarballs and external consumer smoke pass. Dependency audit remains0 after Changesets install.
- Resolved production license inventory in DEPENDENCY_LICENSES.md; duck BSD text and sqlite-vec upstream v0.1.9 MIT inspected.
- origin/main advanced to3f2102b (image-generation/docs changes). This working audit remains based on9b01e1c, with local main ref at baseline for Changesets. Reconcile upstream and finish full review/OS CI before publication.

## Indexing lifecycle and final Linux runtime checks — 2026-12-08
- SDK close now refuses to close SQLite while background indexing owns database work; callers await drainIndexingQueue first. Detached worker errors are observed/logged without swallowing errors for concurrent drain callers. Outstanding non-queue SDK operations remain caller-managed.
- Added lifecycle regressions for paused reindex/close/job completion and fatal repository errors with/without drain. Public behavior documented in README, CHANGELOG and pending Changeset.
- Full verify passes35files/174tests on Linux Node24.22.3 and Node22.22.3. Node22 ran in /workspace/audit-evidence/node22-source with copied package files and a separately rebuilt native SQLite binary.
- Repacked13tarballs and external consumer smoke passes on both Node24 and Node22. Evidence lifecycle-verify.log, node22-full.log, lifecycle-pack.log, lifecycle-smoke24.log and lifecycle-smoke22.log.
- Consolidated NPM_RELEASE_AUDIT.md so old dependency counts no longer appear as current blockers. Eight findings:1High,5Medium,2Low;7fixed and1symlink mitigation. Current advisory count0. Verdict still NOT READY: remaining source review, newer upstream image/docs code, Windows/macOS CI, final license/install-script review and owner namespace/OIDC setup.
- No npm publication, push or user-data mutation. Restored only generated tests/eval/report.json after verification.

## Storage concurrency and vector isolation — 2026-12-08
- Fixed stale migration snapshot with immediate write transaction and in-lock recheck; constructor closes SQLite on initialization failure. Two deterministic real-connection/native-handle tests fail before and pass after fixes.
- Fixed High cross-KB vector write/read inconsistency: validate chunk/document ownership in write transaction and constrain semantic joins by all scopes. Tests cover rejected foreign IDs, inconsistent historical row filtering and valid repair, native-enabled and JS fallback.
- Full Linux Node22.22.3 and24.22.3 verify passes37files/178tests.13tarballs repacked; Node24 external smoke passed. Logs storage-final-* under /workspace/audit-evidence. No user data migration, npm publish or push.
- Audit totals11findings:2High,7Medium,2Low;10fixed,1existing-symlink mitigation. Full-source/upstream/Windows/macOS/owner publishing gates remain open.

Final storage artifact consumer smoke also passed on Linux Node22.22.3; evidence: /workspace/audit-evidence/storage-final-smoke22.log. Both supported Node runtimes now cover the latest storage fixes.
## 2026-12-07 — Missing image menu diagnosis
- Feature remained in source after PR3 merge; stale dist/server caused missing local UI. Rebuilt and restarted verified server, PID13420, same data directory.
- Full verify184/184 across38suites plus build/lint/typecheck passed. HTTP /images and image gallery pass; served bundle contains image studio. ComfyUI status explicitly unavailable; no model download or real generation performed.

## 2026-12-07 — Docs clean URL serving
- Fixed production server fallback for extensionless VitePress document links. Build/lint pass;6live docs URL checks200 and missing page404. ServerPID9444 serves fix; no data/config changes.

## Continue on codex/development — 2026-12-08
- User requested moving current code to codex/development and continuing fixes. Created local branch preserving all edits, committed audit checkpoint8edb4f2, then merged origin/codex/development3739171 as4da7c99. Resolved four conflicts by retaining both audit safeguards and upstream image/docs changes. Branch tracks origin/codex/development; no push performed.
- Remote development3739171 has the same source tree as observed origin/main3f2102b; upstream reconciliation is complete through that point.
- Integration build exposed two Zod3 record signatures in ComfyUI history/output schemas. Adapted both to explicit string-key Zod4 records. Existing image workflow/status/error/cancellation/API tests run in the full suite.
- Linux Node24.22.3 and22.22.3 verify passes41files/195tests, build/lint/typecheck;13tarballs repacked and Node24 external consumer passes. Evidence development-verify24.log, development-verify22.log, development-pack.log, development-smoke24.log under /workspace/audit-evidence.
- Complete source audit, real ComfyUI/Ollama inference, Windows/macOS evidence and publisher setup remain outstanding. No model quality claim, publication or push.

The merged development artifacts also pass Node22.22.3 external consumer smoke (development-smoke22.log); both runtime checks use the latest13tarballs.

## Image storage and early cancellation — 2026-12-08
- Added three regressions; all failed on prior code: gallery junction follows external storage, PNG symlink exposes target bytes, immediate cancellation still invokes provider.
- Reject existing directory/metadata/PNG/temp symlinks in generated image operations and cleanup. Abort checks before directory setup and provider invocation prevent already-cancelled work. Parent data directory remains trusted; concurrent path replacement is not race-free.
- Full verify on Linux Node22.22.3 and24.22.3 passes41files/198tests, build/lint/typecheck.13tarballs repacked; Node24 consumer smoke passes. Evidence image-storage-before.log, image-storage-verify22.log, image-storage-verify24.log, image-storage-pack.log, image-storage-smoke24.log under /workspace/audit-evidence.
- Audit now13findings:2High,8Medium,3Low;11fixed,2existing-symlink mitigations. Remaining full-source/OS/inference/publisher gates unchanged. No user data changes, push or publication.

Latest image-storage artifacts also pass Node22 external consumer smoke; image-storage-smoke22.log records the result.

## Original eight-phase audit continuation — 2026-12-08
- Re-read the reattached original task; continued on codex/development. Added SOURCE_AUDIT_COVERAGE.md with83production files, AST/import/type/pattern checks and honest targeted-manual versus static-only status.263tracked UTF-8 files have0 tested token/private-key matches; bounded scan, not certification.
- Reviewed runtime/CLI/tools/retrieval/memory/server/pack code paths. Fixed stalled custom chat stream cancellation/timeout, two regressions fail before/pass after; subsequent Lite request verifies slot release. Arbitrary provider execution cannot be forcibly terminated.
- Consumer smoke explicitly checks native sqlite-vec, missing-agent errors, pre-cancelled request with no conversation mutation and following Lite/citation success. Pack rejects mismatch between built RUNTIME_VERSION and shared manifest; version instructions updated.
- Resolved production hook inventory222paths:1native install hook and13prepare hooks; DEPENDENCY_LICENSES.md records scope and residual supply-chain trust. Fresh dependency audit0advisories.
- GitHub baseline3739171 CI verified6/6successful jobs via API, run47985282896. This predates audit commits and artifact-smoke addition; current exact-revision remote evidence is still pending. npm whoami returned ENEEDAUTH, so ownership/publisher identity is unverified.
- Frozen install; full verify41files/200tests on Linux Node22.22.3 and24.22.3;13tarballs and strengthened external consumer smoke pass on both. Logs coverage-* under /workspace/audit-evidence. No push, workflow dispatch or publication. Full manual source gaps and current remote/owner gates remain explicit in report.

## Direct DOCX expansion bounds — 2026-12-08
- Direct DOCX imports now validate ZIP entry count, declared/actual expansion, per-entry size and compression ratio before Mammoth; encrypted/unsupported compression entries are rejected. Added yauzl as a direct knowledge dependency.
- Regression reproduces excessive-compression input reaching the parser before the fix; now rejected before conversion. Full Linux Node24 verify passes42files/201tests, build/lint/typecheck (docx-verify24.log). Node22 verification was started; completion is not claimed here.
- User requested skipping further checks and pushing current code to codex/development. Previous push0637d8e was confirmed; its CI had5/6successful jobs at last observation. New commit CI and npm/OIDC ownership remain unverified; no npm publication. Manual review continued but full audit is not certified complete.

## 2026-12-08 — Personal npm namespace
- Owner selected @zinh8803, verified authenticated npm username. Migrated workspace names and imports; applied existing Changeset minor plan0.2.0 with runtime version consistency. Example pack supports ^0.1.0 || ^0.2.0; third-party pack ranges unchanged.
- Closed stale baseline CI gap using exact916caa7 run48105772566 (6/6OS/Node jobs, pack+consumer smoke). Local Windows baseline201/201 and audit0advisories. Post-migration verification pending; no publication.
- Personal namespace final gate: frozen install + verify42files/201tests PASS,13version0.2.0 artifacts inspected and external consumer SDK/CLI/native/declarations/cancellation smoke PASS. All13names return404 on registry before publication; user logged into zinh8803. Tests/eval/report.json generated output excluded from commit.
- npm publish dry-run PASS13/13checksum-verified tarballs; no registry write. Exact new commit CI pending.

## 2026-12-08 — Audit continuation after owner chose full audit
- Cache/SDK numeric/CLI parsing regressions11/11failed before changes;15targeted tests pass after isolation and validation fixes. No public release yet; remaining source audit and final gates in progress.

## Completed production-source audit — 2026-12-08
- Reviewed all87production files, refreshed committed LF hashes/AST inventory (0explicit any), closed static-only backlog. Recorded non-atomic vector rebuild, forced-crash job recovery, trusted filesystem ancestors, parser isolation and real-model/hardware limits explicitly.
- Fixed retrieval cache mutation and numeric validation, strict CLI top-k, nested/cyclic logger metadata, graceful HTTP/indexing shutdown, stale web selection responses and inconsistent FTS document ownership.
- Final Windows Node22 build/lint/typecheck and46files/215tests PASS; dependency audit0advisories;13fresh artifacts and independent consumer smoke PASS. Evidence .phase5-preview/full-audit-* and audit/source-review.json. No browser interaction or new real inference claimed.
- Next: push audit commit, verify exact six-job CI, then proceed with controlled npm publication. No package published; user data/server process unchanged. Generated tests/eval/report.json excluded.

## Release gate and npm authentication — 2026-12-09
- Audit/source commit eeac68740330b0e59226355cfa67461f26c22b04 pushed to PR6. Exact push CI run48112470977 completed SUCCESS6/6 Windows/Linux/macOS x Node22/24, including verify/examples/pack/consumer smoke. Duplicate PR run still had queued/running jobs at last check; do not conflate it with the completed push matrix.
- Final13checksum-verified tarballs passed npm publish dry-run. Actual first publish @zinh8803/shared@0.2.0 was attempted after gates; npm rejected E403 requiring2FA or a granular bypass token. npm whoami is zinh8803. Follow-up registry lookup returned404. No packages published; remaining12not attempted.
- Await owner enabling/confirming npm2FA, then use interactive publication authentication. Never request credentials/OTP/recovery codes in chat. Use release/manifest.json and recheck checksums; source candidate eeac687 is CI-verified. Documentation-only follow-up does not change package code.

## npm publication verified — 2026-12-09
- Owner completed npm browser2FA; all13 @zinh8803/*@0.2.0 publication commands succeeded. Initial registry reads returned placeholder/404 metadata; subsequent direct version checks confirm all13versions with SHA512 integrity matching audited tarballs. npm staging list was empty; no pending staging approval identified.
- Fresh external consumer installed @zinh8803/sdk@0.2.0 and @zinh8803/cli@0.2.0 using npm10.9.8 on Windows Node22.22.3, explicit public registry, empty userconfig and fresh temporary cache. npm installed91packages successfully; no workspace/file overrides.
- Consumer PASS: ESM import, NodeNext TypeScript declarations, native SQLite/sqlite-vec, createKB/import TXT/ask Lite with verified citation, missing-agent error, pre-cancel without conversation mutation, following query, CLI --help. No new Ollama/ComfyUI inference claimed. Temporary consumer cleaned safely; user data unchanged.
- Evidence: .phase5-preview/npm-install-smoke.log, release/npm-install-smoke-report.json and release/registry-verification.json. Release0.2.0 is public and downloadable. Existing generated tests/eval/report.json remains excluded.
