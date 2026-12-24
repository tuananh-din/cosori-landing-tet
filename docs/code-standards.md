# Quy ước code

Cập nhật: 2026-12-24. Các quy ước dưới đây lấy từ code hiện có. Khi thêm code, giữ theo mẫu của file gần nhất.

## Nguyên tắc chung

- **Không dependency.** Chỉ dùng module có sẵn của Node (`node:http`, `node:fs/promises`, `node:crypto`…). Node ≥ 22.
- **ES module** (`.mjs`), import có đuôi `.mjs`, không build step.
- **Mỗi file có khối chú thích đầu file** (JSDoc ngắn) nói rõ vai trò.
- **Comment viết tiếng Anh hoặc tiếng Việt ngắn gọn; chuỗi hiển thị cho người dùng luôn tiếng Việt.**
- **Tên file kebab-case, mô tả đầy đủ**, ví dụ `admin-publish-checklist.mjs`. Tên dài là chấp nhận được.
- **Giới hạn 200 dòng mỗi file code.** Hiện mọi file trong `server/`, `public/`, `scripts/` đều dưới mức này. File trong `tests/` dài hơn (file dài nhất khoảng 550 dòng) và chưa được tách; tách khi sửa lớn.

## Đặt tên

| Đối tượng | Quy ước | Ví dụ |
|---|---|---|
| File server | `kebab-case` theo chức năng | `content-store.mjs`, `media-store.mjs`, `public-url-downloader.mjs` |
| File renderer | Tiền tố theo nhóm | `landing-sections-intro.mjs` |
| File trang chủ | Tiền tố `landing-` theo chức năng | `landing-motion-effects.mjs`, `landing-recipe-filter.mjs` |
| File admin | Tiền tố `admin-` | `admin-panel-history.mjs` |
| Hàm | camelCase, động từ | `saveDraft`, `publishContent`, `renderSectionById` |
| Hằng | UPPER_SNAKE | `AUTOSAVE_MS`, `SECTION_TYPE_IDS` |
| Khóa JSON (API, nội dung) | camelCase | `baseRev`, `hasUnpublishedChanges`, `publishedAt`, `buttonLabel` |
| Id khối và sản phẩm | slug `a-z0-9-`, ≤ 63 ký tự | `hero`, `dual-blaze` |
| Cookie, biến môi trường | Giữ nguyên tên đã dùng | `cosori_cms_session`, `ADMIN_PASSWORD` |

## Xử lý lỗi (server)

- Mọi lỗi nghiệp vụ là `HttpError(status, message, details?)`. Router đổi thành JSON `{error: "..."}` cho `/api/*`, hoặc trang lỗi HTML cho đường dẫn khác.
- Lỗi không biết trước trả 500 với thông điệp chung `"Lỗi máy chủ. Vui lòng thử lại."`. Chi tiết chỉ ghi vào log.
- Mã trạng thái đang dùng:

| Mã | Khi nào |
|---|---|
| 400 | Tham số, URL hoặc JSON sai; địa chỉ nội bộ khi import URL |
| 401 | Chưa đăng nhập hoặc hết phiên |
| 403 | Thiếu header `x-cms-request` |
| 404 | Không tìm thấy |
| 405 | Sai phương thức |
| 409 | Xung đột phiên bản (kèm `currentRev`) |
| 413 | Body hoặc file quá lớn (kiểm tra cả khi trình duyệt không báo kích thước) |
| 415 | Sai Content-Type hoặc định dạng file |
| 416 | Range không hợp lệ |
| 422 | Nội dung sai cấu trúc, hoặc trang không dựng được khi xuất bản |
| 429 | Đăng nhập sai quá nhiều lần |
| 502 | Không tải được file từ URL nguồn (lỗi mạng, lỗi từ nguồn, chuyển hướng quá nhiều) |

- Ghi file luôn **nguyên tử**: ghi `file.<hex>.tmp` (có `flush`) rồi `rename`. Các file phải khớp nhau thì ghi trong **một** lần gọi `writeJsonFiles()`, không gọi nhiều lần nối tiếp. Ghi nội dung đi qua hàng đợi `exclusive()` để không đan xen.

## Bảo mật khi viết code

