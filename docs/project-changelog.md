# Nhật ký thay đổi

Định dạng theo [Keep a Changelog](https://keepachangelog.com/vi/1.1.0/). Phiên bản theo `package.json`.

## [Chưa phát hành] - 2026-12-24

### Thêm
- Bộ kiểm thử tự động trong `tests/` (18 file, `node:test`), chạy bằng `npm test`.
- File mới: `server/login-attempt-limiter.mjs` và `server/network-address.mjs` (giới hạn đăng nhập, nhận diện địa chỉ), `public/shared/landing-theme-css.mjs` (màu và font), `scripts/static-site-script-files.mjs` (đuôi file khi xuất tĩnh), `scripts/static-site-content.mjs` (đọc và kiểm tra nội dung trước khi xuất tĩnh), `public/admin/admin-draft-sync.mjs` (mọi việc của admin với máy chủ: lưu, xuất bản, khôi phục, xung đột, mất phản hồi), `public/admin/admin-undo-history.mjs` (các bước hoàn tác, tách từ `admin-content-store.mjs`), `server/public-url-downloader.mjs` (tải file từ URL có kiểm tra IP), `public/shared/landing-content-rules.mjs` (luật cấu trúc dùng chung cho server và admin), `public/assets/landing-motion-effects.mjs` và `public/assets/landing-recipe-filter.mjs` (tách từ `landing-interactions.mjs`).
- Thư viện media: cảnh báo trước khi xóa file đang được trang đã xuất bản hoặc bản nháp dùng.
- Dán link ảnh từ thư viện của chính trang được lưu dạng `/uploads/...`, chạy được trên mọi tên miền.
- Nhập file JSON: kiểm tra file trước và báo rõ lý do nếu không dùng được. Việc nhập có thể hoàn tác.
- Xuất tĩnh: ghi file đánh dấu `.cms-static-export`; từ chối ghi vào thư mục đã có nội dung mà không có đánh dấu này.
- Máy chủ báo thông điệp tiếng Việt khi cổng đã bị chương trình khác dùng, thay vì lỗi kỹ thuật.
- `Mo-Admin.command`: bấm đúp trên máy Mac để chạy máy chủ và mở trang quản trị. Bấm đúp lần nữa khi máy chủ đang chạy thì chỉ mở lại trình duyệt.

### Thay đổi
- `npm start` mở bản này (`server.mjs`). Bản admin cũ được chuyển nguyên vẹn sang `ban-admin-cu/`, dữ liệu của nó cũng nằm riêng trong thư mục đó.
- Cần Node.js 22 trở lên (trước đó ghi 18.17; Node 18 và 20 đã hết hỗ trợ).
- Trang tĩnh xuất ra dùng script đuôi `.js`, vì nhiều hosting trả sai kiểu nội dung cho `.mjs` và trang mất menu, hộp thoại.

### Sửa
- File sao lưu sửa tay có trường sai kiểu (ví dụ object ở ô tiêu đề) từng làm trang chủ báo lỗi 500 và bảng sửa không mở được. Giờ trường đó được coi là trống và sửa lại được trong admin.
- Cũng với file sao lưu hỏng: nhóm món trống (`null`) không còn làm bảng sửa công thức và video không mở được; chữ gõ vào mục bị sai kiểu (danh sách thay cho nhóm trường) không còn mất khi lưu.
- Nhóm món chưa có tên không còn hiện thành nút lọc trống trên trang chủ.
- Tên khối ở đầu bảng sửa đổi theo ngay khi gõ tiêu đề.
- Trước khi xuất bản, máy chủ dựng thử trang. Khối nào không dựng được thì từ chối xuất bản và nêu tên khối; trang đang chạy không bị ảnh hưởng.
- Lưu hai lần sát nhau (gõ rồi bấm Ctrl+S, chuyển tab) không còn báo nhầm "Bản nháp vừa được sửa ở nơi khác".
- Hết phiên đăng nhập khi đang sửa: chỉ hiện ô đăng nhập, không kèm thông báo lỗi lặp lại; đăng nhập xong nháp tự lưu. Hết phiên lúc bấm Xuất bản: có thông báo nhắc bấm lại.
- Nền khối ưu đãi và khối sản phẩm, chữ ở dải cam kết, màu link khi rê chuột: hiển thị được cả trên iPhone trước iOS 16.2 (bỏ `color-mix()`).
- Xuất tĩnh: file bản đã xuất bản bị hỏng thì dừng lại, không lặng lẽ thay bằng nội dung mẫu; bản xuất trước đó được giữ nguyên. File JSON đọc được nhưng sai cấu trúc (ví dụ chép nhầm file sao lưu vào) cũng bị dừng, thay vì xuất ra trang trống.
- Xuất bản được ghi trọn vẹn hoặc không ghi gì. Trước đó, nếu đĩa đầy giữa chừng, admin báo lỗi nhưng trang mới lại hiện ra sau khi khởi động lại máy chủ. Nhãn "Đang hiển thị" trong Lịch sử luôn nằm ở phiên bản khách đang xem, kể cả khi có một lần xuất bản hỏng sau đó.
- Chữ gõ thêm sau khi bấm Xuất bản không còn lọt lên trang công khai. Trang nhận đúng nội dung lúc bấm; phần gõ sau nằm ở bản nháp.
- **Mất chữ (mức cao):** mở admin ở hai nơi, bấm "Khôi phục" hoặc "Bỏ thay đổi" ở nơi này không còn xóa mất bản nháp vừa lưu ở nơi kia. Admin hỏi muốn giữ bản nào, giống như khi lưu.
- **Đăng nhầm (mức vừa):** trong lúc đang khôi phục, bỏ thay đổi hoặc tải bản mới nhất, nút Xuất bản bị khóa. Trước đó, nếu lần khôi phục hỏng vì mạng, bản nháp dở dang lên trang công khai.
- **Đăng nhầm (mức vừa):** khi phát hiện bản nháp vừa được sửa ở nơi khác, các hộp thoại đang mở (ví dụ "Kiểm tra trước khi xuất bản") tự đóng. Trước đó, bấm "Vẫn xuất bản" sau khi tải bản mới nhất sẽ đăng bản của người kia mà chưa ai xem lại.
- Mất mạng đúng lúc khôi phục phiên bản hoặc bỏ thay đổi: nội dung đang mở được giữ, rời trang có cảnh báo, rồi tự lưu lại khi có mạng. Trước đó bản nháp có thể mất mà không báo.
- Xung đột được phát hiện khi bấm Xuất bản: Ctrl+S mở lại câu hỏi chọn bản thay vì báo "Đã lưu bản nháp.", và rời trang có cảnh báo.
- Một lệnh lưu không bao giờ có trả lời không còn chặn mọi lần lưu sau: sau 30 giây admin coi là mất mạng và thử lại. Lỗi 500 của máy chủ (ví dụ đĩa đầy tạm thời) cũng được tự thử lại.
- Bấm Xuất bản trên thiết bị khác mà không sửa gì không còn bị coi là xung đột ở máy đang mở trang quản trị.
- Mất mạng đúng lúc lưu hoặc xuất bản: lần sau không còn báo nhầm "Bản nháp vừa được sửa ở nơi khác", kể cả khi trình duyệt tự gửi lại lệnh. Mất kết nối lúc xuất bản: có mạng lại, admin so nội dung đang mở với trang công khai rồi báo đã lên hay cần bấm lại.
- `Mo-Admin.command`: mở đúng trang quản trị cả khi có chương trình khác dùng cùng cổng, và bấm đúp hai lần liền nhau không còn báo nhầm là "chương trình khác".
- Quyền của `public/`, `package.json`, `.gitignore` được chỉnh để máy chủ thật (chạy bằng tài khoản khác) đọc được sau khi chép thư mục lên.
- Wi-Fi đòi đăng nhập, phản hồi bị cắt ngang, hoặc máy chủ đang khởi động lại phía sau proxy (lỗi 502): admin báo chưa lưu và tự thử lại mỗi 10 giây, thay vì coi là đã lưu hoặc dừng hẳn. Mỗi đợt mất mạng chỉ báo một lần.
- Ảnh chia sẻ của bản tĩnh đặt trong thư mục con (ví dụ `https://ten-mien/tet`): địa chỉ ảnh đúng cả khi địa chỉ chính thức không có dấu `/` ở cuối.
- Link quảng cáo dư một dấu `/` (`https://ten-mien//?utm_source=...`) mở trang chủ và giữ nguyên tham số, thay vì ra trang trắng.
- File tải lên dở dang còn sót sau khi máy chủ tắt đột ngột được dọn ở lần khởi động sau (file cũ hơn 1 giờ).
- Dừng máy chủ lúc đang xuất bản hoặc tải file: máy chủ ghi xong rồi mới thoát.
- Video lớn trên mạng chậm có tối đa 15 phút để tải lên (trước đó 5 phút).
- Sửa một khối đang ẩn không còn làm khung xem trước dựng lại ở mỗi lần gõ.
- Tách `landing-interactions.mjs` (trước đó 236 dòng). Không file nào trong `server/`, `public/`, `scripts/` vượt 200 dòng.
- Luật cấu trúc chuyển sang `landing-content-rules.mjs`; `content-validator.mjs` chỉ bọc lại và trả 422.
- Hộp thoại không còn hiển thị chữ "null".
- Hộp xung đột phiên bản mở một lần, không mở lại ở mỗi lần gõ.
- Id sản phẩm và id khối bắt buộc là chuỗi slug hợp lệ.
- Kiểm tra trước khi xuất bản cảnh báo thêm nút trỏ tới khối đang ẩn hoặc khối không có neo.
- Khách ngắt tải ảnh/video giữa chừng không còn làm máy chủ giữ file mở.
- Nút "Hoàn tác" trong thông báo chỉ hoàn tác đúng thao tác vừa báo. Thông báo tự ẩn khi có thay đổi khác.
- Khung xem trước không còn bị đẩy lên (lộ khoảng trắng phía dưới) khi nhảy tới khối gần cuối trang.
- Mở hộp thoại mới ngay sau khi đóng hộp thoại cũ không còn ra hộp rỗng.
- Admin trên điện thoại: thanh trên cùng vừa màn hình và có nút hoàn tác; xem trước mặc định cỡ điện thoại; chạm vào chữ trong khung xem trước mở đúng ô cần sửa; iPhone không tự phóng to khi gõ.
- Tra cứu font, biểu tượng quà và loại khối dùng `pickOwn`: tên như `constructor` không còn chạm vào prototype.

### Bảo mật
- Đăng xuất thu hồi phiên trên máy chủ. Danh sách nằm trong bộ nhớ nên mất khi khởi động lại; khi đó token đã đăng xuất dùng lại được đến hết 12 giờ nếu `SESSION_SECRET` cố định.
- Import media từ URL: kiểm tra IP thật sau DNS, khi kết nối và ở mỗi lần chuyển hướng (tối đa 5). Địa chỉ nội bộ, riêng và dành riêng bị từ chối (400); lỗi tải khác trả 502; quá 180 giây thì dừng.
- Content-Security-Policy: chặt cho `/admin/*`, nhẹ cho trang chủ (không chặn GTM). Trang chủ không nhúng được vào iframe của website khác.
- Upload vượt 80 MB bị từ chối ngay (413) khi trình duyệt báo kích thước.
- Giới hạn đăng nhập sai (5 lần / 10 phút mỗi khách) không còn lách được bằng cách gửi nhiều yêu cầu cùng lúc, giả mạo `X-Forwarded-For` (kể cả ngắt kết nối ngay sau khi gửi) hoặc đổi địa chỉ trong cùng dải IPv6. Thêm giới hạn chung 50 lần / 10 phút cho tất cả khách lạ.
- Trình duyệt đã từng đăng nhập đúng được nhận ra qua cookie có chữ ký (1 năm) và có lượt nhập riêng, nên người lạ nhập sai không khóa được chủ trang.
- `X-Forwarded-For` chỉ được tin khi `TRUST_PROXY=true` và kết nối đến từ cùng máy hoặc mạng nội bộ.
- `/uploads/` chỉ trả file ảnh và video do thư viện media lưu; file tải dở và file lạ trả 404.
- Import media từ URL chặn thêm địa chỉ nội bộ viết dạng NAT64 và `fec0::/10`.
- Đổi `ADMIN_PASSWORD` làm mọi phiên đăng nhập cũ mất hiệu lực, và máy chủ quên các trình duyệt đã nhớ.
- Máy chủ chỉ nhận đường dẫn viết đúng dạng chuẩn. Cách viết lạ như `//x/admin/` hoặc `/x/../admin/` không còn lách được quy tắc chặn `/admin/` và `/api/` ở proxy.

## [1.0.0] - 2026-12-23

### Thêm
- Trang chủ "Tết nhẹ việc bếp" render từ JSON (`content-published.json`), gồm các khối: header, hero, message, video, recipes, products, promo, footer, block.
- Renderer dùng chung cho trang chủ (SSR), xuất tĩnh và khung xem trước.
- Máy chủ Node `http` thuần (`server.mjs`): đăng nhập bằng mật khẩu, cookie ký HMAC, giới hạn đăng nhập sai, kiểm tra CSRF.
- API JSON cho admin: nháp, xuất bản, lịch sử, khôi phục, media (tải lên, import URL, xóa).
- Trang quản trị `/admin/`: khối trang (kéo thả, ẩn/hiện, khối tự do, đổi anchor), sản phẩm dùng chung, media, cài đặt (SEO, thương hiệu, màu và font, GTM, liên hệ, sao lưu JSON), lịch sử.
- Tự lưu nháp, undo/redo, xem trước ba cỡ màn hình, click-to-edit.
- Danh sách kiểm tra trước khi xuất bản.
- Xuất trang tĩnh: `npm run cms:export` → `dist/`.
- Sự kiện dataLayer: `outbound_click`, `hero_cta_click`, `compare_cta_click`, `video_play_sec03`.
- Tài liệu tiếng Việt: README và thư mục `docs/`.

### Bảo mật
- Header `X-Content-Type-Options`, `Referrer-Policy`, `X-Frame-Options` trên mọi phản hồi.
- Upload chỉ nhận ảnh và video, tối đa 80 MB; chặn SVG và HTML.
- Import URL chặn tên host nội bộ.
- Mọi nội dung escape và URL lọc qua `esc()` và `safeUrl()`.

### Ghi chú
- Repo có thêm bản admin cũ (`server.js`, `admin/`, `shared/`, cổng 4321) không thuộc bản này. Hai bản không chia sẻ dữ liệu.
- `npm test` chưa có test nào để chạy (thư mục `tests/` chưa tồn tại).
- Nội dung mẫu dùng ảnh và video trên website demo, và đang ở chế độ noindex.

### Đã biết
- ~~Đăng xuất không thu hồi token phía máy chủ.~~ Đã xử lý ở [Chưa phát hành], còn giới hạn: danh sách thu hồi nằm trong bộ nhớ.
- Giới hạn đăng nhập sai chỉ lưu trong bộ nhớ. (Vẫn đúng.)
- ~~Import URL chưa kiểm tra IP sau DNS và đích sau chuyển hướng.~~ Đã xử lý ở [Chưa phát hành].
- ~~Chưa có Content-Security-Policy.~~ Đã xử lý ở [Chưa phát hành].
