import { error } from '@sveltejs/kit';
import { ObjectId } from 'mongodb';
import { userProfiles } from './members.js';
import { DEFAULT_ROOMS } from '$lib/chat/shared';

/**
 * Chat data: `messages` (the room id is in `topic`), `chatRooms` (rooms people added), `chatImages`
 * and `chatReads` (per person: `rooms.<id>` = seen up to, `at` = when they joined).
 */

export const MAX_CUSTOM_ROOMS = 20;

/**
 * Every room in the game, the standard ones first.
 * @param {import('mongodb').Db} db
 * @param {import('mongodb').Document} game
 * @param {string} userId
 */
export async function listRooms(db, game, userId) {
  const custom = await db.collection('chatRooms').find({ gameId: String(game._id) }).sort({ _id: 1 }).toArray();
  return [
    ...DEFAULT_ROOMS.map((r) => ({ id: String(r.id), name: String(r.name), canEdit: false })),
    ...custom.map((r) => ({ id: String(r._id), name: String(r.name), canEdit: r.createdBy === userId || game.ownerId === userId }))
  ];
}

/**
 * Check that a room exists in the game; 410 tells an open chat that it was removed.
 * @param {import('mongodb').Db} db
 * @param {string} gameId
 * @param {unknown} room
 * @returns {Promise<string>}
 */
export async function requireRoom(db, gameId, room) {
  const id = typeof room === 'string' ? room : '';
  if (DEFAULT_ROOMS.some((r) => r.id === id)) return id;
  if (/^[0-9a-f]{24}$/.test(id) && (await db.collection('chatRooms').findOne({ _id: new ObjectId(id), gameId }))) return id;
  error(410, 'This room no longer exists');
}

/**
 * Turn stored messages into what the browser needs, seen from one user's side.
 * @param {import('mongodb').Db} db
 * @param {import('mongodb').Document} game
 * @param {import('mongodb').Document[]} docs
 * @param {string} userId
 */
export async function presentMessages(db, game, docs, userId) {
  // Only people still in the campaign count in a poll
  const voters = docs.some((d) => d.poll)
    ? [game.ownerId, ...(await db.collection('gameMembers').find({ gameId: String(game._id) }).sort({ joinedAt: 1 }).toArray()).map((m) => m.userId)]
    : [];
  const profiles = await userProfiles(db, [...voters, ...docs.flatMap((d) => [d.userId, ...(d.reactions ?? []).map((/** @type {any} */ r) => r.userId)])]);
  const nameOf = (/** @type {string} */ id) => profiles.get(id)?.name ?? 'Former player';
  const presentPoll = (/** @type {any} */ poll) => {
    const answered = (/** @type {string} */ id, /** @type {string} */ option) => poll.votes?.[id]?.[option] ?? null;
    const who = (/** @type {string} */ option, /** @type {string} */ answer) => voters.filter((v) => answered(v, option) === answer).map(nameOf);
    return {
      chosen: poll.chosen ?? null,
      options: poll.options.map((/** @type {any} */ o) => ({
        id: o.id, at: o.at, mine: answered(userId, o.id), yes: who(o.id, 'yes'), maybe: who(o.id, 'maybe'), no: who(o.id, 'no')
      })),
      waiting: voters.filter((v) => !Object.keys(poll.votes?.[v] ?? {}).length).map(nameOf)
    };
  };
  return docs.map((d) => {
    /** @type {Map<string, { emoji: string, count: number, mine: boolean, names: string[] }>} */
    const reactions = new Map();
    for (const { emoji, userId: by } of d.reactions ?? []) {
      const r = reactions.get(emoji) ?? { emoji, count: 0, mine: false, names: /** @type {string[]} */ ([]) };
      r.count++;
      r.mine ||= by === userId;
      r.names.push(nameOf(by));
      reactions.set(emoji, r);
    }
    return {
      _id: String(d._id),
      authorId: d.userId,
      name: nameOf(d.userId),
      avatar: profiles.get(d.userId)?.avatar ?? null,
      isDm: d.userId === game.ownerId,
      mine: d.userId === userId,
      room: d.topic,
      text: d.text,
      images: d.images ?? [],
      refs: d.refs ?? [],
      ...(d.poll ? { poll: presentPoll(d.poll) } : {}),
      createdAt: d.createdAt,
      ...(d.deleted ? { deleted: true } : {}),
      reactions: [...reactions.values()]
    };
  });
}

/**
 * Messages from others the user hasn't seen, per game and room. Rooms without any are left out.
 * @param {import('mongodb').Db} db
 * @param {string} userId
 * @param {string[]} gameIds
 * @returns {Promise<Record<string, Record<string, number>>>}
 */
export async function unreadByRoom(db, userId, gameIds) {
  const [reads, custom] = await Promise.all([
    db.collection('chatReads').find({ userId, gameId: { $in: gameIds } }).toArray(),
    db.collection('chatRooms').find({ gameId: { $in: gameIds } }, { projection: { gameId: 1 } }).toArray()
  ]);
  const entries = await Promise.all(
    gameIds.map(async (gameId) => {
      const read = reads.find((r) => r.gameId === gameId);
      const joined = read?.at ?? new Date(0);
      const rooms = [...DEFAULT_ROOMS.map((r) => String(r.id)), ...custom.filter((r) => r.gameId === gameId).map((r) => String(r._id))];
      const counts = await db.collection('messages').aggregate([
        {
          $match: {
            userId: { $ne: userId },
            deleted: { $ne: true },
            $or: rooms.map((topic) => {
              const seen = read?.rooms?.[topic];
              return { gameId, topic, createdAt: { $gt: seen > joined ? seen : joined } };
            })
          }
        },
        { $group: { _id: '$topic', n: { $sum: 1 } } }
      ]).toArray();
      return [gameId, Object.fromEntries(counts.map((c) => [c._id, c.n]))];
    })
  );
  return Object.fromEntries(entries);
}

/**
 * Unread messages per game, all rooms together.
 * @param {import('mongodb').Db} db
 * @param {string} userId
 * @param {string[]} gameIds
 * @returns {Promise<Record<string, number>>}
 */
export async function unreadCounts(db, userId, gameIds) {
  const games = await unreadByRoom(db, userId, gameIds);
  return Object.fromEntries(Object.entries(games).map(([id, rooms]) => [id, Object.values(rooms).reduce((a, b) => a + b, 0)]));
}

/**
 * What kind of image the bytes really are; the type a browser claims can't be trusted.
 * @param {Buffer} b
 */
export function imageType(b) {
  const ascii = (/** @type {number} */ from, /** @type {number} */ to) => b.toString('latin1', from, to);
  if (b.length < 16) return null;
  if (ascii(0, 8) === '\x89PNG\r\n\x1a\n') return 'image/png';
  if (ascii(0, 3) === '\xff\xd8\xff') return 'image/jpeg';
  if (/^GIF8[79]a$/.test(ascii(0, 6))) return 'image/gif';
  if (ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WEBP') return 'image/webp';
  return null;
}
