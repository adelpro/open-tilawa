# Changelog

## repo 1.13.47 — 2026-11-30

Repository release. Web **1.13.46**, admin **1.37.3**, seeder **1.5.7**.

### Fixed

- The reading (riwaya) is part of the reciter page now: the title, the line under the
  name and the description. Two editions by one reciter — Warsh and al-Douri — were the
  same document to a crawler, title, description and body alike; they are two documents
  now. A recording nobody classified keeps the plain sentence rather than asserting
  "غير محدّد".
- The tab title the app sets after hydration is the title the build writes, so a shared
  link and a running tab agree.

## web 1.13.46 — 2026-11-30

### Fixed

- `/reciters/<slug>` carries its reading in the `<title>`, in the line under the `<h1>`
  and in the description. The visible page and the static HTML say the same thing.


## repo 1.13.46 — 2026-11-30

Repository release. Web **1.13.45**, admin **1.37.3**, seeder **1.5.7**.

### Added

- Web serves `/llms.txt`: the roster as a machine-readable map — every reciter with the
  reading (riwaya) beside the name, the surah count, and the source and licence facts.
  Written by the build from the catalogue, so a new release appears in the same build
  that writes its page.

### Fixed

- The prerendered documents carry the top bar's destinations (listen, reciters, about,
  privacy, seed) as plain links. The home was an `<h1>` and one sentence: a dead end for
  any crawler or agent that does not run JavaScript.
- `/extension` shipped `noindex, follow` and stayed out of the sitemap although the route
  table calls it indexable. Both now agree; the sitemap is 24 URLs.

## web 1.13.45 — 2026-11-30

### Added

- `/llms.txt`, with the twelve reciters, their readings and their surah counts, and
  `text/plain; charset=utf-8` from nginx at a five-minute edge TTL.

### Fixed

- Every prerendered page writes the header navigation, so the static HTML and the
  rendered app offer the same four destinations.
- `/extension` is indexable in the build as well as in the route table, and is listed in
  the sitemap.

## repo 1.13.44 — 2026-11-19

Repository release. Web **1.13.43**, admin **1.37.3**, seeder **1.5.7**.

### Changed

- The add-on page links all three store listings, now that Chrome joined Edge and
  Firefox; the seed page lists the three browsers without a "coming soon" chip.
- The companion's 0.2.7 packages ship in `apps/extension/store/`: the options page
  no longer echoes another screen's settings write, and the Firefox mode picker
  names the platform limit.

## web 1.13.43 — 2026-11-19

### Changed

- `/extension` takes the Chrome, Edge and Firefox links from the one store table,
  and the prerendered HTML agrees with the rendered buttons.
- `/seed` names the three browsers and promises nothing that is not live.
- The play notice reaches the Chrome listing's ID, so Follow works on Chrome.

## repo 1.13.43 — 2026-11-18

Repository release. Web **1.13.42**, admin **1.37.3**, seeder **1.5.7**.

### Fixed

- Narrow sheets open at rest, so the first tap reaches the row instead of the
  backdrop; top-bar panels no longer overlap each other.
- The rename button on every device row carries the device name in its
  accessible name.

## web 1.13.42 — 2026-11-18

### Fixed

- Sheets open without the entrance offset and react to backdrop presses only when
  the press began outside the panel; top-bar panels are coordinated so one closes
  before another opens.
- The rename affordance is visible on every device row and its accessible name
  includes the device name.

## repo 1.13.42 — 2026-11-18

Repository release. Web **1.13.41**, admin **1.37.3**, seeder **1.5.7**.

### Added

- Console-managed SFTP backup sources with a dedicated bridge, health checks,
  snapshot browsing, downloads and retention display.
- Snapshot filters and sorting; a real anchored More menu.

### Ops

- Dedicated restricted SFTP key on pharmacyserver; runbook in
  `docs/ops/sftp-backup-account.md`.

## admin 1.39.0 — 2026-12-10

### Added

- The Admin console can create accounts (Add user form posting to the
  operator-only endpoint, roles limited to what the signed-in account may
  create), change any role from a dialog (appointing a super_admin stays
  Owner-only), and transfer ownership to another super_admin — the exit the
  Owner's delete refusal always promised. Role and delete row actions now
  mirror the API: super_admins see them, not only the Owner.

## admin 1.38.0 — 2026-12-10

### Changed

- Public registration is closed. `/api/auth/local/signup` answers 403 and a
  provider sign-in never creates an account (`registration_closed`); the gate
  sits in the shared `UsersService.create`, so both public paths are refused
  before any row exists. Accounts are created by an administrator from
  Admin → Users and are usable immediately. Existing accounts sign in and
  link providers exactly as before. The landing page no longer carries a
  signup button.

## admin 1.37.3 — 2026-11-18

### Changed

- The source row's More control is a real anchored popup: portalled to the page,
  fixed to the button, closes on outside click, Escape, scroll or resize, and focuses
  the first item.

## admin 1.37.2 — 2026-11-18

### Fixed

- Snapshots no longer returns 502 on a slow host: the bridge connect deadline is 90 s
  and the API waits 120 s.
- The source row's More control is now a vertical list instead of an inline cluster.

## admin 1.37.1 — 2026-11-18

### Fixed

- Snapshots on a slow SFTP host no longer return a 500: the bridge connect deadline
  is 30 s, the API waits 45 s, and a bridge failure is reported as 502 with its reason.
- The source row keeps two primary actions (Check, Snapshots); Edit, Credential and
  Remove moved under a More disclosure.

## admin 1.37.0 — 2026-11-18

### Added

- Snapshot tables now filter by file name and age, and sort by newest, oldest,
  largest, smallest or name. Both the local snapshots and every SFTP source use it.
- The Backups screen prints the host job's retention rule from `status.json`.

### Ops

- Runbook for a dedicated SFTP account, with the no-sudo restricted-key fallback
  used on 2026-11-18.

## admin 1.36.0 — 2026-11-18

Console release. All four admin workspaces and the backup bridge carry **1.36.0**.

### Added

- **SFTP backup sources in the console.** Add a destination, save its credential once,
  check it with a real connection, browse its snapshots and download one. The credential
  lives in a dedicated `backup-bridge` service, never in `admin-api`.
- The Status screen now carries the bridge as a required service with a 24-hour timeline.

### Security

- Host allow-list (`SFTP_ALLOWED_HOSTS`) is enforced before any connection.
- Only `tilawa-admin-YYYYMMDDTHHMMSSZ.sqlite` names can be listed or downloaded.
- Credentials are write-only; no API returns one. Only the owner can replace a
  credential or remove a target.

### Fixed

- An unreachable target reports a failed check (502), not a crashed request.

## admin 1.35.0 — 2026-11-18

Console release. All four admin workspaces carry **1.35.0**.

### Added

- A "Today" label above the Usage tiles, so their period is stated on screen.
- Usage table sort order is remembered per browser: reopening the screen restores the last column and direction.
- "Recent alerts" in Settings folds, and the fold survives a reload.
- The Restore confirmation shows row counts for the snapshot against the current catalogue, read from a private copy so WAL snapshots in the read-only backup mount can be inspected.

### Fixed

- The stale-backup notice now fills in the hour threshold instead of printing the raw placeholder.
- The far-copy verification chip reads the verified state the backup job already records; older status files report "Not verified" honestly.
- A late counts reply can no longer label a different snapshot's rows in the Restore dialog.

## extension 0.2.5 — 2026-11-17

Extension release. App version: **extension 0.2.5**. Not deployed by the compose
stack; the store package is uploaded by hand, and the keyed development package is
built with `TILAWAH_DEV_KEY=1 npm run zip`.

### Added

- **A first run that asks two questions.** The empty popup holds the mode
  (manual / follow / mixed), the disk budget and one door to the picker, writing
  the same `settings.v1` the options page edits. The welcome screen stays for the
  options tab.
- **A reciter worth seeding.** The catalogue's `swarm` block drives a capped
  «بحاجة إلى مشاركة» strip of releases nobody announces, minus what this device
  already holds. `unknown` (never sampled, or older than six hours) is never
  rendered as "nobody seeds it".

### Changed

- **Adding a reciter is the decision.** Adding, unticking and removing write the
  roster and start it in the same move; the separate commit button is gone, and
  the disk and count gates run before a row is promised.
- **Pause/Resume is one control**, in the popup and on the Reciters page, both
  written through the background.
- Default disk budget **10 GB → 6 GB**, the smallest round number that fits any
  two-reciter pair under the default follow cap, so the budget and the cap stack
  instead of one evicting the other. A stored 10 GB is kept.

### Fixed

- `state:device` never reached the engine host (`isEngineRequest` accepted only
  `engine:*`), so *pause on battery* and *pause on metered* were rendered checked
  and ignored. Both defaults now act on real readings.
- A fresh install announced the whole roster as new: the first catalogue a device
  fetches is now its baseline.
- The popup's notice count could never fall to zero — it read a key nothing wrote;
  the background writes it now and the picker clears it.
- The options page's start button wrote the stale `paused: true` back to settings,
  so it said Start and stayed stopped while the popup said paused.
- Notification sentences and the batch title now follow the browser's language
  (Arabic added).
- **Tracker (infra):** the announce interval is 45 s. Cloudflare closes an idle
  WebSocket at ~100 s and the tracker drops a peer when its socket closes, so the
  600 s default made every seeder visible two minutes in every ten — `/stats`
  read zero peers and the swarm column called fully-seeded recitations unseeded.

## web 1.13.41 — 2026-11-16

Web release. App version: **web 1.13.41**.

### Added

