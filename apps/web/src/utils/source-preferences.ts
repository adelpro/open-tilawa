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
    if (!raw) return getSourcePriority(available, storage);
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return getSourcePriority(available, storage);
    const allowed = new Set<ReciterSourceId>(available);
    const filtered = parsed.filter(
      (id): id is ReciterSourceId => typeof id === 'string' && allowed.has(id as ReciterSourceId),
    );
    const unique = [...new Set(filtered)];
    if (unique.length === 0) return getSourcePriority(available, storage);
    const order = getSourcePriority(available, storage);
    return unique.sort((a, b) => order.indexOf(a) - order.indexOf(b));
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

/** Provider IDs highest priority first. Unknown IDs are dropped, new ones appended. */
export function getSourcePriority(
  available: readonly ReciterSourceId[],
  storage: Readable | null = local(),
): ReciterSourceId[] {
  try {
    const raw = storage?.getItem(STORAGE_KEYS.sourcePriority);
    const parsed = raw ? (JSON.parse(raw) as unknown) : [];
    const allowed = new Set<ReciterSourceId>(available);
    const stored = Array.isArray(parsed)
      ? [...new Set(parsed.filter((id): id is ReciterSourceId => allowed.has(id as ReciterSourceId)))]
      : [];
    return [...stored, ...available.filter((id) => !stored.includes(id))];
  } catch {
    return [...available];
  }
}

/** Move a provider one step up (-1) or down (+1) in the priority list. */
export function moveSource(
  id: ReciterSourceId,
  delta: -1 | 1,
  available: readonly ReciterSourceId[],
  storage: Writable | null = local(),
): ReciterSourceId[] {
  const order = getSourcePriority(available, storage);
  const from = order.indexOf(id);
  const to = from + delta;
  if (from < 0 || to < 0 || to >= order.length) return order;
  [order[from], order[to]] = [order[to], order[from]];
  try {
    storage?.setItem(STORAGE_KEYS.sourcePriority, JSON.stringify(order));
  } catch {
    // Ignored when storage is unavailable.
  }
  notifyChange();
  return order;
}

/** `merge` keeps alternates for failover, `all` shows every copy, `primary` drops losers. */
export type DedupePolicy = 'merge' | 'all' | 'primary';

export function getDedupePolicy(storage: Readable | null = local()): DedupePolicy {
  try {
    const raw = storage?.getItem(STORAGE_KEYS.dedupe);
    if (raw === 'off' || raw === 'all') return 'all';
    if (raw === 'primary') return 'primary';
    return 'merge';
  } catch {
    return 'merge';
  }
}

export function setDedupePolicy(policy: DedupePolicy, storage: Writable | null = local()): DedupePolicy {
  try {
    storage?.setItem(STORAGE_KEYS.dedupe, policy);
  } catch {
    // Ignored when storage is unavailable.
  }
  notifyChange();
  return policy;
}

export function getDedupeEnabled(storage: Readable | null = local()): boolean {
  return getDedupePolicy(storage) !== 'all';
}

export function setDedupeEnabled(enabled: boolean, storage: Writable | null = local()): boolean {
  setDedupePolicy(enabled ? 'merge' : 'all', storage);
  return enabled;
}
