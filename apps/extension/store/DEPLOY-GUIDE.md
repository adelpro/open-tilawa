# Tilawah Companion v2.0.0 — Multi-Store Deployment Guide

This guide covers building, packaging, reviewing, and publishing **Tilawah Companion v2.0.0** to the **Chrome Web Store**, **Microsoft Edge Add-ons**, and **Mozilla Firefox Add-ons (AMO)**.

---

## 1. New Role in Tilawah v2: Opt-In P2P Booster

In Tilawah v1, listeners relied on self-hosted storage nodes (`/media/`), a central catalogue server (`console.tilawah.cc`), and a self-hosted `coturn` relay. In **Tilawah v2**:

- Playback is always guaranteed by upstream CORS-enabled Quran audio CDNs via **BEP 19 HTTP WebSeeds** (512 KiB SHA-1-verified pieces loaded on demand with HTTP `Range` / `206 Partial Content`).
- **Tilawah Companion** is an **opt-in browser P2P booster** — no desktop BitTorrent client and no self-hosted node are required.
- Users default to **Follow** mode (automatically caches what they listen to on `tilawah.cc` under their chosen cap, rotating the oldest), with **Manual** and **Mixed** modes one click away. The extension caches verified audio pieces locally in **OPFS** (Origin Private File System) and serves them directly to other Tilawah listeners over WebRTC (`RTCDataChannel`).
- **Follow mode now works in Firefox too** via a strictly scoped `https://tilawah.cc/*`-only message relay content script (`firefox-bridge.content.ts`, included in Firefox MV2 builds only; Chrome/Edge MV3 still ship zero content scripts). No DOM reads, no tab/history access, zero extra permissions.
- It fetches **ephemeral TURN credentials** from `https://tilawah.cc/api/turn-credentials` (Cloudflare Realtime TURN, 1 h TTL, allowlisted extension origins) so peers behind mobile CGNAT, symmetric NATs, and restrictive Wi-Fi can exchange cached pieces reliably.
- **Smaller permission footprint:** `https://console.tilawah.cc/*` and `https://staging.tilawah.cc/*` are **removed**. Only **`https://tilawah.cc/*`** remains in `host_permissions` and `externally_connectable`.

---

## 2. Build & Package Commands (Node 22)

> **Never set `TILAWAH_DEV_KEY=1` for store builds.** Store packages must omit the manifest `key` field so each store assigns/keeps its official ID.

```bash
cd apps/extension
npm ci
npm run compile
npm test
npm run build
npm run build:firefox
npm run audit
npm run zip
npm run zip:firefox
```

Expected artifacts in `.output/`:
- `.output/tilawah-companion-2.0.0-chrome.zip` — MV3 package for **Chrome Web Store** AND **Microsoft Edge Add-ons** (identical build).
- `.output/tilawah-companion-2.0.0-firefox.zip` — MV2 package for **Firefox AMO**.

Verify zip root rule before uploading (every store rejects a wrapper folder):
```bash
unzip -l .output/tilawah-companion-2.0.0-chrome.zip | head -n 10
# Must list `manifest.json` at the root, not `chrome-mv3/manifest.json`.
```

Create the clean **AMO source archive** (required because the bundle is minified):
```bash
cd /home/adelpro/code/open-tilawa
zip -r apps/extension/.output/tilawah-companion-2.0.0-sources.zip apps/extension \
  -x "apps/extension/node_modules/*" \
     "apps/extension/.output/*" \
     "apps/extension/.wxt/*" \
     "apps/extension/store/*.zip"
```

---

## 3. Store-by-Store Upload Checklist

### A. Chrome Web Store
- **Listing:** `https://chromewebstore.google.com/detail/tilawah-companion/jfbadgomkkhmemefgckcadjfoldojekk`
- **Package:** `.output/tilawah-companion-2.0.0-chrome.zip`
- **Steps:**
  1. Open **Chrome Web Store Developer Dashboard** → select **Tilawah Companion**.
  2. **Package → Upload new package** → upload `tilawah-companion-2.0.0-chrome.zip`.
  3. **Privacy Practices:**
     - Confirm **Single purpose**: *To hold recitations the user selects and boost Tilawa listeners by sharing verified audio pieces over WebRTC.*
     - Verify `host_permissions` shows **only** `https://tilawah.cc/*` (`console.tilawah.cc` is gone — reduced permissions speed up review).
     - Confirm **Remote code**: *No* (WebTorrent is bundled inside the zip).
     - Confirm **Data collection**: *None* (no PII, no analytics, no browsing history, no tabs access).
  4. **Store Listing:** update EN/AR descriptions from `listing-en.md` / `listing-ar.md`, paste the release notes below.
  5. Submit for review.

