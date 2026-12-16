import { json, error } from '@sveltejs/kit';
import bcrypt from 'bcryptjs';
import { getDb } from '$lib/server/db.js';
import { requireUser, readJson, oid, str } from '$lib/server/access.js';
import { setSessionCookie, clearSessionCookie } from '$lib/server/auth.js';
import { deleteGame } from '$lib/server/gameData.js';
import { hit, MINUTE } from '$lib/server/rateLimit.js';

/** @param {string} userId */
async function loadUser(userId) {
  const db = await getDb();
  const user = await db.collection('users').findOne({ _id: oid(userId) });
  if (!user) error(401, 'Unauthorized');
  return { db, user };
}

/**
 * GET /api/account — the signed-in user's profile
 * @type {import('./$types').RequestHandler}
 */
export async function GET({ locals }) {
  const { db, user } = await loadUser(requireUser(locals));
  const games = await db.collection('games').countDocuments({ ownerId: String(user._id) });
  return json({ id: String(user._id), email: user.email, name: user.name, avatar: user.avatar ?? null, createdAt: user.createdAt ?? null, games });
}

/**
 * PATCH /api/account — change the display name
 * @type {import('./$types').RequestHandler}
 */
export async function PATCH({ locals, request, cookies }) {
  const { db, user } = await loadUser(requireUser(locals));
  const body = await readJson(request);
  const name = str(body.name, 100).trim();
  if (!name) error(400, 'Name is required');
  await db.collection('users').updateOne({ _id: user._id }, { $set: { name } });
  // The name is part of the session, so issue a fresh cookie
  setSessionCookie(cookies, { _id: user._id, email: user.email, name });
  return json({ success: true, name });
}

/**
 * DELETE /api/account — delete the account and everything it owns. Requires the password.
 * @type {import('./$types').RequestHandler}
 */
export async function DELETE({ locals, request, cookies }) {
  const userId = requireUser(locals);
  hit(`account-delete:${userId}`, 5, 15 * MINUTE);
  const { db, user } = await loadUser(userId);
  const { password } = await readJson(request);
  if (typeof password !== 'string' || !(await bcrypt.compare(password, user.password))) {
    error(403, 'Wrong password');
  }
  for (const game of await db.collection('games').find({ ownerId: userId }).toArray()) {
    await deleteGame(db, game, userId);
  }
  await Promise.all([
    db.collection('sessions').deleteMany({ userId }),
    db.collection('notes').deleteMany({ userId }),
    // What they left in other people's campaigns
    db.collection('gameMembers').deleteMany({ userId }),
    db.collection('chatReads').deleteMany({ userId }),
    db.collection('gameInvitations').deleteMany({ email: user.email.toLowerCase() }),
    db.collection('messages').updateMany(
      { 'reactions.userId': userId },
      { $pull: /** @type {any} */ ({ reactions: { userId } }), $set: { updatedAt: new Date() } }
    ),
    db.collection('messages').updateMany(
      { [`poll.votes.${userId}`]: { $exists: true } },
      { $unset: { [`poll.votes.${userId}`]: '' }, $set: { updatedAt: new Date() } }
    ),
    db.collection('messages').deleteMany({ userId }),
    db.collection('chatImages').deleteMany({ userId }),
    db.collection('passwordResets').deleteMany({ userId })
  ]);
  await db.collection('users').deleteOne({ _id: user._id });
  await db.collection('avatars').deleteMany({ userId });
  clearSessionCookie(cookies);
  return json({ success: true });
}
