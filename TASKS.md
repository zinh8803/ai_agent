# TASKS — LocalKnowledge Agent

Bảng theo dõi tiến độ thực thi dự án theo [IMPLEMENTATION_PLAN.md](./IMPLEMENTATION_PLAN.md).

**Quy ước trạng thái:**
- `[ ]` Chưa thực hiện
- `[/]` Đang thực hiện
- `[x]` Hoàn thành *(chỉ đánh dấu khi đã pass lint, typecheck, test và build liên quan)*

---

## Phase 0 — Chuẩn bị & Kế hoạch

- [x] Đọc và phân tích toàn bộ đặc tả [feature.md](./feature.md)
- [x] Kiểm tra môi trường local (`Node v22.22.3`, `pnpm 11.5.1`, `git 2.54.0`) và tương thích dependency
- [x] Tạo [ARCHITECTURE.md](./ARCHITECTURE.md)
- [x] Tạo [IMPLEMENTATION_PLAN.md](./IMPLEMENTATION_PLAN.md)
- [x] Tạo [TASKS.md](./TASKS.md)

---

## Phase 1 — Core MVP (CLI + FTS5 + Ollama + Citation)

### 1.1. Monorepo & Tooling
- [x] Khởi tạo `pnpm-workspace.yaml`, `package.json` gốc, `tsconfig.base.json`, `tsconfig.json`
- [x] Cấu hình ESLint (flat config) + Prettier + Vitest workspace
- [x] Tạo `.gitignore`, `.env.example`, `LICENSE` (MIT)

### 1.2. `packages/shared`
- [x] Định nghĩa domain types (KB, Document, Chunk, Agent, Conversation, Message, Citation, Run, Step, Settings)
- [x] Định nghĩa port interfaces (`ChatProvider`, `EmbeddingProvider`, `StorageRepositories`, `Retriever`, `CitationEngine`, `EventManager`, `TokenCounter`, `Logger`)
- [x] Tạo error hierarchy chuẩn hóa và Zod schemas dùng chung
- [x] Triển khai `TokenCounter` ước lượng chính xác cho tiếng Việt & tiếng Anh + unit tests

### 1.3. `packages/storage`
- [x] Thiết lập SQLite connection (`better-sqlite3`, WAL mode, `foreign_keys = ON`)
- [x] Xây dựng migration runner và `0001_initial.sql` (14 bảng + FTS5 + indexes + FK cascade)
- [x] Triển khai repositories: KnowledgeBase, Document, Chunk, Agent, Conversation, Message, Citation, Run, Settings
- [x] Triển khai Local File Storage với bảo vệ path traversal
- [x] Viết integration tests (CRUD, cascade delete, cô lập tuyệt đối `knowledge_base_id`)

### 1.4. `packages/providers` (`MODEL-001`)
- [x] Triển khai `OllamaClient` (health check, list models, show model, pull model có xác nhận, timeout, `AbortSignal`)
- [x] Triển khai `OllamaChatProvider` (generate + stream + xử lý Qwen3 thinking)
- [x] Thông báo hướng dẫn rõ ràng khi Ollama chưa chạy hoặc chưa tải model
- [x] Viết unit & integration tests (mock Ollama HTTP server, streaming, cancellation, error handling)

### 1.5. `packages/knowledge` (`DOC-001`, `KNOW-001`)
- [x] Triển khai `TxtLoader` và `MarkdownLoader` (giữ metadata heading)
- [x] Triển khai `TextNormalizer` (Unicode NFC, whitespace, line endings)
- [x] Triển khai `ChunkingEngine` (`chunkSize=512`, `overlap=64`, heading/paragraph/sentence aware, metadata đầy đủ)
- [x] Triển khai `DocumentIngestionService` (validate, SHA-256 dedup, 7 trạng thái, transaction lưu DB & FTS5)
- [x] Viết unit tests cho Chunking Engine và integration tests cho Ingestion pipeline

