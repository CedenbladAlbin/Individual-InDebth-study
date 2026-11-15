import { json } from '@sveltejs/kit';
import bcrypt from 'bcryptjs';
import { getDb } from '$lib/server/db.js';
import { signToken, setSessionCookie } from '$lib/server/auth.js';
import { readJson } from '$lib/server/access.js';
import { hit, reset, clientIp, MINUTE } from '$lib/server/rateLimit.js';

// Compared against when the e-mail doesn't exist, so the response time doesn't reveal which accounts exist
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', 10);

/** @type {import('./$types').RequestHandler} */
export async function POST(event) {
  const { email, password } = await readJson(event.request);
  // Reject non-strings so objects like { "$ne": null } can't reach the query
  if (typeof email !== 'string' || typeof password !== 'string' || !email || !password) {
    return json({ error: 'Email and password are required.' }, { status: 400 });
  }
  const ip = clientIp(event);
  const accountKey = `login:${ip}:${email.toLowerCase()}`;
  hit(`login-ip:${ip}`, 50, 15 * MINUTE);
  hit(accountKey, 10, 15 * MINUTE);

  const db = await getDb();
  const user = await db.collection('users').findOne({ email });
  const valid = await bcrypt.compare(password, user?.password ?? DUMMY_HASH);
  if (!user || !valid) {
    return json({ error: 'Invalid email or password.' }, { status: 401 });
  }
  reset(accountKey);
  setSessionCookie(event.cookies, { _id: user._id, email: user.email, name: user.name });
  return json({
    success: true,
    // Also returned for API clients and scripts; the browser uses the httpOnly cookie
    token: signToken({ _id: user._id, email: user.email, name: user.name }),
    user: { email: user.email, name: user.name, id: user._id }
  });
}
