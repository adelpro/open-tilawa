interface Env {
  ASSETS: {
    fetch(request: Request): Promise<Response>;
  };
  FANAR_API_ORIGIN?: string;
  FANAR_API_KEY?: string;
  TURN_KEY_ID?: string;
  TURN_KEY_API_TOKEN?: string;
  TURN_CREDENTIAL_TTL?: string;
}

const DEFAULT_FANAR_ORIGIN = 'https://api.cms.itqan.dev';
const FANAR_PREFIX = '/api/fanar/';
const TURN_CREDENTIALS_PATH = '/api/turn-credentials';
const DEFAULT_TURN_TTL_SECONDS = 3600;
const MIN_TURN_TTL_SECONDS = 60;
const MAX_TURN_TTL_SECONDS = 86400;
const ALLOWED_EXTENSION_ORIGINS = new Set([
  'chrome-extension://jfbadgomkkhmemefgckcadjfoldojekk',
  'chrome-extension://nolphcjcahcbkkiohdkdmkkcdableoom',
  'chrome-extension://opbhejfgfikjgnckojangiodobblkjfi',
]);

function isAllowedExtensionOrigin(origin: string, request: Request): boolean {
  if (ALLOWED_EXTENSION_ORIGINS.has(origin)) return true;
  return origin.startsWith('moz-extension://') && request.headers.get('X-Tilawah-Client') === 'companion';
}

function parseTurnTtl(raw?: string): number {
  if (!raw) return DEFAULT_TURN_TTL_SECONDS;
  const parsed = Number.parseInt(raw, 10);
  if (!Number.isFinite(parsed) || Number.isNaN(parsed)) return DEFAULT_TURN_TTL_SECONDS;
  return Math.min(Math.max(parsed, MIN_TURN_TTL_SECONDS), MAX_TURN_TTL_SECONDS);
}

function jsonNoStore(body: unknown, status = 200, corsOrigin?: string): Response {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  };
  if (corsOrigin) {
    headers['Access-Control-Allow-Origin'] = corsOrigin;
    headers['Vary'] = 'Origin';
  }
  return new Response(JSON.stringify(body), { status, headers });
}

export async function handleTurnCredentials(
  request: Request,
  url: URL,
  env: Env,
  fetchFn: typeof fetch = fetch,
): Promise<Response> {
  if (request.method !== 'GET') {
    return new Response('Method Not Allowed', {
      status: 405,
      headers: {
        Allow: 'GET',
        'Cache-Control': 'no-store',
      },
    });
  }

  const origin = request.headers.get('Origin');
  const extensionOrigin = origin && isAllowedExtensionOrigin(origin, request) ? origin : undefined;
  if (origin && origin !== url.origin && !extensionOrigin) {
    return jsonNoStore({ error: 'forbidden_origin' }, 403);
  }

  const fetchSite = request.headers.get('Sec-Fetch-Site');
  if (!extensionOrigin && fetchSite && fetchSite !== 'same-origin' && fetchSite !== 'none') {
    return jsonNoStore({ error: 'forbidden_origin' }, 403);
  }

  if (!env.TURN_KEY_ID || !env.TURN_KEY_API_TOKEN) {
    return jsonNoStore({ iceServers: [] }, 200, extensionOrigin);
  }

  const endpoint = `https://rtc.live.cloudflare.com/v1/turn/keys/${encodeURIComponent(env.TURN_KEY_ID)}/credentials/generate-ice-servers`;
  try {
    const upstream = await fetchFn(endpoint, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${env.TURN_KEY_API_TOKEN}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ ttl: parseTurnTtl(env.TURN_CREDENTIAL_TTL) }),
    });

    if (!upstream.ok) {
      return jsonNoStore({ error: 'turn_upstream_failed' }, 502, extensionOrigin);
    }

    const data = (await upstream.json()) as { iceServers?: unknown };
    if (!Array.isArray(data?.iceServers)) {
      return jsonNoStore({ error: 'turn_upstream_failed' }, 502, extensionOrigin);
    }

    return jsonNoStore({ iceServers: data.iceServers }, 200, extensionOrigin);
  } catch {
    return jsonNoStore({ error: 'turn_upstream_failed' }, 502, extensionOrigin);
  }
}

async function proxyFanar(request: Request, url: URL, env: Env): Promise<Response> {
  if (request.method === 'OPTIONS') {
    return new Response(null, {
      status: 204,
      headers: {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS',
        'Access-Control-Allow-Headers': 'Accept, Accept-Language',
        'Access-Control-Max-Age': '86400',
      },
    });
  }

  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return new Response('Method Not Allowed', { status: 405 });
  }

  const origin = (env.FANAR_API_ORIGIN || DEFAULT_FANAR_ORIGIN).replace(/\/+$/, '');
  const upstreamPath = url.pathname.slice(FANAR_PREFIX.length - 1);
  const upstreamUrl = `${origin}${upstreamPath}${url.search}`;

  const headers = new Headers();
  const accept = request.headers.get('Accept');
  const lang = request.headers.get('Accept-Language');
  if (accept) headers.set('Accept', accept);
  if (lang) headers.set('Accept-Language', lang);
  if (env.FANAR_API_KEY) headers.set('X-API-Key', env.FANAR_API_KEY);

  const upstream = await fetch(upstreamUrl, {
    method: request.method,
    headers,
  });

  const responseHeaders = new Headers(upstream.headers);
  responseHeaders.set('Cache-Control', 'public, max-age=300');
  responseHeaders.set('Access-Control-Allow-Origin', '*');

  return new Response(request.method === 'HEAD' ? null : upstream.body, {
    status: upstream.status,
    statusText: upstream.statusText,
    headers: responseHeaders,
  });
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname === TURN_CREDENTIALS_PATH) {
      return handleTurnCredentials(request, url, env);
    }
    if (url.pathname.startsWith(FANAR_PREFIX)) {
      return proxyFanar(request, url, env);
    }
    return env.ASSETS.fetch(request);
  },
};
