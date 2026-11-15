import { json, error } from '@sveltejs/kit';
import bcrypt from 'bcryptjs';
import { getDb } from '$lib/server/db.js';
import { requireUser, readJson, oid } from '$lib/server/access.js';
import { setSessionCookie } from '$lib/server/auth.js';
import { passwordProblem, hashPassword } from '$lib/server/passwords.js';
import { hit, MINUTE } from '$lib/server/rateLimit.js';

/**
 * POST /api/account/password — { currentPassword, newPassword }
 * @type {import('./$types').RequestHandler}
 */
export async function POST({ locals, request, cookies }) {
  const userId = requireUser(locals);
  hit(`password-change:${userId}`, 10, 15 * MINUTE);
  const { currentPassword, newPassword } = await readJson(request);
  const problem = passwordProblem(newPassword);
  if (problem) error(400, problem);

  const db = await getDb();
  const user = await db.collection('users').findOne({ _id: oid(userId) });
  if (!user) error(401, 'Unauthorized');
  if (typeof currentPassword !== 'string' || !(await bcrypt.compare(currentPassword, user.password))) {
    error(403, 'Current password is wrong');
  }
  await db.collection('users').updateOne(
    { _id: user._id },
    { $set: { password: await hashPassword(newPassword), passwordChangedAt: new Date() } }
  );
  setSessionCookie(cookies, { _id: user._id, email: user.email, name: user.name });
  return json({ success: true });
}