- **Mọi chuỗi từ nội dung** đi vào HTML phải qua `esc()`. Mọi URL qua `safeUrl()` (chỉ `http`, `https`, `mailto`, `tel`, `#anchor`, đường dẫn tương đối). Màu qua `safeColor()`. JSON nhúng trong `<script>` qua `jsonForScript()`.
- **Tra cứu theo khóa lấy từ nội dung** (font, biểu tượng quà, loại khối) dùng `pickOwn(map, key)` trong `html-escape-and-url-sanitizer.mjs`, không dùng `map[key]`. Cách này để các tên như `constructor` không chạm vào prototype của `Object`.
- **Không tin kiểu dữ liệu của trường nội dung**: file sao lưu sửa tay có thể chứa object ở ô chữ. Đổi giá trị ra chữ bằng `asText(value)`, không dùng `String(value)` hay `${value}`. Duyệt danh sách bằng `asList(value)`, không dùng `(value || [])`. Giá trị sai kiểu được coi là trống.
- Admin dựng DOM bằng helper `h()` và thuộc tính `text:`, không ghép chuỗi HTML từ dữ liệu người dùng.
- Mọi route ghi (non-GET) gọi `assertCsrfHeader()`. Route cần đăng nhập gọi `requireAuth()`.
- Upload chỉ nhận đuôi trong danh sách ảnh/video. Không bao giờ cho SVG hoặc HTML.
- Không ghi `.env`, mật khẩu hay token vào log hoặc vào tài liệu.
- Mật khẩu so sánh bằng `timingSafeEqual` trên hai bản băm SHA-256.
- Header CSP đặt trong `server/app-server.mjs`. Thêm trang HTML mới thì kiểm tra CSP có còn đúng không.

## Renderer dùng chung

- Mỗi loại khối là một hàm `render(section, ctx)` trả về chuỗi HTML, đăng ký trong `SECTION_RENDERERS` (`landing-page-renderer.mjs`). Thêm loại mới cần:
  1. Viết hàm render trong nhóm `landing-sections-*.mjs` phù hợp.
  2. Đăng ký vào `SECTION_RENDERERS` trong `landing-page-renderer.mjs`. Luật kiểm tra (`landing-content-rules.mjs`) tự nhận loại mới qua `SECTION_TYPE_IDS`.
  3. Thêm mục tương ứng trong `admin-schema-sections-index.mjs` và schema trường.
- Một khối lỗi không làm hỏng cả trang: `renderSection` bắt lỗi và để lại chú thích HTML.
- Phần tử có thể sửa được gắn `data-edit="<khối>|<đường.dẫn>"`. Khi thêm trường mới, phải đảm bảo nó có `data-edit` nếu cần click-to-edit.
- Màu pha từ màu theme tính bằng `mixColors()` trong `landing-theme-css.mjs` rồi in ra biến CSS. Không dùng `color-mix()` trong `landing.css`: iPhone trước iOS 16.2 không hiểu và bỏ cả dòng.
- Renderer không được phụ thuộc DOM hay `window`, vì chạy được cả trên server lẫn trong xuất tĩnh.

## Admin

- Mọi thay đổi nội dung đi qua `store.set()` (sửa một trường, gộp undo) hoặc `store.mutate()` (thêm, xóa, đổi thứ tự). Không sửa trực tiếp `store.content`.
- Trong store, mọi lệnh gọi máy chủ đi qua `inOrder()` để chạy lần lượt. Bên trong một lệnh, gọi `sendDraft()` chứ không gọi `save()`: `save()` xếp hàng sau chính lệnh đó nên sẽ chờ mãi.
- Panel chỉ dựng lại khi có thay đổi cấu trúc. Sửa chữ chỉ cập nhật khung xem trước, để không mất focus.
- Form sinh từ schema (`fields` trong `admin-schema-*`). Thêm trường là thêm một khai báo, không viết form tay.
- Thông báo có nút "Hoàn tác" dùng `undoToast(store, message)`, không tự gọi `store.undo()` trong `toast()`. Hàm này đóng thông báo khi có thay đổi khác, nên không hoàn tác nhầm.

## Kiểm thử

- Bộ test dùng `node:test`, nằm trong `tests/`, đuôi `.test.mjs`. Danh sách file và phạm vi từng file: xem [codebase-summary.md](./codebase-summary.md).
- Chạy toàn bộ: `npm test` (chạy `node --test tests/*.test.mjs`).
- Chạy không gồm file xuất tĩnh (file này tạo rồi xóa một thư mục tạm trong dự án):

```bash
node --test $(ls tests/*.test.mjs | grep -v scripts-export)
```

- **Kết quả gần nhất (2026-12-24, Node 24):** `npm test` đạt 371/371, gồm cả 8 test xuất tĩnh.
- Test nào ghi dữ liệu thì dùng `DATA_DIR` tạm, không đụng `data/cms/`. Các test còn lại không ghi dữ liệu. Khi thêm test ghi dữ liệu, giữ nguyên nguyên tắc này.
- Giao diện admin (form, panel, hộp thoại) **chưa có test tự động**. Kiểm bằng tay trên trình duyệt.
- Node 22 (phiên bản tối thiểu trong `package.json`) **chưa thử**.

## Git và dữ liệu

- Không commit: `.env`, `data/*` (trừ `data/seed-content.json`), `dist/`, `node_modules/`, và dữ liệu trong `ban-admin-cu/`. Đã có trong `.gitignore`.
- Commit message theo conventional commits (`feat:`, `fix:`, `docs:`, `refactor:`, `test:`). Không ghi tham chiếu AI.
