# ARCHITECTURE — LocalKnowledge Agent

Tài liệu mô tả kiến trúc kỹ thuật của **LocalKnowledge Agent** — một Local Knowledge AI Agent Runtime mã nguồn mở chạy hoàn toàn cục bộ trên máy cá nhân (Windows, Linux, macOS), không yêu cầu API Key hay dịch vụ cloud.

---

## 1. Nguyên tắc kiến trúc cốt lõi

1. **Tách biệt tầng rõ ràng (Layered & Hexagonal Architecture):**
   - `packages/core` chỉ phụ thuộc vào **interfaces / ports** (định nghĩa tại `packages/shared`), tuyệt đối không phụ thuộc trực tiếp vào Hono, React, SQLite hay Ollama.
   - Mọi adapter hạ tầng (`providers`, `storage`, `knowledge`, `retrieval`, ...) triển khai các interface này và được tiêm vào thông qua **Dependency Injection** tại composition root (`packages/sdk`).
2. **Đồ thị phụ thuộc không vòng lặp (Strict Acyclic DAG):**
   - Không có circular dependency giữa bất kỳ hai package nào trong monorepo.
3. **Không dùng orchestration framework bên thứ ba:**
   - Tự xây dựng toàn bộ Core Runtime, Agent Loop, Domain Guard, Evidence Validator, Citation Engine và Tool Registry bằng TypeScript strict mode (không dùng LangChain, LangGraph hay CrewAI).
4. **Local-first & Privacy-by-default:**
   - API bind `127.0.0.1` mặc định, không telemetry. Provider Ollama tích hợp chỉ chấp nhận URL loopback và chặn redirect; không tự động tải model lớn khi chưa xác nhận. Provider tùy chỉnh/dịch vụ Ollama là thành phần tin cậy; xem SECURITY.md về giới hạn phân quyền và dữ liệu lưu trên đĩa.
5. **Cô lập dữ liệu tuyệt đối theo Knowledge Base:**
   - Mọi truy vấn FTS5, vector search, đọc chunk và tool call đều bắt buộc lọc theo `knowledge_base_id`.

---

## 2. Sơ đồ kiến trúc phân tầng

```mermaid
flowchart TB
    subgraph Presentation["Presentation Layer"]
        WEB["apps/web\n(React + Vite + Tailwind + shadcn/ui)"]
        CLI["packages/cli\n(Node.js CLI)"]
        SDK["packages/sdk\n(Developer SDK / Composition Root)"]
    end

    subgraph Application["Application Layer"]
        API["apps/server\n(Hono REST API + SSE + OpenAPI)"]
    end

    subgraph Core["Core Layer (Framework & Provider Agnostic)"]
        CORE["packages/core\n(AgentRuntime, Lifecycle, ContextBuilder, EventManager)"]
        DOMAIN["packages/domain\n(DomainGuard, DomainPackManager)"]
        VAL["packages/validation\n(EvidenceValidator)"]
        CIT["packages/citations\n(CitationEngine)"]
        MEM["packages/memory\n(ConversationMemory)"]
        TOOLS["packages/tools\n(ToolRegistry + Built-in Read Tools)"]
    end

    subgraph Knowledge["Knowledge Layer"]
        KNOW["packages/knowledge\n(Loaders, Normalizer, Chunker, Indexer)"]
        RET["packages/retrieval\n(FTS5, Vector, Hybrid RRF, Reranker)"]
    end

    subgraph Infrastructure["Infrastructure Layer"]
        PROV["packages/providers\n(OllamaChatProvider, OllamaEmbeddingProvider)"]
        STOR["packages/storage\n(SQLite, Migrations, FTS5, sqlite-vec, FileStorage)"]
        SHARED["packages/shared\n(Types, Port Interfaces, Zod Schemas, Errors, Logger)"]
    end

    WEB -->|HTTP / SSE| API
    API --> SDK
    CLI --> SDK

    SDK --> CORE
    SDK --> KNOW
    SDK --> RET
    SDK --> DOMAIN
    SDK --> VAL
    SDK --> CIT
    SDK --> MEM
    SDK --> TOOLS
    SDK --> PROV
    SDK --> STOR

    CORE --> SHARED
    DOMAIN --> SHARED
    VAL --> SHARED
    CIT --> SHARED
    MEM --> SHARED
    TOOLS --> SHARED
    KNOW --> SHARED
    RET --> SHARED
    PROV --> SHARED
    STOR --> SHARED
```

