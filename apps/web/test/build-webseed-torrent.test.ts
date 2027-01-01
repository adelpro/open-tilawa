import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { test } from 'node:test';

import {
  bencode,
  buildTorrentBuffer,
  DEFAULT_PIECE_LENGTH,
  parseFanarWebSeed,
  parseMp3QuranWebSeed,
} from '../scripts/build-webseed-torrent.mjs';

test('bencode encodes canonical strings, ints, lists, and sorted dicts', () => {
  assert.equal(bencode('spam').toString('utf8'), '4:spam');
  assert.equal(bencode(42).toString('utf8'), 'i42e');
  assert.equal(bencode(['a', 1]).toString('utf8'), 'l1:ai1ee');
  assert.equal(bencode({ b: 2, a: 1 }).toString('utf8'), 'd1:ai1e1:bi2ee');
  assert.equal(bencode(Buffer.from([0, 255])).subarray(0, 2).toString('utf8'), '2:');
});

test('buildTorrentBuffer emits a valid BEP 19 torrent with deterministic infohash', () => {
  const piece = crypto.createHash('sha1').update('audio-bytes').digest();
  const result = buildTorrentBuffer({
    name: '106',
    files: [{ name: '001-abcdef123456.mp3', length: 11 }],
    pieces: piece,
    pieceLength: DEFAULT_PIECE_LENGTH,
    webSeedUrl: 'https://storage.cms.itqan.dev/media/uploads/assets/11/recitations',
    trackers: ['wss://tracker.tilawah.cc'],
  });

  assert.match(result.infoHash, /^[0-9a-f]{40}$/);
  assert.equal(result.totalBytes, 11);
  assert.equal(result.webSeedUrl, 'https://storage.cms.itqan.dev/media/uploads/assets/11/recitations/');

  const text = result.buffer.toString('latin1');
  assert.ok(text.includes('8:url-listl'));
  assert.ok(text.includes('13:announce-listll'));
  assert.ok(text.includes('wss://tracker.tilawah.cc'));
  assert.ok(text.includes('https://storage.cms.itqan.dev/media/uploads/assets/11/recitations/'));

  const expectedInfoHash = crypto
    .createHash('sha1')
    .update(
      bencode({
        files: [{ length: 11, path: ['001-abcdef123456.mp3'] }],
        name: '106',
        'piece length': DEFAULT_PIECE_LENGTH,
        pieces: piece,
      }),
    )
    .digest('hex');
  assert.equal(result.infoHash, expectedInfoHash);
});

test('parseFanarWebSeed splits shared R2 prefix and rejects mismatched directories', () => {
  const parsed = parseFanarWebSeed([
    {
      surah_number: 2,
      audio_url: 'https://storage.cms.itqan.dev/media/uploads/assets/11/recitations/106/002-def.mp3',
      size_bytes: 200,
    },
    {
      surah_number: 1,
      audio_url: 'https://storage.cms.itqan.dev/media/uploads/assets/11/recitations/106/001-abc.mp3',
      size_bytes: 100,
    },
  ]);

  assert.equal(parsed.webSeedUrl, 'https://storage.cms.itqan.dev/media/uploads/assets/11/recitations/');
  assert.equal(parsed.folder, '106');
  assert.deepEqual(
    parsed.files.map((f) => f.name),
    ['001-abc.mp3', '002-def.mp3'],
  );

  assert.throws(() =>
    parseFanarWebSeed([
      {
        surah_number: 1,
        audio_url: 'https://storage.cms.itqan.dev/media/uploads/assets/11/recitations/106/001.mp3',
      },
      {
        surah_number: 2,
        audio_url: 'https://storage.cms.itqan.dev/media/uploads/assets/11/recitations/999/002.mp3',
      },
    ]),
  );
});

test('parseMp3QuranWebSeed maps v4 recitation code to BEP 19 layout', () => {
  const parsed = parseMp3QuranWebSeed('ibrahim-akhdar/r1', [114, 1]);
  assert.equal(parsed.webSeedUrl, 'https://cdn.mp3quran.net/audio/ibrahim-akhdar/');
  assert.equal(parsed.folder, 'r1');
  assert.deepEqual(
    parsed.files.map((f) => f.url),
    [
      'https://cdn.mp3quran.net/audio/ibrahim-akhdar/r1/001.mp3',
      'https://cdn.mp3quran.net/audio/ibrahim-akhdar/r1/114.mp3',
    ],
  );
});
