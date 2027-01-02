import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, test } from 'vitest';

import { toReciters } from '../src/lib/catalogue';
import { resolveExtensionRtcConfig } from '../src/lib/rtc-config';
import {
  installWebSeedFetchSanitizer,
  sanitizeWebSeedFetchInit,
} from '../src/lib/webseed-sanitizer';

describe('resolveExtensionRtcConfig', () => {
  const fallback: RTCConfiguration = {
    iceServers: [{ urls: 'stun:fallback.example:3478' }],
  };

  test('uses fetched Cloudflare Realtime TURN iceServers and sends companion header', async () => {
    let seenHeaders: Record<string, string> = {};
    const iceServers = [
      { urls: ['stun:stun.cloudflare.com:3478'] },
      {
        urls: ['turn:turn.cloudflare.com:3478?transport=udp'],
        username: 'u',
        credential: 'c',
      },
    ];

    const result = await resolveExtensionRtcConfig({
      fallback,
      fetchFn: (async (_input: RequestInfo | URL, init?: RequestInit) => {
        seenHeaders = (init?.headers ?? {}) as Record<string, string>;
        return new Response(JSON.stringify({ iceServers }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }) as typeof fetch,
    });

    expect(seenHeaders['X-Tilawah-Client']).toBe('companion');
    expect(result).toEqual({ iceServers });
  });

  test('falls back to STUN on error, non-JSON, empty list, or timeout', async () => {
    expect(
      await resolveExtensionRtcConfig({
        fallback,
        fetchFn: (async () => new Response('err', { status: 502 })) as typeof fetch,
      }),
    ).toEqual(fallback);

    expect(
      await resolveExtensionRtcConfig({
        fallback,
        fetchFn: (async () =>
          new Response('<html>', {
            status: 200,
            headers: { 'Content-Type': 'text/html' },
          })) as typeof fetch,
      }),
    ).toEqual(fallback);

    expect(
      await resolveExtensionRtcConfig({
        fallback,
        fetchFn: (async () =>
          new Response(JSON.stringify({ iceServers: [] }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          })) as typeof fetch,
      }),
    ).toEqual(fallback);

    expect(
      await resolveExtensionRtcConfig({
        fallback,
        timeoutMs: 10,
        fetchFn: ((_input: RequestInfo | URL, init?: RequestInit) =>
          new Promise<Response>((_res, rej) => {
            init?.signal?.addEventListener('abort', () => {
              rej(new DOMException('aborted', 'AbortError'));
            });
          })) as typeof fetch,
      }),
    ).toEqual(fallback);
  });
});

describe('BEP 19 fetch header sanitizer', () => {
  test('strips Cache-Control and user-agent only on Range requests', () => {
    const cleaned = sanitizeWebSeedFetchInit({
      headers: {
        range: 'bytes=0-524287',
        'Cache-Control': 'no-cache',
        'user-agent': 'WebTorrent/3.0',
      },
    });
    expect(cleaned?.headers).toEqual({ range: 'bytes=0-524287' });

    const nonRange = { headers: { 'Cache-Control': 'no-cache' } };
    expect(sanitizeWebSeedFetchInit(nonRange)).toBe(nonRange);
  });

  test('installWebSeedFetchSanitizer wraps target.fetch idempotently', async () => {
    const seen: (RequestInit | undefined)[] = [];
    const target = {
      fetch: (async (_input: RequestInfo | URL, init?: RequestInit) => {
        seen.push(init);
        return new Response('ok');
      }) as typeof fetch,
    };

    installWebSeedFetchSanitizer(target);
    const once = target.fetch;
    installWebSeedFetchSanitizer(target);
    expect(target.fetch).toBe(once);

    await target.fetch('https://storage.cms.itqan.dev/001.mp3', {
      headers: { Range: 'bytes=0-10', 'Cache-Control': 'no-store' },
    });
    expect(seen[0]?.headers).toEqual({ Range: 'bytes=0-10' });
  });
});

describe('toReciters v2 catalogue.json rows', () => {
  test('accepts rows with torrentUrl and infohash even without magnet', () => {
    const hash = 'b'.repeat(40);
    const [reciter] = toReciters([
      {
        id: 7,
        infohash: hash,
        torrentUrl: `/p2p-index/torrents/${hash}.torrent`,
        slug: 'badr-al-turki',
        name: 'Badr Al-Turki',
        nameAr: 'بدر التركي',
        riwaya: 'Hafs',
        fileCount: 114,
        sizeBytes: 500_000_000,
        surahs: null,
      },
    ]);

    expect(reciter?.infohash).toBe(hash);
    expect(reciter?.torrentUrl).toBe(`/p2p-index/torrents/${hash}.torrent`);
    expect(reciter?.nameAr).toBe('بدر التركي');
    expect(reciter?.complete).toBe(true);
  });

  test('every entry in apps/web/public/p2p-index/catalogue.json parses cleanly and has a BEP 19 .torrent', () => {
    const p2pDir = resolve(process.cwd(), '../web/public/p2p-index');
    const cataloguePath = resolve(p2pDir, 'catalogue.json');
    const body = JSON.parse(readFileSync(cataloguePath, 'utf8')) as { reciters: unknown[] };
    const reciters = toReciters(body.reciters);

    expect(reciters.length).toBeGreaterThan(0);
    expect(reciters.length).toBe(body.reciters.length);

    for (const reciter of reciters) {
      expect(reciter.infohash).toMatch(/^[0-9a-f]{40}$/);
      const torrentPath = resolve(p2pDir, 'torrents', `${reciter.infohash}.torrent`);
      expect(existsSync(torrentPath)).toBe(true);
      const raw = readFileSync(torrentPath, 'latin1');
      expect(raw.includes('8:url-list')).toBe(true);
      expect(raw.includes('wss://tracker.tilawah.cc')).toBe(true);
    }
  });
});
