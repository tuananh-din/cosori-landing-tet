// Biến nội dung (JSON) thành HTML. Dùng chung cho server, bản xuất tĩnh và khung xem trước trong admin.
(function (root, make) { typeof module === 'object' ? module.exports = make() : root.Render = make(); })(this, function () {
  const esc = v => String(v ?? '').replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
  const safeUrl = u => { u = String(u ?? '').trim(); return /^(https?:\/\/|mailto:|tel:|#|\/(?!\/)|assets\/|uploads\/)/i.test(u) ? u : ''; };
  const color = v => /^#[0-9a-f]{3,8}$/i.test(v || '') ? v : '';
  const num = (v, lo, hi) => v === '' || v == null || isNaN(+v) ? null : Math.min(hi, Math.max(lo, +v));
  const list = a => Array.isArray(a) ? a.filter(x => x && typeof x === 'object') : [];

  const FONTS = {
    'Georgia': "Georgia,'Times New Roman',serif", 'Arial': 'Arial,sans-serif',
    'Be Vietnam Pro': "'Be Vietnam Pro',Arial,sans-serif", 'Playfair Display': "'Playfair Display',Georgia,serif",
    'Lora': "'Lora',Georgia,serif", 'Montserrat': "'Montserrat',Arial,sans-serif", 'Nunito': "'Nunito',Arial,sans-serif"
  };
  const WEB = ['Be Vietnam Pro', 'Playfair Display', 'Lora', 'Montserrat', 'Nunito'];

  const ART = {
    scale: '<svg viewBox="0 0 150 130" aria-hidden="true"><g transform="rotate(-9 75 65)"><rect x="21" y="10" width="108" height="110" rx="16" fill="#d5c9bf"/><rect x="21" y="6" width="108" height="110" rx="16" fill="#fff"/><g fill="#dedfdc"><rect x="31" y="18" width="21" height="35" rx="9"/><rect x="98" y="18" width="21" height="35" rx="9"/><rect x="31" y="69" width="21" height="35" rx="9"/><rect x="98" y="69" width="21" height="35" rx="9"/></g><rect x="58" y="17" width="34" height="14" rx="3" fill="#312c29"/><text x="75" y="64" text-anchor="middle" font-size="9">Etekcity</text></g></svg>',
    apron: '<svg viewBox="0 0 150 130" aria-hidden="true"><path d="M56 35 Q75 -20 94 35" fill="none" stroke="#96412d" stroke-width="7"/><path d="M55 26H95Q94 57 117 59L122 120H28L33 59Q56 57 55 26" fill="#354c3d"/><rect x="50" y="77" width="50" height="29" rx="4" fill="#536955"/><text x="75" y="60" fill="white" text-anchor="middle" font-size="12">COSORI</text></svg>'
  };
  const INK = '<svg viewBox="0 0 300 22" aria-hidden="true"><path d="M3 17 Q115 -4 295 10 Q247 8 162 18"/></svg>';

  function css(c) {
    const t = c.theme || {}, v = [];
    for (const k of ['primary', 'heading', 'accent', 'orange', 'cream', 'bg', 'text', 'dark']) if (color(t[k])) v.push(`--${k}:${t[k]}`);
    v.push('--fh:' + (FONTS[t.headingFont] || FONTS.Georgia), '--fb:' + (FONTS[t.bodyFont] || FONTS.Arial), '--r:' + (num(t.radius, 0, 60) ?? 44) + 'px', '--fs:' + (num(t.baseSize, 13, 22) ?? 16) + 'px');
    let out = `:root{${v.join(';')}}`, mob = '';
    for (const s of list(c.sections)) {
      const y = s.style || {}, r = [], id = `[data-s="${esc(s.id)}"]`;
      if (color(y.bg)) r.push('background:' + y.bg);
      if (color(y.color)) r.push('color:' + y.color);
      if (safeUrl(y.bgImage)) r.push(`background-image:url("${encodeURI(safeUrl(y.bgImage)).replace(/["\\()]/g, '')}")`, 'background-size:cover', 'background-position:center');
      if (num(y.pt, 0, 300) != null) r.push(`padding-top:${num(y.pt, 0, 300)}px`);
      if (num(y.pb, 0, 300) != null) r.push(`padding-bottom:${num(y.pb, 0, 300)}px`);
      if (r.length) out += `body ${id}{${r.join(';')}}`;
      if (color(y.heading)) out += `body ${id} h2,body ${id} h1{color:${y.heading}}`;
      if (y.hide === 'mobile') mob += `body ${id}{display:none}`;
      if (y.hide === 'desktop') out += `@media(min-width:821px){body ${id}{display:none}}`;
    }
    for (const [p, y] of Object.entries(c.styles || {})) {
      if (!/^[\w\-/]+$/.test(p) || !y) continue;
      const q = `body [data-f="${p}"]`, r = [];
      if (color(y.color)) r.push(`color:${y.color}!important`);
      if (color(y.bg)) r.push(`background:${y.bg}!important`);
      if (num(y.size, 8, 200)) r.push(`font-size:${num(y.size, 8, 200)}px!important`);
      if (['400', '600', '700'].includes(y.weight)) r.push(`font-weight:${y.weight}!important`);
      if (['left', 'center', 'right'].includes(y.align)) r.push(`text-align:${y.align}!important`, 'display:block');
      if (y.italic) r.push('font-style:italic');
      if (r.length) out += `${q}{${r.join(';')}}`;
      if (num(y.sizeM, 8, 120)) mob += `${q}{font-size:${num(y.sizeM, 8, 120)}px!important}`;
    }
    return out + (mob ? `@media(max-width:820px){${mob}}` : '');
  }

  function fontLink(c) {
    const f = [...new Set([c.theme?.headingFont, c.theme?.bodyFont])].filter(x => WEB.includes(x));
    return f.length ? `<link rel="stylesheet" href="https://fonts.googleapis.com/css2?${f.map(x => 'family=' + x.replace(/ /g, '+') + ':ital,wght@0,400;0,600;0,700;1,400;1,700').join('&amp;')}&amp;display=swap">` : '';
  }

  function body(c, edit) {
    const styles = c.styles || {}, products = list(c.products), groups = list(c.recipeGroups), recipes = list(c.recipes).filter(r => !r.hidden);
    const product = id => products.find(p => p.id === id);
    let where = 'header';

    const href = u => {
      u = safeUrl(u);
      const s = c.site || {};
      if (s.utmOn && /^https?:/i.test(u) && !/[?&]utm_/.test(u)) try {
        const x = new URL(u);
        if (/(^|\.)(cosori\.com\.vn|shopee\.vn)$/.test(x.hostname)) {
          for (const [k, v] of [['source', s.utmSource], ['medium', s.utmMedium], ['campaign', s.utmCampaign], ['content', where]]) if (v) x.searchParams.set('utm_' + k, v);
          return x.href;
        }
      } catch { }
      return u;
    };
    // **đậm**, [chữ](link), xuống dòng
    const fmt = v => esc(v).replace(/\*\*(.+?)\*\*/g, '<b class="em">$1</b>')
      .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (m, a, u) => { const h = href(u.replace(/&amp;/g, '&')); return h ? `<a class="inl" href="${esc(h)}">${a}</a>` : a; }).replace(/\n/g, '<br>');
    const mark = p => edit || styles[p] ? ` data-f="${esc(p)}"` : '';
    const T = (tag, p, v, attr = '') => v || edit ? `<${tag}${attr}${mark(p)}>${fmt(v)}</${tag}>` : '';
    const link = (u, attr = '') => { const h = href(u); return `<a${h ? ` href="${esc(h)}"` : ''}${/^https?:/i.test(h) ? ' target="_blank" rel="noopener"' : ''}${attr}>`; };
    const A = (p, label, u, cls = '', after = '') => label || edit ? link(u, (cls ? ` class="${cls}"` : '') + mark(p)) + esc(label) + after + '</a>' : '';
    const img = (p, src, alt, attr = '') => safeUrl(src) ? `<img src="${esc(safeUrl(src))}" alt="${esc(alt)}"${attr}${mark(p)}>` : edit ? `<div class="noimg"${mark(p)}>Chưa có ảnh</div>` : '';
    const buttons = (P, bs) => `<div class="actions">${list(bs).map(b => A(`${P}buttons/${b.id}/label`, b.label, b.href, 'btn' + (b.kind === 'line' ? ' line' : ''))).join('')}</div>`;
    const anchorOf = type => { const s = list(c.sections).find(s => s.type === type && !s.hidden && s.anchor); return s ? '#' + s.anchor : ''; };
    const dlg = (id, html) => `<template data-dlg="${esc(id)}">${html}</template>`;
    const lines = v => String(v || '').split('\n').map(x => x.trim()).filter(Boolean);
    const lazy = ' loading="lazy"';

    const B = {
      hero: (s, P) => `<div class="hero"${wrap(s)}>${img(P + 'image', s.image, s.imageAlt, ' class="heroimg" fetchpriority="high"')}<div class="copy">${T('small', P + 'kicker', s.kicker)}<h1><span${mark(P + 'title')}>${fmt(s.title)}</span>${s.titleAccent || edit ? `<br><i${mark(P + 'titleAccent')}>${fmt(s.titleAccent)}</i>` : ''}</h1>${T('p', P + 'text', s.text)}${buttons(P, s.buttons)}</div></div>`,

      intro: (s, P) => `<section class="intro"${wrap(s)}>${list(s.trust).length ? `<div class="trust">${list(s.trust).map(t => `<span>✓　${T('span', `${P}trust/${t.id}/text`, t.text)}</span>`).join('')}</div>` : ''}${T('small', P + 'kicker', s.kicker)}<h2><span class="ttl"${mark(P + 'title')}>${esc(s.title).split(' ').map(w => `<span>${w}</span>`).join(' ')}</span> ${s.titleAccent || edit ? `<em><span class="acc"${mark(P + 'titleAccent')}>${fmt(s.titleAccent)}</span>${INK}</em>` : ''}</h2>${T('p', P + 'text', s.text)}<div class="grid values">${list(s.cards).map(k => `<article>${img(`${P}cards/${k.id}/image`, k.image, k.imageAlt)}${T('h3', `${P}cards/${k.id}/title`, k.title)}${T('div', `${P}cards/${k.id}/text`, k.text)}</article>`).join('')}</div>${A(P + 'ctaLabel', s.ctaLabel, s.ctaHref, 'btn magnet', ' <span>↓</span>')}</section>`,

      video: (s, P) => {
        const st = list(s.stories), poster = safeUrl(s.poster);
        const act = x => `<div class="storylinks">${x.group && anchorOf('recipes') ? `<a href="${esc(anchorOf('recipes'))}" data-act="recipes" data-g="${esc(x.group)}">Xem công thức</a>` : ''}${(x.products || []).some(product) ? `<button data-act="dlg" data-id="dev-${esc(s.id + '-' + x.id)}">Xem sản phẩm</button>` : ''}</div>`;
        return `<section class="video"${wrap(s)}>${T('small', P + 'kicker', s.kicker)}${T('h2', P + 'title', s.title)}${T('p', P + 'text', s.text)}${safeUrl(s.video) || edit ? `<div class="cinema"><video class="film" muted loop playsinline preload="none"${poster ? ` poster="${esc(poster)}"` : ''} src="${esc(safeUrl(s.video))}"${mark(P + 'video')}></video><div class="remote"><button data-act="play" aria-label="Phát video">▶</button><button data-act="mute">Bật tiếng</button></div></div>` : ''}${T('div', P + 'caption', s.caption, ' class="sub"')}`
          + (st.length ? `<div class="stories">${st.map((x, i) => `<button data-act="story" data-id="${esc(s.id + '-' + x.id)}" aria-pressed="${!i}">${img(`${P}stories/${x.id}/image`, x.image, '', lazy)}<span>▶　${T('span', `${P}stories/${x.id}/name`, x.name, ' class="nm"')}</span></button>`).join('')}</div><div class="povs" aria-live="polite">${st.map((x, i) => `<div class="pov" data-pov="${esc(s.id + '-' + x.id)}"${i ? ' hidden' : ''}>${T('p', `${P}stories/${x.id}/quote`, x.quote)}${act(x)}</div>`).join('')}</div>` : '')
          + st.map(x => dlg(`story-${s.id}-${x.id}`, `<small>${esc(s.dialogKicker)}</small><h3>${esc(x.name)}</h3>${safeUrl(x.video) ? `<video playsinline autoplay muted loop controls data-name="${esc(x.name)}" poster="${esc(safeUrl(x.image))}" src="${esc(safeUrl(x.video))}"></video>` : `<p>${fmt(x.quote)}</p>`}${act(x)}`)
            + dlg(`dev-${s.id}-${x.id}`, `<h3>Trợ thủ trong video</h3>${(x.products || []).map(product).filter(Boolean).map(p => `<p>${link(p.href, ' class="btn"')}${esc(p.name)}</a></p>`).join('')}`)).join('') + '</section>';
      },

      recipes: (s, P) => `<section class="recipes"${wrap(s)}>${T('small', P + 'kicker', s.kicker)}${T('h2', P + 'title', s.title)}${T('p', P + 'text', s.text)}<div class="tabs"><button aria-pressed="true" class="on" data-act="group" data-g="">${esc(s.allLabel || 'Tất cả')}</button>${groups.map(g => `<button aria-pressed="false" data-act="group" data-g="${esc(g.id)}">${esc(g.name)}</button>`).join('')}</div><div class="bar"><span class="count" aria-live="polite">${recipes.length} món</span><select class="device" aria-label="Lọc theo thiết bị"><option value="">Tất cả thiết bị</option>${products.map(p => `<option value="${esc(p.id)}">${esc(p.name)}</option>`).join('')}</select></div><div class="grid food">${recipes.map(r => {
        const p = product(r.product), R = `recipes/${r.id}/`;
        return `<article data-g="${esc(r.group)}" data-p="${esc(r.product)}"><button data-act="dlg" data-id="recipe-${esc(r.id)}">${img(R + 'image', r.image, '', lazy)}${T('h3', R + 'name', r.name)}${esc(r.time)} phút · ${esc(r.level)}<br><span class="more"${mark(P + 'moreLabel')}>${esc(s.moreLabel)}</span></button>${p ? `<span class="tag">${link(p.href)}${esc(p.name)}</a></span>` : ''}</article>`;
      }).join('')}<div class="none" hidden>Chưa có món phù hợp với hai lựa chọn này.<p><button class="btn" data-act="reset">Xem tất cả món</button></p></div></div>${recipes.map(r => {
        const p = product(r.product), ing = lines(r.ingredients), st = lines(r.steps);
        return dlg('recipe-' + r.id, `<small>${esc(s.dialogKicker)}</small><h3>${esc(r.name)}</h3>${safeUrl(r.image) ? `<img src="${esc(safeUrl(r.image))}" alt="">` : ''}<p>${fmt(r.tip)}</p>${ing.length ? `<h4>Nguyên liệu</h4><ul>${ing.map(x => `<li>${fmt(x)}</li>`).join('')}</ul>` : ''}${st.length ? `<h4>Cách làm</h4><ol>${st.map(x => `<li>${fmt(x)}</li>`).join('')}</ol>` : ''}${p ? `<p>Trợ thủ gợi ý · ${esc(p.name)}</p>${link(p.href, ' class="btn"')}Xem sản phẩm</a>` : ''}<button data-act="close">Về cẩm nang</button>`);
      }).join('')}</section>`,

      products: (s, P) => {
        const card = p => { const R = `products/${p.id}/`; return `<article>${img(R + 'image', p.image, p.name, ' class="product"')}<div>${T('h3', R + 'name', p.name)}${T('p', R + 'desc', p.desc)}<p>${safeUrl(p.buyHref) ? `${link(p.buyHref, ' class="btn"')}Mua ngay</a> ` : ''}${safeUrl(p.href) ? `${link(p.href)}<span class="more"${mark(P + 'moreLabel')}>${esc(s.moreLabel)}</span></a>` : ''}</p></div></article>`; };
        const a = product(s.compareA), b = product(s.compareB), top = products.filter(p => !p.wide), wide = products.filter(p => p.wide);
        return `<section class="products"${wrap(s)}>${T('small', P + 'kicker', s.kicker)}${T('h2', P + 'title', s.title)}${T('p', P + 'text', s.text)}<div class="models">${top.map(card).join('')}</div>${a && b && s.compareLabel ? `<button class="btn" data-act="dlg" data-id="cmp-${esc(s.id)}" data-track="compare"${mark(P + 'compareLabel')}>${esc(s.compareLabel)}</button>` + dlg('cmp-' + s.id, `<h3>${esc(s.compareTitle)}</h3><table><tr><th>Tiêu chí</th><th>${esc(a.name)}</th><th>${esc(b.name)}</th></tr>${list(s.compare).map(r => `<tr><td>${esc(r.label)}</td><td>${esc(r.a)}</td><td>${esc(r.b)}</td></tr>`).join('')}</table><p>${link(a.href)}Xem ${esc(a.name)}</a> · ${link(b.href)}Xem ${esc(b.name)}</a></p>`) : ''}${wide.length ? `<div class="wide">${wide.map(card).join('')}</div>` : ''}</section>`;
      },

      promo: (s, P) => `<section class="promo"${wrap(s)}><div>${T('small', P + 'kicker', s.kicker)}${T('h2', P + 'title', s.title)}${buttons(P, s.buttons)}${T('p', P + 'text', s.text)}</div><div><div class="gifts">${list(s.gifts).map(g => `<article>${safeUrl(g.image) ? img(`${P}gifts/${g.id}/image`, g.image, g.title) : `<span${mark(`${P}gifts/${g.id}/image`)}>${ART[g.art] || ''}</span>`}${T('b', `${P}gifts/${g.id}/title`, g.title)}${T('span', `${P}gifts/${g.id}/text`, g.text)}</article>`).join('')}</div>${T('p', P + 'note', s.note, ' class="note"')}</div></section>`,

      textimage: (s, P) => `<section class="split${s.flip ? ' flip' : ''}"${wrap(s)}><div>${T('small', P + 'kicker', s.kicker)}${T('h2', P + 'title', s.title)}${T('p', P + 'text', s.text)}${buttons(P, s.buttons)}</div>${img(P + 'image', s.image, s.imageAlt, lazy)}</section>`,

      faq: (s, P) => `<section class="faq"${wrap(s)}>${T('small', P + 'kicker', s.kicker)}${T('h2', P + 'title', s.title)}<div class="qa">${list(s.items).map(q => `<details${edit ? ' open' : ''}><summary>${T('span', `${P}items/${q.id}/q`, q.q)}</summary>${T('p', `${P}items/${q.id}/a`, q.a)}</details>`).join('')}</div></section>`,

      countdown: (s, P) => `<section class="countdown"${wrap(s)} data-end="${esc(s.end)}">${T('h2', P + 'title', s.title)}${T('p', P + 'text', s.text)}<div class="clock" role="timer">${['ngày', 'giờ', 'phút', 'giây'].map(u => `<span><b>--</b>${u}</span>`).join('')}</div>${buttons(P, s.buttons)}</section>`,

      banner: (s, P) => `<section class="banner"${wrap(s)}>${T('h2', P + 'title', s.title)}${T('p', P + 'text', s.text)}${buttons(P, s.buttons)}</section>`
    };
    function wrap(s) { return `${s.anchor ? ` id="${esc(s.anchor)}"` : ''} data-s="${esc(s.id)}"${s.hidden ? ' data-hidden' : ''}`; }

    const h = c.header || {}, n = c.notice || {}, f = c.footer || {}, k = c.contact || {}, y = c.sticky || {}, tel = 'tel:' + String(k.phone || '').replace(/[^\d+]/g, '');
    let out = '';
    if (n.on) out += `<div class="notice" data-s="@notice">${T('span', 'notice/text', n.text)} ${A('notice/label', n.label, n.href)}</div>`;
    out += `<header data-s="@header"><a href="#top">${img('header/logo', h.logo, h.logoAlt, ` width="${num(h.logoW, 40, 320) ?? 122}"`)}</a><nav>${list(h.menu).map(m => A(`header/menu/${m.id}/label`, m.label, m.href)).join('')}</nav>${A('header/ctaLabel', h.ctaLabel, h.ctaHref, 'btn')}<button class="menu" data-act="menu" aria-label="Mở menu">☰</button></header><main id="top">`;
    for (const s of list(c.sections)) if (B[s.type] && (!s.hidden || edit)) { where = s.anchor || s.id; out += B[s.type](s, `sections/${s.id}/`); }
    where = 'footer';
    out += `</main><footer data-s="@footer"><div class="grid"><div>${img('footer/logo', f.logo, h.logoAlt, ' width="135"')}<p>${A('footer/aboutLabel', f.aboutLabel, f.aboutHref)}</p>${T('div', 'footer/address', f.address)}</div><div>${T('span', 'footer/productsTitle', f.productsTitle)}<div class="links">${products.map(p => `${link(p.href)}${esc(p.name)}</a>`).join('')}</div>${list(f.socials).map(x => A(`footer/socials/${x.id}/label`, x.label, x.href)).join(' · ')}</div><div>${T('span', 'footer/supportTitle', f.supportTitle)}<p><span${mark('contact/phone')}>${esc(k.phone)}</span><br><span${mark('contact/email')}>${esc(k.email)}</span></p>${img('footer/qr', f.qr, 'Zalo COSORI', ' width="82"')}</div></div>${T('p', 'footer/copyright', f.copyright)}</footer>`;
    where = 'contact';
    if (k.on) out += `<button class="contact${y.on ? ' up' : ''}" data-act="dlg" data-id="contact" data-s="@contact"${mark('contact/label')}>${esc(k.label)}</button>` + dlg('contact', `<h3>${esc(k.title)}</h3>${k.phone ? `<p><a href="${esc(tel)}">${esc(k.phone)}</a></p>` : ''}${k.email ? `<a href="mailto:${esc(k.email)}">${esc(k.email)}</a>` : ''}${k.chatLabel && safeUrl(k.chatHref) ? `<p>${link(k.chatHref, ' class="btn"')}${esc(k.chatLabel)}</a></p>` : ''}`);
    where = 'sticky_mobile';
    if (y.on) out += `<div class="sticky" data-s="@sticky">${A('sticky/label', y.label, y.href, 'btn')}</div>`;
    return out + '<dialog><button class="close" data-act="close" aria-label="Đóng">×</button><div class="inside"></div></dialog>';
  }

  function tracking(s) {
    let o = '';
    if (/^GTM-[A-Z0-9]+$/.test(s.gtm || '')) o += `<script>(function(w,d,s,l,i){w[l]=w[l]||[];w[l].push({'gtm.start':new Date().getTime(),event:'gtm.js'});var f=d.getElementsByTagName(s)[0],j=d.createElement(s);j.async=true;j.src='https://www.googletagmanager.com/gtm.js?id='+i;f.parentNode.insertBefore(j,f)})(window,document,'script','dataLayer','${s.gtm}')</script>`;
    if (/^G-[A-Z0-9]+$/.test(s.ga4 || '')) o += `<script async src="https://www.googletagmanager.com/gtag/js?id=${s.ga4}"></script><script>window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments)}gtag('js',new Date());gtag('config','${s.ga4}')</script>`;
    if (/^\d{6,20}$/.test(s.pixel || '')) o += `<script>!function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,document,'script','https://connect.facebook.net/en_US/fbevents.js');fbq('init','${s.pixel}');fbq('track','PageView')</script>`;
    return o;
  }

  function page(c, origin = '') {
    const s = c.site || {}, og = safeUrl(s.ogImage), d = esc(s.description);
    return `<!doctype html>
<html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(s.title)}</title>${s.noindex ? '<meta name="robots" content="noindex">' : ''}${d ? `<meta name="description" content="${d}">` : ''}
<meta property="og:type" content="website"><meta property="og:title" content="${esc(s.title)}">${d ? `<meta property="og:description" content="${d}">` : ''}${og ? `<meta property="og:image" content="${esc(/^http/i.test(og) ? og : origin + '/' + og.replace(/^\//, ''))}">` : ''}
${safeUrl(s.favicon) ? `<link rel="icon" href="${esc(safeUrl(s.favicon))}">` : ''}${fontLink(c)}<link rel="stylesheet" href="site.css"><style>${css(c)}</style>${tracking(s)}</head>
<body>${body(c)}<script src="site.js"></script></body></html>`;
  }
  return { page, body, css, fontLink, safeUrl, FONTS: Object.keys(FONTS) };
});
