import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHash } from 'node:crypto';
import {
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join } from 'node:path';
import { ItqanProvider } from '../providers/itqan/itqan.provider';
import { Mp3QuranProvider } from '../providers/mp3quran/mp3quran.provider';
import { SeedersService } from '../seeders/seeders.service';
import { RecitersService, type Reciter } from './reciters.service';
import type { ExpectedAudioFile, NormalizedSurahTimings } from './timing-schema';

export interface SyncTimingsResult {
  reciterId: number;
  provider: 'mp3quran' | 'itqan';
  release: string;
  edition: 'hafs' | 'warsh';
  surahsWritten: number;
  verified: boolean;
  verifyMessage: string;
}

export function riwayaEdition(riwaya: string, tariqCode: string | null): 'hafs' | 'warsh' | null {
  const key = (riwaya ?? '').trim().toLowerCase();
  if (key === 'hafs') return 'hafs';
  if (key === 'warsh') {
    if ((tariqCode ?? '').trim().toLowerCase() === 'asbahani') return null;
    return 'warsh';
  }
  return null;
}

/**
 * Stores normalized per-surah word timings on the `admin_data` volume, outside
 * `.torrent` files so they can be refreshed anytime without changing infohashes.
 */
@Injectable()
export class TimingsService {
  private readonly logger = new Logger(TimingsService.name);
  private readonly rootDir: string;

  constructor(
    private readonly config: ConfigService,
    private readonly reciters: RecitersService,
    private readonly seeders: SeedersService,
    private readonly mp3quran: Mp3QuranProvider,
    private readonly itqan: ItqanProvider,
  ) {
    const dbPath = this.config.get<string>('DB_PATH') ?? './data/tilawa-admin.sqlite';
    this.rootDir = join(dirname(dbPath), 'timings');
  }

  private filePath(reciterId: number, surah: number): string {
    return join(this.rootDir, String(reciterId), `${surah}.json`);
  }

  readSurah(
    reciterId: number,
    surah: number,
  ): { json: string; etag: string } | null {
    if (!Number.isInteger(reciterId) || reciterId < 1) return null;
    if (!Number.isInteger(surah) || surah < 1 || surah > 114) return null;
    const target = this.filePath(reciterId, surah);
    if (!existsSync(target)) return null;
    const json = readFileSync(target, 'utf8');
    const etag = `"${createHash('sha1').update(json).digest('hex').slice(0, 16)}"`;
    return { json, etag };
  }

  private writeSurahAtomic(reciterId: number, data: NormalizedSurahTimings): void {
    const dir = join(this.rootDir, String(reciterId));
    mkdirSync(dir, { recursive: true });
    const target = join(dir, `${data.surah}.json`);
    const tmp = `${target}.${process.pid}.${Date.now()}.tmp`;
    writeFileSync(tmp, JSON.stringify(data), 'utf8');
    renameSync(tmp, target);
  }

  private async verifyWithSeeder(
    reciter: Reciter,
    expected: ExpectedAudioFile[],
  ): Promise<{ verified: boolean; message: string }> {
    const withHash = expected.filter((row) => row.sha256 || row.bytes);
    if (withHash.length === 0) {
      return { verified: false, message: 'provider supplied no checksums' };
    }
    const row = this.reciters
      .listWithPlacement()
      .find((entry) => entry.id === reciter.id);
    const holder = row?.heldBy?.[0];
    if (!holder || !reciter.infohash) {
      return { verified: false, message: 'no online seeder holds this torrent yet' };
    }
    try {
      const check = await this.seeders.verifyTorrentFiles(
        holder.seederId,
        reciter.infohash,
        withHash,
      );
      if (check.ok) {
        return { verified: true, message: `verified ${check.matched}/${check.checked} files` };
      }
      return {
        verified: false,
        message: `hash mismatch (${check.mismatched.length} mismatched, ${check.missing.length} missing)`,
      };
    } catch (err) {
      return {
        verified: false,
        message: err instanceof Error ? err.message : 'verification failed',
      };
    }
  }

  async syncForReciter(
    reciterId: number,
    options: { skipVerify?: boolean } = {},
  ): Promise<SyncTimingsResult> {
    const reciter = this.reciters.get(reciterId);
    if (!reciter) throw new NotFoundException('reciter not found');
    if (!reciter.provider || !reciter.releaseId) {
      throw new BadRequestException('reciter is not linked to a provider release');
    }

    const expectedEdition = riwayaEdition(reciter.riwaya, reciter.tariqCode);
    if (!expectedEdition) {
      throw new BadRequestException(
        `follow-along is disabled for riwaya "${reciter.riwaya}" (tariq "${reciter.tariqCode ?? 'default'}")`,
      );
    }

    let release = '';
    let edition: 'hafs' | 'warsh' | null = null;
    let surahs: NormalizedSurahTimings[] = [];
    let expectedAudio: ExpectedAudioFile[] = [];

    if (reciter.provider === 'mp3quran') {
      const bundle = await this.mp3quran.fetchTimingBundle(reciter.releaseId);
      release = bundle.release;
      edition = bundle.edition;
      surahs = bundle.surahs;
      expectedAudio = bundle.expectedAudio;
    } else if (reciter.provider === 'itqan') {
      const list = reciter.surahs ?? Array.from({ length: 114 }, (_, i) => i + 1);
      release = `itqan:${reciter.releaseId}`;
      edition = expectedEdition;
      for (const surah of list) {
        const out = await this.itqan.fetchSurahWordTimings(
          reciter.releaseId,
          surah,
          expectedEdition,
          reciter.variant ?? 'default',
        );
        if (!out) continue;
        surahs.push(out.timings);
        expectedAudio.push(out.expectedAudio);
      }
    }

    if (surahs.length === 0 || !edition) {
      this.reciters.updateTimings(reciter.id, {
        timingProvider: reciter.provider,
        timingRelease: release || null,
        timingEdition: null,
        timingSurahs: 0,
        timingVerified: false,
        timingUpdatedAt: new Date().toISOString(),
      });
      throw new BadRequestException('no word timings available from the provider for this release');
    }

    if (edition !== expectedEdition) {
      this.reciters.updateTimings(reciter.id, {
        timingProvider: reciter.provider,
        timingRelease: release || null,
        timingEdition: edition,
        timingSurahs: 0,
        timingVerified: false,
        timingUpdatedAt: new Date().toISOString(),
      });
      throw new BadRequestException(
        `timing edition mismatch: expected "${expectedEdition}", provider returned "${edition}"`,
      );
    }

    const verify = options.skipVerify
      ? { verified: true, message: 'verification skipped by caller' }
      : await this.verifyWithSeeder(reciter, expectedAudio);

    for (const surah of surahs) {
      this.writeSurahAtomic(reciter.id, surah);
    }

    this.reciters.updateTimings(reciter.id, {
      timingProvider: reciter.provider,
      timingRelease: release,
      timingEdition: edition,
      timingSurahs: surahs.length,
      timingVerified: verify.verified,
      timingUpdatedAt: new Date().toISOString(),
    });

    this.logger.log(
      `synced ${surahs.length} timing surahs for reciter #${reciter.id} (${edition}, verified=${verify.verified})`,
    );

    return {
      reciterId: reciter.id,
      provider: reciter.provider,
      release,
      edition,
      surahsWritten: surahs.length,
      verified: verify.verified,
      verifyMessage: verify.message,
    };
  }
}
