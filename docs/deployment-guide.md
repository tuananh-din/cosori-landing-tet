# Hướng dẫn triển khai

Cập nhật: 2026-12-24. Bản admin cũ trong `ban-admin-cu/` không thuộc hướng dẫn này.

Chọn một trong hai cách:

| | A. Máy chủ Node | B. Trang tĩnh |
|---|---|---|
| Lệnh | `NODE_ENV=production npm start` | `npm run cms:export` rồi tải `dist/` lên |
| Có admin `/admin/` | Có | Không |
| Cần Node chạy liên tục | Có | Không |
| Cập nhật nội dung | Sửa trong admin, xuất bản là xong | Xuất bản xong phải xuất lại và tải lại |
| Phù hợp | Cần tự sửa nội dung trên web | Chỉ cần trang chủ, muốn hosting đơn giản |

## Biến môi trường

Đặt trong `.env` (máy chủ đọc file này khi khởi động) hoặc trong môi trường của dịch vụ hosting. Biến đã có trong môi trường được ưu tiên hơn `.env`.

| Biến | Mặc định | Ý nghĩa |
|---|---|---|
| `ADMIN_PASSWORD` | rỗng | Mật khẩu admin. **Production bắt buộc, tối thiểu 10 ký tự**; thiếu sẽ không khởi động. Dev: để trống thì in mật khẩu tạm ra Terminal |
| `SESSION_SECRET` | ngẫu nhiên mỗi lần khởi động | Khóa ký cookie. Nên đặt cố định, nếu không mỗi lần khởi động lại mọi người phải đăng nhập lại và máy chủ quên các trình duyệt đã từng đăng nhập |
| `NODE_ENV` | — | `production` bật: bắt buộc mật khẩu, cookie `Secure`, cache asset 5 phút, mặc định lắng nghe `0.0.0.0` |
| `PORT` | `3000` | Cổng. Nếu cổng đã bị dùng, máy chủ báo lỗi tiếng Việt và thoát |
| `HOST` | `127.0.0.1` (dev) / `0.0.0.0` (production) | Địa chỉ lắng nghe. Có reverse proxy trên cùng máy thì đặt `127.0.0.1`, để không ai vào thẳng cổng của Node |
| `TRUST_PROXY` | tắt | Đặt đúng `true` (chữ thường) khi đứng sau reverse proxy. Máy chủ lấy địa chỉ **cuối cùng** trong `X-Forwarded-For` (do proxy gần nhất ghi vào), và **chỉ khi kết nối đến từ cùng máy hoặc mạng nội bộ**. Kết nối thẳng từ Internet thì header này bị bỏ qua, nên khách không tự giả được IP |
| `COOKIE_SECURE` | theo `NODE_ENV` | `true` / `false` để ghi đè cờ `Secure` của cookie |
| `DATA_DIR` | `data/cms` | Thư mục nội dung, lịch sử và media. Đường dẫn tương đối tính từ thư mục dự án |

> Lưu ý: `TRUST_PROXY` nhận giá trị `true`, không phải `1`. Giá trị khác sẽ bị coi là tắt. Trong `.env`, ghi chú phải nằm ở dòng riêng: chữ viết sau giá trị bị tính là một phần của giá trị.

## A. Chạy máy chủ Node

### Chạy trên máy cá nhân

```bash
npm start            # chạy thường; trên máy Mac có thể bấm đúp Mo-Admin.command
npm run cms:dev      # tự khởi động lại khi sửa code (dành cho lập trình viên)
```

Mở http://localhost:3000/ và http://localhost:3000/admin/. Dừng bằng Ctrl+C.

### Chạy trên máy chủ (production)

