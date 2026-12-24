/** Admin form schemas: recipes, product chooser, promo, footer and the free-form block. */
import { asList } from '../shared/html-escape-and-url-sanitizer.mjs';
import { GIFT_ICON_OPTIONS } from '../shared/landing-gift-icons.mjs';
import { uniqueSlug } from './admin-dom-helpers.mjs';
import {
  buttonsList, eyebrow, image, labelsGroup, link, note, paragraph, text, title,
} from './admin-schema-shared-fields.mjs';

const recipesData = (ctx) => ctx.store.content.sections.find((s) => s.type === 'recipes')?.data || {};
const groupIds = (ctx) => new Set(asList(recipesData(ctx).groups).map((g) => g?.id));

export const RECIPES_FIELDS = [
  eyebrow(),
  title(),
  {
    type: 'list',
    key: 'groups',
    label: 'Nhóm món (tab lọc)',
    itemName: 'Nhóm',
    max: 6,
    inline: true,
    addLabel: 'Thêm nhóm',
    newItem: (ctx) => ({ id: uniqueSlug('nhom-moi', groupIds(ctx)), label: 'Nhóm mới' }),
    deleteWarning: (item, ctx) => {
      const count = asList(recipesData(ctx).recipes).filter((r) => r?.group === item?.id).length;
      return count ? `${count} món đang thuộc nhóm này. Sau khi xóa, các món đó chỉ hiện ở tab "Tất cả".` : '';
    },
    fields: [text('label', 'Tên nhóm')],
  },
  {
    type: 'list',
    key: 'recipes',
    label: 'Danh sách món',
    itemName: 'Món',
    itemLabel: 'name',
    max: 30,
    addLabel: 'Thêm món',
    newItem: { name: 'Món mới', image: '', minutes: 30, level: 'Dễ', group: '', productId: '', tip: '' },
    fields: [
      text('name', 'Tên món'),
      image('image', 'Ảnh món'),
      { type: 'number', key: 'minutes', label: 'Thời gian (phút)', min: 1, max: 1440 },
      text('level', 'Độ khó', { placeholder: 'Dễ, Vừa, Khó…' }),
      { type: 'recipeGroup', key: 'group', label: 'Nhóm món' },
      { type: 'product', key: 'productId', label: 'Thiết bị gợi ý' },
      paragraph('tip', 'Mẹo / cách làm (hiện trong hộp thoại)', { rows: 4 }),
    ],
  },
  labelsGroup('Nhãn bộ lọc & thẻ món', [
    text('allGroupsLabel', 'Tab "Tất cả"'),
    text('allDevicesLabel', 'Lựa chọn "Tất cả thiết bị"'),
    text('countSuffix', 'Đơn vị đếm (ví dụ: món)'),
    text('cardCta', 'Chữ trên thẻ món'),
    text('emptyText', 'Thông báo khi không có món phù hợp'),
    text('resetLabel', 'Nút xem lại tất cả món'),
  ]),
  labelsGroup('Hộp thoại công thức', [
    text('dialogEyebrow', 'Dòng nhỏ đầu hộp thoại'),
    text('dialogProductPrefix', 'Chữ trước tên sản phẩm gợi ý'),
    text('dialogProductCta', 'Nút xem sản phẩm'),
    text('dialogBackLabel', 'Nút quay lại'),
  ]),
];

export const PRODUCTS_SECTION_FIELDS = [
  eyebrow(),
  title(),
  paragraph(),
  note('Tên, ảnh, mô tả và link của từng sản phẩm sửa ở tab Sản phẩm (dùng chung cho cả trang).'),
  { type: 'products', key: 'featuredIds', label: 'Sản phẩm nổi bật (thẻ lớn)' },
  { type: 'products', key: 'secondaryIds', label: 'Sản phẩm phụ (thẻ ngang bên dưới)' },
  text('cardCta', 'Chữ liên kết trên thẻ sản phẩm'),
  {
    type: 'group',
    key: 'compare',
    label: 'Bảng so sánh (mở trong hộp thoại)',
    fields: [
      { type: 'toggle', key: 'enabled', label: 'Hiện nút so sánh', default: true },
      text('buttonLabel', 'Chữ trên nút'),
      text('title', 'Tiêu đề bảng'),
      { type: 'product', key: 'productA', label: 'Sản phẩm cột A' },
      { type: 'product', key: 'productB', label: 'Sản phẩm cột B' },
      text('criterionLabel', 'Tiêu đề cột tiêu chí'),
      {
        type: 'list',
        key: 'rows',
        label: 'Các dòng so sánh',
        itemName: 'Dòng',
        itemLabel: 'criterion',
        max: 12,
        addLabel: 'Thêm dòng',
        newItem: { criterion: 'Tiêu chí mới', a: '', b: '' },
        fields: [text('criterion', 'Tiêu chí'), text('a', 'Giá trị cột A'), text('b', 'Giá trị cột B')],
      },
      text('linkPrefix', 'Chữ đứng trước tên sản phẩm ở liên kết cuối bảng', { placeholder: 'Xem' }),
    ],
  },
];

