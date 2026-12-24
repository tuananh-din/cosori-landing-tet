/**
 * Repeatable "list" field: collapsible (or inline) items, drag-and-drop + up/down reordering,
 * duplicate, delete with undo toast (or a confirm when def.deleteWarning returns a message).
 * Open/closed state of items survives panel re-renders.
 */
import { asList, asText } from '../shared/html-escape-and-url-sanitizer.mjs';
import { confirmDialog, h, iconButton, undoToast } from './admin-dom-helpers.mjs';
import { icon } from './admin-icons.mjs';
import { getAt, setAt } from './admin-object-paths.mjs';
import { registerField, renderFields } from './admin-form-registry.mjs';
import { makeSortable } from './admin-sortable.mjs';

const expanded = new Set();

/** Re-key remembered open items after reorder/insert/delete. mapIndex(old) → new index or -1. */
function remapExpanded(listPath, mapIndex) {
  const prefix = `${listPath}.`;
  const moved = [];
  for (const p of [...expanded]) {
    if (!p.startsWith(prefix)) continue;
    expanded.delete(p);
    const [index, ...rest] = p.slice(prefix.length).split('.');
    const next = mapIndex(Number(index));
    if (next >= 0) moved.push([listPath, next, ...rest].join('.'));
  }
  moved.forEach((p) => expanded.add(p));
}

function itemTitle(def, item, index) {
  const raw = typeof def.itemLabel === 'function' ? def.itemLabel(item, index) : item?.[def.itemLabel || 'label'];
  return asText(raw).trim() || `${def.itemName || 'Mục'} ${index + 1}`;
}

function moveItem(listPath, from, to, ctx) {
  const list = ctx.store.get(listPath);
  if (!Array.isArray(list) || to < 0 || to >= list.length || from === to) return;
  remapExpanded(listPath, (i) => {
    if (i === from) return to;
    if (from < to && i > from && i <= to) return i - 1;
    if (from > to && i >= to && i < from) return i + 1;
    return i;
  });
  ctx.store.mutate((content) => {
    const items = getAt(content, listPath);
    items.splice(to, 0, items.splice(from, 1)[0]);
  }, { path: listPath });
}

function insertItem(listPath, index, item, ctx) {
  remapExpanded(listPath, (i) => (i >= index ? i + 1 : i));
  expanded.add(`${listPath}.${index}`);
  ctx.store.mutate((content) => {
    let items = getAt(content, listPath);
    if (!Array.isArray(items)) {
      items = [];
      setAt(content, listPath, items);
    }
    items.splice(index, 0, item);
  }, { path: listPath });
  ctx.focusPath(`${listPath}.${index}`);
}

async function removeItem(def, listPath, index, ctx) {
  const item = ctx.store.get(`${listPath}.${index}`);
  const title = itemTitle(def, item, index);
  const warning = def.deleteWarning?.(item, ctx);
  if (warning && !(await confirmDialog({ title: `Xóa "${title}"?`, message: warning, confirmLabel: 'Xóa', danger: true }))) return;
  remapExpanded(listPath, (i) => (i === index ? -1 : i > index ? i - 1 : i));
  ctx.store.mutate((content) => {
    getAt(content, listPath).splice(index, 1);
    def.onRemove?.(content, item);
  }, { path: listPath });
  undoToast(ctx.store, `Đã xóa "${title}".`);
}

function itemActions(def, listPath, index, count, ctx) {
  const atMax = Boolean(def.max && count >= def.max);
  const opts = (extra = {}) => ({ stop: true, ...extra });
  return h('span', { class: 'item-actions' },
    iconButton('up', 'Chuyển lên', () => moveItem(listPath, index, index - 1, ctx), opts({ disabled: index === 0 })),
    iconButton('down', 'Chuyển xuống', () => moveItem(listPath, index, index + 1, ctx), opts({ disabled: index === count - 1 })),
    def.inline || def.duplicable === false ? null : iconButton('copy', 'Nhân bản', () => {
      const copy = structuredClone(ctx.store.get(`${listPath}.${index}`));
      insertItem(listPath, index + 1, def.prepareCopy ? def.prepareCopy(copy, ctx) : copy, ctx);
    }, opts({ disabled: atMax })),
    iconButton('trash', 'Xóa', () => removeItem(def, listPath, index, ctx), opts({ disabled: Boolean(def.min && count <= def.min), variant: 'danger' })));
}

function itemElement(def, listPath, index, item, count, ctx) {
  const itemPath = `${listPath}.${index}`;
  const handle = h('span', { class: 'drag-handle', title: 'Kéo để sắp xếp' }, icon('drag'));
  if (def.inline) {
    return h('div', { class: 'list-item list-item-inline sortable-item', 'data-item-path': itemPath },
      handle, h('div', { class: 'inline-fields' }, renderFields(def.fields, itemPath, ctx)), itemActions(def, listPath, index, count, ctx));
  }
  const label = h('span', { class: 'item-title', text: itemTitle(def, item, index) });
  const details = h('details', { class: 'list-item sortable-item', 'data-item-path': itemPath, open: expanded.has(itemPath) },
    h('summary', {}, handle, label, itemActions(def, listPath, index, count, ctx)),
    h('div', { class: 'item-body' }, renderFields(def.fields, itemPath, ctx)));
  details.addEventListener('toggle', () => (details.open ? expanded.add(itemPath) : expanded.delete(itemPath)));
  const relabel = () => { label.textContent = itemTitle(def, ctx.store.get(itemPath), index); };
  details.addEventListener('input', relabel);
  details.addEventListener('change', relabel);
  return details;
}

registerField('list', (def, path, ctx) => {
  const items = asList(ctx.store.get(path));
  const listEl = h('div', { class: 'list-items' }, items.map((item, i) => itemElement(def, path, i, item, items.length, ctx)));
  makeSortable(listEl, { onMove: (from, to) => moveItem(path, from, to, ctx) });
  const add = h('button', {
    type: 'button',
    class: 'btn btn-small btn-add',
    disabled: Boolean(def.max && items.length >= def.max),
    onClick: () => {
      const { length } = asList(ctx.store.get(path));
      const item = typeof def.newItem === 'function' ? def.newItem(ctx) : structuredClone(def.newItem ?? {});
      insertItem(path, length, item, ctx);
    },
  }, icon('plus'), def.addLabel || 'Thêm mục');
  return h('div', { class: 'field field-list', 'data-path': path },
    h('div', { class: 'list-head' },
      h('span', { class: 'field-label', text: def.label }),
      h('span', { class: 'list-count', text: def.max ? `${items.length}/${def.max}` : String(items.length) })),
    def.help ? h('p', { class: 'field-help', text: def.help }) : null,
    items.length ? listEl : h('p', { class: 'list-empty', text: def.emptyText || 'Chưa có mục nào.' }),
    add);
});