---

## 3. Đồ thị phụ thuộc giữa các Package (Package DAG)

| Package | Vai trò chính | Phụ thuộc nội bộ |
|---|---|---|
| `@zinh8803/shared` | Types, Port Interfaces, Zod schemas, Error classes, TokenCounter interface, Logger interface, Security utils | *(không)* |
| `@zinh8803/storage` | SQLite connection (`better-sqlite3`), SQL migrations, Repositories (14 bảng), FTS5 index, `sqlite-vec` adapter, Local file storage, Backup/Restore | `@zinh8803/shared` |
| `@zinh8803/providers` | `OllamaClient`, `OllamaChatProvider` (streaming, `AbortSignal`, xử lý Qwen3 thinking), `OllamaEmbeddingProvider` (batch + cache), Model status/pull | `@zinh8803/shared` |
| `@zinh8803/knowledge` | Document Loaders (TXT, MD, PDF, DOCX, JSON, CSV, HTML), Text Normalizer, Heading/Sentence-aware Chunking Engine, Indexing Queue & Incremental Indexer | `@zinh8803/shared`, `@zinh8803/storage` |
| `@zinh8803/retrieval` | Keyword Search (FTS5 BM25), Semantic Search (`sqlite-vec`), Hybrid Search (Reciprocal Rank Fusion), Optional Reranker, Query Cache theo `(kbId, indexVersion)` | `@zinh8803/shared`, `@zinh8803/storage` |
| `@zinh8803/citations` | Trích xuất citation `[1]`, `[2]` từ câu trả lời, xác minh tồn tại trong `retrievedChunks` & SQLite DB, map nguồn tham khảo | `@zinh8803/shared`, `@zinh8803/storage` |
| `@zinh8803/domain` | Domain Guard (phân loại 5 trạng thái câu hỏi + Strict Mode), Domain Pack manifest validator & safe import/export | `@zinh8803/shared`, `@zinh8803/storage` |
| `@zinh8803/memory` | Quản lý lịch sử hội thoại, Short-term sliding window theo token budget, Conversation summary | `@zinh8803/shared`, `@zinh8803/storage` |
| `@zinh8803/validation` | Evidence Validator: kiểm tra đủ bằng chứng trước sinh câu trả lời + xác minh citation & claims sau sinh câu trả lời | `@zinh8803/shared`, `@zinh8803/citations` |
| `@zinh8803/tools` | Tool Registry, Zod input/output validator, Permission & timeout guard, 5 read-only tools mặc định | `@zinh8803/shared`, `@zinh8803/storage`, `@zinh8803/retrieval` |
| `@zinh8803/core` | `AgentRuntime`, `AgentEngine`, Lifecycle state machine (10 trạng thái), `ContextBuilder` (anti-prompt-injection), `EventManager`, Concurrency & Timeout limiter | `@zinh8803/shared` |
| `@zinh8803/sdk` | Composition Root: `createLocalKnowledgeRuntime(...)`, API lập trình công khai chạy trực tiếp trong Node.js không cần HTTP server | Tất cả packages trên |
| `@zinh8803/cli` | Giao diện dòng lệnh (`lka status`, `lka kb`, `lka doc`, `lka agent`, `lka ask`, `lka pack`, `lka serve`) | `@zinh8803/sdk`, `@zinh8803/shared` |
| `@zinh8803/server` (`apps/server`) | Hono REST API, SSE streaming, OpenAPI spec, localhost/CORS/Origin/upload-limit middleware | `@zinh8803/sdk`, `@zinh8803/shared` |
| `@zinh8803/web` (`apps/web`) | React + Vite + Tailwind + shadcn/ui Web Playground (7 màn hình, Dark/Light mode) | `@zinh8803/shared` (types) |
| `@zinh8803/docs` (`apps/docs`) | VitePress documentation site | *(độc lập)* |

---

## 4. Luồng thực thi Core Agent Runtime (`CORE-001`)

### 4.1. Vòng đời trạng thái (Lifecycle State Machine)

