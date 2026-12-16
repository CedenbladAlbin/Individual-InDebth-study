import { json, error } from '@sveltejs/kit';
import { requireUser, readJson, oid } from '$lib/server/access.js';
import { requireMember } from '$lib/server/members.js';
import { presentMessages } from '$lib/server/chat.js';
import { hit, MINUTE } from '$lib/server/rateLimit.js';
import { isEmoji } from '$lib/chat/shared';

/** Different emojis on one message */
const MAX_REACTIONS = 20;

/**
 * PUT — { emoji, on } adds or removes your reaction
 * @type {import('./$types').RequestHandler}
 */
export async function PUT({ params, locals, request }) {
  const userId = requireUser(locals);
  const { db, game } = await requireMember(params.id, userId);
  const { emoji, on } = await readJson(request);
  if (!isEmoji(emoji)) error(400, 'Reactions must be a single emoji');
  hit(`react:${userId}`, 60, MINUTE);

  const _id = oid(params.messageId);
  const gameId = String(game._id);
  if (on) {
    const used = await db.collection('messages').distinct('reactions.emoji', { _id, gameId });
    if (used.length >= MAX_REACTIONS && !used.includes(emoji)) error(409, 'This message has no room for more kinds of reactions');
  }
  const reaction = { emoji, userId };
  const $set = { updatedAt: new Date() };
  const doc = await db.collection('messages').findOneAndUpdate(
    { _id, gameId, deleted: { $ne: true } },
    on ? { $addToSet: { reactions: reaction }, $set } : { $pull: /** @type {any} */ ({ reactions: reaction }), $set },
    { returnDocument: 'after' }
  );
  if (!doc) error(404, 'Message not found');
  return json((await presentMessages(db, game, [doc], userId))[0]);
}
