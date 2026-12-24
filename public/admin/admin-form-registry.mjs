/**
 * Schema-driven form engine: field types register a renderer; schemas are arrays of
 * { type, key, label, … }. Inputs carry data-path (absolute content path) for click-to-edit.
 */
import { h } from './admin-dom-helpers.mjs';
import { joinPath } from './admin-object-paths.mjs';

const RENDERERS = new Map();
let nextId = 0;

export function registerField(type, render) {
  RENDERERS.set(type, render);
}

export const fieldId = () => `field-${++nextId}`;

export function renderField(def, basePath, ctx) {
  const render = RENDERERS.get(def.type);
  if (!render) {
    console.warn(`[admin] Unknown field type "${def.type}"`);
    return null;
  }
  return render(def, def.key ? joinPath(basePath, def.key) : basePath, ctx);
}

export function renderFields(defs, basePath, ctx) {
  return defs.map((def) => renderField(def, basePath, ctx)).filter(Boolean);
}

/** Label + control + extras + help text. */
export function fieldShell(def, control, { id, extra } = {}) {
  return h('div', { class: `field field-${def.type}` },
    def.label ? h('label', { class: 'field-label', for: id }, def.label) : null,
    control,
    extra,
    def.help ? h('p', { class: 'field-help', text: def.help }) : null);
}

/**
 * Focus the input for `path` (or its closest ancestor that has a control), opening collapsed
 * groups / list items on the way, then scroll it into view and flash it.
 */
export function focusFieldByPath(root, path) {
  let current = String(path || '');
  let target = null;
  while (current && !target) {
    const value = CSS.escape(current);
    target = root.querySelector(`[data-path="${value}"], [data-item-path="${value}"]`);
    if (!target) current = current.includes('.') ? current.slice(0, current.lastIndexOf('.')) : '';
  }
  if (!target) return false;
  for (let details = target.closest('details'); details; details = details.parentElement?.closest('details')) {
    details.open = true;
  }
  const focusable = target.matches('input, textarea, select')
    ? target
    : target.querySelector('input:not([type=hidden]), textarea, select') || target.querySelector('button');
  target.scrollIntoView({ block: 'center', behavior: 'smooth' });
  focusable?.focus({ preventScroll: true });
  const flash = target.closest('.field, .list-item') || target;
  flash.classList.remove('flash');
  void flash.offsetWidth; // restart the CSS animation
  flash.classList.add('flash');
  return true;
}
