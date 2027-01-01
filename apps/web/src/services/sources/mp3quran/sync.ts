import {
  MAX_RECITERS_PER_ADAPTER,
  normalizeBaseUrl,
  type AdapterOptions,
  type ProviderSyncTarget,
} from '../types';

import {
  DEFAULT_MP3QURAN_CDN,
  envMp3QuranApiUrl,
  type Mp3QuranRecitation,
} from './reciters';

/** Enumerate up to `maxReciters` MP3Quran v4 sync targets for BEP 19 hashing. */
export async function listMp3QuranSyncTargets(
  options: AdapterOptions = {},
  syncOptions?: { maxReciters?: number; signal?: AbortSignal },
): Promise<ProviderSyncTarget[]> {
  const baseUrl = normalizeBaseUrl(options.apiBaseUrl || envMp3QuranApiUrl());
  const fetchImpl = options.fetchImpl ?? fetch;
  const activeSignal = syncOptions?.signal ?? options.signal;
  const maxReciters = syncOptions?.maxReciters ?? options.maxReciters ?? MAX_RECITERS_PER_ADAPTER;

  const response = await fetchImpl(`${baseUrl}/recitations?limit=200`, {
    headers: { Accept: 'application/json', 'Accept-Language': 'ar' },
    signal: activeSignal,
  });
  if (!response.ok) {
    throw new Error(`MP3Quran v4 API answered ${response.status}`);
  }

  const body = (await response.json()) as { data?: Mp3QuranRecitation[] };
  const rows = (Array.isArray(body.data) ? body.data : []).slice(0, maxReciters);
  const targets: ProviderSyncTarget[] = [];

  for (const recitation of rows) {
    const code = (recitation.code || '').trim();
    const [reciterCode, riwayaDir] = code.split('/');
    const surahs = recitation.coverage?.surahs ?? [];
    if (!reciterCode || !riwayaDir || surahs.length === 0) continue;

    const webSeedUrl = `${DEFAULT_MP3QURAN_CDN}/${encodeURIComponent(reciterCode)}/`;
    const files = [...surahs]
      .sort((a, b) => a - b)
      .map((surah) => {
        const name = `${String(surah).padStart(3, '0')}.mp3`;
        return {
          surah,
          name,
          url: `${webSeedUrl}${encodeURIComponent(riwayaDir)}/${name}`,
        };
      });

    targets.push({ key: code, webSeedUrl, folder: riwayaDir, files });
  }

  return targets;
}
