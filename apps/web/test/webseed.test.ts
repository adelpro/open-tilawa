import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  choosePlaybackSource,
  installWebSeedFetchSanitizer,
  mediaBase,
  mediaFileUrl,
  mediaUrlForFile,
  resolveWebSeedBase,
  sanitizeWebSeedFetchInit,
  shouldAddWebSeed,
  shouldRetryDirect,
  webSeedFileUrl,
  webSeedUrlForFile,
} from '../src/utils/webseed.ts';
import { hasStreamingServer } from '../src/utils/webtorrent-client.ts';

test('the web seed waits for silence, not for an empty swarm', () => {
  const base = { ready: true, idle: false, stalledMs: 8000, alreadyAdded: false };
  assert.equal(shouldAddWebSeed(base), true);
  assert.equal(shouldAddWebSeed({ ...base, stalledMs: 7999 }), false);
  assert.equal(shouldAddWebSeed({ ...base, ready: false }), false);
  assert.equal(shouldAddWebSeed({ ...base, alreadyAdded: true }), false);
});

test('a connected peer that sends nothing does not hold the fallback back', () => {
  // The old predicate required `peers === 0`, and WebTorrent counts every wire,
  // so one idle or leeching peer kept the seed off for the whole session. Peer
  // count is not part of the decision any more: only delivered bytes are.
  assert.equal(
    shouldAddWebSeed({ ready: true, idle: false, stalledMs: 30_000, alreadyAdded: false }),
    true,
  );
});

test('a paused, buffered player is silence by design, not a stall', () => {
  assert.equal(
    shouldAddWebSeed({ ready: true, idle: true, stalledMs: 60_000, alreadyAdded: false }),
    false,
  );
});

test('media URLs match the torrent layout', () => {
  assert.equal(mediaBase('https://tilawa.quran.us.kg'), 'https://tilawa.quran.us.kg/media/');
  assert.equal(
    mediaBase('https://tilawa.quran.us.kg/'),
    'https://tilawa.quran.us.kg/media/',
  );
  assert.equal(
    mediaFileUrl('https://tilawa.quran.us.kg', 'Quran-MP3-Ghamdi', '002.mp3'),
    'https://tilawa.quran.us.kg/media/Quran-MP3-Ghamdi/002.mp3',
  );
  assert.equal(
    mediaFileUrl(
      'https://tilawa.quran.us.kg',
      'The Holy Quran MP3 recited by Mishary Rashid Al Afasy',
      '114.mp3',
    ),
    'https://tilawa.quran.us.kg/media/The%20Holy%20Quran%20MP3%20recited%20by%20Mishary%20Rashid%20Al%20Afasy/114.mp3',
  );
});

test('a named file resolves to the same torrent layout', () => {
  // The catalogue is not uniformly `001.mp3`: some reciters ship `ar_001_Name.mp3`,
  // so the direct fallback has to carry the file's real name, not a rebuilt one.
  assert.equal(
    mediaFileUrl('https://tilawah.cc', 'Quran-MP3-Ghamdi', 'ar_001_Al-Fatiha.mp3'),
    'https://tilawah.cc/media/Quran-MP3-Ghamdi/ar_001_Al-Fatiha.mp3',
  );
  assert.equal(
    mediaFileUrl('https://tilawah.cc/', 'Quran MP3', '002.mp3'),
    'https://tilawah.cc/media/Quran%20MP3/002.mp3',
  );
});

test('a torrent file resolves to its own name, or not at all', () => {
  assert.equal(
    mediaUrlForFile('https://tilawah.cc', 'Quran-MP3-Ghamdi', { name: 'ar_001_Al-Fatiha.mp3' }),
    'https://tilawah.cc/media/Quran-MP3-Ghamdi/ar_001_Al-Fatiha.mp3',
  );
  // A URL is never invented from half a path.
  assert.equal(mediaUrlForFile('https://tilawah.cc', undefined, { name: '001.mp3' }), undefined);
  assert.equal(mediaUrlForFile('https://tilawah.cc', 'Quran-MP3-Ghamdi', {}), undefined);
  assert.equal(mediaUrlForFile('https://tilawah.cc', 'Quran-MP3-Ghamdi', null), undefined);
});

