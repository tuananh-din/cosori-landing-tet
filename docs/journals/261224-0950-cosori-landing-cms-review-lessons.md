---
title: Hai lượt review landing CMS Cosori: dữ liệu sai kiểu, autosave chồng nhau, chặn dò mật khẩu
date: 2026-12-24
status: Đang mở (chờ người dùng chọn phương án)
---

# Hai lượt review landing CMS Cosori

## Bối cảnh

Trang landing demo tĩnh được viết lại thành trang render từ JSON, kèm admin kiểu WordPress (`server.mjs`, `public/admin`, `public/shared`). Không có dependency ngoài. Thư mục còn một admin cũ, tách biệt (`server.js`, chạy bằng `npm start`). Chưa quyết định giữ bản nào.

## Chuyện gì đã xảy ra

Review lần đầu (`plans/261223-1105-cosori-landing-admin-cms/reports/code-reviewer-261223-admin-cms-review.md`): 0 critical, 2 high, 3 medium. Lúc đó toàn bộ test pass, nghĩa là bộ test chưa bao phủ các trường hợp này.

- **H1**: field sai kiểu (object thay cho text, từ backup sửa tay) qua được kiểm tra cấu trúc, publish được, và mọi lần vào `/` trả 500. Sửa: đọc list qua `asList()`; server render thử trước khi publish (`assertRenders`, HTTP 422).
- Kiểm tra lại trên trình duyệt thật phát hiện lỗ hổng thứ hai: admin crash khi mở section (`Cannot convert object to primitive value` trong `sectionTitle`), chủ sở hữu không sửa được nội dung lỗi. Sửa: mọi giá trị qua `asText()`, sai kiểu coi như rỗng.
- Script thay lần lượt 391 field của seed bằng 12 giá trị sai, tìm thêm 12 lỗi ở 4 chỗ (font theme, email liên hệ, icon quà tặng, thông báo lỗi của rule). Đã sửa; script thành `tests/shared-renderer-malformed-content.test.mjs`, chạy trên bản chưa sửa thì fail đúng như kỳ vọng.
- **H2**: autosave và Ctrl+S chạy chồng nhau. Request thứ hai mang revision cũ, người dùng thấy "edited elsewhere" do chính thao tác của mình. Sửa: mọi lệnh gọi server của admin store chạy tuần tự qua `inOrder`.
- **M1**: giới hạn đăng nhập bị vượt (giả mạo `X-Forwarded-For` khi truy cập thẳng Node, nhiều địa chỉ IPv6). Sửa: giới hạn theo visitor cộng một ngân sách chung; header chỉ tính khi kết nối từ mạng nội bộ.
- **M2** còn mở có chủ đích: script Google Tag Manager cùng domain với `/admin` có thể dùng session đăng nhập. Giải quyết bằng hosting, ghi trong `docs/deployment-guide.md`.
- **M3**: CSS `color-mix()` không có fallback trên iPhone đời cũ. Sửa: màu tint tính trong `landing-theme-css.mjs`.

## Review lần hai: kiểm tra chính các bản sửa

Bốn lỗi thật, đều nằm trong hoặc ngay cạnh phần vừa sửa:

- Khách ngắt kết nối ngay sau khi gửi thì Node không còn địa chỉ của khách. Code coi địa chỉ rỗng là mạng nội bộ nên lại tin `X-Forwarded-For` giả. Sửa: địa chỉ rỗng không phải proxy của mình; xác định khách trước khi đọc body.
- Giới hạn chung 50 lần (bản sửa của M1) thành công cụ khóa chủ trang: người lạ nhập sai đủ 50 lần thì mật khẩu đúng cũng bị từ chối. Sửa: cookie có chữ ký nhận ra trình duyệt đã từng đăng nhập, trình duyệt đó có lượt riêng.
- `null` trong nhóm món làm bảng sửa công thức và video không mở được (`admin-form-fields.mjs`).
- Danh sách nằm ở chỗ cần object (`site.contact: []`): chữ gõ hiện là đã lưu nhưng JSON bỏ mất (`setAt`).

Sau khi sửa, cho bảng sửa chạy trong trình duyệt với 283 field × 12 giá trị sai (mở, gõ, đọc lại JSON): thêm 1 lỗi ở dòng xem trước Google, đã sửa; chạy lại không còn lỗi.

## Nhìn lại

Bộ test ban đầu chỉ kiểm dữ liệu đúng kiểu và từng lần lưu riêng lẻ, nên H1 và H2 lọt; cả hai do review phát hiện. Lỗi admin không mở được khối hỏng chỉ lộ khi thử trên trình duyệt, sau khi H1 đã sửa. Bài học: sửa lỗi dữ liệu thì thử cả nơi hiển thị lẫn nơi chỉnh sửa. Với mỗi lớp chặn mới, hỏi thêm: người lạ có dùng nó để chặn chủ trang được không?

## Quyết định

- Sai kiểu coi là rỗng, không từ chối, để chủ sở hữu vẫn mở và sửa được backup hỏng.
- Logout list giữ trong bộ nhớ. Cookie đã đăng xuất có thể hoạt động lại sau restart, tối đa 12 giờ, nếu `SESSION_SECRET` cố định. Ghi nhận là giới hạn đã biết.

## Việc tiếp theo

- Người dùng chọn giữ admin nào (`server.mjs` hay `server.js`) và chọn hosting/domain.
- Test export đã chạy sau khi người dùng đồng ý; `npm test` 371/371 pass trên Node 24. Node 22 (phiên bản tối thiểu) chưa kiểm tra.

## Cập nhật cuối ngày 24/12

Hai vòng review sau tìm thêm 8 rồi 4 điểm, đều đã sửa. Phần lớn nằm ở chỗ vừa sửa hoặc ở tình huống mất mạng đúng lúc lưu, xuất bản, khôi phục. Bài học: mỗi lệnh ghi cần trả lời được câu "nếu server đã làm xong mà phản hồi không về thì sao?"; và sửa xong thì phá thử từng dòng sửa trên bản sao để biết test có bắt được không.

Vòng thứ tư tìm 9 điểm, soát lại bản sửa thêm 3 điểm nữa, đều đã sửa. Nặng nhất: "Khôi phục" ở một tab xóa mất bản nháp vừa lưu ở tab khác. Gốc chung của hai điểm nặng là trình duyệt phải đoán xem bản nháp trên máy chủ có phải do chính nó lưu không; vá từng chỗ thì lần nào cũng còn chỗ hở. Giờ server quyết định ở một chỗ (`nextDraft`) cho cả bốn lệnh ghi. Kiểm bằng gần 30.000 phiên sửa ngẫu nhiên có mạng chập chờn. Bài học: khi một vùng code bị sửa tới lần thứ ba, xem lại thiết kế thay vì vá tiếp.

Người dùng đã chọn bản mới làm bản chính: `npm start` mở `server.mjs`, bản cũ chuyển nguyên vẹn sang `ban-admin-cu/`. Còn chờ quyết định về hosting và domain.
