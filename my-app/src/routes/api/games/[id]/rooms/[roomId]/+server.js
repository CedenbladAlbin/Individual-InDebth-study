import { json, error } from '@sveltejs/kit';
import { requireUser, readJson, oid } from '$lib/server/access.js';
import { requireMember } from '$lib/server/members.js';
import { listRooms } from '$lib/server/chat.js';
import { roomName } from '$lib/server/roomName.js';

/**
 * The person who made the room and the DM can change it. The standard rooms are fixed.
 * @param {{ id: string, roomId: string }} params
 * @param {App.Locals} locals
 */
async function editableRoom(params, locals) {
  const userId = requireUser(locals);
  const { db, game } = await requireMember(params.id, userId);
  const rooms = await listRooms(db, game, userId);
  const room = rooms.find((r) => r.id === params.roomId);
  if (!room) error(404, 'Room not found');
  if (!room.canEdit) error(403, 'Only the DM or the person who made the room can change it');
  return { db, gameId: String(game._id), userId, rooms, room };
}

/**
 * PATCH — { name }
 * @type {import('./$types').RequestHandler}
 */
export async function PATCH({ params, locals, request }) {
  const { db, rooms, room } = await editableRoom(params, locals);
  const name = roomName((await readJson(request)).name, rooms, room.id);
  await db.collection('chatRooms').updateOne({ _id: oid(room.id) }, { $set: { name } });
  return json({ ...room, name });
}

/**
 * DELETE — only while nobody else has written in it, because it would delete their messages
 * @type {import('./$types').RequestHandler}
 */
export async function DELETE({ params, locals }) {
  const { db, gameId, userId, room } = await editableRoom(params, locals);
  const messages = db.collection('messages');
  const inRoom = { gameId, topic: room.id };
  if (await messages.findOne({ ...inRoom, userId: { $ne: userId }, deleted: { $ne: true } })) {
    error(409, "Others have written in this room, so it can't be deleted. You can rename it.");
  }
  const own = (await messages.find(inRoom, { projection: { _id: 1 } }).toArray()).map((m) => String(m._id));
  await db.collection('chatRooms').deleteOne({ _id: oid(room.id) });
  await db.collection('chatImages').deleteMany({ messageId: { $in: own } });
  await messages.deleteMany(inRoom);
  return json({ success: true });
}
