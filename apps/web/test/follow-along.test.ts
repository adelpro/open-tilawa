import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  getFollowAlongAvailability,
  reciterSupportsFollowAlong,
} from '../src/utils/follow-along-gate.ts';
import {
  ayahAt,
  buildAyahWordIntervals,
  wordAt,
} from '../src/services/follow-along/index.ts';
import { resolveRemoteSettings } from '../src/hooks/use-persistence.ts';

const NOW = 1_700_000_000_000;

test('follow-along gate enables Hafs and Warsh al-Azraq by default when verified', () => {
  const hafs = {
    riwaya: 'Hafs',
    tariqCode: null,
    followAlong: {
      available: true,
      edition: 'hafs' as const,
      provider: 'mp3quran' as const,
      release: '2026.12.99',
      surahs: 114,
      verified: true,
    },
  };
  assert.deepEqual(getFollowAlongAvailability(hafs, true), { enabled: true, edition: 'hafs' });
  assert.equal(reciterSupportsFollowAlong(hafs), true);

  const warshAzraq = {
    riwaya: 'Warsh',
    tariqCode: 'azraq',
    followAlong: {
      available: true,
      edition: 'warsh' as const,
      provider: 'mp3quran' as const,
      release: '2026.12.99',
      surahs: 114,
      verified: true,
    },
  };
  assert.deepEqual(getFollowAlongAvailability(warshAzraq, true), {
    enabled: true,
    edition: 'warsh',
  });
  assert.equal(reciterSupportsFollowAlong(warshAzraq), true);

  assert.deepEqual(getFollowAlongAvailability(warshAzraq, false), {
    enabled: false,
    reason: 'disabled-by-user',
  });
});

test('follow-along gate strictly disables Asbahani, Qalon, al-Douri, and unverified releases', () => {
  const warshAsbahani = {
    riwaya: 'Warsh',
    tariqCode: 'asbahani',
    followAlong: {
      available: true,
      edition: 'warsh' as const,
      provider: 'mp3quran' as const,
      release: '2026.12.99',
      surahs: 114,
      verified: true,
    },
  };
  assert.deepEqual(getFollowAlongAvailability(warshAsbahani, true), {
    enabled: false,
    reason: 'unsupported-tariq',
  });

  assert.deepEqual(getFollowAlongAvailability({ riwaya: 'Qalon', followAlong: null }, true), {
    enabled: false,
    reason: 'unsupported-riwaya',
  });
  assert.deepEqual(getFollowAlongAvailability({ riwaya: 'al-Douri', followAlong: null }, true), {
    enabled: false,
    reason: 'unsupported-riwaya',
  });

  const unverifiedHafs = {
    riwaya: 'Hafs',
    followAlong: {
      available: true,
      edition: 'hafs' as const,
      provider: 'mp3quran' as const,
      release: '2026.12.99',
      surahs: 114,
      verified: false,
    },
  };
  assert.deepEqual(getFollowAlongAvailability(unverifiedHafs, true), {
    enabled: false,
    reason: 'no-timings',
  });
});

test('ayahAt binary search and wordAt interval lookup handle gaps and repeats', () => {
  const ayahs = [
    { ayah: 1, startMs: 500 },
    { ayah: 2, startMs: 4000 },
    { ayah: 3, startMs: 8500 },
  ];
  assert.equal(ayahAt(ayahs, 0), 1);
  assert.equal(ayahAt(ayahs, 500), 1);
  assert.equal(ayahAt(ayahs, 3999), 1);
  assert.equal(ayahAt(ayahs, 4000), 2);
  assert.equal(ayahAt(ayahs, 99999), 3);

  const built = buildAyahWordIntervals({
    provider: 'mp3quran',
    edition: 'hafs',
    surah: 1,
    ayah: 1,
    wordCount: 4,
    basmalaWords: 0,
    rawWords: [
      [1, 500, 900],
      [2, 900, 1400],
      [3, 1400, 2000],
      [4, 2000, 3000],
      [4, 3100, 3600],
    ],
  });
  assert.equal(built.fallback, false);
  assert.equal(built.coverage, 1);
  assert.equal(wordAt(built.words, 750), 1);
  assert.equal(wordAt(built.words, 3050), null);
  assert.equal(wordAt(built.words, 3200), 4);
});

test('MP3Quran v4 split word shift maps 2:181 back to stored index', () => {
  const built = buildAyahWordIntervals({
    provider: 'mp3quran',
    edition: 'hafs',
    surah: 2,
    ayah: 181,
    wordCount: 5,
    basmalaWords: 0,
    rawWords: [
      [1, 0, 100],
      [2, 100, 200],
      [3, 200, 300],
      [4, 300, 400],
      [5, 400, 500],
      [6, 500, 600],
    ],
  });
  assert.equal(wordAt(built.words, 250), 3);
  assert.equal(wordAt(built.words, 350), 3);
  assert.equal(wordAt(built.words, 450), 4);
  assert.equal(wordAt(built.words, 550), 5);
});

test('follow-along settings sync through resolveRemoteSettings with validation', () => {
  const resolved = resolveRemoteSettings(
    { updatedAt: NOW - 10 },
    {
      followAlong: false,
      followAlongAhkam: true,
      hafsFont: 'amiri',
      warshFont: 'kfgqpc-warsh',
      wordLeadMs: 500,
      updatedAt: NOW,
    },
    NOW,
  );
  assert.deepEqual(resolved, {
    followAlong: false,
    followAlongAhkam: true,
    hafsFont: 'amiri',
    warshFont: 'kfgqpc-warsh',
    wordLeadMs: 500,
    updatedAt: NOW,
  });
});
