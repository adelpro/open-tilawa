import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import worker, { handleTurnCredentials } from '../worker/index.ts';
import { isValidIceServer, resolveRtcConfig, rtcConfig } from '../src/constants/rtc-config.ts';

const MOCK_ENV = {
  ASSETS: {
    fetch: async () => new Response('asset', { status: 200 }),
  },
};

const SAMPLE_ICE_SERVERS = [
  { urls: ['stun:stun.cloudflare.com:3478'] },
  {
    urls: ['turn:turn.cloudflare.com:3478?transport=udp', 'turns:turn.cloudflare.com:443?transport=tcp'],
    username: 'ephemeral-user',
    credential: 'ephemeral-secret',
  },
];

test('handleTurnCredentials returns empty iceServers when unconfigured', async () => {
  const url = new URL('https://next.tilawah.cc/api/turn-credentials');
  const req = new Request(url, { method: 'GET' });
  const res = await handleTurnCredentials(req, url, MOCK_ENV);

  assert.equal(res.status, 200);
  assert.equal(res.headers.get('cache-control'), 'no-store');
  assert.equal(res.headers.get('access-control-allow-origin'), null);
  assert.deepEqual(await res.json(), { iceServers: [] });
});

test('default worker fetch routes /api/turn-credentials', async () => {
  const req = new Request('https://next.tilawah.cc/api/turn-credentials', { method: 'GET' });
  const res = await worker.fetch(req, MOCK_ENV);

  assert.equal(res.status, 200);
  assert.equal(res.headers.get('cache-control'), 'no-store');
  assert.deepEqual(await res.json(), { iceServers: [] });
});

test('handleTurnCredentials rejects cross-origin and cross-site requests', async () => {
  const url = new URL('https://next.tilawah.cc/api/turn-credentials');

  const badOrigin = new Request(url, {
    method: 'GET',
    headers: { Origin: 'https://evil.example' },
  });
  const res1 = await handleTurnCredentials(badOrigin, url, {
    ...MOCK_ENV,
    TURN_KEY_ID: 'k',
    TURN_KEY_API_TOKEN: 't',
  });
  assert.equal(res1.status, 403);
  assert.equal(res1.headers.get('cache-control'), 'no-store');
  assert.equal(res1.headers.get('access-control-allow-origin'), null);

  const badSite = new Request(url, {
    method: 'GET',
    headers: { 'Sec-Fetch-Site': 'cross-site' },
  });
  const res2 = await handleTurnCredentials(badSite, url, {
    ...MOCK_ENV,
    TURN_KEY_ID: 'k',
    TURN_KEY_API_TOKEN: 't',
  });
  assert.equal(res2.status, 403);
  assert.equal(res2.headers.get('cache-control'), 'no-store');
});

test('handleTurnCredentials rejects non-GET requests', async () => {
  const url = new URL('https://next.tilawah.cc/api/turn-credentials');
  const req = new Request(url, { method: 'POST' });
  const res = await handleTurnCredentials(req, url, MOCK_ENV);

  assert.equal(res.status, 405);
  assert.equal(res.headers.get('allow'), 'GET');
  assert.equal(res.headers.get('cache-control'), 'no-store');
});

test('handleTurnCredentials calls Cloudflare Realtime TURN API and returns no-store JSON', async () => {
  let capturedUrl = '';
  let capturedInit: RequestInit | undefined;

  const mockFetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    capturedUrl = String(input);
    capturedInit = init;
    return new Response(JSON.stringify({ iceServers: SAMPLE_ICE_SERVERS }), {
      status: 201,
      headers: { 'Content-Type': 'application/json' },
    });
  }) as typeof fetch;

  const url = new URL('https://next.tilawah.cc/api/turn-credentials');
  const req = new Request(url, {
    method: 'GET',
    headers: { Origin: 'https://next.tilawah.cc', 'Sec-Fetch-Site': 'same-origin' },
  });

  const res = await handleTurnCredentials(
    req,
    url,
    {
      ...MOCK_ENV,
      TURN_KEY_ID: 'test-key',
      TURN_KEY_API_TOKEN: 'test-token',
    },
    mockFetch,
  );

  assert.equal(
    capturedUrl,
    'https://rtc.live.cloudflare.com/v1/turn/keys/test-key/credentials/generate-ice-servers',
  );
  assert.equal(capturedInit?.method, 'POST');
  assert.equal(
    (capturedInit?.headers as Record<string, string>)?.Authorization,
    'Bearer test-token',
  );
  assert.deepEqual(JSON.parse(String(capturedInit?.body)), { ttl: 3600 });

  assert.equal(res.status, 200);
  assert.equal(res.headers.get('cache-control'), 'no-store');
  assert.equal(res.headers.get('access-control-allow-origin'), null);
  assert.deepEqual(await res.json(), { iceServers: SAMPLE_ICE_SERVERS });
});

