/**
 * Ephemeral Cloudflare Realtime TURN ICE server configuration for the
 * Tilawah Companion booster. Falls back cleanly to public STUN if the
 * endpoint is unreachable or unconfigured.
 */

export const DEFAULT_RTC_CONFIG: RTCConfiguration = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:global.stun.twilio.com:3478' },
  ],
};

export const TURN_CREDENTIALS_URL = 'https://tilawah.cc/api/turn-credentials';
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

export async function resolveExtensionRtcConfig(options?: {
  endpoint?: string;
  timeoutMs?: number;
  fetchFn?: typeof fetch;
  fallback?: RTCConfiguration;
}): Promise<RTCConfiguration> {
  const endpoint = options?.endpoint ?? TURN_CREDENTIALS_URL;
  const timeoutMs = options?.timeoutMs ?? TURN_FETCH_TIMEOUT_MS;
  const fetchFn = options?.fetchFn ?? globalThis.fetch;
  const fallback = options?.fallback ?? DEFAULT_RTC_CONFIG;

  if (typeof fetchFn !== 'function') return fallback;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetchFn(endpoint, {
      cache: 'no-store',
      headers: {
        Accept: 'application/json',
        'X-Tilawah-Client': 'companion',
      },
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
