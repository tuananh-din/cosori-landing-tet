/**
 * Render context + small markup helpers shared by every section renderer.
 * The context knows the products, which sections are visible, and (in the admin preview)
 * how to tag elements with `data-edit="<scope>|<field path>"` for click-to-edit.
 */
import { asList, asText, esc, escMultiline, linkAttrs, mediaSrc } from './html-escape-and-url-sanitizer.mjs';

/** Build the context for one render pass. `opts.editable` turns on data-edit attributes; `opts.strict` lets errors through. */
export function createRenderContext(content, opts = {}) {
  const sections = asList(content?.sections).filter(Boolean);
  const productList = asList(content?.products)
    .filter(Boolean)
    .map((product, index) => ({ ...product, index }));
  const enabled = sections.filter((s) => s.enabled !== false);
  const recipesSection = enabled.find((s) => s.type === 'recipes');
  const editable = Boolean(opts.editable);

  return {
    content,
    site: content?.site || {},
    sections,
    editable,
    strict: Boolean(opts.strict),
    productList,
    products: new Map(productList.map((p) => [p.id, p])),
    allSectionIds: new Set(sections.map((s) => s.id)),
    enabledIds: new Set(enabled.map((s) => s.id)),
    recipesAnchor: recipesSection ? recipesSection.id : null,
    /** `data-edit` attribute for the admin preview; empty string on the public page. */
    ed: (scope, rel) => (editable ? ` data-edit="${esc(`${scope}|${rel}`)}"` : ''),
  };
}

/** Attributes every section root carries: used for live-preview patching and click tracking. */
export function sectionAttrs(section) {
  return ` data-cms-section="${esc(section.id)}"`;
}

/** Shortcut: edit attribute bound to one section. */
export function sectionEditor(section, ctx) {
  return (rel) => ctx.ed(section.id, rel);
}

export function eyebrowHtml(text, edit = '') {
  return text ? `<small${edit}>${esc(text)}</small>` : '';
}

export function headingHtml(tag, text, edit = '') {
  return text ? `<${tag}${edit}>${esc(text)}</${tag}>` : '';
}

export function paragraphHtml(text, edit = '', className = '') {
  if (!text) return '';
  const cls = className ? ` class="${className}"` : '';
  return `<p${cls}${edit}>${escMultiline(text)}</p>`;
}

/** <img> markup or '' when the URL is empty/unsafe. `extra` = additional raw attributes. */
export function imageHtml(url, alt, extra = '') {
  const src = mediaSrc(url);
  return src ? `<img src="${esc(src)}" alt="${esc(alt)}"${extra}>` : '';
}

/** CTA buttons (`{label, href, style, trackingId}`) → `<a class="btn">`; `editFor(i)` adds edit attrs. */
export function buttonsHtml(buttons, editFor = () => '') {
  return asList(buttons)
    .map((button, i) => {
      if (!button?.label) return '';
      const style = button.style === 'line' ? ' line' : '';
      const placement = button.trackingId ? ` data-placement="${esc(button.trackingId)}"` : '';
      return `<a class="btn${style}"${linkAttrs(button.href)}${placement}${editFor(i)}>${esc(button.label)}</a>`;
    })
    .join('');
}

/** True when `href` is "#id" of a section that exists but is hidden (nav links to it are dropped). */
export function isHiddenSectionAnchor(href, ctx) {
  const value = asText(href);
  if (!value.startsWith('#') || value.length < 2) return false;
  const id = value.slice(1);
  return ctx.allSectionIds.has(id) && !ctx.enabledIds.has(id);
}
