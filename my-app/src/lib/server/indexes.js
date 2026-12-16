/**
 * Database indexes, created once when the server first connects.
 * createIndex is idempotent, so this is safe to run on every start.
 * Without these, every query scans the whole collection.
 */

/** @type {[string, Record<string, 1 | -1>, import('mongodb').CreateIndexesOptions?][]} */
const INDEXES = [
  // One account per e-mail address (also stops two simultaneous sign-ups creating duplicates)
  ['users', { email: 1 }, { unique: true, name: 'email_unique' }],
  ['games', { ownerId: 1, createdAt: -1 }],
  ['npcs', { gameId: 1 }],
  ['npcs', { sceneId: 1 }],
  ['players', { gameId: 1 }],
  ['items', { gameId: 1 }],
  ['items', { ownerPlayerId: 1 }],
  ['items', { ownerNpcId: 1 }],
  ['items', { sceneId: 1 }],
  ['scenes', { gameId: 1 }],
  ['sessions', { gameId: 1, userId: 1, date: 1, createdAt: 1 }],
  ['notes', { userId: 1, entityId: 1 }],
  ['notes', { entityId: 1, type: 1 }],
  ['sceneMaps', { sceneId: 1 }, { unique: true, name: 'scene_unique' }],
  ['sceneMaps', { gameId: 1 }],
  ['gameMembers', { gameId: 1, joinedAt: 1 }],
  ['games', { inviteCode: 1 }, { unique: true, sparse: true, name: 'invite_unique' }],
  ['gameMembers', { gameId: 1, userId: 1 }, { unique: true, name: 'member_unique' }],
  ['gameMembers', { userId: 1 }],
  // E-mail invitations: one per person and game, deleted by the database when they expire
  ['gameInvitations', { gameId: 1, email: 1 }, { unique: true, name: 'invitation_unique' }],
  ['gameInvitations', { email: 1 }],
  ['gameInvitations', { expiresAt: 1 }, { expireAfterSeconds: 0, name: 'expire' }],
  // Chat: pages of history (_id), changes since the last poll (updatedAt) and unread counts (createdAt)
  ['messages', { gameId: 1, topic: 1, _id: -1 }],
  ['messages', { gameId: 1, updatedAt: 1 }],
  ['messages', { gameId: 1, topic: 1, createdAt: 1 }],
  ['messages', { userId: 1 }],
  ['messages', { 'reactions.userId': 1 }],
  ['chatReads', { gameId: 1, userId: 1 }, { unique: true, name: 'read_unique' }],
  ['chatReads', { userId: 1 }],
  ['chatRooms', { gameId: 1 }],
  ['chatImages', { messageId: 1 }],
  ['chatImages', { gameId: 1 }],
  ['chatImages', { userId: 1 }],
  // Profile pictures: one per person, fetched by their random key
  ['avatars', { userId: 1 }, { unique: true, name: 'avatar_unique' }],
  ['avatars', { key: 1 }],
  ['gameCovers', { gameId: 1 }, { unique: true, name: 'cover_unique' }],
  // Password reset tokens delete themselves when they expire
  ['passwordResets', { expiresAt: 1 }, { expireAfterSeconds: 0, name: 'expire' }],
  ['passwordResets', { tokenHash: 1 }, { unique: true, name: 'token_unique' }]
];

/**
 * @param {import('mongodb').Db} db
 */
export async function ensureIndexes(db) {
  for (const [collection, keys, options] of INDEXES) {
    try {
      await db.collection(collection).createIndex(keys, options ?? {});
    } catch (err) {
      // Don't stop the app over an index; log it so it gets fixed (e.g. duplicate e-mails)
      console.error(`[indexes] could not create ${collection} ${JSON.stringify(keys)}:`, /** @type {Error} */ (err).message);
    }
  }
}
