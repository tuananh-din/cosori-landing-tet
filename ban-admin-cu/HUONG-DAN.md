# Landing Tết COSORI và trang admin

## Mở trang
1. Bấm đúp `Mo-Admin.command`. Nếu macOS chặn, bấm chuột phải vào file rồi chọn Mở. Hoặc mở Terminal tại thư mục này và chạy `node server.js`.
2. Lần đầu, server lấy ảnh và video từ trang demo về `public/assets` (cần mạng). Nếu có file không lấy được, cửa sổ Terminal sẽ ghi tên; hãy chép file đó vào `public/assets` với đúng tên.
3. Đặt mật khẩu admin. Trang admin: http://localhost:4321/admin, trang web: http://localhost:4321

## Đưa lên mạng
- **Hosting tĩnh:** vào Cài đặt, bấm "Xuất ra thư mục", rồi tải nội dung thư mục `xuat-web` lên. Mỗi lần sửa cần xuất và tải lên lại.
- **Có admin online:** cần máy chủ chạy Node 18 trở lên và có ổ đĩa lưu lâu dài. Đặt biến môi trường `HOST=0.0.0.0`, `PORT`, `ADMIN_PASSWORD` (từ 10 ký tự), và `DATA_DIR` trỏ tới ổ đĩa đó. Bắt buộc dùng HTTPS, proxy cần gửi `X-Forwarded-Proto` và giữ nguyên `Host`.

## Dữ liệu
- `data/` chứa bản nháp, bản đang đăng, lịch sử, ảnh tải lên và mật khẩu đã mã hóa. Sao lưu thư mục này. Không đưa lên GitHub.
- Quên mật khẩu: tắt server, xóa `data/auth.json`, mở lại và đặt mật khẩu mới. Nội dung không mất.

## Cho lập trình viên
- `shared/default.js`: nội dung gốc. `shared/render.js`: dựng HTML từ JSON. `admin/schema.js`: khai báo ô nhập.
- Thêm loại khối mới: thêm hàm trong `B` của `render.js`, thêm mục trong `types` của `schema.js`.
