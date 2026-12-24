/** Registry of section types for the admin: label, icon, form schema and behaviour flags. */
import { asText } from '../shared/html-escape-and-url-sanitizer.mjs';
import { HEADER_FIELDS, HERO_FIELDS, MESSAGE_FIELDS, VIDEO_FIELDS } from './admin-schema-intro-sections.mjs';
import {
  BLOCK_FIELDS, FOOTER_FIELDS, newBlockData, PRODUCTS_SECTION_FIELDS, PROMO_FIELDS, RECIPES_FIELDS,
} from './admin-schema-catalog-sections.mjs';

/**
 * pinned: header/footer keep their place (not draggable). anchor: the section renders an id
 * that links (#id) can target. custom: marketer-made block that can be added/duplicated/deleted.
 */
export const SECTION_TYPES = {
  header: { label: 'Đầu trang & menu', icon: 'pin', fields: HEADER_FIELDS, pinned: 'top' },
  hero: { label: 'Banner chính (hero)', icon: 'image', fields: HERO_FIELDS },
  message: { label: 'Thông điệp & cam kết', icon: 'edit', fields: MESSAGE_FIELDS, anchor: true },
  video: { label: 'Video & câu chuyện', icon: 'video', fields: VIDEO_FIELDS, anchor: true },
  recipes: { label: 'Cẩm nang công thức', icon: 'layers', fields: RECIPES_FIELDS, anchor: true },
  products: { label: 'Chọn trợ thủ (sản phẩm)', icon: 'box', fields: PRODUCTS_SECTION_FIELDS, anchor: true },
  promo: { label: 'Ưu đãi & quà tặng', icon: 'gift', fields: PROMO_FIELDS, anchor: true },
  footer: { label: 'Chân trang', icon: 'pin', fields: FOOTER_FIELDS, pinned: 'bottom' },
  block: { label: 'Khối nội dung tự do', icon: 'plus', fields: BLOCK_FIELDS, anchor: true, custom: true, newData: newBlockData },
};

/** Best human title for a section: its heading, else the type label. */
export function sectionTitle(section) {
  const d = section?.data || {};
  const candidates = [
    [d.title],
    [d.titleLine1, d.titleLine2],
    [d.titleLead, d.titleHighlight],
  ];
  return candidates.map((parts) => parts.map(asText).join(' ').trim()).find(Boolean) || SECTION_TYPES[section?.type]?.label || 'Khối';
}
