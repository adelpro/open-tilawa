/**
 * ICE servers for the peer connection.
 *
 * The TURN credential is injected at build time. It used to be a hardcoded
 * fallback, which shipped a working relay password to every visitor: the string
 * was in `dist/assets/index-*.js` four times. `apps/web/Dockerfile` now passes
 * VITE_TURN_USERNAME and VITE_TURN_PASSWORD as build args, and the compose file
 * reads them from the same .env coturn reads.
 *
 * With no build args the relay is simply not offered. That is the right
 * failure — STUN and DHT still connect most peers, whereas a static credential
 * in a public bundle lets anyone relay their traffic through this server.
 *
 * The two Tailscale endpoints that used to be listed here are gone on purpose.
 * `turn:100.126.101.73` only resolves inside one private tailnet, so for every
 * real listener it was a dead candidate — and it published the tailnet's
 * address in the bundle.
 */
const env = (import.meta as { env?: Record<string, string> }).env;
const username = env?.VITE_TURN_USERNAME;
const credential = env?.VITE_TURN_PASSWORD;

/** One entry per transport, or nothing at all when no credential was built in. */
function turn(transport: 'udp' | 'tcp'): RTCIceServer[] {
  if (!username || !credential) return [];
  return [
    {
      urls: `turn:turn.tilawah.cc:3478?transport=${transport}`,
      username,
      credential,
    },
  ];
}

export const rtcConfig: RTCConfiguration = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:global.stun.twilio.com:3478' },
    ...turn('udp'),
    ...turn('tcp'),
  ],
};

export const TURN_CREDENTIALS_ENDPOINT = '/api/turn-credentials';
export const TURN_FETCH_TIMEOUT_MS = 2_500;

export function isValidIceServer(entry: unknown): entry is RTCIceServer {
  if (!entry || typeof entry !== 'object') return false;
  const urls = (entry as { urls?: unknown }).urls;
  if (typeof urls === 'string') return urls.trim().length > 0;
  if (Array.isArray(urls)) {
    return urls.length > 0 && urls.every((u) => typeof u === 'string' && u.trim().length > 0);
  }
  return false;
}

export async function resolveRtcConfig(options?: {
  endpoint?: string;
  timeoutMs?: number;
  fetchFn?: typeof fetch;
  fallback?: RTCConfiguration;
}): Promise<RTCConfiguration> {
  const endpoint = options?.endpoint ?? TURN_CREDENTIALS_ENDPOINT;
  const timeoutMs = options?.timeoutMs ?? TURN_FETCH_TIMEOUT_MS;
  const fetchFn = options?.fetchFn ?? globalThis.fetch;
  const fallback = options?.fallback ?? rtcConfig;

  if (typeof fetchFn !== 'function') return fallback;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetchFn(endpoint, {
      credentials: 'same-origin',
      cache: 'no-store',
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
    if (!response.ok) return fallback;
    const contentType = (response.headers.get('content-type') || '').toLowerCase();
    if (!contentType.includes('application/json')) return fallback;

    const payload = (await response.json()) as { iceServers?: unknown };
    const iceServers = Array.isArray(payload?.iceServers)
      ? payload.iceServers.filter(isValidIceServer)
      : [];
    return iceServers.length > 0 ? { iceServers } : fallback;
  } catch {
    return fallback;
  } finally {
    clearTimeout(timer);
  }
}
