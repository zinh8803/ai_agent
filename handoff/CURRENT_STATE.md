# CURRENT STATE — LocalKnowledge Agent

- **Cập nhật:** 2026-12-04 — Phase 4 hoàn tất.
- **Đã nghiệm thu:** Phase 1 Core MVP, Phase 2 Knowledge Engine, Phase 3 Agent Intelligence, Phase 4 REST API & Web Playground.
- **Gate cuối:** `pnpm verify` PASS; 15 workspace projects build/typecheck, lint sạch, **17 suites / 61 tests pass**.
- **Graphify:** 1,239 nodes / 2,790 edges / 57 communities, **0 import cycles**. Cập nhật AST offline; semantic labels tài liệu cũ chưa refresh bằng LLM.
- **Đang thực hiện:** Phase 5 theo yêu cầu người dùng; Domain Pack + SDK trước, sau đó API/CLI, examples, docs, CI và benchmark. Bản phát hành local; người dùng xác nhận chưa có URL repository/tài trợ. Không publish cloud/npm.

## Phase 5 đang thực hiện

- Domain Packs + SDK/CLI/API/UI đã viết; 22 targeted tests pass, dependency build/examples typecheck pass. VitePress docs build pass.
- Shared manifest/policies; domain parser yauzl với kích thước nén/giải nén/file/entries/ratio, symlink/path/type/version checks; storage migration 2 lưu archive; SDK import rollback và original export.
- Examples và OSS docs/CI/package metadata đã tạo. Đang hoàn tất release pack inspection, full gate, browser QA và benchmark.
- User chọn local release, chưa có URL. Đã cho phép tải bge-m3 và tải xong. Standard benchmark đang chạy (qwen3:4b + bge-m3); Lite report đã có. Host32GB nên không claim8/16GB certification.

## Phase 4 đã có

- `apps/server`: Hono API 8 nhóm, Zod, OpenAPI tại `/api/openapi.json`, error envelope; Host/Origin/CORS guards, body limit 50 MiB, filename guard, optional bearer auth. LAN binding yêu cầu token >=24 ký tự.
- KB/document CRUD, upload 7 định dạng, document/chunk preview, scoped search, reindex/rebuild jobs; mọi document HTTP operation yêu cầu knowledgeBaseId.
- Agent CRUD, ask/SSE, token/result/error events; disconnect hủy execution. Conversation rename/delete/export/regenerate, runs/steps/cancel.
- Settings persistent, Ollama status/list/test/pull với xác nhận và SSE progress; database backup/download/local snapshot list/restore staging.
- `apps/web`: React 19 + Vite 6 + Tailwind 4 + owned shadcn-style Button; Dashboard, Chat, Knowledge Base, Agent Builder, Runtime Inspector, Settings, About. VI/EN, Dark/Light, responsive mobile.
- Chat Markdown sanitize/highlight được lazy load, chặn script/link javascript/ảnh ngoài; verified citation preview, stop/regenerate/copy/export/history. Đã sửa scroll effect cleanup gây trắng trang khi chat.
- Agent mới nhận model/context defaults từ Settings; settings runtime/URL áp dụng sau restart. Regenerate có trạng thái busy và AbortController.
- Server resolve dataDir từ repository root, không bị pnpm workspace đổi cwd sang apps/server. Nhận LKA_SERVER_HOST/PORT và alias LKA_HOST/PORT; env model defaults được ưu tiên thấp hơn persisted settings.

## Chạy và kiểm thử

```bash
pnpm install
pnpm build
pnpm start
```

Mở http://127.0.0.1:4317. Dev: `pnpm dev:server` và `pnpm dev:web` trong hai terminal; Vite tại 5173. `.env.example` chỉ là tài liệu, không tự nạp .env. Hướng dẫn biến môi trường/LAN/backup trong README.

- Browser QA: 7 màn hình, tạo KB → upload README.md (13 chunks) → tạo Lite agent → hỏi và tiếp tục chat → citation preview → runtime steps; VI/EN, Dark/Light, viewport 390px không overflow ngang.
- API integration: full KB/upload/agent/ask/citation/delete lifecycle, SSE disconnect cancellation, Origin/Host/token/body limit/path traversal/isolation, settings, model consent/progress, reindex/jobs, backup + actual startup restore + before-restore copy.
- Markdown SSR security test; các tests Phase 1–3 và evaluation vẫn pass.
- Production smoke: chạy `apps/server/dist/main.js` với working directory apps/server, custom LKA_SERVER_PORT; health, frontend assets HTML, OpenAPI, system/info dataDir đều pass; process đã dừng.
- Preview dùng riêng `.phase4-preview/` (được ignore); giữ dữ liệu QA để tham khảo. Không còn preview server của phiên này chạy.

## Giới hạn đã công khai

- Domain Pack GET trả supported=false/plannedPhase=5; import/export/delete trả 501 theo phạm vi Phase 4 của implementation plan.
- About chưa có URL repo/donate/contributors chính thức; không tạo liên kết giả. Website docs/OSS metadata thuộc Phase 5.
- Backup là snapshot SQLite, **không chứa storage file nguồn**. Muốn chuyển máy đầy đủ: dừng các process dùng DB và sao chép toàn bộ dataDir. Restore chọn snapshot local, áp dụng khi restart, giữ `backups/before-restore.sqlite`; không nhận SQLite upload tùy ý.
- Browser QA dùng Lite Mode; không coi đây là benchmark chất lượng Qwen3 hay tài nguyên máy 8/16 GB. Automated model tests dùng provider mock.

## Những quyết định Phase 1–3 cần giữ

- Core chỉ phụ thuộc shared; SDK là composition root. SQLite WAL/FK, FTS5 và sqlite-vec/native fallback; vector model isolation, không trộn embedding khác model.
- Lite Mode luôn keyword/offline; Standard/Agent dùng Ollama khi cần. Providers tắt/lọc Qwen3 think blocks, không lưu private CoT.
- DomainGuard là lexical heuristic; greetings/clarification không gọi model, strict mode ưu tiên allowGeneralKnowledge.
- Agent retrieval tối đa 3 attempts với offline query rewrite, dedup và cancellation; EvidenceValidator xác minh DB/citation/direct extracts và numeric conflict heuristic. Chưa chứng minh semantic entailment cho paraphrase/dịch. Agent output buffer đến khi validation pass, Standard vẫn streaming.
- Tools: 5 read-only tools với schemas/permission/timeout, explicit tool plan tối đa 5; chưa có model tự chọn tool native function calling.
- Memory: token-bounded window, extractive summary từ tối đa 100 messages gần đây, ownership, export/regenerate. Regenerate giữ phiên bản cũ và không lặp user question.
- Evaluation VI/EN xác định trong tests/eval, không phải benchmark model thật.

## Phase 5 chưa triển khai

Public SDK release surface; Domain Pack validation/import/export và example pack; VitePress docs/examples; CONTRIBUTING/SECURITY/CHANGELOG/FUNDING/CI matrix; benchmark thực tế và nghiệm thu MVP Section 29.
