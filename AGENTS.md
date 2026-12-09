# Agent Instructions — LocalKnowledge Agent

Tệp hướng dẫn chuẩn dành cho **OpenAI Codex**, **Claude Code**, **Antigravity** và các AI Coding Agents khác khi làm việc trên repository này.

## 1. Đọc ngay trước khi viết code

Khi bắt đầu hoặc tiếp tục phiên làm việc (đặc biệt sau khi hết token), **bắt buộc đọc theo thứ tự sau**:

1. `handoff/CURRENT_STATE.md` — Trạng thái hiện tại, việc đang làm dở và việc kế tiếp cần làm ngay.
2. `handoff/DECISIONS.md` — Các quyết định kiến trúc & quy ước kỹ thuật đã chốt.
3. `handoff/WORKLOG.md` — Nhật ký các phần đã hoàn thành và kết quả kiểm thử.
4. `TASKS.md` & `IMPLEMENTATION_PLAN.md` & `ARCHITECTURE.md` — Kế hoạch 5 Phase và thiết kế chi tiết.
5. `feature.md` — Đặc tả nghiệp vụ gốc (nguồn chân lý cao nhất).

## 2. Quy tắc bắt buộc khi triển khai

- **TypeScript Strict Mode:** Không dùng `any` nếu không có lý do chính đáng. Tách bạch interface (`@zinh8803/shared`) và implementation.
- **Không dùng orchestration framework ngoài:** Cấm dùng LangChain, LangGraph, CrewAI.
- **Local-first & No API Key:** Không thêm dịch vụ cloud, không yêu cầu API key, mặc định bind `127.0.0.1`.
- **Cô lập Knowledge Base:** Mọi truy vấn tài liệu/chunk/search bắt buộc lọc theo `knowledge_base_id`.
- **Làm theo từng Phase:** Hoàn thành trọn vẹn Phase hiện tại (`pnpm lint && pnpm typecheck && pnpm test && pnpm build` đều pass) trước khi sang Phase kế tiếp.
- **Cập nhật Handoff liên tục:** Sau mỗi bước/package hoàn thành, phải cập nhật `handoff/CURRENT_STATE.md`, ghi thêm vào `handoff/WORKLOG.md` và tick `[x]` trong `TASKS.md` để nếu hết token giữa chừng, agent kế tiếp có thể tiếp tục ngay mà không mất ngữ cảnh.
