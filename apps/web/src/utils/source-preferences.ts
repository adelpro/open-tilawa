/**
 * Device-local provider enable/disable list and per-provider preferred quality slug.
 * At least one available source always remains enabled so the roster never empties itself.
 */
import type { ReciterSourceId } from '@/types';

import { SOURCES_EVENT, STORAGE_KEYS } from './storage-keys';

type Readable = Pick<Storage, 'getItem'>;
type Writable = Pick<Storage, 'getItem' | 'setItem'>;

function local(): Storage | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

function notifyChange(): void {
  try {
    globalThis.dispatchEvent?.(new Event(SOURCES_EVENT));
  } catch {
    // Non-browser environment (tests/prerender).
  }
}

export function getEnabledSources(
  available: readonly ReciterSourceId[],
  storage: Readable | null = local(),
): ReciterSourceId[] {
  if (available.length === 0) return [];
  try {
    const raw = storage?.getItem(STORAGE_KEYS.sources);
    if (!raw) return [...available];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [...available];
    const allowed = new Set<ReciterSourceId>(available);
    const filtered = parsed.filter(
      (id): id is ReciterSourceId => typeof id === 'string' && allowed.has(id as ReciterSourceId),
    );
    const unique = [...new Set(filtered)];
    return unique.length > 0 ? unique : [...available];
  } catch {
    return [...available];
  }
}

export function toggleSource(
  id: ReciterSourceId,
  available: readonly ReciterSourceId[],
  storage: Writable | null = local(),
): ReciterSourceId[] {
  const current = getEnabledSources(available, storage);
  let next: ReciterSourceId[];
  if (current.includes(id)) {
    // Never allow disabling the last active source.
    if (current.length <= 1) return current;
    next = current.filter((item) => item !== id);
  } else {
    next = available.filter((item) => item === id || current.includes(item));
  }
  try {
    storage?.setItem(STORAGE_KEYS.sources, JSON.stringify(next));
  } catch {
    // Ignored when storage is unavailable.
  }
  notifyChange();
  return next;
}

export function getSourceQualities(
  storage: Readable | null = local(),
): Partial<Record<ReciterSourceId, string>> {
  try {
    const raw = storage?.getItem(STORAGE_KEYS.sourceQualities);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const out: Partial<Record<ReciterSourceId, string>> = {};
    for (const [k, v] of Object.entries(parsed)) {
      if (typeof v === 'string' && v.trim()) {
        out[k as ReciterSourceId] = v.trim();
      }
    }
    return out;
  } catch {
    return {};
  }
}

export function setSourceQuality(
  id: ReciterSourceId,
  slug: string | null,
  storage: Writable | null = local(),
): Partial<Record<ReciterSourceId, string>> {
  const next = { ...getSourceQualities(storage) };
  const trimmed = slug?.trim() || '';
  if (trimmed) {
    next[id] = trimmed;
  } else {
    delete next[id];
  }
  try {
    storage?.setItem(STORAGE_KEYS.sourceQualities, JSON.stringify(next));
  } catch {
    // Ignored when storage is unavailable.
  }
  notifyChange();
  return next;
}

export function getDedupeEnabled(storage: Readable | null = local()): boolean {
  try {
    return storage?.getItem(STORAGE_KEYS.dedupe) !== 'off';
  } catch {
    return true;
  }
}

export function setDedupeEnabled(enabled: boolean, storage: Writable | null = local()): boolean {
  try {
    storage?.setItem(STORAGE_KEYS.dedupe, enabled ? 'on' : 'off');
  } catch {
    // Ignored when storage is unavailable.
  }
  notifyChange();
  return enabled;
}