test('handleTurnCredentials clamps TURN_CREDENTIAL_TTL between 60 and 86400', async () => {
  const seenTtls: number[] = [];
  const mockFetch = (async (_input: RequestInfo | URL, init?: RequestInit) => {
    seenTtls.push(JSON.parse(String(init?.body)).ttl);
    return new Response(JSON.stringify({ iceServers: [] }), {
      status: 201,
      headers: { 'Content-Type': 'application/json' },
    });
  }) as typeof fetch;

  const url = new URL('https://next.tilawah.cc/api/turn-credentials');
  for (const raw of ['30', '999999', '7200']) {
    const req = new Request(url, { method: 'GET' });
    const res = await handleTurnCredentials(
      req,
      url,
      {
        ...MOCK_ENV,
        TURN_KEY_ID: 'k',
        TURN_KEY_API_TOKEN: 't',
        TURN_CREDENTIAL_TTL: raw,
      },
      mockFetch,
    );
    assert.equal(res.status, 200);
  }

  assert.deepEqual(seenTtls, [60, 86400, 7200]);
});

test('handleTurnCredentials returns 502 on upstream failure or rejection', async () => {
  const url = new URL('https://next.tilawah.cc/api/turn-credentials');
  const env = { ...MOCK_ENV, TURN_KEY_ID: 'k', TURN_KEY_API_TOKEN: 't' };

  const res500 = await handleTurnCredentials(
    new Request(url, { method: 'GET' }),
    url,
    env,
    (async () => new Response('boom', { status: 500 })) as typeof fetch,
  );
  assert.equal(res500.status, 502);
  assert.equal(res500.headers.get('cache-control'), 'no-store');

  const resThrow = await handleTurnCredentials(
    new Request(url, { method: 'GET' }),
    url,
    env,
    (async () => {
      throw new Error('network down');
    }) as typeof fetch,
  );
  assert.equal(resThrow.status, 502);
  assert.equal(resThrow.headers.get('cache-control'), 'no-store');
});

test('isValidIceServer validates string and array urls entries', () => {
  assert.equal(isValidIceServer({ urls: 'stun:stun.cloudflare.com:3478' }), true);
  assert.equal(isValidIceServer({ urls: ['turn:a:3478', 'turns:a:443'] }), true);
  assert.equal(isValidIceServer({ urls: '' }), false);
  assert.equal(isValidIceServer({ urls: [] }), false);
  assert.equal(isValidIceServer({ urls: ['ok', ''] }), false);
  assert.equal(isValidIceServer(null), false);
});

