import { error } from '@sveltejs/kit';
import { MAX_ROOM_NAME } from '$lib/chat/shared';

/**
 * Check a name for a chat room against the rooms that already exist.
 * @param {unknown} value
 * @param {{ id: string, name: string }[]} rooms
 * @param {string} [ownId] the room being renamed
 */
export function roomName(value, rooms, ownId) {
  const name = typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : '';
  if (!name) error(400, 'Give the room a name');
  if (name.length > MAX_ROOM_NAME) error(400, `Room names can be at most ${MAX_ROOM_NAME} characters`);
  if (rooms.some((r) => r.id !== ownId && r.name.toLowerCase() === name.toLowerCase())) error(409, 'There is already a room with that name');
  return name;
}
