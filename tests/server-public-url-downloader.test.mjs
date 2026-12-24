/**
 * SSRF-guarded downloader: DNS + redirect checks, limits and timeouts (addresses: server-network-address.test.mjs).
 * Fixture servers run on loopback, so cases that need a connection allow 127.0.0.1 and nothing else.
 */
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { listen } from './support-test-env.mjs';
import { openPublicUrl } from '../server/public-url-downloader.mjs';

const onlyLoopback = { isBlocked: (ip) => ip !== '127.0.0.1' };
const status = (code) => (err) => err.status === code;

describe('openPublicUrl', () => {
  let local;
  let port;
  const requests = [];

  before(async () => {
    local = await listen(createServer((req, res) => {
      requests.push(req.url);
      const redirect = (location) => { res.writeHead(302, { location }); res.end(); };
      if (req.url === '/loop') return redirect('/loop');
      if (req.url === '/to-private') return redirect(`http://127.0.0.2:${port}/image`);
      if (req.url === '/to-file') return redirect('file:///etc/passwd');
      if (req.url === '/hop') return redirect('/image');
      if (req.url === '/stall') { res.writeHead(200, { 'content-type': 'image/png' }); return res.write('x'); }
      if (req.url === '/gzip') { res.writeHead(200, { 'content-type': 'image/png', 'content-encoding': 'gzip' }); return res.end('x'); }
      res.writeHead(200, { 'content-type': 'image/png' });
      return res.end('png');
    }));
    port = new URL(local.baseUrl).port;
  });

  after(() => local.close());

  const open = (path, options = onlyLoopback) => openPublicUrl(new URL(path, local.baseUrl), options);

  it('never connects to this machine, by IP or by name', async () => {
    requests.length = 0;
    await assert.rejects(openPublicUrl(new URL(`http://127.0.0.1:${port}/image`)), status(400));
    await assert.rejects(openPublicUrl(new URL(`http://localhost:${port}/image`)), status(400));
    assert.deepEqual(requests, []);
  });

  it('follows redirects to an allowed address', async () => {
    const { stream, type } = await open('/hop');
    assert.equal(type, 'image/png');
    stream.destroy();
  });

  it('checks every redirect target: private address and non-http scheme are refused', async () => {
    await assert.rejects(open('/to-private'), status(400));
    await assert.rejects(open('/to-file'), status(400));
  });

  it('gives up on redirect loops and on compressed bodies (502)', async () => {
    await assert.rejects(open('/loop'), status(502));
    await assert.rejects(open('/gzip'), status(502));
  });

  it('the time limit also covers a body that stops arriving', async () => {
    const { stream } = await open('/stall', { ...onlyLoopback, timeoutMs: 200 });
    await assert.rejects(async () => { for await (const chunk of stream) assert.ok(chunk); });
  });
});
