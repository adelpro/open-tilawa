# Tilawah v2 — Technical & Architectural Reference

This document is the complete technical guide to **Tilawah v2 (`2.0.0-alpha.1`)** on branch `tilawah-next` (preview host: `next.tilawah.cc`). It covers the architecture, BEP 19 WebTorrent streaming layer, modular per-API provider adapters, Settings persistence, automated P2P index syncing, environment variables, deployment topologies (Cloudflare Workers with Static Assets vs. parallel Docker), and the post-migration cutover checklist.

---

## 1. Overview & Versioning

Tilawah v2 removes the mandatory v1 backend stack (dashboard/admin API, local SQLite catalogue, backup bridge, Node seeder, `/media/` audio mirror, and TURN relay) and streams directly from upstream CORS-enabled Quran audio CDNs using **WebTorrent + BEP 19 HTTP WebSeeds**, coordinated by a single stateless WebSocket tracker.

### Parallel release strategy

While v2 is tested on `next.tilawah.cc`, the live v1 stack (`tilawah.cc`, `console.tilawah.cc`, `open-tilawa-seeder`, `open-tilawa-tracker`, `open-tilawa-backup-bridge`, `open-tilawa-turn`) remains untouched and running in parallel.

### Package version map (`docs/RELEASING.md`)

Prerelease progression: **`2.0.0-alpha.1` → `2.0.0-rc.1` → `2.0.0`**.

| Package | File | Version | Notes |
|---|---|---|---|
| Root `open-tilawa` | `package.json` | `2.0.0-alpha.1` | Repo release coordinate |
| `apps/web` | `apps/web/package.json` + `package-lock.json` | `2.0.0-alpha.1` | Imported directly by `src/constants/version.ts` (`APP_VERSION`) |
| `apps/admin`, `apps/seeder`, `apps/backup-bridge`, `apps/extension` | respective `package.json` | unchanged (`1.x` / `0.x`) | Untouched v1 / companion packages |

---

## 2. High-Level Architecture (v1 vs. v2)

### v1 (`tilawah.cc`) — Heavy self-hosted backend

```
Fanar API / MP3Quran
   │  (manual import script mirrors GBs of MP3s to disk)
   ▼
Home Server (open-tilawa)
   ├── admin-api / admin-web / admin-edge / SQLite / backup-bridge
   ├── seeder + seed_downloads (/media) + seed_torrents (/torrents)
   ├── coturn (TURN relay, public UDP range + DDNS cron)
   ├── tracker (WebSocket signaling)
   └── web (React/Vite SPA + merged Workbox/WebTorrent SW)
```

### v2 (`next.tilawah.cc`) — Thin static client + modular API adapters

```
Browser (React/Vite SPA + merged Workbox/WebTorrent SW)
   ├── Metadata & dynamic qualities ◄── Fanar API (api.cms.itqan.dev)
   │                                ◄── MP3Quran v4 (api.mp3quran.net/v4)
   ├── .torrent metadata (~30–65 KB) ◄── Native API field (when shipped)
   │                                 ◄── Static /p2p-index/torrents/<infohash>.torrent
   ├── Audio pieces (hybrid)
   │     ├── WebRTC peers ◄── wss://tracker.tilawah.cc (signaling only, ~50 MB RAM) + free STUN (+ optional turn.tilawah.cc booster)
   │     └── BEP 19 HTTP Range (206) ◄── Fanar R2 (storage.cms.itqan.dev)
   │                                 ◄── MP3Quran CDN (cdn.mp3quran.net)
   └── No admin API · No /media/ mirror · No Node seeder · No DB · TURN optional (never required)
```

### What `apps/web` dropped from `console.tilawah.cc`

