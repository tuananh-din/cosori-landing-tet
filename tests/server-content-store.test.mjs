/**
 * Integration tests: content store on a temp DATA_DIR (draft/published files, optimistic revisions,
 * publish + revision history, restore, discard). Env is set before the dynamic import of server modules.
 */
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chmod, readFile, readdir, rename, stat, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { createTempDataDir, removeDir, setTestEnv } from './support-test-env.mjs';

const dataDir = await createTempDataDir('store');
setTestEnv(dataDir);
const { config } = await import('../server/config.mjs');
const store = await import('../server/content-store.mjs');
const seed = JSON.parse(await readFile(path.join(config.root, 'data', 'seed-content.json'), 'utf8'));
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const withTitle = (title) => {
  const content = structuredClone(seed);
  content.site.title = title;
  return content;
};
const readJson = async (file) => JSON.parse(await readFile(file, 'utf8'));

describe('content store', () => {
  before(async () => {
    await store.ensureContentFiles();
  });

  after(async () => {
    await removeDir(dataDir);
  });

  it('ensureContentFiles seeds draft and published at rev 1 with one revision', async () => {
    const draft = await readJson(path.join(dataDir, 'content-draft.json'));
    const published = await readJson(path.join(dataDir, 'content-published.json'));
    assert.equal(draft.rev, 1);
    assert.equal(published.rev, 1);
    assert.deepEqual(draft.content, seed);
    assert.deepEqual(published.content, seed);
    assert.equal((await store.listRevisions()).length, 1);
  });

  it('ensureContentFiles is idempotent (does not reseed or add revisions)', async () => {
    await store.ensureContentFiles();
    const state = await store.getEditorState();
    assert.equal(state.draft.rev, 1);
    assert.equal(state.published.rev, 1);
    assert.equal((await store.listRevisions()).length, 1);
    assert.equal(state.hasUnpublishedChanges, false);
  });

  it('saveDraft bumps rev and flags unpublished changes', async () => {
    const res = await store.saveDraft(withTitle('Bản nháp mới'), { baseRev: 1 });
    assert.equal(res.rev, 2);
    assert.equal(res.hasUnpublishedChanges, true);
    const state = await store.getEditorState();
    assert.equal(state.draft.content.site.title, 'Bản nháp mới');
    assert.equal(state.hasUnpublishedChanges, true);
  });

  it('saveDraft with a stale baseRev returns 409 with currentRev and leaves the draft untouched', async () => {
    await assert.rejects(store.saveDraft(withTitle('stale'), { baseRev: 1 }), (err) => {
      assert.equal(err.status, 409);
      assert.equal(err.details.currentRev, 2);
      return true;
    });
    assert.equal((await store.getEditorState()).draft.content.site.title, 'Bản nháp mới');
  });

  it('saveDraft without a baseRev is treated as stale (409)', async () => {
    await assert.rejects(store.saveDraft(withTitle('x'), {}), (err) => err.status === 409);
  });

  it('saveDraft with invalid content returns 422 and does not bump rev', async () => {
    const bad = withTitle('x');
    bad.sections.push({ ...structuredClone(bad.sections[0]) });
    await assert.rejects(store.saveDraft(bad, { baseRev: 2 }), (err) => err.status === 422);
    assert.equal((await store.getEditorState()).draft.rev, 2);
  });

  it('saveDraft reports hasUnpublishedChanges=false when draft equals published again', async () => {
    const res = await store.saveDraft(structuredClone(seed), { baseRev: 2 });
    assert.equal(res.rev, 3);
    assert.equal(res.hasUnpublishedChanges, false);
    await store.saveDraft(withTitle('Bản nháp mới'), { baseRev: 3 });
  });

  it('serialises concurrent saves: one wins, the other gets 409', async () => {
    const results = await Promise.allSettled([
      store.saveDraft(withTitle('A'), { baseRev: 4 }),
      store.saveDraft(withTitle('B'), { baseRev: 4 }),
    ]);
    const fulfilled = results.filter((r) => r.status === 'fulfilled');
    const rejected = results.filter((r) => r.status === 'rejected');
    assert.equal(fulfilled.length, 1);
    assert.equal(rejected.length, 1);
    assert.equal(rejected[0].reason.status, 409);
    assert.equal((await store.getEditorState()).draft.rev, 5);
  });

  it('publishContent writes published + revision and clears unpublished flag', async () => {
    const before = await store.getEditorState();
    const res = await store.publishContent(withTitle('Đã xuất bản'), { baseRev: before.draft.rev });
    assert.equal(res.published.rev, before.published.rev + 1);
    assert.equal(res.hasUnpublishedChanges, false);
    const state = await store.getEditorState();
    assert.equal(state.hasUnpublishedChanges, false);
    assert.equal((await store.getPublishedContent()).site.title, 'Đã xuất bản');
    assert.equal((await store.listRevisions()).length, 2);
  });

  // Last safety net: a section that fails to render would silently vanish from (or take down) the public page.
  it('publishContent refuses a page that cannot be rendered (422), names the section and stores nothing', async (t) => {
    t.mock.method(console, 'error', () => {});
    const before = await store.getEditorState();
    const content = withTitle('không dựng được');
    const hero = content.sections.find((s) => s.type === 'hero');
    Object.defineProperty(hero.data, 'titleLine1', { enumerable: true, get() { throw new Error('boom'); } });
    await assert.rejects(store.publishContent(content, { baseRev: before.draft.rev }), (err) => err.status === 422 && err.message.includes(`"${hero.id}"`));
    const state = await store.getEditorState();
    assert.equal(state.draft.rev, before.draft.rev);
    assert.equal(state.published.rev, before.published.rev);
  });

  it('publishContent with a stale baseRev returns 409 and publishes nothing', async () => {
    const before = await store.getEditorState();
    await assert.rejects(store.publishContent(withTitle('stale publish'), { baseRev: before.draft.rev - 1 }), (err) => err.status === 409);
    assert.equal((await store.getEditorState()).published.rev, before.published.rev);
  });

  // Like a full disk: some of the three files (history, draft, page) can be written and others cannot.
  const away = `${config.revisionsDir}-away`;
  const canLockFolders = process.platform !== 'win32' && process.getuid() !== 0;
  for (const [trouble, start, end, skip] of [
    ['no history folder', () => rename(config.revisionsDir, away), () => rename(away, config.revisionsDir), false],
    ['write-protected data folder', () => chmod(dataDir, 0o555), () => chmod(dataDir, 0o700), !canLockFolders],
  ]) {
    it(`a publish that cannot be stored completely changes nothing, also not after a restart (${trouble})`, { skip }, async () => {
      const { draft } = await store.getEditorState();
      const live = (await store.getPublishedContent()).site.title;
      const stored = async () => [
        await readdir(config.revisionsDir),
        ...await Promise.all(['content-draft.json', 'content-published.json'].map((f) => readFile(path.join(dataDir, f), 'utf8'))),
      ];
      const before = await stored();
      await start();
      try {
        await assert.rejects(store.publishContent(withTitle('Half published'), { baseRev: draft.rev }));
      } finally {
        await end();
      }
      assert.deepEqual(await stored(), before, 'a restart reads the same files as before');
      assert.equal((await store.getPublishedContent()).site.title, live);
      assert.deepEqual((await readdir(dataDir)).filter((f) => f.endsWith('.tmp')), [], 'no leftovers');
      const saved = await store.saveDraft(withTitle(`After the failed publish: ${trouble}`), { baseRev: draft.rev });
      assert.equal(saved.rev, draft.rev + 1, 'the next save is not taken for a conflict');
    });
  }

  it('listRevisions returns newest first with ISO timestamps and byte sizes', async () => {
    await sleep(2);
    const draft = await store.getEditorState();
    await store.publishContent(withTitle('Lần 3'), { baseRev: draft.draft.rev });
    const list = await store.listRevisions();
    assert.equal(list.length, 3);
    const times = list.map((r) => r.publishedAt);
    assert.deepEqual(times, [...times].sort().reverse());
    assert.match(list[0].publishedAt, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);
    assert.match(list[0].id, /^\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}-\d{3}Z$/);
    assert.ok(list[0].size > 0);
  });

  it('listRevisions marks the version visitors see, also when a failed publish left a newer entry', async () => {
    const leftover = path.join(config.revisionsDir, '2099-01-01T00-00-00-000Z.json');
    await writeFile(leftover, JSON.stringify({ id: '2099-01-01T00-00-00-000Z', content: withTitle('Never live') }));
    try {
      const { published } = await store.getEditorState();
      const live = (await store.listRevisions()).filter((revision) => revision.live);
      assert.deepEqual(live.map((revision) => revision.publishedAt), [published.publishedAt]);
    } finally {
      await unlink(leftover);
    }
  });

  it('restoreRevision loads an old revision into the draft (not published)', async () => {
    const list = await store.listRevisions();
    const oldest = list[list.length - 1];
    const publishedBefore = (await store.getEditorState()).published.rev;
    const res = await store.restoreRevision(oldest.id, { baseRev: (await store.getEditorState()).draft.rev });
    assert.equal(res.draft.content.site.title, seed.site.title);
    assert.equal(res.hasUnpublishedChanges, true);
    assert.equal(res.published.rev, publishedBefore);
    assert.equal((await store.getPublishedContent()).site.title, 'Lần 3');
  });

  it('restoreRevision rejects malformed ids with 400 and unknown ids with 404', async () => {
    await assert.rejects(async () => store.restoreRevision('bad'), (err) => err.status === 400);
    await assert.rejects(async () => store.restoreRevision('../../etc/passwd'), (err) => err.status === 400);
    await assert.rejects(async () => store.restoreRevision('2001-01-01T00-00-00-000Z'), (err) => err.status === 404);
  });

  it('discardDraft resets the draft to the published content and bumps rev', async () => {
    const before = await store.getEditorState();
    const saved = await store.saveDraft(withTitle('sẽ bị hủy'), { baseRev: before.draft.rev });
    const res = await store.discardDraft({ baseRev: saved.rev });
    assert.equal(res.draft.rev, before.draft.rev + 2);
    assert.equal(res.draft.content.site.title, 'Lần 3');
    assert.equal(res.hasUnpublishedChanges, false);
  });

  // Discard and restore used to replace the draft without looking: an edit saved on another device was gone for good.
  it('discard and restore refuse to replace a draft the editor has not seen (409)', async () => {
    const seen = (await store.getEditorState()).draft.rev;
    await store.saveDraft(withTitle('saved on another device'), { baseRev: seen });
    const oldest = (await store.listRevisions()).at(-1);
    for (const replace of [(from) => store.discardDraft(from), (from) => store.restoreRevision(oldest.id, from)]) {
      for (const from of [{ baseRev: seen, editor: 'late', seq: 1 }, {}, undefined]) {
        await assert.rejects(replace(from), (err) => err.status === 409 && err.details.currentRev === seen + 1);
      }
    }
    assert.equal((await store.getEditorState()).draft.content.site.title, 'saved on another device');
  });

  describe('whose write it is', () => {
    const draftNow = async () => (await store.getEditorState()).draft;
    /** Two open admin pages that have just loaded the same draft; every write gets the next number. */
    async function twoEditors() {
      const { rev } = await draftNow();
      const numbers = { mine: 0, theirs: 0 };
      return { rev, from: (editor, baseRev = rev) => ({ baseRev, editor: `${editor}-${rev}`, seq: numbers[editor] += 1 }) };
    }

    it('goes on after a lost answer: the last change was made by the same editor', async () => {
      const { rev, from } = await twoEditors();
      await store.saveDraft(withTitle('stored, answer lost'), from('mine'));
      const res = await store.saveDraft(withTitle('typed on'), from('mine')); // still knows only the old revision
      assert.equal(res.rev, rev + 2);
      assert.equal((await draftNow()).content.site.title, 'typed on');
    });

    it('answers a request that arrives twice the same way (browsers and proxies repeat them)', async () => {
      const { from } = await twoEditors();
      const title = withTitle('sent twice');
      const [save, publish] = [from('mine'), from('mine')];
      const first = await store.saveDraft(title, save);
      assert.equal((await store.saveDraft(title, save)).rev, first.rev);
      await store.publishContent(title, publish);
      const again = await store.publishContent(title, publish);
      assert.equal(again.draft.rev, first.rev, 'the draft did not change');
      const discard = from('mine');
      const discarded = await store.discardDraft(discard);
      assert.equal((await store.discardDraft(discard)).draft.rev, discarded.draft.rev);
    });

    it('refuses an older request of the same editor that arrives late', async () => {
      const { from } = await twoEditors();
      const late = from('mine');
      await store.saveDraft(withTitle('newer'), from('mine'));
      await assert.rejects(store.saveDraft(withTitle('older'), late), (err) => err.status === 409);
      assert.equal((await draftNow()).content.site.title, 'newer');
    });

    it('refuses it also when the newer request changed nothing: the revision alone would let it through', async () => {
      for (const last of ['mine', 'theirs']) { // whoever made the last change
        const { from } = await twoEditors();
        await store.saveDraft(withTitle(`last change: ${last}`), from(last));
        const { rev, content } = await draftNow();
        const late = from('mine', rev);
        await store.saveDraft(content, from('mine', rev)); // typed something and undid it before saving again
        await assert.rejects(store.saveDraft(withTitle('typed and undone'), late), (err) => err.status === 409);
        assert.equal((await draftNow()).content.site.title, `last change: ${last}`);
      }
    });

    it('is no question when the draft already has that content: nothing can get lost', async () => {
      const { rev, from } = await twoEditors();
      await store.saveDraft(withTitle('the same on both'), from('theirs'));
      const saved = await store.saveDraft(withTitle('the same on both'), from('mine'));
      assert.equal(saved.rev, rev + 1);
    });

    it('is refused after a change made by someone else, also if the own answer got lost before', async () => {
      const { from } = await twoEditors();
      await store.saveDraft(withTitle('mine, answer lost'), from('mine'));
      const { rev } = await draftNow();
      await store.saveDraft(withTitle('theirs'), from('theirs', rev));
      await assert.rejects(store.saveDraft(withTitle('mine again'), from('mine')), (err) => err.status === 409);
      assert.equal((await draftNow()).content.site.title, 'theirs');
    });

    it('does not matter to anyone when someone else publishes the draft as it is', async () => {
      const { rev, from } = await twoEditors();
      const { content } = await draftNow();
      const published = await store.publishContent(content, from('theirs'));
      assert.equal(published.draft.rev, rev, 'the revision counts changes of the content');
      const saved = await store.saveDraft(withTitle('typed meanwhile'), from('mine'));
      assert.equal(saved.published.rev, published.published.rev, 'and the answer tells about the new live version');

      await store.saveDraft(withTitle('typed meanwhile, answer lost'), from('mine'));
      const now = await draftNow();
      await store.publishContent(now.content, from('theirs', now.rev));
      await store.saveDraft(withTitle('typed on'), from('mine'));
      assert.equal((await draftNow()).content.site.title, 'typed on');
    });
  });

  it('keeps at most config.limits.maxRevisions revisions, dropping the oldest', async () => {
    const cap = config.limits.maxRevisions;
    const oldestBefore = (await store.listRevisions()).at(-1).id;
    let rev = (await store.getEditorState()).draft.rev;
    for (let i = 0; i < cap + 1; i += 1) {
      await sleep(2);
      const res = await store.publishContent(withTitle(`vòng ${i}`), { baseRev: rev });
      rev = res.draft.rev;
    }
    const list = await store.listRevisions();
    assert.equal(list.length, cap);
    assert.equal(list.some((r) => r.id === oldestBefore), false, 'oldest revision was pruned');
    assert.equal((await readdir(config.revisionsDir)).some((f) => f.endsWith('.tmp')), false);
  });

  it('writes files atomically: no leftover .tmp files in the data dir', async () => {
    const names = await readdir(dataDir);
    assert.equal(names.some((n) => n.endsWith('.tmp')), false);
    assert.ok((await stat(path.join(dataDir, 'content-draft.json'))).isFile());
  });
});
