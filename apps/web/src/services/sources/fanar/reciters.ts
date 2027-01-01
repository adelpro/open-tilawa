import type { Reciter } from '@/types';

import {
  loadP2pIndex,
  MAX_RECITERS_PER_ADAPTER,
  normalizeBaseUrl,
  normalizeRiwaya,
  normalizeStyle,
  normalizeTariq,
  slugifyReciter,
  type AdapterOptions,
  type ListRecitersOptions,
  type P2pIndexEntry,
  type QualityOption,
} from '../types';

export const DEFAULT_FANAR_API = 'https://api.cms.itqan.dev';
const DEFAULT_INDEX_URL = '/p2p-index/fanar.json';
const FANAR_WEBSEED_GRACE_MS = 2_500;
const FULL_QURAN = 114;
const FANAR_ID_OFFSET = 1_000_000;

export type FanarTorrentPayload = {
  infohash?: string;
  torrent_url?: string;
  web_seed_url?: string;
  trackers?: string[];
  magnet?: string;
};

export type FanarQuality = {
  name?: string;
  slug?: string;
  is_default?: boolean;
  bitrate_kbps?: number | null;
  torrent?: FanarTorrentPayload | null;
};

export type FanarRecitation = {
  id: number;
  name?: string;
  publisher?: { id?: number; name?: string } | null;
  reciter?: { id?: number; name?: string } | null;
  riwayah?: { id?: number; name?: string } | null;
  surahs_count?: number;
  qualities?: FanarQuality[];
  timing_level?: string | null;
};

type FanarRecitationListResponse = {
  results?: FanarRecitation[];
};

export function envFanarApiUrl(): string {
  const envUrl = (import.meta as { env?: Record<string, string> }).env?.VITE_FANAR_API_URL;
  return normalizeBaseUrl(envUrl || DEFAULT_FANAR_API);
}

function toDescriptor(
  native: FanarTorrentPayload | null | undefined,
  indexed: P2pIndexEntry | undefined,
) {
  const infoHash = (native?.infohash || indexed?.infoHash || '').trim().toLowerCase();
  const torrentUrl = (native?.torrent_url || indexed?.torrentUrl || '').trim() || null;
  const magnet = (native?.magnet || indexed?.magnet || '').trim();
  if (!torrentUrl && !magnet) return null;

  const rawWebSeed = (native?.web_seed_url || indexed?.webSeedUrl || '').trim();
  const webSeedUrl = rawWebSeed ? `${rawWebSeed.replace(/\/+$/, '')}/` : null;
  const rawTrackers = native?.trackers?.length ? native.trackers : indexed?.trackers;
  const trackers = Array.isArray(rawTrackers) && rawTrackers.length > 0 ? rawTrackers : null;
  const surahs = Array.isArray(indexed?.surahs) && indexed.surahs.length > 0 ? indexed.surahs : null;
  const sizeBytes =
    typeof indexed?.sizeBytes === 'number' && Number.isFinite(indexed.sizeBytes)
      ? indexed.sizeBytes
      : null;

  return { infoHash, torrentUrl, webSeedUrl, trackers, magnet, surahs, sizeBytes };
}

function sortQualities(qualities: FanarQuality[] | undefined): FanarQuality[] {
  if (!Array.isArray(qualities) || qualities.length === 0) return [{}];
  return [...qualities].sort((a, b) => Number(Boolean(b.is_default)) - Number(Boolean(a.is_default)));
}

/**
 * Canonical quality class from a Fanar slug. Upstream slugs and names are inconsistent
 * (`without-fx` is named "بالمؤثرات", `192kbps-with-effects` is named "128 كيلوبت ...",
 * `128kbps-1` repeats `128kbps`), so the class comes from the slug only:
 * bitrate (if any) plus whether effects are present.
 */
export function fanarQualityKey(slug: string): string {
  const s = slug.trim().toLowerCase();
  const kbps = s.match(/(\d+)\s*kbps/)?.[1] ?? '';
  const fx = /(^|-)with-(fx|effects)/.test(s);
  return [kbps, fx ? 'fx' : ''].filter(Boolean).join('-') || 'clean';
}

function fanarQualityLabel(key: string): string {
  if (key === 'clean') return 'بدون مؤثرات';
  const [first, second] = key.split('-');
  const bitrate = /^\d+$/.test(first) ? `${first} كيلوبت` : '';
  const fx = first === 'fx' || second === 'fx' ? 'بالمؤثرات' : '';
  return [bitrate, fx].filter(Boolean).join(' ');
}

/** Deduplicate all quality options exposed by the Fanar API. */
export async function listFanarQualities(
  options: AdapterOptions = {},
  signal?: AbortSignal,
): Promise<QualityOption[]> {
  const baseUrl = normalizeBaseUrl(options.apiBaseUrl || envFanarApiUrl());
  const fetchImpl = options.fetchImpl ?? fetch;
  const activeSignal = signal ?? options.signal;

  const response = await fetchImpl(`${baseUrl}/recitations/?page_size=200`, {
    headers: { Accept: 'application/json', 'Accept-Language': 'ar' },
    signal: activeSignal,
  });
  if (!response.ok) {
    throw new Error(`Fanar API answered ${response.status}`);
  }

  const body = (await response.json()) as FanarRecitationListResponse;
  const rows = Array.isArray(body.results) ? body.results : [];
  const bySlug = new Map<string, QualityOption>();

  for (const recitation of rows) {
    for (const quality of recitation.qualities ?? []) {
      const raw = (quality.slug || '').trim();
      if (!raw) continue;
      const slug = fanarQualityKey(raw);
      if (!bySlug.has(slug)) {
        bySlug.set(slug, {
          slug,
          label: fanarQualityLabel(slug),
          isDefault: slug === 'clean',
          bitrateKbps: Number(slug.match(/^\d+/)?.[0]) || quality.bitrate_kbps || null,
        });
      }
    }
  }

  return [...bySlug.values()].sort(
    (a, b) => Number(Boolean(b.isDefault)) - Number(Boolean(a.isDefault)) || a.slug.localeCompare(b.slug),
  );
}

