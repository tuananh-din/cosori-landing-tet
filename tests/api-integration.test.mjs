/**
 * API integration tests: real HTTP server (createAppServer on an ephemeral port) against a temp DATA_DIR.
 * Covers session/login/CSRF/rate limit, draft + 409, publish -> public page, revisions, discard,
 * media, static serving (traversal, headers, Range) and logout.
 * NOTE: the login rate limiter is module-global per IP, so the rate-limit case is the LAST test here.
 */
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { createTempDataDir, http, listen, login, removeDir, sendRawPath, setTestEnv, ADMIN_PASSWORD } from './support-test-env.mjs';

const dataDir = await createTempDataDir('api');
setTestEnv(dataDir);
const { config } = await import('../server/config.mjs');
const { ensureContentFiles } = await import('../server/content-store.mjs');
const { createAppServer } = await import('../server/app-server.mjs');
const { createSessionToken } = await import('../server/auth-session.mjs');

const seed = JSON.parse(await readFile(path.join(config.root, 'data', 'seed-content.json'), 'utf8'));
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);

let server;
let base;
let cookie;

before(async () => {
  await ensureContentFiles();
  server = await listen(createAppServer());
  base = server.baseUrl;
});

after(async () => {
  await server?.close();
  await removeDir(dataDir);
});

