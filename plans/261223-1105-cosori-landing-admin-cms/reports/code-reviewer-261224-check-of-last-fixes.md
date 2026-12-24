# Check of the last fixes, 2026-12-24

State checked: project files as of 11:18, including the 10:41 changes to the API client and the top bar. Finding 4 (docs) skipped as asked.
Tests without the export test: 328 pass, 0 fail. All seven code fixes do what they should. Four findings: one Medium, three Low.

## Findings (all reproduced)

**1. Medium: text typed after confirming a publish can go live.** `public/admin/admin-content-store.mjs:124`, `public/admin/admin-draft-sender.mjs:24`
Publishing sends the text as it is when the request starts, not as it was when the owner confirmed.
- New with the sender: a publish reply is lost, the owner confirms "Giảm 500K cho 100 khách" again and types on while the repeat runs. The page shows "Giảm 5", the message says "Đã xuất bản!", and the page stays that way until the next publish. The old code stopped with a conflict.
- Older: the same happens when an autosave is still running at the click (2.5 s delay in my test).
- Fix, tried: in `publish()` keep `{ content: structuredClone(state.content), at: changeCount }` and send that. Clear it in `applyServerState`. My first version did not, and then a restore that was still running got overwritten.

**2. Low, older than these fixes: a lost reply to restore or discard can lose the draft.** `public/admin/admin-content-store.mjs:184-185`
The server has replaced the draft, but the admin says "Không khôi phục được" and still shows "Đã lưu nháp". Leaving the page gives no warning, and after a reload the text is gone. Run in Chrome for restore; discard has the same code. If the owner types on first, the conflict dialog appears and nothing is lost.
- Fix, tried: on an error without a status set `dirty = true` and schedule a save. Leaving then warns, and 10 s later the dialog offers "Giữ bản của tôi".

**3. Low, new: the history can label a failed publish as "Đang hiển thị".** `public/admin/admin-panel-history.mjs:49`, `server/content-store.mjs:124-128`
The history file is put in place first and the panel labels the newest entry. I write-protected `content-published.json` and published: the message says it failed, the page keeps the old version, but the failed one is labelled as shown. A kill between the renames leaves the same files.
- Fix, tried: `listRevisions` compares each entry with `publishedAt` of the published file, and the panel uses that.

**4. Low, new: request lines with the full address are refused.** `server/app-server.mjs:47-49`
`GET http://domain/ HTTP/1.1` was answered with the page and now gets 400 (11 of 11 variants, also `/healthz` and HEAD). The HTTP standard says servers must accept this form. Browsers do not send it to websites, but a health check or proxy set up that way would report the site as down.
- Fix, tried: `const target = raw.replace(/^https?:\/\/[^/?#]+/i, '') || '/'`, then use `target` in both lines. The odd paths below still find no way in.

The four fixes together keep all 328 tests green in my copy. Fix 1 and 2 also passed 4,500 simulated sessions.

## Your three questions

- **Failures while writing:** no wrong live page and no lost text. I made every file operation of publish, save, discard and restore fail, stop halfway or kill the process (81 cases), then restarted. What the owner was told always matched the page. The old code failed 4 of these cases. Only the label in finding 3 is left.
- **Addresses:** apart from finding 4, nothing a browser sends is refused. Vietnamese (encoded or raw), `|`, quotes and `%zz` in 17 query strings, HTTP/1.0 and HEAD answer as before. `/#x` and `/.` now give 400; browsers never send those. Of 40,012 odd paths none reached the admin or API past a path rule; the old code let 14 of the first 6,000 through.
- **Draft sender:** it does not overwrite edits the owner has not seen, and it repeats a request at most once. 6,000 simulated sessions with a colleague, lost and late replies and 502s broke no rule; three senders I broke on purpose were all caught. In Chrome, a colleague's edit still opens the dialog and "Giữ bản của tôi" works. The exceptions are findings 1 and 2.

## Also checked

- Export content: 15 damaged variants all stop with a clear message; valid and missing files work.
- A proxy's 502 page gives one message, and the draft saves by itself once the proxy is back.
- Share image: right folder with and without a slash at the end. 17,891 malformed contents render without a problem.
- Start-up deletes old `.part` files only; new ones and other files stay.

## Not checked

The export script (not run), a power cut that loses data the disk had not written yet, Linux, HTTPS, browsers other than Chrome.

**Status:** DONE_WITH_CONCERNS
All seven code fixes work. Finding 1 should be fixed before going live; the other three are rare and small.
