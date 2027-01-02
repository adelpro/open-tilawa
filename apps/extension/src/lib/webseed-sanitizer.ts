/**
 * Strip Node-only headers (`Cache-Control`, `user-agent`) that WebTorrent's
 * `WebConn` attaches to BEP 19 HTTP Range requests so R2/S3 CDNs pass CORS
 * preflight without modifying the vendored `public/webtorrent.min.js` bundle.
 */

export function sanitizeWebSeedFetchInit(init?: RequestInit): RequestInit | undefined {
  if (!init?.headers) return init;

  const entries: [string, string][] =
    init.headers instanceof Headers
      ? Array.from(init.headers.entries())
      : Array.isArray(init.headers)
        ? init.headers.map(([k, v]) => [k, v])
        : Object.entries(init.headers);

  let hasRange = false;
  let hasBlockedHeader = false;
  for (const [key] of entries) {
    const lower = key.toLowerCase();
    if (lower === 'range') hasRange = true;
    else if (lower === 'cache-control' || lower === 'user-agent') hasBlockedHeader = true;
  }

  if (!hasRange || !hasBlockedHeader) return init;

  const cleaned: Record<string, string> = {};
  for (const [key, value] of entries) {
    const lower = key.toLowerCase();
    if (lower === 'cache-control' || lower === 'user-agent') continue;
    cleaned[key] = value;
  }

  return { ...init, headers: cleaned };
}

export function installWebSeedFetchSanitizer(
  target: { fetch?: typeof fetch } = globalThis,
): void {
  if (typeof target.fetch !== 'function') return;
  const current = target.fetch as typeof fetch & { __tilawahWebSeedSanitized?: boolean };
  if (current.__tilawahWebSeedSanitized) return;

  const originalFetch = target.fetch;
  const wrapped = ((input: RequestInfo | URL, init?: RequestInit) =>
    originalFetch.call(target, input, sanitizeWebSeedFetchInit(init))) as typeof fetch & {
    __tilawahWebSeedSanitized?: boolean;
  };
  wrapped.__tilawahWebSeedSanitized = true;
  target.fetch = wrapped;
}
