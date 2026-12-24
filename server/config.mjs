/**
 * Runtime configuration: paths, limits and secrets from environment variables or a local .env file.
 * No external dependencies — the .env parser below handles KEY=value lines, comments and quotes.
 */
import { existsSync, readFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

/** Load .env without overriding variables that are already set in the real environment. */
function loadDotEnv(file) {
  if (!existsSync(file)) return;
  for (const line of readFileSync(file, 'utf8').split(/\r?\n/)) {
    if (/^\s*(#|$)/.test(line)) continue;
    const match = /^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/.exec(line);
    if (!match) continue;
    let value = match[2];
    if (/^(['"]).*\1$/.test(value)) value = value.slice(1, -1);
    if (process.env[match[1]] === undefined) process.env[match[1]] = value;
  }
}

loadDotEnv(path.join(ROOT, '.env'));

const env = process.env;
const isProduction = env.NODE_ENV === 'production';
// Runtime data lives in data/cms/ by default (kept apart from files of other tools in data/).
const dataDir = path.resolve(ROOT, env.DATA_DIR || 'data/cms');

export const config = {
  root: ROOT,
  isProduction,
  port: Number(env.PORT) || 3000,
  host: env.HOST || (isProduction ? '0.0.0.0' : '127.0.0.1'),
  publicDir: path.join(ROOT, 'public'),
  dataDir,
  uploadsDir: path.join(dataDir, 'uploads'),
  revisionsDir: path.join(dataDir, 'revisions'),
  seedFile: path.join(ROOT, 'data', 'seed-content.json'),
  adminPassword: env.ADMIN_PASSWORD || '',
  // Without SESSION_SECRET, sessions are only valid until the server restarts.
  sessionSecret: env.SESSION_SECRET || randomBytes(32).toString('hex'),
  secureCookies: env.COOKIE_SECURE ? env.COOKIE_SECURE === 'true' : isProduction,
  trustProxy: env.TRUST_PROXY === 'true',
  sessionTtlMs: 12 * 60 * 60 * 1000,
  limits: {
    jsonBytes: 2 * 1024 * 1024,
    uploadBytes: 80 * 1024 * 1024,
    maxRevisions: 30,
    loginAttempts: 5, // wrong passwords per visitor…
    loginAttemptsTotal: 50, // …and from everyone together, within loginWindowMs
    loginWindowMs: 10 * 60 * 1000,
  },
};

/** Make sure an admin password exists; in development a random one is generated and printed. */
export function ensureAdminPassword() {
  if (!config.adminPassword) {
    if (config.isProduction) {
      throw new Error('Chưa đặt ADMIN_PASSWORD. Thêm biến môi trường ADMIN_PASSWORD (tối thiểu 10 ký tự) rồi chạy lại.');
    }
    config.adminPassword = randomBytes(9).toString('base64url');
    console.warn(`\n⚠  Chưa đặt ADMIN_PASSWORD trong .env — mật khẩu tạm cho lần chạy này: ${config.adminPassword}\n`);
  }
  if (config.isProduction && config.adminPassword.length < 10) {
    throw new Error('ADMIN_PASSWORD quá ngắn: cần tối thiểu 10 ký tự khi chạy production.');
  }
}
