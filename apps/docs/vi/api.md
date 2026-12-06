# REST API

Địa chỉ mặc định: `http://127.0.0.1:4317/api`. Đặc tả trên server: `/api/openapi.json`. Lỗi JSON có dạng `{ "error": { "code": "...", "message": "..." } }`.

| Nhóm | Đường dẫn và thao tác |
| --- | --- |
| Hệ thống | GET health, system/info, system/settings; PATCH settings; POST system/backup, system/restore; GET system/backups |
| Model | GET models, models/status; POST models/test, models/pull |
| Kho kiến thức | GET/POST knowledge-bases; GET/PATCH/DELETE knowledge-bases/:id; POST :id/search, :id/rebuild-vectors; GET :id/jobs |
| Tài liệu | GET/POST knowledge-bases/:id/documents; GET/DELETE documents/:id; GET :id/chunks; POST :id/reindex |
| Trợ lý | GET/POST agents; GET/PATCH/DELETE agents/:id; POST :id/ask, :id/stream |
| Hội thoại | GET/POST conversations; GET/PATCH/DELETE conversations/:id; GET :id/messages, :id/export; POST :id/regenerate |
| Lần chạy | GET runs, runs/:id, :id/steps; POST :id/cancel |
| Gói chuyên ngành | GET domain-packs; POST domain-packs/import; GET domain-packs/:id, :id/export; POST :id/rebuild; DELETE :id |

Đường dẫn theo tài liệu yêu cầu `?knowledgeBaseId=<id>`; truy cập tài liệu khác kho trả 404. Upload dùng trường multipart `file`, giới hạn request 50 MiB. Nhập Domain Pack dùng ZIP; xuất trả `application/zip`; danh sách gói có dạng `{ supported: true, items: [...] }`.

## Trả lời theo luồng

POST `/agents/:id/stream` với `{ "question": "...", "conversationId": "tùy chọn", "responseEffort": "low" }`. `responseEffort` có thể là `low`, `medium`, `high`, `custom`; bỏ qua để dùng cấu hình trợ lý. Các sự kiện SSE: `token`, `result`, `error`. Dùng `result.answer` làm đáp án cuối cùng. Ngắt kết nối sẽ hủy thực thi. Tạo lại cũng nhận mức xử lý trong body.

POST `/models/pull` yêu cầu `{ "model": "bge-m3", "confirmed": true }`; SSE gồm `progress`, `done`, `error`. Thiếu xác nhận trả 400. Lập chỉ mục/tạo lại vector trả 202; kiểm tra danh sách jobs để biết kết quả.

## Truy cập

Mặc định chỉ lắng nghe loopback và kiểm tra Host/Origin. Khi có cấu hình xác thực, gửi `Authorization: Bearer <token>`. Mở LAN cần token ít nhất 24 ký tự và danh sách origin tin cậy. Hệ thống dành cho một người dùng, chưa có phân quyền đa người dùng.
