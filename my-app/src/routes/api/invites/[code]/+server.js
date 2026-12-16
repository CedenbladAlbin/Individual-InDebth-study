import { json, error } from '@sveltejs/kit';
import { requireUser } from '$lib/server/access.js';
import { findInvite, joinGame } from '$lib/server/members.js';
import { hit, MINUTE } from '$lib/server/rateLimit.js';

/**
 * POST /api/invites/[code] — join the campaign as a player with the shared link. Joining twice is harmless.
 * @type {import('./$types').RequestHandler}
 */
export async function POST({ params, locals }) {
  const userId = requireUser(locals);
  hit(`join:${userId}`, 20, 15 * MINUTE);
  const { db, game } = await findInvite(params.code);
  if (!game) error(404, 'This invite link is no longer valid. Ask your DM for a new one.');
  return json(await joinGame(db, game, /** @type {NonNullable<App.Locals['user']>} */ (locals.user)));
}
