/**
 * Whole-game operations: export everything that belongs to a game, or delete it all.
 */

const CONTENT = ['scenes', 'npcs', 'players', 'items'];

/**
 * @param {import('mongodb').Db} db
 * @param {import('mongodb').Document} game
 * @param {string} userId
 * @param {{ images?: boolean }} [opts] include the cover and scene map images (base64) – for a full data export
 */
export async function exportGame(db, game, userId, opts = {}) {
  const gameId = String(game._id);
  const sceneProjection = opts.images ? {} : { projection: { image: 0 } };
  const [scenes, npcs, players, items, sessions, maps] = await Promise.all([
    db.collection('scenes').find({ gameId }, sceneProjection).toArray(),
    db.collection('npcs').find({ gameId }).toArray(),
    db.collection('players').find({ gameId }).toArray(),
    db.collection('items').find({ gameId }).toArray(),
    db.collection('sessions').find({ gameId, userId }).sort({ date: 1, createdAt: 1 }).toArray(),
    db.collection('sceneMaps').find({ gameId }).toArray()
  ]);
  const ids = [...scenes, ...npcs, ...players, ...items].map((e) => String(e._id));
  const notes = await db
    .collection('notes')
    .find({ userId, entityId: { $in: ids } }, { projection: { type: 1, entityId: 1, title: 1, text: 1, createdAt: 1 } })
    .toArray();
  const cover = opts.images ? await db.collection('gameCovers').findOne({ gameId }) : null;
  return {
    game, scenes, npcs, players, items, sessions, notes, maps,
    ...(cover ? { cover: { type: cover.type, data: Buffer.from(cover.data.buffer).toString('base64') } } : {})
  };
}

/**
 * Delete a game and everything in it.
 * @param {import('mongodb').Db} db
 * @param {import('mongodb').Document} game
 * @param {string} userId
 */
export async function deleteGame(db, game, userId) {
  const gameId = String(game._id);
  const ids = [];
  for (const c of CONTENT) {
    for (const e of await db.collection(c).find({ gameId }, { projection: { _id: 1 } }).toArray()) ids.push(String(e._id));
  }
  await Promise.all([
    ...CONTENT.map((c) => db.collection(c).deleteMany({ gameId })),
    db.collection('sessions').deleteMany({ gameId }),
    db.collection('sceneMaps').deleteMany({ gameId }),
    db.collection('gameCovers').deleteMany({ gameId }),
    db.collection('gameMembers').deleteMany({ gameId }),
    db.collection('gameInvitations').deleteMany({ gameId }),
    db.collection('messages').deleteMany({ gameId }),
    db.collection('chatReads').deleteMany({ gameId }),
    db.collection('chatRooms').deleteMany({ gameId }),
    db.collection('chatImages').deleteMany({ gameId }),
    db.collection('notes').deleteMany({ userId, entityId: { $in: ids } })
  ]);
  await db.collection('games').deleteOne({ _id: game._id });
}