- `src/hooks/use-reciters.ts` — removed `ADMIN_API` and legacy `toReciters` catalogue path; defaults to `fanar,mp3quran`.
- `scripts/prerender.mjs` — prerenders directly from `ADAPTER_REGISTRY` using local `public/p2p-index/*.json` on disk.
- `src/App.tsx` — telemetry is opt-in only when `VITE_TELEMETRY_URL` is explicitly configured.
- `src/services/follow-along/index.ts` — returns `null` when `VITE_ADMIN_API_URL` is unset (no hardcoded dashboard calls).
- `src/components/stream-sheet.tsx` — keeps the Wi-Fi footer icon and live P2P popup (`source`, `peers`, `down`, `up`, `downloaded`, `progress`, `files`), and removes the v1 `HEAD` fallback probe (`البديل` row) because upstream R2/CDN hosts are always-on.

---

## 3. BEP 19 WebSeed + WebTorrent Streaming Mechanics

### Why BEP 19 works with zero duplicate audio storage

**BEP 19 (HTTP/FTP WebSeed)** lets a standard `.torrent` file embed a `url-list` of HTTP base URLs outside the `info` dictionary. Inside WebTorrent, that HTTP origin behaves like an extra peer (`wire.type === 'webSeed'`):

1. **Instant metadata with zero peers:** The browser fetches the small `.torrent` file (~30–65 KB). All 114 surahs appear immediately even with zero peers online.
2. **Same-origin streaming via Service Worker:** `<audio src>` points at `file.streamURL` (`/webtorrent/<infohash>/<folder>/<file>`). The merged Workbox + WebTorrent service worker (`apps/web/src/sw.js`) answers byte-range requests with `206 Partial Content`, so playback starts on the first piece and seeking requests only missing pieces.
3. **Hybrid P2P + HTTP per piece:** WebTorrent requests blocks from WebRTC peers and the BEP 19 WebSeed concurrently. Every piece fetched over HTTP is verified against the `.torrent`'s SHA-1 hash, played, and re-seeded to other listeners.
4. **Immutable `infohash`:** `infohash = SHA-1(bencode(info))`. Both `url-list` and `announce-list` sit **outside** `info`. If a provider migrates to a new CDN later, the `infohash` and swarm identity remain identical as long as the MP3 bytes and relative filenames match.

### Verified browser CORS & `Range` compatibility

For a multi-file torrent, BEP 19 constructs `<url-list>/<info.name>/<file.path>`. Every audio host must return `204` on `OPTIONS` (`Access-Control-Allow-Headers: range`, `Access-Control-Allow-Origin: *`) and `206 Partial Content` on `GET` with `Range` (`Accept-Ranges: bytes`, `Access-Control-Expose-Headers: Content-Length, Content-Range, Accept-Ranges, ETag`).

| Provider | `url-list` base | `info.name` | File path | Live status |
|---|---|---|---|---|
| **Fanar API** (`storage.cms.itqan.dev`) | `https://storage.cms.itqan.dev/media/uploads/assets/{asset_id}/recitations/` | `{quality_id}` | `{surah:03}-{token}.mp3` or `001.mp3` | Verified (`204`/`206`, `ACA-Origin: *`) |
| **MP3Quran v4** (`cdn.mp3quran.net`) | `https://cdn.mp3quran.net/audio/{reciter_code}/` | `{riwaya_dir}` (e.g. `r1`) | `001.mp3` | Verified (`204`/`206`, `ACA-Origin: *`, `immutable`) |

### BEP 19 CORS preflight sanitizer (`installWebSeedFetchSanitizer`)

`webtorrent@3.0.21`'s internal `WebConn` sends both `"Cache-Control": "no-store"` and `"user-agent": "WebTorrent/..."` in `headers` on every BEP 19 HTTP Range request (`node_modules/webtorrent/lib/webconn.js`). Because those are non-safelisted headers, browsers send an `OPTIONS` preflight with `Access-Control-Request-Headers: cache-control, range, user-agent`:

