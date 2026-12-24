# Landing "Tết nhẹ việc bếp" – COSORI Việt Nam

Trang landing Tết của COSORI, kèm **trang quản trị kiểu WordPress**: sửa chữ, ảnh, sản phẩm, xem trước trực tiếp, xuất bản, và quay lại phiên bản cũ khi cần. Không cần cài thêm thư viện nào.

| Bạn muốn | Địa chỉ (khi chạy trên máy) |
|---|---|
| Xem trang như khách | http://localhost:3000/ |
| Sửa nội dung | http://localhost:3000/admin/ |

## Chạy nhanh (5 bước)

1. **Cài Node.js 22 trở lên** (tải bản LTS tại nodejs.org). Kiểm tra: mở Terminal, gõ `node -v`.
2. **Tạo file `.env`**: sao chép `.env.example`, đổi tên thành `.env`, rồi điền:
   - `ADMIN_PASSWORD`: mật khẩu đăng nhập admin (tối thiểu 10 ký tự nếu đưa lên mạng). Để trống khi chạy thử trên máy: máy chủ sẽ in mật khẩu tạm ra Terminal.
   - `SESSION_SECRET`: chuỗi ngẫu nhiên dài. Tạo bằng lệnh:
     `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`
3. **Chạy máy chủ**: trên máy Mac, bấm đúp file `Mo-Admin.command`; trình duyệt tự mở trang quản trị. Trên máy khác, mở Terminal tại thư mục dự án và gõ `npm start`. Không cần `npm install`. Giữ cửa sổ Terminal mở khi đang dùng; nhấn Ctrl+C để tắt.
4. **Mở trình duyệt** (nếu chưa tự mở): trang chủ http://localhost:3000/ và trang quản trị http://localhost:3000/admin/
5. **Đăng nhập** bằng mật khẩu ở bước 2, sửa nội dung, rồi bấm **Xuất bản** để khách thấy thay đổi.

> `.env` chứa mật khẩu. Không gửi cho ai và không đưa lên nơi công khai.

## Cách làm việc: nháp và xuất bản

| Thao tác | Ai thấy | Ghi chú |
|---|---|---|
| Sửa nội dung | Chỉ bạn (trong khung xem trước) | Tự lưu nháp sau khoảng 2–3 giây |
| **Lưu nháp** (hoặc Ctrl/⌘ + S) | Chỉ bạn | Nội dung nháp vẫn nằm trên máy chủ |
| **Xuất bản** | Khách truy cập trang chủ | Mỗi lần xuất bản được lưu vào Lịch sử |

## Hướng dẫn dùng trang quản trị

Thanh trên cùng:

| Nút | Tác dụng |
|---|---|
| Trạng thái | Cho biết đã lưu nháp chưa, có thay đổi chưa xuất bản không |
| ↶ ↷ | Hoàn tác / làm lại (Ctrl/⌘ + Z, Ctrl/⌘ + Shift + Z) |
| Xem trang | Mở trang chủ thật (bản đã xuất bản) ở tab mới |
| Xem trước / Chỉnh sửa | Ẩn/hiện khung xem trước trên điện thoại |
| Lưu nháp | Lưu ngay, không xuất bản (trên điện thoại nút này ẩn vì nháp tự lưu) |
| Xuất bản | Kiểm tra vài điểm rồi đưa nội dung lên trang chủ |
| Biểu tượng cửa | Đăng xuất |

Menu bên trái:

| Mục | Dùng để |
|---|---|
| **Khối trang** | Danh sách các phần của trang. Kéo ⋮⋮ để đổi thứ tự, bấm con mắt để ẩn/hiện. Bấm vào khối để sửa chữ và ảnh. Có thể thêm, nhân bản, xóa "Khối nội dung tự do". Đổi tên `#id` của khối thì mọi liên kết trỏ tới khối đó tự cập nhật. |
| **Sản phẩm** | Danh sách sản phẩm dùng chung cho cả trang (tối đa 24). Sửa một lần, trang tự cập nhật ở mọi chỗ dùng. Xóa sản phẩm sẽ có cảnh báo nơi nó đang được dùng. |
| **Media** | Thư viện ảnh và video. Kéo thả file vào, lọc theo loại, sao chép đường dẫn, xóa (trang cảnh báo nếu file đang được dùng). Nút **Tải media về máy chủ** lưu ảnh/video đang lấy từ trang demo về máy chủ của bạn. |
| **Cài đặt** | SEO (tiêu đề, mô tả, có xem trước kết quả Google), địa chỉ chính thức, ảnh chia sẻ mạng xã hội, cho phép Google tìm thấy trang, logo, favicon, màu và font, mã GTM, nút liên hệ nổi, sao lưu và nhập nội dung. |
| **Lịch sử** | Xem các lần xuất bản, đưa một phiên bản cũ vào nháp, hoặc bỏ mọi thay đổi chưa xuất bản. |

