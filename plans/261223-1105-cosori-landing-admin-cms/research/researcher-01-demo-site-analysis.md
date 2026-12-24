# Research 01 — Phân tích landing demo "Tết nhẹ việc bếp"

Nguồn: https://cosori-tet-nhe-viec-bep-27-demo.social944784.chatgpt.site/ (đọc qua trình duyệt 23/12/2026)
Stack demo: site tĩnh, 3 file — `index.html` 13.5KB, `style.css` 9.4KB, `app.js` 8KB. Không framework. `meta robots=noindex`.
Vấn đề: toàn bộ nội dung (món ăn, sản phẩm, câu chuyện, bảng so sánh, liên hệ) hardcode trong mảng JS → marketer không tự sửa được.

## 1. Thứ tự section
| # | Phần | Nội dung chính |
|---|------|----------------|
| 1 | header | logo, nav 4 anchor (#thong-diep, #video, #cong-thuc, #chon-tro-thu), CTA "Xem ưu đãi" → #uu-dai, menu ☰ mobile |
| 2 | hero | ảnh nền hero.webp, eyebrow, h1 "Tết nhẹ" + `<i>việc bếp</i>`, sub, 2 nút (solid + line) |
| 3 | #thong-diep | trust bar 3 dòng; eyebrow; h2 "Trọn vẹn" + `<em>phút sum vầy</em>` + SVG gạch chân; đoạn văn; 3 thẻ giá trị; nút magnet → #video |
| 4 | #video | video chính story.mp4 (muted loop, tự phát khi ≥25% trong viewport); 5 câu chuyện; vùng trích dẫn + "Xem công thức" (lọc nhóm món) + "Xem sản phẩm" (dialog) |
| 5 | #cong-thuc | tab nhóm; select thiết bị; đếm "N món"; lưới 9 thẻ món; dialog chi tiết; empty state + "Xem tất cả món" |
| 6 | #chon-tro-thu | 2 thẻ nồi chiên + nút "So sánh hai nồi chiên" (dialog bảng) + thẻ nồi cơm (ngang) |
| 7 | #uu-dai | nút Shopee (UTM utm_content=promo) + chính sách bảo hành; 2 quà (SVG cân, SVG tạp dề); note điều kiện |
| 8 | footer | logo, "Về chúng tôi", địa chỉ; cột Sản phẩm + mạng xã hội; cột Hỗ trợ (hotline, email, QR Zalo); copyright |
| 9 | nút nổi "Liên hệ" | dialog: hotline, email, "Nhắn qua Facebook" |

## 2. Dữ liệu hardcode trong app.js
- Sản phẩm (3): Dual Blaze 6.4L (p0.jpg), TurboBlaze 6L (p1.webp), Rice Cooker R501 (p2.webp) — tên, mô tả, URL cosori.com.vn. Được tham chiếu ở thẻ món, dialog món, video, "Chọn trợ thủ", so sánh, footer, select lọc.
- Món ăn (9), thứ tự hiển thị 3,1,7,4,0,6,5,2,8: tên, nhóm (Món mặn đãi tiệc / Ăn vặt & làm bánh / Nấu nhanh & biến tấu), thiết bị, phút, độ khó, ảnh d{i}.webp, mẹo nấu.
- Câu chuyện video (5): tiêu đề, trích dẫn, nhóm món liên kết (có thể trống), sản phẩm, thumbnail, video v{i}.mp4.
- Bảng so sánh: Dung tích / Phù hợp / Điểm nổi bật cho Dual Blaze vs TurboBlaze.

## 3. Tracking dataLayer cần giữ
`outbound_click` (link shopee.vn) · `hero_cta_click` · `compare_cta_click` · `video_play_sec03`. Demo không có GTM → push nhưng không gửi đi đâu.

## 4. Design tokens
Màu: primary #cb2602, hero #ab1607, text #36202b, nền #fffbf5, trust #f9e8cf/#85301b, accent #ffd59e, heading #9e210e, hover #ef5422, video #2c362b, models #faeddd, footer #2c1c28, promo gradient #9d1308→#cb2602→#f05722.
Font: body Arial; heading Georgia serif. Bo góc nút 44px, thẻ 17–18px. Breakpoint 1050/820px. Motion tôn trọng `prefers-reduced-motion`.

## 5. Asset
logo.png, hero.webp, cook.jpg, family.webp, gift.webp, d0–d8.webp, p0.jpg, p1.webp, p2.webp, qr.jpg, story.mp4, v0–v4.mp4 (tương đối theo origin demo).
Shell không tải được file (quyền phiên) → seed dùng URL tuyệt đối tới origin demo; admin có nút "Tải media về máy chủ".

## 6. Hệ quả cho CMS
- Mọi mảng hardcode → JSON nội dung; sản phẩm & nhóm món tham chiếu bằng id ổn định.
- Quà SVG inline → icon dựng sẵn + cho phép thay bằng ảnh.
- Tiêu đề tách phần nhấn (hero: dòng 1 + dòng nghiêng; thông điệp: phần đầu + phần gạch chân).
- Thay `onclick` inline bằng `data-action` + event delegation để live preview render lại an toàn.
