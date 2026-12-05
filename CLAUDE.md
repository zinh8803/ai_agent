# CLAUDE.md — LocalKnowledge Agent

Xem hướng dẫn đầy đủ tại `@AGENTS.md` và kiểm tra trạng thái bàn giao mới nhất trước khi làm việc:

1. Đọc `handoff/CURRENT_STATE.md` để biết chính xác tiến độ hiện tại và task kế tiếp.
2. Đọc `handoff/DECISIONS.md` và `handoff/WORKLOG.md` để nắm các quyết định kỹ thuật & lịch sử kiểm thử.
3. Đối chiếu `TASKS.md`, `IMPLEMENTATION_PLAN.md`, `ARCHITECTURE.md` và đặc tả gốc `feature.md`.

## Lệnh thường dùng

- Kiểm tra kiểu: `pnpm typecheck`
- Chạy kiểm thử: `pnpm test`
- Kiểm tra lint: `pnpm lint`
- Build toàn bộ workspace: `pnpm build`

## Quy tắc bàn giao (Handoff Rule)

Mỗi khi hoàn thành một module/package hoặc sửa lỗi quan trọng, **luôn cập nhật** `handoff/CURRENT_STATE.md`, `handoff/WORKLOG.md` và `TASKS.md` để đảm bảo khả năng tiếp nối liền mạch nếu hết context/token.
