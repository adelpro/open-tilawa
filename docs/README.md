# Tilawah documentation

<p align="center">
  <img src="../apps/web/public/images/icon.png" alt="Tilawah" width="260">
</p>

Tilawah v2 has no central media server: the browser streams BEP 19 HTTP web
seeds straight from upstream CDNs, shares pieces with other listeners over
WebRTC, and stores only accounts/sync state on a small Gun relay. Start with
the three architecture pages, then the operations page that matches what you
are changing.

> **Rule of thumb:** read the code first; if a doc disagrees with the code, the
> code is right and the doc needs fixing.

## Start here

| Page | Answers |
|---|---|
| [Architecture overview](architecture/overview.md) | What runs where: Cloudflare Worker, static P2P index, tracker, Gun relay, TURN, upstream providers |
| [Streaming](architecture/streaming.md) | How a reciter row becomes sound: torrent session, BEP 19 ranges, Service Worker stream, peer sharing, failovers |
| [Adapters & P2P index](architecture/adapters-and-index.md) | Provider adapters, normalisation/dedupe, the weekly index sync, env vars, verification checklist |
| [Follow-along](architecture/follow-along.md) | What is wired today and what is a known gap |
| [Extension](extension.md) | Tilawah Companion v2: what it is, modes, privacy, how it fits the swarm |

## Accounts & sync

| Page | Answers |
|---|---|
| [Where your account lives](architecture/accounts/07-where-accounts-live.md) | The keypair "ring" and the Gun relay — signed, not encrypted |
| [One tap, two counters](architecture/accounts/08-favourites-and-views.md) | What a favourite and a view write, and how often |
| [Multi-device sync](architecture/accounts/GUN_MULTI_DEVICE_SYNC.md) | Data layout, pairing, settings/favorites sync contract |
| [Auth and rings](architecture/accounts/AUTH_AND_RINGS.md) | Engineering version: keypair, pairing ticket, sync scope, diagrams |

## Operations

| Page | Answers |
|---|---|
| [Infrastructure](operations/infrastructure.md) | Worker deploy, TURN, tracker, Gun relay, tunnel, ports, hostnames, secrets |
| [Releasing](operations/releasing.md) | Version bumps, deploy order, cache purge, post-deploy verification, extension packaging |

## App-local references

| Page | Answers |
|---|---|
| [apps/web/README.md](../apps/web/README.md) | Service worker, streaming path, build commands, legacy nginx notes |
| [apps/web/src/services/sources/README.md](../apps/web/src/services/sources/README.md) | Add or remove a provider adapter |
| [apps/extension/README.md](../apps/extension/README.md) | Extension build, hosts, test suite, invariants |
| [apps/extension/store/DEPLOY-GUIDE.md](../apps/extension/store/DEPLOY-GUIDE.md) | Packaging and publishing to Chrome, Edge and Firefox stores |

## Design & background

| Page | Answers |
|---|---|
| [DESIGN.md](../DESIGN.md) | Visual system: type, spacing, palette, components |
| [Theme system case study](case-studies/theme-system.md) | How the palette system was built |
| [Articles](articles/) | Dated write-ups (historic) |

## Archive

[archive/v1/](archive/v1/README.md) holds the retired v1 pages. They describe a
stack that no longer exists; do not follow their instructions.
