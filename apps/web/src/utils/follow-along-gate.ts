import type { FollowAlongEdition, Reciter } from '@/types';

export type FollowAlongUnavailableReason =
  | 'disabled-by-user'
  | 'unsupported-riwaya'
  | 'unsupported-tariq'
  | 'no-timings';

export type FollowAlongAvailability =
  | { enabled: true; edition: FollowAlongEdition }
  | { enabled: false; reason: FollowAlongUnavailableReason };

/**
 * Pure riwaya & timing gate for follow-along tilawa.
 *
 * - Hafs an Asim: ON when verified Hafs word timings exist.
 * - Warsh an Nafi (tariq al-Azraq): ON by default when verified Warsh word
 *   timings exist (no separate experimental switch).
 * - Warsh tariq al-Asbahani: strictly OFF (mismatched text & ahkam corpus).
 * - All other riwayat (Qalon, al-Douri, Shubah, etc.): strictly OFF.
 */
export function getFollowAlongAvailability(
  reciter: Pick<Reciter, 'riwaya' | 'tariqCode' | 'followAlong'> | null | undefined,
  settingEnabled: boolean,
): FollowAlongAvailability {
  if (!settingEnabled) return { enabled: false, reason: 'disabled-by-user' };
  if (!reciter) return { enabled: false, reason: 'no-timings' };

  const riwaya = (reciter.riwaya ?? '').trim().toLowerCase();
  const tariq = (reciter.tariqCode ?? '').trim().toLowerCase();

  let edition: FollowAlongEdition | null = null;
  if (riwaya === 'hafs') {
    edition = 'hafs';
  } else if (riwaya === 'warsh') {
    if (tariq === 'asbahani') {
      return { enabled: false, reason: 'unsupported-tariq' };
    }
    edition = 'warsh';
  } else {
    return { enabled: false, reason: 'unsupported-riwaya' };
  }

  const info = reciter.followAlong;
  if (!info?.available || !info.verified || info.surahs <= 0 || info.edition !== edition) {
    return { enabled: false, reason: 'no-timings' };
  }

  return { enabled: true, edition };
}

/** True when a reciter row in the catalogue supports verified follow-along. */
export function reciterSupportsFollowAlong(
  reciter: Pick<Reciter, 'riwaya' | 'tariqCode' | 'followAlong'> | null | undefined,
): boolean {
  return getFollowAlongAvailability(reciter, true).enabled;
}
