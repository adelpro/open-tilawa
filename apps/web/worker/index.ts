interface Env {
  ASSETS: {
    fetch(request: Request): Promise<Response>;
  };
  FANAR_API_ORIGIN?: string;
  FANAR_API_KEY?: string;
}

const DEFAULT_FANAR_ORIGIN = 'https://api.cms.itqan.dev';
const FANAR_PREFIX = '/api/fanar/';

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
    if (url.pathname.startsWith(FANAR_PREFIX)) {
      return proxyFanar(request, url, env);
    }
    return env.ASSETS.fetch(request);
  },
};