- **MP3Quran (`cdn.mp3quran.net`):** returns `204` (`access-control-allow-headers: cache-control, range, user-agent`).
- **Fanar R2 (`storage.cms.itqan.dev`):** returns `204` for `range` alone, but rejects `cache-control` or `user-agent` with **`HTTP/2 403`**. Previously, that blocked `WebConn` at `t = 0 ms`, held `/webtorrent/*` open until the Service Worker's 5-second pull timeout fired, triggered `MEDIA_ERR_SRC_NOT_SUPPORTED` (`code = 4`), and fell back to `afterDrop` direct HTTP.

Rather than patching the vendored `apps/web/public/webtorrent.min.js` bundle (which gets overwritten on upstream upgrades), `installWebSeedFetchSanitizer()` in `src/utils/webseed.ts` wraps `self.fetch` right before `loadWebTorrent()` evaluates `/webtorrent.min.js` (which captures `const Se = self.fetch` once at module load). When a request carries `range` alongside `cache-control` or `user-agent`, the wrapper strips only those two headers while keeping `range: bytes=...` and `cache: 'no-store'` intact. Normal API calls without `range` are passed through by reference untouched, and any future R2/S3 provider with strict `AllowedHeaders: ["range"]` works automatically.

*(Upstream suggestion for Fanar: adding `"cache-control"` and `"user-agent"` to R2 CORS `AllowedHeaders` on `storage.cms.itqan.dev` lets external/unwrapped WebTorrent clients connect directly too, though Tilawah v2 does not depend on it.)*

### Startup behavior: BEP 19 WebSeed at `0 ms` vs. uncontrolled tab direct HTTP

- **Embedded `url-list` at `0 ms`:** When a `.torrent` carries `url-list`, WebTorrent attaches the HTTP WebSeed as soon as metadata parses. `adoptEmbeddedWebSeed()` in `hooks/use-torrent.ts` marks `webSeedAdded = true` immediately at `ready` so the UI never flashes `بانتظار الأقران` while pieces are already arriving over HTTP — downloading each byte once, verifying SHA-1, streaming to `<audio>`, and immediately seeding to peers.
- **Uncontrolled tabs / hard refreshes (`Ctrl+Shift+R`):** `registration.active` can be truthy while `navigator.serviceWorker.controller` is `null`. `hasStreamingServer()` in `utils/webtorrent-client.ts` now requires **both** `client._server` and `navigator.serviceWorker.controller`; when uncontrolled, playback starts immediately on `directURL` (`nostream`) instead of requesting `/webtorrent/*` and hitting the SPA fallback (`index.html`).
- **Fresh index manifests:** `src/sw.js` excludes `/p2p-index/` from Workbox's `StaleWhileRevalidate` runtime cache (alongside `/torrents/`) so updated `fanar.json` / `mp3quran.json` files take effect immediately after a sync.

### Key streaming-core files in `apps/web/src/`

