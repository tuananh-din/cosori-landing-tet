/**
 * Media field: thumbnail, "Chọn ảnh/video" (library · upload · URL picker), clear button,
 * raw URL input and an optional alt-text input stored next to it (e.g. image + imageAlt).
 */
import { asText, mediaSrc } from '../shared/html-escape-and-url-sanitizer.mjs';
import { h } from './admin-dom-helpers.mjs';
import { icon } from './admin-icons.mjs';
import { fieldId, fieldShell, registerField, renderField } from './admin-form-registry.mjs';
import { toLibraryPath } from './admin-media-localize.mjs';
import { parentPath } from './admin-object-paths.mjs';

const isVideoUrl = (url) => /\.(mp4|webm)([?#]|$)/i.test(url);

function thumbnail(url, kind) {
  const src = mediaSrc(url);
  if (!src) {
    return h('span', { class: 'media-empty' }, icon(kind === 'video' ? 'video' : 'image'), kind === 'video' ? 'Chưa có video' : 'Chưa có ảnh');
  }
  if (kind === 'video' || isVideoUrl(src)) return h('video', { src, muted: true, preload: 'metadata', playsinline: true });
  return h('img', { src, alt: '', loading: 'lazy' });
}

registerField('media', (def, path, ctx) => {
  const id = fieldId();
  const kind = def.accept || 'image';
  const preview = h('div', { class: 'media-thumb' });
  const input = h('input', {
    id, type: 'text', spellcheck: 'false', 'data-path': path, value: asText(ctx.store.get(path)),
    placeholder: kind === 'video' ? 'URL video (.mp4) hoặc chọn từ thư viện' : 'URL ảnh hoặc chọn từ thư viện',
  });
  const paint = () => preview.replaceChildren(thumbnail(input.value.trim(), kind));
  const setValue = (value) => {
    input.value = value;
    ctx.store.set(path, value);
    paint();
  };
  input.addEventListener('input', () => { ctx.store.set(path, toLibraryPath(input.value.trim())); paint(); });
  input.addEventListener('change', () => { input.value = asText(ctx.store.get(path)); });
  paint();

  const pick = h('button', {
    type: 'button',
    class: 'btn btn-small',
    onClick: async () => {
      const url = await ctx.openMediaPicker({ accept: kind, current: input.value.trim() });
      if (url) setValue(url);
    },
  }, icon(kind === 'video' ? 'video' : 'image'), kind === 'video' ? 'Chọn video' : 'Chọn ảnh');
  const clear = h('button', { type: 'button', class: 'btn btn-small btn-quiet', onClick: () => setValue('') }, 'Bỏ');

  const control = h('div', { class: 'media-field' }, preview, h('div', { class: 'media-side' }, h('div', { class: 'media-actions' }, pick, clear), input));
  const alt = def.altKey
    ? renderField({
      type: 'text',
      key: def.altKey,
      label: def.altLabel || 'Mô tả ảnh (alt) – cho SEO & người dùng trình đọc màn hình',
      placeholder: 'Ví dụ: Mâm cỗ Tết bên nồi chiên COSORI',
    }, parentPath(path), ctx)
    : null;
  return fieldShell(def, control, { id, extra: alt });
});
