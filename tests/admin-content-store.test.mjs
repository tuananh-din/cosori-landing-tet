/**
 * Admin editor state (createContentStore) driven against the REAL in-process server. The adapter
 * implements the same methods as public/admin/admin-api-client.mjs, but uses absolute URLs, the
 * session cookie and the x-cms-request header (Node has no relative-URL fetch).
 */
import { describe, it, before, after, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { createTempDataDir, listen, login, removeDir, setTestEnv } from './support-test-env.mjs';

const dataDir = await createTempDataDir('admin-store');
setTestEnv(dataDir);
const { config } = await import('../server/config.mjs');
const { ensureContentFiles } = await import('../server/content-store.mjs');
const { createAppServer } = await import('../server/app-server.mjs');
const { createContentStore } = await import('../public/admin/admin-content-store.mjs');
const { ApiError } = await import('../public/admin/admin-api-client.mjs');

const seed = JSON.parse(await readFile(path.join(config.root, 'data', 'seed-content.json'), 'utf8'));
const TITLE = seed.site.title;

let server;
let cookie;
const openStores = [];
let adminAdapter;

/** Flush every store after each test: save() clears its pending autosave timer, so no stray write leaks into later tests. */
afterEach(async () => {
  for (const store of openStores.splice(0)) await store.save().catch(() => {});
  // Reset the shared server draft to published so every test starts from the same content.
  await adminAdapter.discard({ baseRev: (await adminAdapter.getContent()).draft.rev });
});

/** Adapter with the same surface as admin-api-client.mjs, pointed at the real server. */
function makeAdapter(baseUrl, sessionCookie) {
  async function call(method, pathname, json) {
    const headers = { cookie: sessionCookie };
    if (method !== 'GET') headers['x-cms-request'] = '1';
    if (json !== undefined) headers['content-type'] = 'application/json';
    const res = await fetch(baseUrl + pathname, { method, headers, body: json === undefined ? undefined : JSON.stringify(json) });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new ApiError(res.status, data.error || `Lỗi máy chủ (${res.status}).`, data);
    return data;
  }
  return {
    getContent: () => call('GET', '/api/content'),
    saveDraft: (content, from) => call('PUT', '/api/content/draft', { content, ...from }),
    publish: (content, from) => call('POST', '/api/content/publish', { content, ...from }),
    discard: (from) => call('POST', '/api/content/discard', from),
    restoreRevision: (id, from) => call('POST', `/api/revisions/${encodeURIComponent(id)}/restore`, from),
  };
}

/**
 * The real server behind a bad line. Per call to `method`: "lost" = done, but the reply never arrives; "offline" =
 * nothing gets through; "twice" = the browser sends the request again after the connection broke, the server did both.
 */
function badLine(method, ...calls) {
  const adapter = makeAdapter(server.baseUrl, cookie);
  return {
    ...adapter,
    [method]: async (...args) => {
      const trouble = calls.shift();
      if (trouble === 'twice') await adapter[method](...args);
      const reply = trouble === 'offline' ? null : await adapter[method](...args);
      if (['lost', 'offline'].includes(trouble)) throw new ApiError(0, 'connection lost');
      return reply;
    },
  };
}

const untilSaving = async (store) => {
  for (let i = 0; i < 200 && store.state.status !== 'saving'; i += 1) await new Promise((r) => setImmediate(r));
  assert.equal(store.state.status, 'saving', 'the first save must be in flight');
};
const titleOnServer = async () => (await adminAdapter.getContent()).draft.content.site.title;
const livePageShows = async (title) => (await fetch(`${server.baseUrl}/`).then((r) => r.text())).includes(`<title>${title}</title>`);
const oldestRevision = async () => (await fetch(`${server.baseUrl}/api/revisions`, { headers: { cookie } }).then((r) => r.json())).revisions.at(-1);

/** Fresh store loaded from the server's current draft. */
async function freshStore(adapter) {
  const store = createContentStore(adapter);
  openStores.push(store);
  store.load(await adapter.getContent());
  return store;
}

before(async () => {
  await ensureContentFiles();
  server = await listen(createAppServer());
  cookie = await login(server.baseUrl);
  adminAdapter = makeAdapter(server.baseUrl, cookie);
});

after(async () => {
  await server?.close();
  await removeDir(dataDir);
});

describe('undo / redo', () => {
  it('coalesces rapid edits of one field into a single undo step', async () => {
    const store = await freshStore(makeAdapter(server.baseUrl, cookie));
    store.set('site.title', 'A');
    store.set('site.title', 'AB');
    store.set('site.title', 'ABC');
    assert.equal(store.get('site.title'), 'ABC');
    assert.equal(store.canUndo(), true);
    store.undo();
    assert.equal(store.get('site.title'), TITLE, 'one undo returns to the original title');
    assert.equal(store.canUndo(), false);
  });

  it('edits of different fields are separate undo steps', async () => {
    const store = await freshStore(makeAdapter(server.baseUrl, cookie));
    store.set('site.title', 'first');
    store.set('site.description', 'second');
    store.undo();
    assert.equal(store.get('site.description'), seed.site.description);
    assert.equal(store.get('site.title'), 'first');
  });

  it('mutate() is always its own undo step, even for the same path', async () => {
    const store = await freshStore(makeAdapter(server.baseUrl, cookie));
    store.mutate((c) => { c.site.title = 'm1'; });
    store.mutate((c) => { c.site.title = 'm2'; });
    store.undo();
    assert.equal(store.get('site.title'), 'm1');
    store.undo();
    assert.equal(store.get('site.title'), TITLE);
  });

  it('redo re-applies an undone edit; a new edit clears the redo stack', async () => {
    const store = await freshStore(makeAdapter(server.baseUrl, cookie));
    store.set('site.title', 'X');
    store.undo();
    assert.equal(store.canRedo(), true);
    store.redo();
    assert.equal(store.get('site.title'), 'X');
    store.undo();
    store.set('site.description', 'new edit');
    assert.equal(store.canRedo(), false);
  });

  it('set() with an identical value is a no-op (no undo entry, not dirty)', async () => {
    const store = await freshStore(makeAdapter(server.baseUrl, cookie));
    store.set('site.title', TITLE);
    assert.equal(store.canUndo(), false);
    assert.equal(store.state.dirty, false);
  });

  it('undo/redo on an empty stack does nothing', async () => {
    const store = await freshStore(makeAdapter(server.baseUrl, cookie));
    store.undo();
    store.redo();
    assert.equal(store.get('site.title'), TITLE);
  });
});

describe('save and revisions', () => {
  it('save() bumps rev, clears dirty and reports saved status', async () => {
    const store = await freshStore(makeAdapter(server.baseUrl, cookie));
    const startRev = store.state.rev;
    store.set('site.title', 'Saved title for store test');
    assert.equal(store.state.dirty, true);
    await store.save();
    assert.equal(store.state.rev, startRev + 1);
    assert.equal(store.state.dirty, false);
    assert.equal(store.state.status, 'saved');
    assert.equal(store.state.hasUnpublished, true);
  });

  it('an edit made while a save is in flight keeps the store dirty', async () => {
    const store = await freshStore(makeAdapter(server.baseUrl, cookie));
    store.set('site.title', 'in-flight 1');
    const pending = store.save();
    // Wait until the request is really in flight (status saving), then edit.
    for (let i = 0; i < 50 && store.state.status !== 'saving'; i += 1) await new Promise((r) => setImmediate(r));
    assert.equal(store.state.status, 'saving', 'request must be in flight before the edit');
    store.set('site.title', 'in-flight 2');
    await pending;
    assert.equal(store.state.dirty, true);
    assert.equal(store.state.status, 'dirty');
    await store.save();
    assert.equal(store.state.dirty, false);
    assert.equal(store.get('site.title'), 'in-flight 2');
  });

  it('a stale revision yields status "conflict"; forceOverwrite() recovers and saves', async () => {
    const adapter = makeAdapter(server.baseUrl, cookie);
    const store = await freshStore(adapter);
    // Another tab saves first, moving the server rev forward.
    const other = await adapter.getContent();
    await adapter.saveDraft({ ...other.draft.content, site: { ...other.draft.content.site, description: 'from other tab' } }, { baseRev: other.draft.rev });

    store.set('site.title', 'mine after conflict');
    await assert.rejects(store.save(), (err) => err.status === 409);
    assert.equal(store.state.status, 'conflict');
    assert.equal(typeof store.state.conflictRev, 'number');

    await store.forceOverwrite();
    assert.equal(store.state.status, 'saved');
    assert.equal(store.state.dirty, false);
    const server_ = await adapter.getContent();
    assert.equal(server_.draft.content.site.title, 'mine after conflict');
  });

  it('a conflict found by publish() counts as unsaved: leaving the page warns, and nothing claims to be saved', async () => {
    const [computer, phone] = [await freshStore(makeAdapter(server.baseUrl, cookie)), await freshStore(makeAdapter(server.baseUrl, cookie))];
    phone.set('site.title', 'saved on the phone');
    await phone.save();
    await assert.rejects(computer.publish(), (err) => err.status === 409);
    assert.equal(computer.state.status, 'conflict');
    assert.equal(computer.state.dirty, true);
    assert.equal(computer.state.publishing, false);
  });

  it('publish() is refused while in conflict (409) and succeeds after recovery', async () => {
    const adapter = makeAdapter(server.baseUrl, cookie);
    const store = await freshStore(adapter);
    const { draft } = await adapter.getContent();
    draft.content.site.title = 'edited elsewhere';
    await adapter.saveDraft(draft.content, { baseRev: draft.rev });
    store.set('site.title', 'publish after conflict');
    await assert.rejects(store.save(), (err) => err.status === 409);
    await assert.rejects(store.publish(), (err) => err.status === 409);
    await store.forceOverwrite();
    const res = await store.publish();
    assert.equal(res.published.rev, store.state.published.rev);
  });

  it('publish() updates published state, marks status published and clears unpublished', async () => {
    const store = await freshStore(makeAdapter(server.baseUrl, cookie));
    store.set('site.title', 'Published by store test');
    const before = store.state.published.rev;
    await store.publish();
    assert.equal(store.state.status, 'published');
    assert.equal(store.state.dirty, false);
    assert.equal(store.state.hasUnpublished, false);
    assert.equal(store.state.published.rev, before + 1);
    const page = await fetch(server.baseUrl + '/').then((r) => r.text());
    assert.ok(page.includes('<title>Published by store test</title>'));
  });

  it('discard() keeps history (undo can bring back the discarded edit)', async () => {
    const store = await freshStore(makeAdapter(server.baseUrl, cookie));
    store.set('site.title', 'to be discarded');
    await store.save();
    await store.discard();
    assert.equal(store.get('site.title'), 'Published by store test');
    assert.equal(store.canUndo(), true);
    store.undo();
    assert.equal(store.get('site.title'), 'to be discarded');
  });

  it('restore() loads a revision into the working copy', async () => {
    const adapter = makeAdapter(server.baseUrl, cookie);
    const store = await freshStore(adapter);
    const { revisions } = await fetch(server.baseUrl + '/api/revisions', { headers: { cookie } }).then((r) => r.json());
    const oldest = revisions[revisions.length - 1];
    await store.restore(oldest.id);
    assert.equal(store.get('site.title'), seed.site.title);
    assert.equal(store.state.hasUnpublished, true);
  });

  it('reload() replaces the working copy with the server draft and clears history', async () => {
    const store = await freshStore(makeAdapter(server.baseUrl, cookie));
    store.set('site.title', 'local only');
    await store.reload();
    assert.notEqual(store.get('site.title'), 'local only');
    assert.equal(store.canUndo(), false);
  });
});

/** Regression: two calls waiting on the same save both sent its old revision and got a false "edited elsewhere" conflict. */
describe('overlapping saves in one tab', () => {
  it('Ctrl+S and a tab switch during an autosave do not conflict with it', async () => {
    const store = await freshStore(makeAdapter(server.baseUrl, cookie));
    store.set('site.title', 'overlap 1');
    const autosave = store.save();
    await untilSaving(store);
    store.set('site.title', 'overlap 2');
    await Promise.all([autosave, store.save(), store.save()]);
    assert.equal(store.state.status, 'saved');
    assert.equal(store.state.dirty, false);
    assert.equal((await adminAdapter.getContent()).draft.content.site.title, 'overlap 2');
  });

  it('publishing while saves are waiting publishes the latest text', async () => {
    const store = await freshStore(makeAdapter(server.baseUrl, cookie));
    const publishedBefore = store.state.published.rev;
    store.set('site.title', 'overlap publish 1');
    const autosave = store.save();
    await untilSaving(store);
    store.set('site.title', 'overlap publish 2');
    const results = await Promise.all([autosave, store.save(), store.publish()]);
    assert.equal(results[2].published.rev, publishedBefore + 1);
    assert.equal(store.state.status, 'published');
    assert.equal(store.state.dirty, false);
    const page = await fetch(server.baseUrl + '/').then((r) => r.text());
    assert.ok(page.includes('<title>overlap publish 2</title>'));
  });

  it('several saves in the same moment (after logging in again) send one request', async () => {
    const adapter = makeAdapter(server.baseUrl, cookie);
    let sent = 0;
    const store = await freshStore({ ...adapter, saveDraft: (...args) => { sent += 1; return adapter.saveDraft(...args); } });
    store.set('site.title', 'overlap login');
    await Promise.all([store.save(), store.save(), store.save()]);
    assert.equal(sent, 1);
    assert.equal(store.state.status, 'saved');
  });

  it('reports "publishing" from the click on, so a second click cannot publish twice', async () => {
    const store = await freshStore(makeAdapter(server.baseUrl, cookie));
    store.set('site.title', 'overlap double click');
    const autosave = store.save();
    const publish = store.publish();
    assert.equal(store.state.publishing, true);
    await Promise.all([autosave, publish]);
    assert.equal(store.state.publishing, false);
  });

  it('an expired session keeps the edit pending without an error; the save after login succeeds', async () => {
    const adapter = makeAdapter(server.baseUrl, cookie);
    let signedIn = false;
    const store = await freshStore({
      ...adapter,
      saveDraft: (...args) => (signedIn ? adapter.saveDraft(...args) : Promise.reject(new ApiError(401, 'expired'))),
    });
    store.set('site.title', 'typed after the session expired');
    await assert.rejects(store.save(), (err) => err.status === 401);
    assert.equal(store.state.status, 'dirty');
    assert.equal(store.state.dirty, true);
    signedIn = true;
    await store.save();
    assert.equal(store.state.status, 'saved');
  });
});

/** Regression: when a reply got lost on the way (Wi-Fi drops), the next save looked like an edit from somewhere else. */
describe('lost replies', () => {
  it('saving goes on from the own revision, without a conflict', async () => {
    const store = await freshStore(badLine('saveDraft', 'lost'));
    const { rev } = store.state;
    store.set('site.title', 'reply lost');
    await assert.rejects(store.save(), (err) => err.status === 0);
    assert.equal(await titleOnServer(), 'reply lost', 'the server did store it');
    assert.equal(store.state.dirty, true, 'the admin does not know yet');
    store.set('site.title', 'typed after the reply was lost');
    await store.save();
    assert.equal(store.state.status, 'saved');
    assert.equal(store.state.rev, rev + 2);
    assert.equal(await titleOnServer(), 'typed after the reply was lost');
  });

  it('typing on and saving again while offline does not end in a conflict either', async () => {
    const store = await freshStore(badLine('saveDraft', 'lost', 'offline', 'offline'));
    for (const title of ['stored, reply lost', 'typed offline 1', 'typed offline 2']) {
      store.set('site.title', title);
      await assert.rejects(store.save(), (err) => err.status === 0);
    }
    assert.equal(await titleOnServer(), 'stored, reply lost');
    await store.save(); // the network is back
    assert.equal(store.state.status, 'saved');
    assert.equal(await titleOnServer(), 'typed offline 2');
  });

  it('publishing once more succeeds', async () => {
    const store = await freshStore(badLine('publish', 'lost'));
    store.set('site.title', 'publish reply lost');
    await assert.rejects(store.publish(), (err) => err.status === 0);
    assert.equal(store.state.publishing, false);
    assert.ok(await livePageShows('publish reply lost'), 'the server did publish it');
    await store.publish();
    assert.equal(store.state.status, 'published');
    assert.equal(store.state.dirty, false);
  });

  for (const trouble of ['lost', 'offline']) {
    it(`after a publish without a reply (${trouble}) the next save tells which version is live`, async () => {
      const store = await freshStore(badLine('publish', trouble));
      store.set('site.title', `published, ${trouble}`);
      await store.save(); // nothing unsaved: without the publish there would be no further save
      const before = store.state.published.rev;
      await assert.rejects(store.publish(), (err) => err.status === 0);
      await store.save();
      assert.equal(store.state.status, 'saved');
      assert.equal(store.state.published.rev > before, trouble === 'lost');
      assert.equal(store.state.hasUnpublished, trouble === 'offline');
      assert.equal(await livePageShows(`published, ${trouble}`), trouble === 'lost');
    });
  }

  it('an edit made elsewhere in the meantime is still a conflict and is not overwritten', async () => {
    const store = await freshStore(badLine('saveDraft', 'lost'));
    store.set('site.title', 'mine');
    await assert.rejects(store.save(), (err) => err.status === 0);
    const { draft } = await adminAdapter.getContent();
    draft.content.site.title = 'theirs';
    await adminAdapter.saveDraft(draft.content, { baseRev: draft.rev });
    await assert.rejects(store.save(), (err) => err.status === 409);
    assert.equal(store.state.status, 'conflict');
    assert.equal(await titleOnServer(), 'theirs');
  });
});

describe('the same draft on two devices', () => {
  it('publishing on the phone without an edit is no conflict for the computer, which also learns about it', async () => {
    const computer = await freshStore(makeAdapter(server.baseUrl, cookie));
    for (const text of ['just opened', 'after a save']) {
      const phone = await freshStore(makeAdapter(server.baseUrl, cookie));
      await phone.publish();
      computer.set('site.title', text);
      await computer.save();
      assert.equal(computer.state.status, 'saved', text);
      assert.equal(computer.state.published.publishedAt, phone.state.published.publishedAt);
      assert.equal(await titleOnServer(), text);
    }
    assert.ok(await livePageShows('just opened'), 'the second publish took what the computer had saved');
  });

  it('an edit on the phone is a conflict for the computer', async () => {
    const [computer, phone] = [await freshStore(makeAdapter(server.baseUrl, cookie)), await freshStore(makeAdapter(server.baseUrl, cookie))];
    phone.set('site.title', 'edited on the phone');
    await phone.publish();
    computer.set('site.title', 'edited on the computer');
    await assert.rejects(computer.save(), (err) => err.status === 409);
    assert.equal(computer.state.status, 'conflict');
    assert.equal(await titleOnServer(), 'edited on the phone');
  });

  it('"keep mine" replaces the version the question was about, not one that was saved after it', async () => {
    const [computer, phone] = [await freshStore(makeAdapter(server.baseUrl, cookie)), await freshStore(makeAdapter(server.baseUrl, cookie))];
    phone.set('site.title', 'first text on the phone');
    await phone.save();
    computer.set('site.title', 'text on the computer');
    await assert.rejects(computer.save(), (err) => err.status === 409);
    phone.set('site.title', 'second text on the phone');
    await phone.save();
    await assert.rejects(computer.forceOverwrite(), (err) => err.status === 409);
    assert.equal(computer.state.status, 'conflict', 'asks again');
    assert.equal(await titleOnServer(), 'second text on the phone');
    await computer.forceOverwrite();
    assert.equal(await titleOnServer(), 'text on the computer');
  });

  // Regression: the text just given up could still be published, on top of the other device's version.
  it('while the newest version is loading nothing can be published; if that fails, the question stays open', async () => {
    const computer = await freshStore(badLine('getContent', undefined, 'offline'));
    const phone = await freshStore(makeAdapter(server.baseUrl, cookie));
    phone.set('site.title', 'newest, from the phone');
    await phone.save();
    computer.set('site.title', 'given up');
    await assert.rejects(computer.save(), (err) => err.status === 409);
    const failing = computer.reload().catch((err) => err);
    assert.equal(computer.state.replacing, true, 'from the click on');
    await assert.rejects(computer.publish(), (err) => err.status === 423);
    assert.equal((await failing).status, 0);
    assert.deepEqual([computer.state.status, computer.state.replacing, computer.get('site.title')], ['conflict', false, 'given up']);
    await computer.reload();
    assert.deepEqual([computer.state.status, computer.state.replacing, computer.get('site.title')], ['saved', false, 'newest, from the phone']);
    assert.equal(await livePageShows('given up'), false);
  });

  // Regression: both replaced the draft without looking, and what the other device had saved was gone for good.
  for (const action of ['discard', 'restore']) {
    it(`${action} on the computer does not delete what was saved on the phone meanwhile`, async () => {
      const [computer, phone] = [await freshStore(makeAdapter(server.baseUrl, cookie)), await freshStore(makeAdapter(server.baseUrl, cookie))];
      phone.set('site.title', `written on the phone, ${action}`);
      await phone.save();
      const { id } = await oldestRevision();
      await assert.rejects(computer[action](id), (err) => err.status === 409);
      assert.equal(computer.state.status, 'conflict');
      assert.equal(computer.state.replacing, false);
      assert.equal(await titleOnServer(), `written on the phone, ${action}`);
      await assert.rejects(computer[action](id), (err) => /xử lý xung đột/.test(err.message), 'first the choice between the two versions');
      await computer.reload(); // "Tải bản mới nhất"
      assert.equal(computer.get('site.title'), `written on the phone, ${action}`);
      await computer[action](id);
      assert.equal(computer.state.status, 'saved');
    });
  }
});

/** Regression: discard and restore replace the draft on the server; without a reply the text on screen was taken for saved. */
describe('lost replies to discard and restore', () => {
  for (const [action, method] of [['restore', 'restoreRevision'], ['discard', 'discard']]) {
    it(`${action}: the text on screen counts as unsaved and is saved again, without a question`, async () => {
      const store = await freshStore(badLine(method, 'lost'));
      store.set('site.title', 'only copy');
      await store.save();
      await assert.rejects(store[action]((await oldestRevision()).id), (err) => err.status === 0);
      assert.notEqual(await titleOnServer(), 'only copy', 'the server did replace the draft');
      assert.equal(store.state.dirty, true, 'leaving the page warns');
      await store.save();
      assert.equal(store.state.status, 'saved');
      assert.equal(await titleOnServer(), 'only copy');
    });
  }

  it('a discard that never arrived ends in a normal save', async () => {
    const store = await freshStore(badLine('discard', 'offline'));
    store.set('site.title', 'still here');
    await store.save();
    await assert.rejects(store.discard(), (err) => err.status === 0);
    await store.save();
    assert.equal(store.state.status, 'saved');
    assert.equal(await titleOnServer(), 'still here');
  });

  it('a clear refusal changes nothing', async () => {
    const store = await freshStore(makeAdapter(server.baseUrl, cookie));
    await assert.rejects(store.restore('2001-01-01T00-00-00-000Z'), (err) => err.status === 404);
    assert.equal(store.state.dirty, false);
    assert.equal(store.state.status, 'saved');
  });
});

/** Regression: text typed after the click could go live, because the request took the content as it was when it started. */
describe('publishing sends what was confirmed', () => {
  it('text typed while an autosave is still running stays a draft', async () => {
    const store = await freshStore(makeAdapter(server.baseUrl, cookie));
    store.set('site.title', 'confirmed 1');
    const autosave = store.save();
    await untilSaving(store);
    const publish = store.publish();
    store.set('site.title', 'typed after the click');
    await Promise.all([autosave, publish]);
    assert.ok(await livePageShows('confirmed 1'));
    assert.equal(store.state.status, 'dirty');
    assert.equal(store.state.hasUnpublished, true);
    await store.save();
    assert.equal(await titleOnServer(), 'typed after the click');
    assert.ok(await livePageShows('confirmed 1'));
  });

  it('text typed while a publish is repeated after a lost reply stays a draft', async () => {
    const store = await freshStore(badLine('publish', 'lost'));
    store.set('site.title', 'confirmed 2');
    await assert.rejects(store.publish(), (err) => err.status === 0);
    const again = store.publish();
    store.set('site.title', 'conf');
    await again;
    assert.ok(await livePageShows('confirmed 2'));
    assert.equal(store.state.dirty, true);
  });

  it('newer text that was saved before a publish without a reply is saved again', async () => {
    const store = await freshStore(badLine('publish', 'lost'));
    store.set('site.title', 'first');
    const autosave = store.save();
    await untilSaving(store);
    store.set('site.title', 'confirmed 3');
    const waiting = store.save(); // starts before the publish and takes the newer text along
    const publish = store.publish();
    store.set('site.title', 'newer');
    await Promise.all([autosave, waiting, assert.rejects(publish, (err) => err.status === 0)]);
    assert.equal(await titleOnServer(), 'confirmed 3', 'the older version replaced the draft');
    assert.equal(store.state.dirty, true);
    await store.save();
    assert.equal(store.state.status, 'saved');
    assert.equal(await titleOnServer(), 'newer');
  });

  // Regression: "Xuất bản" waited for a restore that was still running, and published the unfinished draft when it failed.
  for (const [end, trouble] of [['works', undefined], ['fails', 'offline'], ['gets no reply', 'lost']]) {
    it(`nothing can be published while a restore is on its way (the restore ${end})`, async () => {
      const store = await freshStore(badLine('restoreRevision', trouble));
      store.set('site.title', `unfinished, the restore ${end}`);
      await store.save();
      const restore = store.restore((await oldestRevision()).id).catch(() => {});
      assert.equal(store.state.replacing, true, 'from the click on: the button is disabled');
      await assert.rejects(store.publish(), (err) => err.status === 423);
      await restore;
      assert.equal(store.state.publishing, false);
      assert.equal(store.state.replacing, false);
      assert.equal(await livePageShows(`unfinished, the restore ${end}`), false);
      await store.publish();
      assert.ok(await livePageShows(trouble ? `unfinished, the restore ${end}` : TITLE), 'afterwards it publishes what is on the screen');
    });
  }
});

/** Regression: Chrome repeats a request by itself when the connection breaks; the server's answer to the second one looked like a conflict. */
describe('requests the browser sends twice', () => {
  for (const [action, method] of [['save', 'saveDraft'], ['publish', 'publish'], ['restore', 'restoreRevision'], ['discard', 'discard']]) {
    it(`${action} is no conflict`, async () => {
      const store = await freshStore(badLine(method, 'twice'));
      store.set('site.title', `sent twice: ${action}`);
      if (['restore', 'discard'].includes(action)) await store.save();
      await store[action]((await oldestRevision()).id);
      assert.equal(store.state.status, action === 'publish' ? 'published' : 'saved');
      assert.equal(store.state.dirty, false);
      assert.equal(await titleOnServer(), store.get('site.title'));
      store.set('site.title', `typed after it: ${action}`);
      await store.save();
      assert.equal(await titleOnServer(), `typed after it: ${action}`);
    });
  }
});

describe('autosave timing (real 2.5s wait, no mocked clock)', () => {
  it('saves on its own about 2.5s after an edit and clears dirty', async () => {
    const store = await freshStore(makeAdapter(server.baseUrl, cookie));
    const rev = store.state.rev;
    store.set('site.title', 'autosaved title');
    assert.equal(store.state.dirty, true);
    await new Promise((resolve) => setTimeout(resolve, 2700));
    assert.equal(store.state.dirty, false, 'autosave should have run');
    assert.equal(store.state.rev, rev + 1);
  });
});
