# Open Tilawa (Tilawah v2.0.0)

<p align="center">
  <img src="apps/web/public/images/icon.png" alt="Tilawah" width="320">
</p>

Privacy-first, ad-free Qur'an recitation player powered by **BEP 19 HTTP WebSeeds**, **WebRTC peer-to-peer piece sharing**, **Cloudflare Workers with Static Assets**, and **Cloudflare Realtime TURN** — with no central media storage server, no database, and no account required.

---

## Architecture Overview

```text
Browser (React/Vite SPA + merged Workbox/WebTorrent Service Worker)
  ├── Static app, HTML & /p2p-index/ ◄── Cloudflare Workers with Static Assets (tilawah.cc)
  ├── Reciter metadata & qualities   ◄── Fanar API (api.cms.itqan.dev)
  │                                  ◄── MP3Quran v4 (api.mp3quran.net/v4)
  ├── Ephemeral TURN credentials     ◄── GET /api/turn-credentials (Worker → Cloudflare Realtime TURN)
  ├── WebRTC SDP signaling           ◄── wss://tracker.tilawah.cc (stateless, ~50 MB RAM)
  │                                      + fallback public WebSocket trackers
  ├── Sync circle relay (optional)   ◄── wss://gun.tilawah.cc/gun (GunDB relay)
  └── Audio pieces (512 KiB, SHA-1)
        ├── BEP 19 HTTP Range (206)  ◄── Fanar R2 (storage.cms.itqan.dev)
        │                            ◄── MP3Quran CDN (cdn.mp3quran.net)
        └── WebRTC RTCDataChannel    ◄── Other listeners + Tilawah Companion booster (v2.0.0)
                                         (direct STUN/mDNS, or Cloudflare TURN relay)
```

Self-hosted infrastructure is two small signaling services: **`open-tilawa-tracker`** (`127.0.0.1:8083`, the only service in `docker-compose.yml`) and **`gun-relay`** (`127.0.0.1:8765`, a separate compose stack, not in this repo), both exposed through `cloudflared-tilawah`. All v1 services (`admin-api`, `admin-web`, `admin-edge`, `backup-bridge`, `seeder`, `nginx` edge, `/media/`, and self-hosted `coturn` + DDNS cron) are retired.

---

## How Audio Loads Piece-by-Piece (BEP 19 + HTTP Byte Ranges)

Each reciter release is described by a small `.torrent` file (typically ~30–65 KB) committed to `apps/web/public/p2p-index/torrents/<infohash>.torrent` with:
- **`piece length`**: **512 KiB** (`524_288` bytes; `apps/web/scripts/build-webseed-torrent.mjs`).
- **`pieces`**: concatenated 20-byte SHA-1 hashes covering all surah MP3 files.
- **`url-list` (BEP 19)**: the upstream CDN base URL (Fanar R2 or MP3Quran CDN) serving the original MP3 files.
- **`announce-list`**: `wss://tracker.tilawah.cc` plus public fallback WebSocket trackers.

Step-by-step playback and seeking flow:

1. **Lazy torrent open (`{ deselect: true }`)**: `apps/web/src/utils/torrent-session.ts` adds the `.torrent` with `deselect: true`, so unselected surahs are never downloaded in the background.
2. **Same-origin Service Worker stream URL**: `apps/web/src/components/audio-engine.tsx` sets `<audio src>` to `file.streamURL` (`/webtorrent/<infohash>/<folder>/<surah>.mp3`). The `<audio>` element never points directly at a remote MP3 during normal P2P playback; when no Service Worker controller exists (or after a media error) the player falls back to the direct BEP 19 web-seed URL (`choosePlaybackSource()` in `apps/web/src/utils/webseed.ts`).
3. **Browser HTTP `Range` request**: On initial play or any seek, `<audio>` emits `Range: bytes=start-end` against `/webtorrent/...`.
4. **Service Worker bridge**: The merged Workbox + WebTorrent Service Worker (`apps/web/src/sw.js`) intercepts `/webtorrent/*` and relays the request headers and byte range over a `MessageChannel` to the WebTorrent instance in the page.
5. **Byte offset → 512 KiB piece indices**: WebTorrent maps `[start, end]` into the exact 512 KiB piece indices covering those bytes (skipping already-cached/downloaded pieces).
6. **BEP 19 HTTP Range fetch (`WebConn`)**: For any missing piece not yet supplied by a peer, WebTorrent requests only that piece's byte span from the upstream CDN's `url-list` via `Range: bytes=...`.
   - **CORS preflight sanitizer**: WebTorrent's `WebConn` attaches Node-only `Cache-Control` and `user-agent` headers that strict R2/S3 CDNs (such as `storage.cms.itqan.dev`) reject during `OPTIONS` preflight with `403`. Both the web app (`installWebSeedFetchSanitizer()` in `apps/web/src/utils/webseed.ts`) and the Companion extension (`apps/extension/src/lib/webseed-sanitizer.ts`) strip those headers on `range` requests before `webtorrent.min.js` initializes, keeping `range` intact without patching the vendored bundle.