### 1.6. `packages/retrieval` (`KNOW-002` — FTS5)
- [x] Triển khai query sanitizer & `Fts5KeywordRetriever` (BM25, lọc theo `knowledge_base_id`)
- [x] Viết unit & integration tests (từ khóa chính xác, tiếng Việt có dấu, cô lập KB)

### 1.7. `packages/citations` (`CORE-004`)
- [x] Triển khai prompt source formatter (`[1]`, `[2]`, ...) và response citation parser
- [x] Triển khai `CitationVerifier` đối chiếu với retrieved chunks & SQLite DB
- [x] Viết unit tests (citation hợp lệ, citation bịa đặt, citation ngoài tập truy xuất)

### 1.8. `packages/core` (`CORE-001` — MVP Runtime)
- [x] Triển khai `EventManager` và Lifecycle state machine
- [x] Triển khai `ContextBuilder` (chống prompt injection, tách system/source data)
- [x] Triển khai `AgentRuntime` (hỗ trợ Lite Mode và Standard Mode basic RAG, streaming, timeout, `AbortSignal`, lưu lịch sử & runs)
- [x] Viết unit tests cho Lifecycle, ContextBuilder và Cancellation

### 1.9. `packages/sdk` (MVP Wiring) & `packages/cli`
- [x] Tạo `createLocalKnowledgeRuntime()` composition root (DI) trong `packages/sdk`
- [x] Xây dựng CLI (`status`, `kb`, `doc`, `agent`, `ask` với `--stream`, `--lite`, Ctrl+C cancel)
- [x] Viết E2E test luồng CLI đầy đủ (import -> ask -> citation -> delete -> verify không còn truy xuất)
- [x] Viết `README.md` hướng dẫn cài đặt & sử dụng Phase 1

### 1.10. Phase 1 Gate
- [x] Chạy và pass: `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build` (`pnpm verify` — 8 test suites / 24 tests pass)

---

## Phase 2 — Knowledge Engine

- [x] Triển khai `OllamaEmbeddingProvider` (batch embedding, cache, `AbortSignal`)
- [x] Tích hợp `sqlite-vec` trong `packages/storage` + cô lập theo embedding model version + rebuild index
- [x] Triển khai `SemanticRetriever` và `HybridRetriever` (Reciprocal Rank Fusion, dedup, top K)
- [x] Thêm interface `Reranker` (tùy chọn) và query cache gắn `(knowledge_base_id, index_version)`
- [x] Bổ sung Document Loaders: PDF (text layer + `page_number`), DOCX, JSON, CSV, HTML
- [x] Triển khai Incremental Indexing & Background Queue trên bảng `indexing_jobs` (retry, progress)
- [x] Viết unit & integration tests cho Phase 2 (vector, hybrid, loaders, rebuild index)
- [x] Pass Phase 2 Gate (`lint`, `typecheck`, `test`, `build` — 9 test suites / 30 tests pass)

---

## Phase 3 — Agent Intelligence

- [x] Triển khai `packages/domain`: `DomainGuard` (5 phân loại câu hỏi + Strict Mode; offline lexical policy, SDK/Core wiring, 45/45 tests pass)
- [x] Triển khai Query Rewrite và Multi-step Retrieval Loop (giới hạn `maxRetrievalAttempts`, chống lặp vô hạn)
- [x] Triển khai `packages/validation`: `EvidenceValidator` (pre-generation & post-generation verification)
- [x] Triển khai `packages/tools`: `ToolRegistry`, Zod validation, permission & timeout guard, 5 read-only tools mặc định
- [x] Triển khai `packages/memory`: Short-term sliding window theo token budget, Conversation summary, export/regenerate
- [x] Hoàn thiện `AgentMode` trong `packages/core` và lưu chi tiết `agent_runs` / `agent_run_steps` (không lưu private CoT)
- [x] Xây dựng AI Evaluation Harness (`tests/eval/`) đo Recall@K, citation correctness, OOD rejection, latency, peak RAM
- [x] Pass Phase 3 Gate (`lint`, `typecheck`, `test`, `build`)

