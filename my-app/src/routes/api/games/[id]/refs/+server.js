import { json, error } from '@sveltejs/kit';
import { requireUser, requireGame, readJson, oid, str, isEntityType, COLLECTIONS } from '$lib/server/access.js';
import { requireMember } from '$lib/server/members.js';
import { getDb } from '$lib/server/db.js';
import { listRefs } from '$lib/server/references.js';

/**
 * GET /api/games/[id]/refs — what can be mentioned in the chat; for players only what the DM has shared
 * @type {import('./$types').RequestHandler}
 */
export async function GET({ params, locals }) {
  const { db, game, role } = await requireMember(params.id, requireUser(locals));
  return json(await listRefs(db, String(game._id), role === 'dm'));
}

/**
 * PATCH — the DM decides what players see: { type, ids: string[], shared?: boolean, text?: string }
 * @type {import('./$types').RequestHandler}
 */
export async function PATCH({ params, locals, request }) {
  const game = await requireGame(params.id, requireUser(locals));
  const { type, ids, shared, text } = await readJson(request);
  if (!isEntityType(type)) error(400, 'Invalid type');
  if (!Array.isArray(ids) || !ids.length || ids.length > 500) error(400, 'ids must be a non-empty array (max 500)');
  /** @type {Record<string, unknown>} */
  const $set = {};
  if (typeof shared === 'boolean') $set.shared = shared;
  if (typeof text === 'string') $set.playerText = str(text, 2000).trim();
  if (!Object.keys($set).length) error(400, 'Nothing to update');
  const db = await getDb();
  const { matchedCount } = await db.collection(COLLECTIONS[type]).updateMany({ _id: { $in: ids.map(oid) }, gameId: String(game._id) }, { $set });
  if (!matchedCount) error(404, 'Not found');
  return json({ success: true, updated: matchedCount });
}
