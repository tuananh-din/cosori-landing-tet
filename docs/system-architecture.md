# Kiến trúc hệ thống

Cập nhật: 2026-12-24 · Phạm vi: `server.mjs` và những gì nó dùng (không gồm `ban-admin-cu/`).

Tổng quan: một máy chủ Node `http` thuần, không framework, không thư viện ngoài. Một bộ renderer dùng chung tạo HTML cho trang chủ (SSR), bản tĩnh xuất ra và khung xem trước trong admin.

## Thành phần

| Thành phần | File chính | Vai trò |
|---|---|---|
| Điểm vào | `server.mjs` | Kiểm tra mật khẩu, khởi tạo dữ liệu, lắng nghe cổng, báo tiếng Việt khi cổng bận |
| Cấu hình | `server/config.mjs` | Đọc `.env`, đường dẫn dữ liệu, giới hạn |
| Router HTTP | `server/app-server.mjs` | Định tuyến `/`, `/admin/*`, `/api/*`, `/uploads/*`, `/assets/*`, `/shared/*`, `/healthz`; header bảo mật và CSP |
| API JSON | `server/api-routes.mjs` | Bảng route `/api/*`, kiểm tra đăng nhập và CSRF |
| Xác thực | `server/auth-session.mjs` | Mật khẩu, cookie ký HMAC, thu hồi phiên khi đăng xuất |
| Giới hạn đăng nhập sai | `server/login-attempt-limiter.mjs`, `server/network-address.mjs` | Đếm lần sai: lượt riêng cho trình duyệt đã từng đăng nhập; khách lạ tính theo địa chỉ và tổng cộng. Địa chỉ lấy từ IP hoặc `X-Forwarded-For` của proxy nội bộ |
| Nội dung | `server/content-store.mjs` | Nháp / xuất bản / lịch sử, ghi file nguyên tử, xung đột 409 |
| Kiểm tra dữ liệu | `server/content-validator.mjs` + `public/shared/landing-content-rules.mjs` | Cấu trúc JSON trước khi lưu (server) và trước khi nhập file (admin); dựng thử trang trước khi xuất bản |
| Media | `server/media-store.mjs` | Upload, import từ URL, xóa, chặn SVG/HTML |
| Tải file từ URL | `server/public-url-downloader.mjs` | Kiểm tra IP thật ở mỗi lần kết nối và chuyển hướng, chặn địa chỉ nội bộ |
| Renderer dùng chung | `public/shared/landing-page-renderer.mjs` | Tạo HTML toàn trang và từng khối |
| Màu và font | `public/shared/landing-theme-css.mjs` | Đổi theme thành biến CSS, tính sẵn các màu pha |
| Tương tác trang chủ | `public/assets/landing-interactions.mjs`, `landing-motion-effects.mjs`, `landing-recipe-filter.mjs` | Menu, hộp thoại, video, dataLayer, hiệu ứng, bộ lọc công thức |
| Khung xem trước | `public/admin/preview.html`, `preview-runtime.mjs` | Nhận nội dung nháp qua postMessage, chỉ vá khối đổi |
| Admin SPA | `public/admin/admin-*.mjs` | Store (undo, tự lưu), form theo schema, panel, media, topbar |
| Xuất tĩnh | `scripts/export-static-site.mjs`, `scripts/static-site-content.mjs`, `scripts/static-site-script-files.mjs` | Ghi `dist/` từ nội dung đã xuất bản (kiểm tra cấu trúc trước); đổi script sang đuôi `.js` |
| Kiểm thử | `tests/*.test.mjs` | Bộ test `node:test`, xem [codebase-summary.md](./codebase-summary.md) |

## Luồng dữ liệu

```mermaid
flowchart LR
  K["Khách truy cập"] -->|"GET /"| APP["app-server.mjs"]
  Q["Quản trị viên /admin/"] -->|"GET /admin/*"| APP
  Q -->|"/api/* + x-cms-request"| API["api-routes.mjs"]
  APP -->|"SSR bản đã xuất bản"| R["landing-page-renderer.mjs"]
  API --> ST["content-store.mjs"]
  API --> MD["media-store.mjs"]
  MD --> PU["public-url-downloader.mjs"]
  ST --> DATA[("data/cms/*.json")]
  MD --> UP[("data/cms/uploads/")]
  APP -->|"/uploads/*"| UP
  Q -->|"cms:render qua postMessage"| PV["preview.html + preview-runtime.mjs"]
  PV --> R
  EX["export-static-site.mjs"] --> R
  EX --> DIST[("dist/ tĩnh")]
```

Ghi chú luồng:

