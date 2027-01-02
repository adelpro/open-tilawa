# Open Tilawa web app

<p align="center">
  <img src="public/images/icon.png" alt="Tilawah" width="260">
</p>

Vite + React 19 SPA, deployed as a Cloudflare Worker with Static Assets. Two
things make it unusual, and both live in the service worker: it is an
installable PWA, and it streams Quran recitations out of a WebTorrent swarm
through the same worker.

Repo-wide architecture lives in [docs/architecture/overview.md](../../docs/architecture/overview.md)
and [streaming.md](../../docs/architecture/streaming.md); provider adapters and
the static `/p2p-index/` are covered in
[adapters-and-index.md](../../docs/architecture/adapters-and-index.md).

## Build

```bash
npm ci --ignore-scripts   # Node 22 for tests/build (--experimental-strip-types)
npm run dev               # http://localhost:3000 (service worker enabled in dev)
npm run type-check        # tsc --noEmit
npm test                  # node:test with type stripping
npm run build             # tsc && vite build + scripts/prerender.mjs -> dist/
npm run preview           # serve dist/
npm run check             # post-deploy check (scripts/check-deployed.mjs)
```

`npm run build` emits `dist/sw.js` plus `dist/workbox-*.js`, then runs
`scripts/prerender.mjs` to write the prerendered HTML pages, `sitemap.xml`,
`robots.txt`, `llms.txt`, `404.html`, `site-version.json` and
`purge-urls.txt` into `dist/`. The WebTorrent bundle is **not** bundled by
Vite: `public/webtorrent.min.js` is a vendored copy of
`webtorrent@3.0.21/dist/webtorrent.min.js`, loaded at runtime by
`src/components/audio-engine.tsx` (`import("/webtorrent.min.js")`).

## One service worker, two jobs

A browser allows **one** service worker per scope, and the app needs scope `/`
for both jobs:

| Job | Code | Requests it answers |
|---|---|---|
| PWA | `src/sw.js` (Workbox precache + SPA navigation route) | navigations, precached assets, immutable `/data/`, `/fonts/` |
| WebTorrent streaming | `src/service-worker/webtorrent.js` | `/webtorrent/<infoHash>/<path>` |

They are merged in `src/sw.js`, which imports the WebTorrent fragment **first**
so its listener gets the first chance to respond. They never claim the same
request: WebTorrent matches only `/webtorrent/*`, Workbox matches only precached
URLs, navigations and the static cache routes.

`src/service-worker/webtorrent.js` is a verbatim copy of
`webtorrent@3.0.21/dist/sw.min.js` (minus its sourcemap comment). It relays each
`/webtorrent/*` request to a window client over a `MessageChannel`; the page
streams the requested byte range back, so `<audio>` sees an ordinary 206
response and can seek.

Do not replace it with a hand-written handler: the keepalive/cancel/`STREAM`
message protocol has to match what `client.createServer()` expects in the page.

## Streaming path

1. `src/utils/sw-registration.ts` registers the app worker at startup
   (`/dev-sw.js?dev-sw` with `type: 'module'` in dev, `/sw.js` in production)
   and reloads once when a new worker takes control.
2. `src/utils/webtorrent-client.ts` — one `WebTorrent` client per page
   (module-level singleton). In parallel it resolves the RTC config
   (`resolveRtcConfig()` fetches `GET /api/turn-credentials` with a 2.5 s
   timeout and falls back to public STUN) and waits for the worker
   (`whenWorkerReady()`). When a registration is active it calls
   `client.createServer({ controller: registration })`; that must happen
   **before** any torrent is added (`createServer` throws `server already
   created` on a second call, and `file.streamURL` throws `No server created`).
   `uploadLimit` is `-1` (unlimited) unless the sharing preference is off;
   `applySharing()` updates it live.
3. `src/utils/torrent-session.ts` — one torrent session per infohash with a
   serialized queue. `src/hooks/use-torrent.ts` attaches to it: metadata comes
   from `reciter.torrentUrl` (or `/torrents/<infohash>.torrent`), fetched as a
   blob and added with `{ deselect: true }`, so unselected surahs are not
   downloaded in the background; it falls back to the magnet on fetch/add
   error. Only `.mp3` files are listed, sorted by surah number. If the torrent
   has no embedded `url-list`, `shouldAddWebSeed()` adds the explicit
   `webSeedUrl` after a grace period (2.5 s from adapters, 8 s default).
