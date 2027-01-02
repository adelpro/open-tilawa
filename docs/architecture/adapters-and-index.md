# Provider adapters and the static P2P index

The web app has no database-backed catalogue. Reciter rows come live from two
provider APIs; the static `/p2p-index/` directory (built weekly and committed)
supplies BEP 19 `.torrent` descriptors, the extension catalogue, and the
deployed-site check.

## Adapter registry

`apps/web/src/services/sources/` is the single source of truth for providers.

- `ALL_SOURCE_IDS = ['fanar', 'mp3quran']` and `ADAPTER_REGISTRY` in
  `services/sources/index.ts`.
- `ReciterSourceAdapter` (`services/sources/types.ts`) implements
  `listReciters`, optional `listQualities`, optional `listSyncTargets`, optional
  `loadSurahTimings`.
- Enabled providers come from `VITE_RECITER_SOURCES` (default: both). The build
  passes `fanar,mp3quran`.
- `MAX_RECITERS_PER_ADAPTER = 10` in `types.ts` caps both runtime lists and the
  sync script.
- How to add/remove a provider: `services/sources/README.md`.

### Normalisation and dedupe

Helpers in `services/sources/types.ts:91-141`:

- `stripArabic` — NFKD, drops harakat/tatweel, folds `أإآٱ→ا`, `ة→ه`, `ى→ي`.
- `normalizeRiwaya` — `Hafs`, `Warsh`, `Qalon`, or the stripped text.
- `normalizeStyle` — `murattal`, `mujawwad`, `muallim`, `archival`, `unknown`.
- `normalizeTariq` — joined tokens (`shatibiyyah`, `tayyibah`, `qasr`, …) or a
  short ASCII code, else `null`.

`sources/index.ts:27-78` dedupes by stripped name (honorifics removed, `عبد `
folded) + riwaya + style. In `merge` mode a later copy from a *different*
provider becomes an `alternates` entry on the winner; same-provider distinct
rows are kept. Rows sort by Arabic collator. The mode (`all` / `primary` /
`merge`), provider priority and per-provider quality toggles live in
`utils/source-preferences.ts` (stored in `localStorage`).

## Fanar adapter

`apps/web/src/services/sources/fanar/`

- Base API: `https://api.cms.itqan.dev` (`VITE_FANAR_API_URL` overrides; can be
  set to `/api/fanar` to use the Worker proxy).
- Static index: `/p2p-index/fanar.json`, keyed `<recitationId>:<qualitySlug>`
  (or `<recitationId>` for the default quality).
- `listFanarReciters()` fetches `/recitations/?page_size=200`
  (`Accept-Language: ar`) and the static index in parallel; throws on non-OK.
- Per recitation: name = `reciter.name || name`; riwaya normalised from
  `riwayah.name`; `complet = surahs_count >= 114`; one quality selected
  (preferred quality slug, else default-first); torrent descriptor comes from the
  native `quality.torrent` fields (`infohash`, `torrent_url`, `web_seed_url`,
  `trackers`, `magnet`) with the index entry as fallback; rows without
  `torrentUrl || magnet` are skipped.
- IDs: `1_000_000 + id * 100 + qualityIndex`; slug `fanar-<id>-<slug>` (or
  `fanar-<id>` for the first quality); `sourceRef = "<id>:<qualitySlug>"`.
- `followAlong` metadata is set when `timing_level === 'word'` (see
  [follow-along.md](follow-along.md)).
- `sync.ts`: default quality only; reads `/recitations/?page_size=200` (adding
  `X-API-Key` from `process.env.FANAR_API_KEY` when the sync runs in CI) then
  `/recitations/<id>/?page_size=1000`; requires all tracks share one folder
  prefix; index key = `String(recitation.id)`.
- `timings.ts`: currently returns `null` (no client timing source wired).

## MP3Quran v4 adapter

`apps/web/src/services/sources/mp3quran/`

- API: `https://api.mp3quran.net/v4` (`VITE_MP3QURAN_API_URL`), CDN base
  `https://cdn.mp3quran.net/audio`, index `/p2p-index/mp3quran.json`.
