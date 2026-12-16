import { json, error } from '@sveltejs/kit';
import crypto from 'node:crypto';
import { getDb } from '$lib/server/db.js';
import { requireUser, oid } from '$lib/server/access.js';
import { readImage } from '$lib/server/image.js';
import { hit, MINUTE } from '$lib/server/rateLimit.js';
import { MAX_AVATAR_BYTES } from '$lib/avatar';

/**
 * PUT /api/account/avatar — set the profile picture; the request body is the image itself.
 * Answers { avatar }, the key it is served under. A new picture always gets a new key.
 * @type {import('./$types').RequestHandler}
 */
export async function PUT({ locals, request }) {
  const userId = requireUser(locals);
  hit(`avatar:${userId}`, 20, 15 * MINUTE);
  const { data, type } = await readImage(request, MAX_AVATAR_BYTES);

  const db = await getDb();
  const avatar = crypto.randomBytes(16).toString('base64url');
  // Saved on the user first, so a deleted account can't get a picture back
  const { matchedCount } = await db.collection('users').updateOne({ _id: oid(userId) }, { $set: { avatar } });
  if (!matchedCount) error(401, 'Unauthorized');
  await db.collection('avatars').updateOne({ userId }, { $set: { key: avatar, type, data, updatedAt: new Date() } }, { upsert: true });
  return json({ avatar });
}

/**
 * DELETE /api/account/avatar — go back to initials
 * @type {import('./$types').RequestHandler}
 */
export async function DELETE({ locals }) {
  const userId = requireUser(locals);
  const db = await getDb();
  await db.collection('users').updateOne({ _id: oid(userId) }, { $unset: { avatar: '' } });
  await db.collection('avatars').deleteOne({ userId });
  return json({ avatar: null });
}