describe('session and login', () => {
  it('GET /api/session reports unauthenticated without a cookie', async () => {
    const res = await http(base, 'GET', '/api/session');
    assert.equal(res.status, 200);
    assert.deepEqual(res.data, { authenticated: false });
  });

  it('wrong password returns 401 with a Vietnamese message and no cookie', async () => {
    const res = await http(base, 'POST', '/api/login', { json: { password: 'wrong-password-xx' } });
    assert.equal(res.status, 401);
    assert.ok(res.data.error);
    assert.equal(res.headers.get('set-cookie'), null);
  });

  it('non-string password is rejected as wrong (401), not a crash (500)', async () => {
    const res = await http(base, 'POST', '/api/login', { json: { password: 12345678901 } });
    assert.equal(res.status, 401);
  });

  it('a body that is JSON but not an object is 400, not a crash (500)', async () => {
    assert.equal((await http(base, 'POST', '/api/login', { json: null })).status, 400);
  });

  it('login without the x-cms-request header is refused with 403 (CSRF guard)', async () => {
    const res = await http(base, 'POST', '/api/login', { json: { password: ADMIN_PASSWORD }, csrf: false });
    assert.equal(res.status, 403);
  });

  it('correct password sets an HttpOnly, SameSite=Strict session cookie', async () => {
    const res = await http(base, 'POST', '/api/login', { json: { password: ADMIN_PASSWORD } });
    assert.equal(res.status, 200);
    assert.deepEqual(res.data, { authenticated: true });
    const setCookie = res.headers.get('set-cookie');
    assert.match(setCookie, /^cosori_cms_session=\d+\.[A-Za-z0-9_-]+;/);
    assert.match(setCookie, /HttpOnly/);
    assert.match(setCookie, /SameSite=Strict/);
    assert.match(setCookie, /Path=\//);
    assert.equal(/;\s*Secure/.test(setCookie), false, 'Secure flag off when COOKIE_SECURE=false');
    cookie = setCookie.split(';')[0];
  });

  it('GET /api/session reports authenticated with the cookie', async () => {
    const res = await http(base, 'GET', '/api/session', { cookie });
    assert.deepEqual(res.data, { authenticated: true });
  });

  it('a tampered signature is rejected (401)', async () => {
    const forged = `${cookie.slice(0, -1)}${cookie.endsWith('a') ? 'b' : 'a'}`;
    const res = await http(base, 'GET', '/api/content', { cookie: forged });
    assert.equal(res.status, 401);
  });

  it('a validly signed but expired token is rejected (401)', async () => {
    const expired = `cosori_cms_session=${createSessionToken(Date.now() - 1000)}`;
    const res = await http(base, 'GET', '/api/content', { cookie: expired });
    assert.equal(res.status, 401);
  });

  it('protected routes return 401 without a session', async () => {
    assert.equal((await http(base, 'GET', '/api/content')).status, 401);
    assert.equal((await http(base, 'GET', '/api/revisions')).status, 401);
    assert.equal((await http(base, 'GET', '/api/media')).status, 401);
  });

  it('unknown API path is 404 JSON, wrong method on a known API path is 405', async () => {
    const missing = await http(base, 'GET', '/api/nope', { cookie });
    assert.equal(missing.status, 404);
    assert.ok(missing.data.error);
    assert.equal((await http(base, 'PATCH', '/api/content', { cookie })).status, 405);
  });
});

describe('draft, conflicts and publish', () => {
  it('GET /api/content returns the seeded draft and published state', async () => {
    const res = await http(base, 'GET', '/api/content', { cookie });
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('cache-control'), 'no-store');
    assert.equal(res.data.draft.rev, 1);
    assert.equal(res.data.published.rev, 1);
    assert.equal(res.data.hasUnpublishedChanges, false);
  });

  it('PUT draft without the CSRF header is 403 and changes nothing', async () => {
    const content = structuredClone(seed);
    const res = await http(base, 'PUT', '/api/content/draft', { cookie, json: { content, baseRev: 1 }, csrf: false });
    assert.equal(res.status, 403);
    assert.equal((await http(base, 'GET', '/api/content', { cookie })).data.draft.rev, 1);
  });

  it('PUT draft with a non-JSON content type is 415', async () => {
    const res = await http(base, 'PUT', '/api/content/draft', { cookie, raw: 'plain', contentType: 'text/plain' });
    assert.equal(res.status, 415);
  });

  it('PUT draft saves and bumps rev; a stale baseRev returns 409 with currentRev', async () => {
    const content = structuredClone(seed);
    content.site.title = 'Tiêu đề nháp qua API nơi hội thoại dài';
    const saved = await http(base, 'PUT', '/api/content/draft', { cookie, json: { content, baseRev: 1 } });
    assert.equal(saved.status, 200);
    assert.equal(saved.data.rev, 2);
    assert.equal(saved.data.hasUnpublishedChanges, true);

    const other = structuredClone(seed);
    other.site.title = 'Nội dung khác, gửi từ một trang quản trị chưa biết bản nháp mới';
    const stale = await http(base, 'PUT', '/api/content/draft', { cookie, json: { content: other, baseRev: 1 } });
    assert.equal(stale.status, 409);
    assert.equal(stale.data.currentRev, 2);
    assert.ok(stale.data.error);
  });

  it('PUT draft over the JSON size limit gets a proper 413 answer', async () => {
    const res = await http(base, 'PUT', '/api/content/draft', { cookie, json: { content: { filler: 'x'.repeat(config.limits.jsonBytes) }, baseRev: 1 } });
    assert.equal(res.status, 413);
    assert.ok(res.data.error);
  });

  it('PUT draft with invalid structure is 422 and the draft stays at its rev', async () => {
    const bad = structuredClone(seed);
    bad.sections[1].id = 'top';
    const res = await http(base, 'PUT', '/api/content/draft', { cookie, json: { content: bad, baseRev: 2 } });
    assert.equal(res.status, 422);
    assert.equal((await http(base, 'GET', '/api/content', { cookie })).data.draft.rev, 2);
  });

  it('the public page does not show the draft title before publish', async () => {
    const res = await http(base, 'GET', '/');
    assert.equal(res.status, 200);
    assert.equal(res.text.includes('Tiêu đề nháp qua API'), false);
  });

  it('publish makes the new title appear on GET /', async () => {
    const draft = await http(base, 'GET', '/api/content', { cookie });
    const res = await http(base, 'POST', '/api/content/publish', {
      cookie, json: { content: draft.data.draft.content, baseRev: draft.data.draft.rev },
    });
    assert.equal(res.status, 200);
    assert.equal(res.data.hasUnpublishedChanges, false);
    assert.equal(res.data.published.rev, 2);
    const page = await http(base, 'GET', '/');
    assert.ok(page.text.includes('<title>Tiêu đề nháp qua API nơi hội thoại dài</title>'));
    assert.equal(page.headers.get('cache-control'), 'no-cache');
  });

  it('publish with a stale baseRev is 409 and does not change the public page', async () => {
    const res = await http(base, 'POST', '/api/content/publish', { cookie, json: { content: seed, baseRev: 1 } });
    assert.equal(res.status, 409);
    assert.ok((await http(base, 'GET', '/')).text.includes('Tiêu đề nháp qua API'));
  });
});

