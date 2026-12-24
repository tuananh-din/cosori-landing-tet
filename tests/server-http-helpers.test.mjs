/**
 * Unit tests: HTTP helpers (Range parsing, traversal-safe path resolution, JSON body limits, responses).
 * http-helpers.mjs does not import server config, so no env setup is needed.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { Readable } from 'node:stream';
import {
  applySecurityHeaders, HttpError, parseRange, readJsonBody, resolveInside, sendHtml, sendJson,
} from '../server/http-helpers.mjs';

describe('parseRange', () => {
  const SIZE = 1000;

  it('returns null when there is no usable Range header (full response)', () => {
    assert.equal(parseRange(undefined, SIZE), null);
    assert.equal(parseRange('', SIZE), null);
    assert.equal(parseRange('items=0-1', SIZE), null);
    assert.equal(parseRange('bytes=', SIZE), null);
    assert.equal(parseRange('bytes=abc', SIZE), null);
    assert.equal(parseRange('bytes=0-1,5-6', SIZE), null, 'multi-range is ignored');
  });

  it('parses explicit, open-ended and suffix ranges', () => {
    assert.deepEqual(parseRange('bytes=0-499', SIZE), { start: 0, end: 499 });
    assert.deepEqual(parseRange('bytes=500-', SIZE), { start: 500, end: 999 });
    assert.deepEqual(parseRange('bytes=-200', SIZE), { start: 800, end: 999 });
  });

  it('clamps ends past EOF and oversized suffixes', () => {
    assert.deepEqual(parseRange('bytes=0-5000', SIZE), { start: 0, end: 999 });
    assert.deepEqual(parseRange('bytes=-5000', SIZE), { start: 0, end: 999 });
  });

  it('marks unsatisfiable ranges as invalid (416 upstream)', () => {
    assert.equal(parseRange('bytes=900-100', SIZE), 'invalid');
    assert.equal(parseRange('bytes=1000-', SIZE), 'invalid');
    assert.equal(parseRange('bytes=-0', SIZE), 'invalid');
    assert.equal(parseRange('bytes=-', SIZE), 'invalid');
    assert.equal(parseRange('bytes=0-', 0), 'invalid', 'empty file');
  });
});

describe('resolveInside', () => {
  const base = path.resolve('/srv/static-root');

  it('resolves ordinary paths inside the base dir', () => {
    assert.equal(resolveInside(base, '/a.txt'), path.join(base, 'a.txt'));
    assert.equal(resolveInside(base, '/sub/dir/b.css'), path.join(base, 'sub', 'dir', 'b.css'));
    assert.equal(resolveInside(base, '/'), base);
  });

  it('never returns a path outside the base dir for traversal attempts', () => {
    const attempts = ['/../../etc/passwd', '/..%2f..%2fetc%2fpasswd', '/%2e%2e/%2e%2e/secret', '/..\\..\\secret', '/a/../../b', '../../x'];
    for (const attempt of attempts) {
      const resolved = resolveInside(base, attempt);
      if (resolved !== null) assert.ok(resolved === base || resolved.startsWith(base + path.sep), `${attempt} -> ${resolved}`);
    }
  });

  it('rejects null bytes and malformed percent-encoding', () => {
    assert.equal(resolveInside(base, '/a%00.txt'), null);
    assert.equal(resolveInside(base, '/%E0%A4%A'), null);
  });
});

describe('readJsonBody', () => {
  const request = (body, contentType = 'application/json') => Object.assign(Readable.from(body.map((b) => Buffer.from(b))), {
    headers: contentType ? { 'content-type': contentType } : {},
  });

  it('parses a JSON body', async () => {
    assert.deepEqual(await readJsonBody(request(['{"a":', '"ok"}']), 1024), { a: 'ok' });
  });

  it('treats an empty body as {}', async () => {
    assert.deepEqual(await readJsonBody(request([]), 1024), {});
  });

  it('rejects non-JSON content types with 415', async () => {
    await assert.rejects(readJsonBody(request(['{}'], 'text/plain'), 1024), (err) => err instanceof HttpError && err.status === 415);
    await assert.rejects(readJsonBody(request(['{}'], ''), 1024), (err) => err.status === 415);
  });

  it('rejects malformed JSON with 400', async () => {
    await assert.rejects(readJsonBody(request(['{not json']), 1024), (err) => err.status === 400);
  });

  // Regression: `null` is valid JSON, so handlers crashed with 500 while reading a field from it.
  it('rejects JSON that is not an object with 400', async () => {
    for (const body of ['null', '5', '"text"', 'true', '[]']) {
      await assert.rejects(readJsonBody(request([body]), 1024), (err) => err.status === 400, body);
    }
  });

  it('enforces the byte limit (413), counting bytes not characters', async () => {
    await assert.rejects(readJsonBody(request(['{"a":"', 'x'.repeat(40), '"}']), 20), (err) => err.status === 413);
    // Vietnamese text: 3 bytes per character in UTF-8, so 10 chars = 30 bytes.
    await assert.rejects(readJsonBody(request(['{"a":"', 'ệ'.repeat(10), '"}']), 20), (err) => err.status === 413);
    assert.deepEqual(await readJsonBody(request(['{"a":"', 'ệ'.repeat(3), '"}']), 20), { a: 'ệệệ' });
  });
});

describe('response helpers', () => {
  const fakeRes = () => {
    const res = { headers: {}, status: 0, body: '' };
    res.writeHead = (status, headers = {}) => { res.status = status; Object.assign(res.headers, headers); return res; };
    res.setHeader = (name, value) => { res.headers[name] = value; };
    res.end = (body = '') => { res.body = body; };
    return res;
  };

  it('sendJson sets JSON type, no-store and the UTF-8 byte length', () => {
    const res = fakeRes();
    sendJson(res, 201, { name: 'Ảnh' });
    assert.equal(res.status, 201);
    assert.equal(res.headers['Content-Type'], 'application/json; charset=utf-8');
    assert.equal(res.headers['Cache-Control'], 'no-store');
    assert.equal(res.headers['Content-Length'], Buffer.byteLength(res.body));
    assert.deepEqual(JSON.parse(res.body), { name: 'Ảnh' });
  });

  it('sendHtml defaults to no-cache and honours a custom cache policy', () => {
    const res = fakeRes();
    sendHtml(res, 200, '<p>Xin chào</p>');
    assert.equal(res.headers['Cache-Control'], 'no-cache');
    assert.equal(res.headers['Content-Length'], Buffer.byteLength('<p>Xin chào</p>'));
    const cached = fakeRes();
    sendHtml(cached, 200, 'x', 'public, max-age=60');
    assert.equal(cached.headers['Cache-Control'], 'public, max-age=60');
  });

  it('applySecurityHeaders sets nosniff, SAMEORIGIN framing and a referrer policy', () => {
    const res = fakeRes();
    applySecurityHeaders(res);
    assert.equal(res.headers['X-Content-Type-Options'], 'nosniff');
    assert.equal(res.headers['X-Frame-Options'], 'SAMEORIGIN');
    assert.equal(res.headers['Referrer-Policy'], 'strict-origin-when-cross-origin');
  });

  it('HttpError carries status, message and details', () => {
    const err = new HttpError(409, 'conflict', { currentRev: 4 });
    assert.equal(err instanceof Error, true);
    assert.equal(err.status, 409);
    assert.equal(err.message, 'conflict');
    assert.deepEqual(err.details, { currentRev: 4 });
  });
});
