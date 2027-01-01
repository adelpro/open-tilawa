import { storedFromMp3quranV4 } from '@/services/quran-text';
import type { FollowAlongEdition } from '@/types';

export type WordState = 'spoken' | 'current' | 'upcoming';

export interface WordInterval {
  startMs: number;
  endMs: number;
}

export interface NormalizedTimingAyah {
  ayah: number;
  startMs: number;
  endMs: number;
  words: [number, number, number][];
}

export interface NormalizedSurahTimings {
  schemaVersion: 1;
  provider: 'mp3quran' | 'itqan';
  release: string;
  edition: FollowAlongEdition;
  surah: number;
  generatedAutomatically: boolean;
  ayahs: NormalizedTimingAyah[];
}

export const MIN_WORD_COVERAGE = 0.85;

const TIMINGS_API = (import.meta as { env?: Record<string, string> }).env?.VITE_ADMIN_API_URL || '';

const timingCache = new Map<string, Promise<NormalizedSurahTimings | null>>();

export async function loadSurahTimings(
  reciterId: number,
  surah: number,
  options: { signal?: AbortSignal } = {},
): Promise<NormalizedSurahTimings | null> {
  if (!TIMINGS_API) return null;
  if (!Number.isInteger(reciterId) || reciterId < 1) return null;
  if (!Number.isInteger(surah) || surah < 1 || surah > 114) return null;

  const key = `${reciterId}:${surah}`;
  const cached = timingCache.get(key);
  if (cached) return cached;

  const task = fetch(`${TIMINGS_API}/api/public/timings/${reciterId}/${surah}`, {
    signal: options.signal,
    headers: { Accept: 'application/json' },
  })
    .then(async (res) => {
      if (!res.ok) return null;
      const body = (await res.json()) as NormalizedSurahTimings;
      if (!body || !Array.isArray(body.ayahs)) return null;
      return body;
    })
    .catch(() => null);

  timingCache.set(key, task);
  task.then((value) => {
    if (!value) timingCache.delete(key);
  });
  return task;
}

/** Binary search for the active ayah at `timeMs`; keeps previous ayah during silence. */
export function ayahAt(ayahs: readonly { ayah: number; startMs: number }[], timeMs: number): number | null {
  if (ayahs.length === 0) return null;
  if (timeMs < ayahs[0].startMs) return ayahs[0].ayah;

  let low = 0;
  let high = ayahs.length - 1;
  let found = ayahs[0].ayah;

  while (low <= high) {
    const mid = (low + high) >> 1;
    if (ayahs[mid].startMs <= timeMs) {
      found = ayahs[mid].ayah;
      low = mid + 1;
    } else {
      high = mid - 1;
    }
  }
  return found;
}

/** Active word inside an ayah's interval map (`startMs <= t < endMs`). */
export function wordAt(
  intervals: ReadonlyMap<number, readonly WordInterval[]>,
  timeMs: number,
): number | null {
  for (const [word, list] of intervals) {
    for (const interval of list) {
      if (timeMs >= interval.startMs && timeMs < interval.endMs) return word;
    }
  }
  return null;
}

/** Convert a provider word index into our stored word index (basmala + v4 split adjustment). */
export function providerWordToStored(
  provider: 'mp3quran' | 'itqan',
  edition: FollowAlongEdition,
  ayahKey: string,
  basmalaWords: number,
  providerWord: number,
): number {
  const mapped =
    provider === 'mp3quran' && edition === 'hafs'
      ? storedFromMp3quranV4(ayahKey, providerWord)
      : providerWord;
  return mapped + basmalaWords;
}

/**
 * Build a repaired interval map keyed by 1-based stored word index for one ayah.
 * Drops invalid ranges and flags fallback when coverage drops below 85%.
 */
export function buildAyahWordIntervals(input: {
  provider: 'mp3quran' | 'itqan';
  edition: FollowAlongEdition;
  surah: number;
  ayah: number;
  wordCount: number;
  basmalaWords: number;
  rawWords: readonly [number, number, number][];
}): { words: Map<number, WordInterval[]>; coverage: number; fallback: boolean } {
  const words = new Map<number, WordInterval[]>();
  const referenceWords = Math.max(0, input.wordCount - input.basmalaWords);
  const key = `${input.surah}:${input.ayah}`;

  for (const row of input.rawWords) {
    if (!Array.isArray(row) || row.length < 3) continue;
    const [providerWord, startMs, endMs] = row;
    if (!Number.isInteger(providerWord) || providerWord < 1) continue;
    if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs <= startMs) continue;

    const stored = providerWordToStored(
      input.provider,
      input.edition,
      key,
      input.basmalaWords,
      providerWord,
    );
    if (stored < input.basmalaWords + 1 || stored > input.wordCount) continue;

    const list = words.get(stored) ?? [];
    list.push({ startMs, endMs });
    words.set(stored, list);
  }

  const coverage = referenceWords > 0 ? words.size / referenceWords : 0;
  return { words, coverage, fallback: coverage < MIN_WORD_COVERAGE };
}
