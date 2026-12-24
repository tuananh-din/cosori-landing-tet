/**
 * Thin client for the CMS JSON API. Adds the CSRF header to writes, turns errors into ApiError
 * and broadcasts `cms:unauthorized` when the session expired (the app shows the login form).
 */
export class ApiError extends Error {
  constructor(status, message, data = {}) {
    super(message);
    this.status = status;
    this.data = data;
  }
}

/**
 * Our server answers with JSON only. Anything else comes from something in between: a Wi-Fi login page ("200 OK":
 * taking that for "saved" would lose the text), a cut-off reply, or a proxy whose server is restarting (502).
 * Status 0 = network problem, after which saving tries again by itself.
 */
const notOurServer = (status) => new ApiError(0, status < 500
  ? 'Máy chủ trả lời không đúng. Kiểm tra mạng (Wi-Fi có đòi đăng nhập không?) rồi thử lại.'
  : `Máy chủ tạm thời không trả lời (lỗi ${status}). Chờ một lát rồi thử lại.`);

const unauthorized = () => window.dispatchEvent(new CustomEvent('cms:unauthorized'));

/** A request nobody ever answers would hold up every later save, so after this time it counts as a network problem. */
const TIME_LIMIT_MS = 30000;
const IMPORT_LIMIT_MS = 4 * 60000; // the server itself gives up on a download after 3 minutes

async function request(method, url, { json, silent = false, timeLimit = TIME_LIMIT_MS } = {}) {
  const init = { method, credentials: 'same-origin', headers: {} };
  if (method !== 'GET') init.headers['x-cms-request'] = '1';
  if (json !== undefined) {
    init.headers['content-type'] = 'application/json';
    init.body = JSON.stringify(json);
  }
  const giveUp = new AbortController();
  const timer = setTimeout(() => giveUp.abort(), timeLimit);
  let response;
  let data;
  try {
    response = await fetch(url, { ...init, signal: giveUp.signal });
    data = await response.json().catch(() => null);
  } catch {
    throw new ApiError(0, 'Không kết nối được máy chủ. Kiểm tra mạng hoặc server.');
  } finally {
    clearTimeout(timer);
  }
  if (!data && (response.ok || response.status >= 500)) throw notOurServer(response.status);
  if (!response.ok) {
    if (response.status === 401 && !silent) unauthorized();
    throw new ApiError(response.status, data?.error || `Lỗi máy chủ (${response.status}).`, data || {});
  }
  return data;
}

/** Raw-body upload with progress (fetch has no upload progress events). */
function uploadMedia(file, onProgress) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', `/api/media?name=${encodeURIComponent(file.name)}`);
    xhr.setRequestHeader('x-cms-request', '1');
    xhr.setRequestHeader('content-type', file.type || 'application/octet-stream');
    xhr.upload.onprogress = (event) => { if (event.lengthComputable) onProgress?.(event.loaded / event.total); };
    xhr.onload = () => {
      let data = null;
      try { data = JSON.parse(xhr.responseText); } catch { /* not an answer from our server */ }
      const ok = xhr.status >= 200 && xhr.status < 300;
      if (!data && (ok || xhr.status >= 500)) return reject(notOurServer(xhr.status));
      if (ok) return resolve(data);
      if (xhr.status === 401) unauthorized();
      return reject(new ApiError(xhr.status, data?.error || `Lỗi tải lên (${xhr.status}).`, data || {}));
    };
    xhr.onerror = () => reject(new ApiError(0, 'Mất kết nối khi đang tải lên.'));
    xhr.send(file);
  });
}

export const api = {
  session: () => request('GET', '/api/session'),
  login: (password) => request('POST', '/api/login', { json: { password }, silent: true }),
  logout: () => request('POST', '/api/logout', { silent: true }),
  getContent: () => request('GET', '/api/content'),
  // `from` = { baseRev, editor, seq }: which version a write starts from (see nextDraft() in server/content-store.mjs).
  saveDraft: (content, from) => request('PUT', '/api/content/draft', { json: { content, ...from } }),
  publish: (content, from) => request('POST', '/api/content/publish', { json: { content, ...from } }),
  discard: (from) => request('POST', '/api/content/discard', { json: from }),
  listRevisions: () => request('GET', '/api/revisions'),
  restoreRevision: (id, from) => request('POST', `/api/revisions/${encodeURIComponent(id)}/restore`, { json: from }),
  listMedia: () => request('GET', '/api/media'),
  uploadMedia,
  importMedia: (url) => request('POST', '/api/media/import', { json: { url }, timeLimit: IMPORT_LIMIT_MS }),
  deleteMedia: (name) => request('DELETE', `/api/media/${encodeURIComponent(name)}`),
};
