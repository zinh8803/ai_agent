# Sử dụng và chuẩn bị dữ liệu theo lĩnh vực

## Chạy ứng dụng

Từ gốc repository chạy `pnpm install`, `pnpm build`, `pnpm start` bằng Node >=22.13 và pnpm11.5.1. Mở http://127.0.0.1:4317; tài liệu tại /docs/.

1. Tạo Knowledge Base riêng cho từng lĩnh vực hoặc phiên bản tài liệu.
2. Upload TXT, Markdown, PDF có text layer, DOCX, JSON, CSV hoặc HTML. PDF scan phải OCR bên ngoài trước; ứng dụng chưa có OCR.
3. Kiểm tra trạng thái Ready, xem document/chunks để chắc chắn nội dung được đọc đúng.
4. Tạo Agent chọn đúng KB. Bắt đầu bằng Lite; không cần model hoặc embedding. Chọn Strict Domain và Require Citations.
5. Hỏi 10–20 câu có đáp án biết trước, mở citation và kiểm tra nguồn; thêm câu ngoài phạm vi và câu thiếu bằng chứng.
6. Với Standard: Ollama cần qwen3:4b và bge-m3 đã cài. Đặt embedding model cho KB, rebuild vectors, chọn Standard cho Agent. Thay embedding model phải rebuild.

## Tìm tài liệu ở đâu

