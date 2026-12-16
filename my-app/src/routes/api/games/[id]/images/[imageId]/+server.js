import { error } from '@sveltejs/kit';
import { requireUser, oid } from '$lib/server/access.js';
import { requireMember } from '$lib/server/members.js';

/**
 * GET /api/games/[id]/images/[imageId] — an image from the chat, for people in the campaign
 * @type {import('./$types').RequestHandler}
 */
export async function GET({ params, locals }) {
  const { db, game } = await requireMember(params.id, requireUser(locals));
  const image = await db.collection('chatImages').findOne({ _id: oid(params.imageId), gameId: String(game._id) });
  if (!image) error(404, 'Image not found');
  return new Response(new Uint8Array(image.data.buffer), {
    headers: {
      'Content-Type': image.type,
      // An image never changes; a deleted one is no longer linked from anywhere
      'Cache-Control': 'private, max-age=31536000, immutable'
    }
  });
}
