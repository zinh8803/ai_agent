# LocalKnowledge Agent

## Tạo ảnh AI local

Mở mục **Tạo ảnh** tại `/images` để nhập mô tả, chọn checkpoint local, xem và tải PNG.
Chức năng cần **ComfyUI chạy riêng** ở `127.0.0.1:8188` cùng checkpoint SD1.x/SDXL `.safetensors` tương thích;
ứng dụng không tự cài engine hoặc tải model. Máy không có GPU phù hợp có thể dùng CPU nhưng chậm, chưa có benchmark tốc độ.
Xem [hướng dẫn tiếng Việt](apps/docs/vi/image-generation.md) về cài đặt, giới hạn, lưu trữ và bảo mật.

**Open Source Local Knowledge AI Agent Runtime** — chạy hoàn toàn cục bộ trên máy tính cá nhân (Windows, Linux, macOS), sử dụng **SQLite FTS5** và **Ollama** mà không yêu cầu API Key, Docker hay dịch vụ đám mây.

- **License:** MIT
- **Ngôn ngữ hỗ trợ:** Tiếng Việt & Tiếng Anh
- **Trạng thái hiện tại:** Hoàn thành Phase 1–4: Runtime/CLI, Knowledge Engine, Agent Intelligence, REST API và Web Playground. Phase 5 đã có SDK/Domain Packs/docs và bản phát hành local; trạng thái nghiệm thu chi tiết xem RELEASE_CHECKLIST.md.

---

## Yêu cầu hệ thống

- **Node.js:** `>= 22.13.0` (đã kiểm thử trên `v22.22.3`)
- **pnpm:** `11.5.1` (đã kiểm thử trên `11.5.1`)
- **Ollama** *(khuyến nghị cho Standard Mode; không bắt buộc nếu dùng Lite Mode)*:
  - Tải tại: https://ollama.com/download
  - Khởi động dịch vụ: `ollama serve`
  - Tải model gợi ý:
    - Máy RAM 16 GB: `ollama pull qwen3:4b`
    - Máy RAM 8 GB: `ollama pull qwen3:1.7b`

---

## Cài đặt & Build

```bash
pnpm install
pnpm build
```

Kiểm tra trạng thái hệ thống và kết nối Ollama:

```bash
pnpm lka status
```

---

## Chạy Web Playground và REST API

Sau `pnpm install` và `pnpm build`, chạy từ thư mục repository:

```bash
pnpm start
```