---

## Phase 4 — Web Application & REST API

- [x] Xây dựng `apps/server` (Hono): 8 nhóm endpoint theo Section 22 (Domain Pack mutations trả 501 đến Phase 5)
- [x] Tích hợp Zod validation, Error response thống nhất và tài liệu OpenAPI (`/api/openapi.json`)
- [x] Triển khai bảo mật API (bind `127.0.0.1`, Origin/CORS, upload limits, optional LAN auth) và SSE abort-on-disconnect
- [x] Khởi tạo `apps/web` (React + Vite + Tailwind + shadcn/ui, Dark/Light mode, VI/EN)
- [x] Xây dựng 7 màn hình: Dashboard, Chat, Knowledge Base, Agent Builder, Runtime Inspector, Settings, About
- [x] Kiểm thử API integration, frontend build, XSS sanitization và full E2E flow
- [x] Pass Phase 4 Gate (`lint`, `typecheck`, `test`, `build` — 17 suites / 61 tests)

---

## Phase 5 — Open Source Release

- [x] Hoàn thiện public API và TypeScript declarations của `packages/sdk` (chạy độc lập không cần HTTP/Web)
- [x] Triển khai hoàn chỉnh Domain Pack System (`PACK-001`: manifest, import/export, bảo mật zip-slip/size/executable)
- [x] Tạo `domain-packs/example/` và các ví dụ trong `examples/`
- [x] Xây dựng tài liệu VitePress (`apps/docs`)
- [x] Tạo `CONTRIBUTING.md`, `SECURITY.md`, `CHANGELOG.md`, `.github/FUNDING.yml`, `.github/workflows/ci.yml`
- [x] Viết/chạy benchmark Lite và Standard thực tế trên host32GB; cả hai5/5 samples có đáp án mong đợi và citation (xem benchmarks/)
- [ ] Xác nhận mục tiêu phần cứng trên máy8GB/16GB thực tế
- [x] Lập bảng bằng chứng20 tiêu chí MVP và nghiệm thu local (RELEASE_CHECKLIST.md)
- [ ] Chạy/pass CI matrix remote Windows/Linux/macOS Node22/24 khi có repository