| Lĩnh vực | Nguồn khởi đầu | Cách chuẩn bị |
| --- | --- | --- |
| Lập trình Yii2 | [Hướng dẫn chính thức Yii2](https://www.yiiframework.com/doc/guide/2.0/en) | Chọn đúng phiên bản; lưu từng chủ đề thành Markdown/HTML, giữ code và heading |
| Đào tạo, khoa học cơ bản | [OpenStax](https://openstax.org/higher-education) | Chọn chương cần dùng, tải PDF có văn bản; kiểm tra giấy phép của từng sách trước khi chia sẻ |
| Dữ liệu công khai | [Data.gov catalog](https://catalog.data.gov/) | Chọn dataset kèm mô tả trường, đơn vị, thời gian cập nhật; dùng CSV/JSON và tài liệu giải thích |
| Nhân sự, vận hành | Quy trình, FAQ, chính sách do đơn vị bạn quản lý | Dùng bản được phê duyệt, bỏ dữ liệu cá nhân không cần thiết; không nhập lẫn chính sách hết hiệu lực |
| Sản phẩm, bán hàng | Manual, bảng thông số, chính sách bảo hành chính thức | Mỗi dòng sản phẩm/phiên bản có tên rõ ràng; ghi ngày áp dụng và vùng thị trường |

Đây là kho truy xuất tri thức, không phải công cụ huấn luyện/fine-tune model. CSV số liệu lớn không biến Agent thành SQL hoặc công cụ tính toán thống kê; nên bổ sung bản mô tả và tổng hợp đã kiểm chứng.

## Tổ chức dữ liệu

Bắt đầu với 10–30 tài liệu tốt thay vì tải toàn bộ website. Mỗi file tập trung một chủ đề; giữ tiêu đề, mục, mã sản phẩm, đơn vị và bảng cần thiết. Loại menu, quảng cáo, tài liệu trùng và nội dung không liên quan. Ứng dụng không tự crawl website khi dán URL: cần tải/chuyển tài liệu thành file trước khi upload.

Ghi ngay đầu tài liệu: tên, tác giả/đơn vị, URL nguồn, phiên bản, ngày hiệu lực, ngày lấy và giấy phép. Đây là nội dung nguồn để truy xuất, không phải bộ lọc metadata tự động. Ví dụ:

```text
# Chính sách bảo hành máy A — phiên bản 2026-12
Nguồn: URL chính thức hoặc mã tài liệu nội bộ
Đơn vị ban hành: ...
Hiệu lực: ...
Ngày lấy: ...
Quyền sử dụng: ...

## Thời hạn bảo hành
Nội dung đã xác minh...
```

Tách KB nếu hai phiên bản có quy định mâu thuẫn. Với quy định pháp luật/y tế, giữ văn bản gốc, ngày hiệu lực và người chuyên môn duyệt; câu trả lời cần kiểm tra lại với nguồn hiện hành.

## Đóng gói chia sẻ

Sao chép cấu trúc `domain-packs/example`, đổi manifest id/name/version, instructions, policies và thay file trong knowledge. Chỉ chia sẻ tài liệu có quyền phân phối; giấy phép MIT của phần mềm không áp dụng tự động cho tài liệu nhập.

```sh
pnpm lka pack create domain-packs/example example.zip
pnpm lka pack validate example.zip
pnpm lka pack import example.zip
```

Export pack xuất gói gốc, không xuất lịch sử chat hoặc các chỉnh sửa sau khi cài. Gỡ pack xóa KB và dữ liệu liên quan. Backup SQLite trong Settings không bao gồm file nguồn; muốn sao lưu đầy đủ, dừng runtime và sao chép toàn bộ dataDir.

## Đối chiếu nguồn và kiểm tra tài liệu

Trong chat, bấm citation của câu trả lời để mở đoạn nguồn được tô sáng, kèm văn bản trước/sau và trang/tiêu đề nếu có. Nút **Đến đoạn tô sáng** đưa bạn trở lại đoạn đó. Đây là văn bản trích xuất, không phải bố cục PDF gốc và không chứng minh mọi nhận định của AI đều đúng. Nếu tài liệu đã được lập lại chỉ mục hoặc xóa, hãy hỏi lại để có citation mới.

Vào **Kho kiến thức → chọn kho → Xem & kiểm tra** ở tài liệu. Báo cáo hiển thị số ký tự, số đoạn đã lập chỉ mục và cảnh báo văn bản rỗng/quá ngắn, ký tự lỗi, đoạn lặp, tài liệu trùng trong cùng kho hoặc vị trí đoạn không khớp. Bấm **Kiểm tra lại** để cập nhật. File scan cần OCR bằng công cụ riêng trước khi nhập; file lỗi mã hóa nên xuất lại rồi lập lại chỉ mục.

Các kiểm tra chạy local, không gọi model và không mất phí API. Cảnh báo là dấu hiệu cần xem lại, không tự sửa/xóa file và không bảo đảm phát hiện mọi trang bị thiếu hay nội dung sai.

## Tiến độ nhập nhiều file

Khi chọn nhiều file, mỗi file có phần trăm theo công đoạn: đọc văn bản, chia đoạn, tạo vector và lưu chỉ mục. Đây là ước tính công việc, không phải phần trăm thời gian còn lại; lúc gửi file lên server sẽ hiện “Đang gửi file”. Khi tạo vector, giao diện hiện số đoạn đã xử lý. File lỗi được liệt kê riêng; các file còn lại tiếp tục. Chỉ tính nhập thành công khi server xác nhận hoàn tất.

Với kho nhiều chủ đề, ghi rõ tên tài liệu/chủ đề trong câu hỏi và kiểm tra nguồn trích dẫn. Low ưu tiên đường tìm từ khóa khi cụm từ khớp rõ, vẫn dùng tìm kiếm ngữ nghĩa khi chưa khớp; hệ thống xếp hạng lại để giảm ưu tiên mục lục và tài liệu tham khảo. Chọn Medium khi cần tổng hợp nhiều ý. Tốc độ còn phụ thuộc thời gian model nạp và sinh đáp án; thêm tài liệu không đồng nghĩa đưa toàn bộ kho vào model.

## Giải thích mở rộng và ví dụ tự tạo

Trong Chat, chọn **Cách trả lời → Giải thích mở rộng** cạnh Low/Medium/High. Chế độ này dùng tài liệu làm nền rồi tự tạo ví dụ và giải thích từng bước; phần ví dụ có nhãn riêng, không được coi là trích từ tài liệu. Thử hỏi: “Giải thích tính đóng gói và cho ví dụ code C# ngắn với lớp BankAccount, giải thích từng bước.” Chọn Medium nếu cần code chi tiết.

Cần Standard hoặc Agent; Lite chỉ trích xuất tài liệu. Lựa chọn áp dụng cho lần gửi/tạo lại và không sửa cấu hình trợ lý. Kiến thức nền vẫn phải có nguồn hợp lệ; thiếu nguồn sẽ không tạo ví dụ; ứng dụng tự tách phần trích dẫn và phần AI sinh. Ví dụ dùng kiến thức sẵn có của model local, không duyệt web, không train lại, không mất phí API; code không tự động chạy hoặc được chứng nhận đúng. Câu trả lời mở rộng hiện sau bước kiểm tra nguồn.
