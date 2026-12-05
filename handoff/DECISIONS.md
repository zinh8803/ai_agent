# TECHNICAL DECISIONS (ADR Summary)

Các quyết định kỹ thuật đã chốt để giữ tính nhất quán xuyên suốt giữa các phiên làm việc và các AI Agent khác nhau.

## ADR-001: Package Namespace & Module Format
- **Scope nội bộ:** `@lka/*` (`@lka/shared`, `@lka/storage`, `@lka/providers`, `@lka/knowledge`, `@lka/retrieval`, `@lka/citations`, `@lka/domain`, `@lka/memory`, `@lka/validation`, `@lka/tools`, `@lka/core`, `@lka/sdk`, `@lka/cli`).
- **Module:** Pure ESM (`"type": "module"`, TypeScript `module: "NodeNext"`, `moduleResolution: "NodeNext"`).
- **Build strategy:** Mỗi package biên dịch từ `src/` sang `dist/` bằng `tsc -p tsconfig.json` với `declaration: true`, `sourceMap: true`. Đơn giản, chuẩn TypeScript strict, không phát sinh lỗi bundler phức tạp với native modules.

## ADR-002: Kiến trúc phụ thuộc không vòng lặp (Strict DAG)
- `@lka/core` **chỉ** phụ thuộc vào `@lka/shared` (chứa toàn bộ domain types & port interfaces).
- `@lka/core` không bao giờ import `better-sqlite3`, `OllamaProvider`, `Hono` hay `React`.
- `@lka/sdk` đóng vai trò **Composition Root** duy nhất kết nối các implementation cụ thể bằng Dependency Injection.

## ADR-003: SQLite & Native Dependencies trên pnpm 11 + Windows
- Sử dụng `better-sqlite3` cho SQLite + FTS5 (Phase 1) và `sqlite-vec` (Phase 2).
- Trong `pnpm-workspace.yaml`, pnpm v11 dùng trường `allowBuilds: { better-sqlite3: true, esbuild: true }` (thay vì `onlyBuiltDependencies` của pnpm v10) để cho phép tải/build native prebuilds trên Windows/Linux/macOS.
- Luôn bật `PRAGMA journal_mode = WAL;` và `PRAGMA foreign_keys = ON;` ngay khi mở kết nối DB.

## ADR-004: Xử lý Qwen3 & Private Chain-of-Thought
- Đặc tả yêu cầu mặc định dùng `qwen3:4b` / `qwen3:1.7b` và **cấm hiển thị private chain-of-thought** trong Runtime Inspector.
- Trong `@lka/providers`, khi gọi Ollama `/api/chat`, truyền `think: false` mặc định (nếu model hỗ trợ) và luôn có bộ lọc tách bỏ khối `<think>...</think>` khỏi nội dung hiển thị/lưu trữ.

## ADR-005: Cô lập Knowledge Base & Bảo mật dữ liệu truy xuất
- Mọi hàm repository đọc/tìm kiếm chunk, document, FTS5 hay vector **bắt buộc** nhận tham số `knowledgeBaseId: string` và lọc trong mệnh đề `WHERE`.
- Mọi đoạn tài liệu đưa vào prompt đều được bọc trong thẻ `<source id="N" ...>...</source>` với chỉ dẫn hệ thống coi đó là dữ liệu không đáng tin cậy (chống prompt injection).
- Citation `[1]`, `[2]` luôn được xác minh lại với danh sách chunk đã truy xuất và bản ghi thực tế trong SQLite.


## ADR-006: Vector Search (`sqlite-vec`) & Chống trộn Vector khác Model
- Tải native extension `sqlite-vec` trực tiếp vào `better-sqlite3` và truy vấn bằng hàm C SIMD `vec_distance_cosine(vector_blob, ?)` kết hợp B-Tree index `(knowledge_base_id, model_name)` trên bảng `chunk_embeddings`.
- Thiết kế này giúp giữ nguyên `ON DELETE CASCADE` chuẩn của SQLite, hỗ trợ linh hoạt mọi số chiều (`3d`, `384d`, `768d`, `1024d`), đồng thời có cơ chế fallback sang JS cosine similarity nếu máy người dùng thiếu binary extension.
- Khi Knowledge Base đã có vector của model A mà gọi `upsertEmbeddings` / `searchSemantic` bằng model B, ném lỗi `VectorModelMismatchError` và yêu cầu chạy `rebuildKnowledgeBaseVectors` để tái tạo đồng bộ.

## ADR-007: Cấu hình `canvas: false` trong pnpm 11
- `unpdf` kéo theo optional dependency `canvas@2.11.2`. Trên pnpm 11, đặt `canvas: false` trong `allowBuilds` tại `pnpm-workspace.yaml` để bỏ qua việc biên dịch native Cairo C++ không cần thiết (trích xuất text layer từ PDF chạy thuần JS).


## ADR-008: Kiểm chứng bảo thủ trong Agent Mode
- Default EvidenceValidator xác minh nguồn trong SQLite và các câu trích trực tiếp, không dùng confidence score của LLM. Paraphrase/dịch chưa xác minh được sẽ fallback thiếu bằng chứng.
- Agent Mode giữ output đến khi kiểm chứng xong để không phát bản nháp sai qua token callback/events. Standard tiếp tục streaming như trước.
- Không tự thêm citation cho câu trả lời thiếu nguồn. Chỉ xác minh nguồn thực sự được chọn vào prompt.
- Query rewrite mặc định offline; SDK cho phép thay QueryRewriterPort và EvidenceValidatorPort. Retrieval attempts bị chặn ở 3 trong Agent Mode dù cấu hình DB lớn hơn.


## ADR-009: REST API và Local Playground (Phase 4)
- Hono Node adapter + Zod 3/zod-to-json-schema; giữ schemas shared, route helper sinh OpenAPI 3.0.3. Không nâng hệ validation sang Zod 4 chỉ để dùng integration package.
- Mặc định loopback; exact Origin/Host allowlists, bearer token bắt buộc khi bind LAN; token trình duyệt chỉ sessionStorage. HTTP document routes yêu cầu knowledgeBaseId thay vì global document lookup.
- SSE có progress/token/result/error và abort-on-disconnect; tuần tự hóa writes để giữ thứ tự. Runtime Inspector chỉ events quan sát được.
- Server dataDir resolve từ repository root để CLI root và pnpm server workspace dùng chung dữ liệu; env được đặt trong shell, không tự load .env. Persisted settings ưu tiên env defaults.
- Backup chỉ snapshot SQLite; restore local UUID snapshot vào lần khởi động kế tiếp, giữ before-restore.sqlite. Không upload arbitrary database; file nguồn cần backup cả dataDir. Đóng các client DB khác trước restore.
- React/Vite/Tailwind, owned shadcn-style Button (Radix Slot/CVA), lazy Markdown + sanitize/highlight; chặn remote images trong output. Không dùng cloud hosting.
- Domain Pack mutations 501 đến Phase 5; About chỉ hiển thị liên kết thực hiện có. Không tạo URL repo/donate giả.
