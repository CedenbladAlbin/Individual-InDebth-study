import { json, error } from '@sveltejs/kit';
import { getDb } from '$lib/server/db.js';
import { requireUser, oid } from '$lib/server/access.js';
import { joinGame } from '$lib/server/members.js';

/**
 * Load an open invitation sent to the signed-in user's address, or fail with 404.
 * @param {string} id
 * @param {App.Locals} locals
 */
async function myInvitation(id, locals) {
  requireUser(locals);
  const db = await getDb();
  const invitation = await db.collection('gameInvitations').findOne({
    _id: oid(id),
    email: locals.user?.email.toLowerCase(),
    expiresAt: { $gt: new Date() }
  });
  if (!invitation) error(404, 'This invitation is no longer open.');
  return { db, invitation };
}

/**
 * POST /api/invitations/[id] — accept and join the campaign
 * @type {import('./$types').RequestHandler}
 */
export async function POST({ params, locals }) {
  const { db, invitation } = await myInvitation(params.id, locals);
  const game = await db.collection('games').findOne({ _id: oid(invitation.gameId) });
  if (!game) error(404, 'This campaign no longer exists.');
  return json(await joinGame(db, game, /** @type {NonNullable<App.Locals['user']>} */ (locals.user)));
}

/**
 * DELETE /api/invitations/[id] — decline
 * @type {import('./$types').RequestHandler}
 */
export async function DELETE({ params, locals }) {
  const { db, invitation } = await myInvitation(params.id, locals);
  await db.collection('gameInvitations').deleteOne({ _id: invitation._id });
  return json({ success: true });
}
