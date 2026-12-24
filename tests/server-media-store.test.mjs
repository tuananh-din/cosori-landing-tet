/**
 * Media store tests on a temp DATA_DIR: file naming, streamed uploads (type/size limits), listing,
 * deletion (traversal refused) and URL import (type/size guard, private hosts refused). No outbound
 * network: successful downloads come from a loopback server owned by this test file.
 */
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { Readable } from 'node:stream';
import { readdir, unlink, utimes, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { createTempDataDir, listen, removeDir, setTestEnv } from './support-test-env.mjs';

const dataDir = await createTempDataDir('media');
setTestEnv(dataDir);
const { config } = await import('../server/config.mjs');
const { ensureContentFiles } = await import('../server/content-store.mjs');
const media = await import('../server/media-store.mjs');

/** Fake request stream: a Readable with headers, like IncomingMessage. */
const fakeUpload = (chunks, headers = {}) => Object.assign(Readable.from(chunks), { headers });
const bytes = (n, byte = 0x61) => Buffer.alloc(n, byte);
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

describe('file naming', () => {
  it('slugifies Vietnamese diacritics and đ/Đ', () => {
    assert.equal(media.slugifyFileBase('Ảnh Tết Đẹp'), 'anh-tet-dep');
    assert.equal(media.slugifyFileBase('Đường Đất Ưu'), 'duong-dat-uu');
  });

  it('falls back to "file" when nothing usable remains and caps the base at 60 chars', () => {
    assert.equal(media.slugifyFileBase('###'), 'file');
    assert.equal(media.slugifyFileBase('a'.repeat(200)).length, 60);
  });

  it('builds <base>-<6 hex>.<ext> and never leaks the uppercase extension into the base', () => {
    const name = media.buildFileName('Ảnh Tết Đẹp.PNG', '');
    assert.match(name, /^anh-tet-dep-[0-9a-f]{6}\.png$/);
    assert.equal(media.buildFileName('photo.PNG', '').startsWith('photo-'), true);
    assert.equal(media.buildFileName('photo.PNG', '').includes('png-'), false);
  });

  it('normalises .jpeg to .jpg and takes the extension from MIME when the name has none', () => {
    assert.match(media.buildFileName('My File (1).JPEG', ''), /^my-file-1-[0-9a-f]{6}\.jpg$/);
    assert.match(media.buildFileName('noext', 'image/webp; charset=binary'), /^noext-[0-9a-f]{6}\.webp$/);
    assert.match(media.buildFileName('', 'video/mp4'), /^media-[0-9a-f]{6}\.mp4$/);
  });

  it('generates a different name each call (no overwrite of an existing file)', () => {
    assert.notEqual(media.buildFileName('a.png', ''), media.buildFileName('a.png', ''));
  });

  it('refuses SVG/HTML and names with no supported extension or MIME (415)', () => {
    for (const [name, mime] of [['x.svg', 'image/svg+xml'], ['a.html', 'text/html'], ['.png', ''], ['noext', 'text/plain']]) {
      assert.throws(() => media.buildFileName(name, mime), (err) => err.status === 415, `${name} / ${mime}`);
    }
  });

  // Regression: the MIME type was looked up in a plain object, so "constructor" gave a file named after Object's source code.
  it('refuses MIME types that are names of built-in object members (415)', () => {
    for (const mime of ['constructor', '__proto__', 'tostring', 'valueof']) {
      assert.throws(() => media.buildFileName('noext', mime), (err) => err.status === 415, mime);
    }
  });

  it('isMediaName accepts library files only', () => {
    for (const name of ['a.png', 'anh-tet-0a1b2c.webp', 'clip.MP4']) assert.equal(media.isMediaName(name), true, name);
    for (const name of ['clip-abc123.mp4.part', 'page.html', '.png', '../a.png', 'sub/a.png', 'a.constructor', '']) {
      assert.equal(media.isMediaName(name), false, name);
    }
  });

  it('does not trust a supported name over the MIME type when the name is a disguised HTML file', () => {
    // Extension wins when it is supported; the stored file is still a binary image name, not .html.
    assert.match(media.buildFileName('a.html', 'image/png'), /^a-[0-9a-f]{6}\.png$/);
  });
});

describe('media library on disk', () => {
  before(async () => {
    await ensureContentFiles();
  });

  after(async () => {
    await removeDir(dataDir);
  });

  it('saveUpload stores a PNG, returns metadata and leaves no .part file', async () => {
    const info = await media.saveUpload(fakeUpload([PNG], { 'content-type': 'image/png' }), 'Logo Cosori.PNG');
    assert.match(info.name, /^logo-cosori-[0-9a-f]{6}\.png$/);
    assert.equal(info.url, `/uploads/${info.name}`);
    assert.equal(info.type, 'image');
    assert.equal(info.size, PNG.length);
    assert.ok(!Number.isNaN(Date.parse(info.modifiedAt)));
    const names = await readdir(config.uploadsDir);
    assert.ok(names.includes(info.name));
    assert.equal(names.some((n) => n.endsWith('.part')), false);
  });

  it('saveUpload rejects SVG with 415 and writes nothing', async () => {
    const before = await readdir(config.uploadsDir);
    await assert.rejects(media.saveUpload(fakeUpload([Buffer.from('<svg onload=alert(1)>')], { 'content-type': 'image/svg+xml' }), 'x.svg'), (err) => err.status === 415);
    assert.deepEqual(await readdir(config.uploadsDir), before);
  });

  it('saveUpload rejects a declared Content-Length above the limit before reading (413)', async () => {
    const declared = String(config.limits.uploadBytes + 1);
    await assert.rejects(media.saveUpload(fakeUpload([], { 'content-type': 'image/png', 'content-length': declared }), 'big.png'), (err) => err.status === 413);
  });

  it('saveUpload aborts a streamed body over the limit (413) and removes the partial file', async () => {
    const limit = config.limits.uploadBytes;
    const chunk = bytes(1024 * 1024);
    const chunks = Array.from({ length: Math.ceil(limit / chunk.length) + 1 }, () => chunk);
    await assert.rejects(media.saveUpload(fakeUpload(chunks, { 'content-type': 'image/png' }), 'stream.png'), (err) => err.status === 413);
    const names = await readdir(config.uploadsDir);
    assert.equal(names.some((n) => n.startsWith('stream-')), false, 'no partial or final file left behind');
  });

  it('listMedia lists only supported media, newest first, and ignores other files', async () => {
    await writeFile(path.join(config.uploadsDir, 'notes.txt'), 'x');
    await writeFile(path.join(config.uploadsDir, 'bad name.png'), 'x');
    const { items } = { items: await media.listMedia() };
    assert.ok(items.length >= 1);
    assert.ok(items.every((i) => ['image', 'video'].includes(i.type)));
    assert.equal(items.some((i) => i.name === 'notes.txt'), false);
    assert.equal(items.some((i) => i.name === 'bad name.png'), false, 'names failing SAFE_NAME are hidden');
    const times = items.map((i) => i.modifiedAt);
    assert.deepEqual(times, [...times].sort().reverse());
  });

  it('removeUnfinishedUploads deletes old leftovers only, not an upload in progress or a file of somebody else', async () => {
    const twoHoursAgo = new Date(Date.now() - 2 * 60 * 60 * 1000);
    const names = { old: 'clip-0a1b2c.mp4.part', fresh: 'clip-3d4e5f.mp4.part', other: 'notes.txt.part', media: 'photo-6a7b8c.png' };
    for (const name of Object.values(names)) {
      const file = path.join(config.uploadsDir, name);
      await writeFile(file, 'x');
      if (name !== names.fresh) await utimes(file, twoHoursAgo, twoHoursAgo);
    }
    await media.removeUnfinishedUploads();
    const left = await readdir(config.uploadsDir);
    assert.deepEqual(Object.keys(names).filter((key) => left.includes(names[key])), ['fresh', 'other', 'media']);
    for (const key of ['fresh', 'other', 'media']) await unlink(path.join(config.uploadsDir, names[key]));
  });

  it('deleteMedia removes a file and then 404s for it', async () => {
    const info = await media.saveUpload(fakeUpload([PNG], { 'content-type': 'image/png' }), 'gone.png');
    await media.deleteMedia(info.name);
    await assert.rejects(media.deleteMedia(info.name), (err) => err.status === 404);
  });

  it('deleteMedia refuses traversal, separators and unsupported extensions (400)', async () => {
    for (const bad of ['../content-draft.json', '..%2Fx.png', 'a/b.png', '..', 'secret.json', '', '.hidden.png']) {
      await assert.rejects(media.deleteMedia(bad), (err) => err.status === 400, JSON.stringify(bad));
    }
    // The draft file lives one level up and must still exist.
    assert.ok((await readdir(dataDir)).includes('content-draft.json'));
  });
});

describe('importFromUrl', () => {
  // The guard refuses loopback by design; success-path cases lift it for this file's own server.
  const allowLocal = { isBlocked: () => false };
  let local;

  before(async () => {
    await ensureContentFiles();
    local = await listen(createServer((req, res) => {
      const reply = (status, headers, body) => { res.writeHead(status, headers); res.end(body); };
      if (req.url === '/huge.mp4') {
        res.writeHead(200, { 'content-type': 'video/mp4', 'content-length': config.limits.uploadBytes + 1 });
        return res.write('x');
      }
      if (req.url === '/page.html') return reply(200, { 'content-type': 'text/html' }, '<html></html>');
      if (req.url === '/moved') return reply(302, { location: '/ok.png' });
      if (req.url === '/missing.png') return reply(404, {});
      return reply(200, { 'content-type': 'image/png' }, PNG);
    }));
  });

  after(async () => {
    await local.close();
    await removeDir(dataDir);
  });

  it('rejects non-string / unparsable URLs with 400', async () => {
    for (const bad of [undefined, 'not a url', '']) {
      await assert.rejects(media.importFromUrl(bad), (err) => err.status === 400, String(bad));
    }
  });

  it('rejects non-http(s) schemes with 400', async () => {
    for (const bad of ['file:///etc/passwd', 'ftp://example.invalid/a.png', 'javascript:alert(1)', 'gopher://127.0.0.1/']) {
      await assert.rejects(media.importFromUrl(bad), (err) => err.status === 400, bad);
    }
  });

  it('refuses this machine and private networks, in every notation, without storing anything', async () => {
    const { port } = new URL(local.baseUrl);
    const before = await readdir(config.uploadsDir);
    const hosts = ['127.0.0.1', 'localhost', '[::ffff:127.0.0.1]', '2130706433', '0x7f.1', '0177.0.0.1', '[::1]'];
    for (const host of hosts) {
      await assert.rejects(media.importFromUrl(`http://${host}:${port}/ok.png`), (err) => err.status === 400, host);
    }
    for (const url of ['http://10.0.0.5/a.png', 'http://192.168.1.10/a.png', 'http://169.254.169.254/latest/meta-data', 'http://172.31.255.1/a.png']) {
      await assert.rejects(media.importFromUrl(url), (err) => err.status === 400, url);
    }
    assert.deepEqual(await readdir(config.uploadsDir), before);
  });

  it('downloads an image into the library, also through a redirect', async () => {
    const info = await media.importFromUrl(`${local.baseUrl}/ok.png`, allowLocal);
    assert.match(info.name, /^ok-[0-9a-f]{6}\.png$/);
    assert.equal(info.size, PNG.length);
    assert.match((await media.importFromUrl(`${local.baseUrl}/moved`, allowLocal)).name, /^moved-[0-9a-f]{6}\.png$/);
  });

  it('keeps readable names for percent-encoded Vietnamese file names', async () => {
    const info = await media.importFromUrl(`${local.baseUrl}/${encodeURIComponent('Gà nướng Tết.png')}`, allowLocal);
    assert.match(info.name, /^ga-nuong-tet-[0-9a-f]{6}\.png$/);
  });

  it('refuses HTML (415) and oversized files (413) and leaves no partial file', async () => {
    await assert.rejects(media.importFromUrl(`${local.baseUrl}/page.html`, allowLocal), (err) => err.status === 415);
    await assert.rejects(media.importFromUrl(`${local.baseUrl}/huge.mp4`, allowLocal), (err) => err.status === 413);
    const names = await readdir(config.uploadsDir);
    assert.equal(names.some((n) => n.endsWith('.part') || n.startsWith('huge')), false);
  });

  it('maps source errors and connection failures to 502', async () => {
    await assert.rejects(media.importFromUrl(`${local.baseUrl}/missing.png`, allowLocal), (err) => err.status === 502 && /404/.test(err.message));
    await assert.rejects(media.importFromUrl('http://127.0.0.1:1/x.png', allowLocal), (err) => err.status === 502);
  });
});
