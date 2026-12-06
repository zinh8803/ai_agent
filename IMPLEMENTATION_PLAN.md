# IMPLEMENTATION PLAN — LocalKnowledge Agent

Kế hoạch triển khai chi tiết theo 5 phase dựa trên đặc tả [feature.md](./feature.md) và thiết kế [ARCHITECTURE.md](./ARCHITECTURE.md).

> **Quy tắc thực thi bắt buộc:**
> - Triển khai tuần tự từng phase — **chỉ chuyển sang phase tiếp theo sau khi phase hiện tại đạt đầy đủ kiểm thử (`lint`, `typecheck`, `test`, `build`) và nghiệm thu ổn định**.
> - TypeScript `strict: true`, không dùng `any` thiếu lý do, tách biệt interface và implementation, không dùng dữ liệu giả thay thế nghiệp vụ.
> - Cập nhật trạng thái trong [TASKS.md](./TASKS.md) sau từng cột mốc.

---

## Tổng quan lộ trình 5 Phase

```mermaid
flowchart LR
    P1["Phase 1\nCore MVP\n(CLI + FTS5 + Ollama + Citation)"]
    P2["Phase 2\nKnowledge Engine\n(Vector + Hybrid + PDF/DOCX + Jobs)"]
    P3["Phase 3\nAgent Intelligence\n(Domain Guard + Loop + Validation + Tools + Memory)"]
    P4["Phase 4\nWeb Application\n(Hono REST API + React Playground)"]
    P5["Phase 5\nOpen Source Release\n(SDK + Domain Pack + Docs + CI + Benchmark)"]

    P1 --> P2 --> P3 --> P4 --> P5
```

---

## Phase 1 — Core MVP (Mục tiêu đầu tiên)

**Mục tiêu nghiệm thu:** Một Runtime chạy ổn định qua CLI có thể khởi tạo Knowledge Base, import tài liệu TXT/Markdown, tìm kiếm FTS5, gọi Ollama local (hoặc chạy Lite Mode nếu không dùng LLM), stream câu trả lời kèm citation xác minh được `[1]`, `[2]` và hỗ trợ hủy phiên xử lý (`AbortSignal`).

### Phạm vi công việc
1. **Khởi tạo Monorepo & Tooling:**
   - Cấu trúc `pnpm-workspace.yaml`, `package.json` gốc, `tsconfig.base.json` (`strict: true`, `noUncheckedIndexedAccess: true`), `vitest.config.ts`, ESLint + Prettier, `.env.example`, `.gitignore`.
   - Khởi tạo khung các package Phase 1: `shared`, `storage`, `providers`, `knowledge`, `retrieval`, `citations`, `core`, `sdk`, `cli`.
2. **`packages/shared` (Contracts & Utilities):**
   - Định nghĩa toàn bộ domain entities & port interfaces (`ChatProvider`, `EmbeddingProvider`, `KnowledgeRepository`, `ChunkRepository`, `Retriever`, `CitationEngine`, `EventBus`, `TokenCounter`, `Logger`).
   - Zod schemas cho config & input validation, custom error hierarchy (`OllamaUnavailableError`, `ModelNotFoundError`, `KnowledgeBaseNotFoundError`, `ValidationError`, `ExecutionCancelledError`), deterministic token estimator hỗ trợ tiếng Việt & tiếng Anh.
3. **`packages/storage` (SQLite + Migrations + FTS5):**
   - Kết nối `better-sqlite3` (WAL mode, foreign keys ON), migration runner tuần tự.
   - Migration `0001_initial.sql` tạo các bảng lõi: `knowledge_bases`, `documents`, `document_chunks`, `chunks_fts` (FTS5), `agents`, `conversations`, `messages`, `citations`, `agent_runs`, `agent_run_steps`, `indexing_jobs`, `domain_packs`, `settings`.
   - Repositories với transaction, cascade delete và **bắt buộc cô lập `knowledge_base_id`** trên mọi truy vấn.
   - Local file storage quản lý file upload an toàn (chặn path traversal).
