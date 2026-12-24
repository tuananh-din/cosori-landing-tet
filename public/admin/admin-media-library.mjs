/**
 * Media library: cached listing, uploads with progress, drag & drop zone, file tiles and the
 * "Media" panel (upload, import external media, copy link, delete with usage check).
 */
import { confirmDialog, formatBytes, h, iconButton, panelHeader, toast } from './admin-dom-helpers.mjs';
import { icon } from './admin-icons.mjs';
import { collectStrings } from './admin-object-paths.mjs';
import { externalMediaUrls, localizeExternalMedia } from './admin-media-localize.mjs';

const IMAGE_TYPES = 'image/jpeg,image/png,image/webp,image/gif,image/avif,image/x-icon,.ico';
const VIDEO_TYPES = 'video/mp4,video/webm';
const ACCEPT = { image: IMAGE_TYPES, video: VIDEO_TYPES, any: `${IMAGE_TYPES},${VIDEO_TYPES}` };

let cache = null;

export async function loadMedia(api, { force = false } = {}) {
  if (!cache || force) cache = (await api.listMedia()).items;
  return cache;
}

export function invalidateMedia() {
  cache = null;
}

/** Upload files one after another. onProgress(text) receives a readable status line. */
export async function uploadFiles(api, files, onProgress) {
  const uploaded = [];
  const errors = [];
  for (const [i, file] of files.entries()) {
    try {
      uploaded.push(await api.uploadMedia(file, (ratio) => onProgress?.(`Đang tải ${i + 1}/${files.length}: ${file.name} – ${Math.round(ratio * 100)}%`)));
    } catch (err) {
      errors.push(`${file.name}: ${err.message}`);
    }
  }
  invalidateMedia();
  if (errors.length) toast(`Lỗi tải lên – ${errors.join(' · ')}`, 'error', { timeout: 9000 });
  if (uploaded.length) toast(`Đã tải lên ${uploaded.length} file.`, 'success');
  return uploaded;
}

export function dropzone({ accept = 'any', multiple = true, onFiles }) {
  const input = h('input', { type: 'file', accept: ACCEPT[accept] || ACCEPT.any, multiple, hidden: true });
  const status = h('p', { class: 'dropzone-status', hidden: true });
  const zone = h('div', { class: 'dropzone', tabindex: '0', role: 'button', 'aria-label': 'Tải file lên: kéo thả vào đây hoặc bấm để chọn' },
    icon('upload'),
    h('strong', { text: accept === 'video' ? 'Kéo thả video vào đây' : 'Kéo thả ảnh/video vào đây' }),
    h('span', { text: 'hoặc bấm để chọn file (tối đa 80MB mỗi file)' }),
    status, input);
  const handle = async (files) => {
    if (!files.length || zone.classList.contains('is-busy')) return;
    zone.classList.add('is-busy');
    status.hidden = false;
    status.textContent = 'Đang tải lên…';
    try {
      await onFiles(files, (text) => { status.textContent = text; });
    } finally {
      zone.classList.remove('is-busy');
      status.hidden = true;
    }
  };
  zone.addEventListener('click', (event) => { if (event.target !== input) input.click(); });
  zone.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); input.click(); }
  });
  input.addEventListener('change', () => {
    const files = [...input.files];
    input.value = '';
    handle(files);
  });
  zone.addEventListener('dragover', (event) => { event.preventDefault(); zone.classList.add('is-over'); });
  zone.addEventListener('dragleave', () => zone.classList.remove('is-over'));
  zone.addEventListener('drop', (event) => {
    event.preventDefault();
    zone.classList.remove('is-over');
    handle([...(event.dataTransfer?.files || [])]);
  });
  return zone;
}

export function mediaTile(item, { onPick, selected = false, actions = [] } = {}) {
  const thumb = item.type === 'video'
    ? h('video', { src: item.url, muted: true, preload: 'metadata', playsinline: true })
    : h('img', { src: item.url, alt: '', loading: 'lazy' });
  return h('figure', { class: selected ? 'media-tile is-selected' : 'media-tile', title: item.name },
    h('button', { type: 'button', class: 'media-tile-pick', 'aria-label': `Chọn ${item.name}`, onClick: () => onPick?.(item) },
      thumb, item.type === 'video' ? h('span', { class: 'media-badge', text: 'VIDEO' }) : null),
    h('figcaption', {}, h('span', { class: 'media-name', text: item.name }), h('span', { class: 'media-size', text: formatBytes(item.size) })),
    actions.length ? h('div', { class: 'media-tile-actions' }, actions) : null);
}

