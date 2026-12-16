import { json, error } from '@sveltejs/kit';
import { getDb } from '$lib/server/db.js';
import { requireUser, requireGame, readJson, oid } from '$lib/server/access.js';
import { INVITATION_DAYS, MAX_PLAYERS, userNames } from '$lib/server/members.js';
import { sendMail } from '$lib/server/mail.js';
import { hit, MINUTE } from '$lib/server/rateLimit.js';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DAY = 24 * 60 * MINUTE;

/**
 * POST /api/games/[id]/invitations — { email }: invite one person. They accept it under "My games".
 * The answer never says whether the address has an account, unless that person already plays here.
 * @type {import('./$types').RequestHandler}
 */
export async function POST({ params, locals, request, url }) {
  const userId = requireUser(locals);
  const game = await requireGame(params.id, userId);
  const body = await readJson(request);
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  if (!EMAIL.test(email) || email.length > 254) error(400, 'Enter a valid email address.');
  if (email === locals.user?.email.toLowerCase()) error(400, "That's your own address. You already run this campaign.");
  hit(`invite-from:${userId}`, 30, 60 * MINUTE);
  // Several DMs together shouldn't be able to flood one inbox either
  hit(`invite-to:${email}`, 5, DAY);

  const db = await getDb();
  const gameId = String(game._id);
  const members = await db.collection('gameMembers').find({ gameId }).toArray();
  const players = await db
    .collection('users')
    .find({ _id: { $in: members.map((m) => oid(m.userId)) } }, { projection: { email: 1 } })
    .toArray();
  if (players.some((p) => p.email.toLowerCase() === email)) error(409, 'That person already plays in this campaign.');

  const invitations = db.collection('gameInvitations');
  if ((await invitations.countDocuments({ gameId })) >= MAX_PLAYERS) error(409, 'Too many open invitations. Cancel some first.');
  const now = new Date();
  const doc = await invitations.findOneAndUpdate(
    { gameId, email },
    { $set: { invitedAt: now, expiresAt: new Date(now.getTime() + INVITATION_DAYS * DAY) } },
    { upsert: true, returnDocument: 'after' }
  );

  const dm = (await userNames(db, [userId])).get(userId) ?? 'A Dungeon Master';
  const emailed = await sendMail({
    to: email,
    subject: `${dm} invited you to a D&D campaign`,
    text: `Hi,\n\n${dm} has invited you to play in "${game.name}" on DnD Session Manager.\n\nSign in, or create an account with this email address (${email}), to answer the invitation:\n${url.origin}/my-games\n\nThe invitation is open for ${INVITATION_DAYS} days. If you don't know the sender you can ignore this e-mail.\n`
  }).catch((err) => {
    // The invitation is saved and shows in the app, so a mail problem shouldn't fail the request
    console.error('[mail] invitation failed', err);
    return false;
  });
  return json({ _id: String(doc?._id), email, emailed }, { status: 201 });
}
