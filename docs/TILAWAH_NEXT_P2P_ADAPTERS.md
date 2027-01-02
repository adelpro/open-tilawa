# Tilawah v2.0.0 — Technical & Architectural Reference

This document is the technical reference for **Tilawah v2.0.0** (branch `tilawah-next`, merging into `main` for `tilawah.cc`). It covers the Cloudflare Workers architecture, piece-by-piece **BEP 19 HTTP Range** streaming, **Cloudflare Realtime TURN** peer delivery, modular provider adapters, static P2P index syncing, and the **Tilawah Companion v2.0.0** browser booster.

---

## 1. Overview & Versioning

Tilawah v2 retires the v1 self-hosted backend stack (admin dashboard/API, SQLite catalogue, backup bridge, Node seeder, `/media/` audio mirror, nginx edge, and self-hosted `coturn` + DDNS cron). Audio streams directly from upstream CORS-enabled Quran audio CDNs using **WebTorrent + BEP 19 HTTP WebSeeds**, blended with **WebRTC peer-to-peer piece sharing** coordinated by a stateless WebSocket tracker and **Cloudflare Realtime TURN**.

| Package | File | Version | Role |
|---|---|---|---|
| Root `open-tilawa` | `package.json` | `2.0.0` | Repo release coordinate |
| `apps/web` | `apps/web/package.json` | `2.0.0` | Cloudflare Workers SPA + Worker API (`worker/index.ts`) |
| `apps/extension` | `apps/extension/package.json` | `2.0.0` | Opt-in browser P2P booster (Chrome/Edge MV3, Firefox MV2) |
| `apps/tracker` | `apps/tracker/Dockerfile` | stateless | WebSocket BitTorrent tracker (`wss://tracker.tilawah.cc`) |

---

## 2. Architecture (v2.0.0)

```text
Browser (React/Vite SPA + merged Workbox/WebTorrent SW)
  ├── App shell, prerendered HTML & /p2p-index/ ◄── Cloudflare Workers with Static Assets (tilawah.cc)
  ├── Metadata & dynamic qualities              ◄── Fanar API (api.cms.itqan.dev)
  │                                             ◄── MP3Quran v4 (api.mp3quran.net/v4)
  ├── Ephemeral TURN credentials                ◄── GET /api/turn-credentials (Worker → Cloudflare Realtime TURN)
  ├── WebRTC SDP signaling                      ◄── wss://tracker.tilawah.cc (~50 MB RAM)
  │                                                 + public fallback trackers
  ├── Sync circle relay (optional)              ◄── wss://gun.tilawah.cc/gun
  └── Audio pieces (512 KiB, SHA-1 verified)
        ├── BEP 19 HTTP Range (206)             ◄── Fanar R2 (storage.cms.itqan.dev)
        │                                       ◄── MP3Quran CDN (cdn.mp3quran.net)
        └── WebRTC RTCDataChannel               ◄── Other listeners + Tilawah Companion v2.0.0 booster
                                                    (direct STUN/mDNS, or Cloudflare TURN relay)
```

---

## 3. Piece-by-Piece Audio Loading (BEP 19 + HTTP Byte Ranges)

Every published reciter has a compact BEP 19 `.torrent` file in `apps/web/public/p2p-index/torrents/<infohash>.torrent` built by `apps/web/scripts/build-webseed-torrent.mjs`:

- **`piece length`**: **512 KiB** (`524_288` bytes).
- **`pieces`**: SHA-1 digests for every 512 KiB piece across all surah MP3s.
- **`url-list` (BEP 19)**: upstream CDN directory prefix (Fanar R2 or MP3Quran CDN).
- **`announce-list`**: `wss://tracker.tilawah.cc` plus public fallback WebSocket trackers.

### Exact streaming & seeking sequence

1. **No background over-fetching**: `src/utils/torrent-session.ts` opens the torrent with `{ deselect: true }`. Only the active surah is selected.
2. **Same-origin streaming URL**: `<audio src>` points at `file.streamURL` (`/webtorrent/<infohash>/<folder>/<surah>.mp3`).
3. **Browser byte-range requests**: Playing or seeking makes `<audio>` send `Range: bytes=start-end` to `/webtorrent/...`.
4. **Merged Service Worker relay**: `apps/web/src/sw.js` imports WebTorrent's SW handler first so `/webtorrent/*` requests relay over a `MessageChannel` to WebTorrent in the page (while `/api/` is excluded from Workbox's `StaleWhileRevalidate` runtime cache).
5. **Offset-to-piece translation**: WebTorrent calculates which 512 KiB piece indices contain `[start, end]`.
6. **BEP 19 HTTP Range (`WebConn`)**: For missing pieces, WebTorrent sends `Range: bytes=...` straight to the upstream CDN's `url-list`.
   - **CORS preflight header sanitizer**: Strict R2/S3 CDNs (e.g., `storage.cms.itqan.dev`) only allow `range` in `Access-Control-Allow-Headers` and reject WebTorrent's Node-only `Cache-Control` and `user-agent` headers with HTTP `403`. `installWebSeedFetchSanitizer()` (`apps/web/src/utils/webseed.ts` and `apps/extension/src/lib/webseed-sanitizer.ts`) wraps `fetch` before `webtorrent.min.js` loads to strip those two headers only on `range` requests — keeping `public/webtorrent.min.js` unmodified.
