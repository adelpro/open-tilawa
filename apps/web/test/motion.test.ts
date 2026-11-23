import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

/**
 * Motion is CSS the runtime cannot read back, so these are source contracts in
 * the same style as palettes.test.ts. They hold the two things a future edit can
 * silently break: the reduced-motion escape hatch, and the "one token, one curve"
 * rule that keeps new feedback from growing a seventh hard-coded bezier.
 */
const CSS = readFileSync(new URL('../src/app/globals.css', import.meta.url), 'utf8');

const source = (file: string) => readFileSync(new URL(file, import.meta.url), 'utf8');

function block(selector: string): string {
  const start = CSS.indexOf(`${selector} {`);
  assert.notEqual(start, -1, `no \`${selector}\` rule in globals.css`);
  const open = CSS.indexOf('{', start);
  const close = CSS.indexOf('}', open);
  return CSS.slice(open + 1, close);
}

const reduceBlocks = () =>
  [...CSS.matchAll(/@media \(prefers-reduced-motion: reduce\) \{[\s\S]*?\n\}/g)].map((m) => m[0]);

test('reduced motion keeps colour feedback instead of freezing every transition', () => {
  // The blanket `transition-duration: 0.001ms !important` made the deliberate
  // colour-only block on .press dead code: !important wins over a class rule.
  assert.doesNotMatch(CSS, /transition-duration:\s*0\.001ms\s*!important/);
  assert.match(
    reduceBlocks().find((b) => b.includes('.press')) ?? '',
    /background-color 120ms ease-out/,
  );

  // The allowlist is the safety net that the old duration blanket used to be:
  // Tailwind's transition-transform utilities still have to go still.
  const globalReduce = reduceBlocks().find((b) => b.includes('*::before')) ?? '';
  assert.match(globalReduce, /transition-property:\s*opacity, background-color/);
  assert.doesNotMatch(globalReduce, /transform/);
});

test('the shared motion tokens are declared and drive the new feedback rules', () => {
  const root = block(':root');
  assert.match(root, /--ease-out:\s*cubic-bezier\(/);
  assert.match(root, /--duration-ui:\s*\d+ms/);

  for (const selector of ['.fav-heart.is-active', '.copy-result', '.stream-source-icon']) {
    const rule = block(selector);
    assert.match(rule, /var\(--duration-ui\)/, `${selector} ignores the duration token`);
    assert.match(rule, /var\(--ease-out\)/, `${selector} ignores the easing token`);
  }
});

test('every new pop or fade opts out of movement under reduced motion', () => {
  const blocks = reduceBlocks();
  for (const selector of ['.fav-heart.is-active', '.copy-result', '.stream-source-icon']) {
    assert.ok(
      blocks.some((b) => b.includes(selector) && /animation:\s*none/.test(b)),
      `${selector} has no reduced-motion opt-out`,
    );
  }
});

test('the three surfaces carry the CSS hooks', () => {
  assert.match(source('../src/components/favorite-button.tsx'), /fav-heart/);
  assert.match(source('../src/components/copy-code.tsx'), /copy-result/);
  assert.match(source('../src/components/stream-source-icon.tsx'), /stream-source-icon/);
});

test('a changing stream source remounts the glyph so its fade can restart', () => {
  assert.match(source('../src/components/stream-source-icon.tsx'), /key=\{source\}/);
});