Khung xem trước:

- Chọn cỡ **Máy tính / Máy tính bảng / Điện thoại** ở phía trên khung.
- Bật **Bấm để sửa** (mặc định): bấm thẳng vào chữ hoặc ảnh trên trang để mở đúng ô cần sửa. Tắt chế độ này để thử trang như khách (lọc món, mở hộp thoại).
- Khi đang gõ ở một ô, phần tương ứng trên khung xem trước được tô sáng.

### Ảnh và video

- Ảnh: JPG, PNG, WebP, GIF, AVIF, ICO. Video: MP4, WebM. Tối đa 80 MB mỗi file; file lớn hơn bị từ chối ngay.
- Không tải lên được file SVG hoặc HTML (vì có thể chứa mã nguy hiểm).
- Ở ô ảnh/video trong form, bấm **Chọn ảnh** (hoặc **Chọn video**): chọn từ thư viện, tải file mới, hoặc dán đường dẫn https có sẵn.
- Dán link ảnh **từ thư viện của chính trang này** thì trang tự đổi thành đường dẫn ngắn (`/uploads/...`), nên chạy được trên mọi tên miền.
- Dán link **từ website khác** thì ảnh vẫn lấy từ website đó. Trang sẽ cảnh báo cho tới khi bạn tải về máy chủ.
- Ảnh/video đang lấy từ website khác: bấm **Tải media về máy chủ** ở tab Media để chép tất cả về thư viện của bạn.

## Trước khi xuất bản: danh sách kiểm tra

Khi bấm Xuất bản, trang sẽ nhắc những điểm sau. Bạn có thể bấm **Sửa ngay** để tới đúng chỗ, hoặc **Vẫn xuất bản**.

| Cảnh báo | Nên làm |
|---|---|
| Trang ở chế độ noindex | Trong Cài đặt, bật "Cho phép Google tìm thấy trang" khi đã sẵn sàng công bố thật. (Nội dung mẫu đang tắt mục này.) |
| Chưa gắn Google Tag Manager | Nhập mã GTM-XXXXXXX trong Cài đặt → Đo lường |
| Tiêu đề hoặc mô tả SEO chưa đạt độ dài | Tiêu đề 30–60 ký tự, mô tả không để trống |
| Liên kết `#...` trỏ tới khối không tồn tại, đang ẩn, hoặc không có neo (ví dụ khối đầu trang, hero, chân trang) | Sửa liên kết hoặc hiện lại khối |
| Ảnh chưa có mô tả (alt) | Điền ô "Mô tả ảnh (alt)" nằm ngay dưới ô ảnh, để tốt cho SEO và người khiếm thị |
| Ảnh/video vẫn lấy từ website demo | Tab Media → Tải media về máy chủ |

## Lịch sử và khôi phục

- Mỗi lần xuất bản được lưu một phiên bản. Máy chủ giữ **30 phiên bản gần nhất**.
- **Khôi phục**: đưa một phiên bản cũ vào **nháp**. Trang chủ chưa đổi; xem lại rồi bấm Xuất bản.
- **Bỏ thay đổi chưa xuất bản**: nháp quay về đúng nội dung đang hiển thị trên trang chủ.

## Đo lường (Google Tag Manager)

1. Nhập mã GTM trong **Cài đặt → Đo lường** (dạng `GTM-XXXXXXX`). Mã sai sẽ không được gắn.
2. Trang tự gửi các sự kiện sau vào `dataLayer`:

| Sự kiện | Khi nào |
|---|---|
| `outbound_click` | Bấm link sang Shopee (kèm link và vị trí bấm) |
| `hero_cta_click` | Bấm nút ở banner đầu trang |
| `compare_cta_click` | Bấm nút ở khối chọn sản phẩm |
| `video_play_sec03` | Bấm phát video |

Cấu hình thẻ trong GTM (trigger, tag GA4…) làm trên giao diện GTM, không nằm trong dự án này.

## Đưa trang lên mạng

Có hai cách. Chi tiết xem [docs/deployment-guide.md](docs/deployment-guide.md).

