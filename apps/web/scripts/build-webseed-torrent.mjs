#!/usr/bin/env node
/**
 * Build a BEP 19 WebSeed `.torrent` file for a Fanar API or MP3Quran v4 recitation
 * without saving any MP3 bytes to disk.
 *
 * Usage:
 *   node scripts/build-webseed-torrent.mjs --source fanar --asset 11 [--quality 128kbps] [--out public/p2p-index]
 *   node scripts/build-webseed-torrent.mjs --source mp3quran --code ibrahim-akhdar/r1 [--out public/p2p-index]
 *
 * Writes:
 *   <out>/torrents/<infohash>.torrent
 *   <out>/<source>.json  (merged index map keyed by "<asset>:<quality>" or "<code>")
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

export const DEFAULT_PIECE_LENGTH = 524_288; // 512 KiB
export const DEFAULT_TRACKERS = [
  'wss://tracker.tilawah.cc',
  'wss://tracker.openwebtorrent.com',
  'wss://tracker.webtorrent.dev',
];
const FANAR_API = (process.env.VITE_FANAR_API_URL || 'https://api.cms.itqan.dev').replace(/\/+$/, '');
const MP3QURAN_API = (process.env.VITE_MP3QURAN_API_URL || 'https://api.mp3quran.net/v4').replace(/\/+$/, '');
const MP3QURAN_CDN = 'https://cdn.mp3quran.net/audio';

/**
 * Minimal canonical BitTorrent bencode encoder.
 * Strings are UTF-8 encoded, integers are base-10, and dict keys are sorted by raw UTF-8 bytes.
 */
export function bencode(value) {
  if (Buffer.isBuffer(value)) {
    return Buffer.concat([Buffer.from(`${value.length}:`), value]);
  }
  if (value instanceof Uint8Array) {
    const buf = Buffer.from(value);
    return Buffer.concat([Buffer.from(`${buf.length}:`), buf]);
  }
  if (typeof value === 'string') {
    const buf = Buffer.from(value, 'utf8');
    return Buffer.concat([Buffer.from(`${buf.length}:`), buf]);
  }
  if (typeof value === 'number') {
    if (!Number.isInteger(value)) {
      throw new TypeError(`bencode only supports integer numbers, got ${value}`);
    }
    return Buffer.from(`i${value}e`, 'ascii');
  }
  if (Array.isArray(value)) {
    const parts = [Buffer.from('l', 'ascii')];
    for (const item of value) parts.push(bencode(item));
    parts.push(Buffer.from('e', 'ascii'));
    return Buffer.concat(parts);
  }
  if (value && typeof value === 'object') {
    const keys = Object.keys(value)
      .filter((k) => value[k] !== undefined)
      .sort((a, b) => Buffer.compare(Buffer.from(a, 'utf8'), Buffer.from(b, 'utf8')));
    const parts = [Buffer.from('d', 'ascii')];
    for (const key of keys) {
      parts.push(bencode(key));
      parts.push(bencode(value[key]));
    }
    parts.push(Buffer.from('e', 'ascii'));
    return Buffer.concat(parts);
  }
  throw new TypeError(`unsupported bencode value type: ${typeof value}`);
}

/**
 * Assemble a BEP 19 multi-file `.torrent` buffer and compute its SHA-1 `infohash`.
 */
export function buildTorrentBuffer({
  name,
  files,
  pieces,
  pieceLength = DEFAULT_PIECE_LENGTH,
  webSeedUrl,
  trackers = DEFAULT_TRACKERS,
  comment,
}) {
  if (!name || typeof name !== 'string') throw new Error('torrent name is required');
  if (!Array.isArray(files) || files.length === 0) throw new Error('at least one file is required');
  if (!Buffer.isBuffer(pieces) || pieces.length === 0 || pieces.length % 20 !== 0) {
    throw new Error('pieces buffer must be a non-empty multiple of 20 bytes');
  }

  const normalizedWebSeed = `${String(webSeedUrl || '').trim().replace(/\/+$/, '')}/`;
  if (!/^https?:\/\//i.test(normalizedWebSeed)) {
    throw new Error(`invalid BEP 19 webSeedUrl: ${webSeedUrl}`);
  }

  const info = {
    files: files.map((file) => ({
      length: file.length,
      path: [file.name],
    })),
    name,
    'piece length': pieceLength,
    pieces,
  };

  const infoEncoded = bencode(info);
  const infoHash = crypto.createHash('sha1').update(infoEncoded).digest('hex');

  const meta = {
    announce: trackers[0],
    'announce-list': trackers.map((t) => [t]),
    'created by': 'open-tilawa build-webseed-torrent',
    'creation date': Math.floor(Date.now() / 1000),
    info,
    'url-list': [normalizedWebSeed],
  };
  if (comment) meta.comment = comment;

  return {
    infoHash,
    buffer: bencode(meta),
    totalBytes: files.reduce((sum, file) => sum + file.length, 0),
    webSeedUrl: normalizedWebSeed,
  };
}