### B. Microsoft Edge Add-ons (Partner Center)
- **Listing:** `https://microsoftedge.microsoft.com/addons/detail/tilawah-companion/nolphcjcahcbkkiohdkdmkkcdableoom`
- **Package:** `.output/tilawah-companion-2.0.0-chrome.zip` *(same MV3 zip as Chrome)*
- **Steps:**
  1. Open **Partner Center → Edge extensions → Tilawah Companion → Packages**.
  2. Click **Update**, upload `tilawah-companion-2.0.0-chrome.zip`.
  3. Confirm permissions justification lists only `storage`, `unlimitedStorage`, `alarms`, `notifications`, `offscreen`, and `https://tilawah.cc/*`.
  4. Paste EN + AR release notes in **Notes for certification** / **What's new**.
  5. Submit for review.

### C. Mozilla Firefox Add-ons (AMO)
- **Listing:** `https://addons.mozilla.org/firefox/addon/tilawah-companion/`
- **Package:** `.output/tilawah-companion-2.0.0-firefox.zip`
- **Source archive:** `.output/tilawah-companion-2.0.0-sources.zip`
- **Steps:**
  1. Open **AMO Developer Hub → Tilawah Companion → Upload New Version**.
  2. Upload `tilawah-companion-2.0.0-firefox.zip`.
  3. When asked **Do you need to submit source code?**, select **Yes** and upload `tilawah-companion-2.0.0-sources.zip`.
  4. Paste these exact build instructions in the reviewer notes:
     ```
     Node 22 required. From the archive root (`apps/extension`):
       npm ci
       npm run build:firefox
     Output is written to `.output/firefox-mv2/`.
     Note: WebTorrent's ES module bundle ships in `public/webtorrent.min.js` and is loaded via a literal absolute path (`import('/webtorrent.min.js')`).
     ```
  5. Confirm `browser_specific_settings.gecko.data_collection_permissions` is `{ "required": ["none"], "optional": [] }` (enforced by manifest).
  6. Confirm the single `content_scripts` entry matches `["https://tilawah.cc/*"]` only — it relays `tilawah:play` window messages (40-hex infohash) so Follow mode works in Firefox without `externally_connectable`.
  7. Paste EN + AR release notes and submit.

---

## 4. Ready-to-Paste Release Notes (`2.0.0`)

### English
```
Version 2.0.0 — Full compatibility with Tilawah v2:
- Works as an opt-in P2P booster on top of Tilawah's serverless v2 architecture — no central storage server or desktop torrent client needed.
- Follow mode is now the default: automatically caches what you listen to on tilawah.cc under your chosen cap, rotating the oldest.
- Follow mode now works in Firefox too via a minimal https://tilawah.cc/* message relay (zero extra permissions; Chrome & Edge MV3 ship zero content scripts).
- Reads the reciter catalogue and BEP 19 .torrent metadata directly from tilawah.cc/p2p-index/, dropping the console.tilawah.cc host permission to minimize permissions.
- Supports upstream BEP 19 WebSeeds (including CORS header sanitization for R2/S3 CDNs) and fetches short-lived Cloudflare Realtime TURN credentials so peers behind mobile CGNAT and strict NATs can exchange cached audio pieces reliably.
```

### العربية (gated via uslub / fasaha)
```
الإصدار 2.0.0 — التوافق الكامل مع بنية تلاوة v2:
تعمل الإضافة الآن معزّزًا لشبكة الند للند فوق بنية تلاوة الجديدة من دون الحاجة إلى خادم تخزين مركزي.
قراءة قائمة القرّاء وملفات التورنت مباشرةً من tilawah.cc/p2p-index/، مع إزالة صلاحية console.tilawah.cc لتقليص الصلاحيات إلى الحدّ الأدنى.
دعم WebSeeds (BEP 19) من المصادر الأصلية، واستخدام بيانات TURN مؤقتة عبر Cloudflare Realtime TURN لتحسين الاتصال عبر الشبكات المقيّدة والهواتف.
أصبح نمط المتابعة هو الوضع الافتراضي، كما بات يعمل في فايرفوكس أيضًا عبر وسيط رسائل مقتصر على tilawah.cc من دون أذونات إضافية.
```

---

## 5. Reviewer Test Flow (All Stores)

> To test: open the extension options, tick any reciter from the catalogue (`https://tilawah.cc/p2p-index/catalogue.json`), and press **Start / ابدأ المشاركة**. The extension downloads verified 512 KiB pieces from the upstream BEP 19 CDN listed in the `.torrent` file, persists them in OPFS, announces to `wss://tracker.tilawah.cc`, and uses ephemeral ICE/TURN servers from `https://tilawah.cc/api/turn-credentials` to serve pieces over WebRTC. Network calls are limited to `tilawah.cc`, the upstream audio CDNs in each `.torrent` `url-list`, WebSocket trackers, and Cloudflare Realtime STUN/TURN.
