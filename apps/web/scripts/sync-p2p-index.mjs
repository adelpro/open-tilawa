#!/usr/bin/env node
/**
 * Generic BEP 19 P2P index sync driven directly by `ADAPTER_REGISTRY`.
 * Zero hardcoded provider branches: adding/removing a provider in
 * `src/services/sources/index.ts` automatically adds/prunes its index and `.torrent` files.
 *
 * Usage:
 *   node --experimental-strip-types --import ./test/alias-register.mjs \
 *     scripts/sync-p2p-index.mjs [--max-per-provider 10] [--out public/p2p-index] [--dry-run]
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

import {
  ADAPTER_REGISTRY,
  ALL_SOURCE_IDS,
  createFanarAdapter,
  createMp3QuranV4Adapter,
  fetchRecitersFromAdapters,
  MAX_RECITERS_PER_ADAPTER,
} from '../src/services/sources/index.ts';
import {
  buildTorrentBuffer,
  DEFAULT_PIECE_LENGTH,
  DEFAULT_TRACKERS,
} from './build-webseed-torrent.mjs';

function parseArgs(argv) {
  const args = { maxPerProvider: MAX_RECITERS_PER_ADAPTER, out: 'public/p2p-index', dryRun: false };
  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (token === '--dry-run') {
      args.dryRun = true;
    } else if (token === '--max-per-provider' && argv[i + 1]) {
      args.maxPerProvider = Math.max(1, Number(argv[++i]) || MAX_RECITERS_PER_ADAPTER);
    } else if (token === '--out' && argv[i + 1]) {
      args.out = argv[++i];
    }
  }
  return args;
}

const TRACK_TIMEOUT_MS = 45_000;
const TRACK_RETRIES = 2;

async function fetchWithRetry(url, label) {
  let lastErr;
  for (let attempt = 1; attempt <= TRACK_RETRIES + 1; attempt += 1) {
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(TRACK_TIMEOUT_MS) });
      if (!response.ok || !response.body) {
        throw new Error(`HTTP ${response.status}`);
      }
      return response;
    } catch (err) {
      lastErr = err;
      if (attempt <= TRACK_RETRIES) {
        console.warn(`  [${label}] retry ${attempt}/${TRACK_RETRIES} for ${url}: ${err.message}`);
        await new Promise((r) => setTimeout(r, 2_000 * attempt));
      }
    }
  }
  throw new Error(`failed to stream ${url}: ${lastErr?.message || lastErr}`);
}

async function hashFilesStreaming(files, label, pieceLength = DEFAULT_PIECE_LENGTH) {
  const hashes = [];
  let pending = Buffer.alloc(0);
  const measured = [];

  for (let i = 0; i < files.length; i += 1) {
    const file = files[i];
    const response = await fetchWithRetry(file.url, label);
    let fileBytes = 0;
    const reader = response.body.getReader();
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      const chunk = Buffer.from(value);
      fileBytes += chunk.length;
      pending = pending.length === 0 ? chunk : Buffer.concat([pending, chunk]);
      while (pending.length >= pieceLength) {
        const piece = pending.subarray(0, pieceLength);
        pending = pending.subarray(pieceLength);
        hashes.push(crypto.createHash('sha1').update(piece).digest());
      }
    }
    measured.push({ surah: file.surah, name: file.name, length: fileBytes });
    if ((i + 1) % 20 === 0 || i === files.length - 1) {
      console.log(`  [${label}] ${i + 1}/${files.length} tracks`);
    }
  }

  if (pending.length > 0) {
    hashes.push(crypto.createHash('sha1').update(pending).digest());
  }

  return { files: measured, pieces: Buffer.concat(hashes) };
}

function readJsonMap(filePath) {
  try {
    if (!fs.existsSync(filePath)) return {};
    const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const outDir = path.resolve(args.out);
  const torrentsDir = path.join(outDir, 'torrents');
  fs.mkdirSync(torrentsDir, { recursive: true });

  const referencedTorrents = new Set();
  const activeSourceSet = new Set(ALL_SOURCE_IDS);

  for (const id of ALL_SOURCE_IDS) {
    const adapter = ADAPTER_REGISTRY[id];
    const indexPath = path.join(outDir, `${id}.json`);
    const existing = readJsonMap(indexPath);

    if (!adapter?.listSyncTargets) {
      console.log(`[${id}] no listSyncTargets() — skipping (native torrents or disabled)`);
      for (const entry of Object.values(existing)) {
        if (entry?.infoHash) referencedTorrents.add(`${entry.infoHash}.torrent`);
      }
      continue;
    }

    const targets = await adapter.listSyncTargets({ maxReciters: args.maxPerProvider });
    const nextMap = {};
    let added = 0;
    let kept = 0;

    for (const target of targets) {
      const prior = existing[target.key];
      const versionUnchanged = !target.version || prior?.version === target.version;
      const torrentExists =
        prior?.infoHash && fs.existsSync(path.join(torrentsDir, `${prior.infoHash}.torrent`));

      if (prior && versionUnchanged && torrentExists) {
        nextMap[target.key] = prior;
        referencedTorrents.add(`${prior.infoHash}.torrent`);
        kept += 1;
        continue;
      }

      if (args.dryRun) {
        console.log(`[${id}] DRY-RUN would hash ${target.key} (${target.files.length} files)`);
        if (prior?.infoHash) referencedTorrents.add(`${prior.infoHash}.torrent`);
        continue;
      }

      console.log(`[${id}] hashing ${target.key} (${target.files.length} files) from ${target.webSeedUrl}${target.folder}/`);
      try {
        const { files, pieces } = await hashFilesStreaming(target.files, `${id}:${target.key}`, DEFAULT_PIECE_LENGTH);
        const built = buildTorrentBuffer({
          name: target.folder,
          files,
          pieces,
          pieceLength: DEFAULT_PIECE_LENGTH,
          webSeedUrl: target.webSeedUrl,
          trackers: DEFAULT_TRACKERS,
          comment: `open-tilawa BEP 19 (${id}:${target.key})`,
        });

        fs.writeFileSync(path.join(torrentsDir, `${built.infoHash}.torrent`), built.buffer);
        nextMap[target.key] = {
          infoHash: built.infoHash,
          torrentUrl: `/p2p-index/torrents/${built.infoHash}.torrent`,
          webSeedUrl: built.webSeedUrl,
          trackers: DEFAULT_TRACKERS,
          surahs: files.map((f) => f.surah),
          sizeBytes: built.totalBytes,
          ...(target.version ? { version: target.version } : {}),
        };
        referencedTorrents.add(`${built.infoHash}.torrent`);
        // Checkpoint after each reciter so a later timeout never loses finished hashes.
        fs.writeFileSync(indexPath, `${JSON.stringify({ ...existing, ...nextMap }, null, 2)}\n`);
        added += 1;
      } catch (err) {
        console.warn(`[${id}] FAILED ${target.key}: ${err.message} (keeping prior if any)`);
        if (prior && torrentExists) {
          nextMap[target.key] = prior;
          referencedTorrents.add(`${prior.infoHash}.torrent`);
        }
      }
    }

    const pruned = Object.keys(existing).filter((k) => !(k in nextMap)).length;
    if (!args.dryRun) {
      fs.writeFileSync(indexPath, `${JSON.stringify(nextMap, null, 2)}\n`);
    }
    console.log(`[${id}] done: kept=${kept}, added=${added}, pruned=${pruned}`);
  }

  // Build static extension catalogue from active adapters filtered to published torrents.
  if (!args.dryRun) {
    try {
      const localIndexFetch = async (input, init) => {
        const url = typeof input === 'string' ? input : input?.url ?? '';
        if (url.startsWith('/p2p-index/')) {
          const filePath = path.join(outDir, url.slice('/p2p-index/'.length));
          try {
            const data = fs.readFileSync(filePath, 'utf8');
            return new Response(data, { status: 200, headers: { 'Content-Type': 'application/json' } });
          } catch {
            return new Response('not found', { status: 404 });
          }
        }
        return fetch(input, init);
      };

      const allReciters = await fetchRecitersFromAdapters(ALL_SOURCE_IDS, {
        adapters: {
          fanar: createFanarAdapter({ fetchImpl: localIndexFetch }),
          mp3quran: createMp3QuranV4Adapter({ fetchImpl: localIndexFetch }),
        },
        mode: 'all',
        maxPerAdapter: args.maxPerProvider,
      });
      const seenHashes = new Set();
      const rows = [];
      for (const reciter of allReciters) {
        const hash = (reciter.infohash || '').trim().toLowerCase();
        if (!hash || !referencedTorrents.has(`${hash}.torrent`) || seenHashes.has(hash)) {
          continue;
        }
        seenHashes.add(hash);
        rows.push({
          id: reciter.id,
          infohash: hash,
          magnet: reciter.magnet || `magnet:?xt=urn:btih:${hash}`,
          torrentUrl: `/p2p-index/torrents/${hash}.torrent`,
          slug: reciter.slug || '',
          name: reciter.nameEn || reciter.name,
          nameAr: reciter.name,
          riwaya: reciter.riwaya || 'unknown',
          sizeBytes: reciter.sizeBytes ?? null,
          fileCount: Array.isArray(reciter.surahs) ? reciter.surahs.length : (reciter.complet ? 114 : 0),
          surahs: Array.isArray(reciter.surahs) ? reciter.surahs : null,
          source: reciter.source || null,
        });
      }
      const cataloguePath = path.join(outDir, 'catalogue.json');
      fs.writeFileSync(
        cataloguePath,
        `${JSON.stringify({ generatedAt: new Date().toISOString(), reciters: rows }, null, 2)}\n`,
      );
      console.log(`[catalogue] wrote ${rows.length} entries to catalogue.json`);
    } catch (err) {
      console.warn(`[catalogue] failed to build catalogue.json: ${err.message}`);
    }
  }

  // Delete JSON indexes for removed providers.
  for (const entry of fs.readdirSync(outDir, { withFileTypes: true })) {
    if (!entry.isFile() || !entry.name.endsWith('.json')) continue;
    const id = entry.name.slice(0, -5);
    if (id === 'catalogue' || activeSourceSet.has(id)) continue;
    const staleJson = path.join(outDir, entry.name);
    console.log(`removing stale provider index: ${entry.name}`);
    if (!args.dryRun) fs.rmSync(staleJson, { force: true });
  }

  // Delete orphaned `.torrent` files no longer referenced by any active index.
  for (const entry of fs.readdirSync(torrentsDir, { withFileTypes: true })) {
    if (!entry.isFile() || !entry.name.endsWith('.torrent')) continue;
    if (!referencedTorrents.has(entry.name)) {
      console.log(`removing orphan torrent: ${entry.name}`);
      if (!args.dryRun) fs.rmSync(path.join(torrentsDir, entry.name), { force: true });
    }
  }
}

main().catch((err) => {
  console.error(`sync-p2p-index: ${err.message}`);
  process.exit(1);
});