describe('revisions and discard', () => {
  it('GET /api/revisions lists the publish history newest first', async () => {
    const res = await http(base, 'GET', '/api/revisions', { cookie });
    assert.equal(res.status, 200);
    assert.ok(res.data.revisions.length >= 2);
  });

  it('restore loads an old revision into the draft (public page unchanged)', async () => {
    const { revisions } = (await http(base, 'GET', '/api/revisions', { cookie })).data;
    const oldest = revisions[revisions.length - 1];
    const url = `/api/revisions/${encodeURIComponent(oldest.id)}/restore`;
    const { rev } = (await http(base, 'GET', '/api/content', { cookie })).data.draft;
    const stale = await http(base, 'POST', url, { cookie, json: { baseRev: rev - 1 } });
    assert.equal(stale.status, 409, 'the draft was changed after this editor had loaded it');
    assert.equal(stale.data.currentRev, rev);
    assert.equal((await http(base, 'POST', url, { cookie })).status, 415, 'a request that does not say which version it knows');
    const res = await http(base, 'POST', url, { cookie, json: { baseRev: rev } });
    assert.equal(res.status, 200);
    assert.equal(res.data.draft.content.site.title, seed.site.title);
    assert.equal(res.data.hasUnpublishedChanges, true);
    assert.ok((await http(base, 'GET', '/')).text.includes('Tiêu đề nháp qua API'));
  });

  it('restore with a malformed or unknown id is 400 or 404', async () => {
    assert.equal((await http(base, 'POST', '/api/revisions/..%2Fx/restore', { cookie, json: {} })).status, 400);
    assert.equal((await http(base, 'POST', '/api/revisions/2001-01-01T00-00-00-000Z/restore', { cookie, json: {} })).status, 404);
  });

  it('discard resets the draft to the published content', async () => {
    const { rev } = (await http(base, 'GET', '/api/content', { cookie })).data.draft;
    assert.equal((await http(base, 'POST', '/api/content/discard', { cookie, json: { baseRev: rev - 1 } })).status, 409);
    const res = await http(base, 'POST', '/api/content/discard', { cookie, json: { baseRev: rev } });
    assert.equal(res.status, 200);
    assert.equal(res.data.hasUnpublishedChanges, false);
    assert.equal(res.data.draft.content.site.title, 'Tiêu đề nháp qua API nơi hội thoại dài');
  });
});

