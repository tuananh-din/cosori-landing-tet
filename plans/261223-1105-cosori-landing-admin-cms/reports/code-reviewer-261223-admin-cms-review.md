# Code review — COSORI landing CMS (new `.mjs` implementation)

- Date: 2026-12-24 · Reviewer: code-reviewer · Mode: review only (no source file modified)
- Plan: `plans/261223-1105-cosori-landing-admin-cms/plan.md` (phase 04, review step)
- Code state reviewed: files on disk 2026-12-24 ~08:50, i.e. AFTER the coordinator fixes of 08:40–08:47

## Scope
- Server: `server.mjs`, `server/{config,http-helpers,auth-session,api-routes,content-validator,content-store,media-store,public-url-downloader,app-server}.mjs`, `scripts/export-static-site.mjs`
- Shared: `public/shared/*.mjs` (incl. new `landing-content-rules.mjs`)
- Public JS/CSS: `public/assets/landing-{interactions,dialog-templates,motion-effects,recipe-filter}.mjs`, `landing.css` (light)
- Admin: `public/admin/*.mjs`, `index.html`, `preview.html`, `*.css`
- Config: `package.json`, `.gitignore`, `.env.example`, `data/seed-content.json` (light)
- Not reviewed: legacy `server.js`, `admin/`, `shared/`, `public/site.*`, `HUONG-DAN.md`, `Mo-Admin.command`; `tests/` (tester-owned). `.env` never read.
- Size: ~5.5k LOC incl. CSS/HTML
- Method: full read of every in-scope file + re-read of every file changed on 2026-12-24; live probes on isolated scratch copies (own DATA_DIR, test-only password, 127.0.0.1:3917/3918, loopback-only stand-in "internal service" on :3999); admin store driven headless (real module) against a fake API with server-like `rev` checks. The export script was executed only before the "do not run" instruction and only inside a throwaway scratch copy (R3 refers to the old guard, since fixed).

## Overall assessment
Security-conscious, well-structured code: consistent escaping, strict URL/colour sanitising, same-origin postMessage checks, traversal-safe static serving, atomic writes + optimistic locking + revisions. The coordinator's fixes (SSRF, fd leak, limiter race, logout, export guard, CSP, inherited keys) were verified effective by probes. No Critical open. Two High remain: a single bad publish takes the public page down; the admin autosave races itself into false conflicts.

## Critical
None open (the fd leak was Critical — fixed, see Resolved R1).

## High

### H1. Structurally valid but field-malformed content → public page 500 for every visitor
- Where: `public/shared/landing-page-renderer.mjs:106` `(recipes.data.recipes || []).map`, `:110` `(video.data.stories || []).map`; `server/app-server.mjs:23-27` (`renderHome`, no fallback); `public/shared/landing-content-rules.mjs:4` (field values deliberately unchecked — the same rules now gate the admin JSON import).
- Scenario: hand-edited JSON backup (Cài đặt › Nhập từ file) or an API client sends `"stories": {}` / a string. Rules pass → preview looks normal (`preview-runtime.mjs:164-171` swallows the throw; only interactions die) → publish 200 → `buildClientData` throws inside `renderLandingDocument` → every `GET /` = 500 + one stack trace per request in the log, until someone republishes.
- Confirmed on current code: publish `video.data.stories={}` → 200; `GET /` → 500, 500 (`TypeError: (video.data.stories || []).map is not a function`); republish → 200.
- Fix (1 + 2):
  1. Coerce lists: `const list = (v) => (Array.isArray(v) ? v : []);` → `list(recipes.data.recipes).map(…)`, `list(video.data.stories).map(…)`; same for `compare.rows` in `public/assets/landing-dialog-templates.mjs:31`.
  2. Render-before-publish gate in `publishContent` (`server/content-store.mjs:93-109`): `try { renderLandingDocument(content); } catch { throw new HttpError(422, 'Trang không hiển thị được với nội dung này.'); }` → only renderable content is ever published.
  3. Optional: last-known-good in `renderHome` — on throw log once and return the previous `homeCache.html`.

