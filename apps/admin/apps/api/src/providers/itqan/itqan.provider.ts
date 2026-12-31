import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { fetchJson } from '../fetch-json';
import { mapRiwaya } from '../riwaya-map';
import type {
  ProviderRelease,
  ProviderReleaseSummary,
  ReciterProvider,
} from '../provider.types';
import {
  normalizeItqanSurahTimings,
  type ExpectedAudioFile,
  type NormalizedSurahTimings,
} from '../../reciters/timing-schema';
import type { ItqanDetailResponse, ItqanListResponse, ItqanRecitation } from './itqan.types';

const API = 'https://api.cms.itqan.dev';
const CACHE_MS = 10 * 60 * 1000;

/**
 * Fanar / Itqan CMS: one recitation per recording, with a quality/folder
 * variant (`default`, `128kbps`, `with-fx`). Captures publisher attribution,
 * license (`CC-BY-NC-ND`), per-track SHA-256, and optional word timings.
 */
@Injectable()
export class ItqanProvider implements ReciterProvider {
  readonly id = 'itqan' as const;
  readonly label = 'Fanar (Itqan CMS)';

  private cache: { at: number; items: ProviderReleaseSummary[] } | null = null;

  constructor(private readonly config: ConfigService) {}

  private headers(language: 'ar' | 'en'): Record<string, string> {
    const key = this.config.get<string>('ITQAN_API_KEY')?.trim();
    return {
      Accept: 'application/json',
      'Accept-Language': language,
      'X-Client-Name': 'open-tilawa',
      'X-Client-Version': this.config.get<string>('APP_VERSION') ?? '1.39.0',
      ...(key ? { 'X-API-Key': key } : {}),
    };
  }

  private async list(): Promise<ProviderReleaseSummary[]> {
    if (this.cache && Date.now() - this.cache.at < CACHE_MS) return this.cache.items;

    const [ar, en, arabicReciters] = await Promise.all([
      fetchJson<ItqanListResponse>(`${API}/recitations/?page_size=100`, {
        headers: this.headers('ar'),
      }),
      fetchJson<ItqanListResponse>(`${API}/recitations/?page_size=100`, {
        headers: this.headers('en'),
      }),
      fetchJson<{ results: { id: number; name: string }[] }>(
        `${API}/reciters/?page_size=100`,
        { headers: this.headers('ar') },
      ),
    ]);

    const english = new Map<number, ItqanRecitation>(en.results.map((row) => [row.id, row]));
    const arabicNames = new Map<number, string>(
      (arabicReciters.results ?? []).map((row) => [row.id, row.name]),
    );
    const items: ProviderReleaseSummary[] = [];

    for (const row of ar.results) {
      const latin = english.get(row.id) ?? row;
      const riwaya = mapRiwaya(latin.riwayah?.name ?? row.riwayah?.name);
      const variants =
        row.qualities && row.qualities.length > 0
          ? row.qualities
          : row.folders && row.folders.length > 0
            ? row.folders
            : [{ name: 'default', slug: 'default', is_default: true }];

      for (const variant of variants) {
        items.push({
          provider: 'itqan',
          reciterId: String(row.reciter.id),
          releaseId: String(row.id),
          variant: variant.slug,
          name: latin.reciter.name,
          nameAr: arabicNames.get(row.reciter.id) ?? row.reciter.name,
          riwaya,
          style: null,
          surahCount: row.surahs_count,
          sizeBytes: null,
          publisherName: latin.publisher?.name ?? row.publisher?.name ?? 'Fanar / Itqan CMS',
          contentLicense: row.license ?? latin.license ?? 'CC-BY-NC-ND',
          timingLevel: row.timing_level ?? latin.timing_level ?? null,
        });
      }
    }

    this.cache = { at: Date.now(), items };
    return items;
  }

  async search(query: string): Promise<ProviderReleaseSummary[]> {
    const items = await this.list();
    const needle = query.trim().toLowerCase();
    if (!needle) return items.slice(0, 1000);
    return items
      .filter((item) =>
        [item.name, item.nameAr ?? '', item.riwaya, item.publisherName ?? '']
          .join(' ')
          .toLowerCase()
          .includes(needle),
      )
      .slice(0, 1000);
  }

  async release(
    reciterId: string,
    releaseId: string,
    variant = 'default',
  ): Promise<ProviderRelease> {
    const items = await this.list();
    const summary =
      items.find(
        (item) =>
          item.reciterId === reciterId &&
          item.releaseId === releaseId &&
          item.variant === (variant || 'default'),
      ) ??
      items.find((item) => item.releaseId === releaseId && item.variant === (variant || 'default')) ??
      items.find((item) => item.releaseId === releaseId);
    if (!summary) throw new Error(`Itqan release ${reciterId}/${releaseId} was not found`);

    const detail = await fetchJson<ItqanDetailResponse>(
      `${API}/recitations/${encodeURIComponent(releaseId)}/?page_size=1000&folder=${encodeURIComponent(
        variant || summary.variant || 'default',
      )}`,
      { headers: this.headers('ar') },
    );

    const tracks = (detail.results ?? [])
      .map((track) => ({
        surah: Number(track.surah_number),
        url: String(track.audio_url),
        sizeBytes: Number.isFinite(Number(track.size_bytes)) ? Number(track.size_bytes) : null,
        sha256: track.sha256 ?? null,
        durationMs: Number.isFinite(Number(track.duration_ms)) ? Number(track.duration_ms) : null,
      }))
      .sort((a, b) => a.surah - b.surah);

    const size = tracks.reduce((total, track) => total + (track.sizeBytes ?? 0), 0);
    return {
      ...summary,
      surahCount: tracks.length,
      sizeBytes: size > 0 ? size : null,
      tracks,
    };
  }

  /**
   * Fetch and normalize word-level timings from Fanar / Itqan CMS when the
   * recitation publishes `timing_level === 'word'`.
   */
  async fetchSurahWordTimings(
    releaseId: string,
    surah: number,
    edition: 'hafs' | 'warsh',
    variant = 'default',
  ): Promise<{ timings: NormalizedSurahTimings; expectedAudio: ExpectedAudioFile } | null> {
    const detail = await fetchJson<ItqanDetailResponse>(
      `${API}/recitations/${encodeURIComponent(releaseId)}/?surah=${surah}&include_words=true&folder=${encodeURIComponent(
        variant || 'default',
      )}`,
      { headers: this.headers('ar') },
    );
    const track = (detail.results ?? []).find((t) => Number(t.surah_number) === surah);
    if (!track || !Array.isArray(track.words_timings) || track.words_timings.length === 0) {
      return null;
    }

    const timings = normalizeItqanSurahTimings({
      release: `itqan:${releaseId}`,
      surah,
      edition,
      track,
    });
    return {
      timings,
      expectedAudio: {
        surah,
        sha256: track.sha256 ?? null,
        bytes: Number.isFinite(Number(track.size_bytes)) ? Number(track.size_bytes) : null,
      },
    };
  }
}
