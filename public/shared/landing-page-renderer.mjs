/**
 * Landing page renderer — single source of truth for markup.
 * Used by the Node server (SSR of the published page), the static exporter and the admin preview iframe.
 */
import { asList, asText, esc, jsonForScript, pickOwn, safeUrl } from './html-escape-and-url-sanitizer.mjs';
import { createRenderContext } from './landing-render-context.mjs';
import { renderHeader, renderHero, renderMessage } from './landing-sections-intro.mjs';
import { renderRecipes, renderVideo } from './landing-sections-video-recipes.mjs';
import { renderBlock, renderFooter, renderProducts, renderPromo } from './landing-sections-catalog.mjs';
import { buildThemeCss } from './landing-theme-css.mjs';

const SECTION_RENDERERS = {
  header: renderHeader,
  hero: renderHero,
  message: renderMessage,
  video: renderVideo,
  recipes: renderRecipes,
  products: renderProducts,
  promo: renderPromo,
  footer: renderFooter,
  block: renderBlock,
};

export const SECTION_TYPE_IDS = Object.keys(SECTION_RENDERERS);

function renderSection(section, ctx) {
  const render = pickOwn(SECTION_RENDERERS, section?.type);
  if (!render) return '';
  try {
    return render(section, ctx);
  } catch (err) {
    if (ctx.strict) throw Object.assign(err, { sectionId: section.id });
    // One broken section must never take the whole page down.
    console.error(`[landing] Không render được khối "${section.id}":`, err);
    return `<!-- section ${esc(section.id)} failed to render -->`;
  }
}

/** Render one section by id (admin preview patches only the sections that changed). */
export function renderSectionById(content, sectionId, opts = {}) {
  const ctx = createRenderContext(content, opts);
  const section = ctx.sections.find((s) => s.id === sectionId);
  return section && section.enabled !== false ? renderSection(section, ctx) : '';
}

/** Everything inside <body>: header, <main>, footer, floating contact button and the shared dialog. */
export function renderLandingBody(content, opts = {}) {
  const ctx = createRenderContext(content, opts);
  const visible = ctx.sections.filter((s) => s.enabled !== false);
  const header = visible.find((s) => s.type === 'header');
  const footer = visible.find((s) => s.type === 'footer');
  const middle = visible.filter((s) => s !== header && s !== footer);
  const contact = ctx.site.contact || {};
  const fab = contact.enabled !== false && contact.buttonLabel
    ? `<button type="button" class="contact-fab" data-action="contact"${ctx.ed('@site', 'contact.buttonLabel')}>${esc(contact.buttonLabel)}</button>`
    : '';

  return [
    header ? renderSection(header, ctx) : '',
    `<main id="top">${middle.map((s) => renderSection(s, ctx)).join('\n')}</main>`,
    footer ? renderSection(footer, ctx) : '',
    fab,
    '<dialog class="landing-dialog" data-landing-dialog aria-label="Chi tiết">'
      + '<button type="button" class="dialog-close" data-action="dialog-close" aria-label="Đóng">×</button>'
      + '<div data-dialog-body></div></dialog>',
  ].join('\n');
}

/** Data the browser needs for dialogs & filters (recipes tips, stories, compare table, contact). */
export function buildClientData(content) {
  const ctx = createRenderContext(content);
  const visible = (type) => ctx.sections.find((s) => s.type === type && s.enabled !== false);
  const recipes = visible('recipes');
  const video = visible('video');
  const products = visible('products');
  const compare = products?.data?.compare;
  const pick = (obj, keys) => Object.fromEntries(keys.map((k) => [k, obj?.[k] ?? '']));

  return {
    recipesAnchor: ctx.recipesAnchor,
    products: ctx.productList.map((p) => pick(p, ['id', 'name', 'shortName', 'url'])),
    recipes: recipes ? {
      labels: pick(recipes.data, ['dialogEyebrow', 'dialogProductPrefix', 'dialogProductCta', 'dialogBackLabel']),
      items: asList(recipes.data.recipes).map((r) => pick(r, ['name', 'image', 'tip', 'productId'])),
    } : null,
    stories: video ? {
      labels: pick(video.data, ['recipeLinkLabel', 'productLinkLabel', 'dialogEyebrow', 'productsDialogTitle']),
      items: asList(video.data.stories).map((s) => ({
        ...pick(s, ['title', 'quote', 'video', 'thumbnail', 'recipeGroup']),
        productIds: asList(s?.productIds),
      })),
    } : null,
    compare: compare && compare.enabled !== false ? compare : null,
    contact: ctx.site.contact || null,
  };
}