test('resolveRtcConfig uses fetched iceServers and falls back cleanly on errors', async () => {
  const fallback: RTCConfiguration = {
    iceServers: [{ urls: 'stun:fallback.example:3478' }],
  };

  const okConfig = await resolveRtcConfig({
    fallback,
    fetchFn: (async () =>
      new Response(JSON.stringify({ iceServers: SAMPLE_ICE_SERVERS }), {
        status: 200,
        headers: { 'Content-Type': 'application/json; charset=utf-8' },
      })) as typeof fetch,
  });
  assert.deepEqual(okConfig, { iceServers: SAMPLE_ICE_SERVERS });

  const emptyConfig = await resolveRtcConfig({
    fallback,
    fetchFn: (async () =>
      new Response(JSON.stringify({ iceServers: [] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })) as typeof fetch,
  });
  assert.deepEqual(emptyConfig, fallback);

  const htmlConfig = await resolveRtcConfig({
    fallback,
    fetchFn: (async () =>
      new Response('<!doctype html>', {
        status: 200,
        headers: { 'Content-Type': 'text/html' },
      })) as typeof fetch,
  });
  assert.deepEqual(htmlConfig, fallback);

  const badStatusConfig = await resolveRtcConfig({
    fallback,
    fetchFn: (async () =>
      new Response(JSON.stringify({ error: 'turn_upstream_failed' }), {
        status: 502,
        headers: { 'Content-Type': 'application/json' },
      })) as typeof fetch,
  });
  assert.deepEqual(badStatusConfig, fallback);

  const thrownConfig = await resolveRtcConfig({
    fallback,
    fetchFn: (async () => {
      throw new Error('offline');
    }) as typeof fetch,
  });
  assert.deepEqual(thrownConfig, fallback);

  const abortedConfig = await resolveRtcConfig({
    fallback,
    timeoutMs: 15,
    fetchFn: ((_input: RequestInfo | URL, init?: RequestInit) =>
      new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => {
          reject(new DOMException('aborted', 'AbortError'));
        });
      })) as typeof fetch,
  });
  assert.deepEqual(abortedConfig, fallback);
});

test('service worker excludes /api/ from runtime StaleWhileRevalidate cache', () => {
  const swSource = readFileSync(new URL('../src/sw.js', import.meta.url), 'utf8');
  assert.equal(swSource.includes("!url.pathname.startsWith('/api/')"), true);
});

test('handleTurnCredentials allowlists Tilawah Companion extension origins', async () => {
  const url = new URL('https://tilawah.cc/api/turn-credentials');
  const env = { ...MOCK_ENV, TURN_KEY_ID: 'k', TURN_KEY_API_TOKEN: 't' };
  const mockFetch = (async () =>
    new Response(JSON.stringify({ iceServers: SAMPLE_ICE_SERVERS }), {
      status: 201,
      headers: { 'Content-Type': 'application/json' },
    })) as typeof fetch;

  const chromeOrigin = 'chrome-extension://jfbadgomkkhmemefgckcadjfoldojekk';
  const chromeRes = await handleTurnCredentials(
    new Request(url, {
      method: 'GET',
      headers: { Origin: chromeOrigin, 'Sec-Fetch-Site': 'cross-site' },
    }),
    url,
    env,
    mockFetch,
  );
  assert.equal(chromeRes.status, 200);
  assert.equal(chromeRes.headers.get('access-control-allow-origin'), chromeOrigin);
  assert.equal(chromeRes.headers.get('vary'), 'Origin');
  assert.equal(chromeRes.headers.get('cache-control'), 'no-store');

  const mozOrigin = 'moz-extension://12345678-1234-1234-1234-1234567890ab';
  const mozOk = await handleTurnCredentials(
    new Request(url, {
      method: 'GET',
      headers: {
        Origin: mozOrigin,
        'Sec-Fetch-Site': 'cross-site',
        'X-Tilawah-Client': 'companion',
      },
    }),
    url,
    env,
    mockFetch,
  );
  assert.equal(mozOk.status, 200);
  assert.equal(mozOk.headers.get('access-control-allow-origin'), mozOrigin);
  assert.equal(mozOk.headers.get('vary'), 'Origin');

  const mozNoHeader = await handleTurnCredentials(
    new Request(url, {
      method: 'GET',
      headers: { Origin: mozOrigin, 'Sec-Fetch-Site': 'cross-site' },
    }),
    url,
    env,
    mockFetch,
  );
  assert.equal(mozNoHeader.status, 403);

  const unknownExt = await handleTurnCredentials(
    new Request(url, {
      method: 'GET',
      headers: { Origin: 'chrome-extension://aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa' },
    }),
    url,
    env,
    mockFetch,
  );
  assert.equal(unknownExt.status, 403);
});

test('static rtcConfig fallback is STUN-only with no self-hosted TURN URL', () => {
  const urls = (rtcConfig.iceServers ?? []).flatMap((s) =>
    Array.isArray(s.urls) ? s.urls : [s.urls],
  );
  assert.ok(urls.length > 0);
  assert.ok(urls.every((u) => u.startsWith('stun:')));
  assert.ok(!urls.some((u) => u.includes('turn.tilawah.cc')));
});
