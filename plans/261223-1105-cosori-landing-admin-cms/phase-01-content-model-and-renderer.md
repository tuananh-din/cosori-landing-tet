# Phase 01 — Content model, renderer, landing

## Context Links
- [Research demo](research/researcher-01-demo-site-analysis.md) · [plan](plan.md)

## Overview
Priority: P1 · Status: done (2026-12-24) · Tách toàn bộ nội dung demo ra JSON, renderer dùng chung server/preview, port CSS + hành vi JS.

## Key Insights
- Demo dùng `onclick` inline + mảng hardcode → thay bằng `data-action` + delegation (preview render lại từng khối an toàn).
- Sản phẩm, nhóm món tham chiếu bằng id ổn định (không index).
- `data-edit="<scope>|<path>"` (chỉ ở chế độ editable) để bấm trên preview → nhảy tới ô sửa.

## Requirements
- Functional: render 8 loại khối (header, hero, message, video, recipes, products, promo, footer) + khối tuỳ biến `block`; ẩn/hiện/sắp xếp; menu tự ẩn link tới khối ẩn; theme màu/font; SEO meta, OG, robots, GTM; giữ tracking dataLayer.
- Non-functional: escape mọi chuỗi (XSS), lọc URL `javascript:`, giao diện giống demo, tôn trọng reduced motion.

## Architecture
`content = { schemaVersion, site{...theme, contact}, products[], sections[{id,type,enabled,data}] }`
- `public/shared/landing-page-renderer.mjs`: `renderLandingDocument`, `renderLandingBody`, `renderSectionById`, `buildClientData`.
- `public/shared/landing-theme-css.mjs`: `buildThemeCss` (màu phái sinh tính sẵn phía server).
- `public/assets/landing-interactions.mjs`: menu, lọc món, dialog, video, câu chuyện, animation, tracking.

## Related Code Files
Create: `public/shared/*.mjs`, `public/assets/landing.css`, `public/assets/landing-interactions.mjs`, `public/assets/landing-dialog-templates.mjs`, `data/seed-content.json`.

## Implementation Steps
1. Helpers escape/URL/màu. 2. Renderer từng nhóm khối. 3. Renderer tài liệu + theme + client data. 4. Seed JSON từ demo. 5. CSS dùng biến màu. 6. Interactions.

## Todo List
- [x] helpers (`public/shared/html-escape-and-url-sanitizer.mjs`) · [x] section renderers (`landing-sections-intro.mjs`, `landing-sections-video-recipes.mjs`, `landing-sections-catalog.mjs`, `landing-gift-icons.mjs`) · [x] document renderer (`landing-page-renderer.mjs`, `landing-render-context.mjs`; theme CSS tách sang `landing-theme-css.mjs`) · [x] seed (`data/seed-content.json`) · [x] CSS (`public/assets/landing.css`; màu tint tính trên server, không dùng `color-mix()`) · [x] interactions (tách thành `landing-interactions.mjs`, `landing-dialog-templates.mjs`, `landing-motion-effects.mjs`, `landing-recipe-filter.mjs`)

## Success Criteria
Trang `/` hiển thị giống demo; mọi chữ/ảnh/link lấy từ JSON; test renderer pass.
Kết quả: test renderer (`tests/shared-*.test.mjs`) pass; giao diện kiểm bằng trình duyệt ngày 2026-12-24.

## Risk Assessment
Hotlink media demo có thể hết hạn → nút tải media về máy chủ. Sai lệch giao diện nhỏ khi đổi selector id → class.

## Security Considerations
Escape HTML, chặn scheme URL nguy hiểm, `</script>` trong JSON nhúng được escape, GTM id validate regex.

## Next Steps
Phase 02 dùng `renderLandingDocument` cho SSR. (Đã xong.)