export async function listFanarReciters(
  options: AdapterOptions = {},
  signal?: AbortSignal,
  callOptions?: ListRecitersOptions,
): Promise<Reciter[]> {
  const baseUrl = normalizeBaseUrl(options.apiBaseUrl || envFanarApiUrl());
  const indexUrl = options.indexUrl || DEFAULT_INDEX_URL;
  const fetchImpl = options.fetchImpl ?? fetch;
  const activeSignal = signal ?? options.signal;
  const preferredQuality = (callOptions?.preferredQuality ?? options.preferredQuality ?? '').trim() || null;
  const maxReciters = callOptions?.maxReciters ?? options.maxReciters ?? MAX_RECITERS_PER_ADAPTER;

  const [response, p2pIndex] = await Promise.all([
    fetchImpl(`${baseUrl}/recitations/?page_size=200`, {
      headers: { Accept: 'application/json', 'Accept-Language': 'ar' },
      signal: activeSignal,
    }),
    loadP2pIndex(indexUrl, fetchImpl, activeSignal),
  ]);

  if (!response.ok) {
    throw new Error(`Fanar API answered ${response.status}`);
  }

  const body = (await response.json()) as FanarRecitationListResponse;
  const rows = Array.isArray(body.results) ? body.results : [];
  const reciters: Reciter[] = [];

  for (const recitation of rows) {
    if (reciters.length >= maxReciters) break;
    if (!recitation || typeof recitation.id !== 'number' || !Number.isFinite(recitation.id)) {
      continue;
    }
    const qualities = sortQualities(recitation.qualities);
    const reciterName = (recitation.reciter?.name || recitation.name || '').trim();
    if (!reciterName) continue;

    const riwaya = normalizeRiwaya(recitation.riwayah?.name);
    const publisherName = recitation.publisher?.name?.trim() || null;
    const surahsCount = Number(recitation.surahs_count) || 0;

    // Pick at most one playable quality per recitation: preferred quality first, else default.
    const candidates = preferredQuality
      ? [
          ...qualities.filter((q) => fanarQualityKey(q.slug || '') === fanarQualityKey(preferredQuality)),
          ...qualities.filter((q) => fanarQualityKey(q.slug || '') !== fanarQualityKey(preferredQuality)),
        ]
      : qualities;

    let chosen: { quality: FanarQuality; qualityIdx: number; resolved: NonNullable<ReturnType<typeof toDescriptor>> } | null = null;
    for (let i = 0; i < candidates.length; i += 1) {
      const quality = candidates[i];
      const originalIdx = qualities.indexOf(quality);
      const qualitySlug = (quality.slug || 'default').trim();
      const indexed =
        p2pIndex[`${recitation.id}:${qualitySlug}`] ??
        (originalIdx === 0 ? p2pIndex[String(recitation.id)] : undefined);
      const resolved = toDescriptor(quality.torrent, indexed);
      if (resolved) {
        chosen = { quality, qualityIdx: originalIdx >= 0 ? originalIdx : 0, resolved };
        break;
      }
    }
    if (!chosen) continue;

    const qualitySlug = (chosen.quality.slug || 'default').trim();
    const baseSlug = slugifyReciter(recitation.reciter?.name || recitation.name || '');
    const slug =
      chosen.qualityIdx === 0
        ? baseSlug
          ? `fanar-${recitation.id}-${baseSlug}`
          : `fanar-${recitation.id}`
        : `fanar-${recitation.id}-${qualitySlug}`;

    reciters.push({
      id: FANAR_ID_OFFSET + recitation.id * 100 + chosen.qualityIdx,
      name: reciterName,
      nameEn: reciterName,
      magnet: chosen.resolved.magnet,
      infohash: chosen.resolved.infoHash,
      riwaya,
      style: normalizeStyle(recitation.name),
      tariqCode: normalizeTariq(recitation.name),
      complet: surahsCount >= FULL_QURAN,
      surahs: chosen.resolved.surahs,
      sizeBytes: chosen.resolved.sizeBytes,
      slug,
      publisherName,
      source: 'fanar',
      sourceRef: `${recitation.id}:${qualitySlug}`,
      torrentUrl: chosen.resolved.torrentUrl,
      webSeedUrl: chosen.resolved.webSeedUrl,
      webSeedGraceMs: FANAR_WEBSEED_GRACE_MS,
      trackers: chosen.resolved.trackers,
      followAlong:
        recitation.timing_level === 'word'
          ? {
              available: true,
              edition: riwaya === 'Warsh' ? 'warsh' : 'hafs',
              provider: 'itqan',
              release: String(recitation.id),
              surahs: surahsCount,
              verified: true,
            }
          : null,
    });
  }

  return reciters;
}
