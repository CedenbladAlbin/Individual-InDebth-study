/**
 * Who takes part in a campaign. The owner is the Dungeon Master; players join with an e-mail
 * invitation (`gameInvitations`) or the shared invite link (`games.inviteCode`) and are stored in `gameMembers`. Players only ever get access through requireMember();
 * everything else in the app uses requireGame(), which is for the owner alone.
 */
import { error } from '@sveltejs/kit';
import crypto from 'node:crypto';
import { ObjectId } from 'mongodb';
import { getDb } from './db.js';
import { oid } from './access.js';

export const MAX_PLAYERS = 50;
/** E-mail invitations disappear by themselves after this long */
export const INVITATION_DAYS = 30;

export const newInviteCode = () => crypto.randomBytes(16).toString('base64url');

/**
 * Load a game the user owns or plays in, or fail with 404.
 * Never send the returned game document to a player: it can contain the DM's own notes.
 * @param {unknown} gameId
 * @param {string} userId
 * @returns {Promise<{ db: import('mongodb').Db, game: import('mongodb').WithId<import('mongodb').Document>, role: 'dm' | 'player' }>}
 */
export async function requireMember(gameId, userId) {
  const _id = oid(gameId);
  const db = await getDb();
  const game = await db.collection('games').findOne({ _id });
  if (game?.ownerId === userId) return { db, game, role: 'dm' };
  if (game && (await db.collection('gameMembers').findOne({ gameId: String(_id), userId }))) {
    return { db, game, role: 'player' };
  }
  error(404, 'Game not found');
}

/**
 * Names and profile pictures by user id. Looked up rather than stored, so a change shows everywhere.
 * @param {import('mongodb').Db} db
 * @param {string[]} userIds
 * @returns {Promise<Map<string, { name: string, avatar: string | null }>>}
 */
export async function userProfiles(db, userIds) {
  const ids = [...new Set(userIds)].filter((id) => ObjectId.isValid(id)).map((id) => new ObjectId(id));
  const users = await db.collection('users').find({ _id: { $in: ids } }, { projection: { name: 1, avatar: 1 } }).toArray();
  return new Map(users.map((u) => [String(u._id), { name: String(u.name || 'Unnamed'), avatar: u.avatar ?? null }]));
}

/**
 * @param {import('mongodb').Db} db
 * @param {string[]} userIds
 * @returns {Promise<Map<string, string>>}
 */
export async function userNames(db, userIds) {
  return new Map([...(await userProfiles(db, userIds))].map(([id, p]) => [id, p.name]));
}

/**
 * The people in a campaign, DM first. Names and pictures only, never e-mail addresses.
 * @param {import('mongodb').Db} db
 * @param {import('mongodb').Document} game
 */
export async function listPeople(db, game) {
  const members = await db.collection('gameMembers').find({ gameId: String(game._id) }).sort({ joinedAt: 1 }).toArray();
  const profiles = await userProfiles(db, [game.ownerId, ...members.map((m) => m.userId)]);
  const dm = profiles.get(game.ownerId);
  return {
    dm: dm?.name ?? 'Dungeon Master',
    dmId: String(game.ownerId),
    dmAvatar: dm?.avatar ?? null,
    players: members.map((m) => {
      const p = profiles.get(m.userId);
      return { userId: String(m.userId), name: p?.name ?? 'Unknown player', avatar: p?.avatar ?? null };
    })
  };
}

/**
 * Make the user a player in the game. Joining twice, or as the DM, changes nothing.
 * @param {import('mongodb').Db} db
 * @param {import('mongodb').Document} game
 * @param {{ id: string, email: string }} user
 * @returns {Promise<{ gameId: string, role: 'dm' | 'player' }>}
 */
export async function joinGame(db, game, user) {
  const gameId = String(game._id);
  const userId = user.id;
  if (game.ownerId === userId) return { gameId, role: 'dm' };

  const members = db.collection('gameMembers');
  if (!(await members.findOne({ gameId, userId }))) {
    if ((await members.countDocuments({ gameId })) >= MAX_PLAYERS) error(409, 'This campaign is full.');
    const now = new Date();
    await members.updateOne({ gameId, userId }, { $setOnInsert: { joinedAt: now } }, { upsert: true });
    // Earlier messages can be read, but don't count as unread
    await db.collection('chatReads').updateOne({ gameId, userId }, { $max: { at: now } }, { upsert: true });
  }
  // However they joined, an open invitation has been answered
  await db.collection('gameInvitations').deleteOne({ gameId, email: user.email.toLowerCase() });
  return { gameId, role: 'player' };
}

/**
 * @param {string} code
 */
export async function findInvite(code) {
  const db = await getDb();
  const game = code ? await db.collection('games').findOne({ inviteCode: code }) : null;
  return { db, game };
}
