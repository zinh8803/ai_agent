# Đo hiệu năng

```sh
pnpm benchmark -- --mode lite
pnpm benchmark -- --mode standard --model qwen3:4b --embedding-model bge-m3
```

Benchmark dùng kho tạm và văn bản đã lập chỉ mục thật. Standard yêu cầu model local có sẵn, không tự tải. Báo cáo gồm phần cứng, model, số mẫu, thời gian nhập/hỏi, truy xuất/citation, RAM của Node và thông tin bộ nhớ máy/Ollama khi có.

RAM Node không bao gồm tiến trình Ollama hay GPU. RAM máy có cả ứng dụng khác; kích thước model đang nạp không phải đỉnh bộ nhớ đo liên tục. Không suy ra máy 8/16 GB chạy được từ kết quả trên máy 32 GB.

| Chế độ | Số mẫu | Trung vị (ms) | p95 (ms) | Đỉnh RAM Node (MiB) | Đúng cổng và có citation |
| --- | --- | --- | --- | --- | --- |
| Lite | 5 | 4.20 | 18.85 | 88.40 | 5/5 |
| Standard | 5 | 37819.35 | 48215.45 | 98.07 | 5/5 |

Đây là kết quả tải kiểm thử cụ thể trên máy 32 GB, không phải cam kết tốc độ hay cấu hình tối thiểu. Báo cáo gốc nằm trong `benchmarks/lite.json`, `benchmarks/standard.json`; các mục nghiệm thu còn thiếu nằm trong `RELEASE_CHECKLIST.md`. CI mặc định không benchmark LLM thật.