### H2. Admin autosave races itself → false "edited elsewhere" conflict; publish can fail
- Where: `public/admin/admin-content-store.mjs:64-67` (`settle`), `:78-96` (`save`), `:98-123` (`publish`), `:167-169` (discard/restore/reload not serialised). Triggers: `admin-topbar.mjs:132-135` (Ctrl+S), `:150-152` (visibilitychange → save), `admin-app.mjs:179-182` (one `store.save()` per `cms:unauthorized` event).
- Mechanism: callers waiting on the same in-flight save resume back-to-back; the second has already passed `settle()`, sees `dirty` and sends `saveDraft(content, rev)` with the SAME `rev` → 409 → status `conflict` → modal "Bản nháp vừa được sửa ở nơi khác" in a single-tab session.
- Confirmed headless with the current module (fake API, 150 ms latency, server-like rev check):
  - A: autosave in flight + edit + Ctrl+S + tab switch → baseRev 1, 2, 2 → conflict
  - B: autosave in flight + queued save + "Xuất bản" with no checklist warnings → `publish(baseRev=2)` rejected → publish fails + conflict
  - C: two `save()` in one tick (= re-login after session expiry when ≥2 requests got 401) → baseRev 1, 1 → conflict
- Impact: misleading dialog; choosing "Tải bản mới nhất" drops edits typed after the first save and wipes undo; publish blocked until resolved. Server data stays consistent (lock works).
- Fix: serialise every server mutation in the store, like the server's `exclusive()`:
  ```js
  let chain = Promise.resolve();
  const serial = (task) => { const run = chain.then(task, task); chain = run.catch(() => {}); return run; };
  // save = () => serial(saveOnce); publish = () => serial(publishOnce); discard/restore/reload/forceOverwrite likewise
  ```
  `saveOnce` = current `save` body minus `settle()` (it already re-reads `state.rev`/`state.dirty` when it runs). Coalesce duplicate queued saves; in `admin-app.mjs` call `store.save()` once per successful login, not once per 401 event.

## Medium

### M1. Login limiter: with TRUST_PROXY the client can write the "proxy" XFF entry when Node is reachable directly; no IPv6 /64 or global budget
- Where: `server/auth-session.mjs:63-67` (last XFF entry trusted from ANY peer), `:80-90`; `server/config.mjs:36` (production binds `0.0.0.0`), `:46`; `.env.example:17-18`.
- Fixed & confirmed: parallel-guess race (60 held-body guesses on one key → 5×401 + 55×429); forged client part with a fixed proxy-written last entry → 429 after 5.
- Still open (confirmed): `TRUST_PROXY=true` and the Node port reachable directly (no firewall, Docker `-p 3000:3000`) → attacker sets the last entry itself → 30/30 guesses accepted, never 429. Same effect without TRUST_PROXY for IPv6 clients rotating inside their /64 (key = full address; by reading). In-memory only (known gap) is Low by itself: single process, resets on restart.
- Side effect (measured): above 500 live keys every failed login runs `prune()` over the whole map (`:87`, `:70-73`): 2.5k → 20k keys raised cost 266 → 455 ms per 2,500 failures (linear per request) → CPU amplification under key rotation.
- Fix: honour XFF only when `req.socket.remoteAddress` is a configured proxy (e.g. `TRUST_PROXY=127.0.0.1,10.0.0.0/8` → `net.BlockList`) and/or document `HOST=127.0.0.1` behind a local proxy; key IPv6 by /64; add a global failure budget (e.g. >30 failures / 10 min across all keys → 429 or 2–5 s delay for everyone); prune at most once per minute; raise the production password minimum (`config.mjs:66`, 10 → 14+).

