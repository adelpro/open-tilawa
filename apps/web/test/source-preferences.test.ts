import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  getDedupeEnabled,
  getEnabledSources,
  getSourceQualities,
  setDedupeEnabled,
  setSourceQuality,
  toggleSource,
} from '../src/utils/source-preferences.ts';

function memoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => {
      map.set(key, value);
    },
  };
}

test('getEnabledSources defaults to all available sources', () => {
  const store = memoryStorage();
  assert.deepEqual(getEnabledSources(['fanar', 'mp3quran'], store), ['fanar', 'mp3quran']);
});

test('toggleSource disables and re-enables a provider, never allowing zero active sources', () => {
  const store = memoryStorage();
  const available = ['fanar', 'mp3quran'] as const;

  assert.deepEqual(toggleSource('mp3quran', available, store), ['fanar']);
  assert.deepEqual(getEnabledSources(available, store), ['fanar']);

  // Last remaining source stays enabled.
  assert.deepEqual(toggleSource('fanar', available, store), ['fanar']);

  // Re-enabling preserves available order.
  assert.deepEqual(toggleSource('mp3quran', available, store), ['fanar', 'mp3quran']);
});

test('setSourceQuality persists per-provider quality and clears on null', () => {
  const store = memoryStorage();
  assert.deepEqual(getSourceQualities(store), {});

  assert.deepEqual(setSourceQuality('fanar', 'with-fx', store), { fanar: 'with-fx' });
  assert.deepEqual(getSourceQualities(store), { fanar: 'with-fx' });

  assert.deepEqual(setSourceQuality('fanar', null, store), {});
  assert.deepEqual(getSourceQualities(store), {});
});

test('getDedupeEnabled defaults to true and persists toggling', () => {
  const store = memoryStorage();
  assert.equal(getDedupeEnabled(store), true);
  assert.equal(setDedupeEnabled(false, store), false);
  assert.equal(getDedupeEnabled(store), false);
  assert.equal(setDedupeEnabled(true, store), true);
  assert.equal(getDedupeEnabled(store), true);
});
