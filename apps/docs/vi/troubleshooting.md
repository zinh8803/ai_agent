# Khắc phục lỗi

## Không kết nối Ollama hoặc thiếu model

Mở Ollama hoặc chạy `ollama serve`, kiểm tra URL trong Cài đặt. Làm mới danh sách model. Chỉ tải khi bấm xác nhận. Có thể dùng Lite không embedding nếu không cần model.

## Trả lời chậm

Chọn **Low** ngay dưới ô nhập chat để giảm số đoạn nguồn và giới hạn đáp án; chọn Medium khi tóm tắt. High dùng nhiều ngữ cảnh hơn và có thể chậm hơn. Các mức này không đổi model hay tắt thinking của model suy luận. Lần nạp model đầu tiên và khả năng CPU/GPU/RAM cũng ảnh hưởng thời gian chờ.

## Lỗi cài SQLite

Dùng Node >=22.13, pnpm 11.5.1 và `pnpm install`. Workspace cho phép build better-sqlite3/esbuild, tắt canvas tùy chọn. Nếu sqlite-vec không tải được, hệ thống dùng cosine JavaScript. Một số nền tảng cần bộ công cụ native để biên dịch SQLite.

## Không có đáp án hoặc sai vai trò trong tài liệu

Kiểm tra đúng trợ lý/kho, trạng thái tài liệu Ready và nội dung trích xuất. PDF cần lớp văn bản, chưa hỗ trợ OCR. Tài liệu DOCX/HTML nhập bằng bộ đọc cũ có thể mất nhãn cạnh chữ in đậm; hãy lập lại chỉ mục từ file gốc. Agent có thể từ chối diễn giải vì kiểm chứng bảo thủ dựa trên trích đoạn.

## Đổi model embedding

Tạo lại vector của kho bằng model mới; không trộn vector khác model. Theo dõi jobs đến khi hoàn tất, không coi trạng thái đã xếp hàng là thành công.

## Gói chuyên ngành bị từ chối

Chạy `pnpm lka pack validate <archive>`. Đặt manifest ở gốc ZIP; kiểm tra SemVer, định dạng, đường dẫn, file trùng và giới hạn giải nén. ID đã cài không được ghi đè trực tiếp.

## Cổng, Origin hoặc token

Kiểm tra `LKA_SERVER_PORT`, `LKA_ALLOWED_ORIGINS` gồm giao thức/cổng, proxy Vite và bearer token. Không tự đọc file `.env`. Chạy `pnpm build` nếu tài liệu tại `/docs/` chưa khả dụng.

## Đáp án bị thay bằng trích đoạn

Khi bật bắt buộc nguồn, citation phải khớp nội dung nguồn hiện tại. Thiếu/sai citation sẽ chuyển sang các trích đoạn có nhãn, hoặc báo thiếu bằng chứng. Citation hợp lệ chỉ xác minh nguồn, chưa chứng minh mọi nhận định là đúng.

Nội dung đang phát là bản nháp. Stream bị ngắt hoặc hết giới hạn token là lỗi, không phải đáp án hoàn tất. Bản nháp bị ngắt chỉ giữ ở màn hình hiện tại. Chạy `pnpm evaluate:accuracy` với qwen2.5:3b có sẵn để kiểm tra bộ dữ liệu nhỏ; xem giới hạn trong `benchmarks/accuracy-local.json`.
