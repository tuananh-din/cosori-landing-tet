# Review of the main-version switch, 2026-12-24

State: project files as of 14:28; Part A line numbers refer to that version, which is now being rewritten. Everything ran on my own copy (no `.env`). "Chrome" = headless Chrome with the real admin page and server code.

**Answer:** text can be lost silently (1), the wrong text can go live (2). On this Mac the server starts; the launcher can fail to open the page (7). This describes the 14:28 version; for the current one see "Re-check of the rewrite".
Part A: 1 High, 2 Medium, 3 Low. Part B: 3 Low.

## Part A: saving and publishing

**1. High, reproduced (Chrome): "Khôi phục" and "Bỏ thay đổi" delete a draft saved elsewhere, without asking**
- Steps: open the admin in tab one and leave it. In tab two (or on a phone) write text, wait for "Đã lưu nháp". In tab one: Lịch sử → Khôi phục → "Đưa vào bản nháp".
- Happens: success message, no question. The other text is in no file any more, and "Hoàn tác" in tab one only knows its own text. Tab two still shows "Đã lưu nháp" and closes without a warning. Same for discard, and also after tab one was told about a conflict (both run in Node with the real store and server).
- Should: 409 and the conflict dialog, as for saving and publishing.
- Cause: no revision is sent (`admin-content-store.mjs:188-189`, `admin-api-client.mjs:75,77`) or checked (`server/content-store.mjs:146-155,169-176`).
- Fix, tried: send `baseRev` with both and compare it in `replaceDraft` on the server; treat a 409 like a save conflict.

**2. Medium, reproduced (Chrome): an unfinished draft goes live when a restore fails**
- Steps: a good page is live, an unfinished draft is saved, the line is slow. Lịch sử → Khôi phục → confirm. Nothing shows that this is still running and "Xuất bản" stays active: click it, then "Vẫn xuất bản". The connection drops after 3 s.
- Happens: "Mất kết nối nên chưa rõ…", then "Đã xuất bản!". The unfinished draft is live. Same for discard (Node).
- Should: nothing is published.
- Cause: when the restore fails, the waiting publish keeps the text from before it (`admin-content-store.mjs:139-149`, `110`, `116`).
- Fix, tried (tests and simulation): a flag in the state from the click until the call ends, which disables "Xuất bản" (`admin-topbar.mjs:120`).

**3. Medium, reproduced (Chrome, one tab): own text is reported as "sửa ở nơi khác"**
- Steps: save, type on, save again a few seconds later. The connection is cut after the server stored the text but before the answer. Behind HTTPS with HTTP/2 a line that just goes silent is enough.
- Happens: Chrome repeats the request by itself, so the page only sees the 409 of the second try (log: PUT 200 cut, PUT 409, GET 200) and opens the conflict dialog. "Tải bản mới nhất" then drops what was typed meanwhile and the whole undo history. With "Xuất bản" the page is live while the dialog reports a conflict.
- Should: go on by itself, as after any lost reply.
- Cause: `admin-draft-sender.mjs:22` remembers the sent text only after a lost reply, so line 25 does not recognise it.
- Fix, tried: `known.add(sent)` before the request. Comparing only with the current text is not enough: if the check itself fails, the next try already has newer text.

**4. Low, reproduced (Chrome): a conflict found by "Xuất bản" counts as "nothing unsaved"**
- Steps: tab one: edit, saved. Tab two: edit, saved. Tab one: Xuất bản → conflict dialog → Esc → Cmd+S.
- Happens: "Đã lưu bản nháp.", although the server has the other tab's draft. Closing tab one gives no warning.
- Should: no success message, and a warning on leaving.
- Fix, tried: `state.dirty = true` before `failed(err)` in `admin-content-store.mjs:132`.

**5. Low, reproduced (Chrome): one request without any answer stops all later saving**
- Steps: over HTTP/1.1 one autosave is accepted but never answered; every new request would work.
- Happens: after 400 s still "Có thay đổi chưa lưu…", no error, no retry, nothing on disk; "Xuất bản" stays at "Đang xuất bản…". Leaving does warn. Unlikely on the same Mac.
- Should: count as a network error and be retried.
- Fix, not tried: `signal: AbortSignal.timeout(30000)` in `request()` (`admin-api-client.mjs:33`), except for `importMedia`, which may take 3 minutes.

**6. Low, by reading: "chưa xuất bản" while the page is live**
- Steps: draft already saved, Xuất bản, reply lost. Nothing is unsaved, so no later save asks the server and the top bar stays wrong until the next edit. The message does say that it is unclear.
- Fix, not tried: also set `state.dirty = true` in the catch of `sendPublish` (line 131) when `mayBeDone(err)`.

**Traps seen while trying fixes**
- "Giữ bản của tôi" must take `conflictRev` at the click. Read later, it can already belong to a version nobody was asked about (simulation).
- Restore and discard also need the "is it my own version" check, or they report a false conflict after a lost save reply.

Apart from this, 16,000 simulated sessions without restore/discard (1-3 devices, lost and late replies, 500/502, expired logins, restarts) showed no unnoticed overwrite, no false "Đã lưu" and nothing that never settles. Finding 3 was not part of that simulation.

