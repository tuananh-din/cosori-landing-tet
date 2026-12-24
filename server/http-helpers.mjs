/**
 * HTTP utilities: JSON/HTML responses, size-limited JSON body reader, traversal-safe static
 * file serving with ETag + byte Range support (needed for <video> seeking, especially Safari).
 */
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import path from 'node:path';
import { pipeline } from 'node:stream';

export class HttpError extends Error {
  constructor(status, message, details) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

export const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.txt': 'text/plain; charset=utf-8',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp',
  '.gif': 'image/gif', '.avif': 'image/avif', '.ico': 'image/x-icon', '.svg': 'image/svg+xml',
  '.mp4': 'video/mp4', '.webm': 'video/webm', '.woff2': 'font/woff2',
};

export function applySecurityHeaders(res) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
}

export function sendJson(res, status, data) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    'Content-Type': MIME_TYPES['.json'],
    'Cache-Control': 'no-store',
    'Content-Length': Buffer.byteLength(body),
  });
  res.end(body);
}

export function sendHtml(res, status, html, cacheControl = 'no-cache') {
  res.writeHead(status, {
    'Content-Type': MIME_TYPES['.html'],
    'Cache-Control': cacheControl,
    'Content-Length': Buffer.byteLength(html),
  });
  res.end(html);
}

/** Read a JSON object from the body, rejecting other content types and bodies over `limit` bytes. */
export async function readJsonBody(req, limit) {
  if (!String(req.headers['content-type'] || '').includes('application/json')) {
    throw new HttpError(415, 'Yêu cầu phải gửi dữ liệu JSON.');
  }
  const tooLarge = () => new HttpError(413, 'Dữ liệu gửi lên quá lớn.');
  // Refuse by the declared size first: the client then gets a proper answer, not a cut connection.
  if (Number(req.headers['content-length'] || 0) > limit) throw tooLarge();
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > limit) throw tooLarge();
    chunks.push(chunk);
  }
  let data = null;
  try { data = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}'); } catch { /* answered below */ }
  if (data === null || typeof data !== 'object' || Array.isArray(data)) throw new HttpError(400, 'Dữ liệu JSON không hợp lệ.');
  return data;
}

/** Resolve a URL path inside `baseDir`; returns null for traversal attempts or bad encoding. */
export function resolveInside(baseDir, urlPath) {
  let decoded;
  try { decoded = decodeURIComponent(urlPath); } catch { return null; }
  if (decoded.includes('\0')) return null;
  const base = path.resolve(baseDir);
  const full = path.resolve(base, `.${path.posix.normalize(`/${decoded.replace(/\\/g, '/')}`)}`);
  return full === base || full.startsWith(base + path.sep) ? full : null;
}

/** Parse a single "bytes=start-end" range. Returns null (no range), 'invalid', or {start, end}. */
export function parseRange(header, size) {
  if (!header) return null;
  const match = /^bytes=(\d*)-(\d*)$/.exec(String(header).trim());
  if (!match) return null;
  let start = match[1] === '' ? null : Number(match[1]);
  let end = match[2] === '' ? null : Number(match[2]);
  if (start === null) {
    if (end === null || end === 0) return 'invalid';
    start = Math.max(0, size - end);
    end = size - 1;
  } else if (end === null || end >= size) {
    end = size - 1;
  }
  return start > end || start >= size ? 'invalid' : { start, end };
}

export async function serveStatic(req, res, baseDir, urlPath, { cacheControl = 'no-cache' } = {}) {
  const file = resolveInside(baseDir, urlPath);
  const info = file ? await stat(file).catch(() => null) : null;
  if (!info?.isFile()) throw new HttpError(404, 'Không tìm thấy trang hoặc file.');

  const etag = `W/"${info.size.toString(16)}-${Math.floor(info.mtimeMs).toString(16)}"`;
  const headers = {
    'Content-Type': MIME_TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream',
    'Cache-Control': cacheControl,
    ETag: etag,
    'Last-Modified': info.mtime.toUTCString(),
    'Accept-Ranges': 'bytes',
  };
  if (req.headers['if-none-match'] === etag) {
    res.writeHead(304, headers);
    return res.end();
  }
  const range = parseRange(req.headers.range, info.size);
  if (range === 'invalid') {
    res.writeHead(416, { 'Content-Range': `bytes */${info.size}` });
    return res.end();
  }
  if (range) {
    res.writeHead(206, { ...headers, 'Content-Range': `bytes ${range.start}-${range.end}/${info.size}`, 'Content-Length': range.end - range.start + 1 });
  } else {
    res.writeHead(200, { ...headers, 'Content-Length': info.size });
  }
  if (req.method === 'HEAD') return res.end();
  // pipeline() also closes the file when the visitor leaves mid-download (video seeking does this a lot).
  pipeline(createReadStream(file, range || undefined), res, () => {});
}
