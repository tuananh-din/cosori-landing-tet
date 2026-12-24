/**
 * Export the PUBLISHED landing page as a static site (default folder: dist/) for any static host.
 * Usage: npm run cms:export [-- <output-folder-inside-project>]
 * Uploaded media used by the page is copied to <out>/uploads and URLs are made relative.
 * The output folder is replaced on every run, but only if this command created it (MARKER file).
 */
import { copyFile, mkdir, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { config } from '../server/config.mjs';
import { isMediaName } from '../server/media-store.mjs';
import { renderLandingDocument } from '../public/shared/landing-page-renderer.mjs';
import { loadPublishedContent } from './static-site-content.mjs';
import { renameImports, toJsName } from './static-site-script-files.mjs';

const OUT = path.resolve(config.root, process.argv[2] || 'dist');
const MARKER = '.cms-static-export';
const PROTECTED = new Set(['public', 'server', 'data', 'scripts', 'tests', 'ban-admin-cu', 'plans', 'docs', 'node_modules']);

async function assertSafeOutput() {
  const rel = path.relative(config.root, OUT);
  const top = rel.split(path.sep)[0];
  if (!rel || top.startsWith('.') || path.isAbsolute(rel) || PROTECTED.has(top)) {
    throw new Error(`Thư mục xuất "${OUT}" không an toàn. Hãy chọn một thư mục con mới trong dự án, ví dụ "dist".`);
  }
  const existing = await stat(OUT).catch(() => null);
  if (!existing) return;
  const names = existing.isDirectory() ? await readdir(OUT) : [''];
  if (names.length && !names.includes(MARKER)) {
    throw new Error(`"${OUT}" đã có sẵn và không phải do lệnh này tạo ra. Hãy chọn tên thư mục khác để không ghi đè.`);
  }
}

/** Deep-map every string; "/uploads/x.jpg" → "uploads/x.jpg" and remember which files are used. */
function relativizeUploads(value, used) {
  if (typeof value === 'string') {
    if (!value.startsWith('/uploads/')) return value;
    used.add(value.slice('/uploads/'.length));
    return value.slice(1);
  }
  if (Array.isArray(value)) return value.map((v) => relativizeUploads(v, used));
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, relativizeUploads(v, used)]));
  }
  return value;
}

/** Copy the stylesheets and scripts of public/<area>; scripts get the ".js" extension. */
async function copyAssets(area) {
  const [from, to] = [path.join(config.publicDir, area), path.join(OUT, area)];
  await mkdir(to, { recursive: true });
  await Promise.all((await readdir(from)).map(async (name) => {
    if (name.endsWith('.css')) await copyFile(path.join(from, name), path.join(to, name));
    if (name.endsWith('.mjs')) await writeFile(path.join(to, toJsName(name)), renameImports(await readFile(path.join(from, name), 'utf8')));
  }));
}

async function main() {
  await assertSafeOutput();
  const used = new Set();
  const content = relativizeUploads(await loadPublishedContent(), used);
  // Read, check and render before touching the folder: if this fails, the previous export stays as it was.
  const html = renderLandingDocument(content, { assetBase: 'assets/', scriptFile: 'landing-interactions.js', strict: true });

  await rm(OUT, { recursive: true, force: true });
  await mkdir(OUT, { recursive: true });
  await writeFile(path.join(OUT, MARKER), 'Created by "npm run cms:export"; this folder is replaced on every export.\n');
  await writeFile(path.join(OUT, 'index.html'), html);
  await copyAssets('assets');
  await copyAssets('shared');

  const missing = [];
  if (used.size) await mkdir(path.join(OUT, 'uploads'), { recursive: true });
  for (const name of used) {
    if (!isMediaName(name)) { missing.push(name); continue; }
    await copyFile(path.join(config.uploadsDir, name), path.join(OUT, 'uploads', name)).catch(() => missing.push(name));
  }

  console.log(`✔ Đã xuất trang tĩnh vào: ${OUT}`);
  console.log(`  ${used.size - missing.length} file media đã chép.`);
  if (missing.length) console.warn(`⚠  Không tìm thấy ${missing.length} file: ${missing.join(', ')}`);
  console.log('  Tải toàn bộ thư mục này lên hosting (cần chạy qua http/https, không mở trực tiếp file://).');
}

main().catch((err) => {
  console.error(`✖ Xuất trang thất bại: ${err.message}`);
  process.exit(1);
});