| File | Responsibility |
|---|---|
| `types/reciter.ts` | Defines `ReciterSourceId = 'fanar' | 'mp3quran'`, `RecitationStyle`, and optional `source`, `torrentUrl`, `webSeedUrl`, `webSeedGraceMs`, `trackers`, `sourceRef`, `style`, and `alternates` fields on `Reciter`. |
| `utils/torrent-session.ts` | Singleton session keyed by `infohash`. Fetches `options.torrentUrl` first (else `/torrents/<infoHash>.torrent?v=<APP_VERSION>`), falling back to `options.magnet` only when provided. |
| `utils/release.ts` | `sameRelease(a, b)` matches both magnet URIs and bare 40-char hex `infohash` strings (critical because v2 adapter reciters have empty `magnet`). |
| `utils/webseed.ts` | `resolveWebSeedBase()`, `webSeedFileUrl()`, `webSeedUrlForFile()`, `shouldAddWebSeed()` (default `8_000` ms; `2_500` ms for v2 adapters), plus `sanitizeWebSeedFetchInit()` and `installWebSeedFetchSanitizer()` for BEP 19 CORS preflight safety. |
| `hooks/use-torrent.ts` | Opens sessions from `(infohash && torrentUrl)` without requiring a magnet; parses Fanar B40 versioned filenames (`001-a1b2c3d4e5f6.mp3`) with leading `/^(\d{1,3})(?=[._-])/` first; calls `adoptEmbeddedWebSeed()` at `ready`; skips duplicate `addWebSeed()` calls when `torrent.urlList` already includes the URL. |
| `components/audio-engine.tsx` | Calls `installWebSeedFetchSanitizer()` before `loadWebTorrent()` loads `/webtorrent.min.js`; computes `tracksCurrent` via `sameRelease(torrentInfo.magnetURI, reciter?.magnet || reciter?.infohash)`; resolves direct no-SW HTTP fallback via `resolveWebSeedBase(reciter?.webSeedUrl, location.origin)`; fails over to `reciter.alternates` when both stream and direct HTTP fail for the primary copy. |
| `App.tsx` | Keys `<AudioEngine>` on `reciter && !reciter.magnet && !reciter.torrentUrl ? 'http' : 'p2p'` so v2 reciters do not remount the engine on boot. |
| `utils/webtorrent-client.ts` | Singleton WebTorrent client enforcing the P2P sharing toggle (`المشاركة مع المستمعين` → `uploadLimit: -1` / `0` via `throttleUpload()`), and `hasStreamingServer()` checking both `_server` and `navigator.serviceWorker.controller`. |
| `src/sw.js` | Merged Workbox + WebTorrent Service Worker; excludes `/webtorrent/`, `/p2p-index/`, `/torrents/`, and `/media/` from `StaleWhileRevalidate`. |

---

## 4. Modular Provider Architecture (`apps/web/src/services/sources/`)

`ADAPTER_REGISTRY` in `apps/web/src/services/sources/index.ts` is the **single source of truth** used by the player, `prerender.mjs`, `scripts/sync-p2p-index.mjs`, and `.github/workflows/sync-p2p-index.yml`.

```
apps/web/src/services/sources/
├── README.md             # 2-step add/remove provider checklist
├── types.ts              # ReciterSourceAdapter, QualityOption, ProviderSyncTarget, MAX_RECITERS_PER_ADAPTER = 10
├── index.ts              # ALL_SOURCE_IDS, ADAPTER_REGISTRY, dedupeReciters, fetchRecitersFromAdapters, listQualitiesForSource, loadSurahTimingsFromAdapter
├── fanar/
│   ├── index.ts          # exports FanarAdapter (supportsQuality: true)
│   ├── reciters.ts       # listFanarReciters() + listFanarQualities()
│   ├── sync.ts           # listFanarSyncTargets() (default quality, capped at maxReciters)
│   └── timings.ts        # seam for direct Fanar API word timings
└── mp3quran/
    ├── index.ts          # exports Mp3QuranV4Adapter (supportsQuality: false)
    ├── reciters.ts       # listMp3QuranReciters() + mp3QuranWebSeedBase()
    ├── sync.ts           # listMp3QuranSyncTargets() (capped at maxReciters)
    └── timings.ts        # seam for direct MP3Quran v4 timings
```

### `ReciterSourceAdapter` contract

```ts
export interface ReciterSourceAdapter {
  readonly id: ReciterSourceId;
  readonly supportsQuality?: boolean;
  listReciters(signal?: AbortSignal, options?: { preferredQuality?: string | null; maxReciters?: number }): Promise<Reciter[]>;
  listQualities?(signal?: AbortSignal): Promise<QualityOption[]>;
  listSyncTargets?(options?: { maxReciters?: number; signal?: AbortSignal }): Promise<ProviderSyncTarget[]>;
  loadSurahTimings?(reciter: Reciter, surah: number, signal?: AbortSignal): Promise<NormalizedSurahTimings | null>;
}
```

### Provider details

