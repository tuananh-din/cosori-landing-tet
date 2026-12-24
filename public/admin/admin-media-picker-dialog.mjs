/**
 * Media picker modal used by media fields: pick from the library, upload a new file or paste a
 * public URL. Resolves with the chosen URL, or null when cancelled.
 */
import { safeUrl } from '../shared/html-escape-and-url-sanitizer.mjs';
import { h, modal } from './admin-dom-helpers.mjs';
import { dropzone, loadMedia, mediaTile, uploadFiles } from './admin-media-library.mjs';
import { toLibraryPath } from './admin-media-localize.mjs';

export function openMediaPicker(ctx, { accept = 'image', current = '' } = {}) {
  let closeWith = () => {};
  const grid = h('div', { class: 'media-grid media-grid-picker' }, h('p', { class: 'muted', text: 'Đang tải thư viện…' }));
  const urlInput = h('input', { type: 'text', spellcheck: 'false', placeholder: 'https://…', 'aria-label': 'Đường dẫn ảnh hoặc video' });
  const urlError = h('p', { class: 'field-warning', hidden: true });

  (async () => {
    try {
      const items = (await loadMedia(ctx.api)).filter((item) => accept === 'any' || item.type === accept);
      grid.replaceChildren(...(items.length
        ? items.map((item) => mediaTile(item, { selected: item.url === current, onPick: () => closeWith(item.url) }))
        : [h('p', { class: 'muted', text: 'Thư viện chưa có file phù hợp – hãy tải lên ở trên.' })]));
    } catch (err) {
      grid.replaceChildren(h('p', { class: 'notice notice-error', text: err.message }));
    }
  })();

  const upload = dropzone({
    accept,
    multiple: false,
    onFiles: async (files, progress) => {
      const [item] = await uploadFiles(ctx.api, files, progress);
      if (item) closeWith(item.url);
    },
  });

  const urlForm = h('form', {
    class: 'picker-url',
    onSubmit: (event) => {
      event.preventDefault();
      const value = urlInput.value.trim();
      if (!/^https?:\/\//i.test(value) || safeUrl(value, null) === null) {
        urlError.textContent = 'Hãy dán đường dẫn đầy đủ, bắt đầu bằng https://';
        urlError.hidden = false;
        return;
      }
      closeWith(toLibraryPath(value));
    },
  },
  h('span', { class: 'field-label', text: 'Hoặc dùng đường dẫn có sẵn (ảnh/video trên website khác)' }),
  h('div', { class: 'inline-form' }, urlInput, h('button', { type: 'submit', class: 'btn' }, 'Dùng đường dẫn này')),
  urlError);

  const body = h('div', { class: 'picker' },
    upload,
    h('h3', { class: 'picker-title', text: accept === 'video' ? 'Video trong thư viện' : 'Ảnh trong thư viện' }),
    grid,
    urlForm);

  return modal({
    title: accept === 'video' ? 'Chọn video' : 'Chọn ảnh',
    body,
    size: 'wide',
    onOpen: (_dialog, close) => { closeWith = close; },
  });
}