4. **`packages/providers` (Ollama Provider — `MODEL-001`):**
   - `OllamaClient` dùng `fetch` + `AbortSignal` + timeout có cấu hình.
   - Kiểm tra kết nối/health Ollama, liệt kê model đã cài, kiểm tra model info, streaming chat completion, cơ chế `pullModel` chỉ chạy khi có xác nhận tường minh.
   - Xử lý an toàn output của Qwen3 (`qwen3:4b`, `qwen3:1.7b`) để không rò rỉ private chain-of-thought.
   - Thông báo lỗi & hướng dẫn cài đặt/khởi động rõ ràng khi Ollama không khả dụng.
5. **`packages/knowledge` (TXT/MD Loader & Chunking Engine — `DOC-001`, `KNOW-001`):**
   - Loader cho `.txt` và `.md` (trích xuất heading hierarchy).
   - Text Normalizer (chuẩn hóa Unicode NFC cho tiếng Việt, line endings, whitespace).
   - SHA-256 checksum & kiểm tra trùng lặp trong cùng KB.
   - Chunking Engine mặc định `chunkSize=512`, `overlap=64`, ưu tiên cắt theo heading -> paragraph -> sentence, lưu đủ metadata (`heading`, `start_offset`, `end_offset`, `token_count`).
   - Pipeline indexing đồng bộ với cập nhật trạng thái (`Pending` -> `Parsing` -> `Chunking` -> `Indexing` -> `Ready`/`Failed`).
6. **`packages/retrieval` (FTS5 Keyword Search — `KNOW-002`):**
   - Truy vấn SQLite FTS5 + BM25, chuẩn hóa câu hỏi tiếng Việt/Anh (escape ký tự đặc biệt FTS5), lọc chặt theo `knowledge_base_id`, trả về top K chunk kèm điểm xếp hạng.
7. **`packages/citations` (`CORE-004`):**
   - Gán nhãn nguồn `[1]`, `[2]`, ... vào context prompt.
   - Parse citation trong câu trả lời và xác minh ngược với tập retrieved chunks & SQLite DB; loại bỏ/đánh dấu citation không hợp lệ.
8. **`packages/core` (Core Runtime & Basic RAG — `CORE-001`):**
   - Lifecycle state machine cơ bản (`Idle` -> `Initializing` -> `Retrieving` -> `Generating` -> `Validating` -> `Completed`/`Failed`/`Cancelled`).
   - `ContextBuilder` bảo vệ chống prompt injection (tách system prompt và dữ liệu nguồn).
   - Hỗ trợ **Lite Mode** (FTS5 extractive, không cần LLM) và **Standard Mode** (RAG + Ollama streaming).
   - Hỗ trợ `AbortSignal` cancellation và `EventManager`.
9. **`packages/sdk` (Minimal Wiring) & `packages/cli`:**
   - Composition root kết nối các package qua DI.
   - Các lệnh CLI: `status` (kiểm tra Ollama & models), `kb create/list/delete`, `doc import/list/delete`, `agent create/list`, `ask` (hỗ trợ `--stream`, `--lite`, `--kb`, `--agent`, hủy bằng Ctrl+C).
10. **Kiểm thử & Tài liệu Phase 1:**
    - Unit tests: Chunking Engine, FTS5 query sanitizer, Citation verification, ContextBuilder, Agent Lifecycle, Cancellation.
    - Integration tests: SQLite Storage + cascade delete + KB isolation, Document Indexing pipeline, Ollama Provider (mock HTTP server), CLI end-to-end flow.
    - Tạo `README.md` cơ bản hướng dẫn cài đặt & chạy Phase 1.

### Cổng kiểm soát kết thúc Phase 1 (Exit Gate)
- [x] `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build` đều pass 100% (`pnpm verify`).
- [x] Chạy được luồng CLI: tạo KB -> import `.md`/`.txt` -> tạo Agent -> hỏi đáp streaming kèm `[1]` citation xác minh được -> xóa tài liệu không còn truy xuất được.
- [x] Kiểm chứng báo lỗi thân thiện khi Ollama chưa chạy và chạy thành công Lite Mode không cần Ollama.