1. Cài Node.js 22 trở lên (nên dùng bản LTS mới). Mới chạy thử trên Node 24; Node 22 chưa thử.
2. Đặt biến môi trường: `NODE_ENV=production`, `ADMIN_PASSWORD` (≥ 10 ký tự), `SESSION_SECRET` (chuỗi ngẫu nhiên dài), `DATA_DIR` trỏ tới ổ đĩa bền vững nếu cần.
3. Chạy `npm start`. Dịch vụ hosting nào tự chạy `npm start` thì không cần đổi gì. Nếu dùng trình quản lý tiến trình (systemd, pm2) để tự khởi động lại, cho nó chạy thẳng `node server.mjs`.
4. Kiểm tra: `GET /healthz` trả `{"ok":true}`.

Khi dừng bằng Ctrl+C hoặc SIGTERM, máy chủ cho các yêu cầu đang chạy thêm tối đa 5 giây và ghi xong nội dung đang lưu rồi mới thoát.

### Reverse proxy và HTTPS

- Đặt máy chủ sau nginx hoặc Caddy có HTTPS. Cookie phiên có cờ `Secure` trong production, nên **bắt buộc truy cập qua HTTPS**.
- Đặt `TRUST_PROXY=true` khi đã đứng sau proxy, và `HOST=127.0.0.1` nếu proxy nằm trên cùng máy.
- Proxy phải chuyển tiếp `X-Forwarded-For`, và phải nối tới Node qua cùng máy hoặc mạng nội bộ. Nếu proxy nối qua IP công khai thì header bị bỏ qua: mọi khách lạ bị tính là một, chỉ 5 lần nhập sai của người khác là trình duyệt chưa từng đăng nhập bị chặn 10 phút.
- **Nếu có hai lớp proxy** (ví dụ Cloudflare đứng trước nginx): nginx phải đưa IP thật của khách vào `X-Forwarded-For`. Cách làm: dùng module `realip` của nginx (`set_real_ip_from` với dải IP của Cloudflare, `real_ip_header CF-Connecting-IP`), rồi đặt `X-Forwarded-For` bằng `$remote_addr`. Nếu không làm vậy, nginx sẽ ghi IP của Cloudflare và nhiều khách sẽ dùng chung một bộ đếm đăng nhập sai. Kiểm tra lại với đúng phiên bản nginx đang dùng.
- Nginx mặc định chỉ nhận body tối đa 1 MB. Cần tăng `client_max_body_size` (ví dụ 100m) để upload video tới 80 MB hoạt động.
- Đã thử sau Apache 2.4 với HTTPS (2026-12-24): đăng nhập, giới hạn nhập sai theo từng khách, xuất bản, upload 6 MB, và chặn `/admin/` cùng `/api/` ở tên miền công khai. Nginx và Caddy chưa thử.

## B. Xuất trang tĩnh

```bash
npm run cms:export                 # ghi vào dist/
npm run cms:export -- ban-thu      # ghi vào thư mục khác trong dự án
```

- Xuất **nội dung đã xuất bản**, không phải nháp. Sau mỗi lần xuất bản, chạy lại lệnh và tải lên lại.
- Mỗi lần chạy, thư mục xuất được thay mới (file cũ bị xóa). Lệnh ghi file đánh dấu `.cms-static-export` vào thư mục đó.
- **An toàn:** nếu thư mục xuất đã có nội dung mà không có file `.cms-static-export`, lệnh từ chối ghi và không xóa gì. Nhờ vậy lệnh không xóa nhầm một thư mục không liên quan.
- Nếu file bản đã xuất bản bị hỏng, sai cấu trúc, hoặc trang không dựng được, lệnh dừng lại và giữ nguyên bản xuất trước đó.
- Script được ghi với đuôi `.js` (mã nguồn dùng `.mjs`): nhiều hosting trả sai kiểu nội dung cho `.mjs`, khi đó trình duyệt không chạy menu và hộp thoại.
- Đường dẫn ảnh được đổi thành tương đối; ảnh/video đang dùng từ `/uploads/` được chép vào `dist/uploads/`.
- Ảnh/video vẫn lấy từ website khác được giữ nguyên đường dẫn. Lệnh sẽ báo nếu thiếu file.
- Thư mục xuất không được là các thư mục hệ thống của dự án (`public`, `server`, `data`, `scripts`, `tests`, `ban-admin-cu`, `plans`, `docs`, `node_modules`…). Lệnh sẽ từ chối.
- Nếu chưa có bản xuất bản nào, lệnh dùng nội dung mẫu (`seed`).
- Tải lên hosting qua **http(s)**. Mở trực tiếp file `index.html` bằng `file://` sẽ không chạy đúng.
- Bản tĩnh không có admin, không có API, không có tự lưu, và không có header bảo mật từ máy chủ. Mọi chỉnh sửa phải làm trong bản Node hoặc trên dữ liệu rồi xuất lại.

