import { describe, expect, it, jest } from '@jest/globals';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { ConfigService } from '@nestjs/config';
import { TimingsService, riwayaEdition } from './timings.service';
import type { Reciter, RecitersService } from './reciters.service';
import type { SeedersService } from '../seeders/seeders.service';
import type { Mp3QuranProvider } from '../providers/mp3quran/mp3quran.provider';
import type { ItqanProvider } from '../providers/itqan/itqan.provider';

describe('riwayaEdition', () => {
  it('enables Hafs and Warsh al-Azraq, disables Asbahani and other riwayat', () => {
    expect(riwayaEdition('Hafs', null)).toBe('hafs');
    expect(riwayaEdition('Warsh', null)).toBe('warsh');
    expect(riwayaEdition('Warsh', 'azraq')).toBe('warsh');
    expect(riwayaEdition('Warsh', 'asbahani')).toBeNull();
    expect(riwayaEdition('Qalon', null)).toBeNull();
    expect(riwayaEdition('al-Douri', null)).toBeNull();
  });
});

describe('TimingsService', () => {
  it('writes normalized per-surah files atomically and serves them with an ETag', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'tilawa-timings-'));
    try {
      const reciter: Reciter = {
        id: 122,
        name: 'Ali Jaber',
        nameAr: 'علي جابر',
        riwaya: 'Hafs',
        infohash: 'abcd',
        magnet: 'magnet:?xt=urn:btih:abcd',
        fileCount: 114,
        surahs: [1],
        sizeBytes: 1000,
        published: true,
        slug: 'ali-jaber',
        createdAt: '',
        provider: 'mp3quran',
        reciterId: 'ali-jaber',
        releaseId: 'ali-jaber/r1',
        variant: null,
        publisherName: 'MP3Quran',
        contentLicense: null,
        tariqCode: null,
        mediaBackupBase: null,
        timingProvider: null,
        timingRelease: null,
        timingEdition: null,
        timingSurahs: 0,
        timingVerified: false,
        timingUpdatedAt: null,
        importState: null,
        importProgress: 0,
        importError: null,
        importPublish: false,
        importSeederId: null,
        importFolder: null,
      };
      const updateTimings = jest.fn().mockReturnValue(reciter);
      const service = new TimingsService(
        { get: () => join(dir, 'db.sqlite') } as unknown as ConfigService,
        {
          get: () => reciter,
          listWithPlacement: () => [{ ...reciter, heldBy: [{ seederId: 1, name: 'main' }] }],
          updateTimings,
        } as unknown as RecitersService,
        {
          verifyTorrentFiles: jest.fn<() => Promise<unknown>>().mockResolvedValue({
            ok: true,
            infoHash: 'abcd',
            checked: 1,
            matched: 1,
            mismatched: [],
            missing: [],
          }),
        } as unknown as SeedersService,
        {
          fetchTimingBundle: jest.fn<() => Promise<unknown>>().mockResolvedValue({
            release: '2026.12.99',
            edition: 'hafs',
            expectedAudio: [{ surah: 1, sha256: 'abc', bytes: 100 }],
            surahs: [
              {
                schemaVersion: 1,
                provider: 'mp3quran',
                release: '2026.12.99',
                edition: 'hafs',
                surah: 1,
                generatedAutomatically: true,
                ayahs: [{ ayah: 1, startMs: 0, endMs: 1000, words: [[1, 0, 500]] }],
              },
            ],
          }),
        } as unknown as Mp3QuranProvider,
        {} as unknown as ItqanProvider,
      );

      const res = await service.syncForReciter(122);
      expect(res.verified).toBe(true);
      expect(res.surahsWritten).toBe(1);
      expect(updateTimings).toHaveBeenCalledWith(
        122,
        expect.objectContaining({
          timingProvider: 'mp3quran',
          timingRelease: '2026.12.99',
          timingEdition: 'hafs',
          timingSurahs: 1,
          timingVerified: true,
        }),
      );
      const read = service.readSurah(122, 1);
      expect(read?.etag).toMatch(/^"[0-9a-f]{16}"$/);
      expect(JSON.parse(read!.json).surah).toBe(1);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
