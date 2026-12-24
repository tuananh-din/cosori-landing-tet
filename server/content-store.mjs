/**
 * Draft / published content stored as JSON files with atomic writes, an in-process write queue,
 * a check that nobody overwrites a change they have not seen (HTTP 409) and a capped history of published versions.
 */
import { mkdir, readdir, readFile, rename, stat, unlink, writeFile } from 'node:fs/promises';
import { randomBytes } from 'node:crypto';
import path from 'node:path';
import { config } from './config.mjs';
import { HttpError } from './http-helpers.mjs';
import { assertRenders, validateContent } from './content-validator.mjs';

const DRAFT_FILE = path.join(config.dataDir, 'content-draft.json');
const PUBLISHED_FILE = path.join(config.dataDir, 'content-published.json');
const REVISION_ID = /^\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}-\d{3}Z$/;

let writeQueue = Promise.resolve();
let publishedCache = null;

/** Run file mutations one after another so concurrent requests never interleave read/write. */
function exclusive(task) {
  const run = writeQueue.then(task, task);
  writeQueue = run.catch(() => {});
  return run;
}

/** Resolves when every write that has started is on disk (used at shutdown). */
export const finishWrites = () => writeQueue;

const readJson = async (file) => JSON.parse(await readFile(file, 'utf8'));
const sameContent = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const fileExists = (file) => stat(file).then(() => true, () => false);

/**
 * Write files that belong together, given as [file, data] pairs. All of them are on disk under temporary names
 * before the first real file is replaced, so a full disk or a missing folder leaves everything as it was.
 */
async function writeJsonFiles(...entries) {
  const files = entries.map(([file, data]) => ({ file, tmp: `${file}.${randomBytes(4).toString('hex')}.tmp`, data }));
  try {
    const written = await Promise.allSettled(
      files.map(({ tmp, data }) => writeFile(tmp, `${JSON.stringify(data, null, 2)}\n`, { flush: true })),
    );
    const failure = written.find((result) => result.status === 'rejected');
    if (failure) throw failure.reason;
    for (const { file, tmp } of files) await rename(tmp, file);
  } catch (err) {
    await Promise.all(files.map(({ tmp }) => unlink(tmp).catch(() => {})));
    throw err;
  }
}

const newestSeq = new Map(); // per open admin page (`editor`): the number of its newest write

/**
 * The draft after one more write, or 409 if that would overwrite a change the editor has not seen. The editor sends
 * the revision it knows (`baseRev`), which open admin page it is (`editor`) and the running number of the write (`seq`).
 * It may also go on from its own last change: then only the answer got lost. An older write of its own that arrives
 * after a newer one is refused. Content that is in the draft already overwrites nothing, so a request the browser
 * sends twice, or publishing the draft as it is, leaves the draft alone and gets in nobody's way.
 */
function nextDraft(draft, content, { baseRev, editor, seq } = {}) {
  const late = seq < newestSeq.get(editor);
  if (editor && !late) newestSeq.set(editor, seq);
  if (sameContent(content, draft.content)) return draft;
  const own = Boolean(editor) && editor === draft.editor;
  if (late || (!own && Number(baseRev) !== draft.rev)) {
    throw new HttpError(409, 'Bản nháp vừa được thay đổi ở nơi khác (tab hoặc người khác).', { currentRev: draft.rev });
  }
  return { rev: draft.rev + 1, updatedAt: new Date().toISOString(), editor, content };
}

const revisionIdFrom = (iso) => iso.replace(/[:.]/g, '-');
const isoFromRevisionId = (id) => id.replace(/T(\d{2})-(\d{2})-(\d{2})-(\d{3})Z$/, 'T$1:$2:$3.$4Z');

/** The history file of one published version, as an entry for writeJsonFiles. */
function revisionEntry(publishedAt, content) {
  const id = revisionIdFrom(publishedAt);
  return [path.join(config.revisionsDir, `${id}.json`), { id, publishedAt, content }];
}

/** File names of the history, oldest first. */
const revisionFiles = async () => (await readdir(config.revisionsDir)).filter((f) => REVISION_ID.test(f.slice(0, -5))).sort();

async function dropOldRevisions() {
  const files = await revisionFiles();
  const excess = files.slice(0, Math.max(0, files.length - config.limits.maxRevisions));
  await Promise.all(excess.map((f) => unlink(path.join(config.revisionsDir, f)).catch(() => {})));
}

