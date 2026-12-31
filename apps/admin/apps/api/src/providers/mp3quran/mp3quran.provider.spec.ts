import { afterEach, describe, expect, it, jest } from '@jest/globals';
import { Mp3QuranProvider } from './mp3quran.provider';

const arPage = {
  data: [
    {
      id: 97,
      code: 'maher-muaiqly/r1',
      reciter: { id: 97, name: 'ماهر المعيقلي', code: 'maher-muaiqly' },
      riwayahs: [{ code: 'hafs_an_asim', qiraah: 'asim', name: 'حفص عن عاصم' }],
      tariq: null,
      wajh: null,
      style: 'murattal',
      has_ayah_timings: true,
      coverage: { complete: false, surahs: [1, 2, 3] },
    },
    {
      id: 49,
      code: 'abdulbasit-abdulsamad/r1',
      reciter: { id: 49, name: 'عبدالباسط عبدالصمد', code: 'abdulbasit-abdulsamad' },
      riwayahs: [{ code: 'hafs_an_asim', qiraah: 'asim', name: 'حفص عن عاصم' }],
      tariq: null,
      wajh: null,
      style: 'mujawwad',
      has_ayah_timings: true,
      coverage: { complete: false, surahs: [1] },
    },
  ],
  links: { next: null },
};

const enPage = {
  data: [
    {
      id: 97,
      code: 'maher-muaiqly/r1',
      reciter: { id: 97, name: 'Maher Al-Muaiqly', code: 'maher-muaiqly' },
      riwayahs: [{ code: 'hafs_an_asim', qiraah: 'asim', name: 'Hafs an Asim' }],
      tariq: null,
      wajh: null,
      style: 'murattal',
      has_ayah_timings: true,
      coverage: { complete: false, surahs: [1, 2, 3] },
    },
    {
      id: 49,
      code: 'abdulbasit-abdulsamad/r1',
      reciter: { id: 49, name: 'Abdulbasit Abdulsamad', code: 'abdulbasit-abdulsamad' },
      riwayahs: [{ code: 'hafs_an_asim', qiraah: 'asim', name: 'Hafs an Asim' }],
      tariq: null,
      wajh: null,
      style: 'mujawwad',
      has_ayah_timings: true,
      coverage: { complete: false, surahs: [1] },
    },
  ],
  links: { next: null },
};

const timingReleases = [
  {
    release: '2026.12.99',
    manifest_url: 'https://cdn.mp3quran.net/timings/2026.12.99/manifest.json',
    recitation_url_template:
      'https://cdn.mp3quran.net/timings/2026.12.99/recitations/{recitation_id}.json',
  },
];

const timingManifest = {
  release: '2026.12.99',
  files: [
    { recitation_id: 97, surah: 1, status: 'accepted' },
    { recitation_id: 97, surah: 2, status: 'accepted' },
    { recitation_id: 97, surah: 3, status: 'rejected' },
  ],
};

const timingBundle97 = {
  release: '2026.12.99',
  recitation_id: 97,
  surahs: {
    '1': {
      word_timings: {
        recitation_id: 97,
        surah: 1,
        duration_ms: 38000,
        audio: { sha256: 'abc123', bytes: 500000 },
        alignment: { text_source: { edition: 'hafs' } },
        ayahs: {
          '1': {
            '1': [[400, 900, 1]],
            '2': [[900, 1500, 1]],
          },
        },
      },
      ayah_timings: {
        surah: 1,
        complete: true,
        ayahs: [[1, 400, 1500]],
      },
    },
  },
};

const response = (body: unknown) => ({
  ok: true,
  status: 200,
  json: async () => body,
  text: async () => '',
});

describe('Mp3QuranProvider (v4)', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  function mockFetch() {
    jest.spyOn(global, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('timing-releases')) return response(timingReleases) as unknown as Response;
      if (url.includes('manifest.json')) return response(timingManifest) as unknown as Response;
      if (url.includes('recitations/97.json')) return response(timingBundle97) as unknown as Response;
      if (url.includes('locale=ar')) return response(arPage) as unknown as Response;
      return response(enPage) as unknown as Response;
    });
  }

  it('joins the two locales, maps permanent v4 codes, and counts accepted word timings', async () => {
    mockFetch();
    const provider = new Mp3QuranProvider();
    const results = await provider.search('maher');

    expect(results).toHaveLength(1);
    expect(results[0]).toMatchObject({
      provider: 'mp3quran',
      reciterId: 'maher-muaiqly',
      releaseId: 'maher-muaiqly/r1',
      name: 'Maher Al-Muaiqly',
      nameAr: 'ماهر المعيقلي',
      riwaya: 'Hafs',
      style: 'Murattal',
      surahCount: 3,
      mediaBackupBase: 'https://cdn.mp3quran.net/audio/maher-muaiqly/r1/',
      timingLevel: 'word',
      timingSurahs: 2,
      recitationNumericId: 97,
    });
  });

  it('builds canonical CDN backup track URLs', async () => {
    mockFetch();
    const provider = new Mp3QuranProvider();
    const release = await provider.release('maher-muaiqly', 'maher-muaiqly/r1');

    expect(release.tracks).toEqual([
      { surah: 1, url: 'https://cdn.mp3quran.net/audio/maher-muaiqly/r1/001.mp3', sizeBytes: null },
      { surah: 2, url: 'https://cdn.mp3quran.net/audio/maher-muaiqly/r1/002.mp3', sizeBytes: null },
      { surah: 3, url: 'https://cdn.mp3quran.net/audio/maher-muaiqly/r1/003.mp3', sizeBytes: null },
    ]);
  });

  it('normalizes the timing-release CDN bundle and extracts expected sha256', async () => {
    mockFetch();
    const provider = new Mp3QuranProvider();
    const bundle = await provider.fetchTimingBundle('maher-muaiqly/r1');

    expect(bundle.release).toBe('2026.12.99');
    expect(bundle.edition).toBe('hafs');
    expect(bundle.expectedAudio).toEqual([{ surah: 1, sha256: 'abc123', bytes: 500000 }]);
    expect(bundle.surahs[0]).toMatchObject({
      schemaVersion: 1,
      provider: 'mp3quran',
      edition: 'hafs',
      surah: 1,
      generatedAutomatically: true,
      ayahs: [
        {
          ayah: 1,
          startMs: 400,
          endMs: 1500,
          words: [
            [1, 400, 900],
            [2, 900, 1500],
          ],
        },
      ],
    });
  });

  it('maps mujawwad style correctly', async () => {
    mockFetch();
    const results = await new Mp3QuranProvider().search('abdulbasit');
    expect(results[0].style).toBe('Mujawwad');
  });
});
