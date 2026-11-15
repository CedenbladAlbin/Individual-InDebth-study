import { json } from '@sveltejs/kit';
import { getDb } from '$lib/server/db.js';
import { requireUser, requireGame } from '$lib/server/access.js';
import { exportGame } from '$lib/server/gameData.js';

/**
 * GET /api/games/[id]/export — everything in one campaign (the user's own data only),
 * used to build a context pack for an external AI chat. Scene images are left out.
 * @type {import('./$types').RequestHandler}
 */
export async function GET({ params, locals }) {
  const userId = requireUser(locals);
  const game = await requireGame(params.id, userId);
  const db = await getDb();
  const { maps, ...data } = await exportGame(db, game, userId);
  return json(data);
}
