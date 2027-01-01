import type { AdapterOptions, ReciterSourceAdapter } from '../types';

import { listFanarQualities, listFanarReciters } from './reciters';
import { listFanarSyncTargets } from './sync';
import { loadFanarSurahTimings } from './timings';

export function createFanarAdapter(options: AdapterOptions = {}): ReciterSourceAdapter {
  return {
    id: 'fanar',
    supportsQuality: true,
    listReciters: (signal, callOptions) => listFanarReciters(options, signal, callOptions),
    listQualities: (signal) => listFanarQualities(options, signal),
    listSyncTargets: (syncOptions) => listFanarSyncTargets(options, syncOptions),
    loadSurahTimings: (reciter, surah, signal) => loadFanarSurahTimings(reciter, surah, signal),
  };
}

export const FanarAdapter: ReciterSourceAdapter = createFanarAdapter();
export { listFanarQualities, listFanarReciters } from './reciters';
export { listFanarSyncTargets } from './sync';
export { loadFanarSurahTimings } from './timings';
