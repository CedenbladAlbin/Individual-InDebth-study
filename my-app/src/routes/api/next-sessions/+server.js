import { json } from '@sveltejs/kit';
import { ObjectId } from 'mongodb';
import { getDb } from '$lib/server/db.js';
import { requireUser } from '$lib/server/access.js';
import { ONGOING_MS } from '$lib/server/schedule.js';

/**
 * GET /api/next-sessions — planned sessions in every campaign the user runs or plays in, soonest first
 * @type {import('./$types').RequestHandler}
 */
export async function GET({ locals }) {
  const userId = requireUser(locals);
  const db = await getDb();
  const memberships = await db.collection('gameMembers').find({ userId }, { projection: { gameId: 1 } }).toArray();
  const games = await db.collection('games')
    .find(
      {
        $or: [{ ownerId: userId }, { _id: { $in: memberships.map((m) => new ObjectId(String(m.gameId))) } }],
        'nextSession.at': { $gt: new Date(Date.now() - ONGOING_MS) }
      },
      { projection: { name: 1, ownerId: 1, nextSession: 1 } }
    )
    .sort({ 'nextSession.at': 1 })
    .toArray();
  return json(games.map((g) => ({ gameId: String(g._id), name: g.name, isDm: g.ownerId === userId, at: g.nextSession.at })));
}