- **Khách**: `/` đọc `content-published.json`, render một lần và cache theo đối tượng nội dung. Khi xuất bản, cache được thay mới.
- **Admin sửa**: mỗi thay đổi được đẩy vào `store`, tự lưu sau 2,5 giây bằng `PUT /api/content/draft`. Mọi lệnh gọi máy chủ của store (`admin-draft-sync.mjs`: lưu, xuất bản, khôi phục, bỏ nháp, tải lại) chạy lần lượt, nên hai lần lưu sát nhau không tự gây xung đột.
- **Ai được thay bản nháp**: server quyết định, ở một chỗ duy nhất là `nextDraft()` trong `content-store.mjs`, dùng chung cho lưu, xuất bản, khôi phục và bỏ nháp. Mỗi lệnh ghi kèm `baseRev` (phiên bản nháp mà trang admin đang biết), `editor` (mã của trang admin đang mở) và `seq` (số thứ tự lệnh).
  - Nhận nếu nội dung đã có sẵn trong nháp, nếu `baseRev` là phiên bản hiện tại, hoặc nếu lần đổi gần nhất do chính trang đó làm (chỉ là câu trả lời bị mất).
  - Còn lại trả 409 kèm `currentRev`, và admin hỏi giữ bản nào. Lệnh cũ của chính trang đó đến sau lệnh mới hơn cũng bị từ chối.
  - `rev` chỉ tăng khi nội dung đổi, nên trình duyệt tự gửi lại một lệnh, hoặc máy khác xuất bản nháp y nguyên, không gây xung đột cho ai.
- **Mất phản hồi**: sau 30 giây không có trả lời thì coi là lỗi mạng (tải media về máy chủ: 4 phút). Phản hồi 2xx hoặc 5xx không phải JSON (trang đăng nhập Wi-Fi, trang lỗi 502 của proxy) cũng vậy. Nháp tự lưu lại sau 10 giây, kể cả khi server báo lỗi 500. Khôi phục hoặc bỏ nháp mà mất phản hồi được coi là chưa làm: nội dung đang mở được lưu lại. Xuất bản mà mất phản hồi thì lần lưu kế tiếp cho biết nội dung đang mở đã lên trang hay chưa (`hasUnpublishedChanges`).
- **Đang đổi phiên bản** (`state.replacing`: khôi phục, bỏ nháp, tải bản mới nhất): không xuất bản được, vì nội dung trên màn hình sắp bị thay. Khi gặp 409, mọi hộp thoại đang mở bị đóng trước khi hỏi giữ bản nào.
- **Xem trước**: admin gửi `cms:render` với toàn bộ nháp. Preview so sánh chữ ký từng khối và chỉ thay khối đổi; nếu thứ tự hoặc sản phẩm đổi, render lại toàn bộ.
- **Xuất bản**: admin gửi đúng nội dung lúc bấm nút; chữ gõ thêm sau đó nằm ở nháp. `POST /api/content/publish` dựng thử trang trước. Nếu một khối đang hiện không dựng được, server trả 422, nêu tên khối và không ghi gì. Nếu được, server ghi bản lịch sử, nháp và bản xuất bản cùng một lượt (được cả ba hoặc không file nào), rồi cắt lịch sử còn 30 bản. `GET /api/revisions` đánh dấu `live` ở phiên bản khách đang xem.
- **Import media từ URL**: `public-url-downloader.mjs` tải file, sau đó `media-store.mjs` lưu vào `uploads/`.

## Cách dữ liệu được lưu

| File | Nội dung | Ghi chú |
|---|---|---|
| `data/cms/content-draft.json` | `{rev, updatedAt, content}` | `rev` tăng mỗi lần lưu |
| `data/cms/content-published.json` | `{rev, publishedAt, content}` | Đây là nguồn cho trang chủ và bản tĩnh |
| `data/cms/revisions/<thời-điểm>.json` | `{id, publishedAt, content}` | Tối đa 30 |
| `data/cms/uploads/` | Ảnh và video | Tên file dạng `ten-khong-dau-<6 ký tự hex>.<đuôi>` |

- Ghi file theo kiểu: ghi ra file `.tmp` ngẫu nhiên, đẩy hẳn xuống đĩa (`flush`) rồi `rename`. Các file đi cùng nhau: ghi xong mọi file `.tmp` rồi mới `rename` file đầu tiên, nên đĩa đầy không để lại trạng thái nửa vời. Mọi thao tác ghi chạy tuần tự trong một hàng đợi trong tiến trình.
- Khi nhận SIGINT hoặc SIGTERM, máy chủ ngừng nhận kết nối mới, cho yêu cầu đang chạy thêm tối đa 5 giây, ghi xong hàng đợi rồi thoát.
- Hàng đợi chỉ có tác dụng trong **một tiến trình**. Không chạy nhiều bản sao server trên cùng thư mục dữ liệu.
- Khi lần đầu chạy, `ensureContentFiles()` tạo `content-published.json` và `content-draft.json` từ `data/seed-content.json`.

