export interface NormalizedTimingAyah {
  ayah: number;
  startMs: number;
  endMs: number;
  /** `[wordIndex (1-based), startMs, endMs]` preserving repeated utterances. */
  words: [number, number, number][];
}

export interface NormalizedSurahTimings {
  schemaVersion: 1;
  provider: 'mp3quran' | 'itqan';
  release: string;
  edition: 'hafs' | 'warsh';
  surah: number;
  generatedAutomatically: boolean;
  audioSha256?: string | null;
  audioBytes?: number | null;
  durationMs?: number | null;
  ayahs: NormalizedTimingAyah[];
}

export interface ExpectedAudioFile {
  surah: number;
  sha256: string | null;
  bytes: number | null;
}

const toNumber = (value: unknown): number | null =>
  typeof value === 'number' && Number.isFinite(value) ? value : null;

/**
 * Normalize one surah from an MP3Quran v4 timing-release CDN bundle into
 * Tilawah's per-surah schema. Preserves repeated utterances in chronological order.
 */
export function normalizeMp3QuranSurahTimings(input: {
  release: string;
  surah: number;
  edition: 'hafs' | 'warsh';
  bundleSurah: {
    word_timings?: {
      duration_ms?: number;
      audio?: { sha256?: string; bytes?: number };
      ayahs?: Record<string, Record<string, unknown[]>>;
    };
    ayah_timings?: {
      ayahs?: [number, number, number][];
    };
  };
}): NormalizedSurahTimings {
  const ayahBounds = new Map<number, { startMs: number; endMs: number }>();
  for (const row of input.bundleSurah.ayah_timings?.ayahs ?? []) {
    if (!Array.isArray(row) || row.length < 3) continue;
    const ayah = toNumber(row[0]);
    const startMs = toNumber(row[1]);
    const endMs = toNumber(row[2]);
    if (ayah == null || !Number.isInteger(ayah) || ayah < 1) continue;
    if (startMs == null || endMs == null || endMs <= startMs) continue;
    ayahBounds.set(ayah, { startMs, endMs });
  }

  const wordMap = input.bundleSurah.word_timings?.ayahs ?? {};
  const ayahNums = new Set<number>([...ayahBounds.keys()]);
  for (const key of Object.keys(wordMap)) {
    const n = Number(key);
    if (Number.isInteger(n) && n >= 1) ayahNums.add(n);
  }

  const ayahs: NormalizedTimingAyah[] = [];
  for (const ayah of [...ayahNums].sort((a, b) => a - b)) {
    const perWord = wordMap[String(ayah)] ?? {};
    const words: [number, number, number][] = [];
    for (const [wordKey, spans] of Object.entries(perWord)) {
      const word = Number(wordKey);
      if (!Number.isInteger(word) || word < 1 || !Array.isArray(spans)) continue;
      for (const span of spans) {
        if (!Array.isArray(span) || span.length < 2) continue;
        const startMs = toNumber(span[0]);
        const endMs = toNumber(span[1]);
        if (startMs == null || endMs == null || endMs <= startMs) continue;
        words.push([word, startMs, endMs]);
      }
    }
    words.sort((a, b) => a[1] - b[1] || a[0] - b[0]);

    const bounds = ayahBounds.get(ayah);
    const startMs = bounds?.startMs ?? (words.length > 0 ? words[0][1] : 0);
    const endMs =
      bounds?.endMs ?? (words.length > 0 ? Math.max(...words.map((w) => w[2])) : 0);
    if (endMs <= startMs && words.length === 0) continue;
    ayahs.push({ ayah, startMs, endMs, words });
  }

  return {
    schemaVersion: 1,
    provider: 'mp3quran',
    release: input.release,
    edition: input.edition,
    surah: input.surah,
    generatedAutomatically: true,
    audioSha256: input.bundleSurah.word_timings?.audio?.sha256 ?? null,
    audioBytes: input.bundleSurah.word_timings?.audio?.bytes ?? null,
    durationMs: input.bundleSurah.word_timings?.duration_ms ?? null,
    ayahs,
  };
}

/**
 * Normalize one Fanar / Itqan CMS track response (`?surah=N&include_words=true`).
 */
export function normalizeItqanSurahTimings(input: {
  release: string;
  surah: number;
  edition: 'hafs' | 'warsh';
  track: {
    duration_ms?: number | null;
    sha256?: string | null;
    size_bytes?: number | null;
    ayahs_timings?: { ayah_key: string; start_ms: number; end_ms: number }[];
    words_timings?: {
      ayah_key: string;
      position?: number;
      order?: number;
      start_ms: number;
      end_ms: number;
    }[];
  };
}): NormalizedSurahTimings {
  const wordsByAyah = new Map<number, [number, number, number][]>();
  for (const w of input.track.words_timings ?? []) {
    const ayah = Number(String(w.ayah_key ?? '').split(':')[1]);
    const word = toNumber(w.position ?? w.order);
    const startMs = toNumber(w.start_ms);
    const endMs = toNumber(w.end_ms);
    if (!Number.isInteger(ayah) || ayah < 1) continue;
    if (word == null || !Number.isInteger(word) || word < 1) continue;
    if (startMs == null || endMs == null || endMs <= startMs) continue;
    const list = wordsByAyah.get(ayah) ?? [];
    list.push([word, startMs, endMs]);
    wordsByAyah.set(ayah, list);
  }

  const ayahBounds = new Map<number, { startMs: number; endMs: number }>();
  for (const a of input.track.ayahs_timings ?? []) {
    const ayah = Number(String(a.ayah_key ?? '').split(':')[1]);
    const startMs = toNumber(a.start_ms);
    const endMs = toNumber(a.end_ms);
    if (!Number.isInteger(ayah) || ayah < 1) continue;
    if (startMs == null || endMs == null || endMs <= startMs) continue;
    ayahBounds.set(ayah, { startMs, endMs });
  }

  const ayahNums = new Set<number>([...ayahBounds.keys(), ...wordsByAyah.keys()]);
  const ayahs: NormalizedTimingAyah[] = [];
  for (const ayah of [...ayahNums].sort((a, b) => a - b)) {
    const words = (wordsByAyah.get(ayah) ?? []).sort((a, b) => a[1] - b[1] || a[0] - b[0]);
    const bounds = ayahBounds.get(ayah);
    const startMs = bounds?.startMs ?? (words.length > 0 ? words[0][1] : 0);
    const endMs =
      bounds?.endMs ?? (words.length > 0 ? Math.max(...words.map((w) => w[2])) : 0);
    if (endMs <= startMs && words.length === 0) continue;
    ayahs.push({ ayah, startMs, endMs, words });
  }

  return {
    schemaVersion: 1,
    provider: 'itqan',
    release: input.release,
    edition: input.edition,
    surah: input.surah,
    generatedAutomatically: false,
    audioSha256: input.track.sha256 ?? null,
    audioBytes: input.track.size_bytes ?? null,
    durationMs: input.track.duration_ms ?? null,
    ayahs,
  };
}