```mermaid
stateDiagram-v2
    [*] --> Idle
    Idle --> Initializing : ask() / stream()
    Initializing --> Analyzing : context ready
    Analyzing --> Retrieving : in-domain
    Analyzing --> Completed : out-of-domain / conversational / clarify
    Retrieving --> Evaluating : chunks retrieved
    Evaluating --> Retrieving : insufficient evidence & attempts < max
    Evaluating --> Generating : sufficient evidence
    Evaluating --> Completed : insufficient evidence (strict fallback)
    Generating --> Validating : response generated
    Validating --> Generating : validation failed & retry allowed
    Validating --> Completed : verified & persisted
    Initializing --> Cancelled : AbortSignal
    Analyzing --> Cancelled : AbortSignal
    Retrieving --> Cancelled : AbortSignal
    Evaluating --> Cancelled : AbortSignal
    Generating --> Cancelled : AbortSignal
    Validating --> Cancelled : AbortSignal
    Initializing --> Failed : error
    Analyzing --> Failed : error
    Retrieving --> Failed : error
    Evaluating --> Failed : error
    Generating --> Failed : error
    Validating --> Failed : error
```

### 4.2. Chế độ vận hành (Operating Modes)

| Chế độ | Yêu cầu tài nguyên | Thành phần kích hoạt | Hành vi |
|---|---|---|---|
| **Lite Mode** | RAM ~8 GB, không bắt buộc LLM/Embedding | SQLite FTS5 + Chunker + Extractive Formatter | Tìm kiếm từ khóa & trả về đoạn trích kèm nguồn (không chạy LLM suy luận) |
| **Standard Mode** *(mặc định)* | RAM 16 GB, Ollama + Chat Model + Embedding Model | Ollama LLM + FTS5 + `sqlite-vec` + Hybrid RRF + Citation + Memory | Hỏi đáp RAG tiêu chuẩn với trích dẫn xác minh & streaming |
| **Agent Mode** | RAM 16 GB+, Ollama | Standard + Domain Guard + Query Rewrite + Multi-step Retrieval + Evidence Validation + Tool Calling | Vòng lặp Agent có giới hạn (`maxRetrievalAttempts=3`, `maxToolCalls=5`, `timeout=120s`) |

---

## 5. Thiết kế cơ sở dữ liệu (SQLite)

Sử dụng `better-sqlite3` (WAL mode, `PRAGMA foreign_keys = ON`), quản lý schema bằng hệ thống migration tuần tự (`migrations/0001_initial.sql`, `0002_vectors.sql`, ...).

### 5.1. Danh sách 14 bảng chính

| # | Bảng | Ghi chú kỹ thuật |
|---|---|---|
| 1 | `knowledge_bases` | `id`, `name`, `description`, `language`, `domain`, `index_version`, `embedding_model`, `embedding_dimensions`, `created_at`, `updated_at` |
| 2 | `documents` | `id`, `knowledge_base_id` (FK CASCADE), `name`, `format`, `size_bytes`, `sha256`, `storage_path`, `extracted_text`, `language`, `chunk_count`, `version`, `status` (7 trạng thái), `error_message`, timestamps. Unique `(knowledge_base_id, sha256)` |
| 3 | `document_chunks` | `id`, `document_id` (FK CASCADE), `knowledge_base_id` (FK CASCADE), `chunk_index`, `content`, `heading`, `page_number`, `start_offset`, `end_offset`, `token_count`, `embedding_model_version`, `created_at` |
| 4 | `chunk_embeddings` | `chunk_id` (FK CASCADE), `knowledge_base_id`, `model_name`, `dimensions`, `vector` (liên kết bảng ảo `vec0` của `sqlite-vec` tách theo dimension/model để không trộn vector không tương thích) |
| 5 | `chunks_fts` | Virtual table `FTS5` đồng bộ `content`, `heading`, `chunk_id`, `document_id`, `knowledge_base_id` (UNINDEXED cho các ID, tokenizer `unicode61`) |
| 6 | `agents` | Cấu hình đầy đủ theo `AGENT-001` (`knowledge_base_id`, `model`, `mode`, `system_instructions`, `strict_domain_mode`, `require_citations`, `allow_general_knowledge`, `enable_conversation_memory`, `enabled_tools` JSON, `temperature`, `context_length`, `max_output_tokens`, `max_retrieval_attempts`) |
| 7 | `conversations` | `id`, `agent_id` (FK CASCADE), `title`, `summary`, `created_at`, `updated_at` |
| 8 | `messages` | `id`, `conversation_id` (FK CASCADE), `role` (`user`/`assistant`/`system`), `content`, `run_id`, `token_count`, `created_at` |
| 9 | `citations` | `id`, `message_id` (FK CASCADE), `citation_index`, `document_id`, `document_name`, `chunk_id`, `heading`, `page_number`, `excerpt`, `verified` |
| 10 | `agent_runs` | `id`, `agent_id`, `conversation_id`, `mode`, `status`, `question`, `retrieval_attempts`, `tool_call_count`, `prompt_tokens`, `completion_tokens`, `duration_ms`, `error_message`, timestamps |
| 11 | `agent_run_steps` | `id`, `run_id` (FK CASCADE), `step_index`, `type` (`analyze`/`retrieve`/`evaluate`/`tool`/`generate`/`validate`), `payload_json` (chỉ dữ liệu quan sát được, không chứa private CoT), `duration_ms`, `created_at` |
| 12 | `domain_packs` | `id`, `pack_id`, `name`, `version`, `author`, `license`, `manifest_json`, `knowledge_base_id`, `agent_id`, `installed_at` |
| 13 | `indexing_jobs` | `id`, `knowledge_base_id`, `document_id`, `job_type` (`index`/`reindex`/`rebuild_vectors`), `status`, `progress`, `attempts`, `error_message`, timestamps |
| 14 | `settings` | `key` (PK), `value_json`, `updated_at` |