/** Create data folders and seed draft/published content on first run. */
export async function ensureContentFiles() {
  await mkdir(config.uploadsDir, { recursive: true });
  await mkdir(config.revisionsDir, { recursive: true });
  const seed = await readJson(config.seedFile);
  validateContent(seed);
  const now = new Date().toISOString();
  if (!(await fileExists(PUBLISHED_FILE))) {
    await writeJsonFiles(revisionEntry(now, seed), [PUBLISHED_FILE, { rev: 1, publishedAt: now, content: seed }]);
  }
  if (!(await fileExists(DRAFT_FILE))) await writeJsonFiles([DRAFT_FILE, { rev: 1, updatedAt: now, content: seed }]);
}

/** What the admin needs to know about the live page; its content is only compared. */
const publishedInfo = ({ rev, publishedAt }) => ({ rev, publishedAt });

export async function getEditorState() {
  const [draft, published] = await Promise.all([readJson(DRAFT_FILE), readJson(PUBLISHED_FILE)]);
  return {
    draft,
    published: publishedInfo(published),
    hasUnpublishedChanges: !sameContent(draft.content, published.content),
  };
}

/** Published content, cached in memory (the object identity changes on every publish). */
export async function getPublishedContent() {
  if (!publishedCache) {
    const { content } = await readJson(PUBLISHED_FILE);
    publishedCache ??= content; // a publish may have finished during the read: keep the newer one
  }
  return publishedCache;
}

export function saveDraft(content, from) {
  return exclusive(async () => {
    validateContent(content);
    const [draft, published] = await Promise.all([readJson(DRAFT_FILE), readJson(PUBLISHED_FILE)]);
    const next = nextDraft(draft, content, from);
    await writeJsonFiles([DRAFT_FILE, next]);
    return {
      rev: next.rev, updatedAt: next.updatedAt,
      published: publishedInfo(published), // may be newer than the admin knows: published on another device
      hasUnpublishedChanges: !sameContent(content, published.content),
    };
  });
}

/** Save the given content as draft AND publish it in one step; records a revision. */
export function publishContent(content, from) {
  return exclusive(async () => {
    validateContent(content);
    assertRenders(content);
    const [draft, published] = await Promise.all([readJson(DRAFT_FILE), readJson(PUBLISHED_FILE)]);
    const next = nextDraft(draft, content, from);
    const now = new Date().toISOString();
    await writeJsonFiles(
      revisionEntry(now, content),
      [DRAFT_FILE, next],
      [PUBLISHED_FILE, { rev: published.rev + 1, publishedAt: now, content }],
    );
    publishedCache = content;
    await dropOldRevisions().catch((err) => console.error('[content]', err)); // the page is live: not a failed publish
    return {
      draft: { rev: next.rev, updatedAt: next.updatedAt },
      published: { rev: published.rev + 1, publishedAt: now },
      hasUnpublishedChanges: false,
    };
  });
}

async function replaceDraft(content, from) {
  await writeJsonFiles([DRAFT_FILE, nextDraft(await readJson(DRAFT_FILE), content, from)]);
  return getEditorState();
}

/** Throw away unpublished changes: draft becomes the published content again. */
export function discardDraft(from) {
  return exclusive(async () => replaceDraft((await readJson(PUBLISHED_FILE)).content, from));
}

/** Newest first. `live` marks what visitors see: a publish that failed at the last step leaves a newer entry that never went live. */
export async function listRevisions() {
  const [files, published] = await Promise.all([revisionFiles(), readJson(PUBLISHED_FILE)]);
  return Promise.all(files.reverse().map(async (file) => {
    const id = file.slice(0, -5);
    const publishedAt = isoFromRevisionId(id);
    const info = await stat(path.join(config.revisionsDir, file));
    return { id, publishedAt, size: info.size, live: publishedAt === published.publishedAt };
  }));
}

/** Load a published revision into the draft (the user reviews it, then publishes). */
export async function restoreRevision(id, from) {
  if (!REVISION_ID.test(String(id))) throw new HttpError(400, 'Mã phiên bản không hợp lệ.');
  return exclusive(async () => {
    const revision = await readJson(path.join(config.revisionsDir, `${id}.json`)).catch(() => null);
    if (!revision) throw new HttpError(404, 'Không tìm thấy phiên bản này.');
    validateContent(revision.content);
    return replaceDraft(revision.content, from);
  });
}