| Cách | Khi nào dùng | Có admin không |
|---|---|---|
| **Máy chủ Node** (`npm start` với `NODE_ENV=production`) | Muốn sửa nội dung trực tiếp trên web | Có |
| **Trang tĩnh** (`npm run cms:export` → thư mục `dist/`) | Chỉ cần trang chủ, đưa lên hosting thường | Không. Sau mỗi lần xuất bản, chạy lại lệnh xuất và tải lên lại |

## Sao lưu

Toàn bộ dữ liệu trang nằm trong thư mục **`data/cms/`**: nội dung nháp, nội dung đang xuất bản, lịch sử và ảnh/video. Hãy sao chép cả thư mục này định kỳ.

Cách nhanh hơn, chỉ lưu nội dung chữ và cấu hình (không gồm file ảnh/video): **Cài đặt → Sao lưu & khôi phục nội dung → Tải file sao lưu**. File này là bản nháp hiện tại.

Khi nhập lại file sao lưu, trang kiểm tra file trước. Nếu file không dùng được, trang nói rõ lý do. Sau khi nhập vẫn có thể hoàn tác (Ctrl/⌘ + Z).

## Bảo mật (tóm tắt)

- Một mật khẩu admin dùng chung. Chưa có tài khoản riêng từng người.
- Nhập sai mật khẩu 5 lần trong 10 phút sẽ bị chặn tạm thời. Hết 10 phút kể từ lần sai đầu tiên thì thử lại được.
- Tất cả người lạ cộng lại được nhập sai 50 lần trong 10 phút, để chặn kẻ dò mật khẩu đổi địa chỉ liên tục.
- Trình duyệt đã từng đăng nhập đúng được nhớ tối đa 1 năm (cần đặt `SESSION_SECRET` cố định; đổi mật khẩu thì quên hết) và có lượt nhập riêng, nên người lạ nhập sai không khóa được bạn. Việc nhớ này không thay cho mật khẩu.
- Khi đang có người dò mật khẩu, một trình duyệt **mới** có thể phải chờ. Lúc đó hãy dùng trình duyệt bạn đã từng đăng nhập.
- Bấm **Đăng xuất** sẽ vô hiệu hóa phiên trên máy chủ. Tuy vậy, khi máy chủ khởi động lại, danh sách này mất; một cookie đã sao chép có thể dùng lại đến hết 12 giờ. Muốn đăng xuất mọi thiết bị ngay, nhờ lập trình viên đổi `ADMIN_PASSWORD` hoặc `SESSION_SECRET`.
- Khi người từng biết mật khẩu hoặc từng mở file `.env` nghỉ việc: đổi **cả** `ADMIN_PASSWORD` **lẫn** `SESSION_SECRET` trong `.env`, rồi khởi động lại máy chủ.
- Phiên đăng nhập hết hạn sau 12 giờ. Khi phiên hết hạn giữa chừng, trang hiện lại ô đăng nhập và **không mất nội dung đang sửa**.
- Trang chủ không thể bị website khác nhúng vào khung (iframe).
- **Mã trong Google Tag Manager chạy cùng tên miền với `/admin/`.** Ai sửa được GTM thì có thể lợi dụng phiên đăng nhập của bạn để sửa trang. Chỉ cấp quyền GTM cho người tin cậy, hoặc tách trang quản trị sang tên miền riêng ([cách làm](docs/deployment-guide.md#tách-trang-quản-trị-khỏi-trang-công-khai)).
- Khi đưa lên mạng: đặt `NODE_ENV=production` (khi đó máy chủ bắt buộc mật khẩu ≥ 10 ký tự) và dùng HTTPS.

## Câu hỏi thường gặp và khắc phục

| Triệu chứng | Nguyên nhân thường gặp | Cách xử lý |
|---|---|---|
| Bấm đúp `Mo-Admin.command` thì macOS chặn | File được tải về hoặc gửi từ máy khác | Mở **Cài đặt hệ thống → Quyền riêng tư & Bảo mật**, kéo xuống và cho phép mở file (Open Anyway). Hoặc mở Terminal tại thư mục dự án, gõ `npm start` |
| Không vào được /admin/ | Máy chủ chưa chạy, hoặc sai cổng | Xem Terminal còn dòng "đang chạy" không; kiểm tra địa chỉ có `:3000` |
| Terminal báo "Chưa đặt ADMIN_PASSWORD" | Chưa điền `.env` | Điền `ADMIN_PASSWORD` rồi chạy lại. Khi chạy thử, mật khẩu tạm in ngay trong Terminal |
| Báo "Chưa đặt ADMIN_PASSWORD" hoặc "ADMIN_PASSWORD quá ngắn" khi chạy production | Thiếu hoặc mật khẩu dưới 10 ký tự | Đặt mật khẩu dài hơn rồi chạy lại |
| Báo "Xung đột phiên bản" | Mở admin ở hai tab/máy cùng lúc | Chọn "Tải bản mới nhất" (bỏ thay đổi ở tab này) hoặc "Giữ bản của tôi" (ghi đè) |
| Báo "Chưa lưu được" | Mất mạng, Wi-Fi đòi đăng nhập, hoặc máy chủ đã tắt | Đừng đóng tab: chữ vừa gõ vẫn còn và trang tự thử lại mỗi 10 giây. Kiểm tra mạng hoặc máy chủ |
| Báo "Mất kết nối khi đang xuất bản" | Mạng đứt đúng lúc xuất bản, chưa rõ máy chủ đã nhận chưa | Có mạng lại thì bấm Xuất bản lần nữa; bấm hai lần không gây hại |
| Đăng nhập xong vẫn bị đòi đăng nhập lại sau khi khởi động lại máy chủ | Chưa đặt `SESSION_SECRET` | Đặt `SESSION_SECRET` cố định trong `.env` |
| Đăng nhập báo "quá nhiều lần" | Bạn nhập sai 5 lần trong 10 phút. Nếu trình duyệt này chưa từng đăng nhập: cũng có thể do người khác đang dò mật khẩu | Chờ khoảng 10 phút rồi thử lại, hoặc dùng trình duyệt đã từng đăng nhập. Nếu bạn không hề nhập sai, nên đổi sang mật khẩu mạnh hơn |
| Terminal báo "Cổng 3000 đang được chương trình khác dùng" | Đang có một máy chủ khác chạy | Đóng cửa sổ Terminal cũ, hoặc đổi `PORT` trong `.env` |
| Ảnh báo lỗi sau khi xóa file | File đang được trang thật hoặc bản nháp dùng | Khi xóa, trang đã cảnh báo số chỗ đang dùng. Xóa không hoàn tác được. Nên thay ảnh khác ở các chỗ đó trước khi xóa |
| Upload báo lỗi định dạng | Loại file không được hỗ trợ | Dùng JPG/PNG/WebP/GIF/AVIF/ICO hoặc MP4/WebM |
| Upload báo file quá lớn | Trên 80 MB | Nén file trước khi tải lên |
| Trang chủ không đổi sau khi sửa | Chưa bấm Xuất bản | Bấm Xuất bản (nháp không hiển thị cho khách) |
| `npm test` báo lỗi hoặc không chạy hết | Lệnh này dành cho lập trình viên | Không cần chạy lệnh này để dùng trang. Chi tiết: [docs/code-standards.md](docs/code-standards.md) |

## Bản quản trị cũ

Thư mục này từng có hai bản quản trị. Từ 24/12/2026, bản mô tả trong tài liệu này là **bản chính**; bản cũ được cất nguyên vẹn trong `ban-admin-cu/` và không dùng nữa.

- `npm start` và `Mo-Admin.command` ở thư mục chính đều mở bản chính.
- Bản chính không dùng file nào trong `ban-admin-cu/`. Nếu sau này bạn xóa thư mục đó, trang vẫn chạy bình thường.
- Muốn xem lại bản cũ: bấm đúp `ban-admin-cu/Mo-Admin.command`, địa chỉ http://localhost:4321/admin. Lần đầu mở, bản cũ tự tải ảnh và video từ trang demo về thư mục của nó. Hướng dẫn: `ban-admin-cu/HUONG-DAN.md`.
- Hai bản không chia sẻ dữ liệu: nội dung sửa ở bản này không xuất hiện ở bản kia.

## Tài liệu kỹ thuật

| Tài liệu | Nội dung |
|---|---|
| [docs/project-overview-pdr.md](docs/project-overview-pdr.md) | Mục tiêu, phạm vi, yêu cầu |
| [docs/system-architecture.md](docs/system-architecture.md) | Kiến trúc, luồng dữ liệu |
| [docs/codebase-summary.md](docs/codebase-summary.md) | Cấu trúc thư mục, vai trò từng file |
| [docs/code-standards.md](docs/code-standards.md) | Quy ước code |
| [docs/design-guidelines.md](docs/design-guidelines.md) | Màu sắc, font, giao diện admin |
| [docs/deployment-guide.md](docs/deployment-guide.md) | Triển khai, biến môi trường, sao lưu |
| [docs/project-roadmap.md](docs/project-roadmap.md) | Tiến độ và việc tiếp theo |
| [docs/project-changelog.md](docs/project-changelog.md) | Lịch sử thay đổi |
