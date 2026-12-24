/**
 * Section renderers: product chooser, promo/offer, footer and the free-form content block.
 * Product cards read from the shared products collection (edited once in the admin).
 */
import { asList, asText, esc, escMultiline, linkAttrs, pickOwn, safeUrl, telHref } from './html-escape-and-url-sanitizer.mjs';
import { GIFT_ICONS } from './landing-gift-icons.mjs';
import {
  buttonsHtml, eyebrowHtml, headingHtml, imageHtml, paragraphHtml, sectionAttrs, sectionEditor,
} from './landing-render-context.mjs';

const BLOCK_LAYOUTS = ['image-right', 'image-left', 'image-top', 'text-only'];
const BLOCK_BACKGROUNDS = ['light', 'cream', 'brand', 'dark'];

function productCardHtml(id, d, ctx, e) {
  const p = ctx.products.get(id);
  if (!p) return '';
  const pe = (rel) => ctx.ed('@products', `${p.index}.${rel}`);
  return `<article>${imageHtml(p.image, p.name, ` class="product" loading="lazy"${pe('image')}`)}<div>`
    + `<h3${pe('name')}>${esc(p.name)}</h3><p${pe('description')}>${escMultiline(p.description)}</p>`
    + `<p><a${linkAttrs(p.url)}><span class="more"${e('cardCta')}>${esc(d.cardCta || 'Xem sản phẩm')}</span></a></p>`
    + '</div></article>';
}

export function renderProducts(section, ctx) {
  const d = section.data || {};
  const e = sectionEditor(section, ctx);
  const ids = (list) => asList(list);
  const featured = ids(d.featuredIds).map((id) => productCardHtml(id, d, ctx, e)).join('');
  const secondary = ids(d.secondaryIds).map((id) => productCardHtml(id, d, ctx, e)).join('');
  const compare = d.compare?.enabled !== false && d.compare?.buttonLabel
    ? `<button type="button" class="btn" data-action="compare"${e('compare.buttonLabel')}>${esc(d.compare.buttonLabel)}</button>`
    : '';

  return `<section id="${esc(section.id)}" class="sec-products"${sectionAttrs(section)}>`
    + eyebrowHtml(d.eyebrow, e('eyebrow'))
    + headingHtml('h2', d.title, e('title'))
    + paragraphHtml(d.text, e('text'))
    + (featured ? `<div class="models">${featured}</div>` : '')
    + compare
    + (secondary ? `<div class="models-secondary">${secondary}</div>` : '')
    + '</section>';
}

export function renderPromo(section, ctx) {
  const d = section.data || {};
  const e = sectionEditor(section, ctx);
  const buttons = buttonsHtml(d.buttons, (i) => e(`buttons.${i}.label`));
  const gifts = asList(d.gifts)
    .map((g, i) => {
      const visual = imageHtml(g?.image, g?.title, ` loading="lazy"${e(`gifts.${i}.image`)}`) || pickOwn(GIFT_ICONS, g?.icon) || '';
      return `<article>${visual}<b${e(`gifts.${i}.title`)}>${esc(g?.title)}</b><span${e(`gifts.${i}.condition`)}>${esc(g?.condition)}</span></article>`;
    })
    .join('');

  return `<section id="${esc(section.id)}" class="sec-promo"${sectionAttrs(section)}><div>`
    + eyebrowHtml(d.eyebrow, e('eyebrow'))
    + headingHtml('h2', d.title, e('title'))
    + (buttons ? `<div class="actions">${buttons}</div>` : '')
    + paragraphHtml(d.text, e('text'))
    + '</div><div>'
    + (gifts ? `<div class="gifts">${gifts}</div>` : '')
    + paragraphHtml(d.note, e('note'), 'note')
    + '</div></section>';
}

export function renderFooter(section, ctx) {
  const d = section.data || {};
  const e = sectionEditor(section, ctx);
  const site = ctx.site;
  const contact = site.contact || {};
  const productLinks = asList(d.productIds)
    .map((id) => ctx.products.get(id))
    .filter(Boolean)
    .map((p) => `<a${linkAttrs(p.url)}>${esc(p.name)}</a>`)
    .join('');
  const socials = asList(d.socials)
    .map((s, i) => (s?.label ? `<a${linkAttrs(s.href)}${e(`socials.${i}.label`)}>${esc(s.label)}</a>` : ''))
    .filter(Boolean)
    .join(' · ');
  const phone = contact.phone ? `<a href="${esc(telHref(contact.phone))}"${ctx.ed('@site', 'contact.phone')}>${esc(contact.phone)}</a>` : '';
  const email = asText(contact.email) ? `<a href="${esc(safeUrl(`mailto:${asText(contact.email)}`))}"${ctx.ed('@site', 'contact.email')}>${esc(contact.email)}</a>` : '';

  return `<footer class="site-footer"${sectionAttrs(section)}><div class="grid"><div>`
    + imageHtml(site.logo, site.logoAlt, ` width="135" loading="lazy"${ctx.ed('@site', 'logo')}`)
    + (d.aboutLabel ? `<p><a${linkAttrs(d.aboutUrl)}${e('aboutLabel')}>${esc(d.aboutLabel)}</a></p>` : '')
    + `<span${e('address')}>${escMultiline(d.address)}</span></div>`
    + `<div><span${e('productsTitle')}>${esc(d.productsTitle)}</span><div class="footer-links">${productLinks}</div>${socials}</div>`
    + `<div><span${e('supportTitle')}>${esc(d.supportTitle)}</span><p>${phone}${phone && email ? '<br>' : ''}${email}</p>`
    + imageHtml(d.qrImage, d.qrAlt, ` width="82" loading="lazy"${e('qrImage')}`)
    + '</div></div>'
    + (d.copyright ? `<p class="copyright"${e('copyright')}>${esc(d.copyright)}</p>` : '')
    + '</footer>';
}

/** Free-form block marketers can add anywhere: eyebrow, title, text, image, buttons. */
export function renderBlock(section, ctx) {
  const d = section.data || {};
  const e = sectionEditor(section, ctx);
  const layout = BLOCK_LAYOUTS.includes(d.layout) ? d.layout : 'image-right';
  const background = BLOCK_BACKGROUNDS.includes(d.background) ? d.background : 'light';
  const image = layout === 'text-only' ? '' : imageHtml(d.image, d.imageAlt, ` loading="lazy"${e('image')}`);
  const buttons = buttonsHtml(d.buttons, (i) => e(`buttons.${i}.label`));

  return `<section id="${esc(section.id)}" class="sec-block layout-${image ? layout : 'text-only'} bg-${background}"${sectionAttrs(section)}>`
    + '<div class="block-copy">'
    + eyebrowHtml(d.eyebrow, e('eyebrow'))
    + headingHtml('h2', d.title, e('title'))
    + paragraphHtml(d.text, e('text'))
    + (buttons ? `<div class="block-actions">${buttons}</div>` : '')
    + '</div>'
    + (image ? `<div class="block-media">${image}</div>` : '')
    + '</section>';
}
