# Phase 04 — Test, review, tài liệu

## Context Links
- [plan](plan.md)

## Overview
Priority: P1 · Status: done (2026-12-24) · Unit + integration test bằng `node:test` (không dependency), smoke test trên trình duyệt, code review, docs.

## Key Insights
Test store/API dùng `DATA_DIR` tạm để không đụng dữ liệu thật. Test export dùng thư mục tạm trong dự án (`dist-export-test-*`) vì script chỉ xuất trong thư mục dự án.

## Requirements
- Test: sanitizer, renderer (XSS, ẩn khối, data-edit), validator, store (409, publish, revisions), media (tên file, chặn SVG/host nội bộ), API tích hợp (login → lưu → xuất bản → `/` đổi nội dung).
- Smoke test trình duyệt: landing, đăng nhập, sửa chữ, preview cập nhật, xuất bản.
- Docs tiếng Việt: README + `docs/`.

## Architecture
`tests/*.test.mjs`, chạy `npm test`.

## Related Code Files
Create: `tests/*.test.mjs`, `README.md`, `docs/*.md`.

## Implementation Steps
1. Viết test. 2. tester chạy. 3. code-reviewer. 4. sửa. 5. docs-manager.

## Todo List
- [x] tests (18 file `tests/*.test.mjs`; `npm test` 371/371 pass trên Node 24, gồm export test đã chạy sau khi user đồng ý; chưa có test DOM admin)
- [x] browser smoke (2026-12-24: landing + admin, desktop và phone; chưa làm: tải media về với 24 file demo thật, chưa thử Node khác 24)
- [x] review (vòng 1: `reports/code-reviewer-261223-admin-cms-review.md`: đã sửa H1, H2, M1, M3 và các mục L trừ L2; M2 chờ quyết định tách tên miền; chủ động để lại L2 (đăng xuất mất hiệu lực khi khởi động lại), N2, N3, N4, N8. Vòng 2, `reports/code-reviewer-261224-review-of-fixes.md`: 8 điểm, đã sửa. Vòng 3, `reports/code-reviewer-261224-check-of-last-fixes.md`: 4 điểm, đã sửa. Vòng 4, `reports/code-reviewer-261224-main-version-switch.md`: 9 điểm, đã sửa; soát lại bản sửa thêm 3 điểm (10-12), đã sửa, kiểm bằng test, gần 30.000 phiên giả lập và trình duyệt)
- [x] docs (README + `docs/` cập nhật 2026-12-24 theo code hiện tại; link, neo và tên file trong tài liệu đã kiểm tra bằng script)

## Success Criteria
100% test pass, không lỗi console, review không còn lỗi nghiêm trọng.
Trạng thái: test pass 371/371; bản tĩnh đã mở thử trên trình duyệt; console sạch khi smoke; review không còn lỗi nghiêm trọng.

## Risk Assessment
Phiên có thể không cho chạy `node` → hướng dẫn user tự chạy `npm test`.

## Security Considerations
Không commit `.env`, `data/cms/` (dữ liệu runtime).

## Next Steps
Không còn việc trong phase này. Các quyết định chờ user: xem Câu hỏi mở trong [plan](plan.md).
