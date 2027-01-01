import type { NormalizedSurahTimings } from '@/services/follow-along';
import type { RecitationStyle, Reciter, ReciterSourceId } from '@/types';

export type { RecitationStyle, ReciterSourceId };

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

/** Strip Arabic diacritics/tatweel and fold common orthographic variants for matching. */
export function stripArabic(raw: string | null | undefined): string {
  return (raw ?? '')
    .normalize('NFKD')
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Normalize riwayah labels from Fanar API and MP3Quran v4 into the app's canonical keys. */
export function normalizeRiwaya(raw: string | null | undefined): string {
  const folded = stripArabic(raw).toLowerCase();
  if (!folded) return 'unknown';
  if (folded.includes('hafs') || folded.includes('حفص')) return 'Hafs';
  if (folded.includes('warsh') || folded.includes('ورش')) return 'Warsh';
  if (folded.includes('qalon') || folded.includes('qalun') || folded.includes('قالون')) return 'Qalon';
  return stripArabic(raw);
}

/** Normalize recitation style across MP3Quran v4 structured `style` and Fanar Arabic titles. */
export function normalizeStyle(raw: string | null | undefined): RecitationStyle {
  const folded = stripArabic(raw).toLowerCase();
  if (!folded) return 'unknown';
  if (folded.includes('muallim') || folded.includes('معلم')) return 'muallim';
  if (folded.includes('mujawwad') || folded.includes('مجود')) return 'mujawwad';
  if (folded.includes('archival') || folded.includes('نادره') || folded.includes('تراثي')) return 'archival';
  if (folded.includes('murattal') || folded.includes('مرتل')) return 'murattal';
  return 'unknown';
}

/** Extract canonical tariq/wajh tokens from MP3Quran structured fields or Fanar titles. */
export function normalizeTariq(raw: string | null | undefined): string | null {
  const folded = stripArabic(raw).toLowerCase();
  if (!folded) return null;

  const tokens: string[] = [];
  if (folded.includes('shatib') || folded.includes('شاطبي')) tokens.push('shatibiyyah');
  if (folded.includes('tayyib') || folded.includes('طيبه')) tokens.push('tayyibah');
  if (folded.includes('qasr') || folded.includes('قصر')) tokens.push('qasr');
  if (folded.includes('tawassut') || folded.includes('توسط')) tokens.push('tawassut');
  if (folded.includes('silah') || folded.includes('صله')) tokens.push('silah');
  if (folded.includes('sukun') || folded.includes('سكون')) tokens.push('sukun');
  if (folded.includes('بجمع') || /\bjam\b/.test(folded)) tokens.push('jam');

  if (tokens.length > 0) return tokens.join('-');
  // Preserve short structured ASCII codes (e.g. from MP3Quran `tariq` / `wajh`).
  if (/^[a-z0-9_-]+$/.test(folded)) return folded;
  return null;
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
