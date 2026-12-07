# Bảo mật

Provider chat và embedding tích hợp chỉ chấp nhận URL Ollama loopback (127.0.0.1, localhost hoặc [::1]); chặn URL máy khác và chuyển hướng HTTP. Import có thể gửi văn bản tới embedding local; câu hỏi, trích đoạn nguồn và lịch sử có giới hạn được gửi tới chat local. Tải model liên hệ registry khi người dùng xác nhận. Provider SDK tùy chỉnh và dịch vụ Ollama vẫn là thành phần phải tin cậy: dùng model chạy trên máy, không dùng model/proxy chuyển tiếp lên cloud nếu cần giữ dữ liệu offline.

Server mặc định bind loopback, kiểm tra Host/Origin và Fetch Metadata của trình duyệt, giới hạn upload và hỗ trợ bearer token. Khi mở LAN, cấu hình origin cụ thể, token mạnh và bảo vệ đường truyền. Token trình duyệt nằm trong sessionStorage. Một token có quyền trên toàn bộ kho, hội thoại và bản sao lưu; khách hàng độc lập cần runtime/thư mục dữ liệu và quyền truy cập riêng. Đây chưa phải dịch vụ phân quyền nhiều khách hàng.

Dữ liệu chưa được mã hóa ở tầng ứng dụng. Xóa tài liệu không xóa các đoạn đã lưu trong lịch sử hội thoại hoặc bản sao lưu. Cần bảo vệ ổ đĩa và backup. Link ngoài không tự tải, nhưng bấm link có thể gửi dữ liệu nằm trong URL.

Tìm kiếm luôn giới hạn theo kho kiến thức. Nguồn trong prompt là dữ liệu không tin cậy; citation được đối chiếu với chunk truy xuất và CSDL. Markdown được làm sạch, ảnh ngoài bị chặn, nội dung thinking được lọc. Các biện pháp này không bảo đảm mọi câu AI sinh ra đều đúng.

Domain Pack kiểm tra đường dẫn, loại file, kích thước và phiên bản, không chạy script. Cần xem xét chỉ dẫn/chính sách của tác giả trước khi cài. Xóa/gỡ có thể xóa cả lịch sử liên quan.

Sao lưu toàn bộ thư mục dữ liệu khi các tiến trình đã dừng. Snapshot SQLite không chứa file nguồn. Bảo vệ quyền truy cập file CSDL và bản sao lưu vì chúng có thể chứa dữ liệu nhạy cảm.

Xem `SECURITY.md` để báo lỗ hổng. Bản phát hành local chưa cấu hình địa chỉ nhận báo cáo riêng; không công khai tài liệu riêng tư, token hay chi tiết khai thác.
