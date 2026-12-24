# Báo cáo tài liệu: mini-CMS landing Tết COSORI

Ngày: 2026-12-23 · Người viết: docs-manager

## Đã viết

| File | Nội dung |
|---|---|
| `README.md` | Giới thiệu, chạy nhanh 5 bước, hướng dẫn admin theo mục, nháp và xuất bản, lịch sử, đo lường, triển khai, sao lưu, bảo mật, FAQ, ghi chú hai phiên bản |
| `docs/project-overview-pdr.md` | Mục tiêu, phạm vi, FR/NFR, tiêu chí chấp nhận, câu hỏi mở |
| `docs/system-architecture.md` | Thành phần, sơ đồ Mermaid SSR/admin/preview/API, mô hình nội dung, lưu trữ, giới hạn đã biết |
| `docs/codebase-summary.md` | Cấu trúc thư mục, vai trò và số dòng từng file |
| `docs/code-standards.md` | Quy ước đặt tên, lỗi HTTP, bảo mật khi viết code, thêm loại khối |
| `docs/design-guidelines.md` | Bảng màu admin (#2271b1…), kích thước, theme trang chủ, font |
| `docs/deployment-guide.md` | Biến môi trường, chạy Node, xuất tĩnh, checklist trước khi công bố, sao lưu |
| `docs/project-roadmap.md` | Trạng thái 4 giai đoạn, việc còn lại, đề xuất tiếp theo |
| `docs/project-changelog.md` | Mục 1.0.0 ngày 2026-12-23 |

## Sai khác so với brief (đã sửa theo mã nguồn)

1. `TRUST_PROXY` nhận đúng `true`, không phải `1` (`server/config.mjs`).
2. Thư mục `tests/` không tồn tại, nên `npm test` không có test nào. Brief ghi "testing đang làm", thực tế phase 4 chưa viết test, chưa smoke test, chưa review.
3. Dán URL trong hộp chọn ảnh chỉ dùng nguyên trạng, không tải về. "Tải media về máy chủ" áp dụng cho mọi URL http(s) có đuôi ảnh/video trong nội dung, không chỉ host demo.
4. `outbound_click` chỉ phát khi link thuộc `shopee.vn` (hoặc subdomain). Brief ghi chung chung.
5. Bản tĩnh không tự lưu; mọi chỉnh sửa phải xuất lại.
6. Xuất JSON trong Cài đặt chỉ gồm nội dung nháp, không gồm media và lịch sử.
7. `plans/.../plan.md` và các file phase vẫn ghi "in-progress"/"pending" cho phase 1–3, không khớp mã nguồn (đã có đủ). Không sửa vì nằm ngoài phạm vi được giao.

## Phát hiện bảo mật và vận hành (đã ghi vào tài liệu)

- Đăng xuất không thu hồi token phía server (token sống tối đa 12 giờ).
- Giới hạn đăng nhập sai lưu trong bộ nhớ.
- Import URL chỉ chặn tên host; không kiểm IP sau DNS và đích sau chuyển hướng.
- Chưa có Content-Security-Policy.
- Nội dung seed đang `indexable: false`, GTM trống, ảnh và video trỏ tới website demo.
- Nginx mặc định 1 MB body, cần tăng để upload video 80 MB.
- Hai bản admin cùng thư mục; `DATA_DIR` được cả hai bản đọc, nên đặt giá trị này cẩn thận.

## Chưa làm, và vì sao

- **repomix**: chưa chạy. Yêu cầu dùng Bash và ghi `repomix-output.xml` vào gốc dự án, trái với ràng buộc không dùng Bash. `codebase-summary.md` được viết từ việc đọc trực tiếp các file và `wc -l`.
- **`validate-docs.cjs`**: chưa chạy, cùng lý do. Đã tự kiểm tra các liên kết nội bộ và anchor tiếng Việt bằng cách đối chiếu tên file và heading.
- **Glob/Grep**: không có trong phiên làm việc. Dùng `find` (Bash, chỉ đọc) để liệt kê file và đếm dòng.
- **Không đọc `.env`**, không sửa code, `package.json`, `.gitignore`, `.env.example`, `HUONG-DAN.md`, hay thư mục `server/`, `public/`, `scripts/`, `data/`.

## Khoảng trống còn lại

- Chưa có kiểm thử tự động. Chưa có smoke test trình duyệt. Chưa có code review.
- Chưa có chỉ số kinh doanh (KPI) trong tài liệu PDR.
- Chưa chạy thử các lệnh trong README (`npm run cms`, `cms:export`). Mô tả dựa trên đọc mã.

## Khuyến nghị theo độ ưu tiên

1. Viết bộ test `node:test` trong `tests/` (sanitizer, validator, store 409, media, API tích hợp). Khi có test, `npm test` mới có ý nghĩa.
2. Chốt dùng bản mới hoặc bản cũ; lưu trữ bản không dùng để tránh nhầm dữ liệu.
3. Thêm CSP và thu hồi phiên khi đăng xuất.
4. Đóng lỗ hổng import URL (kiểm IP sau DNS, kiểm đích sau chuyển hướng).
5. Cập nhật trạng thái phase trong `plan.md`.

## Chỉ số

- File tài liệu: 9 (README + 8 file trong `docs/`), không có file nào quá 800 dòng.
- Liên kết nội bộ: đã kiểm tra thủ công, không còn liên kết hỏng.
- Số khẳng định trong tài liệu đã đối chiếu với mã: phần lớn; các mục chưa xác minh đã được ghi rõ là "chưa kiểm tra".

## Câu hỏi chưa giải quyết

- Domain và hosting thật cho landing: Node hay tĩnh?
- Có cần nhiều tài khoản admin và phân quyền không?
- Khi chốt, có xóa bản admin cũ khỏi thư mục không?
- Chỉ số thành công (ví dụ tỉ lệ bấm sang Shopee) do ai xác định?
