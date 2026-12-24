/**
 * Basic field types: text, textarea, url, number, toggle, select, product pickers,
 * recipe-group picker, colour, read-only value, note, custom element and collapsible group.
 */
import { asList, asText, safeColor, safeUrl } from '../shared/html-escape-and-url-sanitizer.mjs';
import { h } from './admin-dom-helpers.mjs';
import { fieldId, fieldShell, registerField, renderFields } from './admin-form-registry.mjs';

const groupOpenState = new Map(); // "path::label" → open (keeps groups open across re-renders)

/** Live "52 ký tự · độ dài tốt" hint for SEO-sensitive texts. def.counter = [idealMin, idealMax]. */
function counterEl(def, input) {
  if (!def.counter) return null;
  const [min, max] = def.counter;
  const words = { empty: 'chưa nhập', short: 'hơi ngắn', long: 'quá dài, dễ bị cắt', good: 'độ dài tốt' };
  const el = h('p', { class: 'field-counter' });
  const update = () => {
    const n = input.value.trim().length;
    const state = n === 0 ? 'empty' : n < min ? 'short' : n > max ? 'long' : 'good';
    el.textContent = `${n} ký tự · ${words[state]} (nên ${min}–${max})`;
    el.dataset.state = state;
  };
  input.addEventListener('input', update);
  update();
  return el;
}

function patternWarning(def, input) {
  if (!def.pattern) return null;
  const el = h('p', { class: 'field-warning', text: def.patternMessage || 'Giá trị chưa đúng định dạng.' });
  const update = () => { const v = input.value.trim(); el.hidden = !v || def.pattern.test(v); };
  input.addEventListener('input', update);
  update();
  return el;
}

function autoGrow(textarea) {
  const grow = () => {
    textarea.style.height = 'auto';
    textarea.style.height = `${textarea.scrollHeight + 2}px`;
  };
  textarea.addEventListener('input', grow);
  requestAnimationFrame(grow);
}

function textField(def, path, ctx, multiline) {
  const id = fieldId();
  const value = asText(ctx.store.get(path));
  const input = multiline
    ? h('textarea', { id, rows: def.rows || 3, 'data-path': path, placeholder: def.placeholder, value })
    : h('input', { id, type: 'text', 'data-path': path, placeholder: def.placeholder, maxlength: def.maxLength, value });
  input.addEventListener('input', () => ctx.store.set(path, def.trim ? input.value.trim() : input.value));
  if (multiline) autoGrow(input);
  return fieldShell(def, input, { id, extra: [counterEl(def, input), patternWarning(def, input)] });
}

registerField('text', (def, path, ctx) => textField(def, path, ctx, false));
registerField('textarea', (def, path, ctx) => textField(def, path, ctx, true));

