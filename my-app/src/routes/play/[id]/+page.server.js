import { redirect } from '@sveltejs/kit';
import { requireUser } from '$lib/server/access.js';
import { requireMember } from '$lib/server/members.js';

/**
 * The player's side of a campaign. Only the name is sent: the description may hold the DM's secrets.
 * @type {import('./$types').PageServerLoad}
 */
export async function load({ params, locals }) {
  const { game, role } = await requireMember(params.id, requireUser(locals));
  if (role === 'dm') redirect(303, `/game/${params.id}/chat`);
  return { gameId: String(game._id), gameName: String(game.name) };
}
