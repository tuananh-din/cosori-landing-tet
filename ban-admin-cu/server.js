// COSORI Landing CMS: server Node thuần, không cần cài thư viện. Chạy: node server.js
const http = require('http'), fs = require('fs'), fsp = fs.promises, path = require('path'), crypto = require('crypto');
const { pipeline } = require('stream/promises');
const { Readable, Transform } = require('stream');
const Render = require('./shared/render.js');

const PORT = +process.env.PORT || 4321, HOST = process.env.HOST || '127.0.0.1';
const DEMO = process.env.DEMO_ORIGIN || 'https://cosori-tet-nhe-viec-bep-27-demo.social944784.chatgpt.site';
const ROOT = __dirname, DATA = process.env.DATA_DIR || path.join(ROOT, 'data');
const ASSETS = path.join(ROOT, 'public/assets'), UPLOADS = path.join(DATA, 'uploads'), HISTORY = path.join(DATA, 'history');
const F = { draft: path.join(DATA, 'draft.json'), live: path.join(DATA, 'published.json'), auth: path.join(DATA, 'auth.json') };
const DEMO_FILES = ['logo.png', 'hero.webp', 'cook.jpg', 'family.webp', 'gift.webp', 'qr.jpg', 'p0.jpg', 'p1.webp', 'p2.webp', ...[0, 1, 2, 3, 4, 5, 6, 7, 8].map(i => `d${i}.webp`), 'story.mp4', ...[0, 1, 2, 3, 4].map(i => `v${i}.mp4`)];
const TYPES = { html: 'text/html; charset=utf-8', css: 'text/css; charset=utf-8', js: 'text/javascript; charset=utf-8', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif', mp4: 'video/mp4', webm: 'video/webm' };
const ext = f => path.extname(f).slice(1).toLowerCase();
const isVideo = e => e === 'mp4' || e === 'webm';

for (const d of [DATA, UPLOADS, HISTORY, ASSETS]) fs.mkdirSync(d, { recursive: true });
const read = f => JSON.parse(fs.readFileSync(f, 'utf8'));
function write(f, v) { const t = f + '.' + crypto.randomBytes(4).toString('hex') + '.tmp'; fs.writeFileSync(t, JSON.stringify(v, null, 1), { mode: 0o600 }); fs.renameSync(t, f); }
if (!fs.existsSync(F.live)) write(F.live, { at: Date.now(), content: require('./shared/default.js') });
if (!fs.existsSync(F.draft)) write(F.draft, { rev: 1, at: Date.now(), content: read(F.live).content });
let live = read(F.live), draft = read(F.draft), auth = fs.existsSync(F.auth) ? read(F.auth) : null;

class Err extends Error { constructor(code, msg) { super(msg); this.code = code; } }
const json = (res, v, code = 200, h = {}) => { res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...h }); res.end(JSON.stringify(v)); };
async function bodyJson(req, max = 3e6) {
  if (!/^application\/json/.test(req.headers['content-type'] || '')) throw new Err(415, 'Sai định dạng');
  let n = 0; const a = [];
  for await (const c of req) { if ((n += c.length) > max) throw new Err(413, 'Dữ liệu quá lớn'); a.push(c); }
  try { return JSON.parse(Buffer.concat(a)); } catch { throw new Err(400, 'JSON không hợp lệ'); }
}

