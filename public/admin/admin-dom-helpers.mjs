/**
 * Tiny DOM toolkit for the admin (no framework): element builder, toasts, modal / confirm /
 * prompt dialogs, formatters, slugs and JSON download.
 */
import { asText } from '../shared/html-escape-and-url-sanitizer.mjs';
import { icon } from './admin-icons.mjs';

const PROP_KEYS = new Set(['value', 'checked', 'disabled', 'selected', 'open', 'hidden', 'readOnly', 'multiple', 'muted']);

/** h('button', { class, text, onClick, 'aria-label': … }, ...children) → HTMLElement. */
export function h(tag, props, ...children) {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(props || {})) {
    if (value === undefined || value === null || value === false) continue;
    if (key === 'class') el.className = value;
    else if (key === 'text') el.textContent = asText(value);
    else if (key === 'dataset') Object.assign(el.dataset, value);
    else if (key.startsWith('on') && typeof value === 'function') el.addEventListener(key.slice(2).toLowerCase(), value);
    else if (PROP_KEYS.has(key)) el[key] = value;
    else el.setAttribute(key, value === true ? '' : String(value));
  }
  return append(el, children);
}

export function append(parent, children) {
  for (const child of [children].flat(Infinity)) {
    if (child === undefined || child === null || child === false || child === '') continue;
    parent.append(child instanceof Node ? child : asText(child));
  }
  return parent;
}

export function iconButton(name, label, onClick, { disabled = false, variant = '', stop = false } = {}) {
  return h('button', {
    type: 'button', class: variant ? `icon-btn icon-btn-${variant}` : 'icon-btn', title: label, 'aria-label': label, disabled,
    onClick: (event) => {
      if (stop) { event.preventDefault(); event.stopPropagation(); }
      onClick(event);
    },
  }, icon(name));
}

export function panelHeader(title, description, ...extra) {
  return h('div', { class: 'panel-header' }, h('h2', { text: title }), description ? h('p', { class: 'panel-desc', text: description }) : null, extra);
}

/** Toast message; the region is a manual popover so it stays above open modal dialogs. */
export function toast(message, type = 'info', { timeout = 4500, action } = {}) {
  const region = document.getElementById('toasts');
  const el = h('div', { class: `toast toast-${type}`, role: type === 'error' ? 'alert' : 'status' }, h('span', { class: 'toast-text', text: message }));
  const remove = () => {
    el.remove();
    if (!region.children.length && region.showPopover && region.matches(':popover-open')) region.hidePopover();
  };
  if (action) el.append(h('button', { type: 'button', class: 'toast-action', text: action.label, onClick: () => { action.onClick(); remove(); } }));
  el.append(h('button', { type: 'button', class: 'toast-close', 'aria-label': 'Đóng thông báo', text: '×', onClick: remove }));
  region.append(el);
  if (region.showPopover) {
    if (region.matches(':popover-open')) region.hidePopover();
    region.showPopover();
  }
  if (timeout) setTimeout(remove, timeout);
  return Object.assign(el, { dismiss: remove });
}

/** Toast offering to undo the edit just made. Any later edit closes it, so it cannot undo the wrong one. */
export function undoToast(store, message, type = 'info') {
  const el = toast(message, type, { timeout: 7000, action: { label: 'Hoàn tác', onClick: () => store.undo() } });
  const off = store.on('content', () => { off(); el.dismiss(); });
}

/** Modal <dialog>; resolves with the clicked button's value (null when closed). */
export function modal({ title, body, buttons = [], size = '', onOpen }) {
  return new Promise((resolve) => {
    const dialog = h('dialog', { class: size ? `modal modal-${size}` : 'modal', 'aria-label': title });
    let settled = false;
    const close = (value = null) => {
      if (settled) return;
      settled = true;
      dialog.close();
      dialog.remove();
      resolve(value);
    };
    append(dialog, [ // helper skips null (native append would print "null")
      h('div', { class: 'modal-head' }, h('h2', { text: title }), iconButton('close', 'Đóng', () => close(null))),
      h('div', { class: 'modal-body' }, body),
      buttons.length ? h('div', { class: 'modal-foot' }, buttons.map((b) => h('button', {
        type: 'button', class: b.variant ? `btn btn-${b.variant}` : 'btn', onClick: () => close(b.value),
      }, b.label))) : null,
    ]);
    dialog.addEventListener('cancel', (event) => { event.preventDefault(); close(null); });
    document.body.append(dialog);
    dialog.showModal();
    onOpen?.(dialog, close);
  });
}

/** Close every open dialog without an answer, as Esc does. */
export const cancelDialogs = () => document.querySelectorAll('dialog[open]').forEach((dialog) => dialog.dispatchEvent(new Event('cancel')));

export function confirmDialog({ title, message, confirmLabel = 'Đồng ý', danger = false }) {
  return modal({
    title,
    body: h('p', { text: message }),
    buttons: [{ label: 'Hủy', value: false }, { label: confirmLabel, value: true, variant: danger ? 'danger' : 'primary' }],
  }).then(Boolean);
}

/** One-line input dialog. validate(value) returns an error message or ''. */
export function promptDialog({ title, label, value = '', hint = '', confirmLabel = 'Lưu', validate = () => '' }) {
  const input = h('input', { type: 'text', spellcheck: 'false', value });
  const error = h('p', { class: 'field-warning', hidden: true });
  const cancel = h('button', { type: 'button', class: 'btn' }, 'Hủy');
  const form = h('form', { class: 'prompt-form' },
    h('label', { class: 'field-label' }, label, input),
    hint ? h('p', { class: 'field-help', text: hint }) : null,
    error,
    h('div', { class: 'modal-foot' }, cancel, h('button', { type: 'submit', class: 'btn btn-primary' }, confirmLabel)));
  return modal({
    title,
    body: form,
    onOpen: (_dialog, close) => {
      input.focus();
      input.select();
      cancel.addEventListener('click', () => close(null));
      form.addEventListener('submit', (event) => {
        event.preventDefault();
        const message = validate(input.value.trim());
        if (message) { error.textContent = message; error.hidden = false; return; }
        close(input.value.trim());
      });
    },
  });
}

export function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1048576) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / 1048576).toFixed(1)} MB`;
}

export function formatDateTime(iso) {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? '' : new Intl.DateTimeFormat('vi-VN', { dateStyle: 'medium', timeStyle: 'short' }).format(date);
}

/** "Ưu đãi Tết" → "uu-dai-tet" */
export function slugify(text) {
  return asText(text).normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/đ/g, 'd')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 48).replace(/-+$/, '');
}

export function uniqueSlug(text, taken, fallback = 'muc') {
  const base = slugify(text) || fallback;
  let id = base;
  for (let n = 2; taken.has(id); n += 1) id = `${base}-${n}`;
  return id;
}

export function downloadJson(filename, data) {
  const url = URL.createObjectURL(new Blob([`${JSON.stringify(data, null, 2)}\n`], { type: 'application/json' }));
  const link = h('a', { href: url, download: filename });
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