### M2. Third-party scripts on the public page share the admin origin → can drive `/api/*` with the admin's cookie
- Where: architecture; `server/app-server.mjs:15-18` (public CSP intentionally leaves scripts open for GTM), `:42-45`; cookie `Path=/` (`auth-session.mjs:56-61`); topbar "Xem trang" opens `/` while logged in.
- Scenario: any GTM tag (pixel, chat widget, A/B tool) — compromised supply chain, or added by someone with GTM but not CMS access — runs on `/`. While the marketer has a session, `fetch('/api/content/publish', { method: 'POST', headers: { 'x-cms-request': '1', 'content-type': 'application/json' }, body })` succeeds: same origin, SameSite irrelevant, header settable, `/admin` CSP does not apply to `/`, Referer checks are bypassable (`fetch` `referrer` option). Impact: deface/publish, delete media, use the URL importer.
- Fix: separate origins — CMS on `cms.<domain>` (host-only `__Host-` cookie when Secure), public page on the main domain via the static export (`npm run cms:export`) or a second host without `/api`. If one origin must stay: keep GTM off it, or require re-auth for publish/delete and shorten the TTL.

### M3. `color-mix()` without fallback → promo section unreadable on older browsers
- Where: `public/assets/landing.css:103` (`.sec-promo` background gradient built with `color-mix`, text `#fff`), `:104` (h2 `#ffe5b6`), `:43` (small `#ffdaa0`); also `:4` (`--c-hover`, `--c-sand`), `:52`.
- Scenario: Safari/iOS < 16.2, Chrome < 111, Firefox < 113 drop the whole `background` declaration at parse time → light text on the page background `#fffbf5` → offer/CTA block nearly invisible. Other uses degrade gracefully.
- Fix: compute tints server-side in `buildThemeCss` (`landing-page-renderer.mjs:40-47`; inputs are validated hex) and emit `--c-hover`, `--c-sand`, `--c-promo-dark`; or parse-time fallbacks: `.sec-promo{background:var(--c-primary);background:linear-gradient(…)}` + `@supports not (color:color-mix(in srgb,red,red)){:root{--c-hover:…;--c-sand:…}}`.