## Mô hình nội dung

```json
{
  "schemaVersion": 1,
  "site": { "title": "...", "theme": {}, "contact": {}, "indexable": false, "gtmId": "" },
  "products": [ { "id": "dual-blaze", "name": "..." } ],
  "sections": [ { "id": "hero", "type": "hero", "enabled": true, "data": {} } ]
}
```

- `site`, `products`, `sections` là bắt buộc. `schemaVersion` có trong seed nhưng validator hiện **không kiểm tra** trường này.
- Loại khối được hỗ trợ: `header`, `hero`, `message`, `video`, `recipes`, `products`, `promo`, `footer`, `block`.
- Ràng buộc (`public/shared/landing-content-rules.mjs`, dùng ở server và admin): `id` khối và sản phẩm là slug `a-z0-9-` tối đa 63 ký tự; `top` là id dành riêng; mỗi loại (trừ `block`) chỉ được một khối; `enabled` phải là boolean; `data` phải là object.
- Giá trị từng trường không được kiểm tra ở tầng này. Renderer escape mọi chuỗi và lọc URL (xem [code-standards.md](./code-standards.md)). Trường sai kiểu, ví dụ object ở ô chữ trong file sao lưu sửa tay, được coi là trống; trang và admin vẫn mở được để sửa lại.

## Mốc quan trọng về bảo mật

- Mọi route `/api/*` trừ `session`, `login`, `logout` cần cookie hợp lệ.
- Mọi request không phải GET cần header `x-cms-request: 1`.
- Chỉ định tuyến theo đường dẫn đúng như trình duyệt gửi. Đường dẫn mà bộ phân tích URL phải sửa lại (`/x/../admin/`, `/admin\`) trả 400, để quy tắc `/admin/` ở proxy không bị lách. Riêng đường dẫn chỉ gồm dấu `/` chuyển hướng về trang chủ.
- Nhập sai mật khẩu, trong 10 phút: 5 lần mỗi khách lạ và 50 lần tất cả khách lạ cộng lại. Trình duyệt đã từng đăng nhập đúng được nhận ra qua cookie có chữ ký `cosori_cms_device` (`HttpOnly`, `SameSite=Strict`, chỉ gửi tới `/api/login`) và có 5 lượt riêng. Cookie này không cấp quyền truy cập.
- `/uploads/` chỉ trả file có tên đúng dạng do thư viện media đặt; file tải dở (`.part`) và file lạ trả 404. `/assets/` và `/shared/` chỉ trả file trong đúng thư mục đó.
- Header trên mọi phản hồi: `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `X-Frame-Options: SAMEORIGIN`.
- Content-Security-Policy (đặt trong `server/app-server.mjs`):

| Đường dẫn | Chính sách |
|---|---|
| `/admin/*` | Chặt: script và style chỉ từ cùng site (style cho phép `unsafe-inline`); ảnh và video từ mọi nguồn; `object-src 'none'`; `frame-ancestors 'self'` |
| `/` (trang chủ) | Nhẹ: `object-src 'none'`, `base-uri 'self'`, `frame-ancestors 'self'`. Không giới hạn script, để GTM chạy được |
| Bản tĩnh `dist/` | Không có header từ máy chủ. Muốn có thì cấu hình ở hosting |

Chi tiết triển khai trong [deployment-guide.md](./deployment-guide.md#bảo-mật-khi-đưa-lên-mạng).

## Giới hạn đã biết

- **Đăng xuất**: phiên là token có chữ ký. Đăng xuất ghi chữ ký token vào danh sách trong bộ nhớ, nên token đó bị từ chối. Danh sách mất khi khởi động lại; khi đó token đã đăng xuất dùng lại được đến hết 12 giờ, nếu `SESSION_SECRET` được đặt cố định. Đổi `ADMIN_PASSWORD` hoặc `SESSION_SECRET` vô hiệu hóa mọi phiên (mật khẩu là một phần khóa ký).
- Giới hạn đăng nhập sai lưu trong bộ nhớ, reset khi khởi động lại. Khi có người dò mật khẩu liên tục, trình duyệt chưa từng đăng nhập có thể phải chờ.
- **GTM và admin chung tên miền**: mã trong GTM chạy trên `/` gọi được API bằng phiên đang đăng nhập. Cách tách: [deployment-guide.md](./deployment-guide.md#tách-trang-quản-trị-khỏi-trang-công-khai).
- Import từ URL: kiểm tra IP thật sau DNS, khi kết nối và ở mỗi lần chuyển hướng (tối đa 5). Không có danh sách cho phép; chỉ chặn địa chỉ nội bộ, riêng và dành riêng.
- Không có cache bên ngoài hay hàng đợi; phù hợp một quản trị viên và lưu lượng vừa phải.
