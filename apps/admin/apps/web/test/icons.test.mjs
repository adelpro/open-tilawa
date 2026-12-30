import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

/**
 * The icon contract, as a test rather than a convention:
 * - Phosphor is imported in exactly one module (`components/icons.tsx`).
 * - Raw `<svg>` appears only for the two official provider brand marks
 *   (`GoogleMark`, `GitHubMark`) and the sparkline chart (`TrendBars.tsx`).
 * - Every glyph in `GLYPHS` is actually referenced somewhere in `src/`.
 * - No UI literal draws raw Unicode icon characters outside comments.
 */
const SRC = join(new URL('..', import.meta.url).pathname, 'src');

function walk(dir) {
  return readdirSync(dir).flatMap((entry) => {
    const path = join(dir, entry);
    return statSync(path).isDirectory() ? walk(path) : [path];
  });
}

const sources = walk(SRC).filter((path) => /\.tsx?$/.test(path));
const read = (path) => readFileSync(path, 'utf8');
const stripComments = (source) =>
  source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');

describe('icon contract', () => {
  it('imports @phosphor-icons/react only in components/icons.tsx', () => {
    const offenders = sources.filter(
      (path) =>
        read(path).includes("from '@phosphor-icons/react'") &&
        !path.endsWith('/components/icons.tsx'),
    );
    assert.deepEqual(offenders, [], `direct Phosphor imports: ${offenders.join(', ')}`);
  });

  it('keeps raw <svg> strictly to provider brand marks and TrendBars', () => {
    const offenders = [];
    for (const path of sources) {
      const count = (stripComments(read(path)).match(/<svg\b/g) ?? []).length;
      if (count === 0) continue;
      if (path.endsWith('/components/icons.tsx')) {
        assert.ok(count <= 2, `expected at most 2 brand mark <svg> tags in icons.tsx, got ${count}`);
      } else if (path.endsWith('/components/TrendBars.tsx')) {
        assert.ok(count <= 1, `expected at most 1 sparkline <svg> in TrendBars.tsx, got ${count}`);
      } else {
        offenders.push(`${path} (${count})`);
      }
    }
    assert.deepEqual(offenders, [], `unexpected inline <svg>: ${offenders.join(', ')}`);
  });

  it('uses every glyph declared in GLYPHS', () => {
    const iconsSource = read(join(SRC, 'components/icons.tsx'));
    const glyphsBlock = iconsSource.match(/const GLYPHS:[\s\S]*?=\s*\{([\s\S]*?)\};/)?.[1] ?? '';
    const keys = [...glyphsBlock.matchAll(/^\s*(?:'([^']+)'|([a-zA-Z0-9]+))\s*:/gm)].map(
      (match) => match[1] ?? match[2],
    );
    assert.ok(keys.length > 0, 'no GLYPHS entries parsed');

    const others = sources
      .filter((path) => !path.endsWith('/components/icons.tsx'))
      .map((path) => stripComments(read(path)))
      .join('\n');

    const unused = keys.filter((key) => {
      const quoted = new RegExp(`['"]${key}['"]`);
      return !quoted.test(others);
    });
    assert.deepEqual(unused, [], `unused GLYPHS entries: ${unused.join(', ')}`);
  });

  it('uses no raw Unicode icon characters in JSX literals', () => {
    const forbidden = /[←→↑↓✓✕▾▸]/;
    const offenders = [];
    for (const path of sources) {
      if (path.includes('/lib/i18n/')) continue;
      const lines = stripComments(read(path)).split('\n');
      lines.forEach((line, index) => {
        if (forbidden.test(line)) {
          offenders.push(`${path.slice(SRC.length)}:${index + 1}: ${line.trim()}`);
        }
      });
    }
    assert.deepEqual(offenders, [], `raw icon glyphs: ${offenders.join(' | ')}`);
  });
});
