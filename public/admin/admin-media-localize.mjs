/**
 * "Tải media về máy chủ": copies every external image/video used by the content into the media
 * library (downloaded server-side), then swaps the URLs in one undoable change.
 */
import { confirmDialog, toast } from './admin-dom-helpers.mjs';
import { collectStrings, rewriteStrings } from './admin-object-paths.mjs';

const MEDIA_URL = /^https?:\/\/\S+\.(?:jpe?g|png|webp|gif|avif|ico|mp4|webm)(?:[?#]\S*)?$/i;
const fileName = (url) => url.split(/[?#]/)[0].split('/').pop();

/** A pasted link to our own library ("https://this-site/uploads/x.jpg") is stored as "/uploads/x.jpg", so it works on any domain. */
export const toLibraryPath = (url, origin = location.origin) => (url.startsWith(`${origin}/uploads/`) ? url.slice(origin.length) : url);

export const externalMediaUrls = (content) => [...new Set(collectStrings(content).filter((v) => MEDIA_URL.test(v)))];

/** Returns how many files were localized. */
export async function localizeExternalMedia(ctx) {
  const urls = externalMediaUrls(ctx.store.content);
  if (!urls.length) {
    toast('Tất cả ảnh/video đã nằm trên máy chủ của bạn.', 'success');
    return 0;
  }
  const ok = await confirmDialog({
    title: 'Tải ảnh/video về máy chủ?',
    message: `${urls.length} file sẽ được tải về thư viện media và thay đường dẫn trên trang. Video lớn có thể mất vài phút — hãy giữ tab này mở.`,
    confirmLabel: 'Bắt đầu tải',
  });
  if (!ok) return 0;

  const progress = toast('Đang chuẩn bị…', 'info', { timeout: 0 });
  const label = progress.querySelector('.toast-text');
  const mapping = new Map();
  const failed = [];
  for (const [i, url] of urls.entries()) {
    label.textContent = `Đang tải ${i + 1}/${urls.length}: ${fileName(url)}`;
    try {
      mapping.set(url, (await ctx.api.importMedia(url)).url);
    } catch (err) {
      failed.push(`${fileName(url)} (${err.message})`);
    }
  }
  progress.dismiss();

  if (mapping.size) ctx.store.mutate((content) => rewriteStrings(content, (v) => mapping.get(v) ?? v), { path: '' });
  const summary = `Đã tải ${mapping.size}/${urls.length} file về máy chủ.`;
  toast(
    failed.length ? `${summary} Không tải được: ${failed.join(', ')}` : `${summary} Bấm Xuất bản để trang công khai dùng file mới.`,
    failed.length ? 'warning' : 'success',
    { timeout: 10000 },
  );
  return mapping.size;
}
