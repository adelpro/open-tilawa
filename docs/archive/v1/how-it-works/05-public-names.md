> **Archived v1 doc.** This describes the retired Tilawah v1 stack; its commands, ports and hostnames are historic.
> Current documentation starts at [docs/README.md](../../../README.md).

# What is actually public (Tilawah v2)

Three public hostnames, zero open router ports.

| Name | Goes to | Purpose |
|---|---|---|
| `tilawah.cc` | Cloudflare Worker `open-tilawa` (originless proxied `AAAA 100::` + `tilawah.cc/*` route) | Web app, static `/p2p-index/`, `GET /api/turn-credentials`, optional `/api/fanar/*` |
| `tracker.tilawah.cc` | `cloudflared-tilawah` → `127.0.0.1:8083` (WebSockets) | Stateless WebTorrent WebRTC signaling tracker |
| `gun.tilawah.cc` | `cloudflared-tilawah` → `127.0.0.1:8765` (WebSockets) | Optional anonymous sync-circle relay |

**TURN relay** is served by **Cloudflare Realtime TURN** (`turn.cloudflare.com`, `stun.cloudflare.com`) using short-lived credentials minted by `GET /api/turn-credentials` — no `turn.tilawah.cc` DNS record or home-IP port-forward is needed.

**Retired v1 hostnames:** `console.tilawah.cc`, `staging.tilawah.cc`, `next.tilawah.cc`, `turn.tilawah.cc`, and `turn.quran.us.kg`.

Details: [INFRASTRUCTURE.md](../../../operations/infrastructure.md).