7. **SHA-1 verification & `206 Partial Content`**: The CDN responds with `206 Partial Content`. WebTorrent verifies the piece's SHA-1 hash against the `.torrent`, streams the requested bytes back to `<audio>` as `206 Partial Content` (playback starts on the first piece; seeking jumps straight to the target piece), and immediately advertises the verified piece in its BitTorrent `bitfield` so connected peers can request it.

---

## How Cloudflare Realtime TURN Enables Peer-to-Peer Piece Delivery

In a browser, WebTorrent cannot open raw TCP/UDP sockets — peers exchange BitTorrent messages over **WebRTC `RTCDataChannel`**.

STUN alone connects peers on permissive networks, but fails behind:
- Mobile carrier CGNAT and symmetric NATs
- Restrictive corporate/public Wi-Fi firewalls that drop unsolicited UDP
- Chrome Android `.local` mDNS isolation when no `getUserMedia` permission is granted

**How Tilawah v2 solves this without self-hosted `coturn` or static passwords in JS:**

1. **Runtime credential fetch**: Before constructing `new WebTorrent(...)`, both the web app (`resolveRtcConfig()` in `apps/web/src/constants/rtc-config.ts`) and the Companion extension (`resolveExtensionRtcConfig()` in `apps/extension/src/lib/rtc-config.ts`) request `GET /api/turn-credentials`.
2. **Worker secret boundary**: `apps/web/worker/index.ts` enforces same-origin checks (plus an explicit allowlist of Tilawah Companion extension origins; Firefox `moz-extension://` requires `X-Tilawah-Client: companion`), sets `Cache-Control: no-store`, and calls Cloudflare Realtime TURN (`rtc.live.cloudflare.com`) using runtime Worker Secrets (`TURN_KEY_ID`, `TURN_KEY_API_TOKEN`).
3. **Ephemeral ICE servers**: Cloudflare returns short-lived credentials (default `3600` s TTL, clamped `60`–`86400`) covering:
   - Free unlimited STUN (`stun:stun.cloudflare.com:3478`, `443`)
   - TURN relay over UDP/TCP `3478`, TLS `5349`, UDP/TLS `443`, and TCP `80` (1,000 GB/month free tier; no home IP or DDNS dependency).
   - If the endpoint is unreachable or unconfigured, clients fall back cleanly to free public STUN servers.
4. **Signaling & ICE negotiation**: Listeners and Companion boosters announce to `wss://tracker.tilawah.cc` (plus public fallback trackers) to exchange WebRTC SDP offers/answers and ICE candidates.
5. **Direct first, TURN relay fallback**: Whenever direct UDP succeeds (STUN/mDNS), peers transfer pieces directly at zero relay cost. When NAT or firewalls block direct UDP, ICE automatically selects a Cloudflare TURN `relay` candidate.
6. **Unified piece pool (`mixed` mode)**: Once the `RTCDataChannel` opens (direct or TURN-relayed), peers speak standard BitTorrent wire protocol (`bitfield`, `have`, `request`, `piece`) to trade the **exact same SHA-1-verified 512 KiB audio pieces** that originally arrived from BEP 19 HTTP ranges. A single torrent can pull piece 12 over HTTP and piece 13 over WebRTC simultaneously.

---

## Core Technologies

### 1. Cloudflare Workers with Static Assets
- Configured in `apps/web/wrangler.jsonc` (`main: "./worker/index.ts"`, `assets.directory: "./dist"`, `not_found_handling: "single-page-application"`, `run_worker_first: ["/api/*"]`, 10% log sampling).
- Production runs on an originless proxied `AAAA 100::` DNS record with the `tilawah.cc/*` Worker Route — zero home-server dependency for serving the site, `.torrent` files, or API routes.
- `apps/web/worker/index.ts` handles `GET /api/turn-credentials` and the optional `/api/fanar/*` key-injecting proxy.

### 2. Modular Provider Adapters & Static P2P Index
- `apps/web/src/services/sources/` defines pluggable adapters (`fanar`, `mp3quran`) with normalized riwaya/style/tariq metadata, Arabic orthographic deduplication, ordered failover, and per-source quality toggles.
- `.github/workflows/sync-p2p-index.yml` runs weekly via `apps/web/scripts/sync-p2p-index.mjs` to emit:
  - `apps/web/public/p2p-index/fanar.json`
  - `apps/web/public/p2p-index/mp3quran.json`
  - `apps/web/public/p2p-index/catalogue.json` (static feed consumed by Tilawah Companion v2.0.0)
  - `apps/web/public/p2p-index/torrents/<infohash>.torrent` (BEP 19 manifests)