## Low
- **L1 NAT64 prefix not blocked** — `server/public-url-downloader.mjs:19` lists `64:ff9b:1::/48` but not the well-known `64:ff9b::/96` (nor deprecated `fec0::/10`). Confirmed: `isNonPublicAddress('64:ff9b::a00:5')` → false. Exploitable only on IPv6-only hosts with DNS64/NAT64 translating to internal IPv4 (e.g. AWS NAT gateway in IPv6-only subnets) — Medium there. Fix: add both ranges, or decode the IPv4 embedded in `64:ff9b::/96` and check it against `IPV4_RANGES`.
- **L2 Logout revocation lost on restart** — `auth-session.mjs:11`, `:99-105` (in-memory Map). With a fixed SESSION_SECRET a logged-out cookie works again after a deploy until expiry (≤12 h). Fix: persist `notBefore` in DATA_DIR (`auth-state.json`) and reject tokens with `expiresAt − sessionTtlMs < notBefore` (issue time derivable, TTL constant) — also gives "sign out everywhere".
- **L3 JSON `null` body → 500 + stack per request** — `http-helpers.mjs:68` returns `null`; destructured at `auth-session.mjs:76`, `api-routes.mjs:33-34`, `:40-41`, `:60-61`. Confirmed (login 500, PUT draft 500). Fix: reject non-plain-object bodies with 400 in `readJsonBody`.
- **L4 Inherited key in `EXT_BY_MIME`** — `server/media-store.mjs:38`. Confirmed: upload with `Content-Type: constructor` → 201, file `upload-4ddc81function Object() { [native code] }` written, hidden from the library, `DELETE` → 400 → orphan files up to 80 MB each. Fix: `pickOwn(EXT_BY_MIME, mime)` (and `KIND_BY_EXT`).
- **L5 `/assets/` + `/shared/` serve all of `public/`** — `server/app-server.mjs:58-60`. Confirmed: `/assets/..%2fadmin%2fpreview.html` → 200 without the admin CSP (its module script then 404s, so harmless today); legacy `public/site.js|css` reachable the same way. Fix: base dirs `path.join(publicDir, 'assets')` / `'shared'` with the prefix stripped.
- **L6 In-progress uploads publicly readable** — `media-store.mjs:68` writes `<final>.part` inside `uploads/`; `/uploads/<name>.part` → 200 (confirmed first pass; code unchanged). Fix: parts in a sibling `DATA_DIR/uploads-tmp/` (same FS → atomic rename) or 404 `*.part` in the route.
- **L7 Section id `landing-data` disables all public interactions** — `landing-content-rules.mjs:30` reserves only `top`; `<section id="landing-data">` precedes `<script id="landing-data">` (`landing-page-renderer.mjs:168`), so `getElementById` (`public/assets/landing-interactions.mjs:178`) returns the section → JSON.parse fails → menu, dialogs, filters, video dead (by reading). Fix: give the script a non-slug id (e.g. `cms:landing-data`) or reserve the id in rules + rename dialog.
- **L8 SIGTERM drops active requests** — `server.mjs:36` `closeAllConnections()` closes active sockets (comment says idle) and `process.exit(0)` runs in the close callback → a publish can stop between the draft and published writes (`content-store.mjs:99-101`). Fix: `closeIdleConnections()`; export `drainWrites()` (current `writeQueue`) and await it before exit.
- **L9 Export silently falls back to the seed on any error** — `scripts/export-static-site.mjs:30-37`: a corrupt `content-published.json` exports the demo content with "no published version yet". Fix: fall back only on `ENOENT`, rethrow otherwise.
- **L10 Preview full re-render per keystroke on a hidden section** — `public/admin/preview-runtime.mjs:77` marks it changed, `:64` finds no element → `fullRender`. Fix: drop ids of disabled sections from `changed`.
- **L11 Stale published cache race at first request** — `content-store.mjs:75-78`: a read started before a publish can overwrite the newer `publishedCache` → `/` stale until the next publish. Fix: cache the promise (`publishedCache ??= readJson(…).then((d) => d.content)`); publish sets `Promise.resolve(content)`.
- **L12 Runtime / scripts** — `package.json:7` engines `>=18.17`: Node 18 is EOL since 2025-04-30 → recommend `>=20` (22 LTS). `package.json:10` `npm start` runs the legacy `server.js` → PaaS defaults (Render/Railway/Heroku) would deploy the wrong app.
- **L13 Large uploads cut at 5 min** — Node default `server.requestTimeout` 300 s → 80 MB needs ≥ ~2.2 Mbit/s uplink, else "Mất kết nối khi đang tải lên". Fix: raise `requestTimeout` (e.g. 15 min) in `createAppServer`.
- **L14 Publish failing with 401 is silent** — `admin-topbar.mjs:71` suppresses the toast; after re-login nothing says the page was not published. Fix: toast for 401 ("Chưa xuất bản – đăng nhập lại rồi bấm Xuất bản").

## Nit
- N1 Dead code: `debounce` (`public/admin/admin-dom-helpers.mjs:46-51`) unused.
- N2 Upload name collision overwrites: 24-bit suffix (`media-store.mjs:41`) + `rename` (`:71`) silently replaces an existing file; use ≥6 random bytes or fail on exists.
- N3 Import still accepts empty / `application/octet-stream` types (`media-store.mjs:114`) — public hosts only now; optional magic-byte sniff.
- N4 Downloader reveals whether a hostname resolves to a private address (400 vs 502) → internal DNS enumeration by an admin; negligible.
- N5 `.env` loader ignores `export KEY=…` and keeps inline `# comment` in values (`server/config.mjs:13-23`) — document.
- N6 `slugifyFileBase` regex contains raw combining characters (`media-store.mjs:28`) → write `\u0300-\u036f`.
- N7 `writeJsonAtomic` has no fsync (`content-store.mjs:30-34`) → power loss may leave an empty/old file on some filesystems.
- N8 Undo/redo does not remap list open-state (`admin-form-list-field.mjs:12-26`) → cosmetic.
- N9 `.env.example` lacks `COOKIE_SECURE` and the TRUST_PROXY single-hop / firewall caveat (M1).