/**
 * Split Fanar API track URLs into BEP 19 `{ webSeedUrl, folder, files }`.
 * Asserts every track shares the exact same directory prefix.
 */
export function parseFanarWebSeed(tracks) {
  if (!Array.isArray(tracks) || tracks.length === 0) {
    throw new Error('Fanar API returned no tracks');
  }
  let webSeedUrl = null;
  let folder = null;
  const files = [];

  for (const track of tracks) {
    const parsed = new URL(track.audio_url);
    const segments = parsed.pathname.split('/').filter(Boolean);
    if (segments.length < 2) {
      throw new Error(`unexpected Fanar track URL layout: ${track.audio_url}`);
    }
    const fileName = segments.pop();
    const dirName = segments.pop();
    const prefix = `${parsed.origin}/${segments.join('/')}/`;

    if (webSeedUrl === null) {
      webSeedUrl = prefix;
      folder = dirName;
    } else if (prefix !== webSeedUrl || dirName !== folder) {
      throw new Error(`tracks do not share one BEP 19 directory: ${track.audio_url}`);
    }

    files.push({
      surah: Number(track.surah_number),
      name: fileName,
      url: track.audio_url,
      declaredLength: Number(track.size_bytes) || 0,
    });
  }

  files.sort((a, b) => a.surah - b.surah);
  return { webSeedUrl, folder, files };
}

/**
 * Derive BEP 19 `{ webSeedUrl, folder, files }` from an MP3Quran v4 recitation code and surah list.
 */
export function parseMp3QuranWebSeed(code, surahs) {
  const [reciterCode, riwayaDir] = String(code || '').split('/');
  if (!reciterCode || !riwayaDir) {
    throw new Error(`expected MP3Quran v4 code like "ibrahim-akhdar/r1", got "${code}"`);
  }
  if (!Array.isArray(surahs) || surahs.length === 0) {
    throw new Error(`no surahs listed for MP3Quran v4 recitation "${code}"`);
  }
  const webSeedUrl = `${MP3QURAN_CDN}/${encodeURIComponent(reciterCode)}/`;
  const folder = riwayaDir;
  const files = [...surahs]
    .sort((a, b) => a - b)
    .map((surah) => {
      const name = `${String(surah).padStart(3, '0')}.mp3`;
      return {
        surah,
        name,
        url: `${webSeedUrl}${encodeURIComponent(folder)}/${name}`,
        declaredLength: 0,
      };
    });

  return { webSeedUrl, folder, files };
}

async function hashTracksStreaming(files, pieceLength = DEFAULT_PIECE_LENGTH) {
  const hashes = [];
  let pending = Buffer.alloc(0);
  const measuredFiles = [];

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
    measuredFiles.push({ surah: file.surah, name: file.name, length: fileBytes });
    if ((i + 1) % 10 === 0 || i === files.length - 1) {
      console.log(`  hashed ${i + 1}/${files.length} tracks`);
    }
  }

  if (pending.length > 0) {
    hashes.push(crypto.createHash('sha1').update(pending).digest());
  }

  return { files: measuredFiles, pieces: Buffer.concat(hashes) };
}

function parseArgs(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (token.startsWith('--')) {
      const key = token.slice(2);
      args[key] = argv[i + 1];
      i += 1;
    }
  }
  return args;
}

