/**
 * Admin schemas for site-wide settings (SEO, brand, theme, GTM, contact) and the shared product
 * catalogue, plus helpers that find / remove product references across sections.
 */
import { asList, asText } from '../shared/html-escape-and-url-sanitizer.mjs';
import { FONT_STACKS, THEME_DEFAULTS } from '../shared/landing-theme-css.mjs';
import { uniqueSlug } from './admin-dom-helpers.mjs';
import { image, link, note, paragraph, text } from './admin-schema-shared-fields.mjs';

const FONT_LABELS = {
  georgia: 'Georgia – có chân, sang trọng',
  times: 'Times New Roman – có chân, cổ điển',
  arial: 'Arial – không chân, dễ đọc',
  system: 'Font hệ thống của thiết bị',
  verdana: 'Verdana – không chân, chữ rộng',
};
const FONT_OPTIONS = Object.keys(FONT_STACKS).map((value) => ({ value, label: FONT_LABELS[value] || value }));
const color = (key, label) => ({ type: 'color', key, label, default: THEME_DEFAULTS[key] });

export const SITE_FIELDS = [
  {
    type: 'group',
    label: 'SEO & chia sẻ mạng xã hội',
    fields: [
      text('title', 'Tiêu đề trang (thẻ title)', { counter: [30, 60] }),
      paragraph('description', 'Mô tả trang (meta description)', { counter: [120, 160] }),
      link('canonicalUrl', 'Địa chỉ chính thức của trang', {
        placeholder: 'https://cosori.com.vn/tet-nhe-viec-bep',
        help: 'Dùng cho thẻ canonical và ảnh khi chia sẻ link lên Facebook, Zalo.',
      }),
      image('ogImage', 'Ảnh khi chia sẻ link (1200×630)'),
      {
        type: 'toggle',
        key: 'indexable',
        label: 'Cho phép Google tìm thấy trang (index)',
        help: 'Tắt trong lúc chạy thử để Google không lập chỉ mục bản chưa hoàn thiện.',
      },
    ],
  },
  {
    type: 'group',
    label: 'Thương hiệu',
    fields: [
      image('logo', 'Logo', { altKey: 'logoAlt', altLabel: 'Tên thương hiệu (alt của logo)' }),
      image('favicon', 'Favicon (ảnh vuông PNG/ICO)'),
    ],
  },
  {
    type: 'group',
    key: 'theme',
    label: 'Màu sắc & font chữ',
    fields: [
      color('primary', 'Màu chính (nút, điểm nhấn)'),
      color('heroBg', 'Nền banner hero'),
      color('heading', 'Màu tiêu đề'),
      color('text', 'Màu chữ nội dung'),
      color('background', 'Nền trang'),
      color('cream', 'Nền kem (dải cam kết)'),
      color('accent', 'Màu nhấn (chữ nghiêng trên hero)'),
      color('videoBg', 'Nền khối video'),
      color('footerBg', 'Nền chân trang'),
      { type: 'select', key: 'headingFont', label: 'Font tiêu đề', options: FONT_OPTIONS },
      { type: 'select', key: 'bodyFont', label: 'Font nội dung', options: FONT_OPTIONS },
    ],
  },
  {
    type: 'group',
    label: 'Đo lường (Google Tag Manager)',
    fields: [
      text('gtmId', 'GTM Container ID', {
        placeholder: 'GTM-XXXXXXX', trim: true, pattern: /^GTM-[A-Z0-9]{4,12}$/,
        patternMessage: 'Mã GTM có dạng GTM-ABC1234 (chữ in hoa và số). Mã sai sẽ không được gắn vào trang.',
      }),
      note('Trang tự đẩy sự kiện vào dataLayer: outbound_click (bấm sang Shopee), hero_cta_click, compare_cta_click, video_play_sec03.'),
    ],
  },
  {
    type: 'group',
    key: 'contact',
    label: 'Nút liên hệ & thông tin hỗ trợ',
    fields: [
      { type: 'toggle', key: 'enabled', label: 'Hiện nút liên hệ nổi ở góc phải', default: true },
      text('buttonLabel', 'Chữ trên nút'),
      text('title', 'Tiêu đề hộp thoại liên hệ'),
      text('phone', 'Số hotline'),
      text('email', 'Email'),
      text('chatLabel', 'Chữ nút nhắn tin'),
      link('chatUrl', 'Link nhắn tin (Facebook, Zalo…)'),
    ],
  },
];

/** Human-readable places that reference a product (for delete warnings). */
export function describeProductUsage(content, id) {
  const places = [];
  for (const section of content.sections) {
    const d = section.data || {};
    if (['featuredIds', 'secondaryIds', 'productIds'].some((key) => asList(d[key]).includes(id))) places.push(`khối #${section.id}`);
    if (d.compare && (d.compare.productA === id || d.compare.productB === id)) places.push('bảng so sánh');
    const recipes = asList(d.recipes).filter((r) => r?.productId === id).length;
    if (recipes) places.push(`${recipes} công thức`);
    const stories = asList(d.stories).filter((s) => asList(s?.productIds).includes(id)).length;
    if (stories) places.push(`${stories} câu chuyện video`);
  }
  return places;
}

export function removeProductReferences(content, id) {
  for (const section of content.sections) {
    const d = section.data || {};
    for (const key of ['featuredIds', 'secondaryIds', 'productIds']) {
      if (Array.isArray(d[key])) d[key] = d[key].filter((x) => x !== id);
    }
    if (d.compare) for (const key of ['productA', 'productB']) if (d.compare[key] === id) d.compare[key] = '';
    asList(d.recipes).forEach((r) => { if (r?.productId === id) r.productId = ''; });
    asList(d.stories).forEach((s) => { if (Array.isArray(s?.productIds)) s.productIds = s.productIds.filter((x) => x !== id); });
  }
}

const productIds = (ctx) => new Set(ctx.store.content.products.map((p) => p.id));

export const PRODUCTS_LIST = {
  type: 'list',
  key: 'products',
  label: 'Danh sách sản phẩm',
  itemName: 'Sản phẩm',
  itemLabel: 'name',
  max: 24,
  addLabel: 'Thêm sản phẩm',
  newItem: (ctx) => ({ id: uniqueSlug('san-pham-moi', productIds(ctx)), name: 'Sản phẩm mới', shortName: '', description: '', url: '', image: '' }),
  prepareCopy: (item, ctx) => ({ ...item, id: uniqueSlug(`${item.id}-ban-sao`, productIds(ctx)), name: `${asText(item.name)} (bản sao)` }),
  deleteWarning: (item, ctx) => {
    const places = describeProductUsage(ctx.store.content, item.id);
    return places.length
      ? `Sản phẩm đang được dùng ở: ${places.join(', ')}. Khi xóa, các vị trí này sẽ bỏ liên kết tới sản phẩm.`
      : 'Sản phẩm chưa được dùng ở đâu trên trang.';
  },
  onRemove: (content, item) => removeProductReferences(content, item.id),
  fields: [
    { type: 'readonly', key: 'id', label: 'Mã sản phẩm (dùng nội bộ)' },
    text('name', 'Tên sản phẩm'),
    text('shortName', 'Tên ngắn (dùng trong bảng so sánh)'),
    paragraph('description', 'Mô tả ngắn'),
    link('url', 'Link trang sản phẩm / sàn TMĐT'),
    image('image', 'Ảnh sản phẩm (nền trong suốt sẽ đẹp nhất)'),
  ],
};
