# Architecture overview

Tilawah v2 has **no central media server and no database**. The site is static
assets plus two small API routes on a Cloudflare Worker; recitation metadata
comes from two upstream providers at runtime; audio bytes come from those
providers' CDNs (BEP 19 HTTP web seeds) and from other listeners' browsers
(WebRTC). Only signaling and account sync touch the home server.

```text
Browser (React 19 + Vite SPA, merged Workbox/WebTorrent Service Worker)
  ├─ App shell, prerendered pages, /p2p-index/  ◄─ Cloudflare Workers with Static Assets (tilawah.cc)
  ├─ Catalogue (reciter rows)                   ◄─ Fanar API (api.cms.itqan.dev)
  │                                             ◄─ MP3Quran v4 (api.mp3quran.net/v4)
  ├─ Ephemeral TURN credentials                 ◄─ GET /api/turn-credentials → Cloudflare Realtime TURN
  ├─ WebRTC signaling                           ◄─ wss://tracker.tilawah.cc (self-hosted, stateless)
  │                                                + public WebSocket trackers
  ├─ Optional account / sync circle             ◄─ wss://gun.tilawah.cc/gun (Gun relay, separate stack)
  └─ Audio pieces (512 KiB, SHA-1 verified)
        ├─ BEP 19 HTTP Range (206)              ◄─ Fanar R2 (storage.cms.itqan.dev)
        │                                          MP3Quran CDN (cdn.mp3quran.net)
        └─ WebRTC RTCDataChannel                ◄─ other listeners + Tilawah Companion v2.0.0
                                                   (direct STUN/mDNS or Cloudflare TURN relay)
```

## Components

### Web app — Cloudflare Worker with Static Assets

- Config: `apps/web/wrangler.jsonc`. `main` is `apps/web/worker/index.ts`;
  static assets are the built `dist/` directory; `run_worker_first` sends only
  `/api/*` to the Worker, everything else is served as assets with
  `single-page-application` fallback.
- Worker routes (`worker/index.ts:149-159`):
  - `GET /api/turn-credentials` — mints short-lived Cloudflare Realtime TURN
    credentials. Same-origin only, plus an allowlist of Chrome/Edge extension
    IDs and `moz-extension://` requests carrying `X-Tilawah-Client: companion`.
    No secrets configured → `200 { "iceServers": [] }`; clients then use public
    STUN. See [infrastructure](../operations/infrastructure.md) for secrets.
  - `/api/fanar/*` — optional key-injecting proxy to the Fanar API
    (`FANAR_API_KEY` is added server-side as `X-API-Key`, responses cached
    300 s, `Access-Control-Allow-Origin: *`). No web code calls it today; the
    bundle fetches Fanar directly unless `VITE_FANAR_API_URL` points at it.
- The SPA (React 19, Vite 6, Jotai, Tailwind) is built by
  `apps/web/scripts/prerender.mjs` into `dist/` together with static HTML,
  `sitemap.xml`, `llms.txt`, `404.html` and `/p2p-index/*`.
- `apps/web/public/p2p-index/` is a **committed, generated** directory:
  `fanar.json`, `mp3quran.json`, `catalogue.json` and
  `torrents/<infohash>.torrent`. It is rebuilt weekly by
  `.github/workflows/sync-p2p-index.yml`; see
  [adapters-and-index](adapters-and-index.md).

### Catalogue & adapters (browser side)

`apps/web/src/services/sources/` is the single registry of providers (`fanar`,
`mp3quran`). Each adapter lists reciters (max 10 per provider), normalises
name/riwaya/style/tariq, and merges entries in `sources/index.ts`. The result is
cached in `localStorage['tilawa.reciters.adapters.v1']`. A row may carry
`alternates` (same reciter from another provider) used for playback failover.

Details: [adapters-and-index.md](adapters-and-index.md).

### Audio path

