# Dòng lệnh CLI

Chạy `pnpm lka` tại thư mục gốc. Tùy chọn chung: `--data-dir <path>` và `--ollama-url <url>`. Dùng `--help` cho từng lệnh để xem đầy đủ tham số.

```sh
pnpm lka status
pnpm lka kb create "Huong dan"
pnpm lka doc import "Huong dan" ./guide.md
pnpm lka agent create "Tro ly" --kb "Huong dan"
pnpm lka ask "quy trinh sao luu" --agent "Tro ly" --lite
pnpm lka doc list "Huong dan"
pnpm lka kb jobs "Huong dan"
pnpm lka kb rebuild-vectors "Huong dan" --embedding-model bge-m3
```

Ctrl+C hủy câu trả lời đang chạy. Hệ thống chỉ nhập file khi được yêu cầu, không tự quét toàn bộ ổ đĩa.

## Gói chuyên ngành

```sh
pnpm lka pack create domain-packs/example local-runtime-guide.zip
pnpm lka pack validate local-runtime-guide.zip
pnpm lka pack import local-runtime-guide.zip
pnpm lka pack list
pnpm lka pack export local-runtime-guide exported-guide.zip
pnpm lka pack rebuild local-runtime-guide
pnpm lka pack remove local-runtime-guide --yes
```

Tạo/xuất không ghi đè file đã có. Nhập hỗ trợ `--model` và `--embedding-model`; embedding phải bật chủ động và model phải có sẵn trên máy. Gỡ gói xóa kho, trợ lý và lịch sử thuộc gói. Xuất trả bản phân phối gốc, không gồm chỉnh sửa cá nhân hay hội thoại.