| Behavior | Fanar API (`fanar/`) | MP3Quran v4 (`mp3quran/`) |
|---|---|---|
| Base URL | `VITE_FANAR_API_URL` (default `https://api.cms.itqan.dev`) | `VITE_MP3QURAN_API_URL` (default `https://api.mp3quran.net/v4`) |
| List endpoint | `GET /recitations/?page_size=200` (single call, no N+1) | `GET /recitations?limit=200` (cursor pagination via `links.next`) |
| Language handling | `Accept-Language: ar` (always pass `?page_size=1000` on track detail calls; default is 20) | `Accept-Language: ar` (v4 rejects `?language=ar` with `unknown_parameter`) |
| Deterministic numeric ID | `1_000_000 + recitation.id * 100 + qualityIdx` | `2_000_000 + recitation.id` |
| Slug fallback | `fanar-{id}-{latin}` or `fanar-{id}` / `fanar-{id}-{qualitySlug}` for Arabic-only names | `mp3q-{code-slug}` |
| Quality support | `supportsQuality: true` — `listFanarQualities()` canonicalizes inconsistent upstream slugs via `fanarQualityKey()` (bitrate + effects class) and emits 1 row per recitation (preferred quality first, else default) | `supportsQuality: false` |
| Torrent lookup order | Native `quality.torrent` → `/p2p-index/fanar.json` (`"${id}:${slug}"` or `"${id}"`) | Native `recitation.torrent` → `/p2p-index/mp3quran.json` (`recitation.code`) |
| Max reciters cap | `MAX_RECITERS_PER_ADAPTER = 10` | `MAX_RECITERS_PER_ADAPTER = 10` |
| Priority & dedupe | User-ordered via `tilawah:source-priority` (default `fanar`, `mp3quran`). Cross-provider dedupe matches `infohash` or normalized `(name, riwaya, style)`; `merge` mode keeps lower-priority copies in `reciter.alternates` for playback failover | User-ordered via `tilawah:source-priority` |
| Fault isolation | `Promise.allSettled()` — one failing API never blocks the other | `Promise.allSettled()` |

### Add or remove a provider (2 steps each)

- **Add:** Create `apps/web/src/services/sources/<id>/` (`index.ts`, `reciters.ts`, optional `sync.ts` and `timings.ts`), register it in `sources/index.ts`, and add `<id>` to `ReciterSourceId` in `types/reciter.ts`.
- **Remove:** Delete `apps/web/src/services/sources/<id>/` and remove `<id>` from `sources/index.ts` and `types/reciter.ts`. The next sync automatically deletes `public/p2p-index/<id>.json` and any orphaned `.torrent` files.

Nothing in `.github/workflows/sync-p2p-index.yml` or `scripts/sync-p2p-index.mjs` needs to be edited.

---

## 5. Settings & Device-Local Persistence

All new v2 settings are device-local in `localStorage` (`apps/web/src/utils/storage-keys.ts`):

| Key | Helper | Event | Purpose |
|---|---|---|---|
| `tilawah:seed` | `utils/seed-preference.ts` | — | P2P upload sharing toggle (`on` / `off`). Calls `applySharing()` → `throttleUpload(-1 | 0)`. |
| `tilawah:sources` | `utils/source-preferences.ts` | `tilawah:sources-changed` | JSON array of enabled provider IDs, ordered by `tilawah:source-priority`. Invariant: refuses to disable the last remaining enabled source. |
| `tilawah:source-priority` | `utils/source-preferences.ts` | `tilawah:sources-changed` | JSON array of provider IDs highest priority first (`moveSource()`). Drives both duplicate resolution and `reciter.alternates` failover order. |
| `tilawah:dedupe` | `utils/source-preferences.ts` | `tilawah:sources-changed` | 3-way policy: `merge` (default; keeps alternates for failover), `all` (shows every source copy), or `primary` (drops lower-priority copies). Legacy `on`/`off` map to `merge`/`all`. |
| `tilawah:source-qualities` | `utils/source-preferences.ts` | `tilawah:sources-changed` | JSON map of preferred quality slug per provider (`null` resets to API default). |

