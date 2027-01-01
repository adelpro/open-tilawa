import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  createFanarAdapter,
  createMp3QuranV4Adapter,
  dedupeReciters,
  fetchRecitersFromAdapters,
  listFanarQualities,
  mp3QuranWebSeedBase,
  normalizeRiwaya,
  normalizeStyle,
  normalizeTariq,
  parseEnabledSources,
} from '../src/services/sources/index.ts';
import type { Reciter } from '../src/types/reciter.ts';

function jsonResponse(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

test('parseEnabledSources parses fanar and mp3quran and drops unknown entries', () => {
  assert.deepEqual(parseEnabledSources(undefined), []);
  assert.deepEqual(parseEnabledSources(''), []);
  assert.deepEqual(parseEnabledSources('fanar, mp3quran, tilawah, fanar'), ['fanar', 'mp3quran']);
  assert.deepEqual(parseEnabledSources('MP3QURAN'), ['mp3quran']);
});

test('FanarAdapter prefers native torrent metadata, falls back to P2P index, and skips unplayable rows', async () => {
  const fetchImpl = (async (url: string | URL | Request) => {
    const href = String(url);
    if (href.includes('/recitations/?page_size=200')) {
      return jsonResponse({
        results: [
          {
            id: 11,
            name: 'Badr Al-Turki',
            publisher: { id: 3, name: 'Saudi Center' },
            reciter: { id: 2, name: 'بدر التركي' },
            riwayah: { id: 10, name: 'Hafs an Aasim' },
            surahs_count: 114,
            timing_level: 'word',
            qualities: [
              {
                name: '128kbps',
                slug: '128kbps',
                is_default: true,
                torrent: {
                  infohash: 'AABBCCDDEEFF00112233445566778899AABBCCDD',
                  torrent_url: 'https://storage.cms.itqan.dev/media/uploads/assets/11/recitations/106/versions/1.0.torrent',
                  web_seed_url: 'https://storage.cms.itqan.dev/media/uploads/assets/11/recitations',
                  trackers: ['wss://tracker.itqan.dev'],
                },
              },
              {
                name: 'With effects',
                slug: 'with-fx',
                is_default: false,
                torrent: null,
              },
            ],
          },
          {
            id: 12,
            reciter: { id: 5, name: 'ماجد الزامل' },
            riwayah: { id: 10, name: 'حفص عن عاصم' },
            surahs_count: 114,
            qualities: [{ name: 'Default', slug: 'default', is_default: true }],
          },
        ],
      });
    }
    if (href.endsWith('/p2p-index/fanar.json')) {
      return jsonResponse({
        '11:with-fx': {
          infoHash: '1111111111111111111111111111111111111111',
          torrentUrl: '/p2p-index/torrents/1111111111111111111111111111111111111111.torrent',
          webSeedUrl: 'https://storage.cms.itqan.dev/media/uploads/assets/11/recitations/',
          sizeBytes: 900_000_000,
        },
      });
    }
    return new Response('not found', { status: 404 });
  }) as typeof fetch;

  const adapter = createFanarAdapter({ fetchImpl, apiBaseUrl: 'https://fanar.example' });
  const defaultList = await adapter.listReciters();

  // Emits one playable row per recitation: default quality first.
  assert.equal(defaultList.length, 1);
  assert.equal(defaultList[0].id, 1_001_100);
  assert.equal(defaultList[0].source, 'fanar');
  assert.equal(defaultList[0].slug, 'fanar-11');
  assert.equal(defaultList[0].infohash, 'aabbccddeeff00112233445566778899aabbccdd');
  assert.equal(defaultList[0].webSeedUrl, 'https://storage.cms.itqan.dev/media/uploads/assets/11/recitations/');
  assert.equal(defaultList[0].webSeedGraceMs, 2_500);
  assert.deepEqual(defaultList[0].trackers, ['wss://tracker.itqan.dev']);
  assert.equal(defaultList[0].followAlong?.available, true);

  // Respects preferredQuality and falls back to /p2p-index/fanar.json.
  const fxList = await adapter.listReciters(undefined, { preferredQuality: 'with-fx' });
  assert.equal(fxList.length, 1);
  assert.equal(fxList[0].id, 1_001_101);
  assert.equal(fxList[0].slug, 'fanar-11-with-fx');
  assert.equal(fxList[0].infohash, '1111111111111111111111111111111111111111');
  assert.equal(fxList[0].sizeBytes, 900_000_000);

  // Discovers available qualities directly from the Fanar API response.
  const qualities = await listFanarQualities({ fetchImpl, apiBaseUrl: 'https://fanar.example' });
  assert.deepEqual(qualities.map((q) => q.slug), ['clean', '128', 'fx']);
  assert.deepEqual(qualities.map((q) => q.label), ['بدون مؤثرات', '128 كيلوبت', 'بالمؤثرات']);
});

test('adapters enforce maxReciters cap (default 10 per adapter)', async () => {
  const many = Array.from({ length: 15 }, (_, idx) => ({
    id: idx + 1,
    reciter: { id: idx + 1, name: `قارئ ${idx + 1}` },
    riwayah: { id: 1, name: 'حفص' },
    surahs_count: 114,
    qualities: [
      {
        slug: 'default',
        is_default: true,
        torrent: {
          infohash: String(idx + 1).padStart(40, '0'),
          torrent_url: `https://example.com/${idx + 1}.torrent`,
        },
      },
    ],
  }));

  const fetchImpl = (async (url: string | URL | Request) => {
    if (String(url).includes('/recitations/')) return jsonResponse({ results: many });
    return new Response('not found', { status: 404 });
  }) as typeof fetch;

  const adapter = createFanarAdapter({ fetchImpl, apiBaseUrl: 'https://fanar.example' });
  const capped = await adapter.listReciters();
  assert.equal(capped.length, 10);
});

test('Mp3QuranV4Adapter follows cursor pagination and derives webSeedUrl from code', async () => {
  assert.equal(
    mp3QuranWebSeedBase('ibrahim-akhdar/r1'),
    'https://cdn.mp3quran.net/audio/ibrahim-akhdar/',
  );

  const fetchImpl = (async (url: string | URL | Request) => {
    const href = String(url);
    if (href === 'https://api.mp3quran.net/v4/recitations?limit=200') {
      return jsonResponse({
        data: [
          {
            id: 1,
            code: 'ibrahim-akhdar/r1',
            reciter: { id: 1, name: 'إبراهيم الأخضر', name_latin: 'Ibrahim Al-Akdar', code: 'ibrahim-akhdar' },
            riwayahs: [{ code: 'hafs_an_asim', name: 'حفص عن عاصم' }],
            coverage: { complete: true, surahs: [1, 2, 3] },
          },
        ],
        links: { next: '/v4/recitations?limit=200&cursor=page2' },
      });
    }
    if (href === 'https://api.mp3quran.net/v4/recitations?limit=200&cursor=page2') {
      return jsonResponse({
        data: [
          {
            id: 2,
            code: 'yasser-dossari/r1',
            reciter: { id: 2, name: 'ياسر الدوسري', name_latin: 'Yasser Al-Dosari', code: 'yasser-dossari' },
            riwayahs: [{ code: 'hafs_an_asim', name: 'حفص عن عاصم' }],
            coverage: { complete: false, surahs: [1, 2] },
          },
        ],
        links: { next: null },
      });
    }
    if (href.endsWith('/p2p-index/mp3quran.json')) {
      return jsonResponse({
        'ibrahim-akhdar/r1': {
          infoHash: '2222222222222222222222222222222222222222',
          torrentUrl: '/p2p-index/torrents/2222222222222222222222222222222222222222.torrent',
        },
        'yasser-dossari/r1': {
          infoHash: '3333333333333333333333333333333333333333',
          torrentUrl: '/p2p-index/torrents/3333333333333333333333333333333333333333.torrent',
        },
      });
    }
    return new Response('not found', { status: 404 });
  }) as typeof fetch;

  const adapter = createMp3QuranV4Adapter({ fetchImpl });
  const list = await adapter.listReciters();

  assert.equal(list.length, 2);
  assert.equal(list[0].id, 2_000_001);
  assert.equal(list[0].source, 'mp3quran');
  assert.equal(list[0].webSeedUrl, 'https://cdn.mp3quran.net/audio/ibrahim-akhdar/');
  assert.equal(list[0].riwaya, 'Hafs');
  assert.equal(list[0].complet, true);
  assert.equal(list[1].id, 2_000_002);
  assert.equal(list[1].webSeedUrl, 'https://cdn.mp3quran.net/audio/yasser-dossari/');
  assert.equal(list[1].complet, false);
});

test('dedupeReciters prefers Fanar API over MP3Quran v4 on infohash or (name, riwaya)', () => {
  const base: Omit<Reciter, 'id' | 'source' | 'infohash' | 'name'> = {
    nameEn: 'Test',
    magnet: '',
    riwaya: 'Hafs',
    complet: true,
    surahs: null,
    sizeBytes: null,
    slug: 'test',
  };

  const result = dedupeReciters([
    { ...base, id: 2_000_001, source: 'mp3quran', infohash: 'aaaa', name: 'بدر التركي' },
    { ...base, id: 1_001_100, source: 'fanar', infohash: 'bbbb', name: 'بدر التركي' },
    { ...base, id: 2_000_002, source: 'mp3quran', infohash: 'bbbb', name: 'نسخة مكررة' },
    { ...base, id: 2_000_003, source: 'mp3quran', infohash: 'cccc', name: 'إبراهيم الأخضر' },
  ]);

  assert.equal(result.length, 2);
  assert.equal(result.find((r) => r.name === 'بدر التركي')?.source, 'fanar');
  assert.equal(result.find((r) => r.name === 'إبراهيم الأخضر')?.source, 'mp3quran');
});

test('dedupeReciters folds Arabic orthographic variants and honorifics, and respects dedupe=false', async () => {
  const base: Omit<Reciter, 'id' | 'source' | 'infohash' | 'name'> = {
    nameEn: 'Test',
    magnet: '',
    riwaya: 'Hafs',
    complet: true,
    surahs: null,
    sizeBytes: null,
    slug: 'test',
  };

  const fanarIbrahim = { ...base, id: 1_000_001, source: 'fanar' as const, infohash: '1111', name: 'الشيخ إبراهـيم الأخضر' };
  const mp3qIbrahim = { ...base, id: 2_000_001, source: 'mp3quran' as const, infohash: '2222', name: 'ابراهيم الاخضر' };
  const fanarMakkah = { ...base, id: 1_000_002, source: 'fanar' as const, infohash: '3333', name: 'قارئ مكة' };
  const mp3qMakkah = { ...base, id: 2_000_002, source: 'mp3quran' as const, infohash: '4444', name: 'القارئ قاري مكه' };

  const deduped = dedupeReciters([mp3qIbrahim, fanarIbrahim, mp3qMakkah, fanarMakkah]);
  assert.equal(deduped.length, 2);
  assert.ok(deduped.every((r) => r.source === 'fanar'));

  const both = await fetchRecitersFromAdapters(['fanar', 'mp3quran'], {
    dedupe: false,
    adapters: {
      fanar: { id: 'fanar', async listReciters() { return [fanarIbrahim]; } },
      mp3quran: { id: 'mp3quran', async listReciters() { return [mp3qIbrahim]; } },
    },
  });
  assert.equal(both.length, 2);
});

test('normalizers unify riwaya, style, and tariq across Fanar and MP3Quran v4, and dedupe is cross-provider only', () => {
  // Diacritic-stripped riwayah matching
  assert.equal(normalizeRiwaya('حَفْص عَن عَاصِم'), 'Hafs');
  assert.equal(normalizeRiwaya('ورش عن نافع'), 'Warsh');
  assert.equal(normalizeRiwaya('قالون عن نافع'), 'Qalon');

  // Style normalization (structured MP3Quran + Arabic Fanar title)
  assert.equal(normalizeStyle('mujawwad'), 'mujawwad');
  assert.equal(normalizeStyle('muallim'), 'muallim');
  assert.equal(normalizeStyle('المصحف المرتل برواية حفص'), 'murattal');
  assert.equal(normalizeStyle('بدر التركي'), 'unknown');

  // Tariq/wajh extraction
  assert.equal(normalizeTariq('المصحف المرتل برواية قالون عن نافع بالتوسط مع صلة ميم الجمع'), 'tawassut-silah');
  assert.equal(normalizeTariq('shatibiyyah'), 'shatibiyyah');
  assert.equal(normalizeTariq(null), null);

  const base: Omit<Reciter, 'id' | 'source' | 'infohash' | 'name' | 'style'> = {
    nameEn: 'Test',
    magnet: '',
    riwaya: 'Hafs',
    complet: true,
    surahs: null,
    sizeBytes: null,
    slug: 'test',
  };

  // Same-provider distinct styles stay; cross-provider matching (عبد الله == عبدالله, murattal) collapses to Fanar.
  const out = dedupeReciters([
    { ...base, id: 1_000_001, source: 'fanar', infohash: 'aaaa', name: 'عبد الله البعيجان', style: 'murattal' },
    { ...base, id: 2_000_001, source: 'mp3quran', infohash: 'bbbb', name: 'عبدالله البعيجان', style: 'murattal' },
    { ...base, id: 2_000_002, source: 'mp3quran', infohash: 'cccc', name: 'محمد صديق المنشاوي', style: 'murattal' },
    { ...base, id: 2_000_003, source: 'mp3quran', infohash: 'dddd', name: 'محمد صديق المنشاوي', style: 'mujawwad' },
    { ...base, id: 1_000_002, source: 'fanar', infohash: 'eeee', name: 'محمد صديق المنشاوي', style: 'unknown' },
  ]);

  assert.equal(out.length, 3);
  assert.equal(out.filter((r) => r.name.includes('البعيجان')).length, 1);
  assert.equal(out.find((r) => r.name.includes('البعيجان'))?.source, 'fanar');
  const minshawi = out.filter((r) => r.name === 'محمد صديق المنشاوي');
  assert.equal(minshawi.length, 2);
  assert.ok(minshawi.some((r) => r.source === 'fanar'));
  assert.ok(minshawi.some((r) => r.source === 'mp3quran' && r.style === 'mujawwad'));
});

test('fetchRecitersFromAdapters isolates a failing adapter and throws only when all fail', async () => {
  const okReciter: Reciter = {
    id: 2_000_001,
    name: 'إبراهيم الأخضر',
    nameEn: 'Ibrahim Al-Akdar',
    magnet: '',
    infohash: 'aaaa',
    riwaya: 'Hafs',
    complet: true,
    surahs: null,
    sizeBytes: null,
    slug: 'mp3q-ibrahim-akhdar-r1',
    source: 'mp3quran',
  };

  const partial = await fetchRecitersFromAdapters(['fanar', 'mp3quran'], {
    adapters: {
      fanar: {
        id: 'fanar',
        async listReciters() {
          throw new Error('fanar down');
        },
      },
      mp3quran: {
        id: 'mp3quran',
        async listReciters() {
          return [okReciter];
        },
      },
    },
  });
  assert.deepEqual(partial, [okReciter]);

  await assert.rejects(
    () =>
      fetchRecitersFromAdapters(['fanar', 'mp3quran'], {
        adapters: {
          fanar: { id: 'fanar', async listReciters() { throw new Error('down'); } },
          mp3quran: { id: 'mp3quran', async listReciters() { throw new Error('down'); } },
        },
      }),
    /All enabled reciter adapters failed/,
  );
});

test('dedupeReciters merges lower-priority copies as alternates and honours priority and mode', () => {
  const base = {
    nameEn: 'T', magnet: '', riwaya: 'Hafs', complet: true, surahs: null, sizeBytes: null, slug: 't',
  };
  const f = { ...base, id: 1, source: 'fanar' as const, infohash: 'aa', name: 'بدر التركي' };
  const m = { ...base, id: 2, source: 'mp3quran' as const, infohash: 'bb', name: 'بدر التركي' };

  const merged = dedupeReciters([m, f]);
  assert.equal(merged.length, 1);
  assert.equal(merged[0].source, 'fanar');
  assert.deepEqual(merged[0].alternates?.map((r) => r.source), ['mp3quran']);

  const flipped = dedupeReciters([m, f], { priority: ['mp3quran', 'fanar'] });
  assert.equal(flipped[0].source, 'mp3quran');
  assert.deepEqual(flipped[0].alternates?.map((r) => r.source), ['fanar']);

  const primary = dedupeReciters([m, f], { mode: 'primary' });
  assert.equal(primary[0].alternates, undefined);
});

test('fanarQualityKey collapses inconsistent upstream slugs into distinct classes', async () => {
  const { fanarQualityKey } = await import('@/services/sources/fanar/reciters');
  const keys = ['128kbps', 'with-fx', 'default', 'without-fx', '128kbps-with-effects', '128kbps-1', '192kbps-with-effects'].map(fanarQualityKey);
  assert.deepEqual(keys, ['128', 'fx', 'clean', 'clean', '128-fx', '128', '192-fx']);
  assert.equal(new Set(keys).size, 5);
});
