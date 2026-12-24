/**
 * HTTP router: public landing (server-rendered from the published content), admin static files,
 * uploaded media, landing assets and the JSON API. Exported as a factory so tests can boot it.
 */
import { createServer } from 'node:http';
import path from 'node:path';
import { config } from './config.mjs';
import { applySecurityHeaders, HttpError, sendHtml, sendJson, serveStatic } from './http-helpers.mjs';
import { handleApi } from './api-routes.mjs';
import { getPublishedContent } from './content-store.mjs';
import { isMediaName } from './media-store.mjs';
import { renderLandingDocument } from '../public/shared/landing-page-renderer.mjs';
import { esc } from '../public/shared/html-escape-and-url-sanitizer.mjs';

// Admin: only our own script files may run, so injected markup stays inert. Media may come from any site.
const ADMIN_CSP = "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src * data: blob:; media-src * blob:; "
  + "object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'self'";
// Public page: scripts stay open because GTM loads third-party tags; plugins, <base> and framing do not.
const PUBLIC_CSP = "object-src 'none'; base-uri 'self'; frame-ancestors 'self'";

let homeCache = { content: null, html: '' };

/** Re-render only when the published content object changed (publish replaces the cached object). */
async function renderHome() {
  const content = await getPublishedContent();
  if (homeCache.content !== content) homeCache = { content, html: renderLandingDocument(content) };
  return homeCache.html;
}

function errorPage(status, message) {
  return `<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">`
    + `<title>${status}</title><style>body{font:16px/1.6 system-ui,sans-serif;display:grid;place-items:center;min-height:90vh;color:#36202b;background:#fffbf5}</style></head>`
    + `<body><main><h1>${status}</h1><p>${esc(message)}</p><p><a href="/">← Về trang chủ</a></p></main></body></html>`;
}

const assetCache = () => (config.isProduction ? 'public, max-age=300' : 'no-cache');

function redirect(res, location) {
  res.writeHead(302, { Location: location });
  return res.end();
}

/**
 * Route only on the path exactly as it was sent. Resolving it first turns "//x/admin/", "/x/../admin/" and
 * "/admin\" into admin addresses that a rule for /admin/ in the proxy in front of us does not recognise.
 */
function parseRequestUrl(raw) {
  const target = raw.replace(/^https?:\/\/[^/?#]+/i, '') || '/'; // proxies and health checks may send the full address
  const url = new URL(`http://localhost${target}`);
  if (url.pathname !== target.split('?')[0]) throw new Error('The path is not in its plain form.');
  return url;
}

async function route(req, res, url) {
  const { pathname } = url;
  if (pathname.startsWith('/api/')) return handleApi(req, res, url);
  if (req.method !== 'GET' && req.method !== 'HEAD') throw new HttpError(405, 'Phương thức không được hỗ trợ.');

  if (pathname === '/' || pathname === '/index.html') {
    res.setHeader('Content-Security-Policy', PUBLIC_CSP);
    return sendHtml(res, 200, await renderHome());
  }
  if (/^\/{2,}$/.test(pathname)) return redirect(res, `/${url.search}`); // ad link with a doubled slash: "https://domain//?utm_source=…"
  if (pathname === '/healthz') return sendJson(res, 200, { ok: true });
  if (pathname === '/admin') return redirect(res, '/admin/');
  if (pathname.startsWith('/admin/')) {
    res.setHeader('Content-Security-Policy', ADMIN_CSP);
    return serveStatic(req, res, path.join(config.publicDir, 'admin'), pathname.slice('/admin/'.length) || 'index.html', { cacheControl: 'no-cache' });
  }
  if (pathname.startsWith('/uploads/')) {
    const name = pathname.slice('/uploads/'.length);
    if (!isMediaName(name)) throw new HttpError(404, 'Không tìm thấy file.');
    return serveStatic(req, res, config.uploadsDir, name, { cacheControl: 'public, max-age=604800' });
  }
  const area = ['assets', 'shared'].find((dir) => pathname.startsWith(`/${dir}/`));
  if (area) {
    return serveStatic(req, res, path.join(config.publicDir, area), pathname.slice(area.length + 2), { cacheControl: assetCache() });
  }
  if (pathname === '/favicon.ico') {
    res.writeHead(204);
    return res.end();
  }
  throw new HttpError(404, 'Không tìm thấy trang.');
}

export function createAppServer() {
  const server = createServer(async (req, res) => {
    applySecurityHeaders(res);
    let url;
    try {
      url = parseRequestUrl(req.url);
    } catch {
      return sendHtml(res, 400, errorPage(400, 'Địa chỉ trang không đúng.'));
    }
    try {
      await route(req, res, url);
    } catch (err) {
      const status = err instanceof HttpError ? err.status : 500;
      const message = status === 500 ? 'Lỗi máy chủ. Vui lòng thử lại.' : err.message;
      if (status === 500) console.error('[server]', err);
      if (res.headersSent) return res.end();
      if (url.pathname.startsWith('/api/')) return sendJson(res, status, { error: message, ...(err.details || {}) });
      return sendHtml(res, status, errorPage(status, message));
    }
  });
  server.requestTimeout = 15 * 60 * 1000; // an 80 MB video on a slow line needs more than Node's 5 minutes
  return server;
}
