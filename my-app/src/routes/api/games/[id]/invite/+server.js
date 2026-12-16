import { json } from '@sveltejs/kit';
import { getDb } from '$lib/server/db.js';
import { requireUser, requireGame } from '$lib/server/access.js';
import { newInviteCode } from '$lib/server/members.js';

/**
 * POST /api/games/[id]/invite — create an invite link, or replace it (the old link stops working)
 * @type {import('./$types').RequestHandler}
 */
export async function POST({ params, locals }) {
  const game = await requireGame(params.id, requireUser(locals));
  const inviteCode = newInviteCode();
  await (await getDb()).collection('games').updateOne({ _id: game._id }, { $set: { inviteCode } });
  return json({ inviteCode });
}

/**
 * DELETE /api/games/[id]/invite — turn the link off; players who already joined stay
 * @type {import('./$types').RequestHandler}
 */
export async function DELETE({ params, locals }) {
  const game = await requireGame(params.id, requireUser(locals));
  await (await getDb()).collection('games').updateOne({ _id: game._id }, { $unset: { inviteCode: '' } });
  return json({ inviteCode: null });
}