test('only a source-level failure is retried against the direct file', () => {
  const base = { code: 4, alreadyTried: false };
  assert.equal(shouldRetryDirect(base), true);
  // A decode error means the bytes arrived and were unusable: the same bytes
  // from the web seed fail identically, so re-pointing the element only stalls.
  assert.equal(shouldRetryDirect({ ...base, code: 3 }), false);
  assert.equal(shouldRetryDirect({ ...base, code: 2 }), false);
  assert.equal(shouldRetryDirect({ ...base, code: 1 }), false);
  assert.equal(shouldRetryDirect({ ...base, code: undefined }), false);
  // One retry per surah: a second failure is the real error.
  assert.equal(shouldRetryDirect({ ...base, alreadyTried: true }), false);
});

test('the direct file is the source when the streaming server is missing', () => {
  const streamURL = 'https://tilawah.cc/webtorrent/hash/Folder/002.mp3';
  const directURL = 'https://tilawah.cc/media/Folder/002.mp3';

  // Normal browser: the service worker owns the stream.
  assert.deepEqual(
    choosePlaybackSource({ streaming: true, streamURL, directURL }),
    { url: streamURL, direct: false },
  );
  // In-app browser with no service worker: never leave the element empty. The
  // node's own file is the same audio, over plain HTTP.
  assert.deepEqual(
    choosePlaybackSource({ streaming: false, streamURL, directURL }),
    { url: directURL, direct: true },
  );
  // A stream URL that exists while the server does not is not usable.
  assert.deepEqual(
    choosePlaybackSource({ streaming: false, streamURL }),
    null,
  );
  assert.deepEqual(
    choosePlaybackSource({ streaming: true, directURL }),
    { url: directURL, direct: true },
  );
  assert.equal(choosePlaybackSource({ streaming: true }), null);
});

test('external BEP 19 web seed base and custom grace period work alongside legacy /media/', () => {
  assert.equal(resolveWebSeedBase(undefined, 'https://tilawah.cc'), 'https://tilawah.cc/media/');
  assert.equal(
    resolveWebSeedBase('https://storage.cms.itqan.dev/media/uploads/assets/11/recitations', 'https://tilawah.cc'),
    'https://storage.cms.itqan.dev/media/uploads/assets/11/recitations/',
  );
  assert.equal(
    webSeedFileUrl('https://cdn.mp3quran.net/audio/ibrahim-akhdar', 'r1', '001.mp3'),
    'https://cdn.mp3quran.net/audio/ibrahim-akhdar/r1/001.mp3',
  );
  assert.equal(
    webSeedUrlForFile('https://cdn.mp3quran.net/audio/ibrahim-akhdar/', 'r1', { name: '002.mp3' }),
    'https://cdn.mp3quran.net/audio/ibrahim-akhdar/r1/002.mp3',
  );
  assert.equal(webSeedUrlForFile('https://cdn.mp3quran.net/audio/ibrahim-akhdar/', undefined, { name: '002.mp3' }), undefined);
  assert.equal(
    shouldAddWebSeed({ ready: true, idle: false, stalledMs: 2_500, alreadyAdded: false, graceMs: 2_500 }),
    true,
  );
  assert.equal(
    shouldAddWebSeed({ ready: true, idle: false, stalledMs: 2_499, alreadyAdded: false, graceMs: 2_500 }),
    false,
  );
});

