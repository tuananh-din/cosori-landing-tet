# Tổng quan dự án và PDR

Cập nhật: 2026-12-24 · Phiên bản: 1.0.0 (theo `package.json`) · Trạng thái: đã triển khai. Kiểm thử tự động: 371/371 đạt (Node 24). Smoke test trên trình duyệt: đã làm ngày 2026-12-24. Code review: xong 4 vòng.

## 1. Tổng quan

Landing "Tết nhẹ việc bếp" của COSORI Việt Nam, render từ dữ liệu JSON, kèm một mini-CMS (trang quản trị `/admin/`) để người làm marketing tự sửa nội dung mà không cần lập trình viên.

Dự án là Node.js thuần, không dependency, chạy bằng `npm start`.

## 2. Người dùng

| Vai trò | Nhu cầu chính | Mức kỹ thuật |
|---|---|---|
| Quản trị viên (chủ dự án, marketing) | Sửa chữ, ảnh, sản phẩm, ưu đãi; xem trước; xuất bản; quay lại bản cũ | Không lập trình |
| Khách truy cập | Xem landing, bấm sang Shopee, xem công thức và video | — |
| Lập trình viên (bảo trì) | Triển khai, sao lưu, sửa renderer hoặc admin | Node.js |

## 3. Vấn đề và mục tiêu

- **Vấn đề**: bản demo là site tĩnh đã dựng sẵn, không sửa được nếu không biết code; mọi thay đổi đều phải làm lại từ đầu.
- **Mục tiêu**:
  1. Trang render từ một nguồn dữ liệu duy nhất.
  2. Admin đủ đơn giản để sửa và xuất bản không cần hướng dẫn kỹ thuật.
  3. Xem trước giống 100% trang thật.
  4. Dễ triển khai: một máy chủ Node hoặc một thư mục tĩnh.

## 4. Phạm vi

### Trong phạm vi

- Trang chủ render từ JSON (SSR), có tương tác: menu, bộ lọc công thức, hộp thoại, video, dataLayer.
- Admin: khối trang, sản phẩm dùng chung, media, cài đặt (SEO, thương hiệu, GTM, liên hệ), lịch sử, xem trước trực tiếp.
- Nháp, xuất bản, khôi phục phiên bản, sao lưu và nhập JSON.
- Xuất trang tĩnh ra `dist/`.

### Ngoài phạm vi (hiện tại)

- Nhiều tài khoản và phân quyền. Chỉ có một mật khẩu chung.
- Đa ngôn ngữ. Giao diện và nội dung chỉ tiếng Việt.
- Thống kê, A/B test, CRM. Chỉ phát sự kiện dataLayer.
- Cơ sở dữ liệu. Dữ liệu là file JSON.

## 5. Yêu cầu chức năng

| ID | Yêu cầu | Trạng thái |
|---|---|---|
| FR-01 | Trang chủ hiển thị nội dung đã xuất bản | Đã có |
| FR-02 | Admin đăng nhập bằng mật khẩu, phiên 12 giờ | Đã có |
| FR-03 | Tự lưu nháp sau khoảng 2,5 giây; undo/redo | Đã có |
| FR-04 | Xem trước trực tiếp, ba cỡ màn hình, click-to-edit | Đã có |
| FR-05 | Xuất bản kèm danh sách kiểm tra cảnh báo | Đã có |
| FR-06 | Lưu 30 phiên bản xuất bản, khôi phục vào nháp | Đã có |
| FR-07 | Quản lý sản phẩm dùng chung, cảnh báo khi xóa sản phẩm đang dùng | Đã có |
| FR-08 | Thư viện ảnh/video: tải lên, lọc, xóa, tải media ngoài về máy chủ | Đã có |
| FR-09 | Thêm, nhân bản, xóa khối tự do; đổi thứ tự; ẩn/hiện khối | Đã có |
| FR-10 | Đổi id (anchor) khối, tự cập nhật các liên kết `#id` | Đã có |
| FR-11 | Gắn GTM khi mã hợp lệ; phát sự kiện dataLayer | Đã có |
| FR-12 | Xuất trang tĩnh ra `dist/` | Đã có |
| FR-13 | Sao lưu và nhập nội dung dạng JSON | Đã có |
| FR-14 | Kiểm thử tự động (`npm test`) | **Đã có** |

## 6. Yêu cầu phi chức năng

