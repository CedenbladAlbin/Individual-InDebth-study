import jwt from 'jsonwebtoken';
// Read at runtime (not baked into the build), so the secret never ends up in build output or images
import { env } from '$env/dynamic/private';

/** Throws when the secret is missing or too short */
export function secret() {
  const s = env.JWT_SECRET;
  if (!s || s.length < 32) throw new Error('JWT_SECRET must be set to a random string of at least 32 characters');
  return s;
}

/** Name of the httpOnly session cookie */
export const SESSION_COOKIE = 'session';
/** Sessions last this long and are renewed while the user is active */
const SESSION_DAYS = 14;
/** Renew the cookie when it is older than this */
const RENEW_AFTER_SECONDS = 24 * 60 * 60;

/** @typedef {{ id: string, email: string, name: string, iat?: number }} SessionUser */

/**
 * @param {{ _id: any, email: string, name: string }} user
 */
export function signToken(user) {
  return jwt.sign(
    { id: String(user._id), email: user.email, name: user.name },
    secret(),
    { expiresIn: `${SESSION_DAYS}d`, algorithm: 'HS256' }
  );
}

/**
 * @param {string | undefined | null} token
 * @returns {SessionUser | null}
 */
export function verifyToken(token) {
  if (!token) return null;
  const key = secret(); // a missing secret is a server error, not a signed-out user
  try {
    const p = jwt.verify(token, key, { algorithms: ['HS256'] });
    if (p && typeof p === 'object' && typeof p.id === 'string') {
      return { id: p.id, email: String(p.email ?? ''), name: String(p.name ?? ''), iat: p.iat };
    }
  } catch {
    // expired or tampered
  }
  return null;
}

/**
 * Store the session in an httpOnly cookie (not readable from JavaScript, sent only to this site).
 * SvelteKit sets `secure` automatically except on http://localhost.
 * @param {import('@sveltejs/kit').Cookies} cookies
 * @param {{ _id: any, email: string, name: string }} user
 */
export function setSessionCookie(cookies, user) {
  cookies.set(SESSION_COOKIE, signToken(user), {
    path: '/',
    httpOnly: true,
    sameSite: 'lax',
    maxAge: SESSION_DAYS * 24 * 60 * 60
  });
}

/** @param {import('@sveltejs/kit').Cookies} cookies */
export function clearSessionCookie(cookies) {
  cookies.delete(SESSION_COOKIE, { path: '/' });
}

/** Should a still-valid session cookie be renewed? */
export function shouldRenew(/** @type {SessionUser} */ user) {
  return !!user.iat && Date.now() / 1000 - user.iat > RENEW_AFTER_SECONDS;
}

/**
 * User from an `Authorization: Bearer <jwt>` header (API clients and scripts).
 * @param {Request} request
 */
export function userFromBearer(request) {
  const header = request.headers.get('authorization');
  if (!header || !header.startsWith('Bearer ')) return null;
  return verifyToken(header.slice(7));
}