- **High contrast, by default from the OS.** `prefers-contrast: more` now raises the second-tier ink
  across all seven papers: muted text to 8.9:1, card edges from **1.23:1 to 4.5:1** (the line a card
  relied on was under WCAG 1.4.11's 3:1), and the unplayed wave from 3.1:1 to 4.6:1 on its worst paper.
  Paper and ink do not move, so each stock keeps its voice; on sage, clay and rose the *secondary* text
  goes neutral instead of tinted. Settings offers three states — follow the device, always, off — and
  the choice travels with the rest of the account settings. The dark block names the theme on purpose:
  without it the palette dark rules would quietly outrank it.
- **Backups from the console.** A compose service takes the catalogue snapshot; the console starts it,
  reports the job, reads the far copy back to prove it is a database, restores a snapshot, and
  `ops/backup/install.sh` sets a deployment up in one command.
- **Media Session on the lock screen.** Seek and position state, playback state, multi-size artwork,
  Save-Data and battery-aware preload, with a defensive registration and a UWP/SMTC fallback for the
  Store build.

### Changed

- **CI runs on every pull request.** Three jobs — web, extension, admin — with no deploy dependency and
  no network access to production.

### Fixed

- The console's purge list did not name `/console/backups`, so a deploy could leave that screen stale at
  the edge for an hour.
- The card-elevation audit compared every card against one hardcoded page; each palette now compares
  against its own page.
- `apps/web/node_modules` and `apps/admin/node_modules` were committed as symlinks pointing at
  themselves, which broke every install. Removed from the tree.

## extension 0.2.0 — 2026-11-16

New app. Version: **extension 0.2.0**. Not deployed by the compose stack; it ships
to the Chrome Web Store and Firefox AMO from a zip.

### Added

- **A browser that seeds instead of downloading.** `apps/extension` holds the
  recitations a volunteer chooses and shares them with Tilawa listeners over
  WebRTC. Chrome MV3 runs the engine in an offscreen document (`reasons:
  ['WEB_RTC']`, no lifetime limit); Firefox MV2 runs it in a persistent
  background page. The background owns the clock — a 30-minute tick applies the
  battery/metered/schedule gate, a 1-minute tick repaints the badge, and a daily
  diff of the public catalogue raises one grouped notification, never an
  auto-download.
- **Three views, one page.** Reciters split into `قائمتي` and the catalogue, each
  a collapsible list whose open state is remembered; a riwaya multi-select and
  console-style sortable headers narrow it. Settings only show the pause rules
  the browser can actually measure. About carries privacy, terms, `contact@`
  and a prefilled "suggest a reciter" mailto.
- **Proof, not a demo.** `npm run probe` downloads the smallest recitation (118 MB),
  closes the browser, relaunches with the same profile and asserts the torrent is
  still complete, then reads `tracker.tilawah.cc` before, during and after to show
  the seeder it added is gone. 73 unit tests cover the decisions; `npm run audit`
  fails the build if the manifest gains a permission.

### Notes

- Host permissions are two: the catalogue at `console.tilawah.cc` and the torrent
  and media at `tilawah.cc`. Store links in `src/constants/brand.ts` are empty
  until a listing exists.
- Firefox has not been run on hardware yet — the ten-minute idle test (`P1` in
  `apps/extension/docs/PROBES.md`) gates the AMO submission.
- Spec and plan live in the git-ignored `docs/superpowers/` folder.

## web 1.13.39 — 2026-11-15

Web release. App version: **web 1.13.39**.

### Added

- **The roster page says what it is.** `/reciters` carried a breadcrumb and
  nothing else, so the one hub every reciter page hangs from never told a crawler
  it was a directory of reciters. It now carries a `CollectionPage` whose
  `ItemList` names each reciter with the label the page prints — `name - riwaya` —
  and points at the same `Person` `@id` the reciter page writes, so the hub and
  the twelve pages behind it read as one graph instead of thirteen strangers.
  `directoryGraph()` in `src/utils/schema.ts`; `test/schema.test.ts` holds the
  shape, `test/prerender.test.ts` holds the wiring.

## web 1.13.38 — 2026-11-13

Web and admin release. App versions: **web 1.13.38**, **admin 1.34.0**, **seeder 1.5.7**.

### Added

- **Seven themes, as paper and ink.** White, Light ivory, Ivory, Sage, Slate, Clay
  and Rose. A theme moves the page's paper, its ink and nothing else: the play
  button and every filled action are `--ink`, so the stock tints the primary
  instead of adding a second accent. Every ink holds 12:1 or better on its own
  paper, the muted 4.5:1, the spectrum 7:1; `--danger` is the same red on all
  seven. `data-palette` on `<html>` beside a mode that did not change, and an
  absent attribute means the original white page, so no device needed migrating.
- **The same theme system in the console.** Seven stocks over the console's own
  tokens — paper, ink, hairline and accent — with status colours and the shadow
  system untouched. The console's paper is device-local (`tilawa.palette`); its
  mode stays an account preference.
- **A listbox, not a `<select>`.** An `<option>` can only render text, so neither
  picker could keep the swatch that says "this is a paper". Both are hand-built:
  paper over ink in the trigger, a swatch per stock in the list, arrows without
  wrap, Home/End, Enter/Space, Escape returning focus. `test/listbox.test.ts`
  holds the walk.

### Changed

- **Settings labels the picker السمة / Theme**, and keeps saying that playback,
  layout and text size never move with it.
- **`apps/admin/apps/web/src/lib/theme.ts` is gone.** A dead pre-tokens palette
  module that shadowed `theme.tsx` for the type checker and had no importer.

## web 1.13.35 — 2026-11-13

Web and admin release. App versions: **web 1.13.35**, **admin 1.33.27**, **seeder 1.5.7**.

### Fixed

- **The stream sheet said playback waits for a peer.** "No peer has connected yet.
  Playback starts with the first one" promised silence, when the player starts from
  the project server and keeps it as the fallback. It now says what happens:
  "No peers yet. Playback runs from the server until one connects."
- **"Where the audio came from" listed Peers twice.** Clients before 1.13.33 report
  the old `torrent` value — peers-or-server as one word — and it rendered as a second
  row called Peers. Its plays are now counted in the peer row, so the panel compares
  five states. The source filter still isolates the legacy value for diagnosis.

## admin 1.33.26 — 2026-11-13

Admin-only release. App versions: **web 1.13.34**, **admin 1.33.26**, **seeder 1.5.7**.

### Fixed

- **"Where the audio came from" said Peers twice.** A window holds both the current
  `connected` state and the legacy `torrent` one while older clients report, and both
  rows printed the same word. The legacy row keeps the filter's own name, "Legacy:
  peers or server", so the two populations read as two.
- **The returning-devices read-out printed a day.** The date appeared beside the
  tile's label and again inside the devices sentence, where "3 of 8 devices" under a
  "today" heading read as today's share. The count is the window's; the day is gone
  from both surfaces.

### Added

- **`scripts/purge-console.mjs`.** The console's shell is cached at the edge by a
  Cache Rule that ignores the origin's `no-cache`, so a rebuild left a cached shell
  pointing at a hashed bundle the new build had deleted — a blank console until the
  TTL ran out. The script evicts the shell, the prerendered pages and every
  `/console/...` route, and a test fails when the router gains a screen the list does
  not name.

## web 1.13.34 — 2026-11-13

Web and admin release. App versions: **web 1.13.34**, **admin 1.33.25**, **seeder 1.5.7**.

### Added

- **An operator alert says why a service is down.** The probe has always recorded
  what it saw — a status line, a refused socket, a timeout — and three hops threw
  it away: the alert history read only pass/fail, the mail wrote "3 consecutive
  checks failed", and the status page ignored a `detail` field it already had.
  The mail now quotes the answer ("The last answer was: 503 Service Unavailable"),
  and a network failure reports the real reason instead of `fetch failed`.
- **A check history under each service card.** The last 50 checks, newest first,
  opened by default when the service is down and refreshed by the same poll that
  moves the chip — so the recovery row is visible, not just the last red bar.
- **A reciter page states its facts.** Each indexed page now carries a Person and
  a CollectionPage whose list items name each surah's verses, juz and page: the
  facts the visible page has no room for, emitted as one merged graph.

### Fixed

- **An in-app browser was counted as a failed peer.** A browser that never had a
  streaming worker and a stream that died mid-play both reported `direct`, so the
  reliability panel counted every in-app visitor as a peer failure. The flag now
  carries the reason: `nostream` is the server's copy working normally.
- **The Arabic share said "3 من 7 جهازاً"** — the counted noun is dropped, as
  Arabic requires for three to ten.
- **The purge truncated at thirty files**, and skipped the English twins because
  it read a hand-kept list instead of the sitemap the build just wrote.

### Changed

- **The edge holds a prerendered page for an hour** (`s-maxage=3600`, browser
  revalidates). Time to first byte was 0.85–4.1 s from the same host; only the
  HTML was slow, and the audio was already cached. A 404 is never cached.

## web 1.13.33 — 2026-11-12

Web release. App versions: **web 1.13.33**, **admin 1.33.24**, **seeder 1.5.7**.

### Added

- **Playback modes beside the transport.** One glyph cycles in order → shuffle →
  repeat one. Shuffle walks a shuffled queue of the surahs the release carries, and
  Previous follows the same queue; repeat one replays the file when it ends. The mode
  is device-local, so one device shuffling does not reorder another's.
- **A functions row under the transport.** Volume moved there from the mini-player,
  with the playback mode beside it, so the next session control has a place.

### Fixed

- **A partial release now lists only the surahs it carries.** Abdelaziz sheim has 16
  of 114; the reciter page and the surah sheet offered all 114, and 98 opened a player
  with no file. The import records the track ids, and the page, the sheet, `/listen`
  links, resume and Next/Previous all read them. The page says "16 سورة", not "all".
- **A `/listen` link with a stale surah name opened a dead player.** The redirect
  recorded the canonical address before navigating, so the target looked applied and
  the reciter was never selected.
- **The not-found screen put the last surah in the tab.** It now names the page.
- **The stream panel told the download speed and the stored total apart.** The total
  uses a disk; the arrow stays on the transfer.

## admin 1.33.24 — 2026-11-12

Admin release. App versions: **web 1.13.33**, **admin 1.33.24**, **seeder 1.5.7**.

### Added

- **The catalogue remembers which surahs a release carries.** `reciters.surahs`
  (migration 031) is written from the import's track list and served by the public
  catalogue, so a partial release can describe itself.

### Fixed

- **A changed surah list now counts as site drift.** `site-version.json` carries the
  manifest too, so a re-import that adds or removes surahs raises the console's
  "Changed" notice instead of leaving the static pages stale.

## admin 1.33.23 — 2026-11-11

Admin release. App versions: **web 1.13.32**, **admin 1.33.23**, **seeder 1.5.7**.

### Fixed

- **"Returning devices" said 0 of 1 and never changed.** The count was right and the
  sentence was wrong: it is one day's share, printed without the day, on a dataset where
  no browser had stayed a week yet. It now names the date it describes, and says plainly
  when no device in the window has reported a 7-day age, instead of letting a sample of
  one look like a product that retains nobody.

## admin 1.33.22 — 2026-11-11

Admin release. App versions: **web 1.13.32**, **admin 1.33.22**, **seeder 1.5.7**.

### Added

- **Time to first sound.** The player has measured the wait on every play since the
  first release and nothing read it. The source panel now shows the four bands as one
  bar, with the counts beside it: 61% of plays start under a second and 15% take more
  than ten, which is the first figure on this screen that says how playback feels
  rather than how often it happened. The band joins the rollup key (migration 030), so
  the distribution survives the ninety-day prune like every other count.

## admin 1.33.21 — 2026-11-11

Admin release. App versions: **web 1.13.32**, **admin 1.33.21**, **seeder 1.5.7**.

### Fixed

- Two defects in the mobile pass, caught by reading the CSS before the screen was
  seen: the stacked funnel drew a stray bar under every row, because the decoration
  cell had no class to hide with the percentage it duplicates, and the range select
  carried a display mode a native select does not need.

## admin 1.33.20 — 2026-11-11

Admin release. App versions: **web 1.13.32**, **admin 1.33.20**, **seeder 1.5.7**.

### Changed

- **The usage screen is usable on a phone.** The range control becomes the native
  picker under 560px, because four Arabic labels and a 34px target do not fit at 375.
  The source, period and funnel tables become label/value pairs instead of five columns
  inside a 560px scroller, where you had to scroll sideways to find the column that
  explained the number you just read. The long tables (surahs, reciters, volume) keep
  the scroller on purpose: twenty-six stacked rows bury the page rather than clarify it.
- **Three numbers moved above the fold.** Devices today, played today and the newest
  report now sit at the top of the screen instead of inside collapsible panels, which is
  where an operator looks when the question is "is the pipe still working".

### Removed

- **`telemetry_errors_daily`.** It was written every hour and read by nothing: the
  errors panel grouped by version, which `telemetry_daily` now carries, and the recent
  errors list reads the raw rows. Migration 029 drops it, and the hourly job loses one
  insert.

## admin 1.33.19 — 2026-11-11

Admin release. App versions: **web 1.13.32**, **admin 1.33.19**, **seeder 1.5.7**.

### Added

- **The usage screen answers a year.** The widest window was 90 days, the same ninety
  the raw events live for, so the rollup written every hour could never show a day the
  raw table had lost: it held exactly what the raw table held and nothing more. It now
  carries the app version too, which is what the panels filter by, and the panels read
  it for the closed days and the raw rows for the last two. A 365-day option follows,
  and the hourly rollup stops being decoration.
- **Completions are counted.** A play says sound started; the player now also reports
  when a surah reaches its end, so the surah table shows plays beside completes. Until
  now `complete` was on the allowed list with nothing sending it, so "did anyone finish"
  had no answer.

## admin 1.33.18 — 2026-11-11

Admin release. App versions: **web 1.13.31**, **admin 1.33.18**, **seeder 1.5.7**.

### Changed

- **The usage screen's states say what they looked at.** An empty window names the
  window and the newest report that does exist, with one button to widen it, instead
  of a sentence that read the same at 7 and at 90 days. A failed load offers a retry
  in place rather than replacing the screen. The five states are written down in
  DESIGN.md, so the next screen starts from them instead of reinventing them.

## admin 1.33.17 — 2026-11-11

Admin release. App versions: **web 1.13.31**, **admin 1.33.17**, **seeder 1.5.7**.

### Added

- **The source panel now answers whether either source works.** It printed how
  many plays the peers served and how many the server served, which says nothing
  about whether either of them succeeded. It now shows plays, share, errors and a
  rate per source, from the same rows: a play is only written once sound started,
  so the error rows are the failures. In the first window it read 24% for the
  peers against 0% for the server, a comparison the errors-by-version table was
  hiding by mixing both sources into one rate. A source under twenty attempts
  shows a dash, like every other rate on the screen.

### Fixed

- **One play sends one event.** Up to web 1.13.30 the player also sent a
  `fallback` event beside every play the web seed served, saying what `source`
  already said: it doubled every server play in the table, and it counted `mixed`
  (a peer and the web seed together) as a fallback too. The player no longer sends
  it. The API still accepts it from older clients and does not store it, because
  one rejected event fails the whole batch and would silence everyone who has not
  updated yet.

## admin 1.33.16 — 2026-11-09

Admin release. App versions: **web 1.13.30**, **admin 1.33.16**, **seeder 1.5.7**.

### Added

- **The usage screen remembers the window you were reading.** Picking 7, 30 or
  90 days is a browser preference now, like the Account tabs and the folded
  panels: a reload or the next visit opens on the same range instead of
  snapping back to 7. The stored id is validated on the way in, so a range a
  later build drops falls back to 7 rather than leaving the screen blank.

## web 1.13.30 — 2026-11-08

Web release. App versions: **web 1.13.30**, **admin 1.33.15**, **seeder 1.5.7**.

### Added

- **`/seed` reciter rows open the torrent app.** Inside the expanded row, beside
  Copy, a link hands the magnet to whatever app owns `magnet:` — one torrent per
  tap, so the bulk roster stays a copy-and-paste job. It is a plain anchor, not a
  client API: nothing happens on a device with no handler, which is why Copy
  stays. Only a stored `magnet:?…` becomes an `href`.

## admin 1.33.15 — 2026-11-08

Admin release. App versions: **web 1.13.29**, **admin 1.33.15**, **seeder 1.5.7**.

### Fixed

- **The usage window is the period the screen names.** A "Last 7 days" panel
  reached one day too far and read eight daily buckets, so "Days reported" could
  outgrow the period printed above it. The window is now N calendar days ending
  today, the play queries start at the same UTC midnight, and the cell prints
  `reported / N` instead of a bare count that read as devices.
- **The site-rebuild notice names the reciter path in Arabic.** `{slug}` in the
  English string was never an interpolation — it printed its braces. Both
  languages now show `/reciters/<slug>`, and the catalogue placeholder check is
  green again.

## web 1.13.29 — 2026-11-07

Web release. App versions: **web 1.13.29**, **admin 1.33.14**, **seeder 1.5.7**.

### Fixed

- **The reciter and surah panels no longer speak Arabic on `/en`.** Their titles
  and search placeholders were written into the component, so the language
  switcher could not reach them and the English message tree sat unused. A test
  now fails the build on an Arabic literal in a visible attribute.

## web 1.13.28 — 2026-11-07

Web release. App versions: **web 1.13.28**, **admin 1.33.14**, **seeder 1.5.7**.

### Fixed

- **`/en/seed` names reciters in latin.** The magnet rows printed the Arabic
  name on both locales; they now go through `reciterName` like every other
  surface, matching `/en/reciters` and the magnet's own `dn`.

## web 1.13.27 — 2026-11-07

Web release. App versions: **web 1.13.27**, **admin 1.33.14**, **seeder 1.5.7**.

### Changed

- **`/seed` navigates by anchor.** Three links under the hero — the app, the
  links, the node — and every long section folds into a native `<details>`, the
  console step included. `#linux` still resolves, and the prerendered body
  carries the same folds, so nothing hides from a crawler.
- **The reciter list folds per release,** and one button above it copies every
  magnet, one per line, for a single paste into qBittorrent's add-links window.
- **One client, named with its reason.** qBittorrent is the only client on the
  page because it accepts a list of links at once; Deluge needs its Autoadd
  plugin, so it is no longer offered rather than given a second procedure.

### Fixed

- **The `/seed` Arabic is written, not translated.** Anchor labels, the client
  reason and the magnet-list copy were rewritten out of English word order.

## web 1.13.26 — 2026-11-07

Web release. App versions: **web 1.13.26**, **admin 1.33.14**, **seeder 1.5.7**.

### Changed

- **`/seed` is a magnet list.** Every published reciter appears with its
  catalogue magnet, copied from the site catalogue at load time, beside the two
  open-source clients that read it: qBittorrent and Deluge. The magnet is printed
  verbatim — no web seed is appended — so a copy announces to the same swarm the
  player uses and never asks the site to serve the files. The node instructions
  remain on the page, under an operators heading.
- **The release size travels with the roster.** The page states what a copy
  costs, per reciter and in total, instead of leaving the disk figure to the
  operator section.

### Removed

- **The Electron desktop seeder.** `apps/desktop-seeder` and its Windows signing
  plan are gone: a torrent client a person already trusts does the job, and the
  app was never released.

## admin 1.33.14 — 2026-11-06

Admin release. App versions: **web 1.13.25**, **admin 1.33.14**, **seeder 1.5.7**.

### Changed

- **The site rebuild action is available whenever the deployed page and the
  catalogue disagree.** It is no longer behind a deployment switch: the drift
  notice carries the button, and the clean `apps/web` tree and the "one build at
  a time" rule remain the only guards.

## web 1.13.25 + admin 1.33.13 — 2026-11-06

Web and admin release. App versions: **web 1.13.25**, **admin 1.33.13**, **seeder 1.5.7**.

### Added

- **The console can tell when the public site is stale.** The web build writes
  `/site-version.json` with the releases it prerendered, and the Reciters screen
  compares it with the published catalogue. The notice names what is missing,
  removed or renamed, explains why a reciter page and its sitemap row do not exist
  yet, and rebuilds the site after a confirmation. The action is opt-in
  (`SITE_REBUILD=1`), refuses an uncommitted `apps/web`, and is audited.

### Fixed

- **`/reciters` loads the next page as it scrolls** instead of stopping at the
  first ten rows.
- **Boot, `/listen` deep links, and the reciter page read the full roster.** A
  listener on a reciter past row ten reopened to the first one, and a shared link
  to it could not resolve. The picker also searches every reciter, not only the
  loaded page.

## admin 1.33.12 — 2026-11-06

Admin release. App versions: **web 1.13.24**, **admin 1.33.12**, **seeder 1.5.7**.

### Changed

- The scope tabs (**Published (12)**, **Drafts**, **All**) always take their own
  line under the filters, at every width. On a wide screen they used to share the
  row with the search, reading and source controls, which put “Published” in the
  far corner from the table it scopes.

## admin 1.33.11 — 2026-11-06

Admin release. App versions: **web 1.13.24**, **admin 1.33.11**, **seeder 1.5.7**.

### Changed

- **The source filter reads as a select and opens as a checklist.** The toolbar
  no longer grows a row of provider buttons: the closed control keeps the height,
  border, type and chevron of the reading select beside it, reads “All providers”,
  the chosen name, or a count, and opens a checkbox per source. Ticking one adds
  it to the selection instead of replacing it, and “Clear providers” appears once
  something is ticked.
- On a phone the name search, the reading and the sources each take the full
  toolbar width instead of two narrow controls sharing a line.

## admin 1.33.10 — 2026-11-06

Admin and web release. App versions: **web 1.13.24**, **admin 1.33.10**, **seeder 1.5.7**.

### Added

- **The catalogue can be narrowed without leaving it.** The reciters table has a
  name search, a riwaya select and a multi-select source filter, in the same order
  as the columns. The search folds case, Latin accents, Arabic diacritics, hamza
  and alef variants, `ى`/`ي`, `ة`/`ه` and tatweel, so `احمد` finds `أحمد` and
  `تلاوه` finds `تلاوة`.
- **Sources are toggles, not one choice.** Itqan and MP3Quran can be on together,
  hand-entered rows have their own “No provider” toggle, and “All providers”
  clears the group. A selected source that disappeared from the catalogue stays
  visible so it can be taken back off.
- The toolbar ends with a result count and the scope hint, and a filtered-empty
  table says so instead of rendering an empty body.

### Fixed

- **The phone sheet left in two stages.** Its exit reused the entrance spring
  tuned to arrive, so the panel crossed the screen in ~450ms and then sat
  invisible in the top layer for another quarter second. The exit is now a timed
  200–220ms `easeOutCubic` move that closes the dialog on the frame the panel
  clears the viewport; the handle travels with the panel and the page behind it
  is scroll-locked while the sheet is open.
- **Console dialogs sit above the console.** The scrim is portaled to `<body>`, so
  a transformed route cannot trap it under the topbar or a page notice; it covers
  the sticky bar and respects the phone's safe areas with `dvh` sizing.
- Escape, the close button and the scrim no longer discard a half-filled form
  silently: a dirty form asks first, in the dialog. A refused submit is shown
  inside the dialog instead of behind it.
- A destructive confirm is announced as an `alertdialog` and reads its body and
  hint, not just its title. Dialogs cannot be dismissed while their request is in
  flight, and “Clear credentials” now asks before it removes the saved admin user
  and password.
- On a phone the reciter name search takes the full toolbar width, with the
  riwaya and source controls wrapping below it.

## admin 1.33.9 — 2026-11-05

Admin release. App versions: **web 1.13.23**, **admin 1.33.9**, **seeder 1.5.7**.

### Added

- **The catalogue knows where a release came from.** A reciter row now carries
  `provider`, the provider's person id (`reciterId`), the provider's release id
  (`releaseId`) and the Itqan folder variant. Migration 026 adds the columns and
  a partial unique index on `(provider, release_id, variant)`, so one provider
  release cannot be claimed twice.
- **Add a reciter from Itqan, MP3Quran or Quran Foundation.** The console searches
  the provider catalogue, fills the name, Arabic name, riwaya, file count and size,
  and keeps the torrent fields out of the way. Provider keys stay in the admin API;
  the browser never sees them.
- **Background import on the seeders.** `POST /api/import` on a node downloads the
  release, seeds it with the running WebTorrent client and writes its `.torrent`.
  The console polls the job and fills the infohash, magnet, size and file count.
  Every selected node is used by default; the first accepted job owns the row and
  the others record their placements.
- **Partial recitations.** A provider release may hold fewer than 114 surahs
  (Sahim's Warsh release is 16). The importer accepts 1–114 tracks and stores the
  real file count.
- **Auto-publish.** The Add form offers “auto-publish when the torrent is ready”,
  on by default. A manual row publishes on save; an import publishes only after the
  seeder confirms. Unchecking it leaves a draft.
- **Link existing rows.** The console suggests links by name, riwaya and style,
  excludes releases another row already carries, and shows the style and variant.
  All eleven live rows are linked. ياسين الجزائري was matched by hand to MP3Quran
  (reciter 14): the provider lists him as القارئ ياسين, so the name matcher offered
  nothing, and Itqan does not carry him at all.

### Fixed

- Itqan's recitation list localises names to Arabic at `page_size=1000`; the
  importer now reads 100 rows and takes Arabic names from `/reciters/`.
- MP3Quran's “Almusshaf Al Mojawwad” is recognised as Mujawwad, so a Mujawwad row
  no longer suggests the Murattal release.
- A duplicate provider link returns a readable message instead of a raw SQLite
  constraint. Importing a release already linked as an unseeded draft imports into
  that row instead of refusing it.
- Modal footers stay visible while a long form scrolls, every modal has a visible
  close button, and the node picker groups the checkboxes with All/None, status and
  free space.

## 1.13.27 — 2026-10-31

Patch. App versions: **web 1.13.10**, **admin 1.32.13**, **seeder 1.5.7**.

### Fixed

- **A reciter's reading is printed once.** The seeded Arabic names for the Warsh,
  Qalon and al-Douri releases carried the reading in parentheses, while the Hafs
  rows did not, because `riwaya` is a column of its own and every surface — roster,
  player, prerendered page — already prints it beside the name. Half the catalogue
  therefore said it twice (`/reciters` read `صابر عبد الحكم (ورش) — ورش`) and half
  once. The seed no longer carries the reading, and a row still holding the exact
  seeded string is rewritten in place so a live database heals on restart; a name
  typed in the console is left alone, because the repair matches the string itself.
  Matching the name rather than the infohash matters: a re-torrented reciter keeps
  the name the seed gave him and loses the hash, and the hash-keyed first pass
  skipped exactly that row. `(مجوّد)` and `(تحديث)` are style and edition markers,
  not readings, and stay. `player-page` no longer needs the string check that hid
  the duplicate.

## 1.13.26 — 2026-10-31

Patch. App versions: **web 1.13.9**, **admin 1.32.11**, **seeder 1.5.7**.

### Added

- **The player is installable again.** Every prerendered page replaced the whole
  `<head>` and kept only the script and the stylesheet, so the manifest link the PWA
  plugin injects — with `theme-color`, `apple-touch-icon`, the favicons, the font
  preloads and the og image dimensions — never reached a visitor. The site published
  a valid manifest that no document referenced: no install prompt, and "Add to Home
  screen" on Android was a bookmark with no splash and no shortcuts. `scripts/head.mjs`
  now carries those tags over by pattern, `test/prerender.test.ts` asserts both that
  they survive and that one page's copy does not leak into another, and the head no
  longer drops `text-scale` either.

### Fixed

- **The manifest is served as `application/manifest+json`.** nginx's stock mime table
  has no `.webmanifest`, so it went out as `application/octet-stream`. A `default_type`
  in a `location` for that one path fills the gap; a `types` block would have replaced
  the inherited table instead of adding to it.

## 1.13.25 — 2026-10-31

Patch. App versions: **web 1.13.8**, **admin 1.32.11**, **seeder 1.5.7**.

### Added

- **Three launcher shortcuts on the installed console: Usage, Seeders, Status.** Each
  is a `/console/*` path, so a long-press opens the screen an operator checks from a
  phone instead of the landing page. They live in `app.json` with the rest of the
  chrome, so the dev server and the build cannot disagree; `seo.test.mjs` now fails if
  a shortcut leaves the console mount, carries a launcher label over 12 characters, or
  names an icon the build does not copy.

### Fixed

- **The manifest is no longer held for a day.** It carries the splash colour, the icons
  and now the shortcuts, so a cached copy is an installed app offering yesterday's
  entry — which is how the cream splash outlived its own fix. It is 1.3 KB and is
  revalidated on every launch.

## 1.13.24 — 2026-10-31

Patch. App versions: **web 1.13.8**, **admin 1.32.10**, **seeder 1.5.7**.

### Changed

- **The usage console now says what its numbers mean.** The device note explains what
  each of the two daily counts covers, that the second is a subset of the first, why two
  days cannot be joined, and that it counts devices rather than people — only on devices
  that left statistics on. The volume note states plainly which side is exact (the
  server's own log, what left it, not what moved between peers) and which is approximate
  (two samples of each node's counter), and that the two are never added.
- **"Most-listened surahs" became "most-played surahs".** The column under that panel is
  play counts, and a play is one time a surah's sound starts; the reciters panel already
  said تشغيل.
- **Pruning is described, not implied.** "Last pruned" keeps its short label and gains a
  note: it rolls events into daily tables, deletes raw events older than 90 days, keeps
  the daily tables, and records when it last ran — not how many rows it removed, which is
  why a timestamp can move while nothing was deleted.

### Fixed

- Admin's four `package.json` files were out of step: the root and `libs/core` said
  1.32.8 while `apps/api` and `apps/web` said 1.32.9. All four read 1.32.10, so `/health`
  and the console footer finally agree.

## 1.13.23 — 2026-10-31

Patch. App versions: **web 1.13.8**, **admin 1.32.9**, **seeder 1.5.7**.

### Changed

- **The site groups by reciter, not by surah.** `/reciters` is now a directory: each
  published reciter has a page at `/reciters/<slug>` listing all 114 surahs, every row a
  link into the player. The `/surah/<n>-<slug>` hub is removed — the route, its component,
  its 228 prerendered files and its sitemap entries. Two groupings was one too many; this
  is the one the catalogue is organised by.
- **The sitemap is 28 URLs** (home, about, privacy, the roster and 10 reciter pages, in two
  languages), down from 236. The trade is deliberate and worth writing down: a search for
  a surah name — "سورة الكهف" — no longer has a page to land on, because the player URLs
  that contain one are `noindex` by design. What the site now answers is "this reciter",
  which is the axis the product is built on.
- `complete` moved with it: `/reciters/<slug>` is written whole by the build, so a slug
  that is not in the roster is a real 404 rather than the shell with a 200.

## 1.13.22 — 2026-10-31

Patch. App versions: **web 1.13.7**, **admin 1.32.9**, **seeder 1.5.7**.

### Added

- **`npm run check` — a check of the deployed site, not the tree.** It opens
  `/listen/<reciter>/<surah>` in a real browser and reads the `<audio>` source, asserting
  the file is that surah in that release, then reads `sitemap.xml` and asserts every page
  has its language twin, three `hreflang` alternates, and answers 200. Pointed at
  staging (1.13.0) it fails six of six listen links with “plays surah 1”, which is exactly
  the bug 1.13.21 fixed — the net catches the thing it was built for.
- **The sitemap is checked, not trusted.** 236 URLs, 118 Arabic and 118 English, three
  alternates each, every Arabic URL with its `/en` twin, and a sampled crawl that answers
  200. It is still written by `prerender.mjs`; what is new is that a release now proves it
  before calling itself shipped.

## 1.13.21 — 2026-10-31

Patch. App versions: **web 1.13.6**, **admin 1.32.9**, **seeder 1.5.7**.

### Fixed

- **A `/listen/<reciter>/<surah>` link now opens the surah it names.** It set the reciter
  and the surah, and then the player's boot step — which restores where the listener
  stopped — overwrote both with the stored pair. The two raced, and the restore usually
  won, so every link to a surah landed on Al-Fatihah in whichever reciter was stored. The
  rule is now written down once, in `bootSelection`: **if the address names what to play,
  nothing else does.** Settings still come back; the selection does not.
- The bug predates the surah pages and the language work — staging at 1.13.0 reproduced it
  exactly — but it is what made them useless: 228 pages whose every row opened the first
  surah. Found by opening `/listen/maher-al-muaiqly/36-ya-sin` and reading the audio URL
  (`…/002.mp3`) rather than the screen.

## 1.13.20 — 2026-10-31

Patch. App versions: **web 1.13.5**, **admin 1.32.9**, **seeder 1.5.7**.

### Added

- **A page per surah, and only one.** `/surah/18-al-kahf` and `/en/surah/18-al-kahf`
  collect every reciter who has that surah, each row a link to the player. The obvious
  alternative — a page per reciter per surah — is 1,140 pages of the same surah name with
  one word changed, which is a doorway set rather than a site; Google answers those by
  ignoring the whole family. This is 114 pages, twice for the two languages, each with ten
  real links out and neighbours on either side, which is also how a crawler walks them.
- **The route table grew a `complete` flag.** `/surah/{n}` can only be 1–114, and the
  build writes all of them, so a mistyped one is a real 404 instead of the shell with a
  200 — the soft 404 the nginx tests exist to prevent. `/listen` stays incomplete: its
  first segment is a catalogue slug that nginx cannot verify.

## 1.13.19 — 2026-10-31

Patch. App versions: **web 1.13.4**, **admin 1.32.9**, **seeder 1.5.7**.

### Added

- **English has an address of its own.** `/about` is Arabic — it always was, and every
  URL that exists today keeps working and keeps ranking — and `/en/about` is the same
  page in English. A language toggle can only repaint; two URLs give a crawler two
  documents to rank, and give a share link the language it was read in. The prefix is a
  whole segment, so `/english` is still a 404, and it lives in exactly one place
  (`LOCALE_PREFIX` in `routes.ts`), which is what every other caller reads.
- **The build writes both languages**, each with its own `<html lang dir>`, canonical,
  `og:locale` and the `hreflang` pair (Arabic is `x-default`), and the sitemap carries the
  same pair per URL with the `xhtml` namespace a crawler needs to read it.
- **Switching language moves the address**, by `replaceState` so there is nothing to go
  back to; links carry the current page's language in their `href`, so "open in a new
  tab" lands where the click would have gone. A visitor whose stored choice is English
  and who arrives on a bare URL is moved to the English one before the first paint —
  a page painted in English never keeps an Arabic address.

### Fixed

- **nginx accepts the prefix on the families the app answers itself.** Without
  `(en/)?` on `/listen|settings|account|favorites|recent`, the English player missed the
  family location, fell through to the catch-all, and became a 404.

## 1.13.18 — 2026-10-31

Patch. App versions: **web 1.13.3**, **admin 1.32.9**, **seeder 1.5.7**.

### Added

- **The console now shows the launch funnel.** A device that opens the app is not
  a device that plays, and until now the numbers could not tell them apart: a
  quiet week was equally "nobody came" and "they came and left". A `first_play`
  event — a version and a locale, nothing else — increments a new daily counter,
  `listener_days`, on the same terms as `device_days`: once per device per UTC
  day, no identifier, no column for a person. The usage screen lists the days
  beside each other with the share between them, and that share is `—`, never
  0%, on a day nothing opened the app: zero would read as "everyone left", which
  nothing in the data supports. Neither counter is a window total — a device that
  opens on five days is five rows — so the panel reads by day and says so.

## 1.13.17 — 2026-10-31

Patch. App versions: **web 1.13.2**, **admin 1.32.8**, **seeder 1.5.7**.

### Added

- **The about page credits Itqan with its mark.** The sources section links to
  itqan.dev beside the partner's logo — drained to the page's ink rather than a
  second brand competing with the product's own. The copy now also names Fanar as
  the platform the catalogue is published through, in both languages.

## 1.13.16 — 2026-10-31

Patch. App versions: **web 1.13.1**, **admin 1.32.8**, **seeder 1.5.7**.

### Changed

- **Reciter names are Arabic in every interface language**, as on the catalogue
  screen. The catalogue's `name` is the torrent's file name
  (`Maher_Al-Muaiqly`), not a title, so 1.32.7's English mode traded a slug for
  an underscore. English now reads the same Arabic name; only a row the catalogue
  never named falls back to the file name, and then to the slug.

## 1.13.15 — 2026-10-31

Patch. App versions: **web 1.13.1**, **admin 1.32.7**, **seeder 1.5.7**.

### Changed

- **Reciters read as names, not slugs.** Telemetry stores the slug the player
  sent, so "Most-played reciters" printed `maher-al-muaiqly`. The console now
  joins that slug to the catalogue at render time — Arabic name in Arabic, the
  Latin title in English — and falls back to the slug when the catalogue no
  longer holds it, so an old row still says whose count it is. The same label
  reaches the reciter filter, the volume table and recent errors, which were
  printing the same slug.

## 1.13.14 — 2026-10-31

Patch. App versions: **web 1.13.1**, **admin 1.32.6**, **seeder 1.5.7**.

### Changed

- **Surah names follow the interface language.** English reads `2 · Al-Baqarah`;
  Arabic keeps `2 · البقرة`. The English list is the player's own romanisation
  (`surah-names-en.ts`) — a listener looking for الكهف looks for "Al-Kahf", not
  "The Cave" — copied into the console for the same reason as the Arabic list:
  the console builds on its own.

## 1.13.13 — 2026-10-31

Patch. App versions: **web 1.13.1**, **admin 1.32.5**, **seeder 1.5.7**.

### Changed

- **Recent errors name the surah too.** The row read `2` where the most-played
  table now reads `2 · البقرة`; both go through the same cell, so the page has one
  way of saying which surah broke and one place to change it.

## 1.13.12 — 2026-10-31

Patch. App versions: **web 1.13.1**, **admin 1.32.4**, **seeder 1.5.7**.

### Changed

- **A surah has a name.** The most-played table now reads `2 · البقرة` instead of a
  bare id. The id stays first because it is the stored value and the sort key; the
  name is what an operator actually recognises. The 114 names are a console-local
  list, Arabic in both locales, so the console still builds on its own.
- **The console wears the mark.** The header lockup is now the تلاوة wordmark beside
  "Admin v1.32.4" — one brand, one artwork. The mark is drawn in the surrounding
  ink rather than the artwork's flat blue, so it survives the dark canvas.

## 1.13.11 — 2026-10-31

Patch. App versions: **web 1.13.1**, **admin 1.32.3**, **seeder 1.5.7**.

### Added

- **A job shows its stages.** Pressing Update or Restart now leaves a quiet strip
  under the node's name: *Pull the image · Restart the seeder · Back online*, with
  a spinner on the stage the console is watching, ticks behind it, and the elapsed
  time when it lands. Failures mark the stage that broke and quote the node's own
  error. No progress bar — the console knows the job is running, not how far a pull
  has got, and a percentage it invented would be worse than none.

## 1.13.10 — 2026-10-31

Patch. App versions: **web 1.13.1**, **admin 1.32.2**, **seeder 1.5.7**.

### Added

- **The node's own page has Restart too**, beside Update. The two surfaces now
  offer the same two acts, so a node up to date on its version is not a node with
  nothing to press.

## 1.13.9 — 2026-10-31

Patch. App versions: **web 1.13.1**, **admin 1.32.2**, **seeder 1.5.6**.

### Added

- **Restart is its own button.** Updating and restarting were the same
  action, so an up-to-date node showed a control that would rebuild it for no
  reason. Update now appears only when the fleet target is newer; Restart is
  always there for a node that accepts commands, and changes nothing but the
  process — same image, same files, seconds. Pinned nodes run it through this
  host's daemon, remote nodes through the permission their update already uses,
  and both are audited.

## 1.13.8 — 2026-10-31

Patch. App versions: **web 1.13.1**, **admin 1.32.1**, **seeder 1.5.5**.

### Changed

- **A new node arrives ready to update itself.** `deploy-node.sh` now enables
  self-update by default (`--no-self-update` refuses it) and says which mode the
  node is in when it finishes. The trade is printed beside it, because the socket
  makes the node's admin password root on its own host.
- **Re-running the installer no longer invents a password.** On a node that
  already has a compose file it reuses the stored admin user and password and says
  so; the old behaviour silently cut the console off from a node it managed.

### Added

- **The seeder tutorial has an update step**, with the one-command enabler for
  nodes installed earlier, and the install hint now says the node can be updated
  from its own page or from the console.

## 1.13.7 — 2026-10-31

Patch. App versions: **web 1.13.1**, **admin 1.32.0**, **seeder 1.5.5**.

### Added

- **An update button on the node's own page** (`http://<node>:8085/`), so a
  seeder can be updated without opening the console at all. It shows the version
  it is on, asks the node to update itself, and waits for `/health` to answer
  again. Disabled with the reason when the deployment has not enabled it.
- **`enable-seeder-self-update.sh`** — one command, run on the node, that grants
  that permission (Docker socket + three env values, backed up first), pulls the
  latest image and recreates the node. Idempotent; a second run changes nothing.

## 1.13.6 — 2026-10-31

Minor. App versions: **web 1.13.1**, **admin 1.32.0**, **seeder 1.5.4**.

### Added

- **Auto-update, per node, off by default.** The node screen carries the switch
  the scheduler reads every five minutes: a node that opted in, that accepts
  updates and is behind the fleet's target, updates itself. A failed attempt
  waits half an hour before it is tried again, so a node that cannot pull is not
  rebuilt every tick. The fleet card marks a node that is switched on.

### Fixed

- **An update could drop the list it was updating.** The boot scan rebuilds the
  swarm from the torrent directory, so anything loaded without a file there
  disappeared the moment the container was recreated — 17 GB still on disk, the
  inventory empty. The node now writes a `.torrent` for everything loaded before
  it starts an update, on the stats beat, and on shutdown, so a restart finds
  what it had.

## 1.13.5 — 2026-10-31

Patch. App versions: **web 1.13.1**, **admin 1.31.2**, **seeder 1.5.3**.

### Fixed

- **A duplicate add killed the node.** Asking a seeder for a torrent it already
  held made WebTorrent emit `error`, and an unhandled `error` event exits the
  process — the container restarted and came back with an empty inventory while
  its gigabytes sat on disk. That is what "the update lost every torrent" looked
  like: not deleted, just no longer listed. A duplicate now answers
  `{already:true}` and repairs a missing `.torrent` file, and the client has an
  error listener so nothing else it raises can take the node down.

## 1.13.4 — 2026-10-31

Patch. App versions: **web 1.13.1**, **admin 1.31.2**, **seeder 1.5.2**.

### Fixed

- **The update button appeared only when a newer version existed,** so a node that
  could update offered nothing to press and the screen read as broken. A node that
  accepts updates always shows the action — "rebuild or pull this node now" is the
  same command — and the dialog still says which version it is on. A node that
  cannot be asked now says so in words instead of leaving a gap beside its version.

## 1.13.3 — 2026-10-31

Patch. App versions: **web 1.13.1**, **admin 1.31.1**, **seeder 1.5.2**.

### Added

- **Volume served is ordered, and says how.** The usage tab's volume table sorts
  by reciter or by either measurement, and opens on what was served most. The two
  figures stay side by side — one is measured, the other inferred — so the opening
  order ranks on both without printing a total that would pretend to be exact.

## 1.13.2 — 2026-10-31

Patch. App versions: **web 1.13.1**, **admin 1.31.0**, **seeder 1.5.2**.

### Fixed

- **The seeder reported the repository version.** 1.5.1 shipped with the seeder's
  `package.json` set to the repo release number, so `/health` answered `1.13.1` —
  a version no seeder tag had, which is worse than being behind, because the fleet
  cannot plan an update against a number that never existed. A test now holds the
  package, its lockfile and the image's `LABEL version` to the same number.

## 1.13.1 — 2026-10-31

Patch. App versions: **web 1.13.1**, **admin 1.31.0**, **seeder 1.5.1**.

### Fixed

- **A node could not update itself, because it stopped itself.** `compose up`
  stops the container it is recreating, so the CLI living inside that container
  died halfway: the old container stopped, the new one created and never started.
  The recreate now runs in a detached sibling container, which the daemon owns
  and which therefore outlives the container it replaces. Caught by running the
  update against a throwaway node before any node opted in.

## 1.13.0 — 2026-10-31

Minor. App versions: **web 1.13.1**, **admin 1.31.0**, **seeder 1.5.0**.

### Added

- **A node screen answers "who is connected".** The seeder reports its live
  wires: counts by connection type and direction, and the peers behind each
  torrent. The node page opens a summary (web, torrent, inbound, and when it was
  read) and the peer count in the table opens that torrent's list.
- **A node can update itself when the console asks.** The console's update
  button no longer belongs to this host alone: a remote node that opts in
  (`SEEDER_SELF_UPDATE=1`, `deploy-node.sh --self-update`) pulls the published
  image and recreates itself, and the console waits for it to answer again. A
  node that cannot be asked now says so under its version chip.

### Changed

- **The peer number is a door, not decoration.** It opens the list instead of
  only counting it, and a swarm larger than 50 peers says how many it is showing.

### Fixed

- **A node counted itself as a peer.** A tracker that hands the announcer its own
  endpoint produced connections from the node to itself, and the handshake
  against itself succeeds — so every peer count measured that instead of the
  audience. Wires carrying our own peer id are no longer counted.
- **uTP peers were invisible, and most addresses were blank.** WebTorrent opens
  uTP sockets by default, so a real node's peers arrived as a type the report
  called "other"; a dual-stack socket reports an IPv4 peer as `::ffff:a.b.c.d`,
  which the masker refused. Both are read correctly now.
- **A node update was audited against a user.** The audit wrote the seeder id
  into `user_id`, a foreign key to users, so the entry named whichever account
  shared that number. A seeder is not an account.

## 1.12.11 — 2026-10-31

Patch. App versions: **web 1.12.3**, **admin 1.30.9**, **seeder 1.4.3**.

### Added

- **The daily status mail has a switch.** Settings → Alerts now carries the
  checkbox and the hour it was missing. The API had `notify.digest` from the
  start and the translations existed; nothing rendered them, so the only way to
  stop the mail was the database.

### Changed

- **The mail signs itself Tilawah.cc, and says where to reply.** `APP_NAME` moves
  from "Tilawa Admin" to "Tilawah.cc" — every template reads it, including the
  setup token — and the digest footer adds contact@tilawah.cc beside the
  recipient it already names.

### Fixed

- **Two alert thresholds did not line up.** "Failures before an alert" and "Disk
  floor" sat in a list row that sized each field from its own label, so the two
  inputs came out 245px and 257px wide. A two-column grid with aligned bottoms
  replaces it, and the mail port/TLS pair gets the same.

## 1.12.10 — 2026-10-30

Minor. App versions: **web 1.12.3**, **admin 1.30.8**, **seeder 1.4.3**.

### Added

- **The usage screen can say what serving cost, not only how often a surah played.**
  Two figures, two grains, never added: exact bytes nginx sent from `/media` (read
  from a log whose format carries no address and whose filename carries the day), and
  the seeder fleet's upload counter sampled into deltas per reciter. The second is
  approximate — a restart loses one interval — and the screen says so beside the
  number, not only in a comment.
- **A device count that costs no identifier.** Each consenting device sends one
  `device` event per UTC day with no id in it, so the server counts devices it cannot
  join across days. The copy says devices, not people.
- **Errors carry their count.** The errors table now shows errors, plays and the rate
  between them, and withdraws the rate under twenty attempts.

### Changed

- The 7/30/90 control is one segmented control with its unit, and the window date
  moved beside the title.
- Most-played surahs gained a share bar and a server-bytes column — the join between
  "popular" and "costs us".

### Fixed

- **"Errors by version" divided by every event, not by plays.** A play rescued by the
  web seed wrote a second row (`fallback`), so a release that leaned on the server
  looked healthier than one that did not — and one failure among six rows read 16.7%.
- **The ninety-day prune never ran.** `rotate()` existed and nothing called it; the
  hourly job now does, beside the log import.
- **The privacy sentence did not mention the daily device report.** It enumerates what
  arrives, so a field added without it would have made the sentence false.

## 1.12.9 — 2026-10-30

Patch. App versions: **web 1.12.2**, **admin 1.30.7**, **seeder 1.4.3**.

### Fixed

- **The console's install line could not work as printed.** It piped the script
  into `bash` without `sudo`, so the run wrote nothing, printed "Docker already
  installed", and died on `mkdir /opt/tilawa-seeder`. The line now carries
  `sudo`, and the installer refuses to start unprivileged with the exact command
  to re-run.
- **The console told operators to open the admin port.** `ufw allow 8085/tcp`
  published the API that answers the admin credentials and can add and delete
  torrents. The copy opens only the peer port and says why 8085 stays closed.
- **A port conflict arrived as a Docker bind error, after the image pull.**
  `deploy-node.sh` now checks both ports first and names the container holding
  them; one node per host, and re-runs of the node's own container still work.
- **"Deployed" was printed whether or not the node ran.** The installer polls
  `/health` for 30 s and exits non-zero with the container's log tail.
- **A seeder host was told to install coturn and a tunnel** at a hard-coded
  `/home/adelpro/...` path. The epilogue is type-scoped now.
- **The TURN relay range did not match the firewall rule it prints.** The config
  now pins `min-port`/`max-port` to 49160-49200, and the run verifies the unit is
  running rather than only restarted.

### Added

- The installer prints the four values the add-node form asks for, preferring the
  node's **Tailscale MagicDNS name** over an IP — it survives a new DHCP lease and
  a new ISP address. The form names the three address shapes (Docker network, LAN,
  tailnet) and validates the URL before submitting, so a wrong address fails there
  instead of showing up as an Offline row.

## 1.12.8 — 2026-10-30

Minor. App versions: **web 1.12.2**, **admin 1.30.6**, **seeder 1.4.3**.

### Added

- **The usage tab can be narrowed, and its tables can be sorted.** Three filters —
  source, version, reciter — go to `/api/admin/telemetry/summary` and narrow every
  panel. They are server-side because a client-side filter would leave "Most-played
  surahs" and "Errors by version" showing unfiltered numbers under a control that
  says otherwise. A dimension panel ignores its own filter: the source split keeps
  both sides while you narrow by source, which is the comparison it exists for.
- A **most-played reciters** table, so the reciter filter has something to explain.
- Every table header sorts (`aria-sort` plus the console's `.th-sort`), and recent
  errors gained a **When** column — relative time, the exact date on hover.

### Changed

- The 7/30/90 control is a labelled, `aria-pressed` group, and the window says what
  it is: "last 7 days, from 23 Oct" rather than a bare number.

### Fixed

- **The empty state said something the console cannot know.** "Statistics are off on
  every install" is a claim about every install; the tab only knows its own window.
  It now says "No events in the last N days", and an empty *filtered* result gets
  its own line with a clear-filters button.
- **The usage copy promised volume it never had.** The note claimed the server's
  numbers were exact bytes from its log; the payload has play counts. It says so now.
- **The committed OpenAPI document had drifted.** It never listed
  `/api/public/telemetry` or `/api/public/slug/{slug}`, so `openapi.spec.ts` was
  failing before this change; regenerated from the running document.

## 1.12.7 — 2026-10-30

Patch. App versions: **web 1.12.2**, **admin 1.30.5**, **seeder 1.4.3**.

### Fixed

- **Usage statistics were collected nowhere, so every install was invisible.** The
  consent gate worked, the sender existed and the console's ingest answered, but no
  call ever reached `record()`: the queue stayed empty and `flush()` returned before
  the fetch. Every install that accepted the prompt — three devices is how it was
  noticed — sent nothing, and the usage tab read "Nobody yet" on all of them.
  `audio-engine.tsx` now records one `play` per surah when sound starts (keyed
  `reciter:surah`, so a resume or a re-buffer is not a second play), an `error` with
  the media code by name, and a `fallback` when the web seed fed it.
- **A queue died with the tab.** The batch timer is 30 seconds, and a tab that closed
  in between lost what it held. `pagehide` and a hidden document now flush first; the
  sender's `keepalive` is what lets the request land.
- The stream source is one rule again (`streamSourceFor`), read by the footer's glyph
  and by the counter, so the two cannot disagree about what fed the sound.

## 1.12.6 — 2026-10-30

Patch. App versions: **web 1.12.1**, **admin 1.30.5**, **seeder 1.4.3**.

### Fixed

- **The install splash drew the launcher icon's plate as a box.** The splash field was
  the page background (`#f5f5f7`) while the icon is painted on white, so the first
  screen of an installed console was a white square on parchment. The field is the
  plate now — `background_color` in `app.json` — and `scripts/make-assets.py` reads the
  same value for the icon, so the artwork and the field cannot drift apart.
  `test/seo.test.mjs` decodes the icon's top-left pixel and fails if they disagree.
- The browser bar is unchanged: `theme_color` is still the page, `#f5f5f7` light and
  `#1c1c1e` dark. A dark splash is not something a web manifest can do —
  `background_color` has no `prefers-color-scheme` variant — so a launch on a dark
  phone stays light.

## 1.12.5 — 2026-10-30

Patch. App versions: **web 1.12.1**, **admin 1.30.4**, **seeder 1.4.3**.

### Fixed

- **A cached manifest outlived its own release.** The console's service worker
  precached `/manifest.webmanifest` and answered every later request from that copy, so
  the chrome in 1.12.4 would only have reached browsers that had never opened the
  console. The cache name moves to `v2`, and the manifest is no longer precached: it is
  a few hundred bytes read at install time, and it changes when the palette does.
  `test/sw.test.mjs` fails if it goes back into the shell list.

## 1.12.4 — 2026-10-30

Patch. App versions: **web 1.12.1**, **admin 1.30.3**, **seeder 1.4.3**.

### Fixed

- **The console's window chrome is the page it opens into.** The install manifest asked
  for a cream splash and a teal bar (`#ffefc4` / `#086288`) and the prerendered head
  asked for cream and near-black (`#101010`), while the page under both is
  `--canvas-parchment`. Four colours across three files, two of which the build
  overwrote. The chrome is now the page background in both themes — `#f5f5f7` light,
  `#1c1c1e` dark — so the bar, the splash and the first frame are one surface.
- **The chrome colour has one home.** `app.json` holds it, and the two writers read that
  file: `vite.config.ts` injects the dev metas and serves the manifest, `prerender.mjs`
  writes the built ones. `public/manifest.webmanifest` and the static
  `<meta name="theme-color">` in `index.html` are gone, so nothing is silently replaced.
  `test/seo.test.mjs` reads the pair out of `tokens.css` and fails if the manifest or the
  head drifts from it.
- **Dark mode gets dark controls.** The prerendered pages declared
  `color-scheme: light`, so selects, scrollbars and pickers stayed lit on a dark page.
  They declare `light dark` now, which is what the palette already supported.
- The dev shell still described another product: `description` read "Your writing voice,
  wherever you write".

## 1.12.3 — 2026-10-30

Patch. App versions: **web 1.12.1**, **admin 1.30.2**, **seeder 1.4.3**.

### Fixed

- **The usage screen loads its numbers.** `api()` already prefixes `/api`, and the screen
  asked for `/api/admin/telemetry/summary`, so the browser requested `/api/api/…` and got
  a 404 — which the screen reports as "could not load the numbers", looking like the
  server. The same commit that forgot the nav row also never opened the screen, so the
  doubled prefix survived to production. `test/api-paths.test.mjs` now fails on any call
  site that prefixes `/api` itself.

## 1.12.2 — 2026-10-30

Patch. App versions: **web 1.12.1**, **admin 1.30.1**, **seeder 1.4.3**.

### Fixed

- **The usage screen is reachable.** `Usage.tsx` shipped with its copy and its endpoint
  but nothing linked to it: no nav row, no branch in the router's switch, so the screen
  could only be opened by guessing a URL that did not exist. It is now under Management
  for admins and super admins (the summary is `@Roles('admin')`), and `test/nav.test.mjs`
  fails if a nav row ever points at a screen the router does not answer.

## 1.12.1 — 2026-10-30

Patch. App versions: **web 1.12.1**, **admin 1.30.0**, **seeder 1.4.3**.

### Fixed

- **Picking a reciter on `/reciters` actually picks them.** The page wrote the choice to
  the reciter atom, but `PlayerPage` is unmounted while the roster is up and its mount
  effect restores from storage (`reciterId`) — so the atom was overwritten a frame later
  and the player kept the previous reciter. The page writes the stored id now, pauses,
  and returns to the player, which restores that release and its last position.

## 1.12.0 — 2026-10-30

Minor. App versions: **web 1.12.0**, **admin 1.30.0**, **seeder 1.4.3**.

### Added

- **`/reciters` is a page now, not a panel with a URL.** The roster was only reachable
  from the chevrons over the player, so a crawler had nothing to read and a listener who
  had not started anything had no way to browse. The page lists every published release
  in catalogue order with its riwaya, and picking one returns to the player with that
  reciter loaded. It is prerendered from the same catalogue the app reads, so the names
  are in the HTML before any JavaScript runs, it is in the menu, and it has a sitemap row.
- The panel stays where it was: the chevrons switch reciter mid-recitation, the page is
  for arriving.

## 1.11.1 — 2026-10-30

Patch. App versions: **web 1.11.1**, **admin 1.30.0**, **seeder 1.4.3**.

### Changed

- **`/surahs` and `/reciters` are not URLs.** Both are panels inside the player — opened
  from a button, closed again — and nothing in the interface links to them, so the four
  route rows behind them (the two lists and their detail paths) only ever produced pages
  that showed the player. Removing them takes the build from 1,269 generated pages to 3
  and leaves one rule: a URL exists when a screen does. A surah hub (which reciters have
  it) and a reciter hub (their surahs) are still worth building; they become pages with
  their own URL when someone designs them.

### Fixed

- **A page nginx cannot verify is not indexable.** The shell answers `/account`,
  `/settings`, `/favorites`, `/recent`, and any `/listen/<slug>/<n>` pair nobody owns —
  a soft 404 that returned 200 with the player's metadata. Those responses now carry
  `X-Robots-Tag: noindex, nofollow` from a named `@shell` location, which also keeps the
  no-store headers: the fallback used to redirect through `/index.html`, so the shell was
  being cached and a missing prerendered page would have been indexed with the home title.

## 1.11.0 — 2026-10-30

Minor. App versions: **web 1.11.0**, **admin 1.30.0**, **seeder 1.4.3**.

### Added

- **A URL is a page.** Every screen used to be a fragment under `/#/`, so the player
  had one address and a crawler had one document. There is now a path per page —
  `/about`, `/privacy`, `/settings`, `/surahs`, `/reciters/<release>` — and one module,
  `apps/web/src/routes.ts`, that the router, the sitemap and the prerender step all
  read: they cannot disagree about which pages exist.
  `/listen/<release>/<n>-<surah>` opens that recitation **paused**, because a shared
  link should not shout and autoplay is blocked anyway. The hub families resolve and
  prerender but stay out of the sitemap until their screens exist (today they render the
  player), so the site never announces 126 addresses that are one document.
- **Pages a crawler can read without running the app.** The build writes real HTML for
  every route, a `sitemap.xml`, a `robots.txt` and a `404.html` served with a real 404.
  A build whose catalogue call fails stops instead of publishing hub pages that link
  nowhere. `/listen` pages are prerendered for their share cards and stay `noindex`.
- **Opt-in telemetry, and the one question that asks for it.** Nothing is collected
  until the switch is turned on in plain words; the payload carries no identifier and
  reports the start time as a band, never a timestamp. The console gains a usage screen
  that marks which of its numbers are approximate.
- **A stable slug per release.** The catalogue row is a *release*, not a person, so the
  slug is keyed on the infohash: `المنشاوي` has two rows and neither can own the name.
  A retired slug still resolves to its successor.

### Changed

- **The hash router is gone.** Old `#/about` bookmarks and installed shortcuts are
  rewritten with `replaceState` on first load, so the URL never bounces between the two
  forms and Back does not walk the history twice.

### Fixed

- **`/about` no longer redirects to `/about/`.** `try_files $uri/` made nginx treat the
  prerendered directory as the resource, so the canonical path answered 301 and every
  page lived at a URL the sitemap did not list. The index file is named directly, the
  trailing-slash form is the one that redirects, and the `canonical`/`og:url` the build
  writes now matches the sitemap instead of adding a slash.
- **The preview channel says noindex in a header.** staging.tilawah.cc serves the same
  bundle as the site, so a canonical pointing at tilawah.cc is only a hint — a link
  shared to the preview host could be indexed as a second copy. The staging vhost now
  answers `X-Robots-Tag: noindex, nofollow` on every response, assets included.
- **A mistyped path is a 404**, not the player with a 200, so the site stops teaching a
  crawler that every URL it can invent is a page.
- **The tab is the page, not the last recitation.** `audio-engine.tsx` owned
  `document.title` and overwrote the title the prerendered HTML carried, so `/about`
  hydrated into a tab named after whatever was playing. One `pageTitle`/`documentTitle`
  pair now answers every route, the build writes the same strings, and the playing surah
  only names the tab on the routes the player answers.

## 1.10.7 — 2026-10-30

Patch. App versions: **web 1.10.7**, **admin 1.29.1**, **seeder 1.4.3**.

### Fixed

- **موجات has no empty left edge.** 1.10.5 put the ribbon on a log axis but
  still reached 16 kHz. Most of the catalogue is a low-bitrate mono recording
  low-passed around 4-5 kHz — measured on a live track, everything above 4 kHz
  read exactly zero — so a fifth of the strip was spent drawing silence and the
  wave looked like it started late. The ceiling is now 4.5 kHz, the top of the
  intelligible voice: the silhouette begins at the left edge, and on a track that
  still carries 4-4.5 kHz the last column or two taper out instead of stopping.

## 1.10.6 — 2026-10-30

Patch. App versions: **web 1.10.6**, **admin 1.29.1**, **seeder 1.4.3**.

### Changed

- **The title's chevrons are toggles.** The arrow that opened the surah or
  reciter panel now closes it too, turns over while the panel is open, and
  reports `aria-expanded` — pressing the word a second time no longer needs the
  panel's own close button.
- **The surah number sits with the surah's facts.** The seal above the title was
  the first thing read in a header whose subject is the name. It is now a 20px
  ring at the start of the verse-count / juz line, on that line's 12px type, so
  the block reads name → reciter → facts.

## 1.10.5 — 2026-10-30

Patch. App versions: **web 1.10.5**, **admin 1.29.1**, **seeder 1.4.3**.

### Fixed

- **موجات reaches both edges.** The ribbon read the spectrum on a nearly linear
  axis, so the top octave — where a recitation has nothing — took as much of the
  width as the four octaves below it. On a 520px block that left the last fifth of
  the strip on the floor, and the wave looked cut off before the edge. The axis is
  now log-spaced from 90 Hz to 16 kHz: the band that carries the voice gets most
  of the width, the treble fades out over the last few columns instead of flatly,
  and the DC bin is skipped so the bass edge has no notch.

## 1.10.4 — 2026-10-30

Patch. App versions: **web 1.10.4**, **admin 1.29.1**, **seeder 1.4.3**.

### Fixed

- **The riwaya is said once.** 1.10.3 appended the reading to the reciter line
  even when the catalogue already carries it in the name — "ياسين الجزائري
  (ورش) · ورش" — so the same word arrived twice. The suffix now shows only when
  the name does not already name that reading.
- **The title sits on the centre line.** The chevron took its own width out of
  the title, drawing the surah name about twenty pixels off centre. A spacer
  the size of the glyph keeps the word itself on the line.

## 1.10.3 — 2026-10-30

Patch. App versions: **web 1.10.3**, **admin 1.29.1**, **seeder 1.4.3**.

### Changed

- **The player's title is a colophon.** The desktop stage opened with a 56px
  surah name floating at 22vh and a 16px reciter line 72px under it — two bare
  strings in an empty screen, with the "open" chevrons at 30% opacity and only on
  hover. It is one anchored block now: the surah number in a hairline seal, the
  name at `clamp(32px, 3.4vw, 52px)` with no negative tracking (the old value
  broke the rule against negative tracking on Arabic), the reciter as a real pill
  that carries the riwaya when the catalogue knows it, and the verse count and
  juz as the quiet last line. The block uses the `.theatre-title` class the
  stylesheet already carried, so a pinned panel finally centres it on the stage
  instead of the whole viewport.

## 1.10.2 — 2026-10-30

Patch. App versions: **web 1.10.2**, **admin 1.29.1**, **seeder 1.4.3**.

### Fixed

- **موجات is a spectrum again.** 1.10.1 turned the ribbon into a scrolling
  history of loudness: one number every 60 ms, newest at the right edge, so a
  syllable crossed the block as a travelling needle and the strip fell back to the
  floor between ayat. The ribbon now reads the same frequency bands as the bars —
  x is frequency again — and each of its four layers holds every band with its own
  rise and fall. Nothing moves sideways; the shape stands still and only its
  height follows the recitation.

## 1.10.1 — 2026-10-30

Patch. App versions: **web 1.10.1**, **admin 1.29.1**, **seeder 1.4.3**.

### Changed

- **Mail & alerts is two tabs.** Outbound email and Alerts sat stacked as two
  panels, so the screen opened as one long scroll and read as a different kind of
  page from Seeders, Status and Tools. It now uses the same `Tabs` component and
  the same page header as those screens: one tab in the tab order, arrows and
  Home/End between them, and a panel that names the tab it belongs to.

## 1.10.0 — 2026-10-30

Minor. App versions: **web 1.10.1**, **admin 1.29.0**, **seeder 1.4.3**.

### Added

- **A daily status mail.** One message a day at an hour you set, listing every
  service, node and TURN server with its state, its 24-hour uptime and its
  latency, the free space on each node, and how many alerts are open. It is sent
  whether everything is up or not, on purpose: an inbox that only ever carries
  problems cannot be told apart from a mailer that stopped, so the daily green
  message is what makes silence mean something. The day is recorded, so a
  restart in the same hour cannot send twice, and the mail is written in each
  recipient's language.

### Changed

- **The console screen is called "Mail & alerts"** — `البريد والتنبيهات` — in the
  nav and as its title. It was "Settings", which read like a personal page next
  to Account while holding one shared credential and one fleet-wide rule set.

## 1.9.2 — 2026-10-30

Patch. App versions: **web 1.10.1**, **admin 1.28.0**, **seeder 1.4.3**.

### Fixed

- **The spectrum ribbon is a loudness history, not a pitch contour.** It was
  low-passing signed time-domain samples from unsynchronised snapshots, which
  aliased against the read rate: the height followed the reciter's pitch (14% to
  82% of the strip in simulation) and the twitch was an artefact. The strip now
  scrolls a peak envelope left at a fixed speed — one point per 60 ms, about 14 s
  across — with each layer keeping its own rise and fall, and frequency-bin work
  is skipped in ribbon mode.

This release also carries the 1.9.1 change below: the launch film is in the
repository.

## 1.9.1 — 2026-10-30

Patch. App versions: **web 1.10.0**, **admin 1.28.0**, **seeder 1.4.3** — no app
code changed in this release.

### Added

- **The launch film is in the repository.** `film/` carries the composition
  sources, the audio beds, the capture set and the finished renders, with the two
  notes and the storyboard beside them. It is 49 MB across 104 files; a clone now
  pays for that, and the alternative — an LFS remote or an external asset host —
  was not in place.

## 1.9.0 — 2026-10-30

Minor. App versions: **web 1.10.0**, **admin 1.28.0**, **seeder 1.4.3**.

### Added

- **Mail is configured in the console, at runtime.** `/console/settings` holds the
  SMTP host, port, TLS mode, username, From address and password. A save is
  verified against the provider before it is written, so a typo cannot replace a
  working transport with a broken one, and the change takes effect on the next
  message — no recreate, no deploy. The password is stored AES-256-GCM under
  `MAIL_SECRET` and is never returned by any route, only `hasPassword`.
  `EMAIL`/`EMAIL_APP_SPECIFIC_PASS` remain the bootstrap: the first-run setup
  token is mailed before any admin can sign in, so the environment is the only
  configuration that exists at that point. Clearing the console falls back to it.
- **Four operator alerts, mailed and deduplicated.** Service down (three
  consecutive failed checks), pinned node offline (fifteen minutes without a
  poll), disk headroom under the floor, and a failed node update. One message
  when a condition opens, one when it clears, suppression under ten minutes and a
  one-hour cooldown after a resolve, so a flapping dependency cannot train anyone
  to ignore the inbox. Recipients are every active admin, each in their own
  language, plus optional extra addresses. The rules read what the status, seeder
  and TURN pollers already stored — nothing new is measured.
- **An install prompt backed by real captures.** Five screenshots of the running
  player (three phone, two desktop with `form_factor: 'wide'`), regularised by
  `scripts/screenshots.mjs`, with a test that reads the PNG headers so a capture
  at a new viewport fails the suite instead of the manifest.

### Changed

- **The riwaya is named the way the catalogue stores it.** `al-Duri` becomes
  `al-Douri`, with the old spelling kept as an alias so no stored row has to be
  migrated — both open the form on the same reading.
- **Every published contact address is `tilawah.cc`.** The About page, the console
  footer, the legal pages, the SEO copy and the seeder/tracker image labels
  replace the two earlier domains.
- **The alert panel reports the source the transport is actually using.** A stored
  configuration whose password this process cannot decrypt says so, rather than
  claiming a configuration that is not in use.

### Fixed

- An alert whose first mail never left the process is re-sent instead of being
  lost behind its own dedupe row.
- The resolve path is atomic, so two overlapping passes cannot both mail
  "recovered".
- A blank From address falls back to the username instead of shipping a message
  with no From header.
- Node update failures survive a restart, so a recreate no longer mails a false
  "update recovered".

The seeder stays at **1.4.3**: its only change in this release is the maintainer
address in the image label.

## 1.8.2 — 2026-10-29

Patch. App versions: **web 1.9.3**, **admin 1.27.2**, **seeder 1.4.3**.

### Changed

- **The About page answers what a listener actually asks.** Six sections replace
  the four paragraphs: how the sound reaches you, what happens when nobody else
  is listening, what a ring syncs and what nobody can restore for you, what to
  know before relying on it, where the recordings come from, and that the code
  is open. Every number in it is a number in the code — the 8-second grace
  before the web seed, the 1 MB/s per-connection cap, the seed that stays
  attached after peers appear — and the riwaya line states the rule the
  catalogue already keeps: an unknown reading is not guessed at.

## 1.8.1 — 2026-10-29

Patch. App versions: **web 1.9.2**, **admin 1.27.2**, **seeder 1.4.3**.

### Changed

- **The node's torrent table sorts.** الاسم، الحجم، على الخادم and الأقران are
  buttons now, the same contract as the reciter table: clicking the active
  column flips the direction instead of resetting it, `aria-sort` carries the
  ordering for a screen reader, and the arrow is decoration. "على الخادم" orders
  by severity — healthy, stale, orphan — because sorting the labels would group
  rows by spelling.

## 1.8.0 — 2026-10-29

Minor. App versions: **web 1.9.2**, **admin 1.27.1**, **seeder 1.4.3**.

Seven new recitations, three readings beyond Hafs, and an About page that stops
claiming more than the app does.

### Added

- **Seven recitations; ten in the roster.** Hafs: Basfar, Alhusari, Al-Minshawi.
  Warsh: ElSaltani, Saber Abdulhakam. Qalon: ElSaltani. al-Douri: Saber
  Abdulhakam. Imported from the Itqan catalogue, seeded from the node, and
  published with Arabic names and the sizes the node actually holds.
- **The About page credits the source.** The recordings come from the Itqan
  community catalogue; rights stay with the reciters and the publishers.

### Changed

- **"No account" became "no account needed".** Listening never asks for one, and
  the page now says what a ring is for: settings and favourites carried across
  the devices you connect.
- **Privacy says what a ring adds.** Three outbound calls while listening; a
  connected ring adds the sync relay, and only while it is connected.

### Fixed

- **The privacy page ignored its own translations** and rendered a hardcoded
  Arabic list, so an English reader was given Arabic. It now renders
  `privacy.items`, and the two locales can no longer disagree.

## 1.7.0 — 2026-10-29

Minor. App versions: **web 1.9.0**, **admin 1.27.0**, **seeder 1.4.3**.

One icon language, one rhythm, one form anatomy — and the bugs that only showed
up once the two apps were put side by side.

### Changed

- **One icon system.** Both apps take Phosphor through `components/icons.tsx` at
  16, 20 or 24, `regular` weight, `fill` only as a state. The player's 17
  hand-drawn glyphs, its four inline SVGs and the `▾ ✎` characters are gone;
  `wifi-waiting` stays because Phosphor cannot animate its arcs.
- **One spacing rhythm, in rem.** The 4px scale in both apps, six type steps in
  the player, and `<meta name="text-scale">` so the OS text setting reaches the
  page. The sheet's search icon now lines up with its rows.
- **One form anatomy.** 44px controls, 16px input text, visible labels,
  `aria-describedby`/`aria-invalid` wired by the field itself, tokenised errors.
  The create-ring and paste-ticket flows are real `<form>`s.
- **The theme switch cross-fades** in 180ms through the View Transitions API,
  skipped under reduced motion.
- **Cards have a heading and a footer.** `NodeCard` names itself with an `<h2>`
  and puts its actions in a `<footer>`.

### Fixed

- **The skip buttons pointed the wrong way in English.** They were hardcoded
  left/right and only correct in Arabic; `back`/`forward` now flip with the
  document.
- **The footer named the action, not the surah.** "قائمة السور" replaced the
  visible surah name in the accessible name — a WCAG 2.5.3 failure Lighthouse
  found on three nodes.
- **An admin field's error was announced with no field attached.** `Field`
  rendered the hint and the error and associated neither; the control now gets
  both ids, and the hardcoded English "Error: " prefix is gone.
- **The admin wordmark was squeezed into a 28px square** (512×240 pinned to both
  sides).
- **The admin back links pointed left in Arabic.** They use the mirrored `back`
  glyph now.

### Verified

- Lighthouse, production builds: web a11y 100 / SEO 100 / best-practices 96,
  admin a11y 100 / SEO 100 / best-practices 96. The remaining console error is
  the roster fetch CORS-blocked from localhost, not a page defect.
- 200% text scale: no horizontal overflow and no clipped text on the player,
  settings or about.
- `test/icons.test.ts` guards the contract: one import site, the size scale, no
  glyph characters, rem type, no half-step spacing.

## 1.6.2 — 2026-10-29

Patch. App versions: **web 1.8.1**, **admin 1.25.2**, **seeder 1.4.3**.

Three readouts that were wrong at the edges: a fractional speed, a quiet
recitation, and a healthy relay on a high address.

### Fixed

- **A sub-byte transfer reads `0 B/s`.** WebTorrent reports fractional speeds
  (0.8 B/s); a negative unit exponent indexed off the start of the ladder and
  the stream sheet printed `819 undefined/s`. The admin seeder readout carried
  the same formula.
- **A healthy TURN server on a 154.x address is reported as online.** The IPv4
  XOR decode used a signed `^`, so any first octet ≥ `0x80` threw and coturn's
  correct reply was logged as a malformed STUN reply.
- **The wave holds its height.** Recitation peaks sit at 0.05–0.2 of full scale,
  so the ribbon drew a ripple on the floor; an automatic gain lifts a quiet
  recitation toward the block without attenuating a loud one.

### Changed

- **The wave settles instead of flickering.** The gain and the envelope it
  follows are low-passed and the layers follow more slowly, so the strip
  breathes with the recitation rather than twitching on every syllable.

## 1.6.1 — 2026-10-29

Patch. App versions: **web 1.8.0**, **admin 1.25.1**, **seeder 1.4.3**.

Completes the catalogue screen, which shipped in 1.6.0 an hour earlier without
being able to answer its own questions.

### Added

- **A scope filter on the catalogue.** It listed all 22 rows, so three live
  reciters read as two dozen releases. Published is the default; the 19 drafts
  are one click away, and the count is on the button.
- **Sortable columns** — name, riwaya, size, coverage — with `aria-sort`, because
  "which reciters are on no node" was answerable only by scanning.
- **A confirmation before sending the catalogue to the nodes**, carrying the
  numbers the plan already computed: how many reciters move, and how many the
  90 % cap leaves behind.

### Changed

- **Table screens use the width.** The eight-column table was crushed into
  1000 px on a large display; those screens now take up to 1440 px, while prose
  keeps its measure.
- **The placement popup says so when there is only one node** to place on.

## 1.6.0 — 2026-10-29

Minor. App versions: **web 1.8.0**, **admin 1.25.0**, **seeder 1.4.3**.

The release where the console stopped describing the system and started
recording it.

### Added

- **Placement.** The catalogue now records what was asked of each node —
  `pending`, `placed`, `failed` — instead of leaving the operator to compare two
  lists by eye. A request becomes `placed` only when the node reports it, and
  fails after three hours if it never does, or when a node stops reporting a
  torrent it used to hold.
- **Coverage on every reciter.** Four states, each with one action: healthy,
  *not seeded* (published and held by nobody — the one a listener feels),
  *unpublished* (disk spent on what the site hides), dormant.
- **Place and unplace from Reciters.** One row per node, sorted by free space,
  refusing a node that cannot fit the release.
- **The pinned node.** The seeder this dashboard runs is recognised by its URL
  host and sits at the top of the fleet with its own row treatment, because if it
  is down the site is down.
- **Version drift.** Desired (the checkout, or the image tag) versus running
  (the node's own `/health`), per node.
- **"Make nodes complete."** Fills every node from the catalogue and stops at
  90 % of its quota, then says how many reciters it left out.
- **A seeder poll every five minutes**, so the fleet's numbers are true without
  anyone clicking. The dashboard had been showing `22 torrents · 32.7 GB` for a
  node holding three.
- **`normalise.mjs`**, a tool that turns a downloaded folder into a library
  entry: files renamed to `001.mp3`…`NNN.mp3`, everything that is not the mushaf
  dropped, the release name stripped of source tags, and a fresh torrent with
  our announce list and a `url-list` web seed.
- **An eight-step node tutorial** covering disk sizing, `6881/udp`, placement and
  the 90 % rule — the parts that actually bite someone standing up a node.

### Changed

- **Three surfaces became two nouns.** Reciters is the catalogue and its
  placement; Nodes is the fleet. `/dashboard/torrents` — a node page with a node
  chosen silently — is gone, and so is its sidebar entry.
- **The node screen stops creating.** A torrent enters through the catalogue,
  which is what decides where it goes; the node keeps only repairs.
- **Deleting on a node means deleting the data.** The confirm says so, and
  unplacing is the separate action that stops seeding while keeping the files the
  HTTP source serves.
- **The book's torrents were rebuilt.** Every published reciter is 114 files
  named `001.mp3`…`114.mp3`, one whole mushaf per release, with our tracker
  first, the public ones beside it, and a `url-list` pointing at `/media/`.
  `(MP3_Quran)` and `_Update2` are gone from the names — they were the source
  site's metadata, and they travelled into the torrent name, the magnet and the
  web-seed path.
- **Magnets carry `xs`.** Metadata arrives over HTTP even with no swarm peer,
  which is what makes an HTTP-only reciter playable.
- **The TURN credential comes from the build.** It used to be a hardcoded
  fallback, so a working relay password shipped in the bundle four times.
- **TURN logs to stdout** instead of writing 762 MB a day into its own container.

### Fixed

- **Deleting a torrent killed the seeder.** `client.get()` is async, so the guard
  never fired and `torrent.destroy` threw on a promise — every delete took the
  node down mid-request. It also left the payload on disk and the `.torrent` in
  place, so the next restart re-added the whole release.
- **A fresh admin database could not be created.** `reciters` existed only
  because a service created it at request time, so migration 017 failed on any
  empty database. It is a migration now (`015_reciters.sql`).
- **Production was offline.** Both compose files declared `edge`, `web` and
  `tracker` in the same project, so a staging deploy *replaced* the production
  containers. Staging has its own project in the fix, and for the alpha it is
  gone entirely: one environment, one file.
- **A sheet opened over another closed itself.** The history entry belongs to the
  layer now, not to each sheet.
- **The camera panel** names why it could not open, and releases the stream when
  the sheet closes instead of leaving the light on.

### Removed

- **The staging stack**, its volumes, its tunnel hostname and its env file.
- **`turn-tls.quran.us.kg`** and the TLS listener coturn never opened — no
  certificate, and a raw TCP tunnel cannot pass through the HTTP proxy anyway.
- **The Tailscale endpoints** from the ICE config: dead candidates for every real
  listener, and they published the tailnet's address.

## 1.5.12 — 2026-10-27

Minor. App versions: **web 1.7.0**, **admin 1.24.0**, **seeder 1.4.2**.

### Added

- **A ring has a name.** Creating one asks for it, prefilled with the device
  name, so «حلقتك» reads «حلقة عادل» instead of a device label or an em dash.
- **Joining without a camera.** A desktop has no camera to point at a phone, so
  the pairing code can be copied as text («نسخ الرمز») and pasted on the other
  device under «إدخال الرمز يدوياً». If the camera fails to open, that field
  appears by itself instead of leaving the listener stuck on an error.

### Fixed

- **A fresh ring showed «0 أجهزة» and «لا أجهزة مسجّلة بعد».** The device row was
  only added when the relay echoed it back, so the sheet contradicted itself for
  the length of a round trip — or forever if the echo never came. The row goes
  into the list immediately and the echo only confirms it.
- **The ring name could render as «—».** It now falls back to the device name
  while the account's own name is still in flight.

## 1.5.11 — 2026-10-27

Patch. App versions: **web 1.6.1**, **admin 1.24.0**, **seeder 1.4.2**.

### Changed

- **The pairing code is a popup.** «إظهار رمز الربط» now opens the code centred on
  screen at 240 px, with «توليد رمز جديد» and a close button, instead of dropping
  a block into the sheet where the other person had to squint at it.

### Fixed

- **Signing out did nothing.** The key was erased, but the sheet stayed mounted and
  Gun's `leave()` clears `user.is` without emitting an `auth` event, so nothing
  re-read the state and the account still looked signed in. The atoms are reset
  explicitly now.
- **The auth subscription removed Gun's own listeners.** Each component registered
  its own `gun.on('auth')` and called `gun.off()` on unmount — and `off()` takes no
  argument, so it stripped *every* listener on the root, the network's included.
  There is one subscription for the app now, registered once and never removed.

## 1.5.10 — 2026-10-27

Minor. App versions: **web 1.6.0**, **admin 1.24.0**, **seeder 1.4.2**.

### Added

- **The ring.** An account is now named for what it is: one key, and every device
  that holds a copy of it. The sheet reads «حلقتك» with the device count, and the
  two halves of the handshake are named for the side you are on.

### Changed

- **A device in the ring is never offered the scanner.** It has a key already, so
  the only thing it can do is lend it: «إضافة جهاز» shows the pairing code and
  nothing else. Scanning belongs to a device with no key yet — «الانضمام إلى
  حلقة» — which is joining a ring rather than adding to one.
- **The camera takes over the sheet.** The viewfinder now fills the visible area
  instead of starting below the create card, where the panel clipped it. The
  other cards leave the flow while the camera is open.

### Fixed

- The scanner was started from the click handler, racing the render; it is
  started from an effect once the reader element exists.

## 1.5.9 — 2026-10-27

Patch. App versions: **web 1.5.1**, **admin 1.24.0**, **seeder 1.4.2**.

### Changed

- **There is no username and no password.** An account is a key generated in the
  browser; that key is the identity, and another device gets it by scanning a
  pairing code. The sign-in form is gone, and so is the copy that implied a
  password could recover an account.

### Fixed

- **The account died when the browser closed.** Gun's `recall()` only ever
  writes to sessionStorage, so the keypair was lost with the tab and every
  restart needed a fresh scan. It is now kept in localStorage, and signing out
  erases it.
- **Primary buttons were invisible in the dark theme.** They used `text-surface`,
  a colour token that does not exist in this palette, so the label inherited the
  ink colour and sat dark-on-dark (light-on-light in the night theme). They use
  `text-invert`, the house pairing for `bg-ink`.
- **The account sheet changed height when switching tabs.** With `size="auto"`
  the panel grew and shrank under the finger; the body now has a fixed height and
  scrolls.

## 1.5.8 — 2026-10-27

Minor. App versions: **web 1.5.0**, **admin 1.24.0**, **seeder 1.4.2**.

Favourites and listen counts, and an account that carries them between devices.

### Added

- **A favourite button on every reciter**, with the public totals beside it: how
  many listeners favourited that reciter and how many times it was played.
- **Two personal scopes in the reciter sheet** — «مفضّلتي» and «آخر ما استمعت»
  (the last ten you opened, newest first) — next to the two public sorts.
- **Accounts over the self-hosted gun relay** (`gundb-relay.quran.us.kg`).
  Sign up with a username and password, or link a second device.
- **Device linking by QR.** The code carries a one-time key, not the account key:
  the real keypair sits on the relay encrypted to a throwaway pair for two
  minutes and is deleted on first successful scan.
- **A device list** with rename, a `this device` marker, a `primary` badge, and
  last-seen times.
- **A schema stamp** on the account graph (`version: 1`) with forward migrations.

### Changed

- **Signing out refuses to run on the last device** without typing the
  confirmation, because there is no password reset and the account would be lost.
- **Favourites work signed out.** They live in this browser first and union into
  the account on login, so nothing made before signing in is dropped.
- **The heart and eye glyphs are Phosphor icons** (`Heart`, `Headphones`) rather
  than text symbols, with tabular counts.

### Fixed

- **Clients were pinned to the build that installed the worker.** Navigations
  served `index.html` from the precache, so a client whose worker never updated
  kept an old build's HTML and hashed bundles indefinitely — the files those
  bundles pointed at were long gone from nginx. Navigations are network-first now
  (2 s) with the precached shell as the offline fallback. A deploy reaches people
  on their next load.
- **Two quick favourites lost one count.** Bumps are serialised per reciter; two
  toggles in the same millisecond used to tie on Gun's state clock and leave the
  tab stale until reload.
- **A fresh account never got a schema stamp.** `.once()` on a path the relay had
  never seen does not always answer, and the write sat behind it. Reads are
  bounded now.
- **The device list said "no devices" after signing in.** The login snapshot
  replaced the atom after this device had already written its row; it merges.
- **The account sheet showed an 80-character key as the username.** `recall()`
  drops the alias, so it is stored in the account profile and read back.
- The favourite button announced itself in English on an Arabic screen.

## 1.5.7 — 2026-10-27

Patch. App versions: **web 1.4.7**, **admin 1.24.0**, **seeder 1.4.2**.

### Changed

- **The waves are throttled.** Per-layer smoothing dropped by roughly half
  (0.22/0.14/0.10/0.07 → 0.13/0.09/0.065/0.045) and the analyser is read every
  second frame, so the spectrum breathes at ~30 Hz instead of twitching at 60.

## 1.5.6 — 2026-10-27

Patch. App versions: **web 1.4.6**, **admin 1.24.0**, **seeder 1.4.2**.

### Changed

- **The spectrum is waves, not one hairline.** «الطيف» now draws four layered
  traces of the time-domain signal — different smoothing, gain and phase per
  layer — so it reads as 3–5 moving waves that grow and shrink instead of a
  single line pinned to the floor.
- Waves is the default shape (`ribbon` keeps its stored key; the label is now
  «موجات»). Bars and peaks keep their gamma lift and throttle from 1.5.5.

## 1.5.5 — 2026-10-27

Patch. App versions: **web 1.4.5**, **admin 1.24.0**, **seeder 1.4.2**.

### Changed

- **The spectrum is legible at ordinary levels.** Bars and peaks lift the analyser
  value by a gamma (0.65) before it becomes pixels, so a normal voice reads at
  half height instead of a hairline; the floor bar is 3 px.
- **Throttled, not twitchy.** Bars rise fast (0.5) and fall slowly (0.14); the
  ribbon follows a smoothed loudness with the same asymmetry, so quiet passages
  keep a readable shape without per-frame jitter.
- The desktop horizon draws at 90 % ink instead of 70 %.

## 1.5.4 — 2026-10-27

Patch. App versions: **web 1.4.4**, **admin 1.24.0**, **seeder 1.4.2**.

### Changed

- The stream source is named by transport, not by prose: **`P2P`**, **`HTTP`**, and
  **`P2P + HTTP`** when both are feeding the torrent. `waiting` still reads
  «بانتظار الأقران» because it is a state, not a source.

## 1.5.3 — 2026-10-27

Patch. App versions: **web 1.4.3**, **admin 1.24.0**, **seeder 1.4.2**.

### Fixed

- **The source said "من الخادم" with peers connected.** The web seed is never
  removed once added, so the label was pinned to it. There is now a fourth state,
  «الأقران والخادم», for a torrent fed by both — which is the normal case after
  a slow first peer.
- **`.torrent` files were cached for a year as immutable.** A corrected announce
  list was masked by the CDN (`cf-cache-status: HIT`) and clients parsed a broken
  file. They are now `no-cache`, and the client requests
  `/torrents/<hash>.torrent?v=<version>` so a fix always busts the cache.
- Announce lists in the served torrents were rewritten to the seven trackers that
  answer; the compose-internal `tracker:8083` no longer leaks into a file the
  browser downloads.

## 1.5.2 — 2026-10-27

Patch. App versions: **web 1.4.2**, **admin 1.24.0**, **seeder 1.4.1**.

### Fixed

- `wss://tracker.fastcast.nz` no longer resolves; it left the browser announce
  list, which now carries only the project tracker and two public WebSocket
  trackers that answer.

## 1.5.1 — 2026-10-27

Patch. App versions: **web 1.4.1**, **admin 1.24.0**, **seeder 1.4.1**.

### Fixed

- **The Itqan importer crashed when the seeder was running.** The one-shot client
  asked for port 6881, which the node already holds; uTP answered
  `UTP_ECONNRESET` before the `.torrent` was written. It now takes an ephemeral
  port and leaves DHT, LSD and uTP discovery to the node.
- **Dead trackers removed.** `wss://tracker.btorrent.xyz` answers connection
  refused and is gone from the browser list; fourteen long-dead UDP/WS trackers
  left the node list. The project's own tracker now leads the browser announce
  list.

### Notes

- Deploy: rebuild `web`; recreate `seeder` on the `seeder-v1.4.1` image.

## 1.5.0 — 2026-10-27

Repo release. App versions: **web 1.4.0**, **admin 1.24.0**, **seeder 1.4.0**.

### Added

- **Catalogue-owned roster.** `reciters.published` decides what the player shows;
  `GET /api/public/reciters` returns only published rows and now carries their
  `id`. The admin console gets a publish switch, so curation no longer needs a
  deploy.
- **HTTP fallback inside WebTorrent.** After 8 s with zero peers the client adds
  `https://<origin>/media/` as a BEP19 web seed. Pieces are verified against the
  torrent hashes, stored, uploaded to other peers, and peers are used in parallel
  if they appear. The `<audio>` element never changes source.
- **`/media` on the web container.** `seed_downloads` is mounted read-only and
  served by nginx with `try_files … =404` and `limit_rate 1m`, matching the path
  WebTorrent builds (`<folder>/<NNN>.mp3`).
- **Stream sheet truth.** It now reports the live source (peers / server /
  waiting) and, for the current surah, whether the fallback exists — one cached
  `HEAD` per surah opened.
- **Desktop "quiet stage".** On ≥ 1024 px: no bottom sheets and no hamburger.
  Lists open as a 360 px panel docked to the reading edge, non-modal, the stage
  re-centres beside it, and the list can be **pinned** so picking a reciter keeps
  it open. Four-word navigation in the header, a 160 px spectrum horizon, and a
  1 px floor line that stays when paused.
- **Keyboard shortcuts on desktop** — `Space`, `←/→` (15 s), `↑/↓` (surahs), `R`,
  `S`, `M`, `?`, `Esc`. Registered only for wide layouts with a fine pointer,
  ignored while typing, with a first-visit hint and a `?` panel on demand.
- **Itqan import for seeders** (`apps/seeder/import-itqan.mjs`): API key plus
  `X-Client-Name`/`X-Client-Version`, the 114-track truncation guard, a real disk
  quota check, size verification and an overwrite guard.
- **`docs/STREAMING.md`**: the full flow, cold start, the no-peer path, MP3
  range streaming, failure modes and what is deliberately absent.
- Meta description, canonical URL, Open Graph/Twitter tags, and preloads for the
  two Arabic font subsets.

### Changed

- **Riwaya is data.** `Hafs`, `Warsh`, `Qalon`, `unknown` — there is no code-side
  default to `Hafs`; the code table and the seeder import no longer invent one.
- **The web has no reciter list in its bundle.** Rows come from the catalogue and
  the last good payload is cached in `localStorage`; an outage costs freshness,
  not playback.
- `APP_VERSION` is read from `package.json`; one version string to bump.
- Paused playback hides the spectrum entirely.
- About, Privacy and Settings get a 700 px measure and more air on desktop.

### Fixed

- Duplicate reciters (Maher twice, Husary three times, a stale Wadih hash that
  came back from the dead) — one row per person, straight from the catalogue.
- The service worker no longer claims `/media`; 206 responses are not cacheable
  and a cached whole file would have poisoned range requests.
- An empty or unreachable roster says so with a retry instead of looping a
  torrent error.
- The seeder importer refuses an existing folder a live torrent is serving, and
  it checks quota and free space before downloading.
- The footer's two name rows no longer overflow their container.

### Notes

- **Deploy order:** admin API → data step (unpublish the twelve, publish the
  eight, set riwaya) → web → import the two Itqan recitations → publish them.
- Itqan licensing is still unresolved; rights remain with the reciters and
  publishers, and the release does not claim otherwise.
- `/media` serves the seeder in the same compose stack (the primary node), not
  the whole fleet.
- Inline snapshot of the earlier release: repo `1.4.0` / web `1.3.5` /
  admin `1.23.2` / seeder `1.3.3`.