7. **Verification, playback & bitfield sharing**: The CDN answers `206 Partial Content`. WebTorrent validates the SHA-1 hash of each 512 KiB piece, streams the requested byte slice back to `<audio>` as `206 Partial Content` (starting playback on the first piece and seeking immediately to any offset), and advertises the piece in its BitTorrent `bitfield` for peer sharing.

---

## 4. Peer-to-Peer Piece Delivery via Cloudflare Realtime TURN

Browser WebTorrent peers communicate exclusively over **WebRTC `RTCDataChannel`**. While STUN handles direct NAT traversal on permissive home/desktop networks, direct UDP frequently fails on:
- Mobile carrier CGNAT and symmetric NATs
- Restrictive Wi-Fi firewalls
- Chrome Android `.local` mDNS isolation for data-channel-only sessions

Tilawah v2 replaces the retired self-hosted `coturn` container and DDNS cron with **Cloudflare Realtime TURN**:

1. **Same-origin + extension-allowlisted credential endpoint (`GET /api/turn-credentials`)**:
   - Implemented in `apps/web/worker/index.ts`.
   - Validates `Origin` / `Sec-Fetch-Site` for `tilawah.cc`, allowlists Tilawah Companion Chrome/Edge extension IDs, and allows `moz-extension://` only when `X-Tilawah-Client: companion` is sent.
   - Always emits `Cache-Control: no-store` and never returns `Access-Control-Allow-Origin: *`.
   - Calls `https://rtc.live.cloudflare.com/v1/turn/keys/${TURN_KEY_ID}/credentials/generate-ice-servers` using runtime Worker Secrets (`TURN_KEY_ID`, `TURN_KEY_API_TOKEN`) and returns short-lived ICE servers (default `3600` s TTL, clamped `60`–`86400`).
   - Returns `200 { iceServers: [] }` when unconfigured so clients fall back quietly to public STUN.
2. **Client ICE resolution**:
   - Web: `resolveRtcConfig()` in `apps/web/src/constants/rtc-config.ts` runs in parallel with `whenWorkerReady()` before `new WebTorrent(...)`.
   - Extension: `resolveExtensionRtcConfig()` in `apps/extension/src/lib/rtc-config.ts` runs inside `local-engine.ts` before `createEngine(...)`.
   - Returned servers include `stun.cloudflare.com` (free/unlimited) and `turn.cloudflare.com` on UDP/TCP `3478`, TLS `5349`, UDP/TLS `443`, and TCP `80` (1,000 GB/month free tier).
3. **ICE selection & piece exchange**:
   - Signaling happens over `wss://tracker.tilawah.cc` (plus public fallback trackers).
   - Direct UDP (STUN/mDNS) is tried first at zero relay cost. If blocked, ICE seamlessly falls back to a Cloudflare TURN `relay` candidate.
   - Once the `RTCDataChannel` connects, peers trade standard BitTorrent `bitfield`, `have`, `request`, and `piece` messages containing the exact same SHA-1-verified 512 KiB audio pieces fetched via BEP 19 HTTP ranges (`mixed` mode).

---

## 5. Modular Provider Adapters & Static P2P Index

- Adapters live under `apps/web/src/services/sources/` (`fanar`, `mp3quran`).
- Features normalized riwaya/style/tariq fields, Arabic orthographic deduplication, ordered provider failover, and per-source quality selection.
- `.github/workflows/sync-p2p-index.yml` runs `apps/web/scripts/sync-p2p-index.mjs` weekly to emit:
  - `apps/web/public/p2p-index/fanar.json` — Fanar key → `{ infoHash, torrentUrl, webSeedUrl, trackers, surahs, sizeBytes }`
  - `apps/web/public/p2p-index/mp3quran.json` — MP3Quran key → same shape
  - `apps/web/public/p2p-index/catalogue.json` — unified static roster consumed by Tilawah Companion v2.0.0 and `scripts/check-deployed.mjs`
  - `apps/web/public/p2p-index/torrents/<infohash>.torrent` — BEP 19 `.torrent` manifests

