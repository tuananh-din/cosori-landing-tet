# Tester report: admin CMS test suite (2026-12-23)

## Run
- Command: `node --test tests/<9 files>` (export test file NOT run, see Blocked)
- Result: 229 tests, 220 pass, 9 fail. All 9 fails are documented `BUG:` cases (real implementation bugs). Zero unexpected failures.
- Runtime: ~3.0s (limit ~60s). Deterministic on repeated runs of the in-process parts.
- Temp dirs: every file uses `fs.mkdtemp` under os.tmpdir() and removes it in `after`. Real `data/` untouched. `.env` never read.
- No outbound network. Only loopback calls to in-process servers. Media SSRF cases use mocked `fetch` or a loopback target served by the test.

## Blocked
- `tests/scripts-export-static-site.test.mjs` (7 tests) written but NOT executed. Auto mode denied the Bash run because the export test spawns a child that does `rm -rf` on an output folder inside the project. Needs user approval to run. Until then `npm test` will run it and it has not been validated.
- Guard finding (no change made): the export script refuses any output outside the project root, so `os.tmpdir()` cannot be used. Test uses an in-project throwaway folder (`dist-export-test-<hex>`) instead.

## Coverage (by file)
| File | Tests | Scope |
|---|---|---|
| shared-html-escape-and-url-sanitizer | sanitizer | esc, safeUrl (javascript/vbscript/data/tab/newline/NUL tricks), linkAttrs, mediaSrc, telHref, safeColor, isSlug, jsonForScript (</script>, U+2028/9, round-trip) |
| shared-landing-page-renderer | renderer | seed render, data-cms-section, data-edit gating, hidden sections, nav drop, GTM valid/invalid, robots, canonical/og, injection (title, lang, alt, javascript: hero/CTA), JSON island, theme fallback, section failure isolation |
| server-content-validator | validator | seed passes; dup ids, `top`, bad slugs, unknown type, 2nd hero, non-bool enabled, missing data, products; 422 |
| server-http-helpers | helpers | parseRange (open/suffix/clamp/invalid), resolveInside traversal, readJsonBody 415/400/413 (byte count), response headers |
| server-content-store | store | seed/ idempotent, saveDraft rev/409/422, serialized concurrent saves, publish, stale publish, revisions order, restore 400/404, discard, revision cap, no .tmp leftovers |
| server-media-store | media | slug/buildFileName (diacritics, `.PNG`, `.jpeg`, MIME fallback, SVG/HTML 415), saveUpload (type, declared + streamed size limit, .part cleanup), list filter, delete traversal, importFromUrl scheme/private hosts/type/502 |
| api-integration | API | login 401/403/429, cookie flags, tampered/expired token, 401 protected routes, GET/PUT draft, CSRF 403, 415, 409 currentRev, 422, publish -> GET /, restore/discard, media upload/415/list/serve/delete, static roots + traversal 404, security headers, Range 206/416, ETag 304, 405, logout |
| admin-logic-modules | admin pure | object paths, slugify/uniqueSlug/formatBytes, product usage helpers, externalMediaUrls, publishWarnings (theme hex not flagged, broken/hidden anchors, alt, media), editTargetForPath |
| admin-content-store | admin store | real server via adapter with ApiError: undo coalescing, mutate step, redo, no-op set, save rev/dirty, edit during in-flight save, conflict + forceOverwrite, publish refused in conflict, publish state, discard/restore/reload, real 2.7s autosave |

