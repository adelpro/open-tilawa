# Store fields — copy and paste

Both stores: Arabic first, then the English twin. The Arabic below was gated through uslub (voice-adel); re-gate if you edit it.

---

## Chrome Web Store

| Field | Value |
| --- | --- |
| **Name** (≤75) | `Tilawah Companion` |
| **Summary** (≤132) | `Holds the recitations you choose and shares them with Tilawa listeners while your browser runs.` |
| **Category** | **Productivity** (Education is the only credible alternative; Productivity describes a background tool) |
| **Language** | Arabic, then English (submit both listings) |
| **Detailed description** | `store/listing-en.md` → Long description (Arabic: `store/listing-ar.md`) |
| **Privacy policy URL** | `https://adelpro.us.kg/open-tilawa/privacy.html` |
| **Terms URL** (if asked) | `https://adelpro.us.kg/open-tilawa/terms.html` |
| **Support / contact** | `contact@tilawah.cc` |
| **Homepage** | `https://tilawah.cc` |
| **Screenshots** (1280×800) | `store/screens/{welcome,reciters,settings,about}-1280x800.png` |
| **Small promo tile** (440×280) | `store/screens/promo-440x280.png` |
| **Marquee** (1400×560, optional) | `store/screens/marquee-1400x560.png` |
| **Store icon** (128×128) | `store/icon-128.png` |

### Single purpose

> To hold recitations the user selects and seed them to Tilawa listeners over WebRTC.

### Host permission justifications (required, one per row)

| Host | Justification |
| --- | --- |
| `https://tilawah.cc/*` | Reads the static P2P catalogue (`/p2p-index/catalogue.json`), downloads `.torrent` files for chosen reciters, and requests short-lived TURN credentials (`/api/turn-credentials`) for WebRTC peer connectivity. |

### Remote code

> No. All code ships inside the package; the WebTorrent client is the site's own published browser bundle, included in the zip.

### Privacy practices questionnaire

| Question | Answer | Why |
| --- | --- | --- |
| Personally identifiable information | **No** | no account, no email, no name |
| Health information | No | — |
| Financial and payment information | No | — |
| Authentication information | No | — |
| Personal communications | No | — |
| Location | No | — |
| Web history | **No** | no `tabs`, no `history`; Chrome/Edge ship no content scripts, Firefox's one script relays a single message on tilawah.cc and reads no page |
| User activity | No | no analytics, no clicks, no keystrokes |
| Website content | **No** | it reads a public JSON API, not the pages the user visits |
| Sold to third parties | **No** (certify) | — |
| Used for unrelated purposes | **No** (certify) | — |
| Used for creditworthiness | **No** (certify) | — |

---

## Firefox AMO

| Field | Value |
| --- | --- |
| **Name** (≤50) | `Tilawah Companion` |
| **Summary** (≤250) | `Holds the Qur'an recitations you choose and shares them with Tilawa listeners over WebRTC while your browser runs. No account, no analytics, and you set the disk and upload limits.` |
| **Categories** | **Productivity**, second choice **Other** |
| **Tags** | `quran`, `recitations`, `seeding`, `webtorrent`, `privacy` |
| **Description** | `store/listing-en.md` (Arabic: `store/listing-ar.md`) |
| **Homepage** | `https://tilawah.cc` |
| **Support email** | `contact@tilawah.cc` |
| **Privacy policy** | `https://adelpro.us.kg/open-tilawa/privacy.html` |
| **License** | the repository's own license (MIT if `LICENSE` says so) |
| **Screenshots** | the four 1280×800 cards, same as Chrome |
| **Icon** | `store/icon-128.png` |

### Data collection (AMO's consent panel)

> **None of the above.** The extension collects nothing: no identifiers, no analytics, no crash reports. It does not read pages or tabs.

### Reviewer notes

> To test: Follow is the default mode — open tilawah.cc in another tab and play any reciter, or switch to Manual in the extension settings and tick any reciter from the catalogue. It fetches verified pieces via the upstream BEP 19 WebSeed listed in the `.torrent` and starts boosting listeners over WebRTC; the tracker at `tracker.tilawah.cc` then counts one more peer. Network calls: the static catalogue and `.torrent` files at `tilawah.cc/p2p-index/`, ephemeral ICE credentials at `tilawah.cc/api/turn-credentials`, the upstream audio CDNs listed inside each `.torrent` `url-list`, and the WebSocket trackers. Firefox additionally relays the site's `tilawah:play` message through its single `https://tilawah.cc/*` content script.

---

## What the extension actually contacts

| Host | When | Why |
| --- | --- | --- |
| `tilawah.cc` | daily catalogue check, on add, and on engine startup | static `/p2p-index/catalogue.json`, `.torrent` files, and ephemeral `/api/turn-credentials` |
| upstream CDNs in `.torrent` `url-list` | only when a chosen recitation needs bytes | BEP 19 HTTP Range audio pieces |
| `wss://tracker.tilawah.cc` | while seeding | announces this browser as a peer |
| two public `wss://` trackers from the torrent's announce list | while seeding | fallback discovery; they see the same per-session peer id |
| Cloudflare Realtime STUN/TURN | when peers negotiate WebRTC | direct NAT traversal or relayed peer delivery when direct UDP is blocked |

No other host is contacted. There is no backend of ours that receives anything.
