import { json, error } from '@sveltejs/kit';
import { ObjectId } from 'mongodb';
import { requireUser, readJson, oid } from '$lib/server/access.js';
import { requireMember } from '$lib/server/members.js';
import { presentMessages, listRooms, requireRoom, unreadByRoom, imageType } from '$lib/server/chat.js';
import { resolveRefs } from '$lib/server/references.js';
import { pollFrom, nextSessionOf } from '$lib/server/schedule.js';
import { hit, MINUTE } from '$lib/server/rateLimit.js';
import { MAX_MESSAGE, MAX_IMAGES, MAX_IMAGE_BYTES } from '$lib/chat/shared';

const PAGE = 50;
const MAX_CHANGES = 200;
/** Polls overlap a little, so a message saved while another poll was running isn't missed */
const OVERLAP_MS = 3000;

/**
 * GET /api/games/[id]/messages?room=<room> — the newest messages in a room, oldest first.
 *   &before=<message id>  the page before that message
 *   &since=<cursor>       everything new, changed or deleted since an earlier answer's `cursor`
 * The answer also lists the rooms, and the unread messages per room when they may have changed.
 * @type {import('./$types').RequestHandler}
 */
export async function GET({ params, locals, url }) {
  const userId = requireUser(locals);
  const { db, game } = await requireMember(params.id, userId);
  const gameId = String(game._id);
  const topic = await requireRoom(db, gameId, url.searchParams.get('room') ?? 'general');
  const messages = db.collection('messages');
  let cursor = new Date(Date.now() - OVERLAP_MS);
  const unread = async () => (await unreadByRoom(db, userId, [gameId]))[gameId];

  const since = url.searchParams.get('since');
  if (since) {
    const from = new Date(since);
    if (Number.isNaN(from.getTime())) error(400, 'Invalid cursor');
    // Looks at every room, to know whether the unread counters need an update
    const docs = await messages.find({ gameId, updatedAt: { $gte: from } }).sort({ updatedAt: 1 }).limit(MAX_CHANGES).toArray();
    if (docs.length === MAX_CHANGES) cursor = docs[docs.length - 1].updatedAt;
    return json({
      messages: await presentMessages(db, game, docs.filter((d) => d.topic === topic), userId),
      cursor,
      rooms: await listRooms(db, game, userId),
      nextSession: nextSessionOf(game),
      ...(docs.length ? { unread: await unread() } : {})
    });
  }

  const before = url.searchParams.get('before');
  const docs = await messages
    .find({ gameId, topic, deleted: { $ne: true }, ...(before ? { _id: { $lt: oid(before) } } : {}) })
    .sort({ _id: -1 })
    .limit(PAGE + 1)
    .toArray();
  return json({
    messages: await presentMessages(db, game, docs.slice(0, PAGE).reverse(), userId),
    cursor,
    hasMore: docs.length > PAGE,
    rooms: await listRooms(db, game, userId),
    nextSession: nextSessionOf(game),
    unread: await unread()
  });
}

/**
 * POST /api/games/[id]/messages — JSON { text, room, refs?, poll? }, or multipart/form-data with text, room,
 * `refs` (as JSON), `image` files and a `size` ("<width>x<height>") per image.
 *   refs: [{ type, id }] mentioned in the text as "@Name"
 *   poll: { dates: [ISO date, …] } asks who can play when
 * @type {import('./$types').RequestHandler}
 */
export async function POST({ params, locals, request }) {
  const userId = requireUser(locals);
  const { db, game } = await requireMember(params.id, userId);
  const gameId = String(game._id);

  /** @type {Record<string, any>} */
  let body;
  /** @type {File[]} */
  let files = [];
  /** @type {string[]} */
  let sizes = [];
  if (request.headers.get('content-type')?.startsWith('multipart/form-data')) {
    let form;
    try {
      form = await request.formData();
    } catch {
      // Also reached when the server's BODY_SIZE_LIMIT (adapter-node, default 512 KB) is too low
      error(413, 'The images are too large');
    }
    body = { text: form.get('text'), room: form.get('room') };
    try {
      body.refs = JSON.parse(String(form.get('refs') ?? '[]'));
    } catch {
      error(400, 'Invalid mentions');
    }
    for (const f of form.getAll('image')) if (typeof f !== 'string') files.push(f);
    sizes = form.getAll('size').map(String);
  } else body = await readJson(request);

  const text = typeof body.text === 'string' ? body.text.trim() : '';
  if (!text && !files.length && !body.poll) error(400, 'Write a message first');
  if (text.length > MAX_MESSAGE) error(400, `Messages can be at most ${MAX_MESSAGE} characters`);
  if (files.length > MAX_IMAGES) error(400, `At most ${MAX_IMAGES} images per message`);
  if (files.reduce((sum, f) => sum + f.size, 0) > MAX_IMAGE_BYTES) error(413, 'The images are too large (max 5 MB together)');
  const topic = await requireRoom(db, gameId, body.room);
  const poll = body.poll ? pollFrom(body.poll) : null;
  const refs = await resolveRefs(db, gameId, body.refs, text);
  hit(`chat:${userId}`, 30, MINUTE);

  const now = new Date();
  const _id = new ObjectId();
  const images = await Promise.all(
    files.map(async (file, i) => {
      const data = Buffer.from(await file.arrayBuffer());
      const type = imageType(data);
      if (!type) error(415, 'Only PNG, JPEG, GIF and WebP images can be sent');
      // Only used to reserve space in the page before the image has loaded
      const [width = 0, height = 0] = (sizes[i] ?? '').split('x').map((n) => Math.min(10000, Math.max(0, parseInt(n, 10) || 0)));
      return { _id: new ObjectId(), gameId, userId, messageId: String(_id), type, data, width, height, createdAt: now };
    })
  );
  if (images.length) {
    // Pictures fill the database much faster than text
    images.forEach(() => hit(`chat-image:${userId}`, 150, 24 * 60 * MINUTE));
    await db.collection('chatImages').insertMany(images);
  }
  const doc = {
    _id, gameId, userId, topic, text, reactions: [], createdAt: now, updatedAt: now,
    ...(images.length ? { images: images.map((i) => ({ id: String(i._id), width: i.width, height: i.height })) } : {}),
    ...(refs.length ? { refs } : {}),
    ...(poll ? { poll } : {})
  };
  await db.collection('messages').insertOne(doc);
  return json((await presentMessages(db, game, [doc], userId))[0], { status: 201 });
}