async function fetchFanarTracks(assetId, qualitySlug) {
  const query = new URLSearchParams({ page_size: '1000' });
  if (qualitySlug) query.set('quality', qualitySlug);
  const headers = { Accept: 'application/json' };
  const apiKey = process.env.FANAR_API_KEY?.trim();
  if (apiKey) headers['X-API-Key'] = apiKey;

  const response = await fetch(`${FANAR_API}/recitations/${encodeURIComponent(assetId)}/?${query}`, { headers });
  if (!response.ok) throw new Error(`Fanar API answered ${response.status} for asset ${assetId}`);
  const body = await response.json();
  const tracks = Array.isArray(body.results) ? body.results : [];
  if (tracks.length === 0) throw new Error(`Fanar API returned no tracks for asset ${assetId}`);
  return parseFanarWebSeed(tracks);
}

async function fetchMp3QuranTracks(code) {
  const reciterCode = code.split('/')[0];
  const response = await fetch(`${MP3QURAN_API}/recitations?reciter=${encodeURIComponent(reciterCode)}&limit=100`, {
    headers: { Accept: 'application/json', 'Accept-Language': 'ar' },
  });
  if (!response.ok) throw new Error(`MP3Quran v4 API answered ${response.status} for ${reciterCode}`);
  const body = await response.json();
  const match = (body.data || []).find((item) => item.code === code);
  if (!match) throw new Error(`MP3Quran v4 recitation "${code}" not found`);
  return parseMp3QuranWebSeed(code, match.coverage?.surahs || []);
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const source = args.source;
  const outDir = path.resolve(args.out || 'public/p2p-index');
  const pieceLength = Number(args['piece-length']) || DEFAULT_PIECE_LENGTH;

  let indexKey;
  let layout;
  if (source === 'fanar') {
    if (!args.asset) throw new Error('missing --asset <id> for --source fanar');
    layout = await fetchFanarTracks(args.asset, args.quality);
    indexKey = args.quality ? `${args.asset}:${args.quality}` : String(args.asset);
  } else if (source === 'mp3quran') {
    if (!args.code) throw new Error('missing --code <reciter/riwaya> for --source mp3quran');
    layout = await fetchMp3QuranTracks(args.code);
    indexKey = args.code;
  } else {
    throw new Error('usage: --source <fanar|mp3quran> (--asset <id> | --code <reciter/riwaya>) [--out <dir>]');
  }

  console.log(`Hashing ${layout.files.length} tracks from ${layout.webSeedUrl}${layout.folder}/ ...`);
  const { files, pieces } = await hashTracksStreaming(layout.files, pieceLength);
  const built = buildTorrentBuffer({
    name: layout.folder,
    files,
    pieces,
    pieceLength,
    webSeedUrl: layout.webSeedUrl,
    trackers: DEFAULT_TRACKERS,
    comment: `open-tilawa BEP 19 (${source}:${indexKey})`,
  });

  const torrentsDir = path.join(outDir, 'torrents');
  fs.mkdirSync(torrentsDir, { recursive: true });
  const torrentPath = path.join(torrentsDir, `${built.infoHash}.torrent`);
  fs.writeFileSync(torrentPath, built.buffer);

  const indexPath = path.join(outDir, `${source}.json`);
  const currentIndex = fs.existsSync(indexPath)
    ? JSON.parse(fs.readFileSync(indexPath, 'utf8'))
    : {};

  currentIndex[indexKey] = {
    infoHash: built.infoHash,
    torrentUrl: `/p2p-index/torrents/${built.infoHash}.torrent`,
    webSeedUrl: built.webSeedUrl,
    trackers: DEFAULT_TRACKERS,
    surahs: files.map((f) => f.surah),
    sizeBytes: built.totalBytes,
  };
  fs.writeFileSync(indexPath, `${JSON.stringify(currentIndex, null, 2)}\n`);

  console.log(`Wrote ${torrentPath} (${built.buffer.length} bytes)`);
  console.log(`Updated ${indexPath} [${indexKey}] infoHash=${built.infoHash}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((err) => {
    console.error(`build-webseed-torrent: ${err.message}`);
    process.exit(1);
  });
}
