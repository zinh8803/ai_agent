# Tạo ảnh trên máy

Mở **Tạo ảnh** (`/images`) để biến mô tả thành một ảnh PNG bằng ComfyUI chạy cùng máy với LocalKnowledge. Model chat Ollama không cung cấp workflow tạo ảnh này. Chức năng không dùng tài khoản, API key, endpoint cloud hoặc tự tải model.

## Cài ComfyUI trước

Làm theo [hướng dẫn cài thủ công chính thức](https://docs.comfy.org/installation/manual_install) trong môi trường Python riêng. Chọn dependency phù hợp phần cứng. Máy không có GPU được hỗ trợ có thể chạy CPU, nhưng chậm; dự án chưa benchmark thời gian hay cấu hình tối thiểu cho tạo ảnh.

Đặt **checkpoint SD1.x hoặc SDXL dạng `.safetensors`** từ nguồn tin cậy, có giấy phép phù hợp vào `ComfyUI/models/checkpoints`. Workflow đầu tiên cần checkpoint có model, CLIP và VAE. Chưa hỗ trợ FLUX, model tách nhiều thành phần, LoRA, sửa ảnh hay workflow tự nhập. Model xuất hiện trong danh sách chưa bảo đảm kiến trúc tương thích. Model và dependency có thể chiếm nhiều GB; cần chủ động cài, ứng dụng không tự tải.

Trong thư mục cài ComfyUI, chạy:

```sh
python main.py --listen 127.0.0.1 --port 8188
```

Để chạy CPU, thêm `--cpu`; xem [các cờ khởi động chính thức](https://github.com/Comfy-Org/ComfyUI/blob/master/comfy/cli_args.py). Giữ engine chỉ lắng nghe loopback. LocalKnowledge mặc định kết nối `http://127.0.0.1:8188`. Có thể đặt `LKA_COMFYUI_BASE_URL` trong shell của server để đổi cổng loopback rồi restart. URL máy khác, redirect, path, credentials và query đều bị chặn.

## Tạo và lưu ảnh

1. Vào **Tạo ảnh**, bấm **Kiểm tra kết nối**.
2. Chọn checkpoint đã cài và nhập mô tả. Phần lớn checkpoint SD phù hợp prompt tiếng Anh hơn; ứng dụng không tự dịch hoặc gửi prompt sang model khác.
3. Bắt đầu ở **512 × 512**, 20 bước. Tùy chọn nâng cao có nội dung cần tránh và seed; để seed trống để chọn ngẫu nhiên. Seed không bảo đảm ảnh giống tuyệt đối giữa các phiên bản engine/phần cứng.
4. Bấm **Tạo ảnh**. Mỗi runtime chỉ chạy một yêu cầu, deadline 30 phút. Thời gian hiển thị bao gồm chờ hàng đợi ComfyUI, không phải phần trăm tiến độ giả. Có thể chuyển trang rồi quay lại khi server vẫn đang chạy.
5. Xem, tải PNG hoặc xóa khỏi thư viện local. Giới hạn 200 ảnh. Sau restart server, ảnh hoàn tất vẫn còn; job đang chạy không được khôi phục và có thể vẫn nằm trong ComfyUI.

**Dừng chờ** hủy chờ ở ứng dụng và thử hủy đúng job theo ID. ComfyUI cũ có thể tiếp tục job đang chạy. Kiểm tra hàng đợi ComfyUI trước khi thử lại; ứng dụng không gửi lệnh interrupt toàn bộ làm dừng job khác.

## Dữ liệu và quyền riêng tư

Chỉ prompt và thông số người dùng nhập được gửi tới ComfyUI local, không đính kèm tài liệu kho kiến thức hay lịch sử chat. Workflow chỉ dùng các node tích hợp cố định; không nhận workflow/code tùy ý từ client. ComfyUI và node/model đã cài là thành phần local cần tin cậy, không được LocalKnowledge sandbox.

Ảnh và metadata prompt/thông số lưu trong `dataDir/generated-images`; ComfyUI cũng lưu bản output và lịch sử riêng. Metadata PNG có thể chứa prompt. Xóa ở thư viện không xóa bản trong ComfyUI hoặc backup. Sao lưu SQLite không kèm ảnh: khi hệ thống rảnh, sao lưu toàn bộ thư mục dữ liệu để giữ đầy đủ. Dữ liệu chưa mã hóa ở tầng ứng dụng. Endpoint ảnh dùng cùng token/Origin/Host như tài liệu; chưa phân quyền riêng từng khách hàng.

Ảnh do AI tạo không phải nguồn trích dẫn hay sự thật đã kiểm chứng. Nếu engine chưa có hoặc tạo ảnh lỗi, giao diện báo rõ, không dùng ảnh mẫu để giả kết quả.

## API

- `GET /api/images/status`: trạng thái engine/model và job đang chạy.
- `POST /api/images/jobs`: tạo job (`prompt`, `checkpoint`, tùy chọn `negativePrompt`, `width`, `height`, `steps`, `seed`); trả 202.
- `GET /api/images/jobs/:id`: đọc trạng thái.
- `POST /api/images/jobs/:id/cancel`: dừng chờ, body `{}`.
- `GET /api/images`: metadata ảnh đã lưu.
- `GET /api/images/:id/file`: tải PNG qua xác thực, không đặt token trong URL.
- `DELETE /api/images/:id`: xóa bản đã lưu của ứng dụng.

Tích hợp dựa trên [HTTP API ComfyUI chính thức](https://docs.comfy.org/development/comfyui-server/comms_routes).
