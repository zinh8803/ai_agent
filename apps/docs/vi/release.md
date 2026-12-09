# Phát hành local

Dự án chuẩn bị gói phát hành trên máy, chưa publish npm hay triển khai tài liệu lên dịch vụ hosting trong công việc này.

```sh
pnpm verify
pnpm release:pack
```

Tarball trong `release/` gồm declarations, mã nguồn, README và giấy phép MIT. pnpm pack đổi tham chiếu dependency workspace. Chỉ publish khi bạn sở hữu scope `@zinh8803` hoặc đã đổi tên package nhất quán.

CI trong `.github/workflows/ci.yml` có Windows/Linux/macOS. Kiểm thử local Windows không thay thế kết quả CI remote. Workflow không có thông tin đăng nhập registry và không tự publish.

Xem `CONTRIBUTING.md`, `SECURITY.md`, `CHANGELOG.md`, `RELEASE_CHECKLIST.md`. FUNDING.yml chưa có địa chỉ tài trợ. MIT áp dụng cho mã dự án; model và tài liệu nhập có giấy phép riêng. Sau các bản sửa, cần đóng gói lại để tarball phản ánh mã mới nhất.