// ---------- Đăng nhập ----------
const hash = (pw, salt) => new Promise((ok, no) => crypto.scrypt(pw, salt, 64, (e, k) => e ? no(e) : ok(k.toString('hex'))));
const same = (a, b) => a.length === b.length && crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b));
const sign = v => crypto.createHmac('sha256', auth.secret).update(v).digest('hex');
async function setPassword(pw) {
  if (typeof pw !== 'string' || pw.length < 10) throw new Err(400, 'Mật khẩu cần ít nhất 10 ký tự');
  const salt = crypto.randomBytes(16).toString('hex');
  auth = { salt, hash: await hash(pw, salt), secret: crypto.randomBytes(32).toString('hex') }; // đổi secret = đăng xuất mọi thiết bị
  write(F.auth, auth);
}
function cookie(req) {
  const exp = String(Date.now() + 7 * 864e5), https = req.headers['x-forwarded-proto'] === 'https';
  return { 'Set-Cookie': `cms=${exp}.${sign(exp)}; Path=/; HttpOnly; SameSite=Strict; Max-Age=604800${https ? '; Secure' : ''}` };
}
function authed(req) {
  const m = /(?:^|; )cms=(\d+)\.([0-9a-f]{64})/.exec(req.headers.cookie || '');
  return !!(auth && m && +m[1] > Date.now() && same(m[2], sign(m[1])));
}
// Chỉ cho tạo mật khẩu lần đầu từ chính máy đang chạy server, tránh người lạ chiếm quyền khi vừa đưa lên mạng.
const local = req => /^(::1|127\.|::ffff:127\.)/.test(req.socket.remoteAddress || '') && !req.headers['x-forwarded-for'] && /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(req.headers.host || '');
const fails = { n: 0, until: 0 };

// ---------- Kiểm tra nội dung ----------
function validate(c) {
  if (!c || typeof c !== 'object' || Array.isArray(c)) throw new Err(400, 'Nội dung không hợp lệ');
  for (const k of ['sections', 'products', 'recipes', 'recipeGroups']) if (!Array.isArray(c[k])) throw new Err(400, 'Thiếu ' + k);
  for (const k of ['sections', 'products', 'recipes', 'recipeGroups']) for (const x of c[k]) if (!x || !/^[\w-]+$/.test(x.id)) throw new Err(400, 'Mã phần tử không hợp lệ');
  try { Render.page(c); } catch (e) { throw new Err(400, 'Không dựng được trang: ' + e.message); }
  return c;
}

// ---------- File tĩnh (có Range để Safari phát được video) ----------
async function send(req, res, file, cache = 'no-cache') {
  const st = await fsp.stat(file).catch(() => null);
  if (!st?.isFile()) return false;
  const h = { 'Content-Type': TYPES[ext(file)] || 'application/octet-stream', 'Cache-Control': cache, 'Accept-Ranges': 'bytes', 'Last-Modified': st.mtime.toUTCString() };
  let start = 0, end = st.size - 1, code = 200;
  const m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');
  if (m && (m[1] || m[2])) {
    if (m[1]) { start = +m[1]; if (m[2]) end = Math.min(end, +m[2]); } else start = Math.max(0, st.size - +m[2]);
    if (start > end) { res.writeHead(416, { 'Content-Range': 'bytes */' + st.size }); res.end(); return true; }
    code = 206; h['Content-Range'] = `bytes ${start}-${end}/${st.size}`;
  } else if (Date.parse(req.headers['if-modified-since']) >= Math.floor(st.mtimeMs / 1000) * 1000) { res.writeHead(304, h); res.end(); return true; }
  h['Content-Length'] = Math.max(0, end - start + 1); res.writeHead(code, h);
  if (req.method === 'HEAD' || !st.size) { res.end(); return true; }
  await pipeline(fs.createReadStream(file, { start, end }), res).catch(() => { });
  return true;
}

