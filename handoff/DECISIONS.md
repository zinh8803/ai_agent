# TECHNICAL DECISIONS (ADR Summary)

## 2026-12-07 — Local image generation
- Separate image-provider port in shared, ComfyUI implementation in providers, SDK composition/job/storage service. Core document QA unchanged. Explicit prompt/options only; no automatic KB or history attachment and no model-selected tool.
- Fixed built-in checkpoint SD1.x/SDXL graph (one image), no arbitrary workflow/code/upload. Local .safetensors names from engine; loopback endpoint only, no redirects,16MiB response bounds, PNG signature/dimensions and job-specific output filename verified. Custom local engines remain trusted extensions.
- One active job per runtime;30min deadline; stop waiting attempts newer per-job cancellation and deletes only its pending queue item. Never global /interrupt. Older engine may continue running; UI/docs disclose this. Engine history/output copies are not deleted automatically.
- Completed PNG+JSON stored under dataDir/generated-images with atomic metadata publication, max200images; recent job cache bounded50. No SQLite migration; pending jobs do not recover across restarts, completed gallery does. Runtime-wide auth, no tenant isolation or app encryption.
- Reuse incumbent web shell/theme/components; dedicated /images page, English/Vietnamese, empty engine setup and honest waiting states. Blob previews fetched with auth, CSP img-src adds blob only; remote images remain blocked.

## 2026-12-07 — Client data network boundary
- Built-in Ollama chat/embedding providers now enforce loopback-only URLs for SDK, CLI and server settings, normalize localhost to a literal IP, reject credentials/path/query/fragment, and refuse redirects. Previously configured remote endpoints fail closed; custom providers remain a trusted extension point.
- Browser API requests also refuse redirects. API rejects originless cross-site/same-site Fetch Metadata requests while keeping explicit allowed development origins and non-browser clients. This is browser defense, not identity/authentication.
- Single runtime/token remains single-owner, not multi-tenant: all KB/history/backup data are accessible to an authenticated runtime client. Disk data is not application-encrypted; historical excerpts/backups outlive source deletion. Local model service/proxy egress is outside these provider checks.
- Import SSE hides unexpected errors; JSON upload omits storagePath. See SECURITY.md for reviewed MR snapshot, data flows and residual risks.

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
- Trong `@lka/providers`, khi gọi Ollama `/api/chat`, truyền `think: false` mặc định; riêng model tag `qwen3` dùng `think: true` để Ollama tách reasoning vào trường riêng (local template phát reasoning không có tag vào content khi false). Không đọc/lưu/phát trường thinking; luôn có bộ lọc tách bỏ khối `<think>...</think>` khỏi nội dung hiển thị/lưu trữ.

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


## ADR-010: Domain Pack và local release
- Shared schemas, domain ZIP validator dùng yauzl/yazl, storage migration2 lưu archive BLOB, SDK service tạo dedicated KB/Agent và rollback khi import lỗi.
- Export bản phân phối gốc, không export lịch sử hay chỉnh sửa cá nhân. Uninstall xóa KB sở hữu và dữ liệu phụ thuộc. Import không tải model.
- Giới hạn ZIP50MiB, expanded100MiB, file20MiB,512entries,ratio200; path/symlink/type/version checks; DOCX có kiểm tra expansion lồng nhau.
- User chọn local release chưa có repo/funding URL. Đóng gói13packages, consumer smoke riêng. CI Node22/24 vì pnpm11 yêu cầu Node>=22.13; examples phải dùng run pack tránh trùng lệnh pnpm.

## ADR-011: Response language
- Explicit agent language wins; auto inherits KB language. When both are auto, generated responses follow the current question. UI locale controls labels only.
- System prompt states the response language explicitly, overriding conflicting language preferences in source/history/custom instructions while preserving identifiers/citations. Lite quotes remain original text.
- Qwen3 may consume output tokens on internal thinking. Empty final output raises a clear error rather than completing with an empty assistant message.

