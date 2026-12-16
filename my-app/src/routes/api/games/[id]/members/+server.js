import { json } from '@sveltejs/kit';
import { requireUser } from '$lib/server/access.js';
import { requireMember, listPeople } from '$lib/server/members.js';

/**
 * GET /api/games/[id]/members — who is in the campaign. Only the DM gets the invite code and open invitations.
 * @type {import('./$types').RequestHandler}
 */
export async function GET({ params, locals }) {
  const userId = requireUser(locals);
  const { db, game, role } = await requireMember(params.id, userId);
  const people = { ...(await listPeople(db, game)), me: userId };
  if (role !== 'dm') return json(people);
  const open = await db
    .collection('gameInvitations')
    .find({ gameId: String(game._id), expiresAt: { $gt: new Date() } }, { projection: { email: 1 } })
    .sort({ invitedAt: 1 })
    .toArray();
  return json({
    ...people,
    inviteCode: game.inviteCode ?? null,
    invitations: open.map((i) => ({ _id: String(i._id), email: i.email }))
  });
}