4. `src/components/audio-engine.tsx` — the only `<audio>` element. It selects
   the current surah file, deselects the previous one, and sets `audio.src` via
   `choosePlaybackSource()`: normally `file.streamURL`
   (`/webtorrent/<infoHash>/<file path>`), or the direct web-seed URL when
   there is no streaming server / worker controller (`nostream`) or after a
   media error code 4 (`afterDrop`). On other audio errors it switches to
   `reciter.alternates[0]` when available. Because the worker is the server,
   the app requires a secure context (HTTPS, or localhost in development).

`file.streamURL` looks like `/webtorrent/<infoHash>/<file path>`. Audio pieces
are 512 KiB SHA-1-verified and come from the BEP 19 HTTP web seed (`url-list`,
Fanar R2 / MP3Quran CDN) and/or WebRTC peers over STUN / Cloudflare Realtime
TURN. `installWebSeedFetchSanitizer()` in `src/utils/webseed.ts` strips
WebTorrent's Node-only `Cache-Control` and `user-agent` headers on `range`
requests before the bundle loads, because strict R2/S3 CDNs reject them at
CORS preflight.

## Cloudflare Worker (production)

Production is deployed from `wrangler.jsonc` as a Cloudflare Worker with Static
Assets (Git integration on `main`, root `apps/web`):

- `assets.directory = "./dist"` serves the built SPA, prerendered pages, and `/p2p-index/` catalogue/torrents; `not_found_handling = "single-page-application"`.
- `run_worker_first = ["/api/*"]` routes API requests to `worker/index.ts`.
- `GET /api/turn-credentials` mints ephemeral Cloudflare Realtime TURN
  credentials using `TURN_KEY_ID` and `TURN_KEY_API_TOKEN` (`Cache-Control:
  no-store`). Same-origin requests plus allowlisted extension origins
  (`chrome-extension://…` for Chrome/Edge/dev builds, and `moz-extension://`
  with `X-Tilawah-Client: companion`) are accepted; with secrets unset it
  returns `200 {"iceServers":[]}` and clients fall back to public STUN.
- `/api/fanar/*` is an optional key-injecting proxy to the Fanar API
  (`FANAR_API_KEY`, cached 300 s, `Access-Control-Allow-Origin: *`); the web
  bundle does not call it unless `VITE_FANAR_API_URL=/api/fanar`.

## Routing and prerender

`src/routes.ts` (`ROUTE_TABLE`) is the only path registry; the router
(`src/hooks/use-route.ts`, `popstate` + `pushState`), the prerender script and
the tests all read it. Routes: `/`, `/listen/{release}/{n}-{surah}` (noindex),
`/reciters`, `/reciters/{slug}`, `/about`, `/privacy`, `/seed`, `/extension`,
and SPA-only `/account`, `/settings`, `/favorites`, `/recent`, plus `/404`.
Arabic keeps the bare path; English lives under `/en` (`LOCALE_PREFIX` in
`routes.ts` is the only copy of that rule). Prerender writes both language trees
with hreflang/canonical metadata, a sitemap of Arabic indexable URLs (English
twins canonicalise to Arabic), JSON-LD (`src/utils/schema.ts`) and `/llms.txt`.
`/surahs` is a panel, not a route.

## Screens and state

- `src/App.tsx` switches on the parsed route: `RecitersPage`, `ReciterPage`,
  `AboutPage`, `SeedPage`, `ExtensionPage`, `PrivacyPage`, `SettingsPage`,
  `NotFoundPage`, and `PlayerPage` for `/` and `/listen/*`. `TopBar`,
  `NavSheet`, `AccountSheet` and `AudioEngine` sit beside the routed page.
- `src/app/player-page.tsx` is the player surface (reciter line, surah name,
  scrubber, transport, stream sheet entry). `src/components/audio-engine.tsx`
  is the only `<audio>` element, mounted beside the page; it owns the torrent
  session and the playhead.
- `src/components/sheet.tsx` and the `account/` sheets are on native
  `<dialog>` (focus trap, backdrop, Escape and focus return come from the
  platform). `src/utils/sheet-layer.ts` keeps sheet history separate from route
  history.
