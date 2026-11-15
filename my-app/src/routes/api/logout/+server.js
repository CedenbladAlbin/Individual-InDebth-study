import { json } from '@sveltejs/kit';
import { clearSessionCookie } from '$lib/server/auth.js';

/** POST /api/logout — end the browser session */
/** @type {import('./$types').RequestHandler} */
export function POST({ cookies }) {
  clearSessionCookie(cookies);
  return json({ success: true });
}
