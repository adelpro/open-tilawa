import type { NormalizedSurahTimings } from '@/services/follow-along';
import type { Reciter } from '@/types';

/**
 * Seam for direct Fanar API word-timing normalization (`NormalizedSurahTimings`).
 * Returns `null` until direct client-side timing loading replaces the v1 proxy.
 */
export async function loadFanarSurahTimings(
  _reciter: Reciter,
  _surah: number,
  _signal?: AbortSignal,
): Promise<NormalizedSurahTimings | null> {
  return null;
}
