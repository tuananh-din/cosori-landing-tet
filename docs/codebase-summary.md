# Tóm tắt mã nguồn

Cập nhật: 2026-12-24.

Mã nguồn: https://github.com/tuananh-din/cosori-landing-tet (kho công khai, nhánh `main`). Không ghi số dòng code ở đây: con số đó lỗi thời ngay sau mỗi lần sửa.

## Cấu trúc thư mục

```
Cosori/
├── server.mjs                  # Điểm vào (npm start)
├── Mo-Admin.command            # Bấm đúp trên máy Mac: chạy máy chủ và mở trang quản trị
├── server/                     # Backend: HTTP, API, xác thực, dữ liệu, media, tải URL
├── public/
│   ├── shared/                 # Renderer và luật nội dung dùng chung (SSR + xuất tĩnh + xem trước + kiểm tra)
│   ├── assets/                 # Trang chủ: CSS và tương tác
│   └── admin/                  # Trang quản trị (SPA bằng ES module)
├── scripts/                    # Xuất trang tĩnh ra dist/
├── tests/                      # Bộ kiểm thử node:test (xem bảng Kiểm thử bên dưới)
├── data/
│   ├── seed-content.json       # Nội dung mẫu (được commit)
│   └── cms/                    # Dữ liệu chạy thật (không commit)
├── plans/                      # Kế hoạch, báo cáo
├── docs/                       # Tài liệu kỹ thuật (thư mục này)
├── .env.example                # Mẫu biến môi trường
├── package.json                # Script và engines; không có dependency
└── ban-admin-cu/               # Bản admin cũ, cất nguyên vẹn; không có gì ở trên dùng tới
```

## Backend (`server/`)

| File | Vai trò |
|---|---|
| `config.mjs` | Đọc `.env` (không ghi đè biến môi trường có sẵn), đường dẫn, giới hạn, `ensureAdminPassword()` |
| `app-server.mjs` | Router HTTP (chỉ nhận đường dẫn dạng chuẩn), header bảo mật, Content-Security-Policy cho `/admin/*` và `/`, trang lỗi tiếng Việt |
| `api-routes.mjs` | Bảng route `/api/*`; `GET /api/media` đánh dấu file đang dùng ở trang đã xuất bản (`live`) |
| `auth-session.mjs` | Đăng nhập, cookie ký HMAC (phiên, và trình duyệt đã từng đăng nhập), thu hồi phiên khi đăng xuất (trong bộ nhớ), kiểm tra CSRF |
| `login-attempt-limiter.mjs` | Giới hạn nhập sai trong 10 phút: 5 lần mỗi khách, 50 lần tất cả khách lạ; trình duyệt đã từng đăng nhập có lượt riêng (bộ đếm trong bộ nhớ) |
| `network-address.mjs` | Nhận diện địa chỉ không thuộc Internet công cộng (`isNonPublicAddress`), gom IPv6 theo /64 (`visitorNetwork`) |
| `content-store.mjs` | Nháp, xuất bản, lịch sử, khôi phục; ghi nguyên tử, cả nhóm file hoặc không file nào |
| `content-validator.mjs` | `validateContent`: trả 422 nếu cấu trúc sai (luật ở `public/shared/landing-content-rules.mjs`). `assertRenders`: trả 422 nếu trang không dựng được, gọi trước khi xuất bản |
| `media-store.mjs` | Upload stream, giới hạn 80 MB, import URL, xóa, chặn SVG/HTML, dọn file tải dở khi khởi động |
| `public-url-downloader.mjs` | Tải file từ URL công khai: kiểm tra IP khi kết nối và ở mỗi lần chuyển hướng, chặn địa chỉ nội bộ, timeout 180 s |
| `http-helpers.mjs` | `HttpError`, JSON/HTML response, đọc body có giới hạn, phục vụ file tĩnh có Range |

## Renderer và luật dùng chung (`public/shared/`)

| File | Vai trò |
|---|---|
| `landing-page-renderer.mjs` | `renderLandingDocument`, `renderLandingBody`, `renderSectionById`, `buildClientData`; hằng `SECTION_TYPE_IDS` |
| `landing-theme-css.mjs` | `buildThemeCss`: theme → biến CSS, gồm các màu pha tính sẵn (`mixColors`); hằng `THEME_DEFAULTS`, `FONT_STACKS` |
| `html-escape-and-url-sanitizer.mjs` | `esc`, `safeUrl`, `safeColor`, `jsonForScript`, `linkAttrs`, `isSlug`, `pickOwn` (tra cứu theo khóa lấy từ nội dung), `asText` / `asList` (giá trị sai kiểu được coi là trống) |
| `landing-content-rules.mjs` | Luật cấu trúc nội dung (`findContentProblem`). Server kiểm tra khi lưu; admin kiểm tra khi nhập file JSON |
| `landing-render-context.mjs` | Ngữ cảnh render chung: danh sách sản phẩm, khối, id neo công thức, hàm tạo thuộc tính `data-edit` |
| `landing-sections-intro.mjs` | Khối header, hero, message |
| `landing-sections-video-recipes.mjs` | Khối video, công thức |
| `landing-sections-catalog.mjs` | Khối sản phẩm, ưu đãi, chân trang, khối tự do |
| `landing-gift-icons.mjs` | Biểu tượng dùng cho khối quà tặng |