/** Regression: `stories: {}` passed the structure rules, was published and made every visit to / answer 500. */
describe('publishing content with broken field data', () => {
  const publish = async (change) => {
    const { draft } = (await http(base, 'GET', '/api/content', { cookie })).data;
    const content = structuredClone(draft.content);
    change(content, (type) => content.sections.find((s) => s.type === type));
    return http(base, 'POST', '/api/content/publish', { cookie, json: { content, baseRev: draft.rev } });
  };
  const publicPage = () => http(base, 'GET', '/');
  let original;

  before(async () => { original = (await http(base, 'GET', '/api/content', { cookie })).data.draft.content; });
  after(() => publish((content) => { Object.assign(content, structuredClone(original)); }));

  it('lists with the wrong type count as empty: the page still opens', async () => {
    const res = await publish((_content, section) => {
      section('video').data.stories = {};
      section('recipes').data.recipes = 'oops';
      section('products').data.compare.rows = { a: 1 };
    });
    assert.equal(res.status, 200);
    const page = await publicPage();
    assert.equal(page.status, 200);
    assert.ok(page.text.includes('data-cms-section="footer"'));
  });

  it('text fields that hold an object count as empty too', async () => {
    const res = await publish((content, section) => {
      content.site.title = { toString: null };
      section('hero').data.titleLine1 = { toString: null };
      section('promo').data.title = { vi: 'Ưu đãi' };
      section('footer').data.address = ['a', 'b'];
      content.products[0].name = {};
    });
    assert.equal(res.status, 200);
    const page = await publicPage();
    assert.equal(page.status, 200);
    assert.equal(page.text.includes('[object Object]'), false);
  });
});

describe('media API', () => {
  let uploaded;

  it('uploads a PNG with a raw body and returns 201 with a /uploads URL', async () => {
    const res = await http(base, 'POST', '/api/media?name=Logo%20Test.PNG', { cookie, raw: PNG, contentType: 'image/png' });
    assert.equal(res.status, 201);
    assert.match(res.data.name, /^logo-test-[0-9a-f]{6}\.png$/);
    assert.equal(res.data.url, `/uploads/${res.data.name}`);
    uploaded = res.data;
  });

  it('refuses SVG and HTML uploads with 415', async () => {
    const svg = await http(base, 'POST', '/api/media?name=x.svg', { cookie, raw: '<svg/>', contentType: 'image/svg+xml' });
    const html = await http(base, 'POST', '/api/media?name=x.html', { cookie, raw: '<b>x</b>', contentType: 'text/html' });
    assert.equal(svg.status, 415);
    assert.equal(html.status, 415);
  });

  it('lists the uploaded file', async () => {
    const res = await http(base, 'GET', '/api/media', { cookie });
    assert.ok(res.data.items.some((i) => i.name === uploaded.name));
  });

  it('the uploaded file is served with its image MIME type', async () => {
    const res = await http(base, 'GET', uploaded.url);
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('content-type'), 'image/png');
  });

  it('import validates the URL before any fetch (400 for non-http and private hosts)', async () => {
    assert.equal((await http(base, 'POST', '/api/media/import', { cookie, json: { url: 'file:///etc/hosts' } })).status, 400);
    assert.equal((await http(base, 'POST', '/api/media/import', { cookie, json: { url: 'http://127.0.0.1/a.png' } })).status, 400);
  });

  it('marks a file as live only while the published page uses it', async () => {
    const isLive = async () => (await http(base, 'GET', '/api/media', { cookie })).data.items.find((i) => i.name === uploaded.name).live;
    const publishImage = async (image) => {
      const { draft } = (await http(base, 'GET', '/api/content', { cookie })).data;
      draft.content.sections.find((s) => s.type === 'hero').data.image = image;
      const res = await http(base, 'POST', '/api/content/publish', { cookie, json: { content: draft.content, baseRev: draft.rev } });
      assert.equal(res.status, 200);
    };
    assert.equal(await isLive(), false);
    await publishImage(uploaded.url);
    assert.equal(await isLive(), true);
    await publishImage('https://cdn.example/other.png');
    assert.equal(await isLive(), false);
  });

  it('deletes the file (200), then 404s, and rejects traversal names (400)', async () => {
    assert.equal((await http(base, 'DELETE', `/api/media/${encodeURIComponent(uploaded.name)}`, { cookie })).status, 200);
    assert.equal((await http(base, 'DELETE', `/api/media/${encodeURIComponent(uploaded.name)}`, { cookie })).status, 404);
    assert.equal((await http(base, 'DELETE', '/api/media/..%2Fcontent-draft.json', { cookie })).status, 400);
  });
});

