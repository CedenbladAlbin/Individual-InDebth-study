import { json, error } from '@sveltejs/kit';
import { requireUser, requireGame, readJson, oid } from '$lib/server/access.js';
import { getDb } from '$lib/server/db.js';
import { requireMember } from '$lib/server/members.js';
import { presentMessages } from '$lib/server/chat.js';
import { sessionDate } from '$lib/server/schedule.js';
import { hit, MINUTE } from '$lib/server/rateLimit.js';
import { ANSWERS } from '$lib/chat/shared';

/**
 * PUT — { option, answer: 'yes' | 'maybe' | 'no' | null }: your answer for one date
 * @type {import('./$types').RequestHandler}
 */
export async function PUT({ params, locals, request }) {
  const userId = requireUser(locals);
  const { db, game } = await requireMember(params.id, userId);
  const { option, answer } = await readJson(request);
  if (answer !== null && !ANSWERS.includes(answer)) error(400, 'Unknown answer');
  hit(`poll:${userId}`, 120, MINUTE);
  // The option must exist: that also keeps anything odd out of the field name below
  if (typeof option !== 'string' || !/^o\d$/.test(option)) error(400, 'Unknown date');
  const field = `poll.votes.${userId}.${option}`;
  const doc = await db.collection('messages').findOneAndUpdate(
    { _id: oid(params.messageId), gameId: String(game._id), deleted: { $ne: true }, 'poll.options.id': option, 'poll.chosen': null },
    { $set: { updatedAt: new Date(), ...(answer ? { [field]: answer } : {}) }, ...(answer ? {} : { $unset: { [field]: '' } }) },
    { returnDocument: 'after' }
  );
  if (!doc) error(409, 'This poll is closed');
  return json((await presentMessages(db, game, [doc], userId))[0]);
}

/**
 * POST — { option }: the DM picks the date. It becomes the campaign's next session.
 * @type {import('./$types').RequestHandler}
 */
export async function POST({ params, locals, request }) {
  const userId = requireUser(locals);
  const game = await requireGame(params.id, userId);
  const db = await getDb();
  const { option } = await readJson(request);
  const messages = db.collection('messages');
  const _id = oid(params.messageId);
  const found = await messages.findOne({ _id, gameId: String(game._id), deleted: { $ne: true } });
  const date = found?.poll?.options.find((/** @type {any} */ o) => o.id === option);
  if (!date) error(404, 'Poll not found');
  const at = sessionDate(date.at.toISOString());
  const doc = await messages.findOneAndUpdate({ _id }, { $set: { 'poll.chosen': date.id, updatedAt: new Date() } }, { returnDocument: 'after' });
  if (!doc) error(404, 'Poll not found');
  await db.collection('games').updateOne({ _id: game._id }, { $set: { nextSession: { at, messageId: _id } } });
  return json({ message: (await presentMessages(db, game, [doc], userId))[0], nextSession: at });
}
