import { json } from '@sveltejs/kit';
import { getDb } from '$lib/server/db.js';
import { requireUser, requireGame, readJson } from '$lib/server/access.js';
import { sessionDate } from '$lib/server/schedule.js';

/**
 * PUT — { at }: the DM sets when the next session starts
 * @type {import('./$types').RequestHandler}
 */
export async function PUT({ params, locals, request }) {
  const game = await requireGame(params.id, requireUser(locals));
  const at = sessionDate((await readJson(request)).at);
  await (await getDb()).collection('games').updateOne({ _id: game._id }, { $set: { nextSession: { at } } });
  return json({ at });
}

/**
 * DELETE — no session planned. A poll whose date was chosen opens again.
 * @type {import('./$types').RequestHandler}
 */
export async function DELETE({ params, locals }) {
  const game = await requireGame(params.id, requireUser(locals));
  const db = await getDb();
  await db.collection('games').updateOne({ _id: game._id }, { $unset: { nextSession: '' } });
  if (game.nextSession?.messageId) {
    await db.collection('messages').updateOne(
      { _id: game.nextSession.messageId, gameId: String(game._id), poll: { $exists: true } },
      { $set: { 'poll.chosen': null, updatedAt: new Date() } }
    );
  }
  return json({ at: null });
}
