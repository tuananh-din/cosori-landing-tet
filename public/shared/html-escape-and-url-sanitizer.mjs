/**
 * Escaping & sanitizing helpers shared by the server renderer, the admin preview iframe
 * and the public landing scripts. Every CMS string goes through these before reaching HTML.
 */

const HTML_ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const ALLOWED_SCHEMES = new Set(['http', 'https', 'mailto', 'tel']);
// Control characters + space (0x00-0x20, 0x7F): browsers ignore them inside a URL scheme.
const URL_IGNORED_CHARS = /[\x00-\x20\x7f]+/g;
// U+2028 / U+2029 are line terminators in older JS engines: escape them inside inline JSON.
const LINE_SEPARATORS = new RegExp(`[${String.fromCharCode(0x2028, 0x2029)}]`, 'g');

/** Text of a CMS field, or '' when it holds a list or object (a hand-edited backup may contain anything). */
export const asText = (value) => (value === undefined || typeof value === 'object' ? '' : String(value));

/** A list field, or [] when it holds anything else. */
export const asList = (value) => (Array.isArray(value) ? value : []);

/** Escape any value for safe use in HTML text or a quoted attribute. */
export function esc(value) {
  return asText(value).replace(/[&<>"']/g, (ch) => HTML_ESCAPES[ch]);
}

/** Escape text and keep the author's line breaks as <br>. */
export function escMultiline(value) {
  return esc(value).replace(/\r?\n/g, '<br>');
}

/**
 * Return the URL when it is safe to put in href/src, otherwise `fallback`.
 * Allows http(s), mailto, tel, #anchors and relative paths; blocks javascript:, data:, vbscript:…
 */
export function safeUrl(value, fallback = '#') {
  const raw = asText(value).trim();
  if (!raw) return fallback;
  const scheme = /^([a-z][a-z0-9+.-]*):/i.exec(raw.replace(URL_IGNORED_CHARS, ''));
  if (scheme && !ALLOWED_SCHEMES.has(scheme[1].toLowerCase())) return fallback;
  return raw;
}

/** True for absolute http(s) links (opened in a new tab). */
export function isExternalUrl(value) {
  return /^https?:\/\//i.test(asText(value).trim());
}

/** href + target/rel attributes for a link (external links open in a new tab). */
export function linkAttrs(url) {
  const href = safeUrl(url);
  const external = isExternalUrl(href) ? ' target="_blank" rel="noopener"' : '';
  return ` href="${esc(href)}"${external}`;
}

/** `src` attribute value for media, or '' when unsafe/empty. */
export function mediaSrc(url) {
  return safeUrl(url, '');
}

/** tel: link from a display phone number ("1900 633 353" → "tel:1900633353"). */
export function telHref(phone) {
  const digits = asText(phone).replace(/[^\d+]/g, '');
  return digits ? `tel:${digits}` : '#';
}

/** Hex colour (#rgb, #rrggbb, #rrggbbaa) or the fallback. */
export function safeColor(value, fallback) {
  const color = asText(value).trim();
  return /^#(?:[0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(color) ? color : fallback;
}

/** Look up a fixed map by a CMS value; keys such as "constructor" never reach Object.prototype. */
export function pickOwn(map, key) {
  const name = asText(key);
  return Object.prototype.hasOwnProperty.call(map, name) ? map[name] : undefined;
}

/** Section / product ids are lowercase slugs: used as HTML ids and anchors. */
export function isSlug(value) {
  return /^[a-z0-9][a-z0-9-]{0,62}$/.test(asText(value));
}

/** JSON safe to inline inside <script type="application/json"> (no "</script>" break-out). */
export function jsonForScript(data) {
  // Emit JSON unicode escapes (backslash + "u" + 4 hex digits); JSON.parse turns them back.
  const unicodeEscape = (ch) => `\\u${ch.charCodeAt(0).toString(16).padStart(4, '0')}`;
  return JSON.stringify(data).replace(/</g, unicodeEscape).replace(LINE_SEPARATORS, unicodeEscape);
}
