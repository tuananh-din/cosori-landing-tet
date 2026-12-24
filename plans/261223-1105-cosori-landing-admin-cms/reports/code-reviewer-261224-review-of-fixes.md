# Independent review of the fixes, 2026-12-24

State reviewed: project files as of 10:22. Everything below was run on my own copy (no `.env`, test password, ports 3960-3969) unless it says "by reading".
Existing tests without the export test: 311 pass, 0 fail.

**Result:** no open High finding. Five problems were fixed while I was reviewing, and I rechecked each one. Eight remain: three Medium, five Low.

## Fixed during the review, rechecked on the current code

| Problem | File | Recheck |
|---|---|---|
| Forged address: a client that resets the connection right after sending had its `X-Forwarded-For` believed; 5 requests locked out the owner | `server/login-attempt-limiter.mjs` | Owner logs in afterwards: 200. Old code, same probe: 429. (Test copy with one line changed so that 127.0.0.1 counts as a stranger, not as the proxy) |
| Strangers use up the shared budget and keep the owner out | `server/login-attempt-limiter.mjs`, `server/auth-session.mjs` | A browser that logged in before gets in: from a new address, after a restart, and in real Chrome |
| Device cookies collected with an old password survived a password change (first cookie version) | `server/auth-session.mjs:18` | 300 collected cookies, then a new password: 5 of 1,500 guesses checked. First version: all 1,500, in 0.16 s |
| `null` in the recipe groups: editors crash, `/admin/#section/cong-thuc` does not open | `public/admin/admin-form-fields.mjs` | Draft and publish accept it, the editor opens |
| `site.contact: []`: typed phone number shown as published, server stores `[]` | `public/admin/admin-object-paths.mjs` | Number is stored, on the public page, and still there after a reload |

`setAt` now replaces a container of the wrong kind. I edited each of the 304 values of the seed content once; nothing else changed.

## The device cookie

- **Forged?** No. A changed id, a cut or missing signature and a session token in its place are all treated as a stranger. It does not open a session (401).
- **Faster guessing?** No. One cookie gives 5 wrong passwords per 10 minutes, also with 60 parallel requests. Six altered spellings of the same cookie give no extra attempt.
- **Lock the owner out?** Not from another web page: 403 without the custom header. Somebody who steals the cookie can use up its 5 attempts; that browser then waits 10 minutes.
- **What remains** (the deployment guide now says so): a browser that never logged in is refused while strangers send 50 guesses per 10 minutes. Without a fixed `SESSION_SECRET`, every restart also forgets the known browsers.

## Open, Medium

**1. A publish that fails can go live later.** `server/content-store.mjs:106-109`
The published file is written before the revision, and the page in memory is updated last. If the revision write fails, the owner is told the publish failed, but the new version is already on disk.
Reproduced by removing the `revisions/` folder (a full disk is the likely real cause, not tried): publish answers 500, the page keeps the old title, the next autosave gets a false 409 "changed elsewhere", and after a restart the page shows the version that "failed".
Fix, tried: call `saveRevision` before the two writes. Then the disk stays unchanged, the next autosave works and a restart shows the old version.

**2. Proxy rules for `/admin/` and `/api/` can be walked around.** `server/app-server.mjs:77`
`new URL(req.url, 'http://localhost')` reads `//x/admin/` as host `x`, path `/admin/`. `GET //x/admin/`, `///x/admin/` and `/\x/admin/` return the admin page. `POST //x/api/login` reaches the login and uses up the same budget.
The guide recommends an IP limit on these two paths, also as the way out for a locked-out new browser. A proxy that compares the path and forwards the original address lets these requests through. That proxy part comes from nginx's documentation; I had no nginx to run. The password is still needed.
Fix, tried: ``new URL(`http://localhost${req.url}`)``. All these forms then return 404.

**3. The export can replace a good export with an empty page.** `scripts/export-static-site.mjs:32-35`, then `:75`
A file that is valid JSON but has the wrong shape passes: `{}`, `content: null`, no `sections`, `sections` as an object, or an admin backup file copied over `content-published.json`. The renderer turns each into a page with 0 sections (run), and by reading the old folder is then deleted.
Truncated and empty files do stop the export before anything is deleted (by reading).
Fix, not run: call `validateContent(content)` from `server/content-validator.mjs` right after reading. Its check refuses all five shapes.