// ---------- Media ----------
const magic = (b, e) => ({ png: b.slice(1, 4).toString() === 'PNG', jpg: b[0] === 0xff && b[1] === 0xd8, jpeg: b[0] === 0xff && b[1] === 0xd8, gif: b.slice(0, 3).toString() === 'GIF', webp: b.slice(8, 12).toString() === 'WEBP', mp4: b.slice(4, 8).toString() === 'ftyp', webm: b.readUInt32BE(0) === 0x1a45dfa3 })[e];
async function media() {
  const out = [], used = JSON.stringify(draft.content) + JSON.stringify(live.content);
  for (const [dir, base] of [[UPLOADS, 'uploads/'], [ASSETS, 'assets/']]) for (const f of await fsp.readdir(dir)) {
    const e = ext(f); if (f.startsWith('.') || !TYPES[e]) continue;
    const s = await fsp.stat(path.join(dir, f));
    out.push({ url: base + f, name: f, size: s.size, at: s.mtimeMs, video: isVideo(e), used: used.includes(JSON.stringify(base + f)), own: base === 'uploads/' });
  }
  return out.sort((a, b) => b.own - a.own || b.at - a.at);
}
async function upload(req, name) {
  const e = ext(name || ''), max = isVideo(e) ? 200e6 : 15e6;
  if (!['png', 'jpg', 'jpeg', 'gif', 'webp', 'mp4', 'webm'].includes(e)) throw new Err(415, 'Chỉ nhận PNG, JPG, WebP, GIF, MP4, WebM');
  const slug = path.basename(name, path.extname(name)).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd').replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').toLowerCase().slice(0, 50) || 'file';
  const f = `${slug}-${crypto.randomBytes(3).toString('hex')}.${e}`, tmp = path.join(UPLOADS, '.' + f);
  let n = 0;
  const cap = new Transform({ transform(c, _, cb) { (n += c.length) > max ? cb(new Err(413, `File vượt ${max / 1e6} MB`)) : cb(null, c); } });
  try {
    await pipeline(req, cap, fs.createWriteStream(tmp));
    const h = await fsp.open(tmp), b = Buffer.alloc(16); await h.read(b, 0, 16, 0); await h.close();
    if (!magic(b, e)) throw new Err(415, 'Nội dung file không khớp với đuôi .' + e);
    await fsp.rename(tmp, path.join(UPLOADS, f));
  } catch (x) { await fsp.unlink(tmp).catch(() => { }); throw x; }
  return { url: 'uploads/' + f, name: f, size: n, video: isVideo(e), own: true };
}
const pending = new Map();
function pull(f) { // lấy file gốc từ trang demo nếu máy chưa có
  if (!DEMO_FILES.includes(f)) return Promise.resolve(false);
  if (!pending.has(f)) pending.set(f, (async () => {
    const tmp = path.join(ASSETS, '.' + f + '.tmp');
    try {
      const r = await fetch(`${DEMO}/${f}`, { signal: AbortSignal.timeout(120e3) });
      if (!r.ok || !/^(image|video)\//.test(r.headers.get('content-type') || '')) throw Error('HTTP ' + r.status);
      await pipeline(Readable.fromWeb(r.body), fs.createWriteStream(tmp)); await fsp.rename(tmp, path.join(ASSETS, f)); return true;
    } catch (e) { await fsp.unlink(tmp).catch(() => { }); console.log(`  Chưa tải được ${f}: ${e.message}`); return false; }
    finally { pending.delete(f); }
  })());
  return pending.get(f);
}
async function pullAll() {
  const miss = DEMO_FILES.filter(f => !fs.existsSync(path.join(ASSETS, f))); if (!miss.length) return;
  console.log(`Đang lấy ${miss.length} ảnh/video từ trang demo...`);
  let ok = 0; for (const f of miss) ok += await pull(f);
  console.log(`Đã lấy ${ok}/${miss.length} file.`);
}

// ---------- Xuất web tĩnh ----------
async function exportSite() {
  const out = path.join(ROOT, 'xuat-web'), html = Render.page(live.content), missing = [];
  for (const d of ['assets', 'uploads']) await fsp.mkdir(path.join(out, d), { recursive: true });
  for (const f of ['site.css', 'site.js']) await fsp.copyFile(path.join(ROOT, 'public', f), path.join(out, f));
  const used = [...new Set(html.match(/(?:assets|uploads)\/[\w.\-]+/g) || [])];
  for (const u of used) await fsp.copyFile(path.join(u.startsWith('a') ? ASSETS : UPLOADS, path.basename(u)), path.join(out, u)).catch(() => missing.push(u));
  await fsp.writeFile(path.join(out, 'index.html'), html);
  return { folder: 'xuat-web', files: used.length - missing.length + 3, missing };
}

// ---------- API ----------
async function api(req, res, url) {
  const p = url.pathname.slice(5), m = req.method, k = m + ' ' + p;
  if (m !== 'GET') { // chặn yêu cầu giả mạo từ trang khác
    const o = req.headers.origin; let ok = false; try { ok = new URL(o).host === (req.headers['x-forwarded-host'] || req.headers.host); } catch { }
    if (!ok) throw new Err(403, 'Nguồn yêu cầu không hợp lệ');
  }
  if (k === 'GET me') return json(res, { ok: authed(req), setup: !auth, canSetup: local(req) });
  if (k === 'POST setup') {
    if (auth) throw new Err(409, 'Đã có mật khẩu');
    if (!local(req)) throw new Err(403, 'Chỉ tạo mật khẩu được trên máy chạy server, hoặc đặt biến ADMIN_PASSWORD');
    await setPassword((await bodyJson(req)).password); return json(res, { ok: true }, 200, cookie(req));
  }
  if (k === 'POST login') {
    if (!auth) throw new Err(409, 'Chưa có mật khẩu');
    if (Date.now() < fails.until) throw new Err(429, 'Sai quá nhiều lần. Thử lại sau ' + Math.ceil((fails.until - Date.now()) / 1000) + ' giây');
    const { password } = await bodyJson(req);
    if (!same(await hash(String(password || '').slice(0, 500), auth.salt), auth.hash)) { if (++fails.n >= 5) { fails.until = Date.now() + 60e3; fails.n = 0; } throw new Err(401, 'Mật khẩu chưa đúng'); }
    fails.n = 0; return json(res, { ok: true }, 200, cookie(req));
  }
  if (!authed(req)) throw new Err(401, 'Phiên đăng nhập đã hết');
  if (k === 'POST logout') return json(res, { ok: true }, 200, { 'Set-Cookie': 'cms=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0' });
  if (k === 'POST password') {
    const b = await bodyJson(req);
    if (!same(await hash(String(b.old || '').slice(0, 500), auth.salt), auth.hash)) throw new Err(400, 'Mật khẩu hiện tại chưa đúng');
    await setPassword(b.password); return json(res, { ok: true }, 200, cookie(req));
  }
  if (k === 'GET draft') return json(res, { ...draft, liveAt: live.at, dirty: JSON.stringify(draft.content) !== JSON.stringify(live.content) });
  if (k === 'PUT draft' || k === 'POST publish') {
    const b = await bodyJson(req);
    if (b.rev !== draft.rev && !b.force) throw new Err(409, 'Bản nháp vừa được sửa ở cửa sổ khác');
    draft = { rev: draft.rev + 1, at: Date.now(), content: validate(b.content) }; write(F.draft, draft);
    if (p === 'publish') {
      write(path.join(HISTORY, live.at + '.json'), live); // giữ bản cũ để khôi phục
      live = { at: Date.now(), content: draft.content }; write(F.live, live);
      for (const f of (await fsp.readdir(HISTORY)).filter(f => /^\d+\.json$/.test(f)).sort().slice(0, -30)) await fsp.unlink(path.join(HISTORY, f)).catch(() => { });
    }
    return json(res, { rev: draft.rev, at: draft.at, liveAt: live.at });
  }
  if (k === 'GET history') return json(res, { live: live.at, items: (await fsp.readdir(HISTORY)).filter(f => /^\d+\.json$/.test(f)).map(f => +f.slice(0, -5)).sort((a, b) => b - a) });
  if (m === 'GET' && /^history\/(\d+|live)$/.test(p)) { const id = p.slice(8); if (id === 'live') return json(res, live); try { return json(res, read(path.join(HISTORY, id + '.json'))); } catch { throw new Err(404, 'Không tìm thấy bản này'); } }
  if (k === 'GET media') return json(res, await media());
  if (k === 'POST upload') return json(res, await upload(req, url.searchParams.get('name')));
  if (m === 'DELETE' && /^media\/[\w.\-]+$/.test(p)) {
    const f = p.slice(6), x = (await media()).find(x => x.own && x.name === f);
    if (!x) throw new Err(404, 'Không tìm thấy file'); if (x.used) throw new Err(409, 'File đang được dùng trên trang');
    await fsp.unlink(path.join(UPLOADS, f)); return json(res, { ok: true });
  }
  if (k === 'POST export') return json(res, await exportSite());
  throw new Err(404, 'Không có API này');
}

const ADMIN_CSP = "default-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' https: data: blob:; media-src 'self' https: blob:; frame-ancestors 'self'; base-uri 'none'; form-action 'self'";
const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://x'); let p; try { p = decodeURIComponent(url.pathname); } catch { throw new Err(400, 'Đường dẫn sai'); }
    res.setHeader('X-Content-Type-Options', 'nosniff'); res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    if (p.startsWith('/api/')) return await api(req, res, url);
    if (!['GET', 'HEAD'].includes(req.method)) throw new Err(405, 'Không hỗ trợ');
    if (p === '/') { res.writeHead(200, { 'Content-Type': TYPES.html, 'Cache-Control': 'no-cache', 'X-Frame-Options': 'SAMEORIGIN' }); return res.end(Render.page(live.content, `${req.headers['x-forwarded-proto'] || 'http'}://${req.headers.host}`)); }
    if (p === '/admin/') { res.writeHead(302, { Location: '/admin' }); return res.end(); }
    let m;
    if (p === '/admin') { res.setHeader('Content-Security-Policy', ADMIN_CSP); if (await send(req, res, path.join(ROOT, 'admin/index.html'))) return; }
    else if (p === '/preview') { if (!authed(req)) throw new Err(401, 'Cần đăng nhập'); res.setHeader('Content-Security-Policy', ADMIN_CSP); if (await send(req, res, path.join(ROOT, 'admin/preview.html'))) return; }
    else if (m = /^\/admin\/([\w-]+\.(?:js|css))$/.exec(p)) { if (await send(req, res, path.join(ROOT, 'admin', m[1]))) return; }
    else if (p === '/shared/render.js') { if (await send(req, res, path.join(ROOT, 'shared/render.js'))) return; }
    else if (p === '/site.css' || p === '/site.js') { if (await send(req, res, path.join(ROOT, 'public', p))) return; }
    else if (m = /^\/uploads\/([\w-][\w.\-]*)$/.exec(p)) { if (await send(req, res, path.join(UPLOADS, m[1]), 'public, max-age=31536000, immutable')) return; }
    else if (m = /^\/assets\/([\w-][\w.\-]*)$/.exec(p)) {
      const f = path.join(ASSETS, m[1]); if (await send(req, res, f, 'public, max-age=3600')) return;
      if (await pull(m[1]) && await send(req, res, f, 'public, max-age=3600')) return;
    }
    throw new Err(404, 'Không tìm thấy trang');
  } catch (e) {
    if (!(e instanceof Err)) console.error(e);
    if (res.headersSent) return res.destroy();
    json(res, { error: e instanceof Err ? e.message : 'Lỗi server' }, e instanceof Err ? e.code : 500, e.code === 413 ? { Connection: 'close' } : {});
  }
});

(async () => {
  if (!auth && process.env.ADMIN_PASSWORD) await setPassword(process.env.ADMIN_PASSWORD);
  server.on('error', e => { console.error(e.code === 'EADDRINUSE' ? `Cổng ${PORT} đang bận. Có thể server đã chạy sẵn: http://localhost:${PORT}/admin` : e.message); process.exit(1); });
  server.listen(PORT, HOST, () => { console.log(`\n  Trang web:   http://localhost:${PORT}\n  Trang admin: http://localhost:${PORT}/admin\n\n  Giữ cửa sổ này mở khi đang dùng. Nhấn Ctrl+C để tắt.\n`); if (!process.env.NO_PULL) pullAll(); });
})();