- `listMp3QuranReciters()` pages `/recitations?limit=200` following
  `links.next` (up to 10 pages) while loading the index in parallel.
- Per recitation: requires `code`; descriptor from native `torrent` → index entry
  → derived CDN web seed (`${CDN}/${reciterCode}/`); requires `torrentUrl ||
  magnet`. Name/nameEn; riwaya from `riwayahs[0]`, style from `style`, tariq
  from `tariq || wajh`; `complet = coverage.complete`; suras from
  `coverage.surahs` (1–114) else the index.
- IDs: `2_000_000 + id`; slug `mp3q-<slug(code)>`; `sourceRef = code`;
  `followAlong: null`.
- `sync.ts`: `code` is split as `reciterCode/riwayaDir`; files are
  `001.mp3…` from `coverage.surahs`; URLs `${CDN}/${reciterCode}/${riwayaDir}/
  <nnn>.mp3`; index key = full `code`.
- `timings.ts`: currently returns `null`.

## The static P2P index

`apps/web/scripts/sync-p2p-index.mjs` (run by
`.github/workflows/sync-p2p-index.yml`, Sundays 03:00 UTC and
`workflow_dispatch`, Node 22, commits changed files to the repo):

1. For each provider calls `adapter.listSyncTargets({ maxReciters })`.
   Entries whose `version` is unchanged and whose `.torrent` still exists are
   kept as-is.
2. Otherwise it streams every track, SHA-1-hashes 512 KiB pieces
   (`DEFAULT_PIECE_LENGTH = 524288`) and writes a BEP 19 multi-file torrent
   with `scripts/build-webseed-torrent.mjs`: `info.files`, `piece length`,
   `pieces`, `announce`/`announce-list`, `url-list` (the CDN base), plus
   `comment`.
3. Emits into `apps/web/public/p2p-index/`:
   - `<provider>.json` — index key → `{ infoHash, torrentUrl: "/p2p-index/
     torrents/<hash>.torrent", webSeedUrl, trackers, surahs, sizeBytes }`
   - `torrents/<infohash>.torrent`
   - `catalogue.json` — unified roster consumed by Tilawah Companion and
     `scripts/check-deployed.mjs` (built from adapters in `mode: 'all'`,
     filtered to referenced torrents). It is **not** read by the web app itself.
   - stale provider JSON and orphaned `.torrent` files are deleted.

Current committed index has 19 entries (9 Fanar + 10 MP3Quran); a full run
depends on network access to both APIs. `.github/workflows/sync-p2p-index.yml`
uses the `FANAR_API_KEY` secret and the `VITE_FANAR_API_URL` /
`VITE_MP3QURAN_API_URL` repo variables when set.

Trackers embedded in generated `.torrent`s: `wss://tracker.tilawah.cc` plus
public WebSocket trackers (`build-webseed-torrent.mjs`). The same list is in
`src/constants/trackers-list.ts`.

### Running the sync manually

The workflow runs automatically **weekly** (Sundays `03:00 UTC`, `cron: '0 3 * * 0'`) at **`10` reciters per provider** (`max_per_provider` default `'10'`). Trigger it on demand in any of three ways:

1. **GitHub Actions UI:** **Actions → Sync BEP 19 P2P Index → Run workflow** (branch `main`, optional `max_per_provider`, default `10`).
2. **GitHub CLI:**
   ```bash
   gh workflow run sync-p2p-index.yml --ref main -f max_per_provider=10
   ```
3. **Locally (Node 22+):**
   ```bash
   cd apps/web
   # Preview without hashing/writing:
   node --experimental-strip-types --import ./test/alias-register.mjs \
     scripts/sync-p2p-index.mjs --max-per-provider 10 --out public/p2p-index --dry-run
   # Full sync (FANAR_API_KEY is optional):
   node --experimental-strip-types --import ./test/alias-register.mjs \
     scripts/sync-p2p-index.mjs --max-per-provider 10 --out public/p2p-index
   ```

## Environment variables

