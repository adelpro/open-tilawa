import type { AdapterOptions, ReciterSourceAdapter } from '../types';

import { listMp3QuranReciters } from './reciters';
import { listMp3QuranSyncTargets } from './sync';
import { loadMp3QuranSurahTimings } from './timings';

export function createMp3QuranV4Adapter(options: AdapterOptions = {}): ReciterSourceAdapter {
  return {
    id: 'mp3quran',
    supportsQuality: false,
    listReciters: (signal, callOptions) => listMp3QuranReciters(options, signal, callOptions),
    listSyncTargets: (syncOptions) => listMp3QuranSyncTargets(options, syncOptions),
    loadSurahTimings: (reciter, surah, signal) => loadMp3QuranSurahTimings(reciter, surah, signal),
  };
}

export const Mp3QuranV4Adapter: ReciterSourceAdapter = createMp3QuranV4Adapter();
export { listMp3QuranReciters, mp3QuranWebSeedBase } from './reciters';
export { listMp3QuranSyncTargets } from './sync';
export { loadMp3QuranSurahTimings } from './timings';
