import {
  MAX_RECITERS_PER_ADAPTER,
  normalizeBaseUrl,
  type AdapterOptions,
  type ProviderSyncTarget,
} from '../types';

import { envFanarApiUrl, type FanarRecitation } from './reciters';

type FanarTrack = {
  surah_number: number;
  audio_url: string;
};

function splitFanarTracks(tracks: FanarTrack[]) {
  if (tracks.length === 0) return null;
  let webSeedUrl: string | null = null;
  let folder: string | null = null;
  const files: { surah: number; name: string; url: string }[] = [];

  for (const track of tracks) {
    const parsed = new URL(track.audio_url);
    const segments = parsed.pathname.split('/').filter(Boolean);
    if (segments.length < 2) return null;
    const fileName = segments.pop()!;
    const dirName = segments.pop()!;
    const prefix = `${parsed.origin}/${segments.join('/')}/`;
    if (webSeedUrl === null) {
      webSeedUrl = prefix;
      folder = dirName;
    } else if (prefix !== webSeedUrl || dirName !== folder) {
      return null;
    }
    files.push({ surah: Number(track.surah_number), name: fileName, url: track.audio_url });
  }

  files.sort((a, b) => a.surah - b.surah);
  return { webSeedUrl: webSeedUrl!, folder: folder!, files };
}

/** Enumerate up to `maxReciters` Fanar API default-quality sync targets for BEP 19 hashing. */
export async function listFanarSyncTargets(
  options: AdapterOptions = {},
  syncOptions?: { maxReciters?: number; signal?: AbortSignal },
): Promise<ProviderSyncTarget[]> {
  const baseUrl = normalizeBaseUrl(options.apiBaseUrl || envFanarApiUrl());
  const fetchImpl = options.fetchImpl ?? fetch;
  const activeSignal = syncOptions?.signal ?? options.signal;
  const maxReciters = syncOptions?.maxReciters ?? options.maxReciters ?? MAX_RECITERS_PER_ADAPTER;

  const envApiKey = (globalThis as { process?: { env?: Record<string, string> } }).process?.env?.FANAR_API_KEY?.trim();
  const headers: Record<string, string> = { Accept: 'application/json', 'Accept-Language': 'ar' };
  if (envApiKey) headers['X-API-Key'] = envApiKey;

  const response = await fetchImpl(`${baseUrl}/recitations/?page_size=200`, {
    headers,
    signal: activeSignal,
  });
  if (!response.ok) {
    throw new Error(`Fanar API answered ${response.status}`);
  }

  const body = (await response.json()) as { results?: FanarRecitation[] };
  const rows = (Array.isArray(body.results) ? body.results : []).slice(0, maxReciters);
  const targets: ProviderSyncTarget[] = [];

  for (const recitation of rows) {
    if (!recitation || typeof recitation.id !== 'number') continue;
    const detailRes = await fetchImpl(`${baseUrl}/recitations/${recitation.id}/?page_size=1000`, {
      headers,
      signal: activeSignal,
    });
    if (!detailRes.ok) continue;
    const detail = (await detailRes.json()) as { results?: FanarTrack[] };
    const layout = splitFanarTracks(Array.isArray(detail.results) ? detail.results : []);
    if (!layout) continue;

    // Fanar index keys use "<assetId>" for default quality.
    targets.push({
      key: String(recitation.id),
      webSeedUrl: layout.webSeedUrl,
      folder: layout.folder,
      files: layout.files,
    });
  }

  return targets;
}