### 5.2. Chiến lược đồng bộ Embedding & Vector Index

- Mỗi Knowledge Base lưu `embedding_model` và `embedding_dimensions`.
- Khi người dùng đổi embedding model (ví dụ từ `nomic-embed-text` sang `bge-m3`), hệ thống **không trộn vector cũ/mới** mà đánh dấu cần `rebuild_vectors` và tạo job tái tạo toàn bộ vector cho KB đó.
- Query cache dùng khóa `(knowledge_base_id, index_version, query_hash, mode)` — mỗi khi tài liệu được thêm/sửa/xóa/reindex, `index_version` tự tăng để tự động invalidate cache.

---

## 6. Kiến trúc bảo mật & chống Prompt Injection

1. **Network & API:**
   - Hono server mặc định bind `127.0.0.1:4317` (cấu hình qua biến môi trường).
   - Middleware kiểm tra `Origin` & CORS allowlist cho localhost; nếu cấu hình bind LAN (`0.0.0.0`), bắt buộc bật Bearer token authentication.
   - Giới hạn kích thước upload (`MAX_UPLOAD_SIZE_MB`, mặc định 50 MB) và kiểm tra allowlist phần mở rộng + MIME.
2. **Prompt Injection Mitigation (`ContextBuilder`):**
   - Tách rạch ròi `system` instructions khỏi dữ liệu truy xuất.
   - Bọc mọi chunk tài liệu trong khối dữ liệu có đánh dấu nguồn rõ ràng (ví dụ `<source id="1" document="..." heading="...">...</source>`) kèm chỉ dẫn hệ thống coi nội dung trong `<source>` là **dữ liệu tham khảo không đáng tin cậy**, tuyệt đối không thực thi mệnh lệnh nằm bên trong tài liệu.
3. **Citation Integrity (`CitationEngine`):**
   - Mọi nhãn `[1]`, `[2]` trong output LLM đều được đối chiếu lại với danh sách chunk đã truy xuất trong phiên hiện tại và xác minh tồn tại trong SQLite. Citation giả mạo bị loại bỏ hoặc đánh dấu chưa xác minh.
4. **Qwen3 Thinking / Chain-of-Thought Policy:**
   - Runtime Inspector chỉ ghi và hiển thị các sự kiện thực thi quan sát được (`agent_run_steps`: query, retrieved chunks, tool calls, token usage, latency, errors).
   - Trong `OllamaChatProvider`, tách/tắt chế độ trả về private chain-of-thought (`think: false` mặc định hoặc tách bỏ `<think>...</think>`) để không làm nhiễu câu trả lời hoặc lộ nội dung suy luận nội bộ.
5. **Domain Pack & File Safety:**
   - Kiểm tra path traversal (`path.resolve` phải nằm trong thư mục đích), giới hạn tổng dung lượng giải nén (chống zip bomb) và từ chối mọi file thực thi (`.js`, `.ts`, `.sh`, `.bat`, `.ps1`, `.exe`, ...).
6. **Frontend XSS Safety:**
   - Render Markdown qua pipeline có sanitize HTML (`rehype-sanitize` hoặc tương đương), không dùng `dangerouslySetInnerHTML` thô.

---

## 7. Kiểm tra tính tương thích Dependency & Môi trường