## ADR-012: Bounded input interpretation
- Core depends only on QuestionInterpreterPort in shared; domain implements normalization and optional model interpretation, SDK composes. No orchestration framework.
- Original input is never overwritten in storage; interpretation is an observable analyze step, not evidence. Scope remains original KB. Known social inputs are answered without model/retrieval.
- Lite remains model-free. Standard/Agent interpreter is heuristic-triggered and bounded15s, preserves numeric literals/negation and falls back to original normalization. Ambiguity can ask clarification; model judgment remains fallible.

## ADR-013: Final answer integrity
- Require Citations is enforced on final results. Standard/Lite generated output with missing/invalid citations becomes explicitly labeled source excerpts, or insufficient evidence if none remain. Never attach fabricated citations to a generated claim.
- Verification includes unchanged source content and location metadata. Source bodies are XML escaped. A verified citation is provenance, not semantic proof.
- Standard streaming remains draft output; UI labels it and CLI prints authoritative final text if changed. Agent Mode remains buffered/conservative.
- EOF without model done or output-token exhaustion is an error. Numeric-conflict detection must not split decimals/IPs.

- ADR-013 correction: Standard source preflight must not hard-block on global numeric-conflict heuristics. Different chapter/figure/step numbers are normal. Only Agent Mode uses conservative conflict sufficiency; Standard retains source identity/content checks and lets the answer describe disagreements.
- Generic summary questions enrich only the scoped retrieval query with KB name and overview terms; original question remains stored and shown. Prompt asks for concise cited source-based points.
- DOCX/HTML parsing must preserve whole mixed-inline blocks (plain text plus bold/italic/link text) instead of retaining only formatted descendants. Role labels are source evidence, not inferred model metadata. Existing affected documents require reindex from the original file; model fine-tuning cannot repair missing source labels.

## ADR-014: Response effort presets
- Persist low/medium/high/custom on agents. Migration defaults to custom for backward compatibility. Presets resolve effective context/output/topK at runtime without overwriting custom numeric settings or changing the selected model. Source identity/citation validation remains enabled.
- Low2sources/4096context/512output; Medium5/8192/1024; High8/16384/2048. These are application budgets, not model reasoning-effort parameters or guarantees of accuracy/latency. Lite remains model-free; Agent retains its evidence policy.
- UI lists models from configured local Ollama, downloads only on explicit user button, handles completion/error/cancellation and refreshes the local list. Default settings and existing-agent settings are explained separately. Shared browser-safe preset export avoids Node crypto/path dependencies in the web bundle.
- Chat composer may override responseEffort per request, including regeneration. Omission inherits the saved agent preference. Override never mutates the agent; composer resets to inherited setting when switching agents and locks selection during a running request.

## ADR-015: App URLs and documentation locales
- Lightweight History API routing maps each top-level app page to a stable path; popstate supports back/forward and initialization supports direct access. Server SPA fallback remains separate from API/docs handling.
- VitePress locales own their navigation and content. Vietnamese internal links must stay under /vi/, with a corresponding English page for language switching. App docs entry uses its selected UI language. No automatic redirects overriding explicit document URLs.

## Source inspection and document quality — 2026-12-06
- Citation viewer resolves current chunk offsets against the scoped document; shows highlighted extracted text and up to800characters before/after, page/heading/version. Invalid offsets show indexed text with an explicit limitation; missing/stale chunk returns404 rather than guessing a source.
- Document inspection is deterministic and read-only: empty/short text, replacement/control characters, repeated long paragraphs, normalized same-KB duplicates and invalid chunk positions. No semantic accuracy/completeness score, OCR, model invocation or automatic deletion. Shared contracts, SDK and scoped HTTP routes; bilingual web/docs.

## Run history pagination — 2026-12-06
- Added bounded SQL pagination through RunRepository.listPage and GET /api/runs/page; legacy GET /api/runs retains its array contract. Order by created_at DESC,id DESC for deterministic ties, clamp out-of-range pages. The web requests only its selected page,10/20/50 rows, with previous/next, total and3s polling. Live inserts can shift offset-based pages on refresh.

