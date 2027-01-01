/**
 * The fallback is a web seed, not a second player.
 *
 * The audio element keeps pointing at the service-worker stream; when the swarm
 * gives us nothing, the torrent is given an HTTP source of its own — our node,
 * same origin, no CORS, and the pieces it delivers are verified, stored and
 * shared with peers like any other.
 */

/** Long enough for a healthy swarm to answer, short enough not to feel broken. */
export const WEBSEED_GRACE_MS = 8_000;

export type WebSeedDecision = {
  ready: boolean;
  /** WebTorrent's `idle`: nothing is selected, so the player is not waiting. */
  idle: boolean;
  /** Time since the last verified byte arrived. */
  stalledMs: number;
  alreadyAdded: boolean;
  /** Override grace period for external BEP 19 web seeds (default `WEBSEED_GRACE_MS`). */
  graceMs?: number;
};

/**
 * Silence, not absence.
 *
 * This used to require `peers === 0`, and WebTorrent counts every wire — a peer
 * that is connected but delivering nothing therefore held the fallback off for
 * the whole session, which is the stall this exists to prevent. `progress` went
 * too: it is `downloaded / length` over every file in the torrent, so it says
 * the same thing as the byte clock, only later.
 *
 * `idle` is the one thing bytes cannot answer: a paused, buffered player is
 * silent by design and must not pull our server into the swarm.
 */
export function shouldAddWebSeed(input: WebSeedDecision): boolean {
  const graceMs =
    typeof input.graceMs === 'number' && Number.isFinite(input.graceMs) && input.graceMs >= 0
      ? input.graceMs
      : WEBSEED_GRACE_MS;
  return (
    input.ready &&
    !input.alreadyAdded &&
    !input.idle &&
    input.stalledMs >= graceMs
  );
}

/** `addWebSeed` refuses a relative URL, so the base is always absolute. */
export function mediaBase(origin: string): string {
  return `${origin.replace(/\/+$/, '')}/media/`;
}

/** Use the reciter's explicit BEP 19 web seed base when present, else same-origin `/media/`. */
export function resolveWebSeedBase(webSeedUrl: string | null | undefined, origin: string): string {
  const trimmed = webSeedUrl?.trim();
  if (!trimmed) return mediaBase(origin);
  return `${trimmed.replace(/\/+$/, '')}/`;
}

/** `<base>/<torrent folder>/<file>` for any BEP 19 web seed base URL. */
export function webSeedFileUrl(baseUrl: string, folder: string, fileName: string): string {
  const normalizedBase = `${baseUrl.replace(/\/+$/, '')}/`;
  return `${normalizedBase}${encodeURIComponent(folder)}/${encodeURIComponent(fileName)}`;
}

/** Resolve a torrent file against an arbitrary BEP 19 base URL, or `undefined` if incomplete. */
export function webSeedUrlForFile(
  baseUrl: string,
  folder: string | undefined,
  file: { name?: unknown } | null | undefined,
): string | undefined {
  const name = file?.name;
  if (!baseUrl || !folder || typeof name !== 'string' || !name) return undefined;
  return webSeedFileUrl(baseUrl, folder, name);
}

/**
 * `https://host/media/<torrent folder>/<file>` — the same path WebTorrent builds
 * itself (`<base>/<torrent name>/<file>`), which is why nginx can serve the
 * downloads volume as-is.
 *
 * Each segment is encoded separately: the folder and the file name are one path
 * segment each on disk, not places where `/` may appear.
 */
export function mediaFileUrl(origin: string, folder: string, fileName: string): string {
  return `${mediaBase(origin)}${encodeURIComponent(folder)}/${encodeURIComponent(fileName)}`;
}

/**
 * The direct URL for a file the torrent owns, or `undefined` if either half of
 * the path is missing.
 *
 * `file.name` is used verbatim: catalogues are not uniformly `001.mp3` (some ship
 * `ar_001_Al-Fatiha.mp3`), and a rebuilt name is a 404. The folder is the torrent
 * name — the same segment nginx serves under `/media`.
 */
export function mediaUrlForFile(
  origin: string,
  folder: string | undefined,
  file: { name?: unknown } | null | undefined,
): string | undefined {
  const name = file?.name;
  if (!folder || typeof name !== 'string' || !name) return undefined;
  return mediaFileUrl(origin, folder, name);
}

/**
 * The source the audio element should point at.
 *
 * The service-worker stream is the fast path, but it only exists when a worker
 * controls the page. Facebook and Instagram in-app browsers on iOS often start
 * without one; refusing to play there is what made the app look unreachable.
 * `directURL` is the same file over plain HTTP, so it can carry the first listen
 * while the worker settles — or forever, if the browser never gives it one.
 */
export function choosePlaybackSource(input: {
  streaming: boolean;
  streamURL?: string;
  directURL?: string;
}): { url: string; direct: boolean } | null {
  if (input.streaming && input.streamURL) {
    return { url: input.streamURL, direct: false };
  }
  if (input.directURL) {
    return { url: input.directURL, direct: true };
  }
  // A stream URL without the server that answers it is not a source.
  return null;
}

/**
 * When the element refuses the service-worker stream, is the direct file worth
 * one try?
 *
 * `MEDIA_ERR_SRC_NOT_SUPPORTED` (4) is the only code that means "the source as a
 * whole did not work": the service worker never resolved the range request, or
 * answered with something that is not audio. `MEDIA_ERR_DECODE` (3) is different
 * — the bytes arrived and the browser could not read them, so our own copy of the
 * same bytes fails the same way. Network/abort (2/1) are transient and belong to
 * the torrent's own retry, not to a second source.
 */
export function shouldRetryDirect(input: {
  code?: number | null;
  alreadyTried: boolean;
}): boolean {
  return !input.alreadyTried && input.code === 4;
}

/** One HEAD per URL per session; the sheet and the timer share the answer. */
const probes = new Map<string, Promise<boolean>>();

export function probeMedia(url: string): Promise<boolean> {
  let pending = probes.get(url);
  if (!pending) {
    pending = fetch(url, { method: 'HEAD' })
      .then((response) => response.ok)
      .catch(() => false);
    probes.set(url, pending);
  }
  return pending;
}

/**
 * Strip Node-only headers (`Cache-Control`, `user-agent`) that WebTorrent's
 * `WebConn` attaches to BEP 19 HTTP Range requests.
 *
 * Strictly configured R2/S3 CDNs (such as Fanar's `storage.cms.itqan.dev`) only
 * list `range` in `Access-Control-Allow-Headers` and answer `OPTIONS` preflight
 * requests carrying `cache-control` or `user-agent` with HTTP 403. Removing them
 * keeps `range: bytes=...` and `cache: 'no-store'` intact without patching the
 * vendored `public/webtorrent.min.js` bundle.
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

/**
 * Wrap `target.fetch` (idempotently) before `webtorrent.min.js` evaluates so
 * WebTorrent captures the sanitized wrapper when it reads `self.fetch`.
 */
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
