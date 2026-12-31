import { Controller, Get, Header, NotFoundException, Param, Query, Res } from '@nestjs/common';
import type { Response } from 'express';
import { RecitersService } from './reciters.service';
import { TimingsService, riwayaEdition } from './timings.service';
import { SwarmService } from '../swarm/swarm.service';
import { UNKNOWN_SWARM } from '../swarm/swarm-health';

/**
 * The catalogue, for the public site.
 *
 * Read-only and unauthenticated by design: the public player needs the magnets
 * to announce, and a magnet is public information (it is what listeners already
 * carry). Only the fields the player uses are exposed — no ids of accounts, no
 * audit, nothing about nodes.
 */
@Controller('public')
export class PublicRecitersController {
  constructor(
    private readonly reciters: RecitersService,
    private readonly swarm: SwarmService,
    private readonly timings: TimingsService,
  ) {}

  /**
   * Where an old link should go now. A slug that was renamed away still resolves, so a
   * share from last year keeps working; one nobody ever had is a 404, not a guess.
   */
  @Get('slug/:slug')
  resolveSlug(@Param('slug') slug: string): { current: string } {
    const current = this.reciters.resolveSlug(slug);
    if (!current) throw new NotFoundException('no such slug');
    return { current };
  }

  /** Normalized per-surah word timings stored separately from torrent files. */
  @Get('timings/:reciterId/:surah')
  @Header('Cache-Control', 'public, max-age=86400')
  @Header('Content-Type', 'application/json; charset=utf-8')
  getTimings(
    @Param('reciterId') reciterId: string,
    @Param('surah') surah: string,
    @Res() res: Response,
  ): void {
    const data = this.timings.readSurah(Number(reciterId), Number(surah));
    if (!data) throw new NotFoundException('timings not available');
    res.setHeader('ETag', data.etag);
    if (res.req.headers['if-none-match'] === data.etag) {
      res.status(304).end();
      return;
    }
    res.status(200).send(data.json);
  }

  @Get('reciters')
  list(
    @Query('page') page?: string,
    @Query('range') range?: string,
    @Query('limit') limit?: string,
  ) {
    const pageNum = Math.max(1, parseInt(page ?? '1', 10) || 1);
    const limitNum = Math.max(1, parseInt(range ?? limit ?? '10', 10) || 10);
    const offset = (pageNum - 1) * limitNum;

    const { reciters, total } = this.reciters.listPublishedPaginated(offset, limitNum);
    // One table read for the page, not one per row: every surface asks the same
    // question in the same words ("can a listener get this now?").
    const swarm = this.swarm.snapshot();

    return {
      reciters: reciters.map((reciter) => {
        const allowedEdition = riwayaEdition(reciter.riwaya, reciter.tariqCode);
        const available =
          Boolean(allowedEdition) &&
          reciter.timingVerified &&
          reciter.timingSurahs > 0 &&
          reciter.timingEdition === allowedEdition;
        return {
          id: reciter.id,
          name: reciter.name,
          nameAr: reciter.nameAr,
          riwaya: reciter.riwaya,
          slug: reciter.slug,
          infohash: reciter.infohash,
          magnet: reciter.magnet,
          sizeBytes: reciter.sizeBytes,
          fileCount: reciter.fileCount,
          surahs: reciter.surahs,
          publisherName: reciter.publisherName,
          contentLicense: reciter.contentLicense,
          tariqCode: reciter.tariqCode,
          mediaBackupBase: reciter.mediaBackupBase,
          followAlong: {
            available,
            edition: available ? reciter.timingEdition : null,
            provider: reciter.timingProvider,
            release: reciter.timingRelease,
            surahs: reciter.timingSurahs,
            verified: reciter.timingVerified,
          },
          swarm: swarm.get(reciter.infohash.trim().toLowerCase()) ?? UNKNOWN_SWARM,
        };
      }),
      total,
      page: pageNum,
      range: limitNum,
    };
  }
}
