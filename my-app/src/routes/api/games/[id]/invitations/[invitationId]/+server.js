import { json, error } from '@sveltejs/kit';
import { getDb } from '$lib/server/db.js';
import { requireUser, requireGame, oid } from '$lib/server/access.js';

/**
 * DELETE — the DM takes an invitation back
 * @type {import('./$types').RequestHandler}
 */
export async function DELETE({ params, locals }) {
  const game = await requireGame(params.id, requireUser(locals));
  const db = await getDb();
  const { deletedCount } = await db.collection('gameInvitations').deleteOne({ _id: oid(params.invitationId), gameId: String(game._id) });
  if (!deletedCount) error(404, 'Invitation not found. It may already have been answered.');
  return json({ success: true });
}
