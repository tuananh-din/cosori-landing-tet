/**
 * Entry point — COSORI landing + admin CMS. Zero dependencies: `node server.mjs` (Node ≥ 22).
 * Landing: http://localhost:3000/   Admin: http://localhost:3000/admin/
 */
import { config, ensureAdminPassword } from './server/config.mjs';
import { ensureContentFiles, finishWrites } from './server/content-store.mjs';
import { createAppServer } from './server/app-server.mjs';
import { removeUnfinishedUploads } from './server/media-store.mjs';

try {
  ensureAdminPassword();
  await ensureContentFiles();
} catch (err) {
  console.error(`✖ Không khởi động được: ${err.message}`);
  process.exit(1);
}
removeUnfinishedUploads().catch((err) => console.error('[media]', err)); // only tidying up: never a reason not to start

const server = createAppServer();

server.on('error', (err) => {
  console.error(err.code === 'EADDRINUSE'
    ? `✖ Cổng ${config.port} đang được chương trình khác dùng. Tắt chương trình đó, hoặc đổi PORT trong file .env.`
    : `✖ Lỗi máy chủ: ${err.message}`);
  process.exit(1);
});

server.listen(config.port, config.host, () => {
  const host = config.host === '0.0.0.0' ? 'localhost' : config.host;
  console.log('✔ COSORI landing CMS đang chạy');
  console.log(`  Trang công khai : http://${host}:${config.port}/`);
  console.log(`  Trang quản trị  : http://${host}:${config.port}/admin/`);
});

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => {
    // Requests in progress (publishing, for example) may finish; visitors still downloading get a few seconds.
    server.close(() => finishWrites().then(() => process.exit(0)));
    server.closeIdleConnections();
    setTimeout(() => finishWrites().then(() => process.exit(0)), 5000);
  });
}