## Post-release fixes
- [x] Review tính năng tạo ảnh: sửa metadata hợp lệ vượt giới hạn đọc và PNG bị thiếu trả500;2test tái hiện trước sửa, full verify38suites/184tests pass.
- [x] Tạo ảnh AI local trên nhánh từ main: ComfyUI provider/API/SDK, /images, lưu/tải ảnh và hướng dẫn; full verify38suites/182tests pass, QA giao diện dark1440/light390. Chưa cài engine/model, chưa kiểm chứng tạo ảnh thực tế.
- [x] Review MR và bảo mật import/câu hỏi client: loopback-only/redirect, Origin/Fetch Metadata, token, che lỗi/đường dẫn; verify Node22 PASS34suites/167tests. Chưa có phân quyền multi-tenant/mã hóa ứng dụng; chưa restart server. User yêu cầu Git push sau nghiệm thu; xem Git history.
- [x] Giữ câu trả lời dở khi timeout/Stop/mất kết nối, giữ ID hội thoại và báo EOF thiếu result;5 regression tests, pnpm verify82/82 pass.
- [x] Sửa cấu hình ngôn ngữ trả lời, ưu tiên Agent/KB và tách thinking Qwen3;7 regression tests mới, pnpm verify89/89 pass.
- [x] Khắc phục chờ tóm tắt kéo dài: user-approved qwen2.5:3b cho vinh, HTTP summary21.5s/2citations; elapsed UI; verify89/89 pass.
- [x] Nâng cấp lời chào/cảm ơn/tạm biệt, hiểu câu dính chữ và viết tắt có giới hạn qua model local; giữ câu gốc/KB isolation; verify113/113 pass.
- [x] Siết citation/source integrity, phát hiện stream cắt, sửa false conflict IP, nhãn bản nháp và CLI final; verify121/121, real accuracy fixture7/7 (2extractive fallbacks).
- [x] Sửa hồi quy chặn câu hỏi luận văn do số chương/hình/bước bị nhận nhầm mâu thuẫn; Standard không hard-block heuristic; verify122/122 và thử tài liệu thật.
- [x] Cải thiện truy vấn tóm tắt chung; kiểm tra HTTP trên kho thật:5 ý tiếng Việt/2citation/37.6s, hội thoại lưu thành công; server đã nạp bản sửa.
- [x] Sửa DOCX/HTML làm mất nhãn vai trò cạnh tên in đậm và chữ quanh khối lồng nhau; phân biệt người thực hiện/hướng dẫn, reindex kho luận văn, HTTP trả đúng hai vai trò; verify126/126.
- [x] Mức Low/Medium/High/Tùy chỉnh lưu theo trợ lý, áp dụng giới hạn nguồn/ngữ cảnh/đầu ra; hướng dẫn cho người mới, select model local và tải có tiến độ/dừng; verify131/131, HTTP Low16.4s/2nguồn/1citation. Chưa QA tương tác trình duyệt do công cụ không kết nối được.
- [x] Đặt Low/Medium/High ngay khung chat cạnh nút Gửi; ghi đè theo yêu cầu cho gửi/tạo lại, không đổi cấu hình trợ lý; verify131/131.
- [x] URL riêng cho7màn hình, điều hướng History API; docs đủ trang/menu tiếng Việt, giữ locale khi chuyển mục; verify133/133 và HTTP19đường dẫn pass.
- [x] Mở citation đúng đoạn, tô sáng và ngữ cảnh; báo nguồn cũ không còn khớp, cô lập KB; kiểm thử offset Unicode và HTTP sau reindex.
- [x] Kiểm tra chất lượng văn bản local và trùng tài liệu cùng KB, hướng dẫn song ngữ; full verify140/140 pass.
- [x] Phân trang lịch sử chạy từ SQLite,10/20/50 dòng, Trước/Sau và tổng lượt; giữ chi tiết/hủy/làm mới, verify141/141 và live HTTP hai trang khác nhau.
- [x] Sửa P2 review PR1: citation cũ vẫn mở đúng kho sau khi đổi kho của trợ lý; xác minh Copilot chưa review do hết quota.
- [x] Import nhiều file có tiến độ theo công đoạn/số đoạn vector, xử lý lỗi từng file và ngắt kết nối; không báo thành công giả.
- [x] Cải thiện tìm nguồn nhiều tài liệu: giảm mục lục/tham khảo, loại đoạn trùng, Low dùng từ khóa khi khớp rõ;146tests pass và Qwen2.5 real4docs/825chunks sample7.492s/2citations.
- [x] Thêm Giải thích mở rộng trong chat: ví dụ AI tự tạo có nhãn, nguồn tài liệu tách riêng, gửi/tạo lại/lưu hội thoại;152tests pass và thử model local thực tế. Code minh họa chưa được chạy/kiểm thử.
- [x] Sửa6review Copilot PR1: source references, đủ nguồn mở rộng, bảo toàn chỉ số code, truy vấn không dấu, đọc1document và index lịch sử;159tests pass, backup trước migration4.
- [x] Sửa review mới về kiểm tra tài liệu trùng: fingerprint chuẩn hóa có index theo KB, migration5/reindex đồng bộ, không đọc toàn bộ kho mỗi lần; verify160/160 và HTTP dữ liệu thật pass.

## npm release readiness — 2026-12-08

- [x] Initial package metadata/docs preparation and external artifact smoke, verified Node24 build/lint/types/168tests.
- [x] Reject incomplete model pull streams with regression test.
- [ ] Complete full-source audit and remediate dependency/security findings in NPM_RELEASE_AUDIT.md.
- [ ] Verify scope ownership, licenses, Node22/24 OS matrix and controlled OIDC release configuration.