const usageCount = (content, url) => collectStrings(content).filter((v) => v.endsWith(url)).length;

async function copyLink(item) {
  const url = new URL(item.url, location.origin).href;
  try {
    await navigator.clipboard.writeText(url);
    toast('Đã sao chép đường dẫn file.', 'success');
  } catch {
    toast(url, 'info', { timeout: 10000 });
  }
}

export function renderMediaView(ctx) {
  const grid = h('div', { class: 'media-grid' }, h('p', { class: 'muted', text: 'Đang tải thư viện…' }));
  let filter = 'all';

  const remove = async (item) => {
    try {
      const fresh = await loadMedia(ctx.api, { force: true }); // `live` changes with every publish
      const used = usageCount(ctx.store.content, item.url);
      const ok = await confirmDialog({
        title: `Xóa vĩnh viễn "${item.name}"?`,
        message: [
          fresh.some((m) => m.name === item.name && m.live) ? 'Trang khách đang xem có dùng file này: xóa là khách thấy lỗi ảnh/video ngay.' : '',
          used ? `Bản nháp đang dùng file này ở ${used} vị trí.` : '',
          'File bị xóa khỏi máy chủ và không thể hoàn tác. Phiên bản cũ nào còn dùng file này cũng sẽ bị lỗi ảnh.',
        ].filter(Boolean).join(' '),
        confirmLabel: 'Xóa vĩnh viễn',
        danger: true,
      });
      if (!ok) return;
      await ctx.api.deleteMedia(item.name);
      invalidateMedia();
      toast('Đã xóa file.', 'success');
      paint();
    } catch (err) {
      toast(`Không xóa được: ${err.message}`, 'error');
    }
  };

  async function paint({ force = false } = {}) {
    try {
      const items = (await loadMedia(ctx.api, { force })).filter((item) => filter === 'all' || item.type === filter);
      grid.replaceChildren(...(items.length ? items.map((item) => mediaTile(item, {
        onPick: () => copyLink(item),
        actions: [
          iconButton('link', 'Sao chép đường dẫn', () => copyLink(item)),
          iconButton('trash', 'Xóa file', () => remove(item), { variant: 'danger' }),
        ],
      })) : [h('p', { class: 'muted', text: 'Chưa có file nào.' })]));
    } catch (err) {
      grid.replaceChildren(h('p', { class: 'notice notice-error', text: err.message }));
    }
  }

  const filters = h('div', { class: 'media-filter', role: 'group', 'aria-label': 'Lọc loại file' },
    [['all', 'Tất cả'], ['image', 'Ảnh'], ['video', 'Video']].map(([value, label]) => h('button', {
      type: 'button', class: 'btn btn-small', 'aria-pressed': String(value === filter),
      onClick: (event) => {
        filter = value;
        filters.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b === event.currentTarget)));
        paint();
      },
    }, label)));

  const external = externalMediaUrls(ctx.store.content).length;
  const localize = external
    ? h('div', { class: 'notice' },
      h('p', { text: `${external} ảnh/video trên trang đang lấy từ website khác (trang demo). Nên tải về máy chủ để trang không bị lỗi khi nguồn ngoài thay đổi.` }),
      h('button', {
        type: 'button', class: 'btn btn-small btn-primary',
        onClick: async () => { if (await localizeExternalMedia(ctx)) invalidateMedia(); ctx.refreshPanel(); },
      }, icon('download'), 'Tải media về máy chủ'))
    : null;

  paint({ force: true }); // always fresh when the tab opens: files may come from another tab or person
  return h('div', { class: 'panel-view' },
    panelHeader('Thư viện media', 'Ảnh và video được lưu trên máy chủ của bạn. Trong form, bấm "Chọn ảnh" để chèn vào trang.'),
    dropzone({ onFiles: async (files, progress) => { await uploadFiles(ctx.api, files, progress); paint(); } }),
    localize,
    filters,
    grid);
}
