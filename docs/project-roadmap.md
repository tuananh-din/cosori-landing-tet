# Lộ trình dự án

Cập nhật: 2026-12-24. Trạng thái theo mã nguồn hiện có. Kế hoạch gốc: `plans/261223-1105-cosori-landing-admin-cms/`.

## Các giai đoạn

| # | Giai đoạn | Trạng thái | Ghi chú |
|---|---|---|---|
| 1 | Mô hình nội dung, renderer, trang chủ | Hoàn thành | Có trong mã nguồn |
| 2 | Server: API, xác thực, media, lưu trữ | Hoàn thành | Có trong mã nguồn |
| 3 | Giao diện admin | Hoàn thành | Có trong mã nguồn |
| 4 | Kiểm thử, review, tài liệu | Hoàn thành | Test, smoke test trình duyệt, code review và tài liệu xong (2026-12-24) |

### Giai đoạn 4: chi tiết

| Việc | Trạng thái |
|---|---|
| Tài liệu tiếng Việt (README, `docs/`) | Xong (cập nhật 2026-12-24) |
| Bộ test `node:test` trong `tests/` | Xong. 371/371 đạt trên Node 24 |
| Test xuất tĩnh (`tests/scripts-export-static-site.test.mjs`) và mở thử bản tĩnh | Xong (2026-12-24). Bản tĩnh chạy đủ trên máy chủ web tĩnh, ở thư mục con, cỡ máy tính và điện thoại |
| Smoke test trên trình duyệt: đăng nhập, xem trước, sửa, kéo thả, hoàn tác, tự lưu, xuất bản, upload, cảnh báo xóa, nhập JSON, đăng xuất, xung đột, khôi phục, xem trên điện thoại | Xong (2026-12-24) |
| Code review (sanitizer, store, API, media) | Xong 4 vòng (2026-12-24). Các điểm tìm được đã sửa, trừ những điểm chủ động để lại và việc tách tên miền, xem `phase-04-testing-review-docs.md` trong thư mục kế hoạch |
| Cập nhật trạng thái trong `plan.md` và các file phase | Xong (2026-12-24) |
| Chốt bản chính | Xong (2026-12-24). Dùng bản mới; bản cũ cất trong `ban-admin-cu/`, xem [README](../README.md#bản-quản-trị-cũ) |
| Automated tests cho giao diện admin (form, panel, hộp thoại) | Chưa làm. Hiện chỉ kiểm bằng tay trên trình duyệt |

## Việc đề xuất tiếp theo

Thứ tự theo mức ưu tiên. Đây là đề xuất, chưa phải cam kết.

| Ưu tiên | Đề xuất | Lý do |
|---|---|---|
| Cao | Quyết định domain và hosting (Node hay tĩnh), kèm việc tách trang quản trị sang tên miền riêng | Mã GTM trên trang chủ chung tên miền với `/admin/`, xem [deployment-guide.md](./deployment-guide.md#tách-trang-quản-trị-khỏi-trang-công-khai) |
| Cao | Thử bản tĩnh trên hosting thật | Mới thử trên máy chủ web tĩnh chạy tại máy |
| Trung bình | Tải 24 ảnh/video demo về máy chủ bằng nút trong admin | Tính năng đã có, chưa chạy với file thật |
| Trung bình | Automated tests cho giao diện admin (form, panel, hộp thoại) | Hiện chưa có lưới an toàn tự động cho phần này |
| Thấp | Tài khoản nhiều người, phân quyền | Hiện chỉ có một mật khẩu chung |
| Thấp | Kiểm tra `schemaVersion` trong validator | Trường có trong seed nhưng chưa được kiểm |

## Mốc đã biết

- **Trước khi công bố thật**: bật index, nhập GTM, tải media về máy chủ, địa chỉ chính thức. Xem [deployment-guide.md](./deployment-guide.md#chuẩn-bị-trước-khi-công-bố-thật).
- **Dữ liệu mẫu**: `data/seed-content.json` vẫn dùng ảnh và video trên website demo.
