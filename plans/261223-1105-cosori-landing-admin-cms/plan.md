---
title: Landing "Tết nhẹ việc bếp" + trang quản trị kiểu WordPress
status: done
created: 2026-12-23
approved: 2026-12-23 (user duyệt trong chat)
updated: 2026-12-24
---

# Kế hoạch: COSORI landing CMS

Dựng lại landing demo (ChatGPT, site tĩnh) thành landing render từ JSON + mini-CMS `/admin` (live preview, media, nháp/xuất bản, lịch sử). Node.js ≥22 (mới thử trên Node 24), **không dependency**.

Research: [researcher-01-demo-site-analysis.md](research/researcher-01-demo-site-analysis.md)

## Quyết định kiến trúc
- Node `http` thuần, ES modules, không build step → `npm start` (`node server.mjs`; `npm run cms` là cùng lệnh). User chọn bản này làm bản chính (2026-12-24); bản admin cũ cất nguyên vẹn ở `ban-admin-cu/`.
- Renderer dùng chung (`public/shared/*.mjs`) cho SSR trang thật + preview iframe → DRY, preview giống 100% trang thật.
- Dữ liệu: `data/cms/` gồm `content-draft.json`, `content-published.json`, `revisions/*.json`, `uploads/` → cần backup/persist thư mục này. Seed: `data/seed-content.json`.
- Auth: 1 mật khẩu admin (`.env`), cookie HMAC HttpOnly SameSite=Strict, rate-limit đăng nhập, header `x-cms-request` cho request ghi.
- Seed media trỏ URL demo; admin có "Tải media về máy chủ".
- Hosting: server Node (có CMS) hoặc `npm run cms:export` → `dist/` tĩnh.

## Phases
| # | Phase | Trạng thái |
|---|-------|-----------|
| 1 | [Content model + renderer + landing](phase-01-content-model-and-renderer.md) | done |
| 2 | [Server: API, auth, media, store](phase-02-server-api-auth-media.md) | done |
| 3 | [Admin UI](phase-03-admin-ui.md) | done |
| 4 | [Test, review, docs](phase-04-testing-review-docs.md) | done |

## Phụ thuộc
Phase 2 và 3 dùng renderer phase 1. Phase 3 dùng API phase 2. Phase 4 sau cùng.

## Câu hỏi mở
- Domain/hosting thật cho landing (Node host hay static export)?
- Có cần nhiều tài khoản admin / phân quyền không (hiện: 1 mật khẩu chung)?
