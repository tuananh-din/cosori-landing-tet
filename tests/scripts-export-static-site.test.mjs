/**
 * Runs scripts/export-static-site.mjs as a child process against a temp DATA_DIR.
 * The script refuses output folders outside the project, so the success path writes into a
 * throwaway folder at the project root (removed afterwards). The temp-folder refusal is tested too.
 */
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { access, mkdir, readFile, rm, writeFile, stat } from 'node:fs/promises';
import { randomBytes } from 'node:crypto';
import os from 'node:os';
import path from 'node:path';
import { createTempDataDir, removeDir, ROOT } from './support-test-env.mjs';

const SCRIPT = path.join(ROOT, 'scripts', 'export-static-site.mjs');
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const exists = (p) => access(p).then(() => true, () => false);

/** Run the exporter; resolves { code, stdout, stderr } and never rejects on non-zero exit. */
function runExport(args, dataDir) {
  return new Promise((resolve) => {
    execFile(process.execPath, [SCRIPT, ...args], {
      cwd: ROOT,
      env: { ...process.env, NODE_ENV: 'test', DATA_DIR: dataDir, ADMIN_PASSWORD: 'export-test-password', SESSION_SECRET: 'export-test-secret-0123456789' },
      timeout: 60_000,
    }, (error, stdout, stderr) => {
      resolve({ code: error ? error.code ?? 1 : 0, stdout, stderr });
    });
  });
}

let dataDir;
let outDir;

before(async () => {
  dataDir = await createTempDataDir('export');
  const seed = JSON.parse(await readFile(path.join(ROOT, 'data', 'seed-content.json'), 'utf8'));
  const published = structuredClone(seed);
  published.sections.find((s) => s.type === 'hero').data.image = '/uploads/hero-test.png';
  published.sections.find((s) => s.type === 'hero').data.imageAlt = 'Ảnh thử';
  await writeFile(path.join(dataDir, 'content-published.json'), JSON.stringify({ rev: 1, publishedAt: new Date().toISOString(), content: published }));
  await mkdir(path.join(dataDir, 'uploads'), { recursive: true });
  await writeFile(path.join(dataDir, 'uploads', 'hero-test.png'), PNG);
  outDir = `dist-export-test-${randomBytes(4).toString('hex')}`;
});

after(async () => {
  await removeDir(dataDir);
  await rm(path.join(ROOT, outDir), { recursive: true, force: true });
});

describe('scripts/export-static-site.mjs', () => {
  it('exports index.html, assets/, shared/ and copies referenced uploads', async () => {
    const res = await runExport([outDir], dataDir);
    assert.equal(res.code, 0, res.stderr);
    assert.match(res.stdout, /Đã xuất trang tĩnh/);
    const out = path.join(ROOT, outDir);
    assert.ok(await exists(path.join(out, 'index.html')));
    assert.ok(await exists(path.join(out, 'assets', 'landing.css')));
    assert.ok(await exists(path.join(out, 'assets', 'landing-interactions.js')));
    assert.ok(await exists(path.join(out, 'shared', 'landing-page-renderer.js')));
    assert.ok((await stat(path.join(out, 'uploads', 'hero-test.png'))).isFile());
  });

  it('uses relative asset and upload paths (works from any sub-path on static hosting)', async () => {
    const html = await readFile(path.join(ROOT, outDir, 'index.html'), 'utf8');
    assert.ok(html.includes('href="assets/landing.css"'));
    assert.ok(html.includes('src="assets/landing-interactions.js"'));
    assert.ok(html.includes('uploads/hero-test.png'));
    assert.equal(/(href|src)="\//.test(html), false, 'no root-absolute href/src');
    assert.equal(html.includes('"/uploads/'), false);
  });

  it('keeps the published content (title from the published file) in the export', async () => {
    const html = await readFile(path.join(ROOT, outDir, 'index.html'), 'utf8');
    assert.ok(html.includes('Tết nhẹ việc bếp'));
    assert.ok(html.includes('data-cms-section="hero"'));
    assert.equal(html.includes('data-edit'), false, 'public export carries no editor attributes');
  });

  it('replaces the previous export folder on re-run (no stale files)', async () => {
    const stale = path.join(ROOT, outDir, 'stale.txt');
    await writeFile(stale, 'old');
    const res = await runExport([outDir], dataDir);
    assert.equal(res.code, 0, res.stderr);
    assert.equal(await exists(stale), false);
  });

  it('refuses an output folder in the OS temp dir (guard: must be inside the project)', async () => {
    const tmpTarget = path.join(os.tmpdir(), `export-refused-${randomBytes(3).toString('hex')}`);
    const res = await runExport([tmpTarget], dataDir);
    assert.notEqual(res.code, 0);
    assert.match(res.stderr, /không an toàn/);
    assert.equal(await exists(tmpTarget), false);
  });

  it('refuses protected project folders and never deletes them', async () => {
    for (const protectedDir of ['public', 'server', 'scripts', 'data']) {
      const res = await runExport([protectedDir], dataDir);
      assert.notEqual(res.code, 0, protectedDir);
      assert.match(res.stderr, /không an toàn/, protectedDir);
    }
    assert.ok(await exists(path.join(ROOT, 'public', 'shared', 'landing-page-renderer.mjs')));
    assert.ok(await exists(path.join(ROOT, 'server', 'content-store.mjs')));
  });

  it('stops on a damaged published file instead of exporting the demo content', async () => {
    const damaged = await createTempDataDir('export-damaged');
    try {
      await writeFile(path.join(damaged, 'content-published.json'), '{"rev": 1, "content": {');
      const res = await runExport([outDir], damaged);
      assert.notEqual(res.code, 0);
      assert.match(res.stderr, /Không đọc được bản đã xuất bản/);
      assert.ok(await exists(path.join(ROOT, outDir, 'index.html')), 'the previous export is kept');
    } finally {
      await removeDir(damaged);
    }
  });

  it('refuses the project root itself', async () => {
    const res = await runExport(['.'], dataDir);
    assert.notEqual(res.code, 0);
    assert.match(res.stderr, /không an toàn/);
  });
});