---

## 6. Tilawah Companion v2.0.0 (Browser P2P Booster)

- **Role**: Opt-in browser booster replacing v1 desktop BitTorrent clients and self-hosted Linux seeder nodes.
- **Catalogue & torrents**: Reads `https://tilawah.cc/p2p-index/catalogue.json` and `/p2p-index/torrents/<infohash>.torrent`.
- **Default mode**: **`follow`** — automatically caches what the user listens to on `tilawah.cc` in **OPFS** within their configured count/disk cap, rotating the oldest.
- **Firefox Follow support**: Enabled via `apps/extension/src/entrypoints/firefox-bridge.content.ts` (`include: ['firefox']`, strictly `https://tilawah.cc/*`), relaying `window.postMessage` `tilawah:play` notices (40-hex infohash only) to the background listener. Chrome/Edge MV3 builds continue to ship zero content scripts.
- **Reduced permissions**: Only `https://tilawah.cc/*` remains in `host_permissions` and `externally_connectable` (`console.tilawah.cc` and `staging.tilawah.cc` removed).
- **Store deployment guide**: See [apps/extension/store/DEPLOY-GUIDE.md](../apps/extension/store/DEPLOY-GUIDE.md).

---

## 7. Environment Variables & Cloudflare Worker Settings

| Scope | Variable | Default | Purpose |
|---|---|---|---|
| Build-time (public) | `VITE_RECITER_SOURCES` | `fanar,mp3quran` | Enabled provider adapters |
| Build-time (public) | `VITE_FANAR_API_URL` | `https://api.cms.itqan.dev` | Fanar API base (or `/api/fanar`) |
| Build-time (public) | `VITE_MP3QURAN_API_URL` | `https://api.mp3quran.net/v4` | MP3Quran v4 API base |
| Build-time (public) | `VITE_TELEMETRY_ENABLED` | `false` | Optional telemetry prompt gate |
| Build-time (public) | `SITE_URL` | `https://tilawah.cc` | Canonical URLs & sitemap origin |
| Worker Secret (runtime) | `TURN_KEY_ID` | *(required for TURN)* | Cloudflare Realtime TURN key ID |
| Worker Secret (runtime) | `TURN_KEY_API_TOKEN` | *(required for TURN)* | Cloudflare Realtime TURN API token |
| Worker var (runtime) | `TURN_CREDENTIAL_TTL` | `3600` | Ephemeral credential TTL (seconds, clamped `60`–`86400`) |
| Worker Secret (optional) | `FANAR_API_KEY` | *(optional)* | Server-side key injection for `/api/fanar/*` |
| Self-hosted tracker | `TRACKER_PORT` | `8083` | Loopback port for `open-tilawa-tracker` |

### Cloudflare Workers configuration (`apps/web/wrangler.jsonc`)
- `main`: `./worker/index.ts`
- `assets.directory`: `./dist`, `not_found_handling: "single-page-application"`, `run_worker_first: ["/api/*"]`
- `observability.logs`: enabled at `head_sampling_rate: 0.1` (`traces.enabled: false`) to stay within free daily ingestion quota.
- DNS: originless proxied `AAAA 100::` record for `@` (`tilawah.cc`) paired with Worker Route `tilawah.cc/*`.

---

## 8. Verification Checklist

1. **Web app & Worker**: `https://tilawah.cc/` returns `200`, canonical points to `https://tilawah.cc/`, `/p2p-index/catalogue.json` returns `19+` entries.
2. **TURN endpoint**: `GET https://tilawah.cc/api/turn-credentials` returns `200`, `Cache-Control: no-store`, and 2 Cloudflare `iceServers`; cross-origin requests return `403`.
3. **Signaling**: `wss://tracker.tilawah.cc/` and `wss://gun.tilawah.cc/gun` complete WebSocket upgrades cleanly.
4. **BEP 19 cold start**: Play a Fanar and an MP3Quran reciter with 0 peers — confirm `206 Partial Content` on `/webtorrent/*` and upstream CDNs, and instant seeking mid-surah.
5. **Cross-device P2P + TURN**: Open the same reciter on PC browsers and mobile Chrome/Firefox — confirm `الأقران` increments and drops cleanly on tab close.
6. **Extension booster**: Install `apps/extension/.output/` `2.0.0` builds, confirm `Follow` is default, confirm `audit-manifest` passes (0 content scripts in Chrome/Edge; 1 `https://tilawah.cc/*`-only relay in Firefox).
