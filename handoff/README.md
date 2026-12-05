# Cross-Agent Handoff Hub (`handoff/`)

Thư mục này lưu trạng thái thực thi thời gian thực để bất kỳ AI Coding Agent nào (**Claude Code**, **OpenAI Codex**, **Antigravity**, **Cursor**, ...) có thể đọc và tiếp tục ngay lập tức khi hết token hoặc đổi phiên làm việc.

## Thứ tự đọc bắt buộc khi tiếp nhận phiên mới

1. **[CURRENT_STATE.md](./CURRENT_STATE.md)** — Đang ở Phase nào, task nào đang dở dang, file nào vừa sửa, lệnh nào vừa chạy, việc tiếp theo cần làm ngay là gì.
2. **[DECISIONS.md](./DECISIONS.md)** — Các quyết định kỹ thuật, quy ước đặt tên, cấu hình pnpm/TypeScript/SQLite đã chốt (không tự ý đổi).
3. **[WORKLOG.md](./WORKLOG.md)** — Nhật ký từng bước đã hoàn thành và kết quả test/build thực tế.
4. Tài liệu gốc tại thư mục gốc:
   - [../TASKS.md](../TASKS.md) — Checklist tổng thể 5 Phase.
   - [../IMPLEMENTATION_PLAN.md](../IMPLEMENTATION_PLAN.md) — Kế hoạch triển khai chi tiết.
   - [../ARCHITECTURE.md](../ARCHITECTURE.md) — Thiết kế kiến trúc & DB schema.
   - [../feature.md](../feature.md) — Đặc tả nghiệp vụ đầy đủ (31 mục).

## Quy tắc cập nhật bắt buộc cho mọi Agent

- **Trước khi bắt đầu một hạng mục mới:** Cập nhật mục `Đang thực hiện (In Progress)` trong `CURRENT_STATE.md`.
- **Ngay sau khi xong một package / module:**
  1. Chạy kiểm tra (`pnpm typecheck`, `pnpm test`, `pnpm build`) cho phần vừa viết.
  2. Ghi thêm 1 mục ngắn vào `WORKLOG.md` (ngày giờ, những file đã tạo/sửa, kết quả test).
  3. Cập nhật `CURRENT_STATE.md` và đánh dấu `[x]` tương ứng trong `../TASKS.md`.
- **Nếu gặp quyết định kiến trúc mới hoặc workaround môi trường:** Ghi vào `DECISIONS.md`.
