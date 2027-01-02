> **Archived v1 doc.** This describes the retired Tilawah v1 stack; its commands, ports and hostnames are historic.
> Current documentation starts at [docs/README.md](../../../README.md).

# Follow-Along Data Sources & Pinned Digests

All Qur'an text, ahkam annotations, printed Mushaf line breaks, and fonts used by Tilawah's follow-along mode (`تتبّع التلاوة`) are pinned by SHA-256 digest and verified offline by `node apps/web/scripts/verify-quran-data.mjs`.

## 1. Hafs ʿan ʿĀṣim (`6,236` ayahs / `8,820` printed lines)

- **Text:** Tanzil Quran Text (Uthmani v1.0.2) — `CC-BY-3.0` with Tanzil terms
  - URL: `https://github.com/cpfair/quran-tajweed/files/7281388/quran-uthmani.txt`
  - SHA-256: `abe6447a5d29bb126383ba9120628060cf96dc9ef5b402a506fc251f6ed0b9a2`
- **Ahkam / tajweed:** `cpfair/quran-tajweed` commit `6689c33bf3d903d1ef75bef62a83750e0a5a7737` — `CC-BY-4.0`
  - Path: `output/tajweed.hafs.uthmani-pause-sajdah.json`
  - SHA-256: `151d616ad37a4cc21a80f20d5e1104c5b408375107ddd4d71247dea4c05ebf67`
- **Corpus digest (`\n`-joined):** `379fc74a2312d28a3331b07cadd96843f3871bbcb43c1310275dc8d2ac75ac9e`
- **Printed Mushaf lines (`604` pages / `8,820` lines / `77,429` word refs / `6,236` markers):**
  - Manifest: `apps/web/public/data/mushaf/manifest.json` (`1aa01d929faec2c56b72b77c4f4128a3c12c88abcc5ed17dfb824231a0fa2207`)

## 2. Warsh ʿan Nāfiʿ — ṭarīq al-Azraq (`6,214` verses / `8,819` printed lines)

Warsh al-Azraq is **enabled by default** alongside Hafs. ṭarīq al-Aṣbahānī and all other riwāyāt (`Qalon`, `al-Douri`, etc.) are strictly disabled by the riwaya gate to avoid mismatched text or timings.

- **Text:** QUD Technologies King Fahd Warsh word corpus (`corpus_sources/warsh/scripts/king-fahd/quran.json`, tag `v3.0.10`)
  - Git blob: `6b79fa72d1a5000199216abdd73b29f9c4ea3fd3`
  - SHA-256: `895afacb310d319d1f75f112f675732b9f783b4ff85e2d272a6d118c4fbdbc3d`
  - Change vs `v3.0.5` (`bf2da89a...`): ayah `43:58` adds the iqlāb small high meem `U+06E2` (`جَدَلاَۖ` → `جَدَلاَۢۖ`).
- **Ahkam / tajweed:** `quranic-phonemizer==3.0.10` (`MIT`)
  - `canonDigest`: `cfd0519a9e2f1d4a190a84ea7f83709b`
  - `warsh-tajweed.json` SHA-256: `3bfe968a04da5d5c87933875db757bd0fce6e1d476c78f016428c2d7edc3e013`
  - Totals: `6,214` verses, `77,425` words, `6,133` annotated verses, `50,043` annotations, `0` blocked verses
- **Corpus digest (`\n`-joined):** `b8324c0816f003ae46b7bd4bb6ff1d22c6bc552a5f60c2e8628d8a56aecfb4ca`
- **Printed Mushaf lines (`604` pages / `8,819` lines / `77,425` word refs / `6,214` markers, from KFGQPC `UthmanicWarsh V21.docx`):**
  - Manifest: `apps/web/public/data/mushaf/warsh/manifest.json` (`a2cd821961d61fd47873465e66de1c49bc3149b0f1fdb13d95107e97198dfb17`)

## 3. Self-Hosted Fonts (`apps/web/public/fonts/`)

| File | License | SHA-256 |
|---|---|---|
| `digitalkhatt-madina.otf` | SIL OFL 1.1 (`OFL-DigitalKhatt.txt`) | `1df4fbe15aeba013a7ce7fcc89cddba1e5ba3798e451dca7aec7bdd53b442aae` |
| `kfgqpc-warsh.ttf` | KFGQPC Warsh V21 EULA (`KFGQPC-WARSH-EULA.txt`, unmodified) | `57e48b5ac7bd7c17fb1f727853376dc9fd01e49d7cfad4dc851981991159cca1` |
| `KFGQPC-WARSH-EULA.txt` | EULA | `fab9ab52b630bc37eeda7ff3754fe2f427c1d768a092e66c14026a74e616f0db` |
| `ayat-quran-2.ttf` | Bundled ayah medallion font | `fbc9bee7f4d638668ed016547a65a229b16bfbc8c1f7c3df78cefcc138cd4505` |
| `amiri-regular.woff2` | SIL OFL 1.1 | `e570f3fd5215a0b96f62231f894c918c9b9532bb447cfff97ac323a9d78cd916` |

## 4. Audio & Timing Providers (Separate From `.torrent` Files)

Normalized per-surah word timings live on the admin volume (`<DATA_DIR>/timings/<reciterId>/<surah>.json`) and are served via `GET /api/public/timings/:reciterId/:surah`. They are never bundled into `.torrent` archives, so timings can be refreshed without changing torrent `infohash` values.

- **MP3Quran API v4 (`https://api.mp3quran.net/v4`):**
  - Timing releases (`2026.12.99` and newer): bulk CDN JSON with `word_timings`, `ayah_timings`, `alignment.text_source.edition` (`hafs` / `warsh`), and per-file `audio.sha256` + `bytes`.
  - Notice: word-level timings from MP3Quran v4 are produced automatically.
  - Canonical Tier-3 backup audio: `https://cdn.mp3quran.net/audio/{code}/{surah:03d}.mp3` (`CORS: *`, `Accept-Ranges: bytes`).
- **Fanar / Itqan CMS (`https://api.cms.itqan.dev`):**
  - License: `CC-BY-NC-ND` (non-commercial, verbatim, attributed to both Itqan / Fanar and each original institutional publisher).
  - Supports word timings when `timing_level === "word"` via `?surah=N&include_words=true` (`words_timings`).

Quran Foundation (`apis.quran.foundation`) has been removed from `apps/admin` because its 2026-12-28 developer terms forbid P2P/rehosted audio and prepackaged API bundles.