---

## Phase 2 — Knowledge Engine

**Mục tiêu nghiệm thu:** Hoàn thiện tầng tri thức với Semantic Search (`sqlite-vec` + BGE-M3), Hybrid Search (RRF), hỗ trợ đầy đủ 7 định dạng tài liệu, incremental indexing và hàng đợi `indexing_jobs`.

### Phạm vi công việc
1. **Embedding Provider (`packages/providers`):**
   - `OllamaEmbeddingProvider` hỗ trợ `bge-m3` (cấu hình được), batch embedding, embedding cache theo hash nội dung + model version, hỗ trợ `AbortSignal` và timeout.
2. **Vector Store (`packages/storage`):**
   - Tích hợp `sqlite-vec` (tải extension an toàn; fallback duyên dáng sang Lite/FTS5 nếu tắt vector mode).
   - Quản lý vector theo `(knowledge_base_id, embedding_model, dimensions)`.
   - Cơ chế phát hiện thay đổi embedding model và bắt buộc rebuild vector index — tuyệt đối không trộn vector khác model.
3. **Hybrid Retrieval & Reranking (`packages/retrieval`):**
   - Triển khai `SemanticRetriever` (`sqlite-vec` cosine/L2 distance).
   - Triển khai `HybridRetriever` kết hợp Keyword + Semantic bằng **Reciprocal Rank Fusion (RRF)** (`candidateCount=20`, `topK=5`, loại trùng chunk).
   - Interface `Reranker` (tùy chọn bật/tắt) và ngưỡng `relevanceThreshold` có thể cấu hình.
   - Query cache gắn với `(knowledge_base_id, index_version)`.
4. **Mở rộng Document Loaders (`packages/knowledge`):**
   - PDF có text layer (lưu `page_number` cho từng chunk).
   - DOCX (`mammoth`).
   - JSON, CSV, HTML (strip scripts/styles, chỉ trích xuất text có cấu trúc).
   - Xác thực định dạng, giới hạn kích thước, ghi nhận lỗi chi tiết & cho phép retry.
5. **Incremental Indexing & Background Queue (`packages/knowledge`):**
   - Quản lý `indexing_jobs` trong SQLite (không dùng Redis/broker).
   - Hàng đợi chạy nền có giới hạn concurrency, theo dõi tiến độ từng bước (`Pending` -> `Ready`/`Failed`), hỗ trợ reindex từng tài liệu và rebuild toàn bộ KB.
6. **Kiểm thử Phase 2:**
   - Integration tests cho `sqlite-vec`, Hybrid Search RRF, KB isolation trên cả FTS5 và Vector, PDF/DOCX/JSON/CSV/HTML loaders, incremental indexing & rebuild khi đổi embedding model.

### Cổng kiểm soát kết thúc Phase 2
- [x] `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build` pass (`pnpm verify`).
- [x] Hybrid Search đạt chất lượng tốt hơn đơn lẻ trên tập test tiếng Việt & tiếng Anh (kết hợp từ đồng nghĩa Semantic + mã lỗi/thuật ngữ chính xác FTS5).
- [x] Xóa tài liệu xóa sạch `document_chunks`, `chunks_fts` và `chunk_embeddings`.

---

## Phase 3 — Agent Intelligence

**Mục tiêu nghiệm thu:** Hoàn thiện trí tuệ Agent theo chuẩn Agent Mode: Domain Guard, Query Rewrite, Multi-step Retrieval Loop, Evidence Validation, Tool Registry (5 read-only tools), Conversation Memory và AI Evaluation Harness.

### Phạm vi công việc
1. **Domain Guard (`packages/domain` — `CORE-002`):**
   - Phân loại câu hỏi thành 5 nhóm: `in_domain`, `out_of_domain`, `ambiguous`, `insufficient_knowledge`, `conversational`.
   - Áp dụng `strict_domain_mode`: từ chối lịch sự đúng mẫu khi ngoài lĩnh vực, yêu cầu làm rõ khi mơ hồ, thông báo thiếu dữ liệu khi KB không có bằng chứng.
