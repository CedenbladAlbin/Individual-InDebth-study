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
