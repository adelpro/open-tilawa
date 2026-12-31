import type { FollowAlongEdition } from '@/types';
import type { QuranManifest, SurahData } from './types';

export const SURAH_COUNT = 114;
export const HAFS_DATA_PATH = '/data/quran';
export const WARSH_DATA_PATH = '/data/quran/warsh';

export type { AyahData, ManifestFile, QuranManifest, SurahData, TajweedRule } from './types';
export type { IndexedWord, WordSpan } from './words';
export { indexWords, MP3QURAN_V4_SPLITS, storedFromMp3quranV4, toProviderIndex, wordSpans } from './words';

const surahCache = new Map<string, Promise<SurahData>>();

export function quranDataPath(edition: FollowAlongEdition): string {
  return edition === 'warsh' ? WARSH_DATA_PATH : HAFS_DATA_PATH;
}

export async function loadSurah(
  surah: number,
  edition: FollowAlongEdition = 'hafs',
  options: { signal?: AbortSignal } = {},
): Promise<SurahData> {
  if (!Number.isInteger(surah) || surah < 1 || surah > SURAH_COUNT) {
    throw new RangeError(`surah out of range: ${surah}`);
  }
  const key = `${edition}:${surah}`;
  const cached = surahCache.get(key);
  if (cached) return cached;

  const task = fetch(`${quranDataPath(edition)}/${surah}.json`, { signal: options.signal }).then(
    async (res) => {
      if (!res.ok) throw new Error(`surah ${edition}:${surah} HTTP ${res.status}`);
      return (await res.json()) as SurahData;
    },
  );
  surahCache.set(key, task);
  task.catch(() => surahCache.delete(key));
  return task;
}

export async function loadManifest(edition: FollowAlongEdition = 'hafs'): Promise<QuranManifest> {
  const res = await fetch(`${quranDataPath(edition)}/manifest.json`);
  if (!res.ok) throw new Error(`manifest ${edition} HTTP ${res.status}`);
  return (await res.json()) as QuranManifest;
}