`use-reciters.ts` listens to `SOURCES_EVENT`, clears `pendingFull`, and immediately refetches when the user toggles a provider or changes a quality in `settings-page.tsx`. `App.tsx` dynamically fetches `listQualitiesForSource(id)` for every enabled provider with `supportsQuality: true` and renders quality chips only when the API returns options.

---

## 6. Automated P2P Index Sync (`sync-p2p-index.mjs` & GitHub Action)

Because a `.torrent` `infohash` depends on SHA-1 hashes of every 512 KiB chunk of actual MP3 bytes, each recitation must be streamed once through SHA-1. **Zero MP3 bytes are saved to disk** — only ~30–65 KB `.torrent` files are written (~1 MB RAM).

### Generic sync script (`apps/web/scripts/sync-p2p-index.mjs`)

- Iterates `ALL_SOURCE_IDS` from `ADAPTER_REGISTRY` (zero hardcoded provider branches).
- Calls `adapter.listSyncTargets({ maxReciters })` (default `10` per provider).
- **Incremental:** skips keys whose `.torrent` file already exists and whose `version` matches.
- **Self-cleaning:** prunes stale keys absent from the provider's active list, removes `<id>.json` files for providers deleted from `ALL_SOURCE_IDS`, and deletes unreferenced `.torrent` files from `public/p2p-index/torrents/`.

```bash
cd apps/web
node --experimental-strip-types --import ./test/alias-register.mjs \
  scripts/sync-p2p-index.mjs --max-per-provider 10 --dry-run --out public/p2p-index
```

### GitHub Action (`.github/workflows/sync-p2p-index.yml`)

- Runs weekly (`cron: '0 3 * * 0'`) and on manual `workflow_dispatch` with optional `max_per_provider` (default `10`).
- Runs on GitHub's network (zero load on the home server), injects `FANAR_API_KEY` from GitHub Secrets only, and commits changes under `apps/web/public/p2p-index/` only when modified.
- Once Fanar ships native `quality.torrent` on B40 publish, remove `listSyncTargets` from `fanar/index.ts` and `fanar.json` is retired cleanly.

### Single-recitation builder (`apps/web/scripts/build-webseed-torrent.mjs`)

Also exports canonical `bencode()`, `buildTorrentBuffer()`, `parseFanarWebSeed()`, and `parseMp3QuranWebSeed()` reused by `sync-p2p-index.mjs` and unit tests.

```bash
node scripts/build-webseed-torrent.mjs --source fanar --asset 11 --out public/p2p-index
node scripts/build-webseed-torrent.mjs --source mp3quran --code ibrahim-akhdar/r1 --out public/p2p-index
```

---

## 7. Environment Variables

| Scope | Variable | Default | Where it lives |
|---|---|---|---|
| Public (build-time) | `VITE_RECITER_SOURCES` | `fanar,mp3quran` | Build env (`Dockerfile` / Cloudflare) |
| Public (build-time) | `VITE_FANAR_API_URL` | `https://api.cms.itqan.dev` | Build env (or Worker proxy URL) |
| Public (build-time) | `VITE_MP3QURAN_API_URL` | `https://api.mp3quran.net/v4` | Build env |
| Public (build-time) | `VITE_TELEMETRY_ENABLED` | `false` | Boolean (`"true"` to show `<TelemetryPrompt>` and enable telemetry) |
| Public (build-time) | `VITE_TELEMETRY_URL` | *(unset / disabled)* | Optional POST endpoint when `VITE_TELEMETRY_ENABLED=true` |
| Public (build-time) | `SITE_URL` | `https://next.tilawah.cc` | Build env (prerender canonicals + sitemap) |
| Optional (build-time) | `VITE_TURN_USERNAME` / `VITE_TURN_PASSWORD` | *(unset / free STUN only)* | Set only if keeping self-hosted `turn.tilawah.cc` as an optional P2P booster (`src/constants/rtc-config.ts`) |
| Secret (never `VITE_*`) | `FANAR_API_KEY` | *(optional)* | GitHub Actions Secrets + Cloudflare Worker secret only |
| Secret (never `VITE_*`) | `TURN_KEY_ID` / `TURN_KEY_API_TOKEN` | *(optional)* | Cloudflare Realtime TURN secrets for `GET /api/turn-credentials` (Worker-only) |
| Optional (Worker var) | `TURN_CREDENTIAL_TTL` | `3600` | Credential lifetime in seconds for `GET /api/turn-credentials` (clamped `60`–`86400`) |

