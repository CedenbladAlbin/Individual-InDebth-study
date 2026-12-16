import { json, error } from '@sveltejs/kit';
import { requireUser, readJson, oid } from '$lib/server/access.js';
import { requireMember } from '$lib/server/members.js';

/**
 * PUT — { messageId }: the newest message the user has seen in that message's room, for the unread counters
 * @type {import('./$types').RequestHandler}
 */
export async function PUT({ params, locals, request }) {
  const userId = requireUser(locals);
  const { db, game } = await requireMember(params.id, userId);
  const gameId = String(game._id);
  const { messageId } = await readJson(request);
  const message = await db.collection('messages').findOne({ _id: oid(messageId), gameId }, { projection: { createdAt: 1, topic: 1 } });
  if (!message) error(404, 'Message not found');
  await db.collection('chatReads').updateOne({ gameId, userId }, { $max: { [`rooms.${message.topic}`]: message.createdAt } }, { upsert: true });
  return json({ success: true });
}