2. **Evidence Validation (`packages/validation` — `CORE-003`):**
   - **Pre-generation:** Kiểm tra có chunk phù hợp hay không, xác minh nguồn thuộc đúng KB, phát hiện mâu thuẫn cơ bản giữa các đoạn tài liệu.
   - **Post-generation:** Kiểm tra citation ID tồn tại và thuộc tập retrieved chunks, kiểm tra các khẳng định chính có nguồn hỗ trợ; đánh dấu nội dung chưa xác minh hoặc fallback về trạng thái thiếu bằng chứng.
3. **Tool Registry (`packages/tools` — `TOOL-001`):**
   - Registry thống nhất với `name`, `description`, `inputSchema` (Zod), `outputSchema`, `execute`, `timeoutMs`, `permission`.
   - Chỉ cho phép Agent gọi tool nằm trong `agent.enabledTools`; mọi input đều validate bằng Zod trước khi chạy.
   - 5 công cụ mặc định (read-only): `search_knowledge`, `read_document`, `get_document_section`, `search_glossary`, `get_document_metadata`.
   - Không có tool shell/ghi file tùy ý/truy cập Internet.
4. **Conversation Memory (`packages/memory` — `CHAT-001`):**
   - Lưu/đọc cuộc hội thoại, đặt tên, xóa, export (JSON/Markdown), regenerate, stop generation.
   - Short-term memory window giới hạn theo số tin nhắn và token budget.
   - Conversation summary cho hội thoại dài.
   - Không bao giờ tự động đưa nội dung chat vào Knowledge Base.
5. **Agent Loop & Runtime Observability (`packages/core`):**
   - Vòng lặp Agent Mode đầy đủ: Analyze -> Domain Guard -> Query Rewrite -> Multi-step Retrieve -> Evidence Evaluate -> Tool Calls -> Generate -> Validate.
   - Áp đặt giới hạn cứng: `maxRetrievalAttempts=3`, `maxToolCalls=5`, `maxExecutionTimeMs=120000`, `concurrency=1` (cấu hình được), chống vòng lặp vô hạn.
   - Ghi lại `agent_runs` và `agent_run_steps` + phát sự kiện realtime qua `EventManager`.
6. **AI Evaluation Harness (`tests/eval/`):**
   - Tập câu hỏi chuẩn có đáp án & citation mẫu (tiếng Việt + tiếng Anh).
   - Đo `Retrieval Recall@K`, `Citation correctness`, `Out-of-domain rejection`, `Insufficient evidence handling`, `Response latency`, `Peak RAM usage`.

### Cổng kiểm soát kết thúc Phase 3
- [x] Unit tests cho Domain Guard, Evidence Validator, Tool Registry, Agent Loop bounds, Memory token budget.
- [x] Integration tests cho Agent Mode, Tool calling, Cancellation giữa chừng.
- [x] Evaluation harness chạy được và xuất báo cáo định lượng (không dựa vào LLM self-confidence).

---

## Phase 4 — Web Application & REST API

**Mục tiêu nghiệm thu:** Cung cấp Hono REST API đầy đủ tài liệu OpenAPI và Web Playground hiện đại (Dark/Light Mode) với 7 màn hình hoạt động trọn vẹn trên local.

