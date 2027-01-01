import type { NormalizedSurahTimings } from '@/services/follow-along';
import type { Reciter } from '@/types';

/**
 * Seam for direct MP3Quran v4 timing normalization (`NormalizedSurahTimings`).
 * Returns `null` until direct client-side timing loading replaces the v1 proxy.
 */
export async function loadMp3QuranSurahTimings(
  _reciter: Reciter,
  _surah: number,
  _signal?: AbortSignal,
): Promise<NormalizedSurahTimings | null> {
  return null;
}