export const PROMO_FIELDS = [
  eyebrow(),
  title(),
  buttonsList({ max: 3 }),
  paragraph('text', 'Cam kết / mô tả (mỗi dòng một ý)'),
  {
    type: 'list',
    key: 'gifts',
    label: 'Quà tặng',
    itemName: 'Quà',
    itemLabel: 'title',
    max: 4,
    addLabel: 'Thêm quà',
    newItem: { title: 'Quà tặng mới', condition: '', icon: 'gift', image: '' },
    fields: [
      text('title', 'Tên quà'),
      text('condition', 'Điều kiện nhận'),
      { type: 'select', key: 'icon', label: 'Icon minh họa', options: GIFT_ICON_OPTIONS },
      image('image', 'Ảnh quà (nếu có, sẽ thay cho icon)'),
    ],
  },
  paragraph('note', 'Ghi chú nhỏ cuối khối'),
];

export const FOOTER_FIELDS = [
  text('aboutLabel', 'Chữ liên kết giới thiệu'),
  link('aboutUrl', 'Liên kết giới thiệu'),
  paragraph('address', 'Địa chỉ'),
  text('productsTitle', 'Tiêu đề cột sản phẩm'),
  { type: 'products', key: 'productIds', label: 'Sản phẩm ở chân trang' },
  {
    type: 'list',
    key: 'socials',
    label: 'Mạng xã hội & sàn TMĐT',
    itemName: 'Liên kết',
    max: 8,
    inline: true,
    addLabel: 'Thêm liên kết',
    newItem: { label: 'Kênh mới', href: 'https://' },
    fields: [text('label', 'Tên'), link('href', 'Liên kết')],
  },
  text('supportTitle', 'Tiêu đề cột hỗ trợ'),
  note('Số hotline và email lấy từ Cài đặt › Nút liên hệ & thông tin hỗ trợ.'),
  image('qrImage', 'Mã QR (Zalo…)', { altKey: 'qrAlt' }),
  text('copyright', 'Dòng bản quyền'),
];

export const BLOCK_FIELDS = [
  {
    type: 'select',
    key: 'layout',
    label: 'Bố cục',
    options: [
      { value: 'image-right', label: 'Chữ bên trái – ảnh bên phải' },
      { value: 'image-left', label: 'Ảnh bên trái – chữ bên phải' },
      { value: 'image-top', label: 'Ảnh phía trên – chữ bên dưới' },
      { value: 'text-only', label: 'Chỉ có chữ' },
    ],
  },
  {
    type: 'select',
    key: 'background',
    label: 'Màu nền',
    options: [
      { value: 'light', label: 'Sáng' },
      { value: 'cream', label: 'Kem' },
      { value: 'brand', label: 'Màu thương hiệu' },
      { value: 'dark', label: 'Tối' },
    ],
  },
  eyebrow(),
  title(),
  paragraph('text', 'Nội dung', { rows: 5 }),
  image('image', 'Ảnh minh họa', { altKey: 'imageAlt' }),
  buttonsList({ max: 3 }),
];

export const newBlockData = () => ({
  layout: 'image-right',
  background: 'cream',
  eyebrow: 'KHỐI MỚI',
  title: 'Tiêu đề khối nội dung',
  text: 'Viết nội dung cho khối này…',
  image: '',
  imageAlt: '',
  buttons: [{ label: 'Xem ưu đãi', href: '#uu-dai', style: 'solid', trackingId: '' }],
});