### Phạm vi công việc
1. **REST API Server (`apps/server` — Section 22):**
   - Triển khai đủ 8 nhóm endpoint:
     - **System:** `/api/health`, `/api/system/info`, `/api/system/settings` (GET/PATCH), backup/restore.
     - **Models:** `/api/models`, `/api/models/status`, `/api/models/test`, `/api/models/pull` (có xác nhận rõ ràng, stream progress).
     - **Knowledge Bases:** CRUD + rebuild index + indexing status + search playground.
     - **Documents:** list, multipart upload, detail, delete, reindex, chunks preview.
     - **Agents:** CRUD + `/ask` + `/stream` (SSE với abort khi client ngắt kết nối).
     - **Conversations:** CRUD + messages + export + regenerate.
     - **Runtime:** `/api/runs`, `/api/runs/:id`, `/api/runs/:id/steps`, `/api/runs/:id/cancel`.
     - **Domain Packs:** endpoints cơ bản sẵn sàng nối với Phase 5.
   - Validation toàn diện bằng Zod, chuẩn hóa Error Envelope `{ error: { code, message, details } }`.
   - Sinh tài liệu OpenAPI (`/api/openapi.json`).
   - Bảo mật: bind `127.0.0.1`, Origin/CORS guard, giới hạn kích thước upload, cơ chế auth tùy chọn khi bật chế độ LAN.
2. **Web Playground (`apps/web` — Section 23):**
   - Thiết lập React + Vite + Tailwind CSS + shadcn/ui + Dark/Light Mode + chuyển đổi ngôn ngữ VI/EN.
   - 7 màn hình:
     1. **Dashboard:** Trạng thái Ollama, model hiện hành, số lượng Agent/KB/Tài liệu, RAM usage, runtime status.
     2. **Chat:** Chọn Agent, streaming response, Markdown + syntax highlighting (đã sanitize XSS), citation badges `[1]`, `[2]` mở side-drawer xem đoạn trích nguồn, Stop generation, Regenerate, Copy, lịch sử hội thoại.
     3. **Knowledge Base:** Danh sách KB, kéo-thả upload tài liệu, Document preview, Indexing progress realtime, Chunk preview, Search playground (Keyword/Semantic/Hybrid), Reindex, Delete.
     4. **Agent Builder:** Form tạo/sửa Agent đầy đủ cấu hình (KB, model, mode, system instructions, strict domain mode, citations, retrieval settings, tool permissions).
     5. **Runtime Inspector:** Execution ID, status, retrieval queries, retrieved chunks, tool calls, token usage, duration, errors — **không hiển thị private chain-of-thought**.
     6. **Settings:** Ollama URL, Chat/Embedding model (kèm nút pull có hộp thoại xác nhận), context length, storage path, runtime limits, theme, language, backup/restore.
     7. **About:** Thông tin dự án, MIT License, GitHub repo, docs, donate, contributors.
3. **Kiểm thử Phase 4:**
   - Integration tests cho toàn bộ REST API & SSE cancellation.
   - E2E tests (Tạo KB -> Upload -> Index -> Tạo Agent -> Hỏi đáp -> Xác minh citation -> Xóa tài liệu -> Kiểm tra không còn truy xuất).
   - Security tests (XSS sanitize, CORS/Origin, upload limit, path traversal, KB isolation).

### Cổng kiểm soát kết thúc Phase 4

Nghiệm thu ngày 2026-12-04: `pnpm verify` pass 17 suites / 61 tests. Browser QA trên 7 màn hình, hai theme/ngôn ngữ và viewport mobile. Domain Pack là stub Phase 5; About chưa có repo/donate URL chính thức. Backup/restore là SQLite snapshot, không đóng gói file nguồn.
- [x] Toàn bộ API pass integration tests và có OpenAPI spec hợp lệ.
- [x] Web Playground build sạch, vận hành mượt ở cả Dark/Light Mode và tiếng Việt/Anh.

---

## Phase 5 — Open Source Release

**Mục tiêu nghiệm thu:** Đóng gói hoàn chỉnh cho cộng đồng mã nguồn mở: Developer SDK độc lập, Domain Pack System an toàn, VitePress Docs, Examples, CI/CD đa nền tảng và benchmark thực tế.