- `src/hooks/use-persistence.ts` — local state v3 under `tilawah:v3`
  (`src/utils/storage-keys.ts`), grouped into positions and settings; migrates
  `tilawah:v2`, v1 `tilawa:state`/`tilawa:progress:*` and copy-forward
  migrates legacy `open-tilawa:*` keys once at boot (`src/main.tsx`). Position
  writes are debounced and flushed on pause/surah change/unload.
- Accounts and sync use Gun (SEA keypair rings, favourites, settings,
  recentlyViewed) — see
  [docs/architecture/accounts/07-where-accounts-live.md](../../docs/architecture/accounts/07-where-accounts-live.md)
  and [GUN_MULTI_DEVICE_SYNC.md](../../docs/architecture/accounts/GUN_MULTI_DEVICE_SYNC.md).
- Follow-along word timings are **not wired in v2** (no timing source; the
  legacy `/api/public/timings/` route does not exist) — see
  [docs/architecture/follow-along.md](../../docs/architecture/follow-along.md).
- Telemetry: the client batcher exists (`src/utils/telemetry.ts`) but
  `VITE_TELEMETRY_URL` is unset and the Worker has no ingest route, so
  `VITE_TELEMETRY_ENABLED` is a dormant gate in this tree.
- Fonts are self-hosted (`public/fonts`, generated `src/app/fonts.css`):
  IBM Plex Sans Arabic 400/600, SIL OFL 1.1 (see `public/fonts/OFL.txt`).
- The visual system is documented in [`DESIGN.md`](../../DESIGN.md).

## nginx (legacy v1 container config)

`nginx.conf` and `Dockerfile` are unused by the v2 Worker deployment (kept
from the retired self-hosted edge; `test/nginx.test.ts` still references them).
If you ever run the old container config, three rules matter:

- `location = /sw.js` — `no-cache`, because a cached worker stays pinned to an
  old version.
- `location ~* ^/workbox-[^/]+\.js$` — `no-cache` for the worker's runtime chunk.
- `location /webtorrent/ { return 404; }` — these URLs are answered by the
  worker; fail instead of returning the SPA shell.

## Updating WebTorrent

The npm dependency, the page bundle, and the worker fragment must stay on the
same version:

```bash
npm install webtorrent@<version>
cp node_modules/webtorrent/dist/webtorrent.min.js public/webtorrent.min.js
head -n 1 node_modules/webtorrent/dist/sw.min.js > /tmp/sw.js   # drop the sourcemap line
# paste the existing header comment back on top of /tmp/sw.js into
# src/service-worker/webtorrent.js
```

Then rebuild and re-check streaming. Keep `public/webtorrent.min.js` unmodified
from upstream — the BEP 19 CORS preflight header sanitizer runs at runtime via
`installWebSeedFetchSanitizer()` in `src/utils/webseed.ts` before the bundle
loads.

## Verifying streaming and deploys

1. DevTools → Network, filter `/webtorrent/`.
2. Play a surah: expect `206`, a `Content-Range` header, and playback starting
   while `torrent.progress` is far below 100%.
3. Seek to the middle: another `206` at the new offset, still playing.
4. After a web deploy, purge the Cloudflare cache and run `npm run check`
   (`scripts/check-deployed.mjs`: reads `<audio>` src and the sitemap; needs
   `PLAYWRIGHT_MODULE` or `CHROME_PATH`) and
   `python3 scripts/sitemap-audit.py`. Run in a fresh browser context — a
   cached Service Worker can serve the previous build. See
   [docs/operations/releasing.md](../../docs/operations/releasing.md).

## Known limits

- `clientsClaim()` + `skipWaiting()` mean a deploy can activate a new worker
  mid-session; an in-flight stream is interrupted and resumes after reload.
- The worker's `ReadableStream` is cancelled if the page is backgrounded long
  enough to be frozen; playback restarts from the last buffered position.
- iOS Safari needs HTTPS and a first-load navigation before the worker controls
  the page; the very first play on a fresh origin may show the streaming error
  and its retry button.
- No Service Worker controller (first load, in-app WebViews) uses the direct
  `/webtorrent`-less web-seed fallback rather than the P2P stream.
