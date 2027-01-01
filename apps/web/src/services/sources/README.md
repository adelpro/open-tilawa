# Provider Sources Registry

`apps/web/src/services/sources/` is the **single source of truth** for external Quran audio APIs in Tilawah v2. The player, prerender script, generic `.torrent` sync script (`scripts/sync-p2p-index.mjs`), and GitHub Action (`.github/workflows/sync-p2p-index.yml`) all read `ADAPTER_REGISTRY` from `index.ts`.

## Add a new provider (2 steps)

1. Create `apps/web/src/services/sources/<id>/` with:
   - `reciters.ts` — lists up to `maxReciters` (`10` by default) reciters with BEP 19 `torrentUrl` + `webSeedUrl`.
   - `sync.ts` *(optional)* — implements `listSyncTargets()` if the provider does not yet serve native `.torrent` files.
   - `timings.ts` *(optional)* — implements `loadSurahTimings()` for follow-along word timings.
   - `index.ts` — exports the `ReciterSourceAdapter` object (`supportsQuality`, `listReciters`, optional `listQualities`, `listSyncTargets`, `loadSurahTimings`).
2. Register the adapter in `apps/web/src/services/sources/index.ts` (`ALL_SOURCE_IDS`, `SOURCE_PRIORITY`, `ADAPTER_REGISTRY`) and add `<id>` to `ReciterSourceId` in `apps/web/src/types/reciter.ts`.

Nothing in `.github/workflows/sync-p2p-index.yml` or `scripts/sync-p2p-index.mjs` needs to be edited — the next sync picks up the new provider automatically.

## Remove a provider (2 steps)

1. Delete `apps/web/src/services/sources/<id>/`.
2. Remove `<id>` from `sources/index.ts` and `types/reciter.ts`.

On the next run, `scripts/sync-p2p-index.mjs` automatically deletes `public/p2p-index/<id>.json` and any orphaned `.torrent` files.
