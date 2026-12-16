import { error } from '@sveltejs/kit';
import { getDb } from '$lib/server/db.js';
import { requireUser } from '$lib/server/access.js';

/**
 * GET /api/avatars/[key] — a profile picture. The key can't be guessed and is only given to people
 * who share a campaign with its owner.
 * @type {import('./$types').RequestHandler}
 */
export async function GET({ params, locals }) {
  requireUser(locals);
  const db = await getDb();
  const picture = await db.collection('avatars').findOne({ key: params.key });
  if (!picture) error(404, 'Picture not found');
  return new Response(new Uint8Array(picture.data.buffer), {
    headers: {
      'Content-Type': picture.type,
      // A changed picture gets a new key
      'Cache-Control': 'private, max-age=31536000, immutable'
    }
  });
}
