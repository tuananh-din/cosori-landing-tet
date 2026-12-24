/**
 * Shared helpers for the CMS test suite. Not a test file (no `.test.mjs` suffix), so the
 * `node --test tests/*.test.mjs` glob skips it.
 * Server modules read env vars at import time: call setTestEnv() BEFORE `await import('../server/…')`.
 */
import { mkdtemp, rm } from 'node:fs/promises';
import { request } from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const ADMIN_PASSWORD = 'test-admin-password-2026';

/** Fresh, empty data dir under the OS temp folder (never the real data/ dir). */
export function createTempDataDir(label = 'data') {
  return mkdtemp(path.join(os.tmpdir(), `cosori-cms-${label}-`));
}

/** Point server config at a temp dir and pin settings that could otherwise come from a real .env. */
export function setTestEnv(dataDir, overrides = {}) {
  Object.assign(process.env, {
    NODE_ENV: 'test',
    DATA_DIR: dataDir,
    ADMIN_PASSWORD,
    SESSION_SECRET: 'test-session-secret-0123456789abcdef',
    COOKIE_SECURE: 'false',
    TRUST_PROXY: 'false',
    ...overrides,
  });
}

export function removeDir(dir) {
  return rm(dir, { recursive: true, force: true });
}

/** Listen on an ephemeral loopback port. Returns { baseUrl, close }. */
export function listen(server) {
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      resolve({
        baseUrl: `http://127.0.0.1:${port}`,
        close: () => new Promise((done) => {
          server.closeAllConnections?.();
          server.close(() => done());
        }),
      });
    });
  });
}

/**
 * Small HTTP helper for the in-process server. Adds `x-cms-request: 1` on writes unless csrf=false.
 * Returns { status, headers, text, data } where data is parsed JSON when possible.
 */
export async function http(baseUrl, method, pathname, { cookie = '', json, raw, contentType, csrf = true, headers = {} } = {}) {
  const h = { ...headers };
  if (cookie) h.cookie = cookie;
  if (csrf && method !== 'GET' && method !== 'HEAD') h['x-cms-request'] = '1';
  let body;
  if (json !== undefined) {
    h['content-type'] = 'application/json';
    body = JSON.stringify(json);
  }
  if (raw !== undefined) {
    body = raw;
    if (contentType) h['content-type'] = contentType;
  }
  const res = await fetch(baseUrl + pathname, { method, headers: h, body, redirect: 'manual' });
  const text = await res.text();
  let data = text;
  try { data = JSON.parse(text); } catch { /* not JSON */ }
  return { status: res.status, headers: res.headers, text, data };
}

/** Send a path exactly as written (fetch would tidy up "\\", ".." and the like). Returns { status, location, text }. */
export function sendRawPath(baseUrl, method, rawPath) {
  return new Promise((resolve, reject) => {
    const { hostname, port } = new URL(baseUrl);
    const req = request({ hostname, port, method, path: rawPath, headers: { 'x-cms-request': '1' } }, async (res) => {
      let text = '';
      for await (const chunk of res) text += chunk;
      resolve({ status: res.statusCode, location: res.headers.location, text });
    });
    req.on('error', reject);
    req.end();
  });
}

/** Log in through the real endpoint and return the "name=value" cookie pair. */
export async function login(baseUrl, password = ADMIN_PASSWORD) {
  const res = await http(baseUrl, 'POST', '/api/login', { json: { password } });
  if (res.status !== 200) throw new Error(`login failed with status ${res.status}`);
  return (res.headers.get('set-cookie') || '').split(';')[0];
}
