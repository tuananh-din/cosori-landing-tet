/** Field-definition builders shared by the section / site schemas. */

export const STYLE_OPTIONS = [
  { value: 'solid', label: 'Nút đặc (nổi bật)' },
  { value: 'line', label: 'Nút viền (phụ)' },
];

export const text = (key, label, extra = {}) => ({ type: 'text', key, label, ...extra });
export const link = (key, label, extra = {}) => ({ type: 'url', key, label, ...extra });
export const paragraph = (key = 'text', label = 'Đoạn mô tả', extra = {}) => ({ type: 'textarea', key, label, rows: 3, ...extra });
export const image = (key, label, extra = {}) => ({ type: 'media', key, label, accept: 'image', ...extra });
export const video = (key, label, extra = {}) => ({ type: 'media', key, label, accept: 'video', ...extra });
export const eyebrow = (label = 'Dòng chữ nhỏ trên tiêu đề') => text('eyebrow', label);
export const title = (label = 'Tiêu đề') => text('title', label);
export const note = (content) => ({ type: 'note', text: content });

/** { label, href } object edited as a small group (menu CTA, message CTA…). */
export const linkGroup = (key, label) => ({
  type: 'group', key, label, fields: [text('label', 'Chữ hiển thị'), link('href', 'Liên kết')],
});

/** Collapsed group for small UI labels (filters, dialogs…) that rarely change. */
export const labelsGroup = (label, fields) => ({ type: 'group', label, collapsed: true, fields });

export function buttonsList({ max = 3, label = 'Nút kêu gọi hành động (CTA)' } = {}) {
  return {
    type: 'list',
    key: 'buttons',
    label,
    itemName: 'Nút',
    itemLabel: 'label',
    max,
    addLabel: 'Thêm nút',
    newItem: { label: 'Nút mới', href: '#', style: 'solid', trackingId: '' },
    fields: [
      text('label', 'Chữ trên nút'),
      link('href', 'Liên kết'),
      { type: 'select', key: 'style', label: 'Kiểu nút', options: STYLE_OPTIONS },
      text('trackingId', 'Mã vị trí đo lường (tuỳ chọn)', {
        help: 'Gửi kèm sự kiện outbound_click (placement) khi khách bấm sang Shopee. Ví dụ: hero, buy, footer.',
      }),
    ],
  };
}
