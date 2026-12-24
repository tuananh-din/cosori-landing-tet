/**
 * Structural rules for landing content. They keep the renderer's assumptions true (unique slug ids,
 * known section types, objects where objects are expected). Shared by the server (before saving) and
 * the admin (before a JSON import). Field values are not checked: the renderer escapes everything.
 */
import { asText, isSlug } from './html-escape-and-url-sanitizer.mjs';
import { SECTION_TYPE_IDS } from './landing-page-renderer.mjs';

const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const isId = (value) => typeof value === 'string' && isSlug(value);

function findProductProblem(products) {
  const ids = new Set();
  for (const [i, product] of products.entries()) {
    if (!isObject(product) || !isId(product.id)) return `sản phẩm #${i + 1} có id không hợp lệ.`;
    if (ids.has(product.id)) return `trùng id sản phẩm "${product.id}".`;
    ids.add(product.id);
  }
  return '';
}

function findSectionProblem(sections) {
  const ids = new Set();
  const builtInTypes = new Set();
  for (const [i, section] of sections.entries()) {
    if (!isObject(section)) return `khối #${i + 1} không hợp lệ.`;
    const { id, type } = section;
    if (!isId(id)) return `khối #${i + 1} có id "${asText(id)}" không hợp lệ (chỉ dùng a-z, 0-9 và dấu -).`;
    if (ids.has(id)) return `trùng id khối "${id}".`;
    if (id === 'top') return 'id "top" được dành riêng cho đầu trang.';
    if (!SECTION_TYPE_IDS.includes(type)) return `khối "${id}" có loại "${asText(type)}" không được hỗ trợ.`;
    if (typeof section.enabled !== 'boolean') return `khối "${id}" thiếu trạng thái ẩn/hiện.`;
    if (!isObject(section.data)) return `khối "${id}" thiếu dữ liệu.`;
    // Built-in sections drive page-level behaviour (menu, filters, dialogs) so only one of each.
    if (type !== 'block' && builtInTypes.has(type)) return `chỉ được có một khối loại "${type}".`;
    ids.add(id);
    builtInTypes.add(type);
  }
  return '';
}

/** The first structural problem as a Vietnamese message, or '' when the content is valid. */
export function findContentProblem(content) {
  if (!isObject(content)) return 'dữ liệu phải là một object JSON.';
  if (!isObject(content.site)) return 'thiếu phần cài đặt chung "site".';
  if (!Array.isArray(content.products)) return 'thiếu danh sách sản phẩm "products".';
  if (!Array.isArray(content.sections) || content.sections.length === 0) return 'thiếu danh sách khối "sections".';
  return findProductProblem(content.products) || findSectionProblem(content.sections);
}