## Chuẩn bị trước khi công bố thật

Nội dung mẫu đang ở trạng thái **chưa công bố** (`indexable: false`, chưa có GTM). Trước khi đưa lên mạng công khai:

- [ ] Cài đặt: bật "Cho phép Google tìm thấy trang"
- [ ] Cài đặt: nhập địa chỉ chính thức (`canonicalUrl`) và ảnh chia sẻ (1200×630)
- [ ] Cài đặt → Đo lường: nhập mã GTM hợp lệ
- [ ] Media: tải ảnh/video từ website demo về máy chủ
- [ ] Kiểm tra cảnh báo khi xuất bản đã hết (hoặc đã chấp nhận có chủ đích)
- [ ] Xuất bản, rồi mở trang chủ kiểm tra trên điện thoại

## Sao lưu và khôi phục

Toàn bộ trạng thái nằm trong `DATA_DIR` (mặc định `data/cms/`):

| Mục | Ý nghĩa |
|---|---|
| `content-draft.json` | Nháp hiện tại |
| `content-published.json` | Đang hiển thị |
| `revisions/` | 30 phiên bản xuất bản gần nhất |
| `uploads/` | Toàn bộ ảnh và video |

- **Sao lưu**: sao chép cả thư mục `data/cms/` (khi máy chủ đang dừng, hoặc không có ghi nào đang diễn ra, để tránh file nửa vời).
- **Khôi phục**: dừng máy chủ, đặt lại thư mục `data/cms/` từ bản sao, chạy lại.
- **Sao lưu nhanh trong admin**: Cài đặt → Sao lưu & khôi phục nội dung → tải file JSON. File này chỉ gồm nội dung nháp, không gồm ảnh/video và không gồm lịch sử. Khi nhập lại, admin kiểm tra file trước và có thể hoàn tác.
- Không commit `data/cms/` hoặc `.env` lên git.

## Bảo mật khi đưa lên mạng

