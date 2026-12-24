/**
 * Section renderers: header (announcement + nav), hero banner, brand message.
 * Each renderer takes (section, ctx) and returns an HTML string; all CMS text is escaped.
 */
import { asList, asText, esc, escMultiline, linkAttrs } from './html-escape-and-url-sanitizer.mjs';
import {
  buttonsHtml, eyebrowHtml, imageHtml, isHiddenSectionAnchor, sectionAttrs, sectionEditor,
} from './landing-render-context.mjs';

export function renderHeader(section, ctx) {
  const d = section.data || {};
  const e = sectionEditor(section, ctx);
  const site = ctx.site;
  const ann = d.announcement || {};

  const announcement = ann.enabled && ann.text
    ? `<div class="announcement"><span${e('announcement.text')}>${esc(ann.text)}</span>${
      ann.linkLabel && ann.href ? ` <a${linkAttrs(ann.href)}${e('announcement.linkLabel')}>${esc(ann.linkLabel)}</a>` : ''
    }</div>`
    : '';

  const nav = asList(d.nav)
    .map((item, i) => (item?.label && !isHiddenSectionAnchor(item.href, ctx)
      ? `<a${linkAttrs(item.href)}${e(`nav.${i}.label`)}>${esc(item.label)}</a>`
      : ''))
    .join('');

  const logo = imageHtml(site.logo, site.logoAlt || 'Logo', ` width="122"${ctx.ed('@site', 'logo')}`)
    || `<b${ctx.ed('@site', 'logoAlt')}>${esc(site.logoAlt || '')}</b>`;
  const cta = d.cta?.label && !isHiddenSectionAnchor(d.cta.href, ctx)
    ? `<a class="btn"${linkAttrs(d.cta.href)}${e('cta.label')}>${esc(d.cta.label)}</a>`
    : '';

  return `<header class="site-header"${sectionAttrs(section)}>${announcement}<div class="header-bar">`
    + `<a class="brand" href="#top" aria-label="Về đầu trang">${logo}</a>`
    + `<nav class="site-nav" aria-label="Điều hướng chính">${nav}</nav>${cta}`
    + '<button type="button" class="menu-toggle" data-action="menu" aria-label="Mở menu" aria-expanded="false">☰</button>'
    + '</div></header>';
}

export function renderHero(section, ctx) {
  const d = section.data || {};
  const e = sectionEditor(section, ctx);
  const image = imageHtml(d.image, d.imageAlt, ` class="hero-image" fetchpriority="high"${e('image')}`);
  const line2 = d.titleLine2 ? `<br><i${e('titleLine2')}>${esc(d.titleLine2)}</i>` : '';
  const buttons = buttonsHtml(d.buttons, (i) => e(`buttons.${i}.label`));

  return `<div class="hero"${sectionAttrs(section)}>${image}<div class="hero-copy">`
    + eyebrowHtml(d.eyebrow, e('eyebrow'))
    + `<h1><span${e('titleLine1')}>${esc(d.titleLine1)}</span>${line2}</h1>`
    + (d.subtitle ? `<p${e('subtitle')}>${escMultiline(d.subtitle)}</p>` : '')
    + (buttons ? `<div class="actions">${buttons}</div>` : '')
    + '</div></div>';
}

export function renderMessage(section, ctx) {
  const d = section.data || {};
  const e = sectionEditor(section, ctx);

  const trust = asList(d.trustItems)
    .map((item, i) => (item?.text ? `<span${e(`trustItems.${i}.text`)}>✓　${esc(item.text)}</span>` : ''))
    .join('');

  // Each word of the lead becomes its own span so the "rise" animation can stagger them.
  const words = asText(d.titleLead).trim().split(/\s+/).filter(Boolean)
    .map((word) => `<span>${esc(word)}</span>`).join(' ');
  const highlight = d.titleHighlight
    ? ` <em${e('titleHighlight')}>${esc(d.titleHighlight)}<svg viewBox="0 0 300 22" aria-hidden="true"><path d="M3 17 Q115 -4 295 10 Q247 8 162 18"/></svg></em>`
    : '';

  const values = asList(d.values)
    .map((v, i) => `<article>${imageHtml(v?.image, v?.imageAlt, ` loading="lazy"${e(`values.${i}.image`)}`)}`
      + `<h3${e(`values.${i}.title`)}>${esc(v?.title)}</h3>`
      + `<div class="value-text"${e(`values.${i}.text`)}>${escMultiline(v?.text)}</div></article>`)
    .join('');

  const cta = d.cta?.label && !isHiddenSectionAnchor(d.cta.href, ctx)
    ? `<a class="btn magnet"${linkAttrs(d.cta.href)}${e('cta.label')}>${esc(d.cta.label)} <span aria-hidden="true">↓</span></a>`
    : '';

  return `<section id="${esc(section.id)}" class="sec-message${trust ? ' has-trust' : ''}"${sectionAttrs(section)}>`
    + (trust ? `<div class="trust">${trust}</div>` : '')
    + eyebrowHtml(d.eyebrow, e('eyebrow'))
    + (words || highlight ? `<h2 data-animate${e('titleLead')}>${words}${highlight}</h2>` : '')
    + (d.text ? `<p${e('text')}>${escMultiline(d.text)}</p>` : '')
    + (values ? `<div class="grid values" data-animate>${values}</div>` : '')
    + cta
    + '</section>';
}
