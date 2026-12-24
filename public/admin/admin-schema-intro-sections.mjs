/** Admin form schemas: header, hero, brand message and video stories sections. */
import {
  buttonsList, eyebrow, image, labelsGroup, link, linkGroup, note, paragraph, text, title, video,
} from './admin-schema-shared-fields.mjs';

export const HEADER_FIELDS = [
  {
    type: 'group',
    key: 'announcement',
    label: 'Thanh thông báo trên cùng',
    fields: [
      { type: 'toggle', key: 'enabled', label: 'Hiện thanh thông báo' },
      text('text', 'Nội dung thông báo'),
      text('linkLabel', 'Chữ liên kết'),
      link('href', 'Liên kết'),
    ],
  },
  {
    type: 'list',
    key: 'nav',
    label: 'Menu điều hướng',
    help: 'Mục trỏ tới khối đang ẩn sẽ tự ẩn khỏi menu.',
    itemName: 'Mục menu',
    max: 7,
    inline: true,
    addLabel: 'Thêm mục menu',
    newItem: { label: 'Mục mới', href: '#' },
    fields: [text('label', 'Tên mục'), link('href', 'Trỏ tới')],
  },
  linkGroup('cta', 'Nút trên thanh menu'),
  note('Logo và màu sắc đổi ở Cài đặt.'),
];

export const HERO_FIELDS = [
  eyebrow(),
  text('titleLine1', 'Tiêu đề – dòng 1'),
  text('titleLine2', 'Tiêu đề – dòng 2 (in nghiêng, màu nhấn)'),
  paragraph('subtitle', 'Câu mô tả ngắn'),
  image('image', 'Ảnh hero', { altKey: 'imageAlt', help: 'Ảnh ngang ≥ 1600px, nên dùng WebP dưới 300KB để trang tải nhanh.' }),
  buttonsList({ max: 3 }),
];

export const MESSAGE_FIELDS = [
  {
    type: 'list',
    key: 'trustItems',
    label: 'Cam kết (dải băng đầu khối)',
    itemName: 'Cam kết',
    itemLabel: 'text',
    max: 4,
    inline: true,
    addLabel: 'Thêm cam kết',
    newItem: { text: 'Cam kết mới' },
    fields: [text('text', 'Nội dung')],
  },
  eyebrow(),
  text('titleLead', 'Tiêu đề – phần đầu'),
  text('titleHighlight', 'Tiêu đề – phần nhấn (có gạch chân vẽ tay)'),
  paragraph('text', 'Đoạn thông điệp', { rows: 4 }),
  {
    type: 'list',
    key: 'values',
    label: 'Lợi ích nổi bật',
    itemName: 'Lợi ích',
    itemLabel: 'title',
    max: 6,
    addLabel: 'Thêm lợi ích',
    newItem: { image: '', imageAlt: '', title: 'Lợi ích mới', text: '' },
    fields: [image('image', 'Ảnh', { altKey: 'imageAlt' }), text('title', 'Tiêu đề'), paragraph('text', 'Mô tả ngắn')],
  },
  linkGroup('cta', 'Nút cuối khối'),
];

export const VIDEO_FIELDS = [
  eyebrow(),
  title(),
  paragraph(),
  video('mainVideo', 'Video chính (tự phát, không tiếng)', { help: 'MP4 (H.264) hoặc WebM, nên dưới 15MB.' }),
  image('mainPoster', 'Ảnh hiển thị trước khi video chạy'),
  text('caption', 'Chú thích dưới video'),
  {
    type: 'list',
    key: 'stories',
    label: 'Câu chuyện (thẻ dưới video)',
    itemName: 'Câu chuyện',
    itemLabel: 'title',
    max: 8,
    addLabel: 'Thêm câu chuyện',
    newItem: { title: 'Câu chuyện mới', quote: '', thumbnail: '', video: '', recipeGroup: '', productIds: [] },
    fields: [
      text('title', 'Tiêu đề'),
      paragraph('quote', 'Lời kể (hiện khi chọn thẻ)'),
      image('thumbnail', 'Ảnh thẻ'),
      video('video', 'Video câu chuyện (mở trong hộp thoại)'),
      { type: 'recipeGroup', key: 'recipeGroup', label: 'Liên kết tới nhóm món', emptyLabel: '— Không liên kết —' },
      { type: 'products', key: 'productIds', label: 'Sản phẩm xuất hiện trong video' },
    ],
  },
  labelsGroup('Nhãn liên kết & hộp thoại', [
    text('recipeLinkLabel', 'Chữ "Xem công thức"'),
    text('productLinkLabel', 'Chữ "Xem sản phẩm"'),
    text('dialogEyebrow', 'Dòng nhỏ trong hộp thoại video'),
    text('productsDialogTitle', 'Tiêu đề hộp thoại sản phẩm'),
  ]),
];
