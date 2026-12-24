/**
 * HTML templates for the landing page dialog (recipe, compare table, contact, story video, story products).
 * Built in the browser from the JSON in <script id="landing_data">; all values are escaped.
 */
import { asList, asText, esc, escMultiline, linkAttrs, mediaSrc, safeUrl, telHref } from '../shared/html-escape-and-url-sanitizer.mjs';
import { storyLinksHtml } from '../shared/landing-sections-video-recipes.mjs';

const productById = (data, id) => asList(data?.products).find((p) => p.id === id);

export function recipeDialogHtml(data, index) {
  const recipe = data?.recipes?.items?.[index];
  if (!recipe) return '';
  const labels = data.recipes.labels || {};
  const product = productById(data, recipe.productId);
  const image = mediaSrc(recipe.image);
  return `<small>${esc(labels.dialogEyebrow)}</small><h3>${esc(recipe.name)}</h3>`
    + (image ? `<img src="${esc(image)}" alt="">` : '')
    + `<p>${escMultiline(recipe.tip)}</p>`
    + (product
      ? `<p>${esc(labels.dialogProductPrefix)} · ${esc(product.name)}</p><a${linkAttrs(product.url)}><span class="btn">${esc(labels.dialogProductCta || 'Xem sản phẩm')}</span></a>`
      : '')
    + `<button type="button" data-action="dialog-close">${esc(labels.dialogBackLabel || 'Đóng')}</button>`;
}

export function compareDialogHtml(data) {
  const compare = data?.compare;
  if (!compare) return '';
  const a = productById(data, compare.productA);
  const b = productById(data, compare.productB);
  const head = (p) => esc(p?.shortName || p?.name || '');
  const rows = asList(compare.rows)
    .map((r) => `<tr><td>${esc(r?.criterion)}</td><td>${esc(r?.a)}</td><td>${esc(r?.b)}</td></tr>`)
    .join('');
  const links = [a, b].filter(Boolean)
    .map((p) => `<a${linkAttrs(p.url)}>${esc(asText(compare.linkPrefix) || 'Xem')} ${esc(asText(p.shortName) || p.name)}</a>`)
    .join(' · ');
  return `<h3>${esc(compare.title)}</h3><table><tr><th>${esc(compare.criterionLabel || 'Tiêu chí')}</th>`
    + `<th>${head(a)}</th><th>${head(b)}</th></tr>${rows}</table>${links ? `<p>${links}</p>` : ''}`;
}

export function contactDialogHtml(data) {
  const c = data?.contact;
  if (!c) return '';
  return `<h3>${esc(c.title)}</h3>`
    + (c.phone ? `<p><a href="${esc(telHref(c.phone))}">${esc(c.phone)}</a></p>` : '')
    + (asText(c.email) ? `<a href="${esc(safeUrl(`mailto:${asText(c.email)}`))}">${esc(c.email)}</a>` : '')
    + (c.chatUrl && c.chatLabel ? `<p><a class="btn"${linkAttrs(c.chatUrl)}>${esc(c.chatLabel)}</a></p>` : '');
}

export function storyDialogHtml(data, index) {
  const story = data?.stories?.items?.[index];
  if (!story) return '';
  const labels = data.stories.labels || {};
  const video = mediaSrc(story.video);
  const poster = mediaSrc(story.thumbnail);
  return `<small>${esc(labels.dialogEyebrow)}</small><h3>${esc(story.title)}</h3>`
    + (video ? `<video playsinline autoplay muted loop controls${poster ? ` poster="${esc(poster)}"` : ''} src="${esc(video)}"></video>` : '')
    + storyLinksHtml(story, index, labels, data.recipesAnchor);
}

export function storyProductsDialogHtml(data, index) {
  const story = data?.stories?.items?.[index];
  if (!story) return '';
  const labels = data.stories.labels || {};
  const items = asList(story.productIds)
    .map((id) => productById(data, id))
    .filter(Boolean)
    .map((p) => `<p><a${linkAttrs(p.url)}><span class="btn">${esc(p.name)}</span></a></p>`)
    .join('');
  return `<h3>${esc(labels.productsDialogTitle || 'Sản phẩm')}</h3>${items}`;
}
