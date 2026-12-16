import { json } from '@sveltejs/kit';
import { requireUser } from '$lib/server/access.js';
import { requireMember } from '$lib/server/members.js';
import { playerCard } from '$lib/server/references.js';

/**
 * GET — what players know about one thing
 * @type {import('./$types').RequestHandler}
 */
export async function GET({ params, locals }) {
  const { db, game, role } = await requireMember(params.id, requireUser(locals));
  return json(await playerCard(db, String(game._id), params.type, params.entityId, role === 'dm'));
}
