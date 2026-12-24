# Nguyên tắc thiết kế

Cập nhật: 2026-12-24. Nguồn sự thật: `public/admin/admin-base-layout.css` (admin) và `THEME_DEFAULTS` trong `public/shared/landing-theme-css.mjs` (trang chủ).

## 1. Giao diện admin (kiểu WordPress)

### Bảng màu

| Token CSS | Mã | Dùng cho |
|---|---|---|
| `--wp-blue` | `#2271b1` | Nút chính, liên kết, mục đang chọn |
| `--wp-blue-dark` | `#135e96` | Hover nút chính |
| `--wp-blue-light` | `#f0f6fc` | Nền hover nút viền |
| `--focus` | `#72aee6` | Viền focus bàn phím |
| `--dark` | `#1d2327` | Thanh trên, chữ chính |
| `--dark-2` / `--dark-3` | `#2c3338` / `#3c434a` | Nền phụ, hover thanh trên |
| `--text-2` | `#50575e` | Chữ phụ |
| `--muted` | `#646970` | Ghi chú, mô tả |
| `--border` / `--border-light` | `#c3c4c7` / `#dcdcde` | Viền ô, đường kẻ |
| `--bg` / `--surface-2` | `#f0f0f1` / `#f6f7f7` | Nền trang, nền khối |
| `--success` | `#00a32a` | Đã lưu, đã xuất bản |
| `--warning` | `#dba617` | Cảnh báo |
| `--error` | `#d63638` | Lỗi, xóa, xung đột |
| `--brand` | `#cb2602` | Màu thương hiệu COSORI (không dùng cho nền chính) |

### Kích thước và bố cục

| Thông số | Giá trị |
|---|---|
| Chiều cao thanh trên (`--topbar-h`) | 52 px |
| Rộng rail trái (`--rail-w`) | 76 px |
| Rộng panel (`--panel-w`) | 384 px |
| Bo góc (`--radius`) | 4 px |
| Font | Hệ thống (`-apple-system`, `Segoe UI`, Roboto…) |
| Cỡ chữ cơ bản | 14 px / line-height 1.5 |
| Nút | Cao 34 px (nhỏ 30 px), đệm ngang 14 px |

### Khung xem trước

| Chế độ | Chiều rộng |
|---|---|
| Máy tính | 1280 px (co theo khung nếu hẹp) |
| Máy tính bảng | 768 px |
| Điện thoại | 390 px |

Khung nhỏ hơn chiều rộng thật sẽ được thu nhỏ bằng `scale()` và hiện tỉ lệ phần trăm.

### Nguyên tắc viết nhãn (tiếng Việt)

- Nhãn nút là động từ ngắn: "Lưu nháp", "Xuất bản", "Khôi phục", "Xóa khối".
- Hộp xác nhận nêu rõ hậu quả: "Không thể hoàn tác việc xóa file". Nếu có thể hoàn tác, nói rõ: "Bạn có thể hoàn tác ngay sau khi xóa".
- Cảnh báo kèm hành động: "Sửa ngay" hoặc "Vẫn xuất bản".
- Không dùng thuật ngữ kỹ thuật trong nhãn cho người dùng. "Id (anchor)" được giữ vì đã là khái niệm quen thuộc với người làm web.

## 2. Trang chủ (landing)

### Biến theme

Quản trị viên chỉnh các màu sau trong Cài đặt. Mặc định là bộ nhận diện COSORI:

| Khóa theme | Biến CSS | Mặc định |
|---|---|---|
| `primary` | `--c-primary` | `#cb2602` |
| `heroBg` | `--c-hero` | `#ab1607` |
| `heading` | `--c-heading` | `#9e210e` |
| `text` | `--c-text` | `#36202b` |
| `background` | `--c-bg` | `#fffbf5` |
| `cream` | `--c-cream` | `#f9e8cf` |
| `accent` | `--c-accent` | `#ffd59e` |
| `videoBg` | `--c-video` | `#2c362b` |
| `footerBg` | `--c-footer` | `#2c1c28` |

Chỉ chấp nhận mã màu hex 3, 6 hoặc 8 chữ số. Giá trị sai sẽ quay về mặc định.

Bốn màu pha tự tính từ các màu trên, không chỉnh riêng:

| Biến CSS | Cách pha | Dùng ở |
|---|---|---|
| `--c-hover` | 50% `primary` + `#ff8040` | Link khi rê chuột, nét gạch trang trí, cuối dải màu khối ưu đãi |
| `--c-sand` | 60% `cream` + `background` | Nền khối chọn sản phẩm |
| `--c-trust` | 60% `primary` + `#3a1208` | Chữ ở dải cam kết |
| `--c-promo` | 77% `primary` + đen | Đầu dải màu khối ưu đãi |

### Font

| Khóa | Font thực tế |
|---|---|
| `georgia` (mặc định cho tiêu đề) | Georgia, 'Times New Roman', serif |
| `times` | 'Times New Roman', Times, serif |
| `arial` (mặc định cho nội dung) | Arial, Helvetica, sans-serif |
| `system` | Font hệ thống của thiết bị |
| `verdana` | Verdana, Geneva, sans-serif |

Giá trị font ngoài danh sách sẽ quay về font mặc định của khóa đó.

### Thành phần

- Nút chính: bo tròn 44 px, nền màu chính, chữ trắng. Hover làm tối nhẹ và nâng 2 px.
- Nút viền (`.btn.line`): nền trong suốt, viền màu chính.
- Tiêu đề `h2` dùng font tiêu đề và màu tiêu đề.

### Chuyển động và khả năng tiếp cận

- Khi bật `prefers-reduced-motion`: hiệu ứng nam châm trên nút tắt và video không tự phát.
- Hiệu ứng hiện dần (`data-animate`): JavaScript (`setupReveal` trong `landing-motion-effects.mjs`) chỉ thêm class `seen` khi phần tử vào khung nhìn, và không kiểm tra `prefers-reduced-motion`. Chuyển động thật nằm trong CSS (`public/assets/landing.css`, khối `Motion`), chỉ bật khi `prefers-reduced-motion: no-preference`. Khi người dùng bật giảm chuyển động, các animation này không chạy và `transition` bị tắt.
- Video nền tự dừng khi không nhìn thấy (dưới 25% khung hình) hoặc khi đang mở hộp thoại.
- Trong khung xem trước, hiệu ứng hiện dần được tắt để không nhấp nháy khi gõ.
- Ảnh phải có mô tả (`alt`). Admin cảnh báo khi thiếu.

## 3. Cách giữ thiết kế nhất quán

- Thêm màu mới: đưa vào `THEME_DEFAULTS` (trang chủ) hoặc `:root` (admin) trước, rồi mới dùng.
- Không viết màu cứng trong component. Dùng biến.
- Khi đổi màu thương hiệu, chỉ cần đổi theme trong Cài đặt; không sửa CSS.
- Mọi thay đổi giao diện admin nên kiểm tra ở cả ba chế độ xem trước.
