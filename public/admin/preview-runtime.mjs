/**
 * Runs inside the admin preview iframe (preview.html). Renders the draft with the shared landing
 * renderer — patching only the sections whose data changed — keeps the landing interactions alive
 * and implements click-to-edit. Talks to the admin page through same-origin postMessage only.
 */
import { asList } from '../shared/html-escape-and-url-sanitizer.mjs';
import { buildClientData, renderLandingBody, renderSectionById } from '../shared/landing-page-renderer.mjs';
import { buildThemeCss } from '../shared/landing-theme-css.mjs';
import { initLanding, refreshLanding } from '../assets/landing-interactions.mjs';

const RENDER_OPTS = { editable: true };
const FLASH_MS = 1300;
let previous = null;
let interactive = false;
let selectMode = true;
let hovered = null;

const send = (type, payload = {}) => window.parent.postMessage({ type, ...payload }, location.origin);
const sectionEl = (id) => document.querySelector(`[data-cms-section="${CSS.escape(id)}"]`);
const isVisible = (el) => el.getClientRects().length > 0;
const editTarget = (el) => el.closest('[data-edit]') || el.closest('[data-cms-section]');

function splitKey(key) {
  const at = key.indexOf('|');
  return at < 0 ? [key, ''] : [key.slice(0, at), key.slice(at + 1)];
}

/** What a render depends on. Theme changes only touch CSS variables (cheap while dragging colours). */
function signatures(content) {
  const { theme, ...site } = content?.site || {};
  const sections = asList(content?.sections);
  return {
    global: JSON.stringify([site, content?.products]),
    order: JSON.stringify(sections.map((s) => [s.id, s.type, s.enabled !== false])),
    // Hidden sections are left out: editing one changes nothing on the page.
    sections: new Map(sections.filter((s) => s.enabled !== false).map((s) => [s.id, JSON.stringify(s.data)])),
  };
}

/** Reveal animations are skipped in the preview (no replay/flicker on every keystroke). */
function markSeen(root) {
  root.querySelectorAll('[data-animate]').forEach((el) => el.classList.add('seen'));
}

/** Remember which section sits at the top of the viewport so a full re-render does not jump. */
function scrollAnchor() {
  const el = [...document.querySelectorAll('[data-cms-section]')].find((s) => s.getBoundingClientRect().bottom > 0);
  return { id: el?.dataset.cmsSection, top: el?.getBoundingClientRect().top ?? 0, y: window.scrollY };
}

function fullRender(content) {
  const anchor = scrollAnchor();
  document.body.innerHTML = renderLandingBody(content, RENDER_OPTS);
  markSeen(document.body);
  const el = anchor.id && sectionEl(anchor.id);
  if (el) window.scrollBy({ top: el.getBoundingClientRect().top - anchor.top, behavior: 'instant' });
  else window.scrollTo({ top: anchor.y, behavior: 'instant' });
}

/** Replace changed sections in place; false when the page structure no longer matches. */
function patchSections(content, ids) {
  for (const id of ids) {
    const current = sectionEl(id);
    const html = renderSectionById(content, id, RENDER_OPTS);
    if (!current || !html) return false;
    const template = document.createElement('template');
    template.innerHTML = html;
    markSeen(template.content);
    current.replaceWith(template.content);
  }
  return true;
}

function render(content) {
  const next = signatures(content);
  document.getElementById('theme_vars').textContent = buildThemeCss(content?.site?.theme);
  const sameShape = previous && next.global === previous.global && next.order === previous.order;
  const changed = sameShape ? [...next.sections.keys()].filter((id) => next.sections.get(id) !== previous.sections.get(id)) : null;
  previous = next;
  if (changed && !changed.length) return;
  if (!changed || !patchSections(content, changed)) fullRender(content);
  hovered = null;
  const data = buildClientData(content);
  if (interactive) refreshLanding(data);
  else {
    initLanding({ data, root: document, preview: true });
    interactive = true;
  }
}

function flash(elements) {
  for (const el of elements) {
    el.classList.add('cms-flash');
    setTimeout(() => el.classList.remove('cms-flash'), FLASH_MS);
  }
}

/** Highlight the element(s) bound to a field: exact key, then descendants, then parent paths. */
function highlight({ scope = '', rel = '' }) {
  const parts = String(rel).split('.').filter(Boolean);
  let found = [];
  for (let n = parts.length; n > 0 && !found.length; n -= 1) {
    const key = CSS.escape(`${scope}|${parts.slice(0, n).join('.')}`);
    found = [...document.querySelectorAll(`[data-edit="${key}"]`)].filter(isVisible);
    if (!found.length) found = [...document.querySelectorAll(`[data-edit^="${key}."]`)].filter(isVisible).slice(0, 1);
  }
  if (!found.length && !scope.startsWith('@')) found = [sectionEl(scope)].filter(Boolean);
  if (!found.length) return;
  const rect = found[0].getBoundingClientRect();
  if (rect.bottom < 90 || rect.top > window.innerHeight - 40) found[0].scrollIntoView({ block: 'center', behavior: 'smooth' });
  flash(found);
}

function scrollToSection(id) {
  const el = id && sectionEl(id);
  if (!el) return;
  if (el.matches('.site-header')) window.scrollTo({ top: 0, behavior: 'smooth' });
  else el.scrollIntoView({ block: 'start', behavior: 'smooth' });
}

function setSelectMode(on) {
  selectMode = on;
  document.documentElement.classList.toggle('cms-select', on);
  hovered?.classList.remove('cms-hover');
  hovered = null;
}

// Click-to-edit (capture phase, so landing actions do not run) and blocking of outbound links.
window.addEventListener('click', (event) => {
  const target = event.target instanceof Element ? event.target : null;
  if (!target) return;
  if (selectMode) {
    const el = editTarget(target);
    if (!el) return;
    event.preventDefault();
    event.stopPropagation();
    const [scope, rel] = el.dataset.edit ? splitKey(el.dataset.edit) : [el.dataset.cmsSection, ''];
    flash([el]);
    send('cms:select', { scope, rel });
    return;
  }
  const link = target.closest('a[href]');
  if (link && !link.getAttribute('href').startsWith('#')) {
    event.preventDefault();
    send('cms:blocked-link', { href: link.href });
  }
}, true);

document.addEventListener('mouseover', (event) => {
  if (!selectMode) return;
  const el = event.target instanceof Element ? editTarget(event.target) : null;
  if (el === hovered) return;
  hovered?.classList.remove('cms-hover');
  hovered = el;
  el?.classList.add('cms-hover');
});
document.documentElement.addEventListener('mouseleave', () => {
  hovered?.classList.remove('cms-hover');
  hovered = null;
});

window.addEventListener('message', (event) => {
  if (event.origin !== location.origin || event.source !== window.parent) return;
  const msg = event.data || {};
  try {
    if (msg.type === 'cms:render') render(msg.content);
    else if (msg.type === 'cms:select-mode') setSelectMode(Boolean(msg.enabled));
    else if (msg.type === 'cms:highlight') highlight(msg);
    else if (msg.type === 'cms:scroll-to') scrollToSection(msg.sectionId);
  } catch (err) {
    console.error('[preview]', err);
  }
});

document.documentElement.classList.add('cms-preview');
if (window.parent === window) {
  document.body.textContent = 'Trang xem trước chỉ hoạt động bên trong trang quản trị /admin/.';
} else {
  setSelectMode(true);
  send('cms:preview-ready');
}