## Trang chủ (`public/assets/`)

| File | Vai trò |
|---|---|
| `landing.css` | Giao diện trang chủ, dùng biến CSS từ theme; chuyển động nằm trong khối `Motion` |
| `landing-interactions.mjs` | Menu, hộp thoại, video, dataLayer; gọi hai module bên dưới |
| `landing-motion-effects.mjs` | Hiện dần khi cuộn (`data-animate`) và nút "nam châm" (tắt khi bật giảm chuyển động) |
| `landing-recipe-filter.mjs` | Bộ lọc công thức: nhóm, thiết bị, đếm kết quả, trạng thái rỗng |
| `landing-dialog-templates.mjs` | HTML của các hộp thoại |

## Admin (`public/admin/`)

| Nhóm | File | Vai trò |
|---|---|---|
| Khởi động | `index.html`, `admin-app.mjs` | Kiểm tra phiên, nạp nháp, dựng rail, panel, preview |
| Trạng thái | `admin-content-store.mjs`, `admin-undo-history.mjs`, `admin-draft-sync.mjs` | Nội dung đang sửa, hoàn tác/làm lại (80 bước). `admin-draft-sync.mjs` lo mọi việc với máy chủ: tự lưu 2,5 s, gọi lần lượt, xuất bản đúng nội dung lúc bấm, khôi phục, xung đột (409), mất phản hồi |
| Thanh trên | `admin-topbar.mjs` | Trạng thái, nút lưu/xuất bản, phím tắt, hộp xung đột, chặn rời trang khi chưa lưu |
| Kiểm tra | `admin-publish-checklist.mjs` | Cảnh báo trước khi xuất bản |
| Schema | `admin-schema-*.mjs`, `admin-schema-sections-index.mjs` | Định nghĩa trường của từng loại khối, cài đặt, sản phẩm |
| Form | `admin-form-registry.mjs`, `admin-form-fields.mjs`, `admin-form-list-field.mjs`, `admin-form-media-field.mjs` | Sinh form từ schema; ô ảnh/video có "Chọn ảnh" |
| Panel | `admin-panel-sections.mjs`, `admin-panel-products-and-settings.mjs`, `admin-panel-history.mjs` | Khối trang; sản phẩm, cài đặt, sao lưu và nhập JSON; lịch sử |
| Media | `admin-media-library.mjs`, `admin-media-picker-dialog.mjs`, `admin-media-localize.mjs` | Thư viện (cảnh báo khi xóa), hộp chọn ảnh, tải media về máy chủ, đổi link thành `/uploads/...` |
| Xem trước | `admin-preview-frame.mjs`, `preview.html`, `preview-runtime.mjs` | Khung iframe, click-to-edit |
| Tiện ích | `admin-api-client.mjs`, `admin-dom-helpers.mjs`, `admin-object-paths.mjs`, `admin-icons.mjs`, `admin-sortable.mjs`, `admin-login-screen.mjs` | Gọi API, DOM, đường dẫn đối tượng, kéo thả, màn hình đăng nhập |
| Giao diện | `admin-base-layout.css`, `admin-forms-and-lists.css`, `admin-modals-and-panels.css` | Giao diện kiểu WordPress |

## Script và kiểm thử

| Lệnh (`package.json`) | Tác dụng |
|---|---|
| `npm start` | Chạy trang và trang quản trị: `node server.mjs` |
| `npm run cms` | Cùng lệnh với `npm start` (tên dùng trước đây) |
| `npm run cms:dev` | Chạy với tự tải lại: `node --watch server.mjs` |
| `npm run cms:export` | Xuất trang tĩnh ra `dist/` |
| `npm test` | `node --test tests/*.test.mjs`. Chạy cả `scripts-export-static-site.test.mjs`, file này tạo rồi xóa một thư mục tạm trong dự án |

File trong `scripts/`: `export-static-site.mjs` (lệnh xuất), `static-site-content.mjs` (đọc và kiểm tra nội dung đã xuất bản) và `static-site-script-files.mjs` (đổi `.mjs` thành `.js`, sửa các dòng import theo).

