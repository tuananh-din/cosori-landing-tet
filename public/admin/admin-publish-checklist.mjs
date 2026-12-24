/**
 * Pre-publish checks: what a marketer should know before the page goes live (noindex, missing GTM,
 * SEO lengths, broken #anchors, images without alt text, media still hosted on the demo site).
 */
import { asList, asText } from '../shared/html-escape-and-url-sanitizer.mjs';
import { h, modal } from './admin-dom-helpers.mjs';
import { externalMediaUrls } from './admin-media-localize.mjs';
import { SECTION_TYPES } from './admin-schema-sections-index.mjs';

const ALT_PAIRS = [['image', 'imageAlt'], ['qrImage', 'qrAlt'], ['logo', 'logoAlt']];
const LINK_FIELD = /(?:href|url)$/i;
const filled = (value) => asText(value).trim() !== '';

/** Objects that have an image + alt pair where the image is set but the alt text is empty. */
function countMissingAlt(value) {
  if (Array.isArray(value)) return value.reduce((sum, item) => sum + countMissingAlt(item), 0);
  if (!value || typeof value !== 'object') return 0;
  const own = ALT_PAIRS.filter(([img, alt]) => img in value && alt in value && filled(value[img]) && !filled(value[alt])).length;
  return own + Object.values(value).reduce((sum, item) => sum + countMissingAlt(item), 0);
}

/** Every "#id" link inside a JSON value; `hides` marks links the page drops when their target is hidden. */
function collectAnchorLinks(value, selfHiding, out = [], inherited = false) {
  const hides = inherited || selfHiding.has(value);
  for (const [key, item] of Object.entries(value || {})) {
    if (typeof item === 'string' && LINK_FIELD.test(key) && /^#[\w-]+$/.test(item)) out.push({ href: item, hides });
    else if (item && typeof item === 'object') collectAnchorLinks(item, selfHiding, out, hides);
  }
  return out;
}

/** "#id" links that lead nowhere: no such section, or a hidden one that the page still links to. */
function brokenAnchors(content, visibleSections) {
  const anchorIds = (sections) => new Set(['top', ...sections.filter((s) => SECTION_TYPES[s.type]?.anchor).map((s) => s.id)]);
  const exists = anchorIds(content.sections);
  const shown = anchorIds(visibleSections);
  // Same rule as the renderer: menu links, the header button and the message button hide with their target.
  const selfHiding = new Set(visibleSections.flatMap(({ type, data }) => {
    if (type === 'header') return [...asList(data?.nav), data?.cta];
    return type === 'message' ? [data?.cta] : [];
  }).filter(Boolean));
  const links = collectAnchorLinks([content.site, content.products, visibleSections.map((s) => s.data)], selfHiding);
  const isBroken = ({ href, hides }) => !exists.has(href.slice(1)) || (!hides && !shown.has(href.slice(1)));
  return [...new Set(links.filter(isBroken).map((link) => link.href))];
}

export function publishWarnings(content) {
  const site = content.site || {};
  const visible = content.sections.filter((s) => s.enabled !== false);
  const warnings = [];
  if (!site.indexable) {
    warnings.push({ text: 'Trang đang ở chế độ noindex: Google sẽ không đưa trang vào kết quả tìm kiếm.', view: 'settings' });
  }
  if (!/^GTM-[A-Z0-9]{4,12}$/.test(asText(site.gtmId))) {
    warnings.push({ text: 'Chưa gắn Google Tag Manager: sẽ không đo được lượt bấm sang Shopee và chuyển đổi.', view: 'settings' });
  }
  const titleLength = asText(site.title).trim().length;
  if (titleLength < 30 || titleLength > 60 || !filled(site.description)) {
    warnings.push({ text: 'Tiêu đề hoặc mô tả SEO chưa đạt độ dài khuyến nghị.', view: 'settings' });
  }
  const broken = brokenAnchors(content, visible);
  if (broken.length) {
    warnings.push({ text: `Liên kết trỏ tới khối không tồn tại hoặc đang ẩn: ${broken.join(', ')}.`, view: 'sections' });
  }
  const missingAlt = countMissingAlt([site, visible.map((s) => s.data)]);
  if (missingAlt) {
    warnings.push({ text: `${missingAlt} ảnh chưa có mô tả (alt) – nên bổ sung cho SEO và người dùng trình đọc màn hình.`, view: 'sections' });
  }
  const external = externalMediaUrls(content).length;
  if (external) {
    warnings.push({ text: `${external} ảnh/video vẫn lấy từ website demo – nên tải về máy chủ (tab Media).`, view: 'media' });
  }
  return warnings;
}

/** Resolves 'publish', the name of a view to go fix something in, or null (cancelled). */
export function confirmPublish(content) {
  const warnings = publishWarnings(content);
  if (!warnings.length) return Promise.resolve('publish');
  let closeWith = () => {};
  const body = h('div', { class: 'publish-checks' },
    h('p', { text: 'Trang vẫn xuất bản được, nhưng bạn nên xem lại các điểm sau:' }),
    h('ul', {}, warnings.map((w) => h('li', {},
      h('span', { text: w.text }),
      h('button', { type: 'button', class: 'link-btn', onClick: () => closeWith(w.view) }, 'Sửa ngay')))));
  return modal({
    title: 'Kiểm tra trước khi xuất bản',
    body,
    buttons: [{ label: 'Quay lại', value: null }, { label: 'Vẫn xuất bản', value: 'publish', variant: 'primary' }],
    onOpen: (_dialog, close) => { closeWith = close; },
  });
}
