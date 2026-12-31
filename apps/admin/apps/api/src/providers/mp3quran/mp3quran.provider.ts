import { Injectable } from '@nestjs/common';
import { fetchJson } from '../fetch-json';
import { mapRiwaya } from '../riwaya-map';
import type {
  ProviderRelease,
  ProviderReleaseSummary,
  ReciterProvider,
} from '../provider.types';
import {
  normalizeMp3QuranSurahTimings,
  type ExpectedAudioFile,
  type NormalizedSurahTimings,
} from '../../reciters/timing-schema';
import type {
  Mp3QuranV4Page,
  Mp3QuranV4Recitation,
  Mp3QuranV4TimingBundle,
  Mp3QuranV4TimingManifest,
  Mp3QuranV4TimingRelease,
} from './mp3quran.types';

const API_ORIGIN = 'https://api.mp3quran.net';
const API = `${API_ORIGIN}/v4`;
const CDN_AUDIO = 'https://cdn.mp3quran.net/audio';
const CACHE_MS = 10 * 60 * 1000;

function styleOf(style: string | null | undefined): string | null {
  if (!style) return null;
  const s = style.toLowerCase();
  if (s === 'mujawwad' || s === 'mojawwad') return 'Mujawwad';
  if (s === 'murattal') return 'Murattal';
  if (s === 'muallim') return 'Muallim';
  return style;
}

function canonicalAudioBase(code: string): string {
  return `${CDN_AUDIO}/${code}/`;
}

function fileUrl(base: string, surah: number): string {
  const normalised = base.endsWith('/') ? base : `${base}/`;
  return `${normalised}${String(surah).padStart(3, '0')}.mp3`;
}

/**
 * MP3Quran API v4: each recording has a permanent `code` (e.g. `ali-jaber/r1`),
 * a numeric `id` used by the timing-release CDN bundle, canonical CORS-enabled
 * backup audio at `cdn.mp3quran.net/audio/{code}/{surah:03d}.mp3`, and per-file
 * SHA-256 checksums inside the timing bundle.
 */
@Injectable()
export class Mp3QuranProvider implements ReciterProvider {
  readonly id = 'mp3quran' as const;
  readonly label = 'MP3Quran v4';

  private cache: {
    at: number;
    items: ProviderReleaseSummary[];
    records: Map<string, Mp3QuranV4Recitation>;
  } | null = null;

  private timingCache: {
    at: number;
    release: Mp3QuranV4TimingRelease;
    acceptedByRecitation: Map<number, number>;
  } | null = null;

  private async fetchAllRecitations(locale: 'ar' | 'en'): Promise<Mp3QuranV4Recitation[]> {
    const all: Mp3QuranV4Recitation[] = [];
    let url: string | null = `${API}/recitations?locale=${locale}`;
    const seen = new Set<string>();
    while (url && !seen.has(url)) {
      seen.add(url);
      const page: Mp3QuranV4Page = await fetchJson<Mp3QuranV4Page>(url);
      all.push(...(page.data ?? []));
      const next: string | null | undefined = page.links?.next;
      url = next ? (next.startsWith('http') ? next : `${API_ORIGIN}${next}`) : null;
    }
    return all;
  }

  private async latestTimingIndex(): Promise<{
    release: Mp3QuranV4TimingRelease;
    acceptedByRecitation: Map<number, number>;
  } | null> {
    if (this.timingCache && Date.now() - this.timingCache.at < CACHE_MS) {
      return {
        release: this.timingCache.release,
        acceptedByRecitation: this.timingCache.acceptedByRecitation,
      };
    }
    try {
      const releases = await fetchJson<Mp3QuranV4TimingRelease[] | { data?: Mp3QuranV4TimingRelease[] }>(
        `${API}/timing-releases`,
      );
      const list = Array.isArray(releases) ? releases : (releases.data ?? []);
      const latest = list[0];
      if (!latest?.manifest_url) return null;
      const manifest = await fetchJson<Mp3QuranV4TimingManifest>(latest.manifest_url);
      const acceptedByRecitation = new Map<number, number>();
      for (const file of manifest.files ?? []) {
        if (file.status === 'accepted') {
          acceptedByRecitation.set(
            file.recitation_id,
            (acceptedByRecitation.get(file.recitation_id) ?? 0) + 1,
          );
        }
      }
      this.timingCache = { at: Date.now(), release: latest, acceptedByRecitation };
      return { release: latest, acceptedByRecitation };
    } catch {
      return null;
    }
  }