function gtmSnippets(id) {
  if (!/^GTM-[A-Z0-9]{4,12}$/.test(asText(id))) return { head: '', body: '' };
  return {
    head: `<script>(function(w,d,s,l,i){w[l]=w[l]||[];w[l].push({'gtm.start':new Date().getTime(),event:'gtm.js'});var f=d.getElementsByTagName(s)[0],j=d.createElement(s),dl=l!='dataLayer'?'&l='+l:'';j.async=true;j.src='https://www.googletagmanager.com/gtm.js?id='+i+dl;f.parentNode.insertBefore(j,f);})(window,document,'script','dataLayer','${id}');</script>`,
    body: `<noscript><iframe src="https://www.googletagmanager.com/ns.html?id=${id}" height="0" width="0" style="display:none;visibility:hidden"></iframe></noscript>`,
  };
}

/**
 * Absolute URL for og:image when a canonical URL is known (social scrapers need absolute URLs).
 * "https://domain/tet" without a slash at the end is a folder too: the static export has its images in "tet/uploads/".
 */
function absoluteUrl(url, base) {
  const safe = safeUrl(url, '');
  if (!safe || !base) return safe;
  try {
    const folder = new URL(base);
    if (!/(\/|\.[a-z]+)$/i.test(folder.pathname)) folder.pathname += '/'; // but not "…/index.html"
    return new URL(safe, folder).href;
  } catch { return safe; }
}

/**
 * Full HTML document of the public landing page. Options: `assetBase` (URL prefix of the assets),
 * `scriptFile` (entry script) and `strict` (throw when a visible section cannot be rendered).
 */
export function renderLandingDocument(content, opts = {}) {
  const site = content?.site || {};
  const assetBase = opts.assetBase ?? '/assets/';
  const scriptFile = opts.scriptFile ?? 'landing-interactions.mjs';
  const title = site.title || 'Landing page';
  const description = site.description || '';
  const canonical = safeUrl(site.canonicalUrl, '');
  const ogImage = absoluteUrl(site.ogImage, canonical);
  const favicon = safeUrl(site.favicon, '');
  const gtm = gtmSnippets(site.gtmId);
  const meta = (name, value, attr = 'name') => (value ? `<meta ${attr}="${name}" content="${esc(value)}">` : '');

  const head = [
    '<meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width,initial-scale=1">',
    `<title>${esc(title)}</title>`,
    meta('description', description),
    meta('robots', site.indexable ? 'index,follow' : 'noindex,nofollow'),
    canonical ? `<link rel="canonical" href="${esc(canonical)}">` : '',
    meta('og:type', 'website', 'property'),
    meta('og:title', title, 'property'),
    meta('og:description', description, 'property'),
    meta('og:image', ogImage, 'property'),
    meta('og:url', canonical, 'property'),
    meta('twitter:card', 'summary_large_image'),
    favicon ? `<link rel="icon" href="${esc(favicon)}">` : '',
    `<link rel="stylesheet" href="${esc(assetBase)}landing.css">`,
    `<style id="theme_vars">${buildThemeCss(site.theme)}</style>`,
    gtm.head,
  ].filter(Boolean).join('\n');

  return `<!doctype html>\n<html lang="${esc(site.lang || 'vi')}">\n<head>\n${head}\n</head>\n<body>\n${gtm.body}`
    + `${renderLandingBody(content, opts)}\n`
    + `<script type="application/json" id="landing_data">${jsonForScript(buildClientData(content))}</script>\n`
    + `<script type="module" src="${esc(assetBase + scriptFile)}"></script>\n</body>\n</html>\n`;
}
