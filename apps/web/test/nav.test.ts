import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import { staticNav } from '../scripts/nav.mjs';
import { MESSAGES } from '../src/i18n/messages.ts';

const ITEMS = [
  { href: 'https://tilawah.cc/', text: 'الاستماع', current: true },
  { href: 'https://tilawah.cc/reciters', text: 'القرّاء' },
  { href: 'https://tilawah.cc/about', text: 'عن تلاوة' },
];

const NAV = staticNav({ label: 'تلاوة', items: ITEMS });

/**
 * The prerendered document is what a crawler that does not run JavaScript sees. Before
 * this the home was an `<h1>` and a sentence: no path to the roster, the About page or
 * the seed guide, so the strongest page was a dead end for an agent.
 */
test('every destination is a plain absolute link, in header order', () => {
  const hrefs = [...NAV.matchAll(/<a href="([^"]+)"/g)].map(([, href]) => href);
  assert.deepEqual(hrefs, ITEMS.map((item) => item.href));
});

test('the page being read is the one marked current', () => {
  const marked = [...NAV.matchAll(/<a href="([^"]+)" aria-current="page"/g)].map(([, href]) => href);
  assert.deepEqual(marked, ['https://tilawah.cc/']);
});

test('the nav has an accessible name and carries the site labels', () => {
  assert.match(NAV, /<header><nav aria-label="تلاوة">/);
  for (const item of ITEMS) assert.ok(NAV.includes(`>${item.text}</a>`), `${item.text} is missing`);
});

test('a label cannot break out of its attribute', () => {
  const hostile = staticNav({
    label: '"><script>alert(1)</script>',
    items: [{ href: 'https://tilawah.cc/?a="b', text: '<b>x</b>' }],
  });
  assert.doesNotMatch(hostile, /<script>/);
  assert.match(hostile, /&lt;b&gt;x&lt;\/b&gt;/);
});

/* ---------------------------------------------------------------- wiring ---- */

const PRERENDER = readFileSync(new URL('../scripts/prerender.mjs', import.meta.url), 'utf-8');

test('the header is written into every prerendered page', () => {
  assert.match(PRERENDER, /<div id="root">\$\{nav\}\$\{body \?\? ''\}<\/div>/);
  assert.match(PRERENDER, /import \{ staticNav \} from '\.\/nav\.mjs'/);
});

/**
 * The four destinations the audit named. They are read from the router, so an English
 * page links the English tree and a page cannot link a slug the table does not own.
 */
test('the nav reads its hrefs from the router and its labels from the message tree', () => {
  for (const path of ['/', '/reciters', '/about', '/privacy', '/seed']) {
    assert.match(
      PRERENDER,
      new RegExp(`href: urlFor\\('${path === '/' ? '/' : path}', locale\\)`),
      `${path} is not in the prerendered nav`,
    );
  }
  for (const route of ['listen', 'reciters', 'about', 'privacy', 'seed']) {
    assert.ok(
      MESSAGES.ar.routes[route] && MESSAGES.en.routes[route],
      `routes.${route} has no label in both locales`,
    );
  }
});
