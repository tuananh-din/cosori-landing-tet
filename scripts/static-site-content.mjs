/**
 * The published content for the static export, read and checked before anything is written.
 * It has a file of its own so that the tests can use it without running an export.
 */
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { config } from '../server/config.mjs';
import { validateContent } from '../server/content-validator.mjs';

async function readContent(file) {
  try {
    return JSON.parse(await readFile(file, 'utf8'))?.content;
  } catch (err) {
    // Only a missing file means "nothing published yet"; a damaged one must not become the demo page.
    if (err.code !== 'ENOENT') throw new Error(`Không đọc được bản đã xuất bản (${file}): ${err.message}`);
    console.warn('⚠  Chưa có bản xuất bản nào — dùng nội dung mặc định (seed).');
    return JSON.parse(await readFile(config.seedFile, 'utf8'));
  }
}

export async function loadPublishedContent() {
  const file = path.join(config.dataDir, 'content-published.json');
  const content = await readContent(file);
  try {
    validateContent(content); // valid JSON of another shape, like a backup copied over it, renders as an empty page
  } catch (err) {
    throw new Error(`Bản đã xuất bản (${file}) không dùng được. ${err.message}`);
  }
  return content;
}
