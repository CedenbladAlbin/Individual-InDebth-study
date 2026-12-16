import { error } from '@sveltejs/kit';
import { getDb } from '$lib/server/db.js';
import { requireUser, oid } from '$lib/server/access.js';
import { exportGame } from '$lib/server/gameData.js';
import { hit, MINUTE } from '$lib/server/rateLimit.js';

/**
 * GET /api/account/export — download all of the user's data as one JSON file (GDPR data portability)
 * @type {import('./$types').RequestHandler}
 */
export async function GET({ locals }) {
  const userId = requireUser(locals);
  hit(`export:${userId}`, 10, 15 * MINUTE);
  const db = await getDb();
  const user = await db.collection('users').findOne({ _id: oid(userId) }, { projection: { password: 0 } });
  if (!user) error(401, 'Unauthorized');

  const games = [];
  for (const game of await db.collection('games').find({ ownerId: userId }).sort({ createdAt: 1 }).toArray()) {
    games.push(await exportGame(db, game, userId, { images: true }));
  }
  const chatMessages = await db
    .collection('messages')
    .find({ userId, deleted: { $ne: true } }, { projection: { gameId: 1, topic: 1, text: 1, images: 1, 'poll.options': 1, createdAt: 1 } })
    .sort({ _id: 1 })
    .toArray();
  const chatImages = (await db.collection('chatImages').find({ userId }).toArray())
    .map((i) => ({ _id: i._id, messageId: i.messageId, type: i.type, data: Buffer.from(i.data.buffer).toString('base64') }));
  const picture = await db.collection('avatars').findOne({ userId });
  const profilePicture = picture && { type: picture.type, data: Buffer.from(picture.data.buffer).toString('base64') };
  const pollAnswers = (await db.collection('messages').find({ [`poll.votes.${userId}`]: { $exists: true } }, { projection: { gameId: 1, poll: 1 } }).toArray())
    .map((m) => ({ messageId: m._id, gameId: m.gameId, options: m.poll.options, answers: m.poll.votes[userId] }));
  const playsIn = await db.collection('gameMembers').find({ userId }, { projection: { _id: 0, gameId: 1, joinedAt: 1 } }).toArray();
  const body = JSON.stringify({ exportedAt: new Date().toISOString(), format: 'dnd-session-manager/1', user, profilePicture, games, playsIn, chatMessages, chatImages, pollAnswers }, null, 2);
  const date = new Date().toISOString().slice(0, 10);
  return new Response(body, {
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Content-Disposition': `attachment; filename="dnd-session-manager-export-${date}.json"`,
      'Cache-Control': 'no-store'
    }
  });
}