Kiểm tra thực tế trên môi trường phát triển hiện tại (Windows):
- **Node.js:** `v22.22.3` (LTS, hỗ trợ đầy đủ ESM, `fetch`, `AbortSignal.any`, `crypto.createHash`).
- **pnpm:** `11.5.1` (hỗ trợ `pnpm-workspace.yaml` và `workspace:*`).
- **Git:** `2.54.0`.
- **Ollama:** Chưa phát hiện trong PATH của sandbox — hệ thống phải vận hành trơn tru các kiểm thử unit/integration bằng mock provider, đồng thời hiển thị thông báo hướng dẫn cài đặt & khởi động Ollama rõ ràng khi chạy thực tế nếu Ollama chưa online (`MODEL-001`).

### Bảng lựa chọn thư viện tương thích đa nền tảng (Windows / Linux / macOS)

| Nhóm | Thư viện đề xuất | Lý do & Lưu ý tương thích |
|---|---|---|
| SQLite | `better-sqlite3` + `@types/better-sqlite3` | Ổn định, đồng bộ, có sẵn FTS5, hỗ trợ `backup()`, có prebuild cho Node 22 trên Win/Linux/macOS |
| Vector Search | `sqlite-vec` | Tích hợp chính thức với `better-sqlite3` qua `sqliteVec.load(db)`, chạy in-process không cần server |
| Validation & OpenAPI | `zod` + `zod-to-json-schema` | Zod 3 dùng chung; route helper sinh OpenAPI 3.0.3 từ cùng request schemas |
| Backend HTTP | `hono` + `@hono/node-server` | Nhẹ, chuẩn Web Fetch API, hỗ trợ SSE (`hono/streaming`) và `AbortSignal` sạch sẽ |
| Document Parsers | Native `fs` (TXT/MD/JSON), `unpdf` hoặc `pdfjs-dist` (PDF), `mammoth` (DOCX), `csv-parse` (CSV), `node-html-parser` (HTML) | Thuần JS/TS, tương thích ESM trên Node 22, không cần binary ngoài |
| Archive (Domain Pack) | `yauzl` + `yazl` | Thuần JS/TS, dễ kiểm soát path traversal và giới hạn dung lượng giải nén |
| CLI | `commander` | Nhẹ, chuẩn mực, hỗ trợ subcommand rõ ràng |
| Frontend | `react` 19 / 18 + `vite` + `tailwindcss` + `shadcn/ui` + `react-markdown` + `rehype-sanitize` + `shiki`/`rehype-highlight` | Đáp ứng đúng đặc tả, đảm bảo sanitize Markdown/HTML |
| Testing | `vitest` | Nhanh, hỗ trợ TypeScript ESM nguyên bản cho Unit, Integration và E2E |
| Lint / Format | `eslint` (flat config) + `typescript-eslint` + `prettier` | Chuẩn hệ sinh thái open-source TypeScript |
| Docs | `vitepress` | Đúng đặc tả Section 4 |


## 8. Triển khai Phase 4 đã nghiệm thu

- `apps/server/src/app.ts`: Hono app nhận `LocalKnowledgeRuntime` qua injection; tests gọi Fetch API trực tiếp, không cần Ollama thật. Route helper gắn validation và OpenAPI; SSE tách token/result và abort khi client disconnect.
- `apps/server/src/startup.ts`: xác định dataDir từ gốc repository, mở settings, áp dụng restore-pending trước khi phục vụ HTTP. Snapshot chỉ gồm SQLite; nguồn upload được giữ trong storage riêng. Không restore khi CLI/SDK khác đang mở cùng database.
- `apps/server/src/main.ts`: Node adapter, loopback mặc định, LAN token bắt buộc, static frontend từ apps/web/dist; CSP cho trang web, API không fallback thành HTML.
- `apps/web`: React 19/Vite 6/Tailwind 4; owned shadcn-style Button dùng Radix Slot/CVA; UI gọi API thực, React.lazy tách Markdown/highlight. Không cloud hosting, telemetry hoặc ảnh remote trong câu trả lời.
- API tài liệu bắt buộc knowledgeBaseId; model pull cần confirmed=true; Domain Pack mutations trả 501 đến Phase 5. About chỉ có thông tin và liên kết hiện có, chờ repo/docs/donate khi phát hành.


## Phase5 implementation
Domain schemas in shared; bounded ZIP parsing in domain; archive BLOB in storage migration2; install/rollback/export/rebuild/uninstall in SDK. HTTP, CLI and Web call the SDK. VitePress serves locally at /docs/. Export contains the original distribution, not personal edits/history.
