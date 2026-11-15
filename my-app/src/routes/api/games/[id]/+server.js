import { json, error } from '@sveltejs/kit';
import { getDb } from '$lib/server/db.js';
import { requireUser, requireGame, readJson, str } from '$lib/server/access.js';
import { deleteGame } from '$lib/server/gameData.js';

/** @type {import('./$types').RequestHandler} */
export async function GET({ params, locals }) {
  const userId = requireUser(locals);
  return json(await requireGame(params.id, userId));
}

/**
 * PATCH /api/games/[id] — rename or change the description
 * @type {import('./$types').RequestHandler}
 */
export async function PATCH({ params, locals, request }) {
  const userId = requireUser(locals);
  const game = await requireGame(params.id, userId);
  const body = await readJson(request);
  /** @type {Record<string, string>} */
  const $set = {};
  if (body.name !== undefined) {
    const name = str(body.name, 200).trim();
    if (!name) error(400, 'Name is required');
    $set.name = name;
  }
  if (body.description !== undefined) $set.description = str(body.description, 5000);
  if (!Object.keys($set).length) error(400, 'Nothing to update');
  const db = await getDb();
  await db.collection('games').updateOne({ _id: game._id }, { $set });
  return json({ ...game, ...$set });
}

/**
 * DELETE /api/games/[id] — delete the game and everything in it
 * @type {import('./$types').RequestHandler}
 */
export async function DELETE({ params, locals }) {
  const userId = requireUser(locals);
  const game = await requireGame(params.id, userId);
  await deleteGame(await getDb(), game, userId);
  return json({ success: true });
}