## Part B: switching the main version

**7. Low, reproduced: the launcher opens nothing when another program uses the same port**
- Steps: another program listens on the port on all addresses (common for web development servers) or on `::1`. Open `Mo-Admin.command`.
- Happens: macOS allows both, so "Cổng … đang được dùng" does not appear. The window says "đang chạy", no browser opens, and `http://localhost:3000/admin/` shows the other program. The 127.0.0.1 address in the window works.
- Cause: `Mo-Admin.command:9-11` asks "localhost", the server listens on 127.0.0.1.
- Fix, tried: build the address from `config.host` (127.0.0.1 for 0.0.0.0) and add `--noproxy '*'` to curl. This also covers a shell with `http_proxy` or `FORCE_COLOR` set, where nothing opens either. The login is asked once more, because the cookie belongs to "localhost".

**8. Low, reproduced: two double-clicks within a second**
- Happens: the second window says another program uses the port and suggests changing PORT, but it is our own server. Following that advice gives two servers on one data folder.
- Fix, tried: line 16: `node server.mjs || { running && echo "Trang quản trị đã chạy sẵn ở một cửa sổ khác, không cần làm gì thêm."; read -r -p "Nhấn Enter để đóng."; }`

**9. Low, by reasoning: file rights when the folder is copied to a server**
- `public/` is 700, `package.json` and `.gitignore` are 600. Copied with their rights (rsync -a, tar, Docker) and run as another user, the server stops with "Cannot find module …/public/shared/…" or EACCES. I only simulated this by taking the rights away. This Mac and git are not affected.
- Fix: `chmod 755 public && chmod 644 package.json .gitignore`

**Checked, no problem:** `npm start`; launcher in a folder with spaces and accents, second double-click, Ctrl+C, closing the window, a server that cannot start. No reference to moved files. 20 addresses into `ban-admin-cu/`, `.env`, `data/` and the like: 400 or 404. 22 odd spellings of `/admin/`: none gets past a proxy rule. `.gitignore` tested with git. Export guard: only that function, on 20 folder names.
**Not checked:** the export script itself, Node 22, Safari, Firefox, a HOST other than this Mac. The existing 340 tests (without the export test) pass on the 14:28 version and on my trial fixes, with test calls adapted to `baseRev`.

## Re-check of the rewrite

**Answer:** findings 1-9 are fixed and no case got stuck. Three new defects, one of them Medium (10): the wrong text can still go live.
- 1 and 2 fixed (restore in Chrome; discard by the project's own test, which passes on my copy). The older tab gets the conflict dialog and the other tab's text stays on disk. "Lưu nháp" and "Xuất bản" are off while a restore runs; after it failed, the live page and the draft were unchanged.
- 3 fixed (Chrome, HTTP/1.1 and HTTP/2): the repeated request gets 200, no dialog, the typed text stays.
- 4 and 5 fixed (Chrome): Cmd+S opens the dialog and closing the tab warns; after a line without answers the text was saved within 34 s.
- 6 fixed (project test, not run in Chrome), but see 12. 7 and 8 fixed (launcher run). 9 fixed (rights checked in the project folder).

**10. Medium, reproduced (Chrome): "Vẫn xuất bản" puts a text live that the checklist was not about**
- Steps: a second tab saves a half-finished text. In tab one type and click "Xuất bản" within 2.5 s: the checklist opens, then the conflict dialog on top of it. Choose "Tải bản mới nhất", then "Vẫn xuất bản" in the checklist, which is still open.
- Happens: the other tab's half-finished text goes live. If that click comes before the newest draft has loaded (tried with 3 s), the own text just given up goes live instead.
- Fix, tried: `admin-topbar.mjs:74` keep `store.content` from before the checklist; if it is another object afterwards, show a message and stop. `admin-draft-sync.mjs:165` set `state.replacing` while `reload()` runs, and clear it on an error.
- Read only: after Esc in the conflict dialog, "Vẫn xuất bản" does nothing and says nothing (a 409 is silent there, and the dialog opens only when the status changes).

**11. Low, reproduced (Chrome): "Giữ bản của tôi" during a slow "Tải bản mới nhất".** Steps: in a conflict choose "Tải bản mới nhất" (3 s delay), then "Xử lý" and "Giữ bản của tôi". Happens: "Đã lưu bản của bạn lên máy chủ.", but the own text is in no file and undo is empty. Fix, tried: the flag from 10, and `admin-topbar.mjs:97` `if (conflictOpen || store.state.replacing) return;`

**12. Low, reproduced (Chrome): "Đã xuất bản!" for a publish that never arrived.** Steps: another tab publishes; tab one has no network, types, clicks "Xuất bản"; the network comes back. Happens: "Đã xuất bản!", but the other tab's version is live (the status does say "chưa xuất bản"). Fix, tried: `admin-topbar.mjs:69` call `publishDone()` only if `hasUnpublished` is false too; otherwise say that the live page differs from the screen.

## Unresolved questions
My notes say the export script needs the user's approval before a run. Has the user approved it? (The two other questions are settled by the rewrite.)
