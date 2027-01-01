import type { Reciter } from '@/types';

import {
  loadP2pIndex,
  MAX_RECITERS_PER_ADAPTER,
  normalizeBaseUrl,
  normalizeRiwaya,
  normalizeStyle,
  normalizeTariq,
  slugifyReciter,
  type AdapterOptions,
  type ListRecitersOptions,
  type P2pIndexEntry,
} from '../types';

export const DEFAULT_MP3QURAN_API = 'https://api.mp3quran.net/v4';
export const DEFAULT_MP3QURAN_CDN = 'https://cdn.mp3quran.net/audio';
const DEFAULT_INDEX_URL = '/p2p-index/mp3quran.json';
const MP3QURAN_WEBSEED_GRACE_MS = 2_500;
const MP3QURAN_ID_OFFSET = 2_000_000;
const MAX_CURSOR_PAGES = 10;

type Mp3QuranTorrentPayload = {
  infohash?: string;
  torrent_url?: string;
  web_seed_url?: string;
  trackers?: string[];
  magnet?: string;
};

type Mp3QuranRiwayah = {
  code?: string;
  name?: string;
};

export type Mp3QuranRecitation = {
  id: number;
  code?: string;
  reciter?: { id?: number; name?: string; name_latin?: string; code?: string } | null;
  riwayahs?: Mp3QuranRiwayah[];
  coverage?: { complete?: boolean; surahs?: number[] } | null;
  style?: string | null;
  tariq?: string | null;
  wajh?: string | null;
  has_ayah_timings?: boolean;
  torrent?: Mp3QuranTorrentPayload | null;
};

type Mp3QuranListResponse = {
  data?: Mp3QuranRecitation[];
  links?: { next?: string | null } | null;
};

export function envMp3QuranApiUrl(): string {
  const envUrl = (import.meta as { env?: Record<string, string> }).env?.VITE_MP3QURAN_API_URL;
  return normalizeBaseUrl(envUrl || DEFAULT_MP3QURAN_API);
}

/** Derive `<cdn>/<reciter_code>/` from MP3Quran v4 recitation `code` (e.g. `ibrahim-akhdar/r1`). */
export function mp3QuranWebSeedBase(code: string | undefined): string | null {
  if (!code) return null;
  const reciterCode = code.split('/')[0]?.trim();
  if (!reciterCode) return null;
  return `${DEFAULT_MP3QURAN_CDN}/${encodeURIComponent(reciterCode)}/`;
}

function nextPageUrl(baseUrl: string, nextLink: string | null | undefined): string | null {
  if (!nextLink) return null;
  if (/^https?:\/\//i.test(nextLink)) return nextLink;
  const origin = new URL(baseUrl).origin;
  return nextLink.startsWith('/') ? `${origin}${nextLink}` : `${baseUrl}/${nextLink}`;
}

function resolveEntry(
  recitation: Mp3QuranRecitation,
  indexed: P2pIndexEntry | undefined,
) {
  const native = recitation.torrent;
  const infoHash = (native?.infohash || indexed?.infoHash || '').trim().toLowerCase();
  const torrentUrl = (native?.torrent_url || indexed?.torrentUrl || '').trim() || null;
  const magnet = (native?.magnet || indexed?.magnet || '').trim();
  if (!torrentUrl && !magnet) return null;

  const rawWebSeed =
    (native?.web_seed_url || indexed?.webSeedUrl || '').trim() ||
    mp3QuranWebSeedBase(recitation.code) ||
    '';
  const webSeedUrl = rawWebSeed ? `${rawWebSeed.replace(/\/+$/, '')}/` : null;
  const rawTrackers = native?.trackers?.length ? native.trackers : indexed?.trackers;
  const trackers = Array.isArray(rawTrackers) && rawTrackers.length > 0 ? rawTrackers : null;
  const sizeBytes =
    typeof indexed?.sizeBytes === 'number' && Number.isFinite(indexed.sizeBytes)
      ? indexed.sizeBytes
      : null;

  return { infoHash, torrentUrl, webSeedUrl, trackers, magnet, sizeBytes };
}

export async function listMp3QuranReciters(
  options: AdapterOptions = {},
  signal?: AbortSignal,
  callOptions?: ListRecitersOptions,
): Promise<Reciter[]> {
  const baseUrl = normalizeBaseUrl(options.apiBaseUrl || envMp3QuranApiUrl());
  const indexUrl = options.indexUrl || DEFAULT_INDEX_URL;
  const fetchImpl = options.fetchImpl ?? fetch;
  const activeSignal = signal ?? options.signal;
  const maxReciters = callOptions?.maxReciters ?? options.maxReciters ?? MAX_RECITERS_PER_ADAPTER;

  const p2pIndexPromise = loadP2pIndex(indexUrl, fetchImpl, activeSignal);
  const rows: Mp3QuranRecitation[] = [];
  let url: string | null = `${baseUrl}/recitations?limit=200`;

  for (let page = 0; page < MAX_CURSOR_PAGES && url; page += 1) {
    const response = await fetchImpl(url, {
      headers: { Accept: 'application/json', 'Accept-Language': 'ar' },
      signal: activeSignal,
    });
    if (!response.ok) {
      throw new Error(`MP3Quran v4 API answered ${response.status}`);
    }
    const body = (await response.json()) as Mp3QuranListResponse;
    if (Array.isArray(body.data)) rows.push(...body.data);
    url = nextPageUrl(baseUrl, body.links?.next);
  }

  const p2pIndex = await p2pIndexPromise;
  const reciters: Reciter[] = [];

  for (const recitation of rows) {
    if (reciters.length >= maxReciters) break;
    if (!recitation || typeof recitation.id !== 'number' || !Number.isFinite(recitation.id)) {
      continue;
    }
    const code = (recitation.code || '').trim();
    if (!code) continue;

    const indexed = p2pIndex[code] ?? p2pIndex[String(recitation.id)];
    const resolved = resolveEntry(recitation, indexed);
    if (!resolved) continue;

    const nameAr = (recitation.reciter?.name || code).trim();
    const nameEn = (recitation.reciter?.name_latin || recitation.reciter?.code || nameAr).trim();
    const riwaya = normalizeRiwaya(recitation.riwayahs?.[0]?.name || recitation.riwayahs?.[0]?.code);
    const surahs = Array.isArray(recitation.coverage?.surahs)
      ? recitation.coverage.surahs.filter((n) => Number.isInteger(n) && n >= 1 && n <= 114)
      : Array.isArray(indexed?.surahs)
        ? indexed.surahs
        : null;
    const slugSuffix = slugifyReciter(code);

    reciters.push({
      id: MP3QURAN_ID_OFFSET + recitation.id,
      name: nameAr,
      nameEn,
      magnet: resolved.magnet,
      infohash: resolved.infoHash,
      riwaya,
      style: normalizeStyle(recitation.style),
      tariqCode: normalizeTariq(recitation.tariq || recitation.wajh),
      complet: Boolean(recitation.coverage?.complete),
      surahs: surahs && surahs.length > 0 ? surahs : null,
      sizeBytes: resolved.sizeBytes,
      slug: slugSuffix ? `mp3q-${slugSuffix}` : '',
      publisherName: 'MP3Quran',
      source: 'mp3quran',
      sourceRef: code,
      torrentUrl: resolved.torrentUrl,
      webSeedUrl: resolved.webSeedUrl,
      webSeedGraceMs: MP3QURAN_WEBSEED_GRACE_MS,
      trackers: resolved.trackers,
      followAlong: null,
    });
  }

  return reciters;
}
