// Nội dung gốc, chuyển nguyên từ trang demo. Chỉ dùng ở lần chạy đầu tiên (khi chưa có data/).
const P = s => 'https://cosori.com.vn/san-pham/' + s + '/';
const SHOPEE = 'https://shopee.vn/cosori.vietnam?utm_source=cosori.com.vn&utm_medium=referral&utm_campaign=tet_nhe_viec_bep_2027&utm_content=';
module.exports = {
  site: {
    title: 'Tết nhẹ việc bếp | COSORI Việt Nam', description: '', ogImage: 'assets/hero.webp', favicon: '', noindex: true,
    ga4: '', gtm: '', pixel: '',
    utmOn: false, utmSource: 'landing_tet', utmMedium: 'referral', utmCampaign: 'tet_nhe_viec_bep_2027'
  },
  theme: {
    primary: '#cb2602', heading: '#9e210e', accent: '#ffd59e', orange: '#ef5422', cream: '#f9e8cf', bg: '#fffbf5', text: '#36202b', dark: '#2c1c28',
    headingFont: 'Georgia', bodyFont: 'Arial', radius: 44, baseSize: 16
  },
  notice: { on: false, text: 'Ưu đãi Tết chính hãng COSORI', label: 'Xem ưu đãi', href: '#uu-dai' },
  header: {
    logo: 'assets/logo.png', logoAlt: 'COSORI', logoW: 122, ctaLabel: 'Xem ưu đãi', ctaHref: '#uu-dai',
    menu: [
      { id: 'm1', label: 'Thông điệp', href: '#thong-diep' }, { id: 'm2', label: 'Video', href: '#video' },
      { id: 'm3', label: '9 món ngon', href: '#cong-thuc' }, { id: 'm4', label: 'Chọn trợ thủ', href: '#chon-tro-thu' }]
  },
  sections: [
    {
      id: 'hero', type: 'hero', name: 'Banner đầu trang', anchor: '', hidden: false, style: {},
      image: 'assets/hero.webp', imageAlt: 'Mâm cỗ Tết bên hai nồi chiên COSORI',
      kicker: '✦　 COSORI VIỆT NAM　 /　 TẾT 2027', title: 'Tết nhẹ', titleAccent: 'việc bếp',
      text: 'Vào bếp thảnh thơi cùng trợ thủ COSORI',
      buttons: [
        { id: 'b1', label: 'Khám phá công thức', href: '#cong-thuc', kind: 'solid' },
        { id: 'b2', label: 'Chọn trợ thủ nhà bếp', href: '#chon-tro-thu', kind: 'line' }]
    },
    {
      id: 'intro', type: 'intro', name: 'Thông điệp', anchor: 'thong-diep', hidden: false, style: {},
      trust: [{ id: 't1', text: 'Bảo hành chính hãng 2 năm' }, { id: 't2', text: 'Hỗ trợ vận chuyển bảo hành 2 chiều' }, { id: 't3', text: 'Tư vấn giao hàng dịp Tết' }],
      kicker: '✽　 TẾT NHẸ VIỆC BẾP　 ✽', title: 'Trọn vẹn', titleAccent: 'phút sum vầy',
      text: 'Một mùa Tết thảnh thơi bắt đầu từ những trợ thủ phù hợp trong gian bếp. Từ lúc chuẩn bị đón Tết, nấu mâm cỗ sum vầy đến biến tấu món ngon sau Tết, COSORI giúp cả nhà dễ dàng san sẻ việc bếp và có thêm thời gian bên nhau.',
      cards: [
        { id: 'c1', image: 'assets/cook.jpg', imageAlt: 'Chuẩn bị bữa cơm', title: 'Nấu nhanh rảnh tay', text: 'Bớt thời gian canh bếp khi chuẩn bị nhiều món.' },
        { id: 'c2', image: 'assets/d3.webp', imageAlt: 'Gà nướng', title: 'Đậm vị ít dầu', text: 'Giòn vàng bên ngoài, giữ vị ngọt bên trong.' },
        { id: 'c3', image: 'assets/family.webp', imageAlt: 'Cùng chia sẻ món ngon', title: 'Cả nhà cùng vui', text: 'Người làm bánh, người bày mâm, cùng nhau đón Tết.' }],
      ctaLabel: 'Cùng COSORI vào bếp', ctaHref: '#video'
    },
    {
      id: 'video', type: 'video', name: 'Video', anchor: 'video', hidden: false, style: {},
      kicker: 'GÓC NHÌN TỪ NHỮNG CĂN BẾP THẬT', title: 'Cùng COSORI vào bếp',
      text: 'Tết năm nay, nhiều gia đình chọn cách vào bếp nhẹ nhàng hơn. Cùng khám phá cách họ chuẩn bị mâm cơm sum vầy, làm món đãi khách và chăm lo cho bố mẹ.',
      video: 'assets/story.mp4', poster: 'assets/hero.webp', caption: 'Video và câu chuyện minh họa', dialogKicker: 'VIDEO MINH HỌA',
      stories: [
        { id: 's1', name: 'Quà cho bố mẹ', quote: 'Một món quà để bố mẹ bớt tất bật bên bếp và có thêm thời gian ngồi cùng con cháu.', group: '', products: ['turbo', 'dual'], image: 'assets/gift.webp', video: 'assets/v0.mp4' },
        { id: 's2', name: 'Bánh mứt tại nhà', quote: 'Từ căn bếp nhỏ, cả nhà cùng làm bánh quy và sấy trái cây để đãi khách đầu năm.', group: 'g2', products: ['turbo'], image: 'assets/d2.webp', video: 'assets/v1.mp4' },
        { id: 's3', name: 'Mâm cơm đãi khách', quote: 'Khi nồi lo phần nướng sườn, cả nhà có thể cùng chuẩn bị rau và bày bàn.', group: 'g1', products: ['dual'], image: 'assets/d5.webp', video: 'assets/v2.mp4' },
        { id: 's4', name: 'Lần đầu phụ bếp', quote: 'Người mới vào bếp cũng có thể góp một đĩa xôi gấc đỏ tươi cho mâm cỗ.', group: 'g1', products: ['rice', 'dual'], image: 'assets/cook.jpg', video: 'assets/v3.mp4' },
        { id: 's5', name: 'Làm mới món Tết', quote: 'Bánh chưng và giò chả còn lại sau bữa cỗ trở thành món giòn nóng cho bữa sáng.', group: 'g3', products: ['turbo', 'dual'], image: 'assets/d7.webp', video: 'assets/v4.mp4' }]
    },
    {
      id: 'recipes', type: 'recipes', name: 'Công thức', anchor: 'cong-thuc', hidden: false, style: {},
      kicker: 'SỔ TAY COSORI', title: 'Cẩm nang 9 món ngon', text: '', allLabel: 'Tất cả', moreLabel: 'Xem công thức', dialogKicker: 'BÀI VIẾT MINH HỌA'
    },
    {
      id: 'products', type: 'products', name: 'Chọn trợ thủ', anchor: 'chon-tro-thu', hidden: false, style: {},
      kicker: 'GỢI Ý THEO NHU CẦU', title: 'Chọn trợ thủ nhà bếp', text: 'Chọn theo món bạn hay nấu và khẩu phần của gia đình.',
      moreLabel: 'Xem sản phẩm', compareLabel: 'So sánh hai nồi chiên', compareTitle: 'Chọn nồi theo món bạn hay nấu', compareA: 'dual', compareB: 'turbo',
      compare: [
        { id: 'r1', label: 'Dung tích', a: '6,4 lít', b: '6 lít' }, { id: 'r2', label: 'Phù hợp', a: 'Gà, thịt quay, sườn', b: 'Bánh, món sấy, chiên giòn' },
        { id: 'r3', label: 'Điểm nổi bật', a: 'Hai thanh nhiệt, VeSync', b: 'Quạt DC 5 tốc độ' }]
    },
    {
      id: 'promo', type: 'promo', name: 'Ưu đãi', anchor: 'uu-dai', hidden: false, style: {},
      kicker: 'SHOPEE MALL　 /　 BẢN MINH HỌA', title: 'Ưu đãi Tết chính hãng COSORI',
      buttons: [
        { id: 'b1', label: 'Mua ngay trên Shopee', href: SHOPEE + 'promo', kind: 'solid' },
        { id: 'b2', label: 'Xem chính sách bảo hành', href: 'https://cosori.com.vn/chinh-sach-bao-hanh/', kind: 'line' }],
      text: 'Bảo hành chính hãng 2 năm\nHỗ trợ vận chuyển bảo hành 2 chiều qua J&T và Nhất Tín',
      gifts: [
        { id: 'g1', art: 'scale', image: '', title: 'Cân thông minh Etekcity', text: 'Khi mua Dual Blaze hoặc TurboBlaze*' },
        { id: 'g2', art: 'apron', image: '', title: 'Tạp dề COSORI', text: 'Khi đánh giá sản phẩm*' }],
      note: '* Minh họa chương trình mua hàng và đánh giá từ 01/12/2026. Quà Tết 2027 chưa được xác nhận. Xem điều kiện hiện hành trên Shopee.'
    }],
  products: [
    { id: 'dual', name: 'Dual Blaze 6.4L', desc: 'Gia nhiệt kép 360 ThermoIQ™ và kết nối VeSync giúp bạn bớt lật trở khi nướng gà, sườn cho cả nhà.', image: 'assets/p0.jpg', href: P('noi-chien-khong-dau-6-4-lit-cosori-dual-blaze-6-4l-p585s'), buyHref: '', wide: false },
    { id: 'turbo', name: 'TurboBlaze 6L', desc: '9 chức năng, quạt DC 5 tốc độ, dải nhiệt 30–230°C cho món chiên, bánh và trái cây sấy.', image: 'assets/p1.webp', href: P('noi-chien-khong-dau-6-lit-cosori-turboblaze-6l-dc601'), buyHref: '', wide: false },
    { id: 'rice', name: 'Rice Cooker R501', desc: 'Nồi cơm 5 lít với 17 chức năng và Fuzzy Logic cho mâm xôi, cơm và các món hầm.', image: 'assets/p2.webp', href: P('noi-com-dien-da-nang-5-lit-cosori-r501'), buyHref: '', wide: true }],
  recipeGroups: [{ id: 'g1', name: 'Món mặn đãi tiệc' }, { id: 'g2', name: 'Ăn vặt & làm bánh' }, { id: 'g3', name: 'Nấu nhanh & biến tấu' }],
  recipes: [
    ['d3', 'Gà nướng mật ong', 'dual', 'g1', 60, 'Vừa', 'Thấm khô da gà trước khi ướp. Phết mật ong ở cuối quá trình nướng để lớp da lên màu đẹp.'],
    ['d1', 'Bánh quy bơ', 'turbo', 'g2', 35, 'Dễ', 'Đánh bơ với đường, trộn bột và tạo hình. Chừa khoảng cách để bánh có chỗ nở.'],
    ['d7', 'Bánh chưng chiên giòn', 'turbo', 'g3', 18, 'Dễ', 'Dùng lạt cắt bánh thành lát đều. Xếp thoáng và chiên hai lần nhiệt để vỏ giòn mà nhân còn mềm.'],
    ['d4', 'Heo quay da giòn', 'dual', 'g1', 75, 'Vừa', 'Lau thật khô mặt da. Khi ướp, giữ gia vị ở phần thịt để da dễ giòn.'],
    ['d0', 'Khô gà lá chanh', 'turbo', 'g2', 50, 'Dễ', 'Xé thịt gà đã luộc theo thớ, trộn với lá chanh và gia vị. Dàn mỏng từng mẻ để sợi gà khô đều.'],
    ['d6', 'Xôi gấc ngày Tết', 'rice', 'g1', 50, 'Dễ', 'Trộn nếp đã ngâm với thịt gấc. Đảo nhẹ cho màu đỏ phủ đều từng hạt trước khi nấu.'],
    ['d5', 'Sườn nướng mật ong', 'dual', 'g1', 45, 'Vừa', 'Chia sườn thành miếng đều nhau. Để riêng một phần sốt sạch dùng quét mặt sườn cuối mẻ.'],
    ['d2', 'Trái cây sấy', 'turbo', 'g2', 180, 'Dễ', 'Thái trái cây thành lát đều nhau. Xếp một lớp để các lát khô đều và giữ màu đẹp.'],
    ['d8', 'Giò chả chiên vàng', 'dual', 'g3', 12, 'Dễ', 'Cắt giò thành lát vừa ăn, xếp một lớp trong giỏ. Dùng kèm dưa góp để cân bằng vị.']
  ].map(([id, name, product, group, time, level, tip]) => ({ id, name, image: `assets/${id}.webp`, product, group, time, level, tip, ingredients: '', steps: '' })),
  footer: {
    logo: 'assets/logo.png', aboutLabel: 'Về chúng tôi', aboutHref: 'https://cosori.com.vn/gioi-thieu/',
    address: 'Tầng 7, Tòa nhà UOA, 6 Tân Trào, Phường Tân Mỹ, TP. Hồ Chí Minh', productsTitle: 'Sản phẩm', supportTitle: 'Hỗ trợ',
    socials: [
      { id: 'fb', label: 'Facebook', href: 'https://www.facebook.com/cosori.vietnam/' }, { id: 'ig', label: 'Instagram', href: 'https://www.instagram.com/cosori.vietnam/' },
      { id: 'tt', label: 'TikTok', href: 'https://www.tiktok.com/@cosori.vietnam' }, { id: 'sp', label: 'Shopee', href: SHOPEE + 'footer' }],
    qr: 'assets/qr.jpg', copyright: '© 2026 COSORI · Công ty TNHH Thiết bị Thông minh O-Tech Việt Nam là nhà phân phối chính hãng'
  },
  contact: { on: true, label: 'Liên hệ', title: 'Liên hệ COSORI Việt Nam', phone: '1900 633 353', email: 'cosorivietnamofficial@gmail.com', chatLabel: 'Nhắn qua Facebook', chatHref: 'https://www.facebook.com/cosori.vietnam/' },
  sticky: { on: false, label: 'Mua ngay trên Shopee', href: SHOPEE + 'sticky_mobile' },
  styles: {}
};