- Đặt mật khẩu mạnh, ≥ 10 ký tự. Đây là đăng nhập duy nhất.
- Đặt `SESSION_SECRET` cố định, ngẫu nhiên, dài.
- **Khi người từng biết mật khẩu hoặc từng xem được file `.env` không còn làm việc cùng bạn: đổi cả `ADMIN_PASSWORD` lẫn `SESSION_SECRET`**, rồi khởi động lại máy chủ. Chỉ đổi mật khẩu là chưa đủ: người còn giữ `SESSION_SECRET` có thể dò mật khẩu mới mà không bị giới hạn số lần.
- Luôn dùng HTTPS. Có thể giới hạn `/admin/` và `/api/` theo IP ở tầng proxy nếu quản trị viên có IP cố định; trang chủ không dùng hai đường dẫn này (đây là khuyến nghị, không phải tính năng của ứng dụng). Máy chủ chỉ nhận hai đường dẫn này khi viết đúng dạng chuẩn; cách viết lạ như `//x/admin/` trả lỗi 400 hoặc 404, nên quy tắc theo `/admin/` và `/api/` ở proxy là đủ.
- **Đăng nhập sai**: mỗi khách lạ 5 lần / 10 phút; tất cả khách lạ cộng lại 50 lần / 10 phút (chặn kẻ đổi IP liên tục). Mỗi khách là một địa chỉ IPv4 hoặc một dải IPv6 /64. Bộ đếm nằm trong bộ nhớ, mất khi khởi động lại. Các lần đoán gửi song song cũng được đếm.
- **Trình duyệt đã từng đăng nhập đúng** có cookie `cosori_cms_device` (1 năm, có chữ ký, chỉ gửi tới `/api/login`). Nó có 5 lượt riêng nên người lạ không khóa được, nhưng vẫn phải nhập đúng mật khẩu. Đổi `ADMIN_PASSWORD` hoặc `SESSION_SECRET` làm mọi cookie này mất hiệu lực, nên người biết mật khẩu cũ không còn lượt riêng.
- Còn một giới hạn: khi có người dò mật khẩu liên tục, trình duyệt **mới** có thể phải chờ. Dùng trình duyệt đã từng đăng nhập, hoặc giới hạn theo IP ở proxy như trên.
- **Đăng xuất** thu hồi phiên trên máy chủ, nhưng danh sách đó cũng chỉ nằm trong bộ nhớ. Sau khi khởi động lại, token đã đăng xuất dùng lại được đến hết 12 giờ nếu `SESSION_SECRET` cố định. Để đăng xuất mọi thiết bị ngay: đổi `ADMIN_PASSWORD` (mật khẩu là một phần khóa ký, đổi nó làm mọi phiên cũ mất hiệu lực) hoặc đổi `SESSION_SECRET`.
- **Import từ URL** (tab Media): máy chủ kiểm tra IP thật của đích sau DNS, khi kết nối và ở mỗi lần chuyển hướng (tối đa 5 lần). Địa chỉ nội bộ, riêng và dành riêng bị từ chối (400). Các lỗi tải khác trả 502. Quá 180 giây thì dừng. Vẫn chỉ nên dùng tính năng này với nguồn tin cậy.
- **Content-Security-Policy**: `/admin/*` có chính sách chặt; trang chủ có chính sách nhẹ để GTM chạy được. Trang chủ không thể được nhúng vào iframe của website khác. Bản tĩnh không có header này (xem mục B).
- **Upload**: file trên 80 MB bị từ chối. Nếu trình duyệt báo kích thước trước, máy chủ từ chối ngay (413). Mỗi lần tải lên có tối đa 15 phút. `/uploads/` chỉ trả file ảnh và video do admin tải lên; file tải dở không xem được.

### Tách trang quản trị khỏi trang công khai

Mã trong GTM chạy trên trang chủ. Khi trang chủ và `/admin/` chung tên miền, mã đó gọi được API quản trị bằng phiên đang đăng nhập của bạn. Vì vậy, ai sửa được GTM coi như sửa được trang. Chọn một cách:

1. **Nên dùng:** tên miền chính chạy bản tĩnh (mục B). Máy chủ Node chạy ở tên miền riêng, chỉ để quản trị.
2. Một máy chủ Node, hai tên miền. Ở proxy: tên miền chính chặn `/admin/` và `/api/`; tên miền quản trị chuyển hướng `/` về tên miền chính.
3. Ít nhất: chỉ cấp quyền GTM cho người tin cậy, bật xác minh 2 bước cho tài khoản Google, và bấm Đăng xuất khi sửa xong.

Với cách 1, tên miền quản trị cũng nên chuyển hướng `/` về tên miền chính, vì nút "Xem trang" mở `/` và GTM sẽ chạy ở đó.

## Kiểm tra sau triển khai

| Kiểm tra | Cách |
|---|---|
| Máy chủ sống | `GET /healthz` → `{"ok":true}` |
| Trang chủ | Mở `/`, xem nội dung đúng bản đã xuất bản |
| Admin | Mở `/admin/`, đăng nhập, lưu nháp, xuất bản thử |
| Ảnh | Mở một ảnh trong `/uploads/` (Node) hoặc `uploads/` (tĩnh) |
| Bản tĩnh | Mở `index.html` qua http(s), không qua `file://` |
