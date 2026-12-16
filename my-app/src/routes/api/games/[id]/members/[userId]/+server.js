import { json, error } from '@sveltejs/kit';
import { requireUser } from '$lib/server/access.js';
import { requireMember, newInviteCode } from '$lib/server/members.js';

/**
 * DELETE /api/games/[id]/members/[userId] — the DM removes a player, or a player leaves ("me").
 * @type {import('./$types').RequestHandler}
 */
export async function DELETE({ params, locals }) {
  const me = requireUser(locals);
  const { db, game, role } = await requireMember(params.id, me);
  const target = params.userId === 'me' ? me : params.userId;
  if (role !== 'dm' && target !== me) error(403, 'Only the DM can remove players');

  const gameId = String(game._id);
  const { deletedCount } = await db.collection('gameMembers').deleteOne({ gameId, userId: target });
  if (!deletedCount) error(404, 'Player not found');
  await db.collection('chatReads').deleteOne({ gameId, userId: target });

  // A removed player may still have the old link, so replace it
  let inviteCode = game.inviteCode ?? null;
  if (role === 'dm' && inviteCode) {
    inviteCode = newInviteCode();
    await db.collection('games').updateOne({ _id: game._id }, { $set: { inviteCode } });
  }
  return json(role === 'dm' ? { success: true, inviteCode } : { success: true });
}
