/**
 * NOVA // GitHub OAuth broker for Cloudflare Workers
 *
 * Flow: GitHub authorization code + PKCE -> this Worker -> GitHub token endpoint.
 * The GitHub access token never reaches the browser. The browser only receives:
 *   - a minimal public profile
 *   - a short, HMAC-signed session token (7 days)
 *
 * Required secrets:
 *   GITHUB_CLIENT_ID
 *   GITHUB_CLIENT_SECRET
 *   SESSION_SECRET   (at least 32 random characters)
 *
 * Vars:
 *   ALLOWED_ORIGIN   e.g. https://username.github.io
 *   REDIRECT_URI     e.g. https://username.github.io/tech-blog/oauth-callback.html
 */

const enc = new TextEncoder();
const SESSION_TTL = 60 * 60 * 24 * 7; // 7 days

function b64url(bytes) {
  let bin = '';
  const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  for (let i = 0; i < arr.length; i++) bin += String.fromCharCode(arr[i]);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function json(data, status, extraHeaders) {
  return new Response(JSON.stringify(data), {
    status: status || 200,
    headers: Object.assign({
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff'
    }, extraHeaders || {})
  });
}

function allowedOrigins(env) {
  return String(env.ALLOWED_ORIGIN || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

function corsHeaders(request, env) {
  const origin = request.headers.get('Origin') || '';
  const allowed = allowedOrigins(env);
  const local = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin);
  const ok = origin && (allowed.includes(origin) || (local && allowed.length === 0));
  return {
    'Access-Control-Allow-Origin': ok ? origin : (allowed[0] || 'null'),
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Access-Control-Max-Age': '86400',
    'Vary': 'Origin'
  };
}

function originAllowed(request, env) {
  const origin = request.headers.get('Origin');
  if (!origin) return true; // same-origin / curl / health checks
  const allowed = allowedOrigins(env);
  if (allowed.includes(origin)) return true;
  return /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin) && allowed.length === 0;
}

async function hmac(secret, data) {
  const key = await crypto.subtle.importKey(
    'raw',
    enc.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign', 'verify']
  );
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(data));
  return { key, sig: b64url(new Uint8Array(sig)) };
}

async function signSession(env, payload) {
  const body = b64url(enc.encode(JSON.stringify(payload)));
  const { sig } = await hmac(env.SESSION_SECRET, body);
  return body + '.' + sig;
}

async function verifySession(env, token) {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const body = parts[0];
  const sig = parts[1];
  try {
    const key = await crypto.subtle.importKey(
      'raw',
      enc.encode(env.SESSION_SECRET),
      { name: 'HMAC', hash: 'SHA-256' },
      false,
      ['verify']
    );
    const raw = Uint8Array.from(
      atob(sig.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (sig.length % 4)) % 4)),
      (c) => c.charCodeAt(0)
    );
    const ok = await crypto.subtle.verify('HMAC', key, raw, enc.encode(body));
    if (!ok) return null;
    const padded = body.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (body.length % 4)) % 4);
    const bytes = Uint8Array.from(atob(padded), (c) => c.charCodeAt(0));
    const text = new TextDecoder().decode(bytes);
    const payload = JSON.parse(text);
    if (!payload.exp || payload.exp * 1000 < Date.now()) return null;
    return payload;
  } catch (e) {
    return null;
  }
}

async function exchangeCode(env, code, verifier, redirectUri) {
  const body = new URLSearchParams({
    client_id: env.GITHUB_CLIENT_ID,
    client_secret: env.GITHUB_CLIENT_SECRET,
    code,
    redirect_uri: redirectUri,
    code_verifier: verifier
  });
  const res = await fetch('https://github.com/login/oauth/access_token', {
    method: 'POST',
    headers: {
      'Accept': 'application/json',
      'Content-Type': 'application/x-www-form-urlencoded',
      'User-Agent': 'nova-oauth-worker'
    },
    body
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data.error || !data.access_token) {
    const reason = data.error_description || data.error || ('GitHub HTTP ' + res.status);
    throw new Error(reason);
  }
  return data.access_token;
}

async function fetchUser(token) {
  const res = await fetch('https://api.github.com/user', {
    headers: {
      'Authorization': 'Bearer ' + token,
      'Accept': 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      'User-Agent': 'nova-oauth-worker'
    }
  });
  if (!res.ok) throw new Error('GitHub user API HTTP ' + res.status);
  const u = await res.json();
  return {
    id: u.id,
    login: u.login,
    name: u.name || u.login,
    avatar_url: u.avatar_url,
    bio: u.bio || '',
    html_url: u.html_url,
    public_repos: u.public_repos || 0,
    followers: u.followers || 0,
    following: u.following || 0
  };
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const cors = corsHeaders(request, env);

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: cors });
    }

    if (url.pathname === '/health' && request.method === 'GET') {
      return json({ ok: true, service: 'nova-oauth', time: new Date().toISOString() }, 200, cors);
    }

    if (!originAllowed(request, env)) {
      return json({ error: 'Origin not allowed' }, 403, cors);
    }

    if (url.pathname === '/exchange' && request.method === 'POST') {
      let payload;
      try {
        payload = await request.json();
      } catch (e) {
        return json({ error: 'Invalid JSON body' }, 400, cors);
      }
      const code = String(payload.code || '');
      const verifier = String(payload.code_verifier || '');
      const redirectUri = String(payload.redirect_uri || '');

      if (!code || code.length > 512) return json({ error: 'Missing code' }, 400, cors);
      if (!verifier || verifier.length < 43 || verifier.length > 128) {
        return json({ error: 'Invalid PKCE verifier' }, 400, cors);
      }
      if (!redirectUri || !/^https?:\/\//.test(redirectUri)) {
        return json({ error: 'Invalid redirect_uri' }, 400, cors);
      }
      if (env.REDIRECT_URI && redirectUri !== env.REDIRECT_URI) {
        return json({ error: 'redirect_uri mismatch' }, 400, cors);
      }
      if (!env.GITHUB_CLIENT_ID || !env.GITHUB_CLIENT_SECRET || !env.SESSION_SECRET) {
        return json({ error: 'OAuth worker is not configured' }, 500, cors);
      }

      try {
        const token = await exchangeCode(env, code, verifier, redirectUri);
        const user = await fetchUser(token);
        const now = Math.floor(Date.now() / 1000);
        const session = await signSession(env, {
          sub: String(user.id),
          login: user.login,
          name: user.name,
          avatar_url: user.avatar_url,
          html_url: user.html_url,
          iat: now,
          exp: now + SESSION_TTL
        });
        return json({ user, session }, 200, cors);
      } catch (e) {
        return json({ error: 'GitHub authorization failed', detail: String(e.message || e) }, 502, cors);
      }
    }

    if (url.pathname === '/me' && request.method === 'GET') {
      const auth = request.headers.get('Authorization') || '';
      const token = auth.startsWith('Bearer ') ? auth.slice(7) : '';
      const session = await verifySession(env, token);
      if (!session) return json({ error: 'Unauthorized' }, 401, cors);
      return json({
        user: {
          login: session.login,
          name: session.name,
          avatar_url: session.avatar_url,
          html_url: session.html_url
        }
      }, 200, cors);
    }

    return json({ error: 'Not found' }, 404, cors);
  }
};
