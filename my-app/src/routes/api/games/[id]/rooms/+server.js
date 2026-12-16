import { json, error } from '@sveltejs/kit';
import { requireUser, readJson } from '$lib/server/access.js';
import { requireMember } from '$lib/server/members.js';
import { listRooms, MAX_CUSTOM_ROOMS } from '$lib/server/chat.js';
import { hit, MINUTE } from '$lib/server/rateLimit.js';
import { roomName } from '$lib/server/roomName.js';

/**
 * POST /api/games/[id]/rooms — { name }. Anyone in the campaign can add a room; everyone in it can see it.
 * @type {import('./$types').RequestHandler}
 */
export async function POST({ params, locals, request }) {
  const userId = requireUser(locals);
  const { db, game } = await requireMember(params.id, userId);
  const rooms = await listRooms(db, game, userId);
  const name = roomName((await readJson(request)).name, rooms);
  const gameId = String(game._id);
  if ((await db.collection('chatRooms').countDocuments({ gameId })) >= MAX_CUSTOM_ROOMS) {
    error(409, `A campaign can have at most ${MAX_CUSTOM_ROOMS} extra rooms`);
  }
  hit(`chat-room:${userId}`, 10, MINUTE);
  const { insertedId } = await db.collection('chatRooms').insertOne({ gameId, name, createdBy: userId, createdAt: new Date() });
  return json({ id: String(insertedId), name, canEdit: true }, { status: 201 });
}
