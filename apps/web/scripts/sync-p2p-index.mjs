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

async function hashFilesStreaming(files, pieceLength = DEFAULT_PIECE_LENGTH) {
  const hashes = [];
  let pending = Buffer.alloc(0);
  const measured = [];

  for (let i = 0; i < files.length; i += 1) {
    const file = files[i];
    const response = await fetch(file.url);
    if (!response.ok || !response.body) {
      throw new Error(`failed to stream ${file.url}: HTTP ${response.status}`);
    }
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
      const { files, pieces } = await hashFilesStreaming(target.files, DEFAULT_PIECE_LENGTH);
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
      added += 1;
    }

    const pruned = Object.keys(existing).filter((k) => !(k in nextMap)).length;
    if (!args.dryRun) {
      fs.writeFileSync(indexPath, `${JSON.stringify(nextMap, null, 2)}\n`);
    }
    console.log(`[${id}] done: kept=${kept}, added=${added}, pruned=${pruned}`);
  }

  // Delete JSON indexes for removed providers.
  for (const entry of fs.readdirSync(outDir, { withFileTypes: true })) {
    if (!entry.isFile() || !entry.name.endsWith('.json')) continue;
    const id = entry.name.slice(0, -5);
    if (!activeSourceSet.has(id)) {
      const staleJson = path.join(outDir, entry.name);
      console.log(`removing stale provider index: ${entry.name}`);
      if (!args.dryRun) fs.rmSync(staleJson, { force: true });
    }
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
