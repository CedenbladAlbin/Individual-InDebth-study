import { json, error } from '@sveltejs/kit';
import { requireUser, oid } from '$lib/server/access.js';
import { requireMember } from '$lib/server/members.js';

/**
 * DELETE — your own message. Nobody can delete someone else's, not even the DM. The text and images are
 * erased; an empty marker stays so that other open chats find out about it.
 * @type {import('./$types').RequestHandler}
 */
export async function DELETE({ params, locals }) {
  const userId = requireUser(locals);
  const { db, game } = await requireMember(params.id, userId);
  const _id = oid(params.messageId);
  const { matchedCount } = await db.collection('messages').updateOne(
    { _id, gameId: String(game._id), userId, deleted: { $ne: true } },
    { $set: { deleted: true, text: '', reactions: [], updatedAt: new Date() }, $unset: { images: '', refs: '', poll: '' } }
  );
  if (!matchedCount) error(404, 'Message not found');
  await db.collection('chatImages').deleteMany({ messageId: String(_id) });
  return json({ success: true });
}
