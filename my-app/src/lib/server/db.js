import { MongoClient } from 'mongodb';
// Read at runtime (not baked into the build), so the same build can run with different secrets
import { env } from '$env/dynamic/private';
import { ensureIndexes } from './indexes.js';

/** @type {Promise<import('mongodb').Db> | null} */
let dbPromise = null;

export function getDb() {
  if (!dbPromise) {
    if (!env.MONGODB_URI) throw new Error('MONGODB_URI is not set');
    if (!env.MONGODB_DB) throw new Error('MONGODB_DB is not set');
    const client = new MongoClient(env.MONGODB_URI);
    dbPromise = client.connect().then(async (c) => {
      const db = c.db(env.MONGODB_DB);
      await ensureIndexes(db);
      return db;
    });
    // Allow a retry on the next request if the first connection attempt fails
    dbPromise.catch(() => {
      dbPromise = null;
      client.close().catch(() => {});
    });
  }
  return dbPromise;
}

/** Lightweight connectivity check for the health endpoint */
export async function pingDb() {
  const db = await getDb();
  await db.command({ ping: 1 });
}
