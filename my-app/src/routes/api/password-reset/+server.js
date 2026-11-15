import { json, error } from '@sveltejs/kit';
import crypto from 'node:crypto';
import { ObjectId } from 'mongodb';
import { getDb } from '$lib/server/db.js';
import { readJson } from '$lib/server/access.js';
import { sendMail } from '$lib/server/mail.js';
import { passwordProblem, hashPassword } from '$lib/server/passwords.js';
import { hit, clientIp, MINUTE } from '$lib/server/rateLimit.js';

const TOKEN_TTL_MS = 60 * MINUTE;

/** Only a hash of the token is stored, so a database leak doesn't hand out reset links */
const hashToken = (/** @type {string} */ token) => crypto.createHash('sha256').update(token).digest('hex');

/**
 * POST /api/password-reset — { email } → e-mails a one-hour reset link.
 * Always answers the same way, so it can't be used to find out which e-mails have accounts.
 * @type {import('./$types').RequestHandler}
 */
export async function POST(event) {
  const { email } = await readJson(event.request);
  if (typeof email !== 'string' || !email.includes('@') || email.length > 254) error(400, 'Enter your email address');
  const ip = clientIp(event);
  hit(`reset-ip:${ip}`, 10, 60 * MINUTE);
  hit(`reset:${email.toLowerCase()}`, 3, 60 * MINUTE);

  const db = await getDb();
  const user = await db.collection('users').findOne({ email });
  if (user) {
    const token = crypto.randomBytes(32).toString('base64url');
    // One live link per user
    await db.collection('passwordResets').deleteMany({ userId: String(user._id) });
    await db.collection('passwordResets').insertOne({
      userId: String(user._id),
      tokenHash: hashToken(token),
      createdAt: new Date(),
      expiresAt: new Date(Date.now() + TOKEN_TTL_MS)
    });
    const link = `${event.url.origin}/reset-password?token=${token}`;
    await sendMail({
      to: user.email,
      subject: 'Reset your DnD Session Manager password',
      text: `Hi ${user.name || ''},\n\nSomeone (hopefully you) asked to reset the password for your DnD Session Manager account.\n\nChoose a new password here (the link works for one hour):\n${link}\n\nIf you didn't ask for this you can ignore this e-mail; your password stays the same.\n`
    });
  }
  return json({ success: true });
}

/**
 * PUT /api/password-reset — { token, password } → sets the new password
 * @type {import('./$types').RequestHandler}
 */
export async function PUT(event) {
  const { token, password } = await readJson(event.request);
  hit(`reset-use:${clientIp(event)}`, 20, 15 * MINUTE);
  if (typeof token !== 'string' || !token) error(400, 'The reset link is invalid.');
  const problem = passwordProblem(password);
  if (problem) error(400, problem);

  const db = await getDb();
  // Atomically consume the token so a link only works once
  const reset = await db.collection('passwordResets').findOneAndDelete({ tokenHash: hashToken(token), expiresAt: { $gt: new Date() } });
  if (!reset) error(400, 'The reset link is invalid or has expired. Ask for a new one.');

  const result = await db.collection('users').updateOne(
    { _id: new ObjectId(reset.userId) },
    { $set: { password: await hashPassword(password), passwordChangedAt: new Date() } }
  );
  if (!result.matchedCount) error(400, 'The reset link is invalid or has expired. Ask for a new one.');
  return json({ success: true });
}
