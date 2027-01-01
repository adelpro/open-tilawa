import { useCallback, useEffect, useRef, useState } from 'react';

import type { Reciter } from '@/types';
import {
  ALL_SOURCE_IDS,
  fetchRecitersFromAdapters,
  parseEnabledSources,
  type ReciterSourceId,
} from '@/services/sources';
import { getDedupePolicy, getEnabledSources, getSourceQualities } from '@/utils/source-preferences';
import { SOURCES_EVENT } from '@/utils/storage-keys';

const rawSources = (import.meta as { env?: Record<string, string> }).env?.VITE_RECITER_SOURCES;
const parsedBuildSources = parseEnabledSources(rawSources);
export const BUILD_SOURCES: readonly ReciterSourceId[] =
  parsedBuildSources.length > 0 ? parsedBuildSources : ALL_SOURCE_IDS;

const ADAPTER_CACHE_KEY = 'tilawa.reciters.adapters.v1';
const DEFAULT_PAGE = 1;
const DEFAULT_RANGE = 10;

let pendingFull: Promise<Reciter[]> | null = null;
let pendingKey = '';

function currentConfig() {
  const sources = getEnabledSources(BUILD_SOURCES);
  const qualities = getSourceQualities();
  const mode = getDedupePolicy();
  const key = JSON.stringify({ sources, qualities, mode });
  return { sources, qualities, mode, key };
}

function readCache(): Reciter[] {
  try {
    const raw = window.localStorage.getItem(ADAPTER_CACHE_KEY);
    if (!raw) return [];
    const rows = JSON.parse(raw) as unknown;
    return Array.isArray(rows) ? (rows as Reciter[]) : [];
  } catch {
    return [];
  }
}

function writeCache(reciters: Reciter[]): void {
  try {
    window.localStorage.setItem(ADAPTER_CACHE_KEY, JSON.stringify(reciters));
  } catch {
    // Full or disabled storage only affects cold-start freshness.
  }
}

function ensureFetch(): Promise<Reciter[]> {
  const { sources, qualities, mode, key } = currentConfig();
  if (!pendingFull || pendingKey !== key) {
    pendingKey = key;
    pendingFull = fetchRecitersFromAdapters(sources, { qualities, mode, priority: sources }).then((list) => {
      writeCache(list);
      return list;
    });
  }
  return pendingFull;
}

/** Full reciter roster loaded from the enabled v2 API adapters (Fanar API + MP3Quran v4). */
export function useReciters(): {
  reciters: Reciter[];
  error: boolean;
  loading: boolean;
  retry: () => void;
} {
  const [reciters, setReciters] = useState<Reciter[]>(readCache);
  const [error, setError] = useState(false);
  const [loading, setLoading] = useState(reciters.length === 0);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const onSourcesChanged = () => {
      pendingFull = null;
      setAttempt((value) => value + 1);
    };
    window.addEventListener(SOURCES_EVENT, onSourcesChanged);
    return () => window.removeEventListener(SOURCES_EVENT, onSourcesChanged);
  }, []);

  useEffect(() => {
    let live = true;
    void ensureFetch().then(
      (list) => {
        if (!live) return;
        setReciters(list);
        setError(false);
        setLoading(false);
      },
      () => {
        if (!live) return;
        setError(true);
        setLoading(false);
        pendingFull = null;
      },
    );
    return () => {
      live = false;
    };
  }, [attempt]);

  const retry = useCallback(() => {
    pendingFull = null;
    setError(false);
    setLoading(true);
    setReciters(readCache());
    setAttempt((value) => value + 1);
  }, []);

  return { reciters, error, loading, retry };
}

/** Paged view over the adapter roster with client-side `loadMore`. */
export function useReciterPages(): {
  reciters: Reciter[];
  error: boolean;
  retry: () => void;
  loadMore: () => void;
  loading: boolean;
  hasMore: boolean;
  page: number;
} {
  const [all, setAll] = useState<Reciter[]>(readCache);
  const [reciters, setReciters] = useState<Reciter[]>(() => readCache().slice(0, DEFAULT_RANGE));
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(DEFAULT_PAGE);
  const [total, setTotal] = useState<number | null>(null);
  const [exhausted, setExhausted] = useState(false);
  const loadingRef = useRef(false);
  const pageRef = useRef(DEFAULT_PAGE);

  useEffect(() => {
    const onSourcesChanged = () => {
      pendingFull = null;
      setAttempt((value) => value + 1);
    };
    window.addEventListener(SOURCES_EVENT, onSourcesChanged);
    return () => window.removeEventListener(SOURCES_EVENT, onSourcesChanged);
  }, []);

  useEffect(() => {
    let live = true;
    setLoading(true);
    loadingRef.current = true;
    void ensureFetch().then(
      (list) => {
        if (!live) return;
        setAll(list);
        setReciters(list.slice(0, pageRef.current * DEFAULT_RANGE));
        setTotal(list.length);
        setExhausted(list.length <= pageRef.current * DEFAULT_RANGE);
        setError(false);
        setLoading(false);
        loadingRef.current = false;
      },
      () => {
        if (!live) return;
        setError(true);
        setLoading(false);
        loadingRef.current = false;
        pendingFull = null;
      },
    );
    return () => {
      live = false;
    };
  }, [attempt]);

  const loadMore = useCallback(() => {
    if (loadingRef.current || error || exhausted) return;
    if (total !== null && reciters.length >= total) return;

    const nextPage = page + 1;
    const slice = all.slice(0, nextPage * DEFAULT_RANGE);
    setReciters(slice);
    setPage(nextPage);
    pageRef.current = nextPage;
    setExhausted(slice.length >= all.length);
  }, [all, page, total, reciters.length, error, exhausted]);

  const retry = useCallback(() => {
    pendingFull = null;
    setError(false);
    const cached = readCache();
    setAll(cached);
    setReciters(cached.slice(0, DEFAULT_RANGE));
    setPage(DEFAULT_PAGE);
    pageRef.current = DEFAULT_PAGE;
    setTotal(null);
    setExhausted(false);
    setLoading(true);
    loadingRef.current = true;
    setAttempt((value) => value + 1);
  }, []);

  const hasMore = !exhausted && (total !== null ? reciters.length < total : true);

  return { reciters, error, retry, loadMore, loading, hasMore, page };
}
