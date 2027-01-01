import type { NormalizedSurahTimings } from '@/services/follow-along';
import type { Reciter, ReciterSourceId } from '@/types';

export type { ReciterSourceId };

/** Hard default cap per provider adapter during v2 alpha. */
export const MAX_RECITERS_PER_ADAPTER = 10;

export type QualityOption = {
  slug: string;
  label: string;
  isDefault?: boolean;
  bitrateKbps?: number | null;
};

export type ProviderSyncFile = {
  surah: number;
  name: string;
  url: string;
};

export type ProviderSyncTarget = {
  key: string;
  webSeedUrl: string;
  folder: string;
  files: ProviderSyncFile[];
  version?: string;
};

export type P2pIndexEntry = {
  infoHash: string;
  torrentUrl?: string;
  webSeedUrl?: string;
  trackers?: string[];
  surahs?: number[];
  sizeBytes?: number;
  magnet?: string;
  version?: string;
};

export type P2pIndexMap = Record<string, P2pIndexEntry>;

export type AdapterOptions = {
  fetchImpl?: typeof fetch;
  apiBaseUrl?: string;
  indexUrl?: string;
  signal?: AbortSignal;
  preferredQuality?: string | null;
  maxReciters?: number;
};

export type ListRecitersOptions = {
  preferredQuality?: string | null;
  maxReciters?: number;
};

export interface ReciterSourceAdapter {
  readonly id: ReciterSourceId;
  readonly supportsQuality?: boolean;
  listReciters(signal?: AbortSignal, options?: ListRecitersOptions): Promise<Reciter[]>;
  listQualities?(signal?: AbortSignal): Promise<QualityOption[]>;
  listSyncTargets?(options?: {
    maxReciters?: number;
    signal?: AbortSignal;
  }): Promise<ProviderSyncTarget[]>;
  loadSurahTimings?(
    reciter: Reciter,
    surah: number,
    signal?: AbortSignal,
  ): Promise<NormalizedSurahTimings | null>;
}

const VALID_SOURCES = new Set<ReciterSourceId>(['fanar', 'mp3quran']);

/** Parse comma-separated `VITE_RECITER_SOURCES` (e.g. `"fanar,mp3quran"`). */
export function parseEnabledSources(raw: string | undefined | null): ReciterSourceId[] {
  if (!raw || typeof raw !== 'string') return [];
  const seen = new Set<ReciterSourceId>();
  const out: ReciterSourceId[] = [];
  for (const part of raw.split(',')) {
    const id = part.trim().toLowerCase() as ReciterSourceId;
    if (VALID_SOURCES.has(id) && !seen.has(id)) {
      seen.add(id);
      out.push(id);
    }
  }
  return out;
}

/** Normalize riwayah labels from Fanar API and MP3Quran v4 into the app's canonical keys. */
export function normalizeRiwaya(raw: string | null | undefined): string {
  const value = (raw ?? '').trim().toLowerCase();
  if (!value) return 'unknown';
  if (value.includes('hafs') || value.includes('حفص')) return 'Hafs';
  if (value.includes('warsh') || value.includes('ورش')) return 'Warsh';
  if (value.includes('qalon') || value.includes('qalun') || value.includes('قالون')) return 'Qalon';
  return raw!.trim();
}

/** Fetch an optional static P2P index JSON; returns `{}` when absent or unreachable. */
export async function loadP2pIndex(
  url: string,
  fetchImpl: typeof fetch,
  signal?: AbortSignal,
): Promise<P2pIndexMap> {
  try {
    const response = await fetchImpl(url, {
      headers: { Accept: 'application/json' },
      signal,
    });
    if (!response.ok) return {};
    const body = (await response.json()) as unknown;
    if (!body || typeof body !== 'object' || Array.isArray(body)) return {};
    return body as P2pIndexMap;
  } catch {
    return {};
  }
}

export function slugifyReciter(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function normalizeBaseUrl(raw: string): string {
  return raw.trim().replace(/\/+$/, '');
}
