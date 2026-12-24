/** What the static export publishes: the published content, the demo content on a new site, never a damaged file. */
import { after, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { createTempDataDir, removeDir, setTestEnv } from './support-test-env.mjs';

const dataDir = await createTempDataDir('export-content');
setTestEnv(dataDir);
const { config } = await import('../server/config.mjs');
const { loadPublishedContent } = await import('../scripts/static-site-content.mjs');
const { renderLandingDocument } = await import('../public/shared/landing-page-renderer.mjs');

const seed = JSON.parse(await readFile(config.seedFile, 'utf8'));
const file = path.join(dataDir, 'content-published.json');
const store = (value) => writeFile(file, typeof value === 'string' ? value : JSON.stringify(value));

describe('content for the static export', () => {
  after(() => removeDir(dataDir));

  it('uses the demo content, with a warning, while nothing has been published', async (t) => {
    const warn = t.mock.method(console, 'warn', () => {});
    await rm(file, { force: true });
    assert.deepEqual(await loadPublishedContent(), seed);
    assert.equal(warn.mock.callCount(), 1);
  });

  it('uses the published content', async () => {
    const content = structuredClone(seed);
    content.site.title = 'Bản đã xuất bản';
    await store({ rev: 3, publishedAt: '2026-12-24T00:00:00.000Z', content });
    assert.deepEqual(await loadPublishedContent(), content);
  });

  it('stops at a damaged file instead of falling back to the demo page', async () => {
    for (const damaged of ['', '{"rev":3,"content":{"site":']) {
      await store(damaged);
      await assert.rejects(loadPublishedContent(), /Không đọc được bản đã xuất bản/);
    }
  });

  it('stops at valid JSON of another shape, which would become a page without sections', async () => {
    const shapes = {
      'an empty object': {},
      null: null,
      'content null': { rev: 1, content: null },
      'no sections': { content: { ...seed, sections: undefined } },
      'sections as an object': { content: { ...seed, sections: { ...seed.sections } } },
      'a backup from the admin': seed,
    };
    for (const [name, value] of Object.entries(shapes)) {
      await store(value);
      await assert.rejects(loadPublishedContent(), /Bản đã xuất bản .* không dùng được\. Nội dung không hợp lệ/, name);
    }
    assert.equal(renderLandingDocument({}, { strict: true }).includes('data-cms-section'), false, 'the renderer alone does not notice');
  });
});
