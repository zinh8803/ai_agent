# Gói chuyên ngành

Domain Pack là ZIP có `manifest.json` ở thư mục gốc, chứa chỉ dẫn, thư mục tài liệu, giấy phép và tùy chọn thuật ngữ/chính sách. Xem ví dụ `domain-packs/example/`.

```json
{
  "id": "local-runtime-guide",
  "name": "Hướng dẫn local",
  "version": "1.0.0",
  "description": "Tài liệu hướng dẫn runtime",
  "author": "LocalKnowledge Agent contributors",
  "license": "MIT",
  "supportedLanguages": ["vi", "en"],
  "runtimeCompatibility": "^0.1.0",
  "knowledgeDirectory": "knowledge",
  "instructionsPath": "instructions.md",
  "defaultPolicies": { "mode": "lite", "strictDomainMode": true, "requireCitations": true }
}
```

Manifest từ chối khóa lạ. Phiên bản dùng SemVer. `policies.json` chỉ được đổi chính sách cho phép, không chứa lệnh shell, endpoint tùy ý hay công cụ lạ. `glossary.json` là mảng `{ "term": "...", "definition": "..." }`, được lập chỉ mục như tài liệu thuật ngữ.

Nhập qua màn hình Kho kiến thức, CLI hoặc SDK. Mỗi lần cài tạo kho và trợ lý riêng; lỗi sẽ hoàn tác phần nhập dở. Không tự tải model. Mặc định Lite trừ khi chính sách chỉ định khác; chế độ tạo câu trả lời cần model chat local.

Xuất trả bản gốc đã kiểm tra, không gồm chỉnh sửa hay hội thoại cá nhân. Tạo lại sẽ lập chỉ mục kho của gói. Gỡ sẽ xóa kho và trợ lý/lịch sử liên quan. ID đã cài không được âm thầm ghi đè.

## Giới hạn gói

Tối đa 50 MiB nén, 100 MiB giải nén, 20 MiB mỗi file, 512 mục, tỷ lệ nén 200. Kiểm tra số byte thực tế. Từ chối đường dẫn tuyệt đối/đi ngược thư mục/ổ đĩa/ADS, tên thiết bị Windows, tên trùng không phân biệt hoa thường, symlink, file đặc biệt và ZIP mã hóa. DOCX được kiểm tra giải nén thêm một lần.

Chấp nhận TXT, Markdown, PDF, DOCX, JSON, CSV, HTML. Không thực thi tài liệu hay script. Chỉ cài gói có tác giả và chính sách bạn tin cậy.
