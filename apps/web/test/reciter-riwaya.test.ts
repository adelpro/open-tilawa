import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import { MESSAGES } from '../src/i18n/messages.ts';
import { riwayaLabel, riwayaOf } from '../src/utils/riwaya.ts';

const ar = MESSAGES.ar.reciterPage;
const en = MESSAGES.en.reciterPage;

/**
 * The page's whole problem was that two editions by one reciter were the same
 * document: same title, same description, same body. The reading is the only fact
 * that separates them, so it has to reach all three.
 */
test('two readings of one name produce two different sentences', () => {
  const warsh = ar.lede('صابر عبد الحكم', 'ورش');
  const douri = ar.lede('صابر عبد الحكم', 'الدوري');
  assert.notEqual(warsh, douri);
  assert.match(warsh, /برواية ورش\.$/);
  assert.match(douri, /برواية الدوري\.$/);
});

test('an unclassified release keeps the plain sentence, never "غير محدّد"', () => {
  const plain = ar.lede('صابر عبد الحكم', null);
  assert.equal(plain, 'استمع إلى سور القرآن كلها بصوت صابر عبد الحكم.');
  assert.doesNotMatch(plain, /برواية/);
  assert.doesNotMatch(plain, /غير محدّد/);
});

test('a partial release says how many and which reading', () => {
  assert.equal(
    ar.ledePartial('عبدالعزيز سحيم', 16, 'ورش'),
    'استمع إلى 16 سورة من القرآن بصوت عبدالعزيز سحيم برواية ورش.',
  );
  assert.doesNotMatch(ar.ledePartial('عبدالعزيز سحيم', 16, null), /برواية/);
});

test('the English page names the reading the same way the roster does', () => {
  assert.match(en.lede('Saber Abdulhakam', 'ورش'), /\(ورش\)\.$/);
  assert.doesNotMatch(en.lede('Saber Abdulhakam', null), /\(/);
  assert.match(en.ledePartial('Abdelaziz Sheim', 16, 'ورش'), /16 surahs .*\(ورش\)/);
});

test('an unknown reading is an absence, not a label', () => {
  assert.equal(riwayaOf('unknown'), null);
  assert.equal(riwayaOf(''), null);
  assert.equal(riwayaOf(undefined), null);
  assert.equal(riwayaOf('Warsh'), 'ورش');
  assert.equal(riwayaLabel('unknown'), 'غير محدّد');
});

/* ---------------------------------------------------------------- wiring ---- */

const PRERENDER = readFileSync(new URL('../scripts/prerender.mjs', import.meta.url), 'utf-8');

test('the prerender puts the reading in the title, the description and the body', () => {
  assert.match(
    PRERENDER,
    /title: reading \? `\$\{name\} - \$\{reading\} - Tilawah` : `\$\{name\} - Tilawah`/,
    'the title does not carry the reading',
  );
  assert.match(PRERENDER, /copy\.reciterPage\.lede\(name, reading\)/, 'the description ignores the reading');
  assert.match(
    PRERENDER,
    /copy\.reciterPage\.ledePartial\(name, carried\.length, reading\)/,
    'the partial description ignores the reading',
  );
  assert.match(PRERENDER, /`<p>\$\{escape\(reading\)\} · \$\{escape\(/, 'the body has no reading line');
});

test('the hydrated page agrees with the prerendered one', () => {
  const PAGE = readFileSync(new URL('../src/app/reciter-page.tsx', import.meta.url), 'utf-8');
  assert.match(PAGE, /document\.title = reading \? `\$\{name\} - \$\{reading\} - Tilawah`/);
  assert.match(PAGE, /copy\.ledePartial\(name, rows\.length, reading\) : copy\.lede\(name, reading\)/);
  assert.match(PAGE, /const reading = riwayaOf\(reciter\?\.riwaya\)/);
});
