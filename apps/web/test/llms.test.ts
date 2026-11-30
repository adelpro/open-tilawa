import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import { renderLlms } from '../scripts/llms.mjs';
import { MESSAGES } from '../src/i18n/messages.ts';

const SITE = 'https://tilawah.cc';
const TOTAL = 114;

/** Two releases: the common full book, and the partial one the roster actually carries. */
const RELEASES = [
  { slug: 'saber-abdulhakam-warsh', name: 'صابر عبد الحكم', riwaya: 'Warsh', surahs: 114 },
  { slug: 'abdelaziz-sheim', name: 'عبدالعزيز سحيم', riwaya: 'Warsh', surahs: 16 },
];

const render = (releases = RELEASES) =>
  renderLlms({ site: SITE, releases, total: TOTAL, copy: MESSAGES });

/**
 * The file exists for one reader: an engine that will not run the app. It has to be
 * parseable as a map (heading, summary, one line per reciter) and it has to carry the
 * fact the HTML never had — the reading beside the name.
 */
test('opens with the site name and a blockquote summary', () => {
  const text = render();
  assert.match(text, /^# Tilawah \(تلاوة\)\n\n> /, 'no title or summary');
});

test('every reciter is one line with name, reading, count and canonical URL', () => {
  const text = render();
  const rows = text.split('\n').filter((line) => line.includes('/reciters/'));

  assert.equal(rows.length, RELEASES.length, 'a reciter row is missing, or a page list leaked in');
  for (const release of RELEASES) {
    const row = rows.find((line) => line.includes(`/reciters/${release.slug}`));
    assert.ok(row, `no row for ${release.slug}`);
    assert.match(row, /— ورش/, 'the reading is not beside the name');
    assert.ok(row.includes(String(release.surahs)), 'the surah count is missing');
  }
});

test('a partial release says it is partial and never claims the whole book', () => {
  const text = render();
  const row = text.split('\n').find((line) => line.includes('abdelaziz-sheim'));
  assert.match(row, /16 surahs — a partial release/);
  assert.doesNotMatch(row, /114 surahs/);
});

/**
 * The roster anchors already carry `name — riwaya`; if this file prints something else,
 * an agent learns a second spelling of the same catalogue.
 */
test('the reading is the same label the roster anchor uses', () => {
  const text = render();
  assert.match(text, /\[صابر عبد الحكم — ورش\]/);
});

test('every URL is absolute https on the canonical site', () => {
  const text = render();
  for (const [, url] of text.matchAll(/\]\(([^)]+)\)/g)) {
    assert.ok(url.startsWith(`${SITE}/`), `${url} is not an absolute canonical URL`);
  }
  assert.doesNotMatch(text, /http:\/\//);
});

test('the source and rights facts are carried, not summarised away', () => {
  const text = render();
  assert.match(text, /itqan\.dev/);
  assert.match(text, /mp3quran\.net/);
  assert.match(text, /SIL Open Font License 1\.1/);
  assert.match(text, /github\.com\/adelpro\/open-tilawa/);
});

/* ---------------------------------------------------------------- wiring ---- */

const PRERENDER = readFileSync(new URL('../scripts/prerender.mjs', import.meta.url), 'utf-8');
const NGINX = readFileSync(new URL('../nginx.conf', import.meta.url), 'utf-8');

test('the build writes llms.txt from the catalogue, not from a hand-kept list', () => {
  assert.match(PRERENDER, /writeFileSync\(\s*join\(DIST, 'llms\.txt'\)/);
  assert.match(PRERENDER, /releases: catalogue/, 'the roster is not the catalogue');
  assert.match(PRERENDER, /surahsForRelease\(release\.surahs\)\.length/, 'the count ignores a partial release');
});

test('nginx serves it as UTF-8 plain text with a short edge TTL', () => {
  const block = /location = \/llms\.txt \{([\s\S]*?)\n  \}/.exec(NGINX)?.[1] ?? '';
  assert.ok(block, 'no /llms.txt location');
  assert.match(block, /default_type text\/plain/);
  assert.match(block, /charset utf-8/);
  assert.match(block, /s-maxage=300/);
});