- [x] Provider body timeout and existing storage symlink regressions, verify170tests and external artifacts pass.
- [x] Compatible dependency updates reduce advisories to10 with0Critical.
- [x] Resolve remaining Zod/docs dependency advisories (remaining release gates tracked below).

- [x] Zod4/default-preserving updates and docs Vite override; dependency audit0; verify171tests.
- [x] External consumer smoke on Linux Node22.22.3 and Node24.22.3.
- [ ] Complete full-source/license review and remote Windows/macOS CI, scope/OIDC configuration.

- [x] Changesets plan, topological artifact validation and production license inventory.
- [x] Preserve original document on failed incremental replacement,172tests and external smoke pass.
- [x] Reconcile newer image/docs code through origin/codex/development3739171 (same tree as main3f2102b).
- [ ] Finish source/OS/release ownership gates.

- [x] Guard SDK SQLite close during background indexing and observe detached worker failures; two lifecycle regressions.
- [x] Verify final working changes on Linux Node22 and24:174tests/35files, build/lint/typecheck and13artifact consumer smoke on both runtimes.
- [x] Consolidate current audit evidence and preserve explicit unverified release gates.

- [x] Reproduce/fix migration stale snapshot and SQLite constructor handle leak.
- [x] Reproduce/fix foreign-KB vector writes and constrain native/JS semantic search joins.
- [x] Verify storage fixes on Node22/24:178tests/37files; rebuild13tarballs.
- [x] Khôi phục mục Tạo ảnh trên web local sau merge PR3 bằng build/restart; verify184/184, HTTP trang/bundle/API pass; ComfyUI chưa chạy.
- [x] Sửa URL docs không có đuôi .html (hướng dẫn tạo ảnh VI/EN); build/lint và7kiểm tra HTTP pass.

- [x] Move audit to codex/development, merge upstream, fix ComfyUI Zod4 integration;195tests on Node22/24.

- [x] Mitigate generated-image symlinks and prevent provider calls after early cancellation;198tests on Node22/24.

- [x] Inventory83production sources and263tracked text files; document static/manual coverage separately.
- [x] Inspect resolved production install hooks and actual baseline six-job remote CI; record missing npm authentication.
- [x] Bound stalled custom chat stream reads; verify cancellation/timeout release and actual artifact error/cancellation/native-load behavior.
- [x] Guard runtime/manifest version consistency during release packing;200tests on Linux Node22/24 and both artifact consumers pass.

- [x] Bound direct DOCX expansion before Mammoth; regression and Linux Node24 full verify pass (201tests).
- [x] Xác minh CI PR6 đủ6OS/Node jobs và tài khoản npm zinh8803; đổi scope cá nhân, áp dụng Changesets0.2.0 và đồng bộ runtime/Domain Pack mẫu.
- [ ] Hoàn tất kiểm tra artifact scope cá nhân và phát hành npm; audit toàn bộ source vẫn còn mục chưa đóng.
- [x] Kiểm thử candidate @zinh8803/*0.2.0:201tests/42files,13tarballs và cài consumer độc lập SDK/CLI/native/declarations pass.
- [x] Audit hồi quy cache và tham số SDK/CLI:11case fail trước sửa,15targeted tests pass sau sửa; chưa publish.

- [x] Hoàn tất review87production files; sửa cache/input/log/shutdown/FTS/UI race, verify215tests/46files, audit0advisories và13artifact consumer pass.
- [ ] Xác minh CI đúng commit audit cuối và publish npm sau khi đủ gate.

- [x] CI đúng audit commit eeac687 pass6/6;13tarballs dry-run pass.
- [ ] npm publish: chờ tài khoản xác thực2FA; lần publish đầu bị E403, registry vẫn404.

- [x] Publish13package @zinh8803/*0.2.0, xác minh SHA512 registry và cài thử npm cache mới: SDK/native/types/Lite/citation/cancellation/CLI help pass.