describe('static serving, headers and Range', () => {
  let media;

  before(async () => {
    const res = await http(base, 'POST', '/api/media?name=range.webp', { cookie, raw: Buffer.from('0123456789'), contentType: 'image/webp' });
    media = res.data;
  });

  it('admin and API answer only to their plain address, so a proxy rule for /admin/ and /api/ covers them', async () => {
    for (const path of ['//x/admin/', '///x/admin/', '/\\x/admin/', '/admin\\', '/admin\\index.html', '/x/../admin/', '/x/%2e%2e/admin/', '/./admin/']) {
      const { status, text } = await sendRawPath(base, 'GET', path);
      assert.ok([400, 404].includes(status), `${path} -> ${status}`);
      assert.equal(text.includes('admin-app.mjs'), false, path);
    }
    for (const path of ['//x/api/login', '/api\\login', '/x/../api/login']) {
      const { status } = await sendRawPath(base, 'POST', path);
      assert.ok([400, 405].includes(status), `${path} -> ${status}`);
    }
  });

  it('accepts request lines with the full address, as some proxies and health checks send them', async () => {
    assert.match((await sendRawPath(base, 'GET', 'http://cosori.example/?utm_source=fb')).text, /data-cms-section="hero"/);
    assert.equal((await sendRawPath(base, 'HEAD', 'http://cosori.example:80/healthz')).status, 200);
    assert.equal((await sendRawPath(base, 'GET', 'http://cosori.example//x/admin/')).status, 404);
    assert.equal((await sendRawPath(base, 'GET', 'http://cosori.example/x/../admin/')).status, 400);
  });

  it('a doubled slash in an ad link still opens the home page and keeps the campaign parameters', async () => {
    const { status, location } = await sendRawPath(base, 'GET', '//?utm_source=fb&utm_campaign=tet');
    assert.deepEqual([status, location], [302, '/?utm_source=fb&utm_campaign=tet']);
    assert.equal((await http(base, 'GET', '/?utm_source=fb')).status, 200);
  });

  it('serves the admin SPA entry, the landing CSS and shared modules', async () => {
    const admin = await http(base, 'GET', '/admin/');
    assert.equal(admin.status, 200);
    assert.match(admin.headers.get('content-type'), /^text\/html/);
    assert.equal((await http(base, 'GET', '/assets/landing.css')).status, 200);
    const mod = await http(base, 'GET', '/shared/html-escape-and-url-sanitizer.mjs');
    assert.equal(mod.headers.get('content-type'), 'text/javascript; charset=utf-8');
  });

  it('/assets/ and /shared/ give access to their own folder only', async () => {
    for (const target of ['/assets/..%2fadmin%2fpreview.html', '/shared/..%2fassets%2flanding.css', '/assets/', '/shared/']) {
      assert.equal((await http(base, 'GET', target)).status, 404, target);
    }
  });

  it('/uploads/ serves media files only: an upload in progress or a stray file stays private', async () => {
    for (const name of ['clip-abc123.mp4.part', 'page.html']) {
      await writeFile(path.join(config.uploadsDir, name), 'not public');
      assert.equal((await http(base, 'GET', `/uploads/${name}`)).status, 404, name);
    }
  });

  it('/admin redirects to /admin/ and /healthz answers ok', async () => {
    const redirect = await http(base, 'GET', '/admin');
    assert.equal(redirect.status, 302);
    assert.equal(redirect.headers.get('location'), '/admin/');
    assert.deepEqual((await http(base, 'GET', '/healthz')).data, { ok: true });
  });

  it('traversal attempts through static roots return 404', async () => {
    const attempts = [
      '/assets/..%2F..%2Fpackage.json',
      '/shared/..%2F..%2Fpackage.json',
      '/admin/..%2F..%2Fpackage.json',
      '/uploads/..%2F..%2Fcontent-draft.json',
      '/assets/%2e%2e%2f%2e%2e%2fpackage.json',
      '/shared/%00.mjs',
    ];
    for (const attempt of attempts) {
      const res = await http(base, 'GET', attempt);
      assert.equal(res.status, 404, attempt);
    }
  });

  it('missing files and unknown pages are 404 HTML', async () => {
    const res = await http(base, 'GET', '/no-such-page');
    assert.equal(res.status, 404);
    assert.match(res.headers.get('content-type'), /^text\/html/);
  });

  it('sets nosniff, SAMEORIGIN and referrer policy on every response', async () => {
    for (const p of ['/', '/api/session', '/admin/', '/missing']) {
      const res = await http(base, 'GET', p);
      assert.equal(res.headers.get('x-content-type-options'), 'nosniff', p);
      assert.equal(res.headers.get('x-frame-options'), 'SAMEORIGIN', p);
      assert.equal(res.headers.get('referrer-policy'), 'strict-origin-when-cross-origin', p);
    }
  });

  it('sends a strict Content-Security-Policy for the admin and a GTM-friendly one for the page', async () => {
    const admin = (await http(base, 'GET', '/admin/')).headers.get('content-security-policy');
    assert.match(admin, /default-src 'self'/);
    assert.doesNotMatch(admin, /script-src|unsafe-eval/); // scripts fall back to 'self'
    assert.match(admin, /object-src 'none'/);
    const page = (await http(base, 'GET', '/')).headers.get('content-security-policy');
    assert.match(page, /object-src 'none'/);
    assert.doesNotMatch(page, /default-src|script-src/); // would block Google Tag Manager
  });

  it('answers a byte Range request with 206 and the right Content-Range', async () => {
    const res = await http(base, 'GET', media.url, { headers: { range: 'bytes=2-5' } });
    assert.equal(res.status, 206);
    assert.equal(res.headers.get('content-range'), `bytes 2-5/10`);
    assert.equal(res.text, '2345');
  });

  it('answers an unsatisfiable Range with 416', async () => {
    const res = await http(base, 'GET', media.url, { headers: { range: 'bytes=50-60' } });
    assert.equal(res.status, 416);
  });

  it('returns 304 when If-None-Match matches the ETag', async () => {
    const first = await http(base, 'GET', media.url);
    const etag = first.headers.get('etag');
    const res = await http(base, 'GET', media.url, { headers: { 'if-none-match': etag } });
    assert.equal(res.status, 304);
  });

  it('rejects non-GET/HEAD requests to public pages with 405', async () => {
    assert.equal((await http(base, 'POST', '/')).status, 405);
  });
});

