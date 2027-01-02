# Tilawah Companion

<p align="center">
  <img src="store/icon-128.png" alt="Tilawah Companion icon" width="96">
</p>

A browser extension that holds the Qur'an recitations you choose or follow and
seeds them to Tilawa listeners over WebRTC — no account, no daemon, no tab left
open. Version `2.0.0` (Chrome/Edge MV3, Firefox MV2).

- Architecture, modes, permissions and privacy:
  [docs/extension.md](../../docs/extension.md)
- Store listing, packaging and reviewer notes:
  [store/DEPLOY-GUIDE.md](store/DEPLOY-GUIDE.md)
- Old v1 probe results: [docs/archive/v1/extension/PROBES.md](../../docs/archive/v1/extension/PROBES.md)
- Old 0.2.x submission docs: `docs/archive/v1/extension/store/`
- Store screenshots and icon: `store/screens/branded/`, `store/icon-128.png`
  (shown in [docs/extension.md](../../docs/extension.md#store-screenshots))

## Install

- Chrome — https://chromewebstore.google.com/detail/tilawah-companion/jfbadgomkkhmemefgckcadjfoldojekk
- Edge — https://microsoftedge.microsoft.com/addons/detail/tilawah-companion/nolphcjcahcbkkiohdkdmkkcdableoom
- Firefox — https://addons.mozilla.org/firefox/addon/tilawah-companion/

## How it works

One engine (`src/lib/engine.ts`) and two hosts. On Chrome MV3 the engine lives in
an **offscreen document** (`reasons: ['WEB_RTC']`), which has no lifetime limit;
on Firefox MV2 it lives in the **persistent background page**. Both read the same
message contract (`src/lib/messages.ts`), so nothing above the host layer knows
which browser it is on. The engine holds torrents in OPFS and shares verified
512 KiB pieces; it never picks what to hold.

The background owns the clock: every 30 minutes it asks the host what the
machine allows (battery, metered, schedule), pauses or resumes the engine,
repaints the badge, and once a day diffs the public catalogue — reporting new or
re-imported reciters, never adding them. Every minute it repaints the badge so
it follows the swarm.

The site tells the extension what is playing on `tilawah.cc` with one
fire-and-forget `tilawah:play` message (40-hex infohash). In Follow (the
default) and Mixed modes the background adds/refreshes that reciter in the follow
list; manual picks and the reciter playing now are never evicted. Chrome/Edge
use `externally_connectable`; Firefox has one minimal `https://tilawah.cc/*`
message-relay content script (`src/entrypoints/firefox-bridge.content.ts`), no
DOM reads.

Pure logic is tested without a browser: catalogue diff, follow rotation,
selection/storage plan, run limits, badge colour, settings parsing, messages,
new-reciter notices, settings sync. `npm run probe` is the browser half.

## Commands

```bash
npm install
npm run dev            # Chrome, hot reload
npm run dev:firefox    # Firefox (MV2)
npm run compile        # tsc --noEmit
npm test               # vitest (17 test files)
npm run build          # .output/chrome-mv3
npm run build:firefox  # .output/firefox-mv2
npm run audit          # manifest permission/version allow-list (fails the build)
npm run zip            # .output/tilawah-companion-<version>-chrome.zip
npm run zip:firefox    # .output/tilawah-companion-<version>-firefox.zip
npm run site           # regenerate site/{privacy,terms}.html from src/lib/legal.ts
npm run probe          # real browser: download, persist after reload, tracker presence
npm run screenshots    # store screenshots into store/screenshots
```

Node 22 is required. The probe runs headful under `xvfb-run` because Chrome 137+
ignores `--load-extension`; Playwright's bundled Chromium does not.

`TILAWAH_DEV_KEY=1 npm run build` pins an unpacked dev build to Chrome id
`opbhejfgfikjgnckojangiodobblkjfi` (targeted from staging only). Never set it for
store packages.

## The rules the code keeps

1. **The badge is a colour, never a number.** Text badges overflow at four
   characters and read like notification counts; the sentence lives in the tooltip.
2. **A manual pick is never evicted, nor what is playing now.** Manual adds over
   the cap or disk budget are refused and name what to remove; only follow-list
   rotation trims the oldest.
3. **Sync never downloads anything.** A new catalogue row is a notification (and
   a pending count in the popup), never an add. In Manual mode, play notices
   change nothing.
4. **You choose the defaults; it obeys them.** Follow mode is the default
   (`followCap: 2`), upload capped at 1 Mbps, disk budget 6 GB, pause on battery
   (below 20%) and metered connections; a browser that cannot report a thing
   (`null`, e.g. Firefox battery) runs instead of blocking.

## Privacy and terms

`src/lib/legal.ts` is the single source for the About screen and the Pages copies
`site/privacy.html` / `site/terms.html` (`npm run site`). Do not hand-edit the
HTML; edit the TS source. Published by `.github/workflows/extension-pages.yml`.