  private async list(): Promise<{
    items: ProviderReleaseSummary[];
    records: Map<string, Mp3QuranV4Recitation>;
  }> {
    if (this.cache && Date.now() - this.cache.at < CACHE_MS) {
      return { items: this.cache.items, records: this.cache.records };
    }

    const [ar, en, timingIndex] = await Promise.all([
      this.fetchAllRecitations('ar'),
      this.fetchAllRecitations('en'),
      this.latestTimingIndex(),
    ]);

    const english = new Map(en.map((row) => [row.code, row]));
    const items: ProviderReleaseSummary[] = [];
    const records = new Map<string, Mp3QuranV4Recitation>();

    for (const row of ar) {
      const latin = english.get(row.code) ?? row;
      const riwayahText = latin.riwayahs?.[0]?.name ?? row.riwayahs?.[0]?.name ?? '';
      const timedCount = timingIndex?.acceptedByRecitation.get(row.id) ?? 0;
      records.set(row.code, row);
      items.push({
        provider: 'mp3quran',
        reciterId: row.reciter.code,
        releaseId: row.code,
        variant: '',
        name: latin.reciter.name,
        nameAr: row.reciter.name,
        riwaya: mapRiwaya(riwayahText || row.riwayahs?.[0]?.code || ''),
        style: styleOf(row.style),
        surahCount: row.coverage?.surahs?.length ?? 0,
        sizeBytes: null,
        tariqCode: row.tariq ?? null,
        publisherName: 'MP3Quran',
        contentLicense: 'Attribution (automated word timings)',
        mediaBackupBase: canonicalAudioBase(row.code),
        timingLevel: timedCount > 0 ? 'word' : row.has_ayah_timings ? 'ayah' : null,
        timingSurahs: timedCount,
        recitationNumericId: row.id,
      });
    }

    this.cache = { at: Date.now(), items, records };
    return { items, records };
  }

  async search(query: string): Promise<ProviderReleaseSummary[]> {
    const { items } = await this.list();
    const needle = query.trim().toLowerCase();
    if (!needle) return items.slice(0, 1000);
    return items
      .filter((item) =>
        [item.name, item.nameAr ?? '', item.riwaya, item.style ?? '', item.releaseId]
          .join(' ')
          .toLowerCase()
          .includes(needle),
      )
      .slice(0, 1000);
  }

  async release(reciterId: string, releaseId: string): Promise<ProviderRelease> {
    const { items, records } = await this.list();
    const summary =
      items.find((item) => item.releaseId === releaseId) ??
      items.find((item) => item.reciterId === reciterId && item.releaseId === releaseId);
    if (!summary) throw new Error(`MP3Quran v4 release ${reciterId}/${releaseId} was not found`);

    const record = records.get(summary.releaseId);
    if (!record) throw new Error(`MP3Quran v4 recitation ${summary.releaseId} was not loaded`);

    const surahs = (record.coverage?.surahs ?? [])
      .filter((entry) => Number.isInteger(entry) && entry >= 1 && entry <= 114)
      .sort((a, b) => a - b);

    const backupBase = canonicalAudioBase(record.code);
    const tracks = surahs.map((surah) => ({
      surah,
      url: fileUrl(backupBase, surah),
      sizeBytes: null,
    }));

    return {
      ...summary,
      mediaBackupBase: backupBase,
      surahCount: tracks.length,
      tracks,
    };
  }

  /**
   * Fetch and normalize all surah word timings from the latest MP3Quran v4
   * timing-release CDN bundle. Also returns the provider's expected per-file
   * SHA-256 checksums so the seeder can verify audio identity before enabling
   * follow-along.
   */
  async fetchTimingBundle(releaseCode: string): Promise<{
    release: string;
    edition: 'hafs' | 'warsh' | null;
    surahs: NormalizedSurahTimings[];
    expectedAudio: ExpectedAudioFile[];
  }> {
    const [{ items }, timingIndex] = await Promise.all([
      this.list(),
      this.latestTimingIndex(),
    ]);
    const summary = items.find((item) => item.releaseId === releaseCode);
    if (!summary?.recitationNumericId) {
      throw new Error(`MP3Quran v4 recitation ${releaseCode} not found`);
    }
    if (!timingIndex) {
      throw new Error('MP3Quran v4 timing-releases index is unavailable');
    }

    const bundleUrl = timingIndex.release.recitation_url_template.replace(
      '{recitation_id}',
      String(summary.recitationNumericId),
    );
    const bundle = await fetchJson<Mp3QuranV4TimingBundle>(bundleUrl);

    let detectedEdition: 'hafs' | 'warsh' | null = null;
    const surahs: NormalizedSurahTimings[] = [];
    const expectedAudio: ExpectedAudioFile[] = [];

    const keys = Object.keys(bundle.surahs ?? {})
      .map((k) => Number(k))
      .filter((n) => Number.isInteger(n) && n >= 1 && n <= 114)
      .sort((a, b) => a - b);

    for (const surah of keys) {
      const entry = bundle.surahs[String(surah)];
      if (!entry?.word_timings) continue;
      const editionRaw = entry.word_timings.alignment?.text_source?.edition?.toLowerCase();
      const edition: 'hafs' | 'warsh' | null =
        editionRaw === 'warsh' ? 'warsh' : editionRaw === 'hafs' ? 'hafs' : null;
      if (!edition) continue;
      detectedEdition ??= edition;

      const normalized = normalizeMp3QuranSurahTimings({
        release: bundle.release || timingIndex.release.release,
        surah,
        edition,
        bundleSurah: entry,
      });
      if (normalized.ayahs.length === 0) continue;
      surahs.push(normalized);
      expectedAudio.push({
        surah,
        sha256: normalized.audioSha256 ?? null,
        bytes: normalized.audioBytes ?? null,
      });
    }

    return {
      release: bundle.release || timingIndex.release.release,
      edition: detectedEdition,
      surahs,
      expectedAudio,
    };
  }
}
