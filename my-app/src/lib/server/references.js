/**
 * What players may see of the DM's campaign. Everything is hidden until the DM shares it, and then only the
 * name and a text written for the players (`playerText`) are shown: never the description, role, status,
 * benefits, group, location or notes, which may all give things away.
 * Player characters are shared unless the DM hides them, and also show class and level.
 */
import { error } from '@sveltejs/kit';
import { COLLECTIONS, anyIdForm, isEntityType, oid } from './access.js';

export const MAX_REFS = 10;

/** @typedef {import('./access.js').EntityType} EntityType */
/** @typedef {{ type: EntityType, id: string, name: string }} Ref */

const TYPES = /** @type {EntityType[]} */ (Object.keys(COLLECTIONS));

/** @param {EntityType} type */
const sharedFilter = (type) => ({ shared: type === 'player' ? { $ne: false } : true });

/**
 * @param {EntityType} type
 * @param {import('mongodb').Document} e
 */
export const isShared = (type, e) => (type === 'player' ? e.shared !== false : e.shared === true);

/**
 * Everything that can be mentioned. Players only learn about what is shared.
 * @param {import('mongodb').Db} db
 * @param {string} gameId
 * @param {boolean} isDm
 */
export async function listRefs(db, gameId, isDm) {
  const lists = await Promise.all(
    TYPES.map(async (type) => {
      const docs = await db.collection(COLLECTIONS[type])
        .find({ gameId, ...(isDm ? {} : sharedFilter(type)) }, { projection: { name: 1, shared: 1 } })
        .toArray();
      return docs.map((e) => ({ type, id: String(e._id), name: String(e.name), shared: isShared(type, e) }));
    })
  );
  return lists.flat().sort((a, b) => a.name.localeCompare(b.name));
}

/**
 * Check what a message mentions. Something hidden gets the same answer as something that doesn't exist.
 * @param {import('mongodb').Db} db
 * @param {string} gameId
 * @param {unknown} value
 * @param {string} text
 * @returns {Promise<Ref[]>}
 */
export async function resolveRefs(db, gameId, value, text) {
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value) || value.length > MAX_REFS) error(400, `At most ${MAX_REFS} mentions per message`);
  /** @type {Ref[]} */
  const refs = [];
  for (const r of value) {
    const e = await findShared(db, gameId, r?.type, r?.id);
    if (!e) error(400, 'Something you mentioned is not shared with the players');
    if (text.includes(`@${e.name}`) && !refs.some((x) => x.id === String(e._id))) refs.push({ type: r.type, id: String(e._id), name: e.name });
  }
  return refs;
}

/**
 * @param {import('mongodb').Db} db
 * @param {string} gameId
 * @param {unknown} type
 * @param {unknown} id
 * @param {boolean} [includeHidden] only for the DM
 */
async function findShared(db, gameId, type, id, includeHidden = false) {
  if (!isEntityType(type) || typeof id !== 'string' || !/^[0-9a-f]{24}$/.test(id)) return null;
  return db.collection(COLLECTIONS[type]).findOne(
    { _id: oid(id), gameId, ...(includeHidden ? {} : sharedFilter(type)) },
    { projection: { name: 1, shared: 1, playerText: 1, class: 1, level: 1, ownerPlayerId: 1 } }
  );
}

/**
 * The card shown when someone clicks a mention. The DM gets the same card, so they can check what players see.
 * @param {import('mongodb').Db} db
 * @param {string} gameId
 * @param {unknown} type
 * @param {unknown} id
 * @param {boolean} isDm
 */
export async function playerCard(db, gameId, type, id, isDm) {
  const e = await findShared(db, gameId, type, id, isDm);
  if (!e || !isEntityType(type)) error(404, 'This is not shared with the players');
  // Who has an item is only told for player characters: "a known NPC has it" may be the secret
  const holder = type === 'item' && e.ownerPlayerId ? await findShared(db, gameId, 'player', String(e.ownerPlayerId)) : null;
  const carries = type === 'player'
    ? await db.collection('items').find({ gameId, ownerPlayerId: anyIdForm(e._id), ...sharedFilter('item') }, { projection: { name: 1 } }).sort({ name: 1 }).toArray()
    : [];
  return {
    type,
    id: String(e._id),
    name: String(e.name),
    shared: isShared(type, e),
    text: String(e.playerText ?? ''),
    facts: type === 'player' ? [e.class, e.level && `Level ${e.level}`].filter(Boolean).join(' · ') : '',
    holder: holder ? { type: 'player', id: String(holder._id), name: String(holder.name) } : null,
    carries: carries.map((i) => ({ type: 'item', id: String(i._id), name: String(i.name) }))
  };
}
