/**
 * JSON API used by the admin UI. Every route except session/login/logout needs a valid session;
 * every non-GET route needs the `x-cms-request: 1` CSRF header.
 */
import { config } from './config.mjs';
import { HttpError, readJsonBody, sendJson } from './http-helpers.mjs';
import { assertCsrfHeader, handleLogin, handleLogout, isAuthenticated, requireAuth } from './auth-session.mjs';
import * as store from './content-store.mjs';
import * as media from './media-store.mjs';

const jsonBody = (req) => readJsonBody(req, config.limits.jsonBytes);

function decodeParam(value) {
  try { return decodeURIComponent(value); } catch { throw new HttpError(400, 'Tham số không hợp lệ.'); }
}

/** Library listing; `live` marks files used by the page visitors see right now. */
async function listMedia(_req, res) {
  const [items, published] = await Promise.all([media.listMedia(), store.getPublishedContent()]);
  const page = JSON.stringify(published);
  sendJson(res, 200, { items: items.map((item) => ({ ...item, live: page.includes(item.url) })) });
}

const ROUTES = [
  { method: 'GET', path: '/api/session', isPublic: true, handler: (req, res) => sendJson(res, 200, { authenticated: isAuthenticated(req) }) },
  { method: 'POST', path: '/api/login', isPublic: true, handler: handleLogin },
  { method: 'POST', path: '/api/logout', isPublic: true, handler: handleLogout },

  { method: 'GET', path: '/api/content', handler: async (req, res) => sendJson(res, 200, await store.getEditorState()) },
  {
    method: 'PUT', path: '/api/content/draft',
    handler: async (req, res) => {
      const { content, ...from } = await jsonBody(req);
      sendJson(res, 200, await store.saveDraft(content, from));
    },
  },
  {
    method: 'POST', path: '/api/content/publish',
    handler: async (req, res) => {
      const { content, ...from } = await jsonBody(req);
      sendJson(res, 200, await store.publishContent(content, from));
    },
  },
  { method: 'POST', path: '/api/content/discard', handler: async (req, res) => sendJson(res, 200, await store.discardDraft(await jsonBody(req))) },

  { method: 'GET', path: '/api/revisions', handler: async (req, res) => sendJson(res, 200, { revisions: await store.listRevisions() }) },
  {
    method: 'POST', pattern: /^\/api\/revisions\/([^/]+)\/restore$/,
    handler: async (req, res, match) => sendJson(res, 200, await store.restoreRevision(decodeParam(match[1]), await jsonBody(req))),
  },

  { method: 'GET', path: '/api/media', handler: listMedia },
  {
    method: 'POST', path: '/api/media',
    handler: async (req, res, _match, url) => sendJson(res, 201, await media.saveUpload(req, url.searchParams.get('name'))),
  },
  {
    method: 'POST', path: '/api/media/import',
    handler: async (req, res) => {
      const body = await jsonBody(req);
      sendJson(res, 201, await media.importFromUrl(body.url));
    },
  },
  {
    method: 'DELETE', pattern: /^\/api\/media\/([^/]+)$/,
    handler: async (req, res, match) => {
      await media.deleteMedia(decodeParam(match[1]));
      sendJson(res, 200, { ok: true });
    },
  },
];

export async function handleApi(req, res, url) {
  const matches = ROUTES.filter((r) => (r.path ? r.path === url.pathname : r.pattern.test(url.pathname)));
  if (matches.length === 0) throw new HttpError(404, 'API không tồn tại.');
  const route = matches.find((r) => r.method === req.method);
  if (!route) throw new HttpError(405, 'Phương thức không được hỗ trợ.');
  if (req.method !== 'GET') assertCsrfHeader(req);
  if (!route.isPublic) requireAuth(req);
  await route.handler(req, res, route.pattern ? route.pattern.exec(url.pathname) : null, url);
}