The built v2 app is pure static assets and needs zero runtime `.env` files.

---

## 8. Deployment Topologies

### Recommended for auto-deploy: Cloudflare Worker with Static Assets + GitHub branch

Cloudflare's unified **Workers with Static Assets** (with GitHub integration linked to `tilawah-next` for `next.tilawah.cc`, and later `main` for `tilawah.cc`):

```
sync-p2p-index.yml commits public/p2p-index/
   ▼
GitHub branch push (tilawah-next / main)
   ▼
Cloudflare Worker build (~30–60 s, zero load on home server)
   ├── Serves dist/ (SPA, SW, prerendered HTML, /p2p-index/*.torrent) at the edge
   ├── /api/turn-credentials (same-origin, Cache-Control: no-store):
   │     mints ephemeral Cloudflare Realtime TURN ICE servers using TURN_KEY_ID / TURN_KEY_API_TOKEN
   └── Optional /api/fanar/* route (only if Fanar enforces PR #698 API keys):
         injects FANAR_API_KEY secret server-side so keys never reach the browser
```

- **Why this fits v2:** Automatic redeploys on every GitHub Action commit, free global CDN for `.torrent` files and HTML, zero Docker builds on the 7.6 GB home server, and a built-in home for the optional Fanar API key proxy.
- **Worker files in `apps/web/`:**
  - `apps/web/wrangler.jsonc` — configures `assets.directory = "./dist"`, `not_found_handling = "single-page-application"`, and `run_worker_first = ["/api/*"]`.
  - `apps/web/worker/index.ts` — serves `GET /api/turn-credentials` (same-origin, `Cache-Control: no-store`, ephemeral Cloudflare Realtime TURN credentials via `TURN_KEY_ID` / `TURN_KEY_API_TOKEN`) and the optional `/api/fanar/*` proxy (`GET`/`HEAD`/`OPTIONS`) that injects `FANAR_API_KEY` server-side when set and caches responses for 300 s; all other requests fall through to `env.ASSETS.fetch(request)`.
  - `apps/web/public/_headers` — sets `no-cache, no-store, must-revalidate` on `/sw.js` and `public, max-age=31536000, immutable` on `/p2p-index/torrents/*`.
- **Cloudflare Workers Git integration settings:**
  - Production branch: `tilawah-next` (for `next.tilawah.cc`; switch to `main` at v2 GA for `tilawah.cc`)
  - Root directory: `apps/web`
  - Build command: `npm ci --ignore-scripts && npm run build`
  - Deploy command: `npx wrangler deploy`
  - Build env vars: `VITE_RECITER_SOURCES=fanar,mp3quran`, `SITE_URL=https://next.tilawah.cc` (optionally set `VITE_TURN_USERNAME` + `VITE_TURN_PASSWORD` to boost strict-NAT P2P via `turn.tilawah.cc`; set `VITE_FANAR_API_URL=/api/fanar` + secret `FANAR_API_KEY` only if Fanar enforces API keys)
  - Worker secrets (runtime): `TURN_KEY_ID`, `TURN_KEY_API_TOKEN` (from Cloudflare Realtime TURN; optional plain var `TURN_CREDENTIAL_TTL`, default `3600`)
