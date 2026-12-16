import { json, error } from '@sveltejs/kit';
import crypto from 'node:crypto';
import { getDb } from '$lib/server/db.js';
import { requireUser, requireGame } from '$lib/server/access.js';
import { requireMember } from '$lib/server/members.js';
import { readImage } from '$lib/server/image.js';
import { hit, MINUTE } from '$lib/server/rateLimit.js';
import { MAX_COVER_BYTES } from '$lib/cover';

/**
 * GET /api/games/[id]/cover?v=<games.cover> — the campaign's cover picture, for the DM and the players
 * @type {import('./$types').RequestHandler}
 */
export async function GET({ params, locals }) {
  const { db, game } = await requireMember(params.id, requireUser(locals));
  const cover = await db.collection('gameCovers').findOne({ gameId: String(game._id) });
  if (!cover) error(404, 'Picture not found');
  return new Response(new Uint8Array(cover.data.buffer), {
    headers: {
      'Content-Type': cover.type,
      // A changed picture gets a new ?v=
      'Cache-Control': 'private, max-age=31536000, immutable'
    }
  });
}

/**
 * PUT /api/games/[id]/cover — set the cover; the request body is the image itself. Answers { cover }.
 * @type {import('./$types').RequestHandler}
 */
export async function PUT({ params, locals, request }) {
  const userId = requireUser(locals);
  const game = await requireGame(params.id, userId);
  hit(`cover:${userId}`, 30, 15 * MINUTE);
  const { data, type } = await readImage(request, MAX_COVER_BYTES);
  const db = await getDb();
  const cover = crypto.randomBytes(8).toString('base64url');
  await db.collection('gameCovers').updateOne({ gameId: String(game._id) }, { $set: { type, data, updatedAt: new Date() } }, { upsert: true });
  await db.collection('games').updateOne({ _id: game._id }, { $set: { cover } });
  return json({ cover });
}

/**
 * DELETE /api/games/[id]/cover — remove the cover
 * @type {import('./$types').RequestHandler}
 */
export async function DELETE({ params, locals }) {
  const game = await requireGame(params.id, requireUser(locals));
  const db = await getDb();
  await db.collection('games').updateOne({ _id: game._id }, { $unset: { cover: '' } });
  await db.collection('gameCovers').deleteOne({ gameId: String(game._id) });
  return json({ cover: null });
}
