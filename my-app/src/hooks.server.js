import { redirect } from '@sveltejs/kit';
import { building } from '$app/environment';
import { env } from '$env/dynamic/private';
import { SESSION_COOKIE, verifyToken, userFromBearer, setSessionCookie, clearSessionCookie, shouldRenew, secret } from '$lib/server/auth.js';

/**
 * Runs once when the server starts: refuse to start with a missing configuration
 * instead of failing on the first request.
 * @type {import('@sveltejs/kit').ServerInit}
 */
export function init() {
  if (building) return;
  secret();
  for (const key of ['MONGODB_URI', 'MONGODB_DB']) if (!env[key]) throw new Error(`${key} is not set`);
}

/** Pages that need a signed-in user; others redirect to /login */
const PROTECTED = ['/my-games', '/games', '/game/', '/session/', '/play/', '/account'];
const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/** Security headers sent with every response (CSP is configured in svelte.config.js) */
const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=()',
  'Cross-Origin-Opener-Policy': 'same-origin'
};

/** @type {import('@sveltejs/kit').Handle} */
export async function handle({ event, resolve }) {
  const { request, cookies, url } = event;

  // 1. Who is this? API clients send a Bearer token; the browser sends the session cookie.
  let user = userFromBearer(request);
  let viaCookie = false;
  if (!user) {
    const token = cookies.get(SESSION_COOKIE);
    user = verifyToken(token);
    if (user) {
      viaCookie = true;
      // Sliding session: keep active users signed in
      if (shouldRenew(user)) setSessionCookie(cookies, { _id: user.id, email: user.email, name: user.name });
    } else if (token) {
      clearSessionCookie(cookies);
    }
  }

  // 2. CSRF: a cookie-authenticated request that changes data must come from this site
  if (viaCookie && !SAFE_METHODS.has(request.method)) {
    const origin = request.headers.get('origin');
    const site = request.headers.get('sec-fetch-site');
    if ((origin && origin !== url.origin) || site === 'cross-site') {
      return new Response('Cross-site request blocked', { status: 403 });
    }
  }

  event.locals.userId = user?.id ?? null;
  event.locals.user = user ? { id: user.id, email: user.email, name: user.name } : null;

  // 3. Signed-out visitors can't open app pages
  if (!user && PROTECTED.some((p) => url.pathname === p.replace(/\/$/, '') || url.pathname.startsWith(p))) {
    redirect(303, `/login?next=${encodeURIComponent(url.pathname + url.search)}`);
  }

  const response = await resolve(event);
  for (const [k, v] of Object.entries(SECURITY_HEADERS)) response.headers.set(k, v);
  // Tell browsers to only use HTTPS from now on (only sent when already served over HTTPS)
  if (url.protocol === 'https:') response.headers.set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  return response;
}

/**
 * Log unexpected errors with an id the user can quote; never leak details to the browser.
 * @type {import('@sveltejs/kit').HandleServerError}
 */
export function handleError({ error, event, status }) {
  const id = Math.random().toString(36).slice(2, 10);
  if (status !== 404) {
    console.error(`[error ${id}] ${event.request.method} ${event.url.pathname}`, error);
  }
  return { message: status === 404 ? 'Not found' : 'Something went wrong on our side.', errorId: id };
}