## Open, Low

**4. Changing only the password is not enough when somebody has seen `.env`.** `server/auth-session.mjs:42-47`, `docs/deployment-guide.md:112,114`
With `SESSION_SECRET` known, passwords can be tested through forged session cookies, which no limit counts: 2,000 tries in 0.22 s, the right one found. Older than these fixes.
Fix: the guide should say to change both values when such a person leaves. It now reads as if either one is enough.

**5. A 200 reply that is not JSON counts as saved.** `public/admin/admin-api-client.mjs:28`
If something in between answers a save with an HTML page and status 200, the admin shows "saved" and nothing is stored.
Fix, tried: throw when a successful reply cannot be parsed. The status then becomes an error and the text stays marked as unsaved.

**6. A lost publish reply gives the wrong message.** `public/admin/admin-content-store.mjs:129-137`
The toast says "Chưa xuất bản được" although the page is live, and the next edit opens a false "edited elsewhere" dialog. "Giữ bản của tôi" recovers and nothing is lost.
Fix, not tried: read the state again after a network error, before telling the user.

**7. Static export: the share image points to the wrong folder.** `public/shared/landing-page-renderer.mjs:110`
With the address `https://cosori.com.vn/tet-nhe-viec-bep` (the form the admin's own placeholder shows), `og:image` becomes `https://cosori.com.vn/uploads/…` instead of `…/tet-nhe-viec-bep/uploads/…`. Facebook and Zalo would show no picture if the export sits in that folder. A trailing slash avoids it. The Node server is not affected.
Fix, tried with the renderer: resolve against `base.replace(/\/?$/, '/')`.

**8. Unfinished uploads stay on disk after a shutdown.** `server/media-store.mjs:73`
Stopping the server during a slow upload leaves a `.part` file for good. It is not public (404) and only costs space.
Fix, not tried: delete `*.part` at start-up.

Fixes 1, 2 and 5 together, and fix 7 on its own, keep all 311 tests green in my copy.

## Checked and found sound

- **A, login:** parallel guesses are counted (60 at once: 5 checked). Private, IPv4-mapped and NAT64 addresses are classified correctly. Forged first entries of `X-Forwarded-For` are ignored. Counters expire, so memory stays bounded.
- **B, order of calls:** 4,500 random sessions of the real store with failures: no overlap, no deadlock, never "saved" while the server had something else. In Chrome: conflict dialog closed with Esc, expired session and server down all keep the text and save it later.
- **C, export:** a folder without the marker file is refused before any deletion (by reading). All 23 imports in the 14 script files resolve after renaming. The CSS needs no other files.
- **D, malformed content:** 41,416 accepted mutated contents: the public page and its dialogs never failed or showed `[object Object]`. 23 attack texts in every field ran no script. Admin forms: 955 accepted malformed contents on the newest code, no failure. The section heading that now follows the title field works and does not inject HTML.
- **E, serving and shutdown:** no path traversal. 20 internal-address variants and 5 redirects to internal targets are refused. Interrupted uploads and imports leave nothing public. SIGTERM during saves: 40 of 40 confirmed saves on disk.

## Not checked

- The export script and its test were not run, because the user has not approved it. Area C rests on reading, its pure functions and the renderer.
- No real proxy, no HTTPS (so no `Secure` cookie), no full disk, no Linux, no browser other than Chrome.
- The attack texts, the 4,500 sessions and most of the 11,600 form-button clicks ran before the 10:03 edits. 5 of the 707 button cases were never run.

## Unresolved questions

1. Is it acceptable that a new browser can be kept waiting while somebody keeps guessing? If not, the IP limit at the proxy is the answer, and it needs finding 2 fixed first.
2. Will the live site use proxy rules on `/admin/` and `/api/`? That decides how urgent finding 2 is.
3. Will the user approve one run of the export? Until then its delete-and-replace step is unproven.
