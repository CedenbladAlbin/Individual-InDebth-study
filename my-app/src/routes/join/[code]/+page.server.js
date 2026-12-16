import { error, redirect } from '@sveltejs/kit';
import { findInvite, userNames } from '$lib/server/members.js';
import { hit, clientIp, MINUTE } from '$lib/server/rateLimit.js';

/** @type {import('./$types').PageServerLoad} */
export async function load(event) {
  const { params, locals } = event;
  hit(`invite:${clientIp(event)}`, 60, 15 * MINUTE);
  const { db, game } = await findInvite(params.code);
  if (!game) error(410, 'This invite link is no longer valid. Ask your DM for a new one.');

  const gameId = String(game._id);
  if (locals.userId === game.ownerId) redirect(303, `/game/${gameId}/chat`);
  if (locals.userId && (await db.collection('gameMembers').findOne({ gameId, userId: locals.userId }))) {
    redirect(303, `/play/${gameId}`);
  }
  const names = await userNames(db, [game.ownerId]);
  return { code: params.code, gameName: String(game.name), dm: names.get(game.ownerId) ?? 'your DM' };
}
