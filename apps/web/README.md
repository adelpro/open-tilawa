# Open Tilawa web app

Vite + React SPA. Two things make it unusual, and both live in the service
worker: it is an installable PWA, and it streams Quran recitations out of a
WebTorrent swarm through the same worker.

## Build

```bash
npm install
npm run dev      # http://localhost:3000 (service worker enabled in dev)
npm run build    # tsc && vite build -> dist/
npm run preview  # serve dist/
```

`npm run build` runs `tsc && vite build`, emitting `dist/sw.js` plus `dist/workbox-*.js`, and then runs `scripts/prerender.mjs` to prerender static routes into `dist/`. The WebTorrent
bundle is **not** bundled by Vite: `public/webtorrent.min.js` is a vendored copy
of `webtorrent@3.0.21/dist/webtorrent.min.js`, loaded at runtime by
`src/components/torrrent.tsx` (`import("/webtorrent.min.js")`).

## One service worker, two jobs

A browser allows **one** service worker per scope, and the app needs scope `/`
for both jobs:

| Job | Code | Requests it answers |
|---|---|---|
| PWA | `src/sw.js` (Workbox precache + SPA navigation route) | navigations, precached assets |
| WebTorrent streaming | `src/service-worker/webtorrent.js` | `/webtorrent/<infoHash>/<path>` |

They are merged in `src/sw.js`, which imports the WebTorrent fragment **first**
so its listener gets the first chance to respond. They never claim the same
request: WebTorrent matches only `/webtorrent/*`, Workbox matches only precached
URLs and navigations.

`src/service-worker/webtorrent.js` is a verbatim copy of
`webtorrent@3.0.21/dist/sw.min.js` (minus its sourcemap comment). It relays each
`/webtorrent/*` request to a window client over a `MessageChannel`; the page
streams the requested byte range back, so `<audio>` sees an ordinary 206
response and can seek.

Do not replace it with a hand-written handler: the keepalive/cancel/`STREAM`
message protocol has to match what `client.createServer()` expects in the page.

## Streaming path

1. `src/utils/webtorrent-client.ts` — one `WebTorrent` client per page
   (module-level singleton). It registers the worker — `/dev-sw.js?dev-sw` with
   `type: 'module'` in dev, the built `/sw.js` in production — waits for
   `navigator.serviceWorker.ready`, then calls `client.createServer({ controller })`.
   Both steps must happen **before** any torrent is added:
   `createServer` throws `server already created` on a second call, and
   `file.streamURL` throws `No server created`. Registration lives here rather
   than in `vite-plugin-pwa`'s auto-inject because `createServer` needs the
   `ServiceWorkerRegistration` object. In parallel with `whenWorkerReady()`, `resolveRtcConfig()` fetches ephemeral Cloudflare Realtime TURN credentials from `GET /api/turn-credentials` (with STUN fallback on timeout or error).
2. `src/hooks/use-torrent.ts` — adds the torrent with `{ deselect: true }`, so
   the 114-surah torrent does not download itself in the background. Only the
   torrent is owned by the hook; it is destroyed on unmount/reciter change, the
   client is not.
3. `src/components/audio-engine.tsx` — `audio.src = file.streamURL` and
   `file.select()` for the current surah, `deselect()` on the previous one. The
   element never points at a remote file: the HTTP fallback is the BEP 19 `url-list` CDN web seed embedded in each `.torrent` under `/p2p-index/torrents/` (512 KiB SHA-1-verified pieces fetched via HTTP `206` byte ranges, shared across WebRTC peers over STUN / Cloudflare Realtime TURN).

`file.streamURL` looks like `/webtorrent/<infoHash>/<file path>`. Because the
worker is the server, the app requires a secure context (HTTPS, or localhost in
development).

## Cloudflare Worker (production)

Production is deployed from `wrangler.jsonc` as a Cloudflare Worker with Static Assets:

- `assets.directory = "./dist"` serves the built SPA, prerendered pages, and `/p2p-index/` catalogue/torrents.
- `run_worker_first = ["/api/*"]` routes API requests to `worker/index.ts`.
- `GET /api/turn-credentials` mints ephemeral Cloudflare Realtime TURN credentials using the `TURN_KEY_ID` and `TURN_KEY_API_TOKEN` runtime secrets (`Cache-Control: no-store`).

## nginx (legacy local container config)

`nginx.conf` has three rules that matter:

- `location = /sw.js` — `no-cache`. A cached worker stays pinned to an old
  version and keeps streaming with stale code.
- `location ~* ^/workbox-[^/]+\.js$` — `no-cache` for the worker's runtime chunk.
- `location /webtorrent/ { return 404; }` — these URLs are answered by the
  worker. If one ever reaches nginx (worker not active yet), fail instead of
  returning the SPA shell.

The generic `\.(js|css|...)$` block caches assets for a year, which is why the
exact-match worker rules must come first.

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

Then rebuild and re-check streaming. Keep `public/webtorrent.min.js` completely
unmodified from upstream — BEP 19 CORS preflight header sanitization (stripping
WebTorrent's `Cache-Control` and `user-agent` headers on `range` requests) is
applied at runtime via `installWebSeedFetchSanitizer()` in
`src/utils/webseed.ts` before the bundle loads.

## Verifying streaming

1. DevTools → Network, filter `/webtorrent/`.
2. Play a surah: expect `206`, a `Content-Range` header, and playback starting
   while `torrent.progress` is far below 100%.
3. Seek to the middle: another `206` at the new offset, still playing.
4. A torrent whose peers are TCP/UDP only will stay slow — browsers connect to
   WebRTC peers, plus HTTP web seeds (`ws=`) when the magnet has them.

## Known limits

- `clientsClaim()` + `skipWaiting()` mean a deploy can activate a new worker
  mid-session; an in-flight stream is interrupted and resumes after reload.
- The worker's `ReadableStream` is cancelled if the page is backgrounded long
  enough to be frozen; playback restarts from the last buffered position.
- iOS Safari needs HTTPS and a first-load navigation before the worker controls
  the page; the very first play on a fresh origin may show the streaming error
  and its retry button.

## The player screen

The site is one screen. There is no router, no shell, no queue column: the page
*is* the player, and the surah and reciter lists are bottom sheets over it. The
design source of truth is [`DESIGN.md`](../../DESIGN.md) at the repo root.

- `src/app/player-page.tsx` — the whole surface: reciter line, surah name,
  scrubber, five transport controls, one line of error text when a torrent
  cannot start.
- `src/components/audio-engine.tsx` — the only `<audio>` element, mounted beside
  the page. It owns the torrent session and the stored position, nothing else.
- `src/components/sheet.tsx` — both lists, on native `<dialog>` (focus trap,
  backdrop, Escape and focus return come from the platform).
- `src/hooks/use-player-nav.ts` — the only path from "play this surah" to a
  state change; previous/next clamp at 1 and 114 instead of wrapping.
- `src/hooks/use-persistence.ts` — `open-tilawa:v2` (per-reciter positions) plus
  a migration from the v1 `tilawa:state` / `tilawa:progress:*` keys. Cold start
  restores the last reciter and surah, paused, and never autoplays.
- Fonts are self-hosted (`public/fonts`, generated `src/app/fonts.css`): IBM Plex
  Sans Arabic 400/600 only, SIL OFL 1.1 (see `public/fonts/OFL.txt`).

Run the logic tests with `npm test` (node:test, no extra dependencies).