### 3. Minimal Self-Hosted Signaling
- `docker-compose.yml` runs **only `open-tilawa-tracker`** (`127.0.0.1:8083`, stateless WebSocket tracker, ~50 MB RAM).
- `gun-relay` (`127.0.0.1:8765`, separate compose stack) serves optional anonymous QR-paired sync circles.
- `cloudflared-tilawah` exposes only `tracker.tilawah.cc` and `gun.tilawah.cc` with `enableWebsockets: true`.

### 4. Tilawah Companion Booster (`apps/extension`, v2.0.0)
- Optional opt-in browser add-on for **Chrome**, **Edge**, and **Firefox** — no desktop BitTorrent client and no self-hosted seeder node required.
- **Follow mode is the default** (caches what you listen to on `tilawah.cc` under your chosen reciter/disk cap, rotating the oldest). **Follow mode works on Firefox too** via a minimal `https://tilawah.cc/*`-only message relay content script (MV2 only; Chrome/Edge MV3 ship zero content scripts).
- Reduced host permissions: only `https://tilawah.cc/*` (`console.tilawah.cc` removed).
- Stores verified 512 KiB pieces in **OPFS**, reads `https://tilawah.cc/p2p-index/catalogue.json`, uses the BEP 19 CORS header sanitizer, and fetches ephemeral Cloudflare Realtime TURN credentials.
- Multi-store publishing guide: [apps/extension/store/DEPLOY-GUIDE.md](apps/extension/store/DEPLOY-GUIDE.md).

---

## Repository Layout

```text
apps/
  web/         React 19 + Vite SPA, Workbox/WebTorrent SW, Cloudflare Worker (`worker/index.ts`)
  extension/   Tilawah Companion v2.0.0 P2P booster (WXT: Chrome/Edge MV3 + Firefox MV2)
  tracker/     Stateless WebSocket BitTorrent tracker (`bittorrent-tracker`)
docs/          Architecture, streaming, infrastructure, and release docs
```

---

## Development & Verification (Node 22)

```bash
# Web app
cd apps/web
npm ci --ignore-scripts
npm test
npm run type-check
SITE_URL=https://tilawah.cc npm run build

# Browser extension booster
cd apps/extension
npm ci
npm run compile
npm test
npm run build
npm run build:firefox
npm run audit
npm run zip
npm run zip:firefox

# Minimal self-hosted tracker
docker compose up -d tracker
```

The tracker image runs `bittorrent-tracker --http --ws --port 8083 --host 0.0.0.0 --stats --interval 45000`.
The 45 s announce interval is deliberate (Cloudflare closes an idle WebSocket at ~125 s and the tracker drops a peer when its socket closes); the compose `PORT` env is inert because the Dockerfile `CMD` pins `--port 8083` — edit the Dockerfile to change it.

### Cloudflare Worker Secrets (runtime, never in git)
Set in **Workers & Pages → `open-tilawa` → Settings → Variables and Secrets** as **Secrets**:
- `TURN_KEY_ID` — Cloudflare Realtime TURN key ID
- `TURN_KEY_API_TOKEN` — Cloudflare Realtime TURN API token
- *(Optional plain var)* `TURN_CREDENTIAL_TTL` — seconds (default `3600`, clamped `60`–`86400`)
- *(Optional secret)* `FANAR_API_KEY` — only if Fanar requires API key auth

---

## Further Documentation

Start at [docs/README.md](docs/README.md) — the index of current documentation.

- [docs/architecture/overview.md](docs/architecture/overview.md) — what runs where (Worker, index, tracker, Gun, TURN, providers)
- [docs/architecture/streaming.md](docs/architecture/streaming.md) — streaming, web seeds, Service Worker, TURN, failover
- [docs/architecture/adapters-and-index.md](docs/architecture/adapters-and-index.md) — provider adapters, P2P index sync, env vars, verification
- [docs/architecture/follow-along.md](docs/architecture/follow-along.md) — word-timings status and known gaps
- [docs/extension.md](docs/extension.md) — Tilawah Companion v2 (modes, architecture, permissions, privacy)
- [docs/operations/infrastructure.md](docs/operations/infrastructure.md) — production deployment, secrets & signaling map
- [docs/operations/releasing.md](docs/operations/releasing.md) — release steps, cache purge, post-deploy verification
- [apps/web/README.md](apps/web/README.md) — app-local guide to the SPA/Worker, Service Worker & player
- [apps/extension/README.md](apps/extension/README.md) — extension build, tests, invariants
- [apps/extension/store/DEPLOY-GUIDE.md](apps/extension/store/DEPLOY-GUIDE.md) — Chrome, Edge & Firefox store deployment guide

Retired v1 documentation is archived in [docs/archive/v1/](docs/archive/v1/README.md).