- **Only required home-server container for v2:** `open-tilawa-tracker` (~50 MB RAM, WebSocket signaling only). `open-tilawa-turn` (`coturn`) can stay running as an optional P2P booster.

### Current parallel preview: Docker `web-next` (`next.tilawah.cc`)

- `docker-compose.yml` defines `web-next` under `profiles: ["preview"]` with **no volumes** (no `/media/`, no `/torrents/`) and no TURN args.
- `edge/templates/default.conf.template` routes `next.tilawah.cc` to `http://web-next:80` with `X-Robots-Tag: noindex, nofollow`.
- `~/cloudflared-tilawah/config.yml` routes `next.tilawah.cc` to `http://127.0.0.1:8084`.
- Note: Docker `web-next` does not auto-pull commits from `sync-p2p-index.yml` unless rebuilt manually, moved to Watchtower/GHCR, or moved to Cloudflare Workers with Static Assets above.

---

## 9. Verification Matrix & Post-Migration Checklist

### Live checks before retiring v1

1. **Zero v1 calls:** DevTools → Network shows `0` requests to `console.tilawah.cc` and `0` requests to `/media/`.
2. **Cold start (0 peers):** Both MP3Quran v4 (`إبراهيم الأخضر`) and Fanar API (`بدر التركي`) start via BEP 19 `206` range requests, and seeking mid-surah works. *(MP3Quran v4 verified in headless Chromium E2E: `readyState=4`, `duration=61.12 s`, `currentTime=5.02 s`, `0` console errors, `0` duplicate-webseed warnings.)*
3. **Active swarm (2 tabs / devices):** Second tab connects via `wss://tracker.tilawah.cc`; `StreamSheet` reports `peers >= 1` and live `↓ / ↑`.
4. **P2P sharing toggle:** Toggling `المشاركة مع المستمعين` to `معطّلة` sets upload throttle to `0` while playback continues normally.
5. **Source & quality toggles:** Disabling one provider updates the roster immediately (last remaining source cannot be disabled); selecting a Fanar quality refetches the matching quality.
6. **Fault isolation:** Blocking `api.cms.itqan.dev` leaves MP3Quran v4 working (and vice versa).

### Keep vs. remove after v2 GA cutover

| Component | Verdict | Reason |
|---|---|---|
| `apps/web` (static SPA + SW + `services/sources/`) | **Keep** | Deploy to Cloudflare Workers with Static Assets. |
| `apps/tracker` (`wss://tracker.tilawah.cc`) | **Keep** (or hand off to Fanar) | Browsers require a WebSocket tracker for WebRTC signaling (~50 MB RAM). |
| `apps/extension` | **Keep** | Optional community P2P booster compatible with any adapter's `infohash`. |
| Free public STUN servers | **Keep** | Connects ~70–85% of browser peers directly at zero bandwidth cost. |
| `apps/seeder` + `import-itqan.mjs` + `seed_downloads` | **Remove** | Replaced by Fanar R2 & MP3Quran CDN BEP 19 WebSeeds. |
| `edge` `/media/` + `/torrents/` mounts | **Remove** | Upstream CDNs serve audio; static build / Fanar R2 serve `.torrent` files. |
| `apps/admin` (`admin-api`, `admin-web`, `admin-edge`) | **Remove** | Replaced by Fanar API + MP3Quran v4 + Settings toggles. |
| `apps/backup-bridge` + `admin_data` SQLite | **Remove** | No local catalogue DB left. |
| `apps/turn` (`coturn` + `docker-compose.turn.yml` + DDNS cron) | **Optional (Keep as P2P booster or Remove)** | Boosts strict-NAT/mobile P2P connectivity by ~15–30% at the cost of home uplink relay bandwidth (`3478`, `5349`, `49160–49200` + DDNS). Unlike v1, it is never a single point of failure — if turned off (or credentials omitted), BEP 19 WebSeeds prevent playback stalls. |
