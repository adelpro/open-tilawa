/**
 * ICE servers for the peer connection.
 *
 * Production (`tilawah.cc` on Cloudflare Workers) fetches short-lived
 * Cloudflare Realtime TURN credentials from `GET /api/turn-credentials` before
 * creating the WebTorrent client, so no static relay password ships in the JS
 * bundle and mobile/strict-NAT peers can connect over UDP/TCP/TLS relay.
 *
 * `rtcConfig` below is the STUN-only fallback used during local development,
 * when TURN secrets are unconfigured, or if the credential endpoint is
 * temporarily unreachable.
 */
export const rtcConfig: RTCConfiguration = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:global.stun.twilio.com:3478' },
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
