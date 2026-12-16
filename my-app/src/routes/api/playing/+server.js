import { json } from '@sveltejs/kit';
import { ObjectId } from 'mongodb';
import { getDb } from '$lib/server/db.js';
import { requireUser } from '$lib/server/access.js';
import { userNames } from '$lib/server/members.js';
import { unreadCounts } from '$lib/server/chat.js';

/**
 * GET /api/playing — campaigns the user plays in or is invited to, and unread chat messages for those and for their own.
 * @type {import('./$types').RequestHandler}
 */
export async function GET({ locals }) {
  const userId = requireUser(locals);
  const db = await getDb();
  const memberships = await db.collection('gameMembers').find({ userId }).sort({ joinedAt: -1 }).toArray();
  const invitations = await db
    .collection('gameInvitations')
    .find({ email: locals.user?.email.toLowerCase(), expiresAt: { $gt: new Date() } })
    .sort({ invitedAt: -1 })
    .toArray();
  const [joined, invitedTo, owned] = await Promise.all([
    db.collection('games')
      .find({ _id: { $in: memberships.map((m) => new ObjectId(String(m.gameId))) } }, { projection: { name: 1, ownerId: 1, cover: 1 } })
      .toArray(),
    db.collection('games')
      .find({ _id: { $in: invitations.map((i) => new ObjectId(String(i.gameId))) } }, { projection: { name: 1, ownerId: 1 } })
      .toArray(),
    db.collection('games').find({ ownerId: userId }, { projection: { _id: 1 } }).toArray()
  ]);
  const [names, unread] = await Promise.all([
    userNames(db, [...joined, ...invitedTo].map((g) => g.ownerId)),
    unreadCounts(db, userId, [...joined, ...owned].map((g) => String(g._id)))
  ]);
  const dmOf = (/** @type {import('mongodb').Document} */ g) => names.get(g.ownerId) ?? 'Dungeon Master';
  return json({
    invitations: invitations.flatMap((i) => {
      const game = invitedTo.find((g) => String(g._id) === i.gameId);
      return game ? [{ _id: String(i._id), name: game.name, dm: dmOf(game) }] : [];
    }),
    games: joined.map((g) => ({ _id: String(g._id), name: g.name, dm: dmOf(g), cover: g.cover ?? null })),
    unread
  });
}
