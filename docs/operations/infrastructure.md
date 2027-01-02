# Infrastructure — Tilawah v2.0.0

Production is a **Cloudflare Worker with Static Assets** at `tilawah.cc` plus
two small signaling containers on the home server: the WebSocket tracker and
the Gun relay. No audio bytes pass through Cloudflare Workers or the home
server. All v1 infrastructure (`admin-api`, `admin-web`, `admin-edge`,
`backup-bridge`, `seeder`, `/media/` mirror, nginx edge, `coturn` + DDNS cron)
is retired.

## 1. Edge & web app — Cloudflare Workers

- **Worker:** `open-tilawa`, deployed from `apps/web` via Cloudflare Workers Git
  integration on `main`: build `npm ci --ignore-scripts && npm run build`,
  deploy `npx wrangler deploy` (configuration: `apps/web/wrangler.jsonc`;
  details in [adapters-and-index.md](../architecture/adapters-and-index.md)).
- **Routing:** originless proxied `AAAA 100::` record for `@` (`tilawah.cc`)
  plus the Worker Route `tilawah.cc/*`.
- **Static assets:** `apps/web/dist` — SPA, prerendered HTML, `sw.js`,
  `/p2p-index/*.json`, `/p2p-index/torrents/*.torrent`.
- **Worker routes** (`run_worker_first: ["/api/*"]`):
  - `GET /api/turn-credentials` — ephemeral Cloudflare Realtime TURN
    credentials; same-origin + allowlisted Tilawah Companion extension origins
    (`X-Tilawah-Client: companion` for `moz-extension://`); `Cache-Control:
    no-store`; `200 {"iceServers":[]}` when secrets are missing.
  - `/api/fanar/*` — optional proxy injecting `FANAR_API_KEY` server-side,
    cached 300 s, CORS `*`. No web caller today.
- **Secrets / vars** (Cloudflare dashboard → Worker → Settings → Variables and
  Secrets): `TURN_KEY_ID` (secret), `TURN_KEY_API_TOKEN` (secret);
  `TURN_CREDENTIAL_TTL` optional var (default 3600, clamped 60–86400);
  `FANAR_API_KEY` optional secret; `FANAR_API_ORIGIN` var.
- **Audio delivery:** browsers fetch 512 KiB SHA-1-verified pieces directly
  from upstream BEP 19 web seeds (Fanar R2 / MP3Quran CDN) and share them over
  WebRTC; the Worker carries no audio.

## 2. TURN relay — Cloudflare Realtime TURN

- **Service:** `rtc.live.cloudflare.com` (credential API),
  `turn.cloudflare.com`, `stun.cloudflare.com`.
- **Ports:** STUN `3478`/`443`; TURN UDP/TCP `3478`, TLS `5349`, UDP/TLS
  `443`, TCP `80`.
- **Auth:** short-lived credentials minted by `GET /api/turn-credentials`; no
  static passwords in bundles, no home-IP/DDNS dependency.
- **Free tier:** 1,000 GB/month egress shared across Cloudflare Realtime
  (`stun.cloudflare.com` is free).
- **Client fallback:** if the endpoint is unreachable, misconfigured (empty
  array) or times out (2.5 s), the web app and extension fall back to public
  Google/Twilio STUN.

## 3. Tracker — `open-tilawa-tracker` (`tracker.tilawah.cc`)

- **Compose file:** root `docker-compose.yml` (single service, project name
  pinned `open-tilawa`).
- **Image:** built from `apps/tracker/Dockerfile`; runs `bittorrent-tracker
  --http --ws --port 8083 --host 0.0.0.0 --stats --interval 45000`.
  The 45 s announce interval is deliberate: Cloudflare closes an idle
  WebSocket at ~125 s and the tracker drops a peer when its socket closes;
  the 10-minute default made seeders appear for two minutes in ten.
- **Binding:** `127.0.0.1:${TRACKER_PORT:-8083}` (~50 MB RAM, stateless, no
  volume, no backup). Note: the compose `PORT` env is inert because the
  Dockerfile `CMD` pins `--port 8083`; edit the Dockerfile to change ports.
- **Public name:** `tracker.tilawah.cc` via `cloudflared-tilawah`
  (`http://127.0.0.1:8083`, `enableWebsockets: true`).
- **Stats:** `https://tracker.tilawah.cc/stats`.
- **Restart/redeploy:** `docker compose up -d --build tracker`.

## 4. Gun relay — `gun-relay` (`gun.tilawah.cc`)

- **Stack:** `/home/adelpro/gundb-relay/` (separate compose project, not in
  this repo).
- **Binding:** `127.0.0.1:8765`.
- **Public name:** `gun.tilawah.cc` via `cloudflared-tilawah`
  (`http://127.0.0.1:8765`, `enableWebsockets: true`).
- **Purpose:** optional anonymous QR-paired sync circles: favorites, device
  list, settings, and public view/favorite counters. Web default peer is
  `wss://gun.tilawah.cc/gun` (`apps/web/src/constants/gun-peers.ts`,
  override with `VITE_GUN_PEERS`).

## 5. Tunnel — `cloudflared-tilawah`

Ingress needed in `~/cloudflared-tilawah/config.yml`:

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

## 6. Ports & host exposure

| Port | Bound to | Service | Public? |
|---|---|---|---|
| `8083` | `127.0.0.1` | `open-tilawa-tracker` | via `cloudflared-tilawah` (`tracker.tilawah.cc`) |
| `8765` | `127.0.0.1` | `gun-relay` (separate stack) | via `cloudflared-tilawah` (`gun.tilawah.cc`) |

No router port-forwards (`3478`, `49160–49200`, `6881`) are required.

## 7. Operations

- **Deploy web / Worker:** push to `main` (Cloudflare Workers Git integration
  builds and deploys). After every web deploy, purge the edge cache — see
  [releasing.md](releasing.md).
- **Refresh P2P index:** `.github/workflows/sync-p2p-index.yml` runs weekly
  (Sundays 03:00 UTC) or via `workflow_dispatch` and commits updated
  `fanar.json`, `mp3quran.json`, `catalogue.json`, and `torrents/*.torrent`
  under `apps/web/public/p2p-index/`.
- **Tracker:** `docker compose up -d --build tracker`.
- **Retired v1 hostnames:** `console.tilawah.cc`, `staging.tilawah.cc`,
  `next.tilawah.cc`, `turn.tilawah.cc`, `turn.quran.us.kg`.
- **Deployed checks:** `apps/web` `npm run check` (Playwright or Chrome via
  `PLAYWRIGHT_MODULE`/`CHROME_PATH`) and `scripts/sitemap-audit.py`.

## 8. Legacy files still in the repo

These are v1 leftovers not used by the v2 deployment; ignore them for
operations:

- `apps/web/nginx.conf`, `apps/web/Dockerfile`, `apps/web/test/nginx.test.ts`
- `ops/backup/*` (references the deleted `admin-api` and a compose `ops`
  profile that does not exist)
- `infra/tilawa-admin-tunnel.service`
- `apps/admin/backup/*.sqlite` and the untracked `apps/admin`, `apps/seeder`,
  `apps/desktop-seeder` working-tree leftovers