Mở [LocalKnowledge Playground](http://127.0.0.1:4317). Server phục vụ cả API và frontend build. Dữ liệu mặc định nằm trong `.lka-data/` ở gốc repository, dùng chung với CLI chạy từ gốc. Có 7 màn hình: Dashboard, Chat, Knowledge Base, Agent Builder, Runtime Inspector, Settings, About; hỗ trợ VI/EN và Dark/Light.

Luồng sử dụng: tạo Knowledge Base → upload tài liệu → tạo Agent chọn KB → Chat → bấm citation để kiểm tra trích đoạn. Chọn **Lite Mode** và KB không cấu hình embedding để chạy hoàn toàn không cần Ollama. Standard/Agent Mode cần model đã cài trong Ollama. Việc tải model chỉ bắt đầu sau xác nhận tại Settings.

Phát triển với hai terminal (chạy `pnpm build` trước để có các workspace dependency):

```bash
pnpm dev:server
pnpm dev:web
```

Vite chạy tại [127.0.0.1:5173](http://127.0.0.1:5173), proxy `/api` về cổng 4317. Nếu đổi cổng API khi phát triển, cập nhật proxy trong `apps/web/vite.config.ts`.

### Cấu hình và dữ liệu

`.env.example` là danh sách tham khảo, không tự động nạp `.env`. Đặt biến môi trường trong shell trước khi khởi động, ví dụ PowerShell:

```powershell
$env:LKA_DATA_DIR = 'D:\LocalKnowledgeData'
$env:LKA_SERVER_PORT = '4317'
pnpm start
```

- `LKA_SERVER_HOST` mặc định `127.0.0.1`; `LKA_SERVER_PORT` mặc định `4317` (vẫn nhận alias `LKA_HOST`/`LKA_PORT`).
- `LKA_DATA_DIR`: đường dẫn tuyệt đối hoặc tương đối từ gốc repository đối với server; CLI/SDK giải đường dẫn tương đối từ working directory.
- `LKA_OLLAMA_BASE_URL`, `LKA_DEFAULT_CHAT_MODEL`, `LKA_DEFAULT_EMBEDDING_MODEL`: giá trị ban đầu; cấu hình đã lưu trong Settings được ưu tiên. URL Ollama chỉ chấp nhận loopback (`127.0.0.1`, `localhost`, `[::1]`), không có path/query/credentials; URL máy khác và redirect bị từ chối để bảo vệ tài liệu/câu hỏi.
- Model/URL/runtime limits lưu tại Settings có hiệu lực sau khởi động lại. Chat model và context length là mặc định cho **Agent mới**; sửa Agent hiện có ở Agent Builder. Theme/language lưu riêng trong trình duyệt.
- `LKA_ALLOWED_ORIGINS`: danh sách origin chính xác, phân cách dấu phẩy; mặc định chỉ localhost/127.0.0.1 ở cổng API và 5173.
- Bind ngoài loopback bắt buộc `LKA_AUTH_TOKEN` ngẫu nhiên ít nhất 24 ký tự và origin LAN tin cậy trong allowlist. Nhập cùng token vào Settings của trình duyệt; token chỉ lưu trong sessionStorage. Dùng mạng tin cậy hoặc HTTPS reverse proxy nếu cần bảo vệ token trên đường truyền.

### Backup và restore

Settings → Backup tải snapshot SQLite xuống máy và giữ bản tương ứng trong `<dataDir>/backups/`. Restore chọn một snapshot đã lưu trên server, yêu cầu xác nhận và được áp dụng ở lần khởi động server kế tiếp. Database ngay trước restore được giữ tại `backups/before-restore.sqlite`.

Snapshot chứa database (tài liệu đã trích xuất, chunks/vectors, cấu hình và lịch sử), **không chứa các file nguồn trong `storage/`**. Muốn sao lưu/chuyển máy đầy đủ, dừng server và sao chép toàn bộ `LKA_DATA_DIR`. Đóng cả CLI/SDK đang dùng cùng database trước restore. Không hỗ trợ upload một database tùy ý qua HTTP.

### REST API

[OpenAPI JSON](http://127.0.0.1:4317/api/openapi.json) mô tả request, path/query parameters và các nhóm System, Models, Knowledge Bases, Documents, Agents, Conversations, Runtime, Domain Packs.

- Endpoint `/api/documents/:id`, `/chunks`, `/reindex` và DELETE luôn yêu cầu `?knowledgeBaseId=<id>`; tài liệu khác KB trả 404.
- Upload dùng multipart field `file`; giới hạn request 50 MiB, hỗ trợ các định dạng của Knowledge Engine.
- `POST /api/agents/:id/stream` trả SSE `token`, `result` hoặc `error`. `result` chứa nội dung cuối cùng và citations đã kiểm tra. Stop/ngắt kết nối hủy execution.
- `POST /api/models/pull` yêu cầu `{ "model": "...", "confirmed": true }`, trả SSE `progress`, `done` hoặc `error`.
- Indexing jobs trả 202; đọc tiến độ qua `/api/knowledge-bases/:id/jobs`. Settings/backup/restore và conversation rename/export/regenerate được mở rộng ngoài API cơ bản.
- Lỗi JSON có dạng `{ "error": { "code": "...", "message": "..." } }`; tùy lỗi có thêm details/guidance.
- Domain Packs hỗ trợ import ZIP, export bản gốc, rebuild và uninstall qua API/CLI/Web. Trang About liên kết docs local; GitHub/funding chưa cấu hình theo lựa chọn của chủ dự án.

Markdown được sanitize trước hiển thị, không tải ảnh từ nội dung model/tài liệu; code highlighting và citation preview hoạt động local. Runtime Inspector chỉ hiển thị sự kiện quan sát được, không private chain-of-thought.

---

## Hướng dẫn sử dụng nhanh qua CLI

### 1. Tạo Knowledge Base (Kho kiến thức cô lập, hỗ trợ Vector Embedding)

```bash
pnpm lka kb create "Yii2 Docs" --domain "PHP Yii2 Framework" --lang vi --embedding-model bge-m3
pnpm lka kb list
```

### 2. Import tài liệu (`.txt`, `.md`, `.pdf`, `.docx`, `.json`, `.csv`, `.html`)

```bash
pnpm lka doc import "Yii2 Docs" ./guide.md ./spec.pdf ./policy.docx --incremental
pnpm lka doc list "Yii2 Docs"
```

Nếu đổi sang embedding model khác, rebuild vector index mà không trộn vector không tương thích:

```bash
pnpm lka kb rebuild-vectors "Yii2 Docs" --embedding-model nomic-embed-text
pnpm lka kb jobs "Yii2 Docs"
```

### 3. Tạo Agent gắn với Knowledge Base

```bash
pnpm lka agent create "Yii2 Expert" --kb "Yii2 Docs" --model qwen3:4b
pnpm lka agent list
```

### 4. Đặt câu hỏi (Streaming + Trích dẫn nguồn xác minh từ DB)

**Standard Mode (cần Ollama đang chạy):**

```bash
pnpm lka ask "Làm thế nào cấu hình database migration?" --agent "Yii2 Expert"
```

**Lite Mode (không cần Ollama / LLM — phù hợp máy cấu hình thấp):**

```bash
pnpm lka ask "Làm thế nào cấu hình database migration?" --agent "Yii2 Expert" --lite
```

*(Nhấn `Ctrl+C` bất kỳ lúc nào để hủy ngay phiên xử lý đang chạy qua `AbortSignal`.)*

---

## Sử dụng trực tiếp qua Developer SDK (Node.js)

```ts
import { createLocalKnowledgeRuntime } from '@zinh8803/sdk';

const runtime = createLocalKnowledgeRuntime({
  dataDir: './.lka-data',
  ollamaBaseUrl: 'http://127.0.0.1:11434'
});

const kb = runtime.createKnowledgeBase({ name: 'Internal Handbook', language: 'vi' });
await runtime.importDocumentFile({
  knowledgeBaseIdOrName: kb.id,
  filePath: './handbook.md'
});

const agent = runtime.createAgent({
  name: 'Handbook Helper',
  knowledgeBaseId: kb.id,
  model: 'qwen3:4b'
});

const result = await runtime.ask({
  agentId: agent.id,
  question: 'Quy định bảo mật nội bộ là gì?',
  onToken: (token) => process.stdout.write(token)
});

console.log('\nCitations:', result.citations);
runtime.close();
```

---

## Lệnh phát triển & Kiểm thử

```bash
pnpm lint        # Kiểm tra ESLint strict (cấm explicit any)
pnpm typecheck   # Kiểm tra TypeScript strict mode trên toàn bộ packages
pnpm test        # Chạy toàn bộ Unit, Integration và E2E tests bằng Vitest
pnpm build       # Biên dịch toàn bộ workspace packages
```

---

## Cấu trúc tài liệu dự án & Lộ trình các Phase

- [feature.md](./feature.md) — Đặc tả nghiệp vụ đầy đủ.
- [ARCHITECTURE.md](./ARCHITECTURE.md) — Kiến trúc phân tầng, Package DAG, SQLite Schema & Bảo mật.
- [IMPLEMENTATION_PLAN.md](./IMPLEMENTATION_PLAN.md) — Lộ trình 5 Phase.
- [TASKS.md](./TASKS.md) — Tiến độ chi tiết từng hạng mục (ghi rõ phần đã xong và Phase 5 còn lại).
- [handoff/](./handoff/) — Hồ sơ bàn giao thời gian thực giữa các AI Coding Agents (`Claude`, `Codex`, `Antigravity`).


### Phase 3 progress: Agent retrieval and evidence checks

Agent Mode now retries retrieval up to three times using offline keyword rewrites, stops repeated queries, and records each retrieval/evaluation step. SDK configuration accepts custom `queryRewriter` and `evidenceValidator` ports.

The default evidence validator checks current database sources, simple numeric conflicts, citation IDs, and directly quoted claims. It does not establish semantic entailment: paraphrases and translations may fall back to insufficient evidence. Agent responses are buffered until validation succeeds; only the validated answer or fallback reaches token callbacks. Standard Mode retains incremental streaming. Missing citations are no longer automatically fabricated as `[1]`.

Tool Registry, Conversation Memory, and the deterministic evaluation harness are implemented; see the usage notes below.


### Phase 3 tools, memory and evaluation

`runtime.tools` exposes `register()` and `execute()` with validated input/output, read permissions, cancellation and timeouts. Built-ins are `search_knowledge`, `read_document`, `get_document_section`, `search_glossary`, and `get_document_metadata`. Glossary search targets headings containing `Glossary` or `Thuật ngữ`.

Agent requests may pass `toolCalls: [{ name: 'search_knowledge', input: { query: 'API port' } }]`, limited to five calls and the agent's enabled tool names. Without a plan, Agent Mode calls `search_knowledge` if enabled. This is deterministic orchestration, not model-selected native function calling.

`runtime.memory` provides scoped `window`, `rename`, `delete`, and `export` methods. Summaries are bounded extracts of the latest 100 messages. `runtime.regenerate(conversationId, agentId, signal)` preserves previous answers and appends a new answer without duplicating the question.

Run `pnpm exec vitest run tests/eval/phase3.test.ts` to refresh `tests/eval/report.json`. The bilingual deterministic fixture measures integration behavior, not real model accuracy; RAM is peak RSS of the test process. Phase 4 REST API and Web UI are implemented; Phase 5 local release verification is recorded in RELEASE_CHECKLIST.md.


## Phase 5 — Bản phát hành local

Dùng Node >=22.13 và pnpm11.5.1. `pnpm release:pack` tạo 13 tarball trong release/, kiểm tra LICENSE/README/declarations và workspace dependencies. `pnpm release:smoke` cài tarballs vào consumer riêng và kiểm tra SDK/native SQLite/citation/declarations. Không publish npm hoặc cloud.

```sh
pnpm --filter @zinh8803/examples sdk
pnpm --filter @zinh8803/examples tool
pnpm --filter @zinh8803/examples run pack
pnpm lka pack create domain-packs/example example.zip
pnpm lka pack validate example.zip
pnpm lka pack import example.zip
```

Xem [hướng dẫn dữ liệu theo lĩnh vực](apps/docs/vi/data-guide.md), [SDK](apps/docs/sdk.md), [Domain Packs](apps/docs/domain-packs.md), [nghiệm thu](RELEASE_CHECKLIST.md). Docs production ở http://127.0.0.1:4317/docs/.

CI matrix Windows/Linux/macOS với Node22/24 đã cấu hình. Chưa có repository/run remote; không coi kiểm thử Windows local là kết quả matrix. Mục tiêu RAM8/16GB chưa được chứng nhận từ host32GB.
