import { json } from '@sveltejs/kit';
import { getDb } from '$lib/server/db.js';
import { passwordProblem, hashPassword } from '$lib/server/passwords.js';
import { readJson } from '$lib/server/access.js';
import { setSessionCookie } from '$lib/server/auth.js';
import { hit, clientIp, MINUTE } from '$lib/server/rateLimit.js';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** @type {import('./$types').RequestHandler} */
export async function POST(event) {
  const { email, password, name } = await readJson(event.request);
  if (typeof email !== 'string' || typeof password !== 'string' || typeof name !== 'string' || !email || !password || !name.trim()) {
    return json({ error: 'All fields are required.' }, { status: 400 });
  }
  if (!EMAIL.test(email) || email.length > 254) {
    return json({ error: 'Please enter a valid email address.' }, { status: 400 });
  }
  const problem = passwordProblem(password);
  if (problem) return json({ error: problem }, { status: 400 });
  hit(`signup:${clientIp(event)}`, 10, 60 * MINUTE);

  const db = await getDb();
  const user = { email, name: name.trim().slice(0, 100), password: await hashPassword(password), createdAt: new Date() };
  try {
    const { insertedId } = await db.collection('users').insertOne(user);
    // Sign the new user in straight away
    setSessionCookie(event.cookies, { _id: insertedId, email: user.email, name: user.name });
  } catch (err) {
    // Unique index on email (also catches two sign-ups at the same moment)
    if (/** @type {any} */ (err)?.code === 11000) return json({ error: 'Email already registered.' }, { status: 409 });
    throw err;
  }
  return json({ success: true }, { status: 201 });
}