`WebTorrent` runs in the page (`public/webtorrent.min.js`, vendored
`webtorrent@3.0.21`, not bundled by Vite). One client per page, one torrent per
reciter infohash. A Service Worker typed stream (`/webtorrent/<infohash>/<path>`)
feeds the `<audio>` element. Pieces come from the torrent's BEP 19 `url-list`
(upstream CDN) and from WebRTC peers on `wss://tracker.tilawah.cc` plus public
trackers; `GET /api/turn-credentials` supplies Cloudflare TURN relay candidates
for NAT-blocked peers. See [streaming.md](streaming.md).

### Accounts & sync — Gun

Accounts are SEA keypairs, not server records. `src/gun/*` talks to a Gun relay
at `wss://gun.tilawah.cc/gun` (default in `src/constants/gun-peers.ts`,
overridable with `VITE_GUN_PEERS`). Favorites, device list + name, settings
(LWW by `updatedAt`), recentlyViewed and public view/favorite counters live
there. The graph is signed, not encrypted. Pairing links devices by moving the
same keypair. See [accounts](accounts/07-where-accounts-live.md),
[multi-device sync](accounts/GUN_MULTI_DEVICE_SYNC.md) and
[auth and rings](accounts/AUTH_AND_RINGS.md).

The `gun-relay` container is **not** in this repo (`/home/adelpro/gundb-relay/`
on the server); `docker-compose.yml` only defines the tracker.

### Self-hosted signaling (home server)

- **Tracker** — `open-tilawa-tracker` from `docker-compose.yml`, built from
  `apps/tracker/Dockerfile` (`bittorrent-tracker --http --ws --port 8083
  --host 0.0.0.0 --stats --interval 45000`), bound to `127.0.0.1:8083` and
  published as `wss://tracker.tilawah.cc` through `cloudflared-tilawah`.
- **Gun relay** — `127.0.0.1:8765`, published as `https://gun.tilawah.cc`
  through the same tunnel.
- The Worker serves `tilawah.cc`; no edge nginx, seeder node, admin stack,
  `/media/` mirror or self-hosted coturn remains in the deployed system.

### Companion extension

`apps/extension` (WXT: Chrome/Edge MV3, Firefox MV2) is an opt-in browser
booster: it holds chosen or followed reciters in OPFS and seeds verified pieces
over WebRTC. Default mode is `follow`. See [extension.md](../extension.md).

## Public hostnames & ports

| Name | Goes to | Purpose |
|---|---|---|
| `tilawah.cc` | Cloudflare Worker `open-tilawa` (originless proxied `AAAA 100::` + Worker Route) | SPA, static `/p2p-index/`, `/api/turn-credentials`, optional `/api/fanar/*` |
| `tracker.tilawah.cc` | `cloudflared-tilawah` → `127.0.0.1:8083` (WebSockets) | WebTorrent WebRTC signaling tracker |
| `gun.tilawah.cc` | `cloudflared-tilawah` → `127.0.0.1:8765` (WebSockets) | Gun relay for accounts/sync and counters |

Retired v1 hostnames: `console.tilawah.cc`, `staging.tilawah.cc`,
`next.tilawah.cc`, `turn.tilawah.cc`, `turn.quran.us.kg`.

## Repository layout

```text
apps/web/        React 19 + Vite SPA + Cloudflare Worker (worker/index.ts)
apps/extension/  Tilawah Companion v2.0.0 (WXT)
apps/tracker/    Dockerfile for bittorrent-tracker (compose builds it)
docs/            this documentation (archive/v1 holds retired pages)
DESIGN.md        UI system
CHANGELOG.md     release history
```

Legacy files still present in the tree but not used by the v2 deployment:
`apps/web/nginx.conf`, `apps/web/Dockerfile` (and `test/nginx.test.ts`), the
`ops/backup/` scripts, `infra/tila-admin-tunnel.service` and the tracked SQLite
backups under `apps/admin/backup/`. Treat them as historical v1 artifacts.
