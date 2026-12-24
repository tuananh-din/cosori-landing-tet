# Phase 02 — Server: API, auth, media, content store

## Context Links
- [plan](plan.md) · [phase 01](phase-01-content-model-and-renderer.md)

## Overview
Priority: P1 · Status: done (2026-12-24) · Server Node thuần phục vụ landing (SSR bản đã xuất bản), admin, media, JSON API.

## Key Insights
- Ghi file atomic (tmp + rename) + hàng đợi tuần tự để tránh race.
- Optimistic lock bằng `rev` → 409 khi 2 tab cùng sửa.
- Video cần hỗ trợ HTTP Range (Safari).

## Requirements
- API: session/login/logout; content get/draft/publish/discard; revisions list/restore; media list/upload(raw body)/import URL/delete.
- Auth cookie HMAC, rate-limit 5 lần/10 phút, header `x-cms-request` cho request ghi.
- Upload chỉ ảnh/video (không SVG), giới hạn 80MB, tên file slug + hậu tố ngẫu nhiên.

## Architecture
`server.mjs` → `server/app-server.mjs` (router) → `api-routes.mjs` → `content-store.mjs`, `media-store.mjs`, `auth-session.mjs`; `http-helpers.mjs`, `config.mjs`, `content-validator.mjs`; thêm `login-attempt-limiter.mjs`, `public-url-downloader.mjs` (chặn SSRF khi import URL), `network-address.mjs`.

## Related Code Files
Create: `server.mjs`, `server/*.mjs`, `scripts/export-static-site.mjs`, `package.json`, `.env.example`, `.gitignore`.

## Implementation Steps
1. config + .env loader. 2. http helpers (static, range, body limit). 3. auth. 4. validator + store. 5. media. 6. routes + app server. 7. export tĩnh.

## Todo List
- [x] config (`server/config.mjs`: đọc `.env`, `DATA_DIR` mặc định `data/cms`) · [x] http helpers (`server/http-helpers.mjs`: static, range, giới hạn body) · [x] auth (`server/auth-session.mjs`, `server/login-attempt-limiter.mjs`) · [x] store (`server/content-store.mjs`, `server/content-validator.mjs`) · [x] media (`server/media-store.mjs`; import URL qua `server/public-url-downloader.mjs`, chặn host nội bộ) · [x] routes (`server/api-routes.mjs`, `server/app-server.mjs`) · [x] export script (`scripts/export-static-site.mjs`, chạy bằng `npm run cms:export`; test riêng chưa chạy, xem phase 4)

## Success Criteria
Đăng nhập, lưu nháp, xuất bản, khôi phục, upload hoạt động; `/` cập nhật sau xuất bản.
Kết quả: test API tích hợp (`tests/api-integration.test.mjs`) pass, gồm login → lưu → xuất bản → `/` đổi nội dung.

## Risk Assessment
SSRF khi import URL → chỉ admin, chặn host nội bộ, chỉ nhận image/video. Mất dữ liệu → revisions + backup JSON.

## Security Considerations
Path traversal check, nosniff, X-Frame-Options SAMEORIGIN, timingSafeEqual, production bắt buộc ADMIN_PASSWORD ≥10 ký tự.

## Next Steps
Phase 03 gọi API. (Đã xong.)
