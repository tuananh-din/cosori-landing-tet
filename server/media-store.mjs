/**
 * Media library on disk (DATA_DIR/uploads): list, streamed upload with size limit, delete and
 * import from a remote URL. Images & videos only — SVG/HTML are refused (they could carry scripts).
 */
import { createWriteStream } from 'node:fs';
import { readdir, rename, stat, unlink } from 'node:fs/promises';
import { randomBytes } from 'node:crypto';
import { Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import path from 'node:path';
import { config } from './config.mjs';
import { HttpError } from './http-helpers.mjs';
import { openPublicUrl } from './public-url-downloader.mjs';
import { pickOwn } from '../public/shared/html-escape-and-url-sanitizer.mjs';

const KIND_BY_EXT = {
  '.jpg': 'image', '.jpeg': 'image', '.png': 'image', '.webp': 'image', '.gif': 'image',
  '.avif': 'image', '.ico': 'image', '.mp4': 'video', '.webm': 'video',
};
const EXT_BY_MIME = {
  'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp', 'image/gif': '.gif', 'image/avif': '.avif',
  'image/x-icon': '.ico', 'image/vnd.microsoft.icon': '.ico', 'video/mp4': '.mp4', 'video/webm': '.webm',
};
const UNFINISHED_MS = 60 * 60 * 1000;
const UNSUPPORTED = 'Chỉ hỗ trợ ảnh (JPG, PNG, WebP, GIF, AVIF, ICO) và video (MP4, WebM).';

const kindOf = (name) => pickOwn(KIND_BY_EXT, path.extname(name).toLowerCase());

/** Only these files are listed, served and deletable. Anything else, like the ".part" file of an upload in progress, stays private. */
export const isMediaName = (name) => /^\w[\w.-]{0,150}$/.test(name) && kindOf(name) !== undefined;

/** "Ảnh Tết Đẹp.JPG" → "anh-tet-dep" (Vietnamese diacritics removed). */
export function slugifyFileBase(name) {
  return String(name).normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/gi, 'd')
    .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'file';
}

/** Unique, safe file name; extension from the name, else from the MIME type. Exported for tests. */
export function buildFileName(originalName, mimeType) {
  const name = String(originalName || 'media');
  const rawExt = path.extname(name);
  const ext = rawExt.toLowerCase();
  const mime = String(mimeType || '').split(';')[0].trim().toLowerCase();
  const finalExt = KIND_BY_EXT[ext] ? (ext === '.jpeg' ? '.jpg' : ext) : pickOwn(EXT_BY_MIME, mime);
  if (!finalExt) throw new HttpError(415, UNSUPPORTED);
  const base = slugifyFileBase(path.basename(name, rawExt));
  return `${base}-${randomBytes(3).toString('hex')}${finalExt}`;
}

function assertUploadSize(bytes) {
  const max = config.limits.uploadBytes;
  if (bytes > max) throw new HttpError(413, `File vượt quá ${Math.round(max / 1048576)}MB.`);
}

/** Counts the bytes that really arrive (the declared Content-Length can be missing or wrong). */
function sizeLimiter() {
  let size = 0;
  return new Transform({
    transform(chunk, _encoding, callback) {
      size += chunk.length;
      try { assertUploadSize(size); } catch (err) { return callback(err); }
      return callback(null, chunk);
    },
  });
}

async function describe(name) {
  const info = await stat(path.join(config.uploadsDir, name));
  return { name, url: `/uploads/${name}`, size: info.size, type: kindOf(name), modifiedAt: info.mtime.toISOString() };
}

async function writeToUploads(source, fileName) {
  const finalPath = path.join(config.uploadsDir, fileName);
  const partPath = `${finalPath}.part`;
  try {
    await pipeline(source, sizeLimiter(), createWriteStream(partPath));
    await rename(partPath, finalPath);
  } catch (err) {
    await unlink(partPath).catch(() => {});
    if (err instanceof HttpError) throw err;
    console.error('[media]', err);
    throw new HttpError(500, 'Không lưu được file.');
  }
  return describe(fileName);
}

/**
 * At start-up: delete what is left of uploads that a crash or a power cut interrupted. Files written to within
 * the last hour stay: another server process on the same folder may be receiving them right now.
 */
export async function removeUnfinishedUploads() {
  const names = (await readdir(config.uploadsDir)).filter((name) => name.endsWith('.part') && isMediaName(name.slice(0, -5)));
  await Promise.all(names.map(async (name) => {
    const file = path.join(config.uploadsDir, name);
    if (Date.now() - (await stat(file)).mtimeMs > UNFINISHED_MS) await unlink(file);
  }));
}

export async function listMedia() {
  const names = (await readdir(config.uploadsDir)).filter(isMediaName);
  const items = await Promise.all(names.map((n) => describe(n).catch(() => null))); // null: deleted meanwhile
  return items.filter(Boolean).sort((a, b) => b.modifiedAt.localeCompare(a.modifiedAt));
}

/** Stream the raw request body (one file) into the library. */
export async function saveUpload(req, originalName) {
  assertUploadSize(Number(req.headers['content-length'] || 0));
  return writeToUploads(req, buildFileName(originalName || 'upload', req.headers['content-type']));
}

export async function deleteMedia(name) {
  if (!isMediaName(String(name))) throw new HttpError(400, 'Tên file không hợp lệ.');
  await unlink(path.join(config.uploadsDir, name)).catch(() => {
    throw new HttpError(404, 'Không tìm thấy file.');
  });
}

function nameFromUrl(url) {
  const name = path.basename(url.pathname);
  try { return decodeURIComponent(name) || 'media'; } catch { return name; }
}

/** Download an image/video from a public URL into the library (admin-only feature). */
export async function importFromUrl(rawUrl, options) {
  let url;
  try { url = new URL(String(rawUrl)); } catch { throw new HttpError(400, 'URL không hợp lệ.'); }
  const { stream, type, length } = await openPublicUrl(url, options);
  try {
    if (type && !/^(image|video)\//.test(type) && !type.startsWith('application/octet-stream')) {
      throw new HttpError(415, UNSUPPORTED);
    }
    assertUploadSize(length);
    return await writeToUploads(stream, buildFileName(nameFromUrl(url), type));
  } catch (err) {
    stream.destroy();
    throw err;
  }
}
