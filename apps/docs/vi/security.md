# Bảo mật

Dữ liệu mặc định ở trên máy được cấu hình. Tải model chỉ liên hệ registry Ollama khi người dùng xác nhận. Provider tùy chỉnh hoặc URL Ollama ở máy khác sẽ thay đổi nơi xử lý dữ liệu.

Server mặc định bind loopback, kiểm tra Host/Origin, giới hạn upload và hỗ trợ bearer token. Khi mở LAN, cấu hình origin cụ thể, token mạnh và bảo vệ đường truyền. Token trình duyệt nằm trong sessionStorage; đây chưa phải dịch vụ nhiều người dùng.

Tìm kiếm luôn giới hạn theo kho kiến thức. Nguồn trong prompt là dữ liệu không tin cậy; citation được đối chiếu với chunk truy xuất và CSDL. Markdown được làm sạch, ảnh ngoài bị chặn, nội dung thinking được lọc. Các biện pháp này không bảo đảm mọi câu AI sinh ra đều đúng.

Domain Pack kiểm tra đường dẫn, loại file, kích thước và phiên bản, không chạy script. Cần xem xét chỉ dẫn/chính sách của tác giả trước khi cài. Xóa/gỡ có thể xóa cả lịch sử liên quan.

Sao lưu toàn bộ thư mục dữ liệu khi các tiến trình đã dừng. Snapshot SQLite không chứa file nguồn. Bảo vệ quyền truy cập file CSDL và bản sao lưu vì chúng có thể chứa dữ liệu nhạy cảm.

Xem `SECURITY.md` để báo lỗ hổng. Bản phát hành local chưa cấu hình địa chỉ nhận báo cáo riêng; không công khai tài liệu riêng tư, token hay chi tiết khai thác.
