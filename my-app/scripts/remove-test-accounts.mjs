// Remove test / demo accounts and everything they own, e.g. before going live.
//   npm run cleanup:test-accounts                 → dry run: only lists what would be removed
//   npm run cleanup:test-accounts -- --yes        → actually deletes
//   ... -- --email someone@example.com --yes      → a specific account (repeatable)
// By default it targets Test@test.test and the throw-away users the API tests create (@example.test).
import { MongoClient } from 'mongodb';

const { MONGODB_URI, MONGODB_DB } = process.env;
if (!MONGODB_URI || !MONGODB_DB) {
  console.error('MONGODB_URI and MONGODB_DB must be set (node --env-file=.env scripts/remove-test-accounts.mjs)');
  process.exit(2);
}

const args = process.argv.slice(2);
const apply = args.includes('--yes');
const emails = args.flatMap((a, i) => (a === '--email' && args[i + 1] ? [args[i + 1]] : []));
const filter = emails.length
  ? { email: { $in: emails } }
  : { $or: [{ email: 'Test@test.test' }, { email: /@example\.test$/i }] };

const client = new MongoClient(MONGODB_URI);
await client.connect();
const db = client.db(MONGODB_DB);
try {
  const users = await db.collection('users').find(filter, { projection: { email: 1 } }).toArray();
  if (!users.length) console.log('No matching accounts.');
  for (const user of users) {
    const userId = String(user._id);
    const gameIds = (await db.collection('games').find({ ownerId: userId }, { projection: { _id: 1 } }).toArray()).map((g) => String(g._id));
    const counts = {};
    for (const c of ['scenes', 'npcs', 'players', 'items', 'sessions', 'sceneMaps', 'gameMembers', 'gameInvitations', 'messages', 'chatReads', 'chatRooms', 'chatImages', 'gameCovers']) counts[c] = await db.collection(c).countDocuments({ gameId: { $in: gameIds } });
    counts.notes = await db.collection('notes').countDocuments({ userId });
    console.log(`${apply ? 'Deleting' : 'Would delete'} ${user.email}: ${gameIds.length} games, ${JSON.stringify(counts)}`);
    if (!apply) continue;
    for (const c of ['scenes', 'npcs', 'players', 'items', 'sessions', 'sceneMaps', 'gameMembers', 'gameInvitations', 'messages', 'chatReads', 'chatRooms', 'chatImages', 'gameCovers']) await db.collection(c).deleteMany({ gameId: { $in: gameIds } });
    await db.collection('sessions').deleteMany({ userId });
    await db.collection('notes').deleteMany({ userId });
    for (const c of ['gameMembers', 'messages', 'chatReads', 'chatImages']) await db.collection(c).deleteMany({ userId });
    await db.collection('gameInvitations').deleteMany({ email: user.email.toLowerCase() });
    await db.collection('messages').updateMany({ 'reactions.userId': userId }, { $pull: { reactions: { userId } } });
    await db.collection('avatars').deleteMany({ userId });
    await db.collection('passwordResets').deleteMany({ userId });
    await db.collection('games').deleteMany({ ownerId: userId });
    await db.collection('users').deleteOne({ _id: user._id });
  }
  if (!apply && users.length) console.log('\nDry run. Add --yes to delete.');
} finally {
  await client.close();
}