## Resolved during review (verified on current code)
| # | Was | Evidence before | Now |
|---|-----|-----------------|-----|
| R1 | Critical — fd/memory leak on aborted static downloads (unauthenticated DoS; normal video seeking too) | 80 aborted requests → 80 fds held for minutes | `http-helpers.mjs:130` `pipeline()` → 40 aborted → 0 fds |
| R2 | High — SSRF in URL import | loopback-only content stored + publicly served via `[::ffff:127.0.0.1]`, `[0:0:0:0:0:ffff:7f00:1]`, 302 → 127.0.0.1/localhost, response without Content-Type; status/port oracle | new `public-url-downloader.mjs`: all → 400; redirect hops re-validated (`[::1]`, `localhost`, mapped → 400; `file:` → 400; loop → 502; gzip → 502); check at connect time (no DNS-rebinding gap); `api-routes.mjs:61` passes only `body.url` (test hook unreachable) |
| R3 | High — export output guard | old code, scratch copy: `export -- .env` replaced `.env` by a folder (every entry point then crashed EISDIR); `export -- Data` wiped `data/` on case-insensitive APFS | `export-static-site.mjs:16-28`: dot-names refused; existing target replaced only if it carries the marker (case variants hit the marker check). Read only — not executed per instruction |
| R4 | Known gap — logout did not revoke | old cookie still `authenticated:true` | `authenticated:false`; HMAC key includes the password. Caveat L2 |
| R5 | High — limiter race + leftmost XFF | 60 parallel guesses all evaluated, counter collapsed to 1; leftmost rotation unlimited | 5×401 + 55×429; leftmost forgery limited. Remaining M1 |
| R6 | Known gap — inherited keys in renderer | rendered "function Object() { [native code] }" | `pickOwn` (`renderer:46,50`, `catalog:50`). Remaining L4 |
| R7 | Known gap — no CSP | — | admin strict + public minimal (`app-server.mjs:15-18`); admin compatible (no inline scripts; inline `<style>` allowed; same-origin preview iframe). Remaining M2 |
| R8 | Low — `/admin/#constructor` or malformed `%` crashed admin boot | — | `admin-app.mjs:52-56` |
| R9 | Medium — media delete ignored the live page | — | `live` flag (`api-routes.mjs:17-22`) + fresh list before delete (`admin-media-library.mjs:108-129`) |
| R10 | — | `restoreRevision` threw synchronously | async (`content-store.mjs:132`) |
| R11 | — | 413 only after streaming the body | Content-Length pre-check (`http-helpers.mjs:57-59`) |
| R12 | Nit — `landing-interactions.mjs` 236 lines | — | split → 185 + 33 + 31 |

