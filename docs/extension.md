# Tilawah Companion (browser extension)

<p align="center">
  <img src="../apps/extension/store/icon-128.png" alt="Tilawah Companion icon" width="96">
</p>

`apps/extension` is an optional **opt-in P2P booster** for Chrome, Edge and
Firefox (`2.0.0`). It keeps chosen or followed recitations in the browser's
Origin Private File System (OPFS) and seeds verified 512 KiB pieces over WebRTC
while the browser runs — no account, no daemon, no tab left open. It is not a
player: playback still happens at `https://tilawah.cc`.

Store listings:

- Chrome — <https://chromewebstore.google.com/detail/tilawah-companion/jfbadgomkkhmemefgckcadjfoldojekk>
- Edge — <https://microsoftedge.microsoft.com/addons/detail/tilawah-companion/nolphcjcahcbkkiohdkdmkkcdableoom>
- Firefox — <https://addons.mozilla.org/firefox/addon/tilawah-companion/>

## Store screenshots

| | |
|---|---|
| ![The reciter list — the Quran closer to you](../apps/extension/store/screens/branded/01.png) | ![Picker — choose what is kept](../apps/extension/store/screens/branded/02.png) |
| ![Settings — you set the limits](../apps/extension/store/screens/branded/03.png) | ![About — privacy without an account](../apps/extension/store/screens/branded/04.png) |

These four 1280×800 slides are the 0.2.x store art (`store/shots.json`,
composed by `capture-flow` and `scripts/brand-shots.mjs`). Raw UI captures live
in `store/screenshots/`; `npm run screenshots` regenerates them from a fresh
`.output/chrome-mv3` build.

## What it holds and shares

- Reads `https://tilawah.cc/p2p-index/catalogue.json` (static, regenerated
  weekly by the web repo's workflow) once a day.
- Fetches `https://tilawah.cc/p2p-index/torrents/<infohash>.torrent` for held
  reciters. Audio arrives from the torrent's BEP 19 `url-list` (Fanar R2 /
  MP3Quran CDN) over HTTP Range; the same sanitizer as the web app
  (`src/lib/webseed-sanitizer.ts`) strips Node-only CORS headers before the
  bundled WebTorrent loads.
- Persists pieces in OPFS. If the browser lacks OPFS/File System Access,
  `supportsPersistentStore()` refuses to add torrents rather than silently
  downloading into memory.