registerField('url', (def, path, ctx) => {
  const id = fieldId();
  const input = h('input', {
    id, type: 'text', inputmode: 'url', spellcheck: 'false', list: 'cms-anchor-list', 'data-path': path,
    placeholder: def.placeholder || 'https://… hoặc #id-khoi', value: asText(ctx.store.get(path)),
  });
  const warning = h('p', { class: 'field-warning', hidden: true });
  const check = () => {
    const v = input.value.trim();
    let message = '';
    if (v && safeUrl(v, null) === null) message = 'Liên kết không hợp lệ: chỉ dùng http(s)://, mailto:, tel: hoặc #id-khối.';
    else if (/^#./.test(v) && !ctx.anchorExists(v.slice(1))) message = `Trang chưa có khối nào mang id "${v.slice(1)}".`;
    warning.textContent = message;
    warning.hidden = !message;
  };
  input.addEventListener('input', () => { ctx.store.set(path, input.value.trim()); check(); });
  check();
  return fieldShell(def, input, { id, extra: warning });
});

registerField('number', (def, path, ctx) => {
  const id = fieldId();
  const input = h('input', {
    id, type: 'number', min: def.min, max: def.max, step: def.step || 1, 'data-path': path, value: asText(ctx.store.get(path)),
  });
  input.addEventListener('input', () => ctx.store.set(path, input.value === '' ? '' : Number(input.value)));
  return fieldShell(def, input, { id });
});

registerField('toggle', (def, path, ctx) => {
  const id = fieldId();
  const current = ctx.store.get(path);
  const input = h('input', { id, type: 'checkbox', class: 'switch', 'data-path': path, checked: current === undefined ? Boolean(def.default) : Boolean(current) });
  input.addEventListener('change', () => ctx.store.set(path, input.checked, { structural: Boolean(def.structural) }));
  return h('div', { class: 'field field-toggle' },
    h('label', { class: 'toggle-row', for: id }, input, h('span', { text: def.label })),
    def.help ? h('p', { class: 'field-help', text: def.help }) : null);
});

function selectField(def, path, ctx, options) {
  const id = fieldId();
  const current = asText(ctx.store.get(path));
  const select = h('select', { id, 'data-path': path },
    options.map((o) => h('option', { value: asText(o.value), selected: asText(o.value) === current, text: o.label })));
  if (current && !options.some((o) => asText(o.value) === current)) {
    select.prepend(h('option', { value: current, selected: true, text: `${current} (không còn tồn tại)` }));
  }
  select.addEventListener('change', () => ctx.store.set(path, select.value));
  return fieldShell(def, select, { id });
}

registerField('select', (def, path, ctx) => selectField(def, path, ctx, typeof def.options === 'function' ? def.options(ctx) : def.options));

registerField('product', (def, path, ctx) => selectField(def, path, ctx, [
  { value: '', label: def.emptyLabel || '— Không chọn —' },
  ...ctx.store.content.products.map((p) => ({ value: p.id, label: asText(p.name) || p.id })),
]));

registerField('recipeGroup', (def, path, ctx) => {
  const recipes = ctx.store.content.sections.find((s) => s.type === 'recipes');
  const groups = asList(recipes?.data?.groups).filter((g) => asText(g?.id));
  return selectField(def, path, ctx, [
    { value: '', label: def.emptyLabel || '— Không chọn —' },
    ...groups.map((g) => ({ value: g.id, label: asText(g.label) || g.id })),
  ]);
});

/** Multi product picker (array of ids). Newly ticked products are appended at the end. */
registerField('products', (def, path, ctx) => {
  const selected = () => asList(ctx.store.get(path));
  const box = h('div', { class: 'checklist', 'data-path': path });
  for (const product of ctx.store.content.products) {
    const input = h('input', { type: 'checkbox', checked: selected().includes(product.id) });
    input.addEventListener('change', () => {
      const rest = selected().filter((id) => id !== product.id);
      ctx.store.set(path, input.checked ? [...rest, product.id] : rest);
    });
    box.append(h('label', { class: 'check-row' }, input, h('span', { text: asText(product.name) || product.id })));
  }
  if (!ctx.store.content.products.length) box.append(h('p', { class: 'field-help', text: 'Chưa có sản phẩm. Thêm ở tab Sản phẩm.' }));
  return fieldShell(def, box);
});

registerField('color', (def, path, ctx) => {
  const id = fieldId();
  const value = asText(ctx.store.get(path));
  const valid = safeColor(value, '');
  const picker = h('input', { type: 'color', 'aria-label': def.label, value: valid.length === 7 ? valid.toLowerCase() : '#000000' });
  const text = h('input', { id, type: 'text', class: 'color-text', spellcheck: 'false', maxlength: 9, 'data-path': path, value });
  picker.addEventListener('input', () => { text.value = picker.value; ctx.store.set(path, picker.value); });
  text.addEventListener('input', () => {
    const v = text.value.trim();
    if (!safeColor(v, '')) return;
    ctx.store.set(path, v);
    if (v.length === 7) picker.value = v.toLowerCase();
  });
  return fieldShell(def, h('div', { class: 'color-row' }, picker, text), { id });
});

registerField('readonly', (def, path, ctx) => fieldShell(def, h('code', { class: 'readonly-value', 'data-path': path, text: asText(ctx.store.get(path)) })));

registerField('note', (def) => h('p', { class: 'field-note', text: def.text }));

registerField('custom', (def, path, ctx) => def.render(ctx, path));

registerField('group', (def, path, ctx) => {
  const stateKey = `${path}::${def.label}`;
  const details = h('details', { class: 'field-group', open: groupOpenState.get(stateKey) ?? !def.collapsed },
    h('summary', { text: def.label }),
    h('div', { class: 'field-group-body' }, def.help ? h('p', { class: 'field-help', text: def.help }) : null, renderFields(def.fields, path, ctx)));
  details.addEventListener('toggle', () => groupOpenState.set(stateKey, details.open));
  return details;
});
