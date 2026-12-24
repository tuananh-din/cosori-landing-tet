/**
 * The admin's API client against a real HTTP server that answers like things between the browser and our
 * server do: a Wi-Fi login page, a reply that was cut off, an error page of a proxy.
 */
import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { api, ApiError } from '../public/admin/admin-api-client.mjs';
import { listen } from './support-test-env.mjs';

const browserFetch = globalThis.fetch;
let server;
let answer; // { status, type, body } of the next replies

before(async () => {
  server = await listen(createServer((req, res) => {
    req.resume();
    if (answer.arrived) return answer.arrived(); // the request gets here, but nobody ever answers it
    res.writeHead(answer.status, { 'Content-Type': answer.type });
    res.end(answer.body);
  }));
  globalThis.fetch = (url, init) => browserFetch(new URL(url, server.baseUrl), init); // a page knows its own address, Node does not
});

after(async () => {
  globalThis.fetch = browserFetch;
  await server?.close();
});

describe('API client', () => {
  const json = 'application/json; charset=utf-8';

  it('returns the reply of our server', async () => {
    answer = { status: 200, type: json, body: '{"rev":5}' };
    assert.deepEqual(await api.saveDraft({}, { baseRev: 4 }), { rev: 5 });
  });

  it('does not take a page of something else, or a cut-off reply, for "saved"', async () => {
    for (const [type, body] of [['text/html', '<h1>Đăng nhập Wi-Fi</h1>'], [json, '{"rev":5,"upda'], [json, '']]) {
      answer = { status: 200, type, body };
      await assert.rejects(api.saveDraft({}, { baseRev: 4 }), (err) => err instanceof ApiError && err.status === 0 && /trả lời không đúng/.test(err.message));
    }
  });

  it('treats the error page of a proxy whose server is restarting like a network problem, so saving tries again', async () => {
    answer = { status: 502, type: 'text/html', body: '<h1>Bad gateway</h1>' };
    await assert.rejects(api.saveDraft({}, { baseRev: 4 }), (err) => err.status === 0 && /tạm thời không trả lời \(lỗi 502\)/.test(err.message));
  });

  it('gives up on a request that is never answered, so it does not hold up every later save', async (t) => {
    t.mock.timers.enable({ apis: ['setTimeout'] });
    const arrived = new Promise((resolve) => { answer = { arrived: resolve }; });
    const save = api.saveDraft({}, { baseRev: 4 });
    await arrived;
    t.mock.timers.tick(30000);
    await assert.rejects(save, (err) => err instanceof ApiError && err.status === 0);
  });

  it('passes on the status and the message of an error of our server, and the status of a refusal by a proxy', async () => {
    answer = { status: 409, type: json, body: '{"error":"Bản nháp vừa được thay đổi","currentRev":7}' };
    await assert.rejects(api.saveDraft({}, { baseRev: 4 }), (err) => err.status === 409 && err.message === 'Bản nháp vừa được thay đổi' && err.data.currentRev === 7);
    answer = { status: 500, type: json, body: '{"error":"Lỗi máy chủ. Vui lòng thử lại."}' };
    await assert.rejects(api.saveDraft({}, { baseRev: 4 }), (err) => err.status === 500 && err.message === 'Lỗi máy chủ. Vui lòng thử lại.');
    answer = { status: 403, type: 'text/html', body: '<h1>Forbidden</h1>' };
    await assert.rejects(api.saveDraft({}, { baseRev: 4 }), (err) => err.status === 403 && err.message === 'Lỗi máy chủ (403).');
  });
});
