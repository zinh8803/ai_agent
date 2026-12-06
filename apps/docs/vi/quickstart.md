# Khởi động nhanh

Cài Node.js >=22.13 và pnpm 11.5.1. Từ thư mục repository, chạy:

```sh
pnpm install
pnpm build
pnpm start
```

Mở `http://127.0.0.1:4317`. Tạo kho kiến thức không có embedding model, tải TXT/Markdown lên, tạo trợ lý **Lite**, rồi đặt câu hỏi chứa từ khóa trong tài liệu. Nhấn citation để kiểm tra trích đoạn.

Để dùng Standard Mode, tự xác nhận tải `qwen3:4b` và `bge-m3` qua Ollama/Settings, chọn embedding model cho KB và xây dựng lại vector. Không có tải model tự động.

## Gói kiến thức

Trong màn hình Kho kiến thức, nhập ZIP tại Domain Packs. Gói tạo KB và trợ lý riêng. Có thể xuất gói gốc, lập lại chỉ mục hoặc gỡ gói. Gỡ gói xóa KB và lịch sử liên quan; xuất gói không chứa hội thoại cá nhân.

```sh
pnpm lka pack create domain-packs/example example.zip
pnpm lka pack validate example.zip
pnpm lka pack import example.zip
```

## Dữ liệu và giới hạn

Dữ liệu mặc định ở `.lka-data/`. File `.env.example` chỉ hướng dẫn biến môi trường; ứng dụng không tự đọc `.env`. Snapshot trong Settings chỉ sao lưu SQLite. Muốn có cả file nguồn, dừng runtime và sao chép toàn bộ thư mục dữ liệu.

Đây là bản phát hành local; chưa publish npm/GitHub. Benchmark phải ghi rõ máy và model đo thực tế, chưa được coi mục tiêu RAM 8/16 GB là cấu hình tối thiểu đã chứng nhận.

Xem [SDK](./sdk), [Gói chuyên ngành](./domain-packs) và [khắc phục lỗi](./troubleshooting).