## Bugs found
| # | Sev | File:line | Repro | Expected | Actual |
|---|---|---|---|---|---|
| 1 | High | server/media-store.mjs:24 (guard), :103 | `importFromUrl('http://[::ffff:127.0.0.1]:PORT/x.png')` | 400 private host | Fetched loopback, stored as `/uploads/x-*.png`. Same bypass for `[::ffff:169.254.169.254]` (cloud metadata) is expected by regex analysis, not tested. Test: api/media "BUG: rejects IPv4-mapped…" |
| 2 | Medium | server/auth-session.mjs:35-39, :90-93 | Login, copy cookie, `POST /api/logout`, reuse cookie on `GET /api/content` | 401 after logout | 200. Stateless HMAC token has no revocation; valid up to 12h |
| 3 | Medium | public/admin/admin-object-paths.mjs:17-27 | `setAt(obj, '__proto__.polluted', 'yes')` | Object.prototype unchanged | `({}).polluted === 'yes'` process-wide. Paths are schema-derived, so exploitability is low |
| 4 | Low | public/shared/landing-sections-catalog.mjs:50 | promo gift `icon: "constructor"` | no icon | Public HTML prints `function Object() { [native code] }` |
| 5 | Low | public/shared/landing-page-renderer.mjs:46 | theme `headingFont: "constructor"` | default stack | `--f-heading:function Object()…` in CSS. Same for `bodyFont` |
| 6 | Low | public/shared/landing-page-renderer.mjs:159 | `site.favicon = "javascript:alert(1)"` | no `<link rel=icon>` | `<link rel="icon" href="">` (raw value checked, sanitized value emitted) |
| 7 | Low | server/content-validator.mjs:22, :31 | section or product with no `id` (or `null`) | 422 | Accepted: `String(undefined)`/`"null"` pass the slug regex |
| 8 | Low | public/admin/admin-publish-checklist.mjs:24-29 | hero button `href:"#video"` with video hidden, nav also has `#video` (seed) | warning | No warning. Nav exemption is href-based, not per-link. Button renders as dead link |

Not tested (no network to confirm, regex reading only): `PRIVATE_HOST` in media-store.mjs:24 is prefix-based, so public hosts like `127.example.com` or `10.example.org` would be refused. Over-block, low.

## Coverage gaps
- Export script: unexecuted (see Blocked). Output correctness unverified.
- DOM-only admin code not covered (no jsdom; Node-only policy): `admin-dom-helpers` (h, modal, toast, prompts), `admin-preview-frame` (`createPreviewFrame`), `admin-api-client` (`request`, `uploadMedia` XHR), `admin-media-picker`, panels, `admin-app`. Needs a browser smoke test (phase-04 checklist item, not done).
- `admin-schema-*` field definitions only exercised indirectly (site/products usage helpers).
- `admin-media-localize.localizeExternalMedia` (confirm dialog + importMedia loop) not tested; only `externalMediaUrls`.
- `sendHtml`/`errorPage` HTML error pages checked only for 404.
- Login rate limit: window reset (10 min) not tested (would need clock control).
- Upload size path: streamed 80MB test runs a real 81MB stream through the store (~fast in practice, kept).
- Node 18 compatibility: code uses `structuredClone`, global `fetch`/`Response`, `mock.method`, `Array.prototype.at` (all available on 18.17+). Not run on Node 18 (only v24 installed).

## Test-writing notes
- Tests that hit the server share a module-global login rate limiter per IP; the rate-limit case is last in api-integration.
- admin-content-store: afterEach flushes autosave and resets the shared draft to published, so tests stay independent.
- Two suites (`restoreRevision`) throw synchronously for malformed ids; test wraps them in async closures. Not a bug (HTTP route is async).

## Unresolved questions
1. Approve running the export test (`node --test tests/scripts-export-static-site.test.mjs`) and the full `npm test`? It creates and deletes `dist-export-test-*` at project root.
2. Should `PRIVATE_HOST` be made IP-parsed (fix bug 1) and should logout get server-side revocation (bug 2), or accept the 12h window?
3. Should `BUG:`-titled tests be renamed to plain behaviour once fixed (the coordinator asked for this)?

**Status:** DONE_WITH_CONCERNS
**Summary:** 10 suites written (229 tests). 220 pass. 9 fail on documented real bugs (1 High SSRF, 1 Medium logout, 1 Medium prototype pollution, 6 Low). Export test written but not run (auto mode blocked it).
**Concerns/Blockers:** Export test unexecuted, so `npm test` is not green-verified end to end. Admin DOM code and browser smoke are not covered.