### Phạm vi công việc
1. **Developer SDK hoàn chỉnh (`packages/sdk` — Section 25):**
   - Xuất public API sạch sẽ cho Node.js (không phụ thuộc Web UI hay HTTP server):
     - Khởi tạo Runtime, đăng ký Custom Provider, tạo KB, import tài liệu, tạo Agent, `ask` / `stream`, đăng ký custom tool, import Domain Pack, subscribe runtime events, hủy execution qua `AbortSignal`.
   - Chuẩn bị exports & TypeScript `.d.ts` sẵn sàng phát hành npm packages.
2. **Domain Pack System (`packages/domain` — `PACK-001`):**
   - Hỗ trợ đầy đủ cấu trúc chuẩn (`manifest.json`, `instructions.md`, `knowledge/`, `glossary.json`, `policies.json`, `LICENSE`).
   - Validate manifest (Zod), kiểm tra runtime compatibility, import/export, install/uninstall, rebuild index.
   - Kiểm tra bảo mật nghiêm ngặt: chặn executable scripts, path traversal, zip bomb, kiểm tra allowlist file.
   - Tạo `domain-packs/example/` mẫu hoàn chỉnh.
3. **Tài liệu & Ví dụ (`apps/docs`, `examples/`):**
   - Website tài liệu bằng VitePress (Quickstart, Architecture, CLI, REST API, SDK, Domain Packs, Security, Troubleshooting).
   - Các dự án mẫu trong `examples/` (SDK standalone, custom tool, Domain Pack).
4. **OSS Governance, CI/CD & Benchmark:**
   - Files: `LICENSE` (MIT), `CONTRIBUTING.md`, `SECURITY.md`, `CHANGELOG.md`, `.github/FUNDING.yml`, `README.md` hoàn chỉnh.
   - `.github/workflows/ci.yml`: Chạy lint, typecheck, unit/integration tests và build trên ma trận Windows, Linux, macOS.
   - `scripts/benchmark.ts`: Đo peak RAM và response latency thực tế cho **Lite Mode (mục tiêu 8 GB RAM)** và **Standard Mode (mục tiêu 16 GB RAM)** trước khi công bố cấu hình tối thiểu.
5. **Nghiệm thu cuối cùng theo Section 29:**
   - Rà soát và kiểm chứng 100% 20 tiêu chí nghiệm thu MVP.

---

## Quản lý rủi ro & Giảm thiểu

| Rủi ro | Ảnh hưởng | Biện pháp giảm thiểu |
|---|---|---|
| Native addon (`better-sqlite3`, `sqlite-vec`) lỗi build trên Windows | Cao | Sử dụng phiên bản có prebuilt binaries cho Node 22; kiểm thử sớm ngay từ Phase 1 & Phase 2; cho phép tắt vector mode (Lite Mode) nếu thiếu extension |
| Qwen3 sinh thẻ `<think>` làm rối câu trả lời hoặc lộ CoT | Trung bình | Xử lý tường minh ở `OllamaChatProvider` (`think: false` mặc định + strip `<think>` an toàn), không lưu CoT vào `agent_run_steps` |
| Ngôn ngữ tiếng Việt bị phân tách kém trong FTS5 hoặc token count sai | Trung bình | Chuẩn hóa Unicode NFC, cấu hình tokenizer `unicode61`, viết test riêng cho tiếng Việt có dấu và câu hỏi hỗn hợp Anh-Việt |
| Model local bị chậm hoặc OOM trên máy RAM 8–16 GB | Cao | Lazy loading model, mặc định `concurrency=1`, giới hạn context length & retrieval attempts, cung cấp Lite Mode & `qwen3:1.7b`, benchmark thực tế ở Phase 5 |
| Prompt injection từ tài liệu người dùng upload | Cao | Cách ly dữ liệu nguồn trong XML/delimiter blocks, cảnh báo hệ thống trong `ContextBuilder`, luôn xác minh citation ID từ SQLite DB |


### Phase5 local release status (2026-12-05)
SDK/Domain Packs/examples/docs/OSS files implemented; 77 tests pass, 13 tarballs and isolated consumer pass. See RELEASE_CHECKLIST.md for Section29 evidence and pending remote CI/8–16GB hardware/visual QA gates. No public deployment requested.
