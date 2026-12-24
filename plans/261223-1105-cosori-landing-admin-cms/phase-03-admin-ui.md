# Phase 03 — Admin UI kiểu WordPress Customizer

## Context Links
- [plan](plan.md) · [phase 02](phase-02-server-api-auth-media.md)

## Overview
Priority: P1 · Status: done (2026-12-24) · `/admin`: topbar + rail + panel chỉnh sửa + preview iframe trực tiếp.

## Key Insights
- Form sinh từ schema (text, textarea, number, url, select, toggle, color, image, video, checklist, group, list).
- Preview nhận nội dung qua postMessage, chỉ render lại khối thay đổi (giữ vị trí cuộn).
- Chế độ "Bấm để sửa": click phần tử preview → mở đúng ô; focus ô → làm nổi phần tử trên preview.

## Requirements
- Khối trang: kéo thả, ẩn/hiện, thêm/nhân bản/xoá khối tuỳ biến, sửa id neo.
- Sản phẩm, Cài đặt (nhận diện, màu/font, SEO + xem trước Google, GTM, liên hệ), Lịch sử (khôi phục, huỷ nháp, sao lưu/nhập JSON), Thư viện media (upload kéo thả, URL, tải media demo về, xoá cảnh báo đang dùng).
- Tự lưu nháp 2.5s, Hoàn tác/Làm lại, Ctrl/Cmd+S, cảnh báo rời trang, xử lý xung đột 409, hết phiên → đăng nhập lại không mất dữ liệu.
- Preview Desktop/Tablet/Mobile (scale-to-fit).

## Architecture
`public/admin/admin-app.mjs` khởi động → store (`admin-content-store.mjs`) phát sự kiện change/structure/replace/status → panel + preview + topbar cập nhật.

## Related Code Files
Create: `public/admin/index.html`, `public/admin/preview.html`, `public/admin/*.css`, `public/admin/*.mjs` (phẳng, không có thư mục `css/` hay `js/`).

## Implementation Steps
1. DOM helpers, icons, API client, store. 2. Form registry + fields + list + sortable. 3. Schemas. 4. Panels. 5. Media library. 6. Preview frame + runtime. 7. Topbar, login, app shell. 8. CSS.

## Todo List
- [x] core (`admin-dom-helpers.mjs`, `admin-api-client.mjs`, `admin-content-store.mjs`) · [x] fields (`admin-form-registry.mjs`, `admin-form-fields.mjs`, `admin-form-media-field.mjs`, `admin-form-list-field.mjs`, `admin-sortable.mjs`) · [x] schemas (`admin-schema-*.mjs`) · [x] panels (`admin-panel-*.mjs`) · [x] media (`admin-media-library.mjs`, `admin-media-picker-dialog.mjs`, `admin-media-localize.mjs`; "Tải media về máy chủ" chưa chạy với 24 file demo thật) · [x] preview (`admin-preview-frame.mjs`, `preview-runtime.mjs`) · [x] shell (`admin-app.mjs`, `admin-topbar.mjs`, `admin-login-screen.mjs`) · [x] CSS (`admin-*.css`)

## Success Criteria
Sửa mọi chữ/ảnh/link trên landing mà không động vào code; preview khớp trang thật sau xuất bản.
Kết quả: kiểm bằng trình duyệt ngày 2026-12-24 (desktop và phone). Phần DOM admin chưa có test tự động (xem phase 4).

## Risk Assessment
File JS lớn → tách module < 200 dòng. Mất thay đổi → autosave + beforeunload.

## Security Considerations
Không chèn HTML người dùng vào DOM admin (dùng textContent), postMessage kiểm tra origin + source.

## Next Steps
Phase 04 kiểm thử. (Test logic và smoke trình duyệt xong; còn test DOM admin và tải media demo thật.)