| ID | Yêu cầu | Cách đáp ứng |
|---|---|---|
| NFR-01 | Không dependency; Node ≥ 22 | Chỉ dùng module Node |
| NFR-02 | An toàn khi hiển thị nội dung | Escape và lọc URL trong renderer dùng chung |
| NFR-03 | Chống CSRF và đăng nhập brute-force | Header `x-cms-request`; trong 10 phút: 5 lần mỗi khách, 50 lần tất cả khách lạ; trình duyệt đã từng đăng nhập có lượt riêng |
| NFR-04 | Không mất dữ liệu khi ghi | Ghi nguyên tử; hàng đợi ghi tuần tự; ghi xong rồi mới dừng máy chủ |
| NFR-05 | Không ghi đè khi hai tab sửa cùng lúc | `baseRev` và xung đột 409 |
| NFR-06 | Video tua được trên Safari | Phục vụ file có `Range` |
| NFR-07 | Một khối lỗi không làm hỏng cả trang | Trường sai kiểu coi là trống; bắt lỗi từng khối; dựng thử trước khi xuất bản |
| NFR-08 | Dữ liệu nằm trong một thư mục để sao lưu | `DATA_DIR` (mặc định `data/cms/`) |

## 7. Tiêu chí chấp nhận

Đối chiếu bằng đọc mã nguồn và bộ test trong `tests/` (xem [codebase-summary](./codebase-summary.md#script-và-kiểm-thử)). Một mục được đánh dấu khi có test phủ, hoặc đã kiểm tay trên trình duyệt ngày 2026-12-24 (đăng nhập, xem trước trực tiếp, sửa khi bấm vào trang, kéo đổi thứ tự khối, hoàn tác/làm lại, Ctrl/⌘+S, tự lưu nháp, xuất bản, upload, chọn từ thư viện, cảnh báo khi xóa media, nhập JSON, đăng xuất, hộp xung đột phiên bản, khôi phục phiên bản, xem trên điện thoại).

- [x] Mở `/` sau khi xuất bản thấy nội dung mới mà không cần khởi động lại. (Test: "publish makes the new title appear on GET /"; kiểm tay: xuất bản.)
- [x] Sửa nội dung trong `/admin/` mà không bấm Xuất bản thì trang chủ không đổi. (Test: "the public page does not show the draft title before publish".)
- [x] Xóa sản phẩm đang dùng có cảnh báo và gỡ liên kết ở các khối. (Test phủ phần logic: `describeProductUsage`, `removeProductReferences`; kiểm tay trên trình duyệt: hộp cảnh báo, xóa, hoàn tác.)
- [x] Upload SVG bị từ chối; file trên 80 MB bị từ chối. (Test: SVG trả 415; Content-Length trên 80 MB trả 413.)
- [x] Xuất tĩnh không chứa `/admin/`. (Kiểm tay ngày 2026-12-24 trên một bản xuất đặt ở thư mục con `/tet/`: không có link hay file admin, không có thuộc tính của trình sửa; trang chạy đủ trên trình duyệt.)
- [x] Bộ test tự động đạt 100%. (`npm test` ngày 2026-12-24: 371/371 đạt trên Node 24, gồm cả 8 test xuất tĩnh.)
- [x] Smoke test trên trình duyệt. Đã làm ngày 2026-12-24 (danh sách kiểm tay ở đầu mục này).

## 8. Chỉ số thành công

Chưa có chỉ số kinh doanh được xác định trong tài liệu này. Cần chủ dự án bổ sung (ví dụ tỉ lệ bấm sang Shopee qua sự kiện `outbound_click`).

## 9. Ràng buộc và phụ thuộc

- Phụ thuộc: Node.js ≥ 22; GTM (tuỳ chọn); hosting có HTTPS nếu chạy Node.
- Ràng buộc: không dùng dependency; dữ liệu là file, không có cơ sở dữ liệu; một tiến trình Node duy nhất.
- Nội dung mẫu seed dùng ảnh và video trên website demo. Cần tải về máy chủ trước khi công bố.

## 10. Câu hỏi mở

- Domain và hosting thật cho landing: Node host hay tĩnh?
- Có cần nhiều tài khoản admin và phân quyền không?

## 11. Lịch sử phiên bản

| Ngày | Phiên bản | Ghi chú |
|---|---|---|
| 2026-12-23 | 1.0.0 | Bản đầu: renderer, server, admin, xuất tĩnh, tài liệu |
| 2026-12-24 | 1.0.0 (chưa phát hành) | Bộ test, CSP, thu hồi phiên khi đăng xuất, kiểm tra IP khi import URL, cảnh báo xóa media đang dùng. Xem [changelog](./project-changelog.md) |