test('sanitizeWebSeedFetchInit strips Cache-Control and user-agent only on range requests with blocked headers', () => {
  const objInit: RequestInit = {
    cache: 'no-store',
    method: 'GET',
    headers: {
      'Cache-Control': 'no-store',
      'user-agent': 'WebTorrent/3.0.21 (https://webtorrent.io)',
      range: 'bytes=0-16383',
    },
  };
  assert.deepEqual(sanitizeWebSeedFetchInit(objInit), {
    cache: 'no-store',
    method: 'GET',
    headers: { range: 'bytes=0-16383' },
  });

  const headersInit: RequestInit = {
    cache: 'no-store',
    headers: new Headers([
      ['cache-control', 'no-store'],
      ['User-Agent', 'WebTorrent/3.0.21'],
      ['Range', 'bytes=100-200'],
      ['X-Test', 'keep'],
    ]),
  };
  assert.deepEqual(sanitizeWebSeedFetchInit(headersInit), {
    cache: 'no-store',
    headers: { range: 'bytes=100-200', 'x-test': 'keep' },
  });

  const tupleInit: RequestInit = {
    headers: [
      ['Cache-Control', 'no-store'],
      ['USER-AGENT', 'WebTorrent/3.0.21'],
      ['range', 'bytes=0-1'],
    ],
  };
  assert.deepEqual(sanitizeWebSeedFetchInit(tupleInit), {
    headers: { range: 'bytes=0-1' },
  });

  // Untouched by reference for normal app calls or clean range requests.
  const normalApi: RequestInit = {
    headers: {
      'Cache-Control': 'no-cache',
      Authorization: 'Bearer token',
    },
  };
  assert.strictEqual(sanitizeWebSeedFetchInit(normalApi), normalApi);

  const cleanRange: RequestInit = { headers: { range: 'bytes=0-10' } };
  assert.strictEqual(sanitizeWebSeedFetchInit(cleanRange), cleanRange);

  const noHeaders: RequestInit = { cache: 'no-store' };
  assert.strictEqual(sanitizeWebSeedFetchInit(noHeaders), noHeaders);
  assert.equal(sanitizeWebSeedFetchInit(undefined), undefined);
});

test('installWebSeedFetchSanitizer wraps fetch once, preserves receiver, and strips WebConn headers', async () => {
  const seen: { receiver: unknown; init: RequestInit | undefined }[] = [];
  const fakeTarget: { fetch?: typeof fetch } = {};
  const originalFetch = async function (
    this: unknown,
    _input: RequestInfo | URL,
    init?: RequestInit,
  ) {
    seen.push({ receiver: this, init });
    return new Response('ok');
  };
  fakeTarget.fetch = originalFetch as typeof fetch;

  installWebSeedFetchSanitizer(fakeTarget);
  const wrappedOnce = fakeTarget.fetch;
  installWebSeedFetchSanitizer(fakeTarget);
  assert.strictEqual(fakeTarget.fetch, wrappedOnce);

  await fakeTarget.fetch?.('https://storage.cms.itqan.dev/media/001.mp3', {
    cache: 'no-store',
    headers: {
      'Cache-Control': 'no-store',
      'user-agent': 'WebTorrent/3.0.21',
      range: 'bytes=0-511',
    },
  });

  assert.equal(seen.length, 1);
  assert.strictEqual(seen[0].receiver, fakeTarget);
  assert.deepEqual(seen[0].init, {
    cache: 'no-store',
    headers: { range: 'bytes=0-511' },
  });
});

test('hasStreamingServer requires both _server and an active service worker controller', () => {
  const withServer = { _server: {} } as never;
  const withoutServer = {} as never;

  assert.equal(hasStreamingServer(withServer, { serviceWorker: { controller: {} } }), true);
  assert.equal(hasStreamingServer(withServer, { serviceWorker: { controller: null } }), false);
  assert.equal(hasStreamingServer(withServer, { serviceWorker: undefined }), false);
  assert.equal(hasStreamingServer(withServer, undefined), false);
  assert.equal(hasStreamingServer(withoutServer, { serviceWorker: { controller: {} } }), false);
});