## Verified safe (no need to recheck)
- XSS: every interpolation in `public/shared/*.mjs` and `landing-dialog-templates.mjs` goes through `esc` / `escMultiline` / `linkAttrs` / `safeUrl` / `telHref` / `safeColor`; `jsonForScript` escapes `<` + U+2028/9; GTM id regex-gated before entering JS; failure comment escaped (no `-->`); theme CSS = validated hex + mapped font stacks. Admin `h()` uses textContent/setAttribute and binds `on*` only for functions (keys are code literals); only innerHTML sinks: static icons, renderer output in the preview, escaped dialog templates. Toast/confirm/prompt text via textContent.
- `safeUrl`: strips C0 + space before scheme detection (superset of browser stripping), allowlist http/https/mailto/tel; entity-encoded schemes neutralised by `esc`.
- postMessage: both directions use targetOrigin `location.origin` and check `event.origin` + `event.source` (`preview-runtime.mjs:161-162`, `admin-preview-frame.mjs:105-106`).
- Path traversal: `resolveInside` (decode, NUL reject, posix-normalise clamps `..`, base + sep prefix); revision ids regex-gated; delete = SAFE_NAME + extension allowlist; upload names slugified + random suffix + allowlisted extension.
- Uploads: SVG/HTML refused; served with extension MIME + `nosniff` → an HTML/SVG payload named `.png` cannot execute.
- CSRF: non-GET needs `x-cms-request: 1` (cross-site needs preflight; OPTIONS → 405 without CORS) + SameSite=Strict; auth checked before an upload body is streamed.
- Session token: HMAC-SHA256 over the expiry, timingSafeEqual (length-checked); password compared via SHA-256 digests + timingSafeEqual; cookie HttpOnly / SameSite=Strict / Secure in production.
- Errors: 500 → generic message, stack only in the server log.
- Server store: queue never rejects, atomic tmp + rename, `rev` check on draft and publish, revision cap keeps the newest 30.
- Downloader: IPv4-mapped/compatible, `::`, `0.0.0.0`, decimal/hex IPv4 all refused; `agent:false` + `lookup` hook handles `all:true`; `accept-encoding: identity` and compressed bodies refused; 180 s overall timeout; stream destroyed on every error path.
- List/sortable remapping: move/insert/remove index maps match `splice` semantics in all cases; drop-index conversion correct; nested sortables isolated; `over === null` drop path unreachable.
- Preview patching: cross-section dependencies (hidden-anchor nav, `recipesAnchor`, products, contact) are covered by the `global`/`order` signatures → full render; failed patch → full render; listeners re-bound via WeakSet.
- Node 18.17 APIs OK (http `lookup`/`signal`, `AbortSignal.timeout`, `net.BlockList`, `stream.pipeline`, `fs.rm`, optional `closeAllConnections`). Browser: popover guarded before `:popover-open`; `dialog.showModal`, `CSS.escape`, `structuredClone` need Safari ≥ 15.4 (admin only).

## Positive observations
- One renderer for SSR, export and preview → preview fidelity and a single escaping surface.
- Small kebab-case modules, all < 200 lines; Vietnamese user-facing errors, English code comments.
- Optimistic locking + atomic writes + revision history + undo: good data-safety design.
- First-pass findings were fixed quickly and the fixes hold under attack.

## Recommended actions (priority)
1. H1: coerce lists in `buildClientData` + render-before-publish gate.
2. H2: serialise store mutations; one save after re-login.
3. M1: trust XFF only from known proxy addresses / bind 127.0.0.1; IPv6 /64 keys; global budget.
4. M3: compute colour tints server-side (cheap, public-facing).
5. M2: decide the origin split before go-live (affects DNS/deploy).
6. L1, L3, L4, L5, L7 (one-liners), then the rest.

## Metrics
- Type coverage: n/a (plain JS, JSDoc on key APIs)
- Tests: coordinator reports 245/245 pass (excluding `tests/scripts-export-static-site.test.mjs`, not run); not re-run by reviewer
- Lint: no linter configured; server boots from current code (no syntax errors)
- Files > 200 lines: none (max `admin-app.mjs` 199)

## Unresolved questions
1. Deployment: reverse proxy/CDN hops? Node port firewalled? IPv6 reachable? (M1)
2. Will GTM run on the same origin as `/admin`; is a `cms.` subdomain acceptable? (M2)
3. Host IPv6-only with NAT64? (L1)
4. Is `npm start` → legacy `server.js` intended? (L12)
5. Does the target static host serve `.mjs` with a JavaScript MIME type (module scripts are strict)? (static export)
6. Oldest browsers to support on the public page (iOS < 16.2)? (M3)
7. Single instance guaranteed? Write queue, limiter, revocation and the random SESSION_SECRET fallback all assume one process.
8. BlockList handling of IPv4-mapped addresses verified on Node 24.14 only (no Node 18 installed) — run `tests/server-public-url-downloader.test.mjs` once on the production Node version.

**Status:** DONE_WITH_CONCERNS
**Summary:** Coordinator fixes verified effective (SSRF, fd leak, limiter race, logout, export guard, CSP, inherited keys). Open: 2 High (public page 500 after a malformed publish; admin autosave self-conflict), 3 Medium (XFF trust on direct exposure, same-origin third-party scripts, color-mix fallback), 14 Low, 9 Nit.
**Concerns/Blockers:** H1 and H2 should be fixed before go-live; M2 needs a deployment decision (separate CMS origin); Node 18 behaviour not tested locally.
