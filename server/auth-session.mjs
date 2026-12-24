/**
 * Single-admin authentication: password from ADMIN_PASSWORD, stateless HMAC-signed session cookie
 * (HttpOnly, SameSite=Strict) revoked on logout, limited login attempts and a CSRF header check.
 * A second cookie remembers browsers that logged in before; it gives no access, only its own attempts.
 */
import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { config } from './config.mjs';
import { HttpError, readJsonBody, sendJson } from './http-helpers.mjs';
import { countFailedLogin, countSuccessfulLogin, isLoginBlocked, loginBudgets } from './login-attempt-limiter.mjs';

const COOKIE_NAME = 'cosori_cms_session';
const DEVICE_COOKIE = 'cosori_cms_device';
const DEVICE_COOKIE_SECONDS = 365 * 24 * 60 * 60;
const signedOut = new Map(); // token signature -> expiresAt (kept until the token would expire anyway)

// The key includes the password: changing ADMIN_PASSWORD ends every session and forgets every known browser.
const sign = (value) => createHmac('sha256', `${config.sessionSecret}\n${config.adminPassword}`).update(value).digest('base64url');
const signDevice = (id) => sign(`device ${id}`);
const digest = (value) => createHash('sha256').update(String(value)).digest();

function safeEqualStrings(a, b) {
  const x = Buffer.from(String(a));
  const y = Buffer.from(String(b));
  return x.length === y.length && timingSafeEqual(x, y);
}

function readCookie(header, name) {
  for (const part of String(header || '').split(';')) {
    const index = part.indexOf('=');
    if (index > 0 && part.slice(0, index).trim() === name) return part.slice(index + 1).trim();
  }
  return '';
}

/** Token format: "<expiresAtMs>.<hmac>". Exported for tests. */
export function createSessionToken(expiresAt = Date.now() + config.sessionTtlMs) {
  const value = String(expiresAt);
  return `${value}.${sign(value)}`;
}

/** The valid session of this request as { signature, expiresAt }, or null. */
function readSession(req) {
  const [expires, signature] = readCookie(req.headers.cookie, COOKIE_NAME).split('.');
  if (!expires || !signature || !safeEqualStrings(signature, sign(expires))) return null;
  const expiresAt = Number(expires);
  return expiresAt > Date.now() && !signedOut.has(signature) ? { signature, expiresAt } : null;
}

export const isAuthenticated = (req) => readSession(req) !== null;

export function requireAuth(req) {
  if (!isAuthenticated(req)) throw new HttpError(401, 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.');
}

/** Mutating API calls must carry this header; browsers cannot add it cross-site without CORS. */
export function assertCsrfHeader(req) {
  if (req.headers['x-cms-request'] !== '1') throw new HttpError(403, 'Yêu cầu bị từ chối (thiếu header bảo vệ).');
}

function buildCookie(name, value, maxAgeSeconds, path) {
  return [
    `${name}=${value}`, `Path=${path}`, 'HttpOnly', 'SameSite=Strict', `Max-Age=${maxAgeSeconds}`,
    config.secureCookies ? 'Secure' : '',
  ].filter(Boolean).join('; ');
}

const sessionCookie = (value, maxAgeSeconds) => buildCookie(COOKIE_NAME, value, maxAgeSeconds, '/');
const deviceCookie = (id) => buildCookie(DEVICE_COOKIE, `${id}.${signDevice(id)}`, DEVICE_COOKIE_SECONDS, '/api/login');

/** Id of a browser that logged in before, or ''. */
function readDevice(req) {
  const [id, signature] = readCookie(req.headers.cookie, DEVICE_COOKIE).split('.');
  return id && signature && safeEqualStrings(signature, signDevice(id)) ? id : '';
}

export async function handleLogin(req, res) {
  const deviceId = readDevice(req);
  const budgets = loginBudgets(req, deviceId); // first: the address is gone once the client hangs up
  const { password } = await readJsonBody(req, 4096);
  // No await from here on: check + count happen in one go, so parallel guesses cannot slip past the limit.
  if (isLoginBlocked(budgets)) throw new HttpError(429, 'Có quá nhiều lần nhập sai mật khẩu. Vui lòng thử lại sau khoảng 10 phút.');
  if (typeof password !== 'string' || !timingSafeEqual(digest(password), digest(config.adminPassword))) {
    countFailedLogin(budgets);
    throw new HttpError(401, 'Mật khẩu không đúng.');
  }
  countSuccessfulLogin(budgets);
  res.setHeader('Set-Cookie', [
    sessionCookie(createSessionToken(), Math.floor(config.sessionTtlMs / 1000)),
    deviceCookie(deviceId || randomBytes(16).toString('hex')),
  ]);
  sendJson(res, 200, { authenticated: true });
}

export function handleLogout(req, res) {
  const session = readSession(req);
  for (const [signature, expiresAt] of signedOut) if (expiresAt <= Date.now()) signedOut.delete(signature);
  if (session) signedOut.set(session.signature, session.expiresAt);
  res.setHeader('Set-Cookie', sessionCookie('', 0));
  sendJson(res, 200, { authenticated: false });
}
