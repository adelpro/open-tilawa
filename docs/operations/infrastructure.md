# Infrastructure — Tilawah v2.0.0

Tilawah v2 runs the web application, static BEP 19 P2P index, and ephemeral TURN credential endpoint on **Cloudflare Workers with Static Assets** — leaving only two lightweight signaling containers on the home server.

All v1 infrastructure (`admin-api`, `admin-web`, `admin-edge`, `backup-bridge`, `seeder`, `/media/` audio mirror, `nginx` edge, `web`, `web-staging`, `web-next`, and self-hosted `coturn` + DDNS cron) is retired.

---

## 1. Edge & Web App — Cloudflare Workers (`tilawah.cc`)

- **Worker:** `open-tilawa` (GitHub integration on `main`, root directory `apps/web`, build `npm ci --ignore-scripts && npm run build`, deploy `npx wrangler deploy`).
- **Routing:** Originless proxied `AAAA 100::` record for `@` (`tilawah.cc`) + Worker Route `tilawah.cc/*`.
- **Static assets:** `apps/web/dist` (SPA, prerendered HTML, `sw.js`, `/p2p-index/*.json`, `/p2p-index/torrents/*.torrent`).
- **Worker routes (`run_worker_first: ["/api/*"]`):**
  - `GET /api/turn-credentials` — mints ephemeral Cloudflare Realtime TURN credentials (runtime Secrets `TURN_KEY_ID`, `TURN_KEY_API_TOKEN`; same-origin + allowlisted Tilawah Companion extension origins; `Cache-Control: no-store`).
  - `/api/fanar/*` — optional proxy injecting `FANAR_API_KEY` server-side when set (cached 300 s).
- **Audio delivery:** Zero audio bytes pass through Cloudflare Workers or the home server; browsers fetch 512 KiB SHA-1-verified pieces directly from upstream BEP 19 WebSeeds (Fanar R2 / MP3Quran CDN) and share them over WebRTC.

## 2. TURN Relay — Cloudflare Realtime TURN

- **Service:** Cloudflare Realtime TURN (`rtc.live.cloudflare.com`, `turn.cloudflare.com`, `stun.cloudflare.com`).
- **Ports:** STUN `3478`/`443`; TURN UDP/TCP `3478`, TLS `5349`, UDP/TLS `443`, TCP `80`.
- **Auth:** Short-lived ephemeral credentials (default `3600` s TTL) minted by `GET /api/turn-credentials` — no static passwords in JS bundles and no home-IP/DDNS dependency.
- **Free tier:** 1,000 GB/month egress shared across Cloudflare Realtime (`stun.cloudflare.com` is free and unlimited).

## 3. Tracker — `open-tilawa-tracker` (`tracker.tilawah.cc`)

- **Compose file:** root `docker-compose.yml` (single service).
- **Image:** `bittorrent-tracker --http --ws --port 8083 --stats`.
- **Binding:** `127.0.0.1:8083` on the host (~50 MB RAM, stateless, no volume, no backup).
- **Public name:** `tracker.tilawah.cc` via `cloudflared-tilawah` (`http://127.0.0.1:8083`, `enableWebsockets: true`).
- **Stats:** `https://tracker.tilawah.cc/stats`.

## 4. GunDB Relay — `gun-relay` (`gun.tilawah.cc`)

- **Compose project:** `/home/adelpro/gundb-relay/` (separate stack).
- **Binding:** `127.0.0.1:8765`.
- **Public name:** `gun.tilawah.cc` via `cloudflared-tilawah` (`http://127.0.0.1:8765`, `enableWebsockets: true`).
- **Purpose:** Optional anonymous QR-paired sync circles for favorites and settings.

## 5. Tunnel — `cloudflared-tilawah`

Only two ingress rules are required in `~/cloudflared-tilawah/config.yml`:

```yaml
ingress:
  - hostname: tracker.tilawah.cc
    service: http://127.0.0.1:8083
    originRequest:
      enableWebsockets: true
  - hostname: gun.tilawah.cc
    service: http://127.0.0.1:8765
    originRequest:
      enableWebsockets: true
  - service: http_status:404
```

## 6. Ports & Host Exposure

| Port | Bound to | Service | Public? |
| --- | --- | --- | --- |
| `8083` | `127.0.0.1` | `open-tilawa-tracker` | via `cloudflared-tilawah` (`tracker.tilawah.cc`) |
| `8765` | `127.0.0.1` | `gun-relay` | via `cloudflared-tilawah` (`gun.tilawah.cc`) |

No router port-forwards (`3478`, `49160–49200`, `6881`) are required on the home server in v2.

## 7. Operations

- **Deploy web / Worker:** push to `main` (Cloudflare Workers Git integration builds and deploys automatically).
- **Refresh P2P index:** `.github/workflows/sync-p2p-index.yml` runs weekly (or via `workflow_dispatch`) and commits updated `fanar.json`, `mp3quran.json`, `catalogue.json`, and `torrents/*.torrent` files.
- **Restart tracker:** `docker compose up -d --build tracker`.
- **Retired v1 hostnames:** `console.tilawah.cc`, `staging.tilawah.cc`, `next.tilawah.cc`, `turn.tilawah.cc`, and `turn.quran.us.kg`.
