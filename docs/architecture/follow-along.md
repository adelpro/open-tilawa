# Follow-along (word timings)

**Status in v2: the UI and text data exist, but word timings cannot load.**
The timing backend was served by the retired v1 admin API and has not been
re-wired to a v2 source yet.

## What works

- Text data ships in the web bundle under `apps/web/public/data/quran`
  (Hafs) and `/data/quran/warsh` (Warsh al-Azraq), plus mushaf line data
  (`src/services/mushaf-lines`). `src/services/quran-text` loads surah JSON
  from `/data/quran/<edition>/<surah>.json`.
- Availability gate: `src/utils/follow-along-gate.ts`
  (`getFollowAlongAvailability`) enables follow-along only when:
  - the user setting is on;
  - riwaya is Hafs, or Warsh with a tariq other than `asbahani`;
  - the reciter row advertises verified timings: `followAlong.available`,
    `verified`, `surahs > 0`, matching edition.
- The Fanar adapter sets `followAlong` when the recitation's
  `timing_level === 'word'` (`services/sources/fanar/reciters.ts:243-253`):
  edition `hafs` or `warsh`, provider `itqan`, release = recitation id,
  surahs = surah count, `verified: true`. MP3Quran rows have `followAlong:
  null`.
- The stage UI (`src/components/follow-along-stage.tsx`) and its pure helpers
  (`services/follow-along/index.ts`: `ayahAt`, `wordAt`,
  `buildAyahWordIntervals`, `providerWordToStored`) are present and covered by
  `test/follow-along.test.ts`.

## What is not wired

- `loadSurahTimings()` in `services/follow-along/index.ts` calls
  `${VITE_ADMIN_API_URL}/api/public/timings/<reciterId>/<surah>`. It returns
  `null` immediately when `VITE_ADMIN_API_URL` is unset — and no v2 config sets
  it. The adapter `loadSurahTimings` stubs in `fanar/timings.ts` and
  `mp3quran/timings.ts` also return `null`, and
  `loadSurahTimingsFromAdapter()` is unused.
- The stage treats `null` timings as `loadFailed`.
- `apps/web/src/sw.js` still registers a `NetworkFirst` route for
  `/api/public/timings/`; the Worker has no such route.
- The timing-parsing conventions in the old
  [v1 data-sources note](../archive/v1/follow-along/data-sources.md) (admin
  volume JSON, `GET /api/public/timings/:reciterId/:surah`) are retired along
  with the admin API.
- Reciter IDs are now adapter IDs (`1_000_000+…` for Fanar, `2_000_000+…` for
  MP3Quran), not v1 admin row IDs.

## To make it work again

Pick a v2 timing source (for example an `itqan` release fetch keyed by
`followAlong.release`/`edition`), implement it in the adapter's
`loadSurahTimings()` or a new client service, and make
`follow-along-stage.tsx` call `loadSurahTimingsFromAdapter()` instead of the
legacy admin URL. Until then, docs and release notes should treat follow-along
as unavailable.