- Seeds to listeners via `browser.runtime.sendMessage` / the site's
  `tilawah:play` notice; see [Modes](#modes-and-defaults).

## Modes and defaults

Settings live in `browser.storage.local` under
`tilawah-companion.settings.v1` and are parsed by `parseSettings()`
(`src/lib/settings.ts`) — garbage never becomes a real value.

| Setting | Default | Notes |
|---|---|---|
| `mode` | `follow` | `manual` / `follow` / `mixed` |
| `followCap` | `2` | max follow rows; `0` disables following |
| `maxReciters` | `3` | manual cap, 1–12 |
| `maxDiskGb` | `6` | decimal GB budget; `0` = no limit |
| `uploadMbps` | `1` | sent to WebTorrent as bytes/s (`× 125000`); `0` = no upload |
| `pauseOnBattery` | `true` | below 20% on battery (`BATTERY_FLOOR`) |
| `pauseOnMetered` | `true` | metered / Save-Data connection |
| `schedule` | `null` | `{ from, to }` hours; wraps midnight |
| `paused` | `false` | user pause |

**Modes:**

- **Follow** — whatever plays on `tilawah.cc` is added to the follow list,
  newest first. The oldest follow row gives way at the cap or disk budget.
  Manual picks are never evicted, nor is the reciter playing right now.
- **Mixed** — the manual list you ticked stays untouched; a follow list rotates
  beside it under its own cap.
- **Manual** — only what you tick. Play notices on `tilawah.cc` change nothing.

**Gates:**

- Manual adds go through `planSelection()` (`src/lib/selection.ts`): count first
  (`maxReciters`), then disk (`planStorage()`). Over the cap it refuses and
  names what to remove — it never deletes anything to make room.
- The run gate is `shouldRun()` (`src/lib/limits.ts`): paused → battery →
  metered → schedule. `null` device answers (Firefox has neither Battery Status
  nor Network Information APIs) mean "cannot tell", and the engine runs.

## How the site talks to the extension

- **Chrome/Edge:** `externally_connectable.matches = ['https://tilawah.cc/*']`.
  The site sends `{ type: 'tilawah:play', infohash, slug, name, nameAr }` with
  `chrome.runtime.sendMessage(id, message)` (fire-and-forget; ids in
  `apps/web/src/constants/companion.ts`). The extension accepts only a 40-hex
  `infohash` from origin `https://tilawah.cc`.
- **Firefox:** web pages cannot use `externally_connectable`. The MV2 build adds
  one content script, `src/entrypoints/firefox-bridge.content.ts`, matching only
  `https://tilawah.cc/*`; it listens for the same `window.postMessage` object and
  forwards it to the background. It reads no DOM, tabs or history. Chrome/Edge
  MV3 packages ship **zero** content scripts (enforced by
  `scripts/audit-manifest.mjs`).
- The web app also `window.postMessage`s the notice on every origin; Firefox's
  bridge is the receiver.

Background handling (`src/entrypoints/background.ts`): validates origin and
shape, respects `manual` mode, fetches/caches the catalogue for 10 minutes,
applies `followAdd()`, saves the held list, removes evicted torrents from the
engine and runs `tick()`. Unknown hashes are silence, never an error shown to
the page.

## Architecture

| Piece | Where | Role |
|---|---|---|
| Background | `src/entrypoints/background.ts` | Clock (`TICK` 30 min, `PAINT` 1 min), run gate, counters, daily catalogue sync, badge, all UI answers |
| Hosts | `src/hosts/{chrome-offscreen,firefox-host}.ts` | Chrome MV3: engine in an **offscreen document** (`WEB_RTC`). Firefox MV2: persistent background page. Falls back to the background if `chrome.offscreen` is missing |
| Engine | `src/lib/engine.ts` | The only network code: WebTorrent client, OPFS store, upload throttle, `stateFor()` |
| Messages | `src/lib/messages.ts` | `EngineRequest` background→host (`state:device` is also accepted — the guard must not drop it) and `UiRequest` UI→background |
| Pure policy | `src/lib/{follow,selection,storage-plan,limits,badge,sync,catalogue,new-reciter,settings}.ts` | Tested without a browser |
| RTC | `src/lib/rtc-config.ts` | `resolveExtensionRtcConfig()` GETs `https://tilawah.cc/api/turn-credentials` (`X-Tilawah-Client: companion`, 2.5 s timeout); falls back to public STUN |

The engine uses the bundled WebTorrent build (`web-torrent-bundle.ts`) — no
remote code. Upload cap is `MB/s` converted to bytes/s; the day boundary for
"uploaded today" resets at local midnight.

### Catalogue sync and notifications

`syncRoster()` checks `https://tilawah.cc/p2p-index/catalogue.json` at most once
per 24 h. The **first answer is the baseline**: a fresh install is never told
twelve reciters just arrived. Later diffs report added, replaced and
unpublished rows — one notification per batch (not one per reciter) — and a
pending count in the popup, zeroed when the picker renders the strip. Sync never
adds or removes a held reciter on its own.

### Badge

Four colours only — green (seeding), blue (downloading), grey (idle), red
(error) — never a number. The tooltip carries the sentence; a single space is
the badge text so Chromium paints the dot.

### Permissions

Manifest (`wxt.config.ts`): `storage`, `unlimitedStorage`, `alarms`,
`notifications`, and `offscreen` on MV3 only; host permission
`https://tilawah.cc/*`; Firefox `data_collection_permissions` required `none`.
No `tabs`, `history`, `<all_urls>` or page-reading content scripts.
`npm run audit` fails if the built manifests diverge from the allowlist or the
version in `package.json`.

## Privacy and terms

`src/lib/legal.ts` is the single source (Arabic first, English second) for:

- the About screen inside the extension (`src/components/legal-block.tsx`), and
- the Pages copies `site/privacy.html` and `site/terms.html`, generated by
  `npm run site` (`scripts/build-site.mjs`).

They are published by `.github/workflows/extension-pages.yml` (GitHub Pages,
from `apps/extension/site` only) at
`https://adelpro.us.kg/open-tilawa/{privacy,terms}.html` (GitHub Pages URL
redirects there). The extension contacts only: `tilawah.cc` (catalogue,
torrents, TURN credentials), the upstream CDN in each torrent's `url-list`, the
WebSocket trackers listed in the torrent, and Cloudflare Realtime STUN/TURN.
No account, persistent identifier, analytics or ads.

## Build, test and publish

```bash
cd apps/extension
npm ci                      # Node 22
npm run compile             # tsc --noEmit
npm test                    # vitest, 17 test files
npm run build               # .output/chrome-mv3
npm run build:firefox       # .output/firefox-mv2
npm run audit               # manifest permission/version allowlist
npm run zip                 # .output/tilawah-companion-<version>-chrome.zip
npm run zip:firefox         # .output/tilawah-companion-<version>-firefox.zip
npm run site                # regenerate site/{privacy,terms}.html from legal.ts
```

- `TILAWAH_DEV_KEY=1 npm run build` pins an unpacked dev build to Chrome id
  `opbhejfgfikjgnckojangiodobblkjfi` (the site targets it from
  `staging.tilawah.cc` only). **Never set it for store packages.**
- Store ids live in `apps/extension/src/constants/brand.ts`; the Worker's TURN
  allowlist is in `apps/web/worker/index.ts` (`COMPANION` origins).
- Publishing, listing copy and reviewer notes:
  [apps/extension/store/DEPLOY-GUIDE.md](../apps/extension/store/DEPLOY-GUIDE.md).
  `store/listing-en.md`, `store/store-fields.md` and `store/edge.md` are the
  English copy; `listing-ar.md` / `fields-ar.md` are Arabic and go through the
  uslub gate before editing.
- `npm run probe` needs a real browser; old probe results are archived at
  [archive/v1/extension/PROBES.md](archive/v1/extension/PROBES.md).

## Known gaps

- `src/lib/i18n.ts` welcome copy still says the add-on "starts mixed" and
  "nothing is downloaded without you", while `DEFAULTS.mode` is `follow`. The
  Arabic line needs a uslub pass before it is edited; the popup's first-run card
  and the settings screen already present the real modes.
- `apps/extension/package-lock.json` still records `0.2.7` while
  `package.json` and `wxt.config.ts` are at `2.0.0`; fix it on the next version
  bump (and keep `version_name` in step with `package.json` — `audit` checks).
- Store docs `store/README.md` and `store/RELEASE.md` describe the 0.2.x
  submission round and are archived under `docs/archive/v1/extension/store/`.
