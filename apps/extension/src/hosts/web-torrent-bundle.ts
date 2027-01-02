/**
 * Loading WebTorrent, the way the site already does it.
 *
 * The file in `public/` is an **ES module** (`export { … as default }`), not a
 * UMD global, and Vite cannot bundle the npm package for a browser: it resolves
 * the Node entry, where `FSChunkStore extends fs` — an undefined class, and the
 * engine dies with "Class extends value undefined is not a constructor".
 *
 * Also installs the BEP 19 HTTP Range CORS preflight sanitizer before the
 * bundle evaluates so Fanar R2 / S3 WebSeeds accept range requests cleanly.
 */

import { installWebSeedFetchSanitizer } from '@/lib/webseed-sanitizer';

let loading: Promise<void> | null = null;

export function ensureWebTorrent(): Promise<void> {
  installWebSeedFetchSanitizer();
  if (globalThis.WebTorrent) return Promise.resolve();
  if (loading) return loading;

  loading = (async () => {
    // A literal, not a variable: AMO's validator reads `import(variable)` as an
    // unsafe dynamic import, and a literal absolute path resolves to the
    // extension root in every context that runs this (offscreen document,
    // Firefox background page). `@vite-ignore` stops the bundler resolving it.
    // @ts-expect-error the specifier only exists at runtime, inside the package.
    const mod = (await import(/* @vite-ignore */ '/webtorrent.min.js')) as { default?: unknown } | undefined;
    const ctor = mod?.default ?? mod;
    if (typeof ctor !== 'function') throw new Error('the WebTorrent bundle did not export a constructor');
    globalThis.WebTorrent = ctor as NonNullable<typeof globalThis.WebTorrent>;
  })().finally(() => {
    loading = null;
  });

  return loading;
}