describe('logout', () => {
  it('logout clears the cookie with Max-Age=0', async () => {
    const res = await http(base, 'POST', '/api/logout', { cookie });
    assert.equal(res.status, 200);
    assert.match(res.headers.get('set-cookie'), /Max-Age=0/);
  });

  it('a copied session cookie is rejected after logout', async () => {
    const res = await http(base, 'GET', '/api/content', { cookie });
    assert.equal(res.status, 401);
  });
});

describe('sessions depend on the password', () => {
  it('changing ADMIN_PASSWORD signs out existing sessions', async () => {
    const other = await login(base);
    assert.equal((await http(base, 'GET', '/api/content', { cookie: other })).status, 200);
    const original = config.adminPassword;
    config.adminPassword = 'a-brand-new-password';
    try {
      assert.equal((await http(base, 'GET', '/api/content', { cookie: other })).status, 401);
    } finally {
      config.adminPassword = original;
    }
  });
});

describe('login rate limit behind a proxy (own counters per forwarded IP)', () => {
  const guess = (forwarded) => http(base, 'POST', '/api/login', {
    json: { password: 'wrong-password-xx' }, headers: { 'x-forwarded-for': forwarded },
  });

  before(() => { config.trustProxy = true; });
  after(() => { config.trustProxy = false; });

  it('forged leading X-Forwarded-For entries do not reset the counter', async () => {
    const statuses = [];
    for (let i = 0; i < 7; i += 1) statuses.push((await guess(`10.9.8.${i}, 198.51.100.7`)).status);
    assert.deepEqual(statuses, [401, 401, 401, 401, 401, 429, 429]);
  });

  it('parallel guesses cannot slip past the limit', async () => {
    const statuses = await Promise.all(Array.from({ length: 30 }, async () => (await guess('198.51.100.8')).status));
    assert.equal(statuses.filter((s) => s === 401).length, config.limits.loginAttempts);
    assert.equal(statuses.filter((s) => s === 429).length, 30 - config.limits.loginAttempts);
  });
});