## PR1 review, import progress and mixed-document retrieval — 2026-12-06
- Read all PR1 inline/review comments at bee8606: Copilot explicitly could not review due quota; the actionable P2 was from chatgpt-codex-connector (discussion_r4815755428). Fixed historical citation scope by including KB in newly generated citations and recovering legacy citation scope from its document, independent of current agent KB. Deleted sources still fail; scope filtering retained.
- Added multipart SSE import progress with stage-based estimated percentage,16-chunk embedding batches and durable completion, plus per-file batch UI/error continuation. Upload phase is indeterminate, not a fabricated percentage. No completed result means interruption. Failed imports never report success; post-commit notification loss cannot mark durable data failed.
- Enabled bounded local reranking by default: whole-token coverage, normalized base score, explanations boost, contents/reference demotion unless requested, exact-text dedup. Low hybrid may bypass query embedding only on a strong3+-term phrase; otherwise retains semantic fallback. Source limits and isolation unchanged. Explicit source-number markers and answer format improve small-model citation adherence; missing citations still use honest extractive fallback.

## Expanded explanations — 2026-12-07
- Request-level answerStyle grounded/expanded flows through shared schema, HTTP ask/SSE/regenerate, SDK and core; chat selector independent of effort, reset on agent switch. Expanded requires Standard/Agent; Lite explicitly rejects it. No configuration mutation or migration.
- Expanded uses scoped documentary sources as a foundation, with app-rendered original excerpts/citations and a separately labelled model-generated explanation/example. Only documentary excerpts are source-verified; generated prose/code is never semantically certified. Strip citation-like prose markers from generated text while retaining code arrays. Missing sources prevent generation; final expanded output is buffered until provenance validation, stored normally, and style recorded in run generate steps.
- A single model call generates explanations/examples using existing local knowledge. No browsing/training/code execution. Avoid relying on the small model to emit a delimiter: initial real probes skipped it. Topic-focused retrieval removes explicit example-format instructions while preserving the original question for generation.

## PR1 Copilot follow-up — 2026-12-07
- Addressed all six review findings at head4e299be: verify only app-added source markers for expanded mode; show every prompt-selected source and reject stale evidence; retain unfenced identifier/call/chained numeric indexing; normalize accentless navigation queries; fetch cited document by ID with explicit KB validation in both HTTP and SDK; migration4 adds global created_at DESC,id DESC history index.
- Expanded documentary excerpts bypass generated-claim semantic checks after all source identities/content/location metadata are verified; original source references are literal data, not assistant citations. Generated examples remain explicitly unverified. Grounded Agent validation unchanged.

## 2026-12-07 — Persist normalized document fingerprints
- Duplicate quality checks query indexed metadata rather than load all peer bodies. Fingerprint is SHA-256(NFC(text), whitespace collapsed and trimmed), case sensitive; empty text maps to NULL. Match Ready peers in the target KB, excluding self.
- Migration5 backfills legacy rows using a deterministic SQLite function, processing one body at a time; this is one-time work proportional to corpus size. finalizeIngestion updates text/hash atomically, including reindex. Pure quality helper keeps its existing peer-based API for standalone callers; SDK supplies indexed duplicate metadata.

## npm audit compatibility decisions — 2026-12-08
- ADR-009 validation tooling is superseded by the verified dependency-remediation change: shared schemas now use Zod4 and native z.toJSONSchema. Explicit optional update schemas preserve omission semantics; public schema type/error-format changes are release-noted.
- SDK close remains synchronous and now throws while background indexing is active. Applications finish other outstanding operations, await drainIndexingQueue(), then close. No implicit cancellation or asynchronous signature change.

## 2026-12-08 — npm personal scope
- User owns/selected npm login zinh8803. Public package namespace changes from @lka to @zinh8803; no backward aliases are published. First candidate version0.2.0 follows the existing minor Changeset for Node/Zod4 changes. Root/apps/examples stay private. Old audit/handoff names describe historical artifacts, not current install commands.