File trong `tests/`:

| File | Kiểm tra gì |
|---|---|
| `admin-api-client.test.mjs` | Phản hồi không phải của máy chủ mình (trang đăng nhập Wi-Fi, JSON bị cắt, trang lỗi 502 hoặc 403 của proxy), lệnh không bao giờ có trả lời, và lỗi do máy chủ mình trả |
| `admin-content-store.test.mjs` | Store của admin (undo/redo, lưu, 409, xuất bản, khôi phục, mất phản hồi, lệnh bị gửi hai lần, hai thiết bị, gõ tiếp sau khi bấm Xuất bản, tự lưu 2,5 s) chạy trên server thật |
| `admin-logic-modules.test.mjs` | Logic admin chạy được trên Node: đường dẫn đối tượng, slug, cảnh báo trước xuất bản, `toLibraryPath`, sản phẩm đang dùng |
| `api-integration.test.mjs` | API qua HTTP thật: đăng nhập, CSRF, giới hạn sai, trình duyệt đã từng đăng nhập, nháp và 409, xuất bản, lịch sử, media, file tĩnh và Range, đường dẫn viết lạ, header bảo mật, đăng xuất |
| `scripts-export-static-site.test.mjs` | Script xuất tĩnh: nội dung, đường dẫn tương đối, thay thư mục cũ, từ chối thư mục không an toàn. Tạo và xóa thư mục tạm trong dự án |
| `scripts-static-site-content.test.mjs` | Nội dung để xuất tĩnh: chưa xuất bản thì dùng nội dung mẫu, file hỏng hoặc sai cấu trúc thì dừng. Không ghi vào dự án |
| `scripts-static-site-script-files.test.mjs` | Đổi đuôi `.mjs` thành `.js`: mọi dòng import trong script trang chủ vẫn trỏ đúng file. Chạy trong bộ nhớ, không ghi file |
| `server-content-store.test.mjs` | Lưu nháp, xuất bản, lịch sử (tối đa 30 bản), khôi phục, ghi nguyên tử, xuất bản hỏng giữa chừng, ghi đồng thời, từ chối trang không dựng được |
| `server-content-validator.test.mjs` | Luật cấu trúc: id, loại khối, một hero, trường `enabled`, sản phẩm |
| `server-http-helpers.test.mjs` | Range, chống đi lùi thư mục, giới hạn body JSON, response helper |
| `server-login-attempt-limiter.test.mjs` | Giới hạn theo khách và tổng cộng, trình duyệt đã từng đăng nhập, `X-Forwarded-For` thật và giả (kể cả khi khách ngắt kết nối), IPv6 |
| `server-network-address.test.mjs` | Dải địa chỉ không công khai (gồm NAT64), gom khách theo mạng |
| `server-media-store.test.mjs` | Đặt tên file, upload (chặn SVG, giới hạn 80 MB), liệt kê, xóa, dọn file tải dở, import URL |
| `server-public-url-downloader.test.mjs` | Nhận diện địa chỉ nội bộ, kiểm tra DNS và chuyển hướng, giới hạn thời gian |
| `shared-html-escape-and-url-sanitizer.test.mjs` | `esc`, `safeUrl`, `safeColor`, `isSlug`, `jsonForScript`, `asText`, `asList` |
| `shared-landing-page-renderer.test.mjs` | Renderer trên nội dung mẫu: `data-edit`, khối ẩn, GTM, ảnh chia sẻ, chống XSS, theme, cách ly lỗi từng khối |
| `shared-landing-theme-css.test.mjs` | Theme → biến CSS, màu pha khớp `color-mix()` của trình duyệt, giá trị sai quay về mặc định |
| `shared-renderer-malformed-content.test.mjs` | Thay lần lượt từng trường của nội dung mẫu bằng dữ liệu sai kiểu: trang, hộp thoại và hàm phụ của admin không được lỗi hay in "[object Object]" |
| `support-test-env.mjs` | Hàm phụ dùng chung cho test (không phải file test) |

## Dữ liệu và file không commit

`.gitignore` loại trừ `.env`, `data/*` (trừ `data/seed-content.json`), `dist/`, `node_modules/` và dữ liệu của bản cũ nếu có người mở lại nó (`ban-admin-cu/data/`, `ban-admin-cu/public/assets/`, `xuat-web/`).

## Ghi chú

- Bản admin cũ được cất trong `ban-admin-cu/` từ 2026-12-24 và không được mô tả ở đây.
- Cách chạy test và kết quả gần nhất: xem [code-standards.md](./code-standards.md#kiểm-thử).
