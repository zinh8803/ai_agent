# Kiến trúc

Các package phụ thuộc theo đồ thị không có vòng lặp. `@zinh8803/shared` định nghĩa hợp đồng; `@zinh8803/core` chỉ phụ thuộc các hợp đồng này. `@zinh8803/sdk` kết nối provider, lưu trữ, truy xuất và dịch vụ. Hono và React là các lớp giao tiếp tùy chọn.

| Tầng | Package |
| --- | --- |
| Hợp đồng | shared |
| Thực thi | core, domain, validation, tools, memory |
| Tri thức | knowledge, retrieval, citations |
| Hạ tầng | storage, providers |
| Kết nối và giao diện | sdk, cli, apps/server, apps/web |

SQLite dùng WAL, khóa ngoại, FTS5 và sqlite-vec khi khả dụng; nếu thiếu extension, tìm vector dùng cosine bằng JavaScript. Mọi truy vấn tài liệu/chunk lọc theo kho kiến thức. Đổi model embedding cần tạo lại vector.

Lite trả trích đoạn; Standard phát đáp án từ model local; Agent tìm kiếm có giới hạn và giữ đáp án đến khi kiểm tra bằng chứng xong. Kiểm chứng mặc định dựa vào trích đoạn, citation và mâu thuẫn số liệu đơn giản, chưa chứng minh mọi câu diễn giải hoặc bản dịch là đúng.

Công cụ thực thi theo kế hoạch do bên gọi cung cấp, tối đa năm lệnh. Tóm tắt hội thoại dùng trích đoạn lịch sử có giới hạn. Domain Pack được kiểm tra trong `domain`, lưu trong `storage` và cài qua SDK vào kho/trợ lý riêng; lỗi nhập sẽ hoàn tác phần cài dở.
