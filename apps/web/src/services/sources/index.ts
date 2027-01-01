import type { NormalizedSurahTimings } from '@/services/follow-along';
import type { Reciter } from '@/types';
import { sortByArabicName } from '@/utils/reciter-order';

import { FanarAdapter } from './fanar';
import { Mp3QuranV4Adapter } from './mp3quran';
import {
  MAX_RECITERS_PER_ADAPTER,
  parseEnabledSources,
  type QualityOption,
  type ReciterSourceAdapter,
  type ReciterSourceId,
} from './types';

export const ALL_SOURCE_IDS: readonly ReciterSourceId[] = ['fanar', 'mp3quran'];

const SOURCE_PRIORITY: Record<ReciterSourceId, number> = {
  fanar: 0,
  mp3quran: 1,
};

export const ADAPTER_REGISTRY: Record<ReciterSourceId, ReciterSourceAdapter> = {
  fanar: FanarAdapter,
  mp3quran: Mp3QuranV4Adapter,
};

export function getAdapter(id: ReciterSourceId): ReciterSourceAdapter {
  return ADAPTER_REGISTRY[id];
}

function normalizeIdentityKey(name: string, riwaya: string): string {
  const cleanName = name
    .normalize('NFKD')
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^(?:الشيخ|القارئ|القاري)\s+/, '')
    .toLowerCase();
  return `${cleanName}|${riwaya.trim().toLowerCase()}`;
}

/**
 * Deduplicate reciters across sources:
 * 1. Priority order puts Fanar API ahead of MP3Quran v4.
 * 2. Exact `infohash` match collapses duplicates first.
 * 3. Normalized `(name, riwaya)` match collapses cross-source mirrors.
 */
export function dedupeReciters(reciters: Reciter[]): Reciter[] {
  const ordered = [...reciters].sort((a, b) => {
    const pa = a.source ? SOURCE_PRIORITY[a.source] : 99;
    const pb = b.source ? SOURCE_PRIORITY[b.source] : 99;
    return pa - pb;
  });

  const seenHashes = new Set<string>();
  const seenKeys = new Set<string>();
  const out: Reciter[] = [];

  for (const reciter of ordered) {
    const hash = (reciter.infohash || '').trim().toLowerCase();
    const key = normalizeIdentityKey(reciter.name, reciter.riwaya);
    if (hash && seenHashes.has(hash)) continue;
    if (key && seenKeys.has(key)) continue;
    if (hash) seenHashes.add(hash);
    if (key) seenKeys.add(key);
    out.push(reciter);
  }

  return sortByArabicName(out, (reciter) => reciter.name);
}

/**
 * Fetch reciters from the enabled adapters in parallel.
 * Uses `Promise.allSettled` so one failing API never blocks the other.
 */
export async function fetchRecitersFromAdapters(
  enabledSources: ReciterSourceId[],
  options?: {
    adapters?: Partial<Record<ReciterSourceId, ReciterSourceAdapter>>;
    signal?: AbortSignal;
    qualities?: Partial<Record<ReciterSourceId, string | null>>;
    maxPerAdapter?: number;
    dedupe?: boolean;
  },
): Promise<Reciter[]> {
  const registry = options?.adapters ?? ADAPTER_REGISTRY;
  const targets = enabledSources
    .map((id) => registry[id])
    .filter((adapter): adapter is ReciterSourceAdapter => Boolean(adapter));

  if (targets.length === 0) return [];

  const results = await Promise.allSettled(
    targets.map((adapter) =>
      adapter.listReciters(options?.signal, {
        preferredQuality: options?.qualities?.[adapter.id] ?? null,
        maxReciters: options?.maxPerAdapter ?? MAX_RECITERS_PER_ADAPTER,
      }),
    ),
  );

  const collected: Reciter[] = [];
  let fulfilledCount = 0;

  for (let i = 0; i < results.length; i += 1) {
    const result = results[i];
    if (result.status === 'fulfilled') {
      fulfilledCount += 1;
      collected.push(...result.value);
    } else {
      console.warn(`Reciter adapter "${targets[i].id}" failed:`, result.reason);
    }
  }

  if (fulfilledCount === 0) {
    throw new Error('All enabled reciter adapters failed');
  }

  return options?.dedupe === false
    ? sortByArabicName(collected, (reciter) => reciter.name)
    : dedupeReciters(collected);
}

/** Fetch dynamic quality options for a provider if its adapter exposes `listQualities()`. */
export async function listQualitiesForSource(
  id: ReciterSourceId,
  signal?: AbortSignal,
): Promise<QualityOption[]> {
  const adapter = ADAPTER_REGISTRY[id];
  if (!adapter?.supportsQuality || !adapter.listQualities) return [];
  try {
    return await adapter.listQualities(signal);
  } catch {
    return [];
  }
}

/** Dispatch timing lookup to the reciter's own source adapter when supported. */
export async function loadSurahTimingsFromAdapter(
  reciter: Reciter,
  surah: number,
  signal?: AbortSignal,
): Promise<NormalizedSurahTimings | null> {
  if (!reciter.source) return null;
  const adapter = ADAPTER_REGISTRY[reciter.source];
  if (!adapter?.loadSurahTimings) return null;
  return adapter.loadSurahTimings(reciter, surah, signal);
}

export { createFanarAdapter, FanarAdapter, listFanarQualities } from './fanar';
export { createMp3QuranV4Adapter, mp3QuranWebSeedBase, Mp3QuranV4Adapter } from './mp3quran';
export { MAX_RECITERS_PER_ADAPTER, parseEnabledSources } from './types';
export type {
  AdapterOptions,
  ListRecitersOptions,
  P2pIndexEntry,
  P2pIndexMap,
  ProviderSyncFile,
  ProviderSyncTarget,
  QualityOption,
  ReciterSourceAdapter,
  ReciterSourceId,
} from './types';
