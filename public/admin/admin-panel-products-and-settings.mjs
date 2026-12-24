/**
 * "Sản phẩm" panel (shared product catalogue) and "Cài đặt" panel (SEO with a live Google
 * result preview, brand colours & fonts, GTM, contact button, JSON backup / import).
 */
import { findContentProblem } from '../shared/landing-content-rules.mjs';
import { asText } from '../shared/html-escape-and-url-sanitizer.mjs';
import { THEME_DEFAULTS } from '../shared/landing-theme-css.mjs';
import { confirmDialog, downloadJson, h, panelHeader, toast } from './admin-dom-helpers.mjs';
import { icon } from './admin-icons.mjs';
import { renderField, renderFields } from './admin-form-registry.mjs';
import { PRODUCTS_LIST, SITE_FIELDS } from './admin-schema-site-and-products.mjs';

export function renderProductsView(ctx) {
  return h('div', { class: 'panel-view' },
    panelHeader('Sản phẩm', 'Sửa một lần, cập nhật ở mọi nơi: khối Chọn trợ thủ, bảng so sánh, công thức, video và chân trang.'),
    renderField(PRODUCTS_LIST, '', ctx));
}

function serpPreview(ctx) {
  const url = h('div', { class: 'serp-url' });
  const title = h('div', { class: 'serp-title' });
  const desc = h('div', { class: 'serp-desc' });
  const clip = (value, max) => (value.length > max ? `${value.slice(0, max - 1).trimEnd()}…` : value);
  const paint = () => {
    const site = ctx.store.content.site || {};
    url.textContent = asText(site.canonicalUrl) || 'https://ten-mien-cua-ban.vn';
    title.textContent = clip(asText(site.title) || 'Chưa có tiêu đề trang', 60);
    desc.textContent = clip(asText(site.description) || 'Chưa có mô tả – Google sẽ tự lấy một đoạn chữ trong trang.', 160);
  };
  paint();
  const element = h('div', { class: 'serp', role: 'img', 'aria-label': 'Xem trước kết quả tìm kiếm Google' },
    h('p', { class: 'serp-label', text: 'Xem trước trên Google' }), url, title, desc);
  return { element, paint };
}

function themeResetButton(ctx) {
  return h('button', {
    type: 'button',
    class: 'btn btn-small btn-quiet',
    onClick: async () => {
      const ok = await confirmDialog({
        title: 'Khôi phục màu & font mặc định?',
        message: 'Màu sắc và font chữ sẽ trở về bộ nhận diện COSORI ban đầu. Bạn có thể hoàn tác.',
        confirmLabel: 'Khôi phục',
      });
      if (ok) ctx.store.mutate((content) => { content.site.theme = { ...THEME_DEFAULTS }; }, { path: 'site.theme' });
    },
  }, icon('refresh'), 'Khôi phục màu & font mặc định');
}

function backupTools(ctx) {
  const fileInput = h('input', { type: 'file', accept: 'application/json,.json', hidden: true });
  fileInput.addEventListener('change', async () => {
    const file = fileInput.files?.[0];
    fileInput.value = '';
    if (!file) return;
    try {
      const data = JSON.parse(await file.text());
      const problem = findContentProblem(data);
      if (problem) throw new Error(`File này không dùng được: ${problem}`);
      const ok = await confirmDialog({
        title: 'Nhập nội dung từ file?',
        message: `Toàn bộ bản nháp sẽ được thay bằng nội dung trong "${file.name}". Bạn có thể hoàn tác nếu cần.`,
        confirmLabel: 'Nhập nội dung',
      });
      if (!ok) return;
      ctx.store.importContent(data);
      toast('Đã nhập vào bản nháp. Kiểm tra xem trước rồi bấm Xuất bản.', 'success', { timeout: 6000 });
    } catch (err) {
      toast(err instanceof SyntaxError ? 'File JSON bị lỗi, không đọc được.' : err.message, 'error');
    }
  });
  const today = new Date().toISOString().slice(0, 10);
  return h('details', { class: 'field-group' },
    h('summary', { text: 'Sao lưu & khôi phục nội dung' }),
    h('div', { class: 'field-group-body' },
      h('p', { class: 'field-help', text: 'Tải toàn bộ nội dung bản nháp về máy (file JSON) để lưu trữ, hoặc nhập lại từ một file đã sao lưu.' }),
      h('div', { class: 'button-row' },
        h('button', { type: 'button', class: 'btn btn-small', onClick: () => downloadJson(`cosori-landing-${today}.json`, ctx.store.content) }, icon('download'), 'Tải file sao lưu'),
        h('button', { type: 'button', class: 'btn btn-small', onClick: () => fileInput.click() }, icon('upload'), 'Nhập từ file'),
        fileInput)));
}

export function renderSettingsView(ctx) {
  const serp = serpPreview(ctx);
  const fields = SITE_FIELDS.map((group) => (group.key === 'theme'
    ? { ...group, fields: [...group.fields, { type: 'custom', render: () => themeResetButton(ctx) }] }
    : group));
  const view = h('div', { class: 'panel-view' },
    panelHeader('Cài đặt chung', 'SEO, nhận diện thương hiệu, đo lường và thông tin liên hệ dùng cho toàn trang.'),
    serp.element,
    h('div', { class: 'fields' }, renderFields(fields, 'site', ctx), backupTools(ctx)));
  view.addEventListener('input', serp.paint);
  return view;
}