describe('login rate limit (runs late: the counters are shared by the whole file)', () => {
  it('blocks login with 429 after repeated failures, even with the correct password', async () => {
    let blockedAt = 0;
    for (let i = 1; i <= 8 && !blockedAt; i += 1) {
      const res = await http(base, 'POST', '/api/login', { json: { password: 'wrong-password-xx' } });
      if (res.status === 429) blockedAt = i;
      else assert.equal(res.status, 401, `attempt ${i}`);
    }
    assert.ok(blockedAt > 0 && blockedAt <= 6, `429 should start after 5 failures, got attempt ${blockedAt}`);
    const correct = await http(base, 'POST', '/api/login', { json: { password: ADMIN_PASSWORD } });
    assert.equal(correct.status, 429);
  });
});

describe('remembered browsers (runs last: it uses up the budget shared by all strangers)', () => {
  const loginFrom = (address, password, cookies) => http(base, 'POST', '/api/login', {
    json: { password }, cookie: cookies, headers: { 'x-forwarded-for': address },
  });
  let remembered = '';

  before(() => { config.trustProxy = true; });
  after(() => { config.trustProxy = false; });

  it('a login sets a second cookie that only goes to the login endpoint', async () => {
    const res = await loginFrom('192.0.2.1', ADMIN_PASSWORD);
    const device = res.headers.getSetCookie()[1];
    assert.match(device, /^cosori_cms_device=[0-9a-f]{32}\.[\w-]{43}; Path=\/api\/login; HttpOnly; SameSite=Strict; Max-Age=31536000$/);
    remembered = device.split(';')[0];
    assert.equal((await http(base, 'GET', '/api/content', { cookie: remembered })).status, 401, 'it gives no access');
  });

  it('strangers can keep out new browsers for a while, but not one that logged in before', async () => {
    let status = 401;
    for (let i = 1; status === 401 && i <= 60; i += 1) status = (await loginFrom(`203.0.113.${i}`, 'wrong-password-xx')).status;
    assert.equal(status, 429, 'the shared budget is used up');
    assert.equal((await loginFrom('192.0.2.50', ADMIN_PASSWORD)).status, 429);
    assert.equal((await loginFrom('192.0.2.50', ADMIN_PASSWORD, remembered)).status, 200);
  });

  it('a forged device cookie counts as a stranger', async () => {
    const [id] = remembered.split('.');
    for (const forged of [`${id}.${'A'.repeat(43)}`, id, 'cosori_cms_device=.', `${remembered}x`]) {
      assert.equal((await loginFrom('192.0.2.51', ADMIN_PASSWORD, forged)).status, 429, forged.slice(0, 30));
    }
  });

  it('a new password forgets every browser: cookies collected before give no extra guesses', async () => {
    const original = config.adminPassword;
    config.adminPassword = 'a-brand-new-password';
    try {
      assert.equal((await loginFrom('192.0.2.52', config.adminPassword, remembered)).status, 429);
    } finally {
      config.adminPassword = original;
    }
    assert.equal((await loginFrom('192.0.2.52', ADMIN_PASSWORD, remembered)).status, 200);
  });

  it('a device cookie cannot be passed off as a session', async () => {
    const [id, signature] = remembered.split('=')[1].split('.');
    for (const value of [`${id}.${signature}`, `device ${id}.${signature}`]) {
      assert.equal((await http(base, 'GET', '/api/content', { cookie: `cosori_cms_session=${value}` })).status, 401);
    }
  });
});
