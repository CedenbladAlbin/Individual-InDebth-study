import { requireUser, requireGame } from '$lib/server/access.js';

/** @type {import('./$types').PageServerLoad} */
export async function load({ params, locals }) {
  const game = await requireGame(params.id, requireUser(locals));
  return { gameId: String(game._id), gameName: String(game.name) };
}
