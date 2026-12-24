/**
 * Section renderers: video stories and the recipe handbook (tabs + device filter + cards).
 * `storyLinksHtml` / `renderStoryPov` are also used client-side when a visitor picks a story.
 */
import { asList, asText, esc, escMultiline, linkAttrs, mediaSrc } from './html-escape-and-url-sanitizer.mjs';
import {
  eyebrowHtml, headingHtml, imageHtml, paragraphHtml, sectionAttrs, sectionEditor,
} from './landing-render-context.mjs';

/** "Xem công thức" / "Xem sản phẩm" links under a story (in the section and inside its dialog). */
export function storyLinksHtml(story, index, labels = {}, recipesAnchor = null) {
  const recipeLink = story?.recipeGroup && recipesAnchor
    ? `<a href="#${esc(recipesAnchor)}" data-action="story-recipes" data-group="${esc(story.recipeGroup)}">${esc(labels.recipeLinkLabel || 'Xem công thức')}</a>`
    : '';
  const productLink = Array.isArray(story?.productIds) && story.productIds.length
    ? `<button type="button" data-action="story-products" data-index="${index}">${esc(labels.productLinkLabel || 'Xem sản phẩm')}</button>`
    : '';
  return recipeLink || productLink ? `<div class="storylinks">${recipeLink}${productLink}</div>` : '';
}

/** Quote + links shown under the story strip for the selected story. */
export function renderStoryPov(story, index, labels, recipesAnchor, edit = '') {
  if (!story) return '';
  return `<p${edit}>${escMultiline(story.quote)}</p>${storyLinksHtml(story, index, labels, recipesAnchor)}`;
}

export function renderVideo(section, ctx) {
  const d = section.data || {};
  const e = sectionEditor(section, ctx);
  const stories = asList(d.stories);
  const videoSrc = mediaSrc(d.mainVideo);
  const poster = mediaSrc(d.mainPoster);

  const cinema = videoSrc
    ? `<div class="cinema"><video data-main-video muted loop playsinline preload="none"${poster ? ` poster="${esc(poster)}"` : ''} src="${esc(videoSrc)}"${e('mainVideo')}></video>`
      + '<div class="remote"><button type="button" data-action="video-toggle" aria-label="Phát video">▶</button>'
      + '<button type="button" data-action="video-mute">Bật tiếng</button></div></div>'
    : '';

  const strip = stories
    .map((s, i) => `<button type="button" data-action="story" data-index="${i}" aria-pressed="${i === 0}"${e(`stories.${i}.title`)}>`
      + `${imageHtml(s?.thumbnail, '', ' loading="lazy"')}<span>▶　${esc(s?.title)}</span></button>`)
    .join('');

  return `<section id="${esc(section.id)}" class="sec-video"${sectionAttrs(section)}>`
    + eyebrowHtml(d.eyebrow, e('eyebrow'))
    + headingHtml('h2', d.title, e('title'))
    + paragraphHtml(d.text, e('text'))
    + cinema
    + (d.caption ? `<div class="sub"${e('caption')}>${esc(d.caption)}</div>` : '')
    + (stories.length
      ? `<div class="stories">${strip}</div><div class="pov" data-story-pov aria-live="polite">${
        renderStoryPov(stories[0], 0, d, ctx.recipesAnchor, e('stories.0.quote'))}</div>`
      : '')
    + '</section>';
}

function recipeCardHtml(recipe, i, d, ctx, e) {
  const product = ctx.products.get(recipe?.productId);
  return `<article data-recipe data-group="${esc(recipe?.group)}" data-product="${esc(recipe?.productId)}">`
    + `<button type="button" data-action="recipe" data-index="${i}">`
    + imageHtml(recipe?.image, '', ` loading="lazy"${e(`recipes.${i}.image`)}`)
    + `<h3${e(`recipes.${i}.name`)}>${esc(recipe?.name)}</h3>`
    + `<span${e(`recipes.${i}.minutes`)}>${esc(recipe?.minutes)} phút · ${esc(recipe?.level)}</span><br>`
    + `<span class="more"${e('cardCta')}>${esc(d.cardCta || 'Xem công thức')}</span></button>`
    + (product ? `<span class="tag"><a${linkAttrs(product.url)}${e(`recipes.${i}.productId`)}>${esc(product.name)}</a></span>` : '')
    + '</article>';
}

export function renderRecipes(section, ctx) {
  const d = section.data || {};
  const e = sectionEditor(section, ctx);
  const groups = asList(d.groups);
  const recipes = asList(d.recipes);
  const suffix = d.countSuffix || 'món';

  const tabs = [
    `<button type="button" class="on" aria-pressed="true" data-action="recipe-group" data-group=""${e('allGroupsLabel')}>${esc(d.allGroupsLabel || 'Tất cả')}</button>`,
    // Like menu items and buttons, a group without a name is left out; without an id it would act as "Tất cả".
    ...groups.map((g, i) => (asText(g?.label) && asText(g?.id)
      ? `<button type="button" aria-pressed="false" data-action="recipe-group" data-group="${esc(g.id)}"${e(`groups.${i}.label`)}>${esc(g.label)}</button>`
      : '')),
  ].join('');

  // Only offer devices that at least one recipe actually uses (avoids empty filter results).
  const usedProductIds = new Set(recipes.map((r) => r?.productId));
  const options = [`<option value="">${esc(d.allDevicesLabel || 'Tất cả thiết bị')}</option>`]
    .concat(ctx.productList.filter((p) => usedProductIds.has(p.id))
      .map((p) => `<option value="${esc(p.id)}">${esc(p.name)}</option>`))
    .join('');

  return `<section id="${esc(section.id)}" class="sec-recipes"${sectionAttrs(section)}>`
    + eyebrowHtml(d.eyebrow, e('eyebrow'))
    + headingHtml('h2', d.title, e('title'))
    + `<div class="recipe-tabs" role="group" aria-label="Lọc theo nhóm món">${tabs}</div>`
    + `<div class="recipe-bar"><span data-recipe-count data-suffix="${esc(suffix)}" aria-live="polite">${recipes.length} ${esc(suffix)}</span>`
    + `<select data-recipe-device aria-label="Lọc theo thiết bị">${options}</select></div>`
    + `<div class="grid recipe-grid">${recipes.map((r, i) => recipeCardHtml(r, i, d, ctx, e)).join('')}`
    + `<div class="recipe-empty" data-recipe-empty hidden><span${e('emptyText')}>${esc(d.emptyText)}</span>`
    + `<p><button type="button" class="btn" data-action="recipe-reset"${e('resetLabel')}>${esc(d.resetLabel || 'Xem tất cả món')}</button></p></div>`
    + '</div></section>';
}