| Scope | Variable | Default | Purpose |
|---|---|---|---|
| Build (public) | `VITE_RECITER_SOURCES` | all (`fanar,mp3quran` in builds) | Enabled adapters |
| Build (public) | `VITE_FANAR_API_URL` | `https://api.cms.itqan.dev` | Fanar API base, or `/api/fanar` for the Worker proxy |
| Build (public) | `VITE_MP3QURAN_API_URL` | `https://api.mp3quran.net/v4` | MP3Quran v4 API base |
| Build (public) | `SITE_URL` | `https://tilawah.cc` | Canonical URLs, sitemap, prerender origin |
| Build (public) | `VITE_TELEMETRY_ENABLED` | `false` | Optional telemetry consent gate — see note below |
| Build (public) | `VITE_GUN_PEERS` | `wss://gun.tilawah.cc/gun` | Comma-separated Gun relay peers |
| Worker secret | `TURN_KEY_ID` | *(needed for TURN)* | Cloudflare Realtime TURN key id |
| Worker secret | `TURN_KEY_API_TOKEN` | *(needed for TURN)* | Cloudflare Realtime TURN API token |
| Worker var | `TURN_CREDENTIAL_TTL` | `3600` | Credential TTL seconds, clamped `60`–`86400` |
| Worker secret | `FANAR_API_KEY` | *(optional)* | Injected as `X-API-Key` by `/api/fanar/*` |
| Worker var | `FANAR_API_ORIGIN` | `https://api.cms.itqan.dev` | Upstream for `/api/fanar/*` |
| Compose | `TRACKER_PORT` | `8083` | Host loopback port mapping for the tracker (see note) |

Notes:

- **Telemetry:** the client batcher exists (`src/utils/telemetry.ts`) but
  `VITE_TELEMETRY_URL` is set nowhere and the Worker has no ingest route, so
  telemetry currently sends nothing. Treat `VITE_TELEMETRY_ENABLED` as a
  dormant gate.
- **Tracker port:** the compose file maps `127.0.0.1:${TRACKER_PORT}:8083` and
  sets `PORT`, but the image's `CMD` pins `--port 8083`; change the Dockerfile
  command to use another port.
- `sync-p2p-index.yml` reads `FANAR_API_KEY` from repo secrets; the browser
  bundle never sends a Fanar key.

## Cloudflare Worker config (`apps/web/wrangler.jsonc`)

- `name: "open-tilawa"`, `main: "./worker/index.ts"`,
  `compatibility_date: "2027-01-01"`.
- `assets.directory: "./dist"`, `binding: "ASSETS"`,
  `not_found_handling: "single-page-application"`,
  `run_worker_first: ["/api/*"]`.
- `observability.logs` enabled with `head_sampling_rate: 0.1`,
  `invocation_logs: true`, `traces.enabled: false`.
- `vars.FANAR_API_ORIGIN`: `https://api.cms.itqan.dev`. Secrets
  (`TURN_KEY_ID`, `TURN_KEY_API_TOKEN`, `FANAR_API_KEY`) are set in the
  Cloudflare dashboard, never in git.

## Verification checklist

1. `https://tilawah.cc/` returns `200`; `/p2p-index/catalogue.json` returns the
   committed entries.
2. `GET https://tilawah.cc/api/turn-credentials` returns `200`,
   `Cache-Control: no-store`, JSON `iceServers` array. It is `[]` when
   `TURN_KEY_ID`/`TURN_KEY_API_TOKEN` are unset and a populated Cloudflare list
   when configured; `scripts/check-deployed.mjs` currently accepts either, so
   check the length printed by the script if TURN matters. Cross-origin browser
   requests are rejected with `403`.
3. `wss://tracker.tilawah.cc/` and `wss://gun.tilawah.cc/gun` complete
   WebSocket upgrades.
4. Play a Fanar and an MP3Quran reciter cold (no peers): expect `206` responses
   on `/webtorrent/*` and upstream CDN ranges, and seeking mid-surah.
5. Open the same reciter on two browsers/devices: the stream sheet peer count
   rises and falls on tab close; Cloudflare TURN serves blocked peers.
6. Extension: build `apps/extension`, install `.output/chrome-mv3` or
   `.output/firefox-mv2`, confirm Follow is the default mode and
   `npm run audit` passes.
