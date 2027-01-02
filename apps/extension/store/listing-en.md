# Tilawah Companion — store listing (English)

**Name:** Tilawah Companion
**Short description (132 max):** Holds the recitations you choose and shares them with Tilawa listeners while your browser runs.

## Long description

Tilawah Companion keeps a copy of the Qur'an recitations you choose or follow on your own computer,
and shares them with people listening at tilawah.cc.

Tilawah streams every recitation from upstream audio CDNs via BEP 19 HTTP WebSeeds and from other listeners' browsers. This extension acts as an opt-in P2P booster: it caches recitations inside your browser (OPFS), stays connected while your browser is open, and shares verified audio pieces over WebRTC (with short-lived Cloudflare Realtime TURN relay support for mobile/strict-NAT peers) to relieve upstream CDNs and speed up playback.

**Three modes, you choose.** Follow is the default: it keeps what you play on tilawah.cc, newest first, rotating the oldest under a cap you set (two reciters by default). Manual keeps only the reciters you tick. Mixed keeps your own picks untouched beside a rotating follow list. Reciters you picked yourself are never removed, and neither is the recitation playing right now.

**What it asks of you, and what it never asks.** Disk space and a share of your upload, both capped
by you: how many reciters to keep, the disk budget (6 GB by default), the upload rate (1 Mbps by
default), and the hours it may run. It pauses on battery and metered connections unless you turn
that off. A new reciter in the catalogue is a notification, never a download.

**What it does not do.** No account. No persistent identifier. No analytics. It does not read your
pages, your tabs, or your history; Chrome and Edge ship no content script at all, and Firefox
includes only a minimal `https://tilawah.cc/*` message relay so Follow mode works there. Like every
torrent client it joins with a random per-session protocol peer id, which names nobody and changes
each run, and the torrent's announce list includes public trackers beside Tilawa's. Removing a reciter
deletes its copy from your disk. Uninstalling deletes everything.

The recitations are freely distributed recordings. The extension grants no rights over them and
claims none.

Privacy policy: https://adelpro.us.kg/open-tilawa/privacy.html
Terms: https://adelpro.us.kg/open-tilawa/terms.html

## Single purpose statement (for review)

To hold recitations the user selects and seed them to Tilawa listeners over WebRTC.

## Permission justifications

| Permission | Why |
| --- | --- |
| `storage` | Keeps the user's settings and the list of reciters they chose. |
| `unlimitedStorage` | One recitation is 0.1–2.6 GB; a website's storage allowance cannot hold it. |
| `alarms` | One daily check of the public reciter list, and a wake-up for the seed engine. |
| `notifications` | Tells the user when the catalogue publishes a new reciter, if they opted in. |
| `offscreen` (Chrome) | Hosts the WebRTC seed engine in a hidden document so sharing continues after the service worker is evicted. Justification string: "Keeps a WebRTC seed alive for the Tilawa Qur'an corpus while the extension is running." |
| `host_permissions` `https://tilawah.cc/*` | Reads the static P2P catalogue (`/p2p-index/catalogue.json`), fetches selected `.torrent` files, and requests short-lived TURN credentials (`/api/turn-credentials`). |

Three holding modes, a disk limit you set, and a meter showing what's held.

No remote code — the WebTorrent bundle is shipped inside the extension. No `tabs`, no `history`, no `<all_urls>`. Chrome and Edge MV3 ship zero content scripts; Firefox MV2 includes one minimal `https://tilawah.cc/*`-only message relay so Follow mode works there without `externally_connectable` (it reads no page content).
