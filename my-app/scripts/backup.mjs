// Dump every collection to JSON files (Extended JSON, so ObjectIds and dates survive).
//   npm run backup                 → backups/<timestamp>/<collection>.json
//   npm run backup -- --restore backups/2026-11-12T10-00-00   (into an EMPTY database only)
// This is a simple safety net; for production also turn on your host's automatic backups
// (MongoDB Atlas: Backup / snapshots, available on dedicated tiers).
import fs from 'node:fs';
import path from 'node:path';
import { MongoClient, BSON } from 'mongodb';

const { EJSON } = BSON;

const { MONGODB_URI, MONGODB_DB } = process.env;
if (!MONGODB_URI || !MONGODB_DB) {
  console.error('MONGODB_URI and MONGODB_DB must be set (node --env-file=.env scripts/backup.mjs)');
  process.exit(2);
}

const args = process.argv.slice(2);
const client = new MongoClient(MONGODB_URI);
await client.connect();
const db = client.db(MONGODB_DB);

try {
  if (args[0] === '--restore') {
    const dir = args[1];
    if (!dir || !fs.existsSync(dir)) throw new Error('Give the backup folder: --restore backups/<timestamp>');
    for (const file of fs.readdirSync(dir).filter((f) => f.endsWith('.json'))) {
      const name = path.basename(file, '.json');
      if (await db.collection(name).estimatedDocumentCount()) throw new Error(`Collection "${name}" is not empty; refusing to overwrite`);
    }
    for (const file of fs.readdirSync(dir).filter((f) => f.endsWith('.json'))) {
      const name = path.basename(file, '.json');
      const docs = EJSON.parse(fs.readFileSync(path.join(dir, file), 'utf8'));
      if (docs.length) await db.collection(name).insertMany(docs);
      console.log(`restored ${name}: ${docs.length}`);
    }
  } else {
    const dir = path.join('backups', new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19));
    fs.mkdirSync(dir, { recursive: true });
    for (const { name } of await db.listCollections({}, { nameOnly: true }).toArray()) {
      const docs = await db.collection(name).find().toArray();
      fs.writeFileSync(path.join(dir, `${name}.json`), EJSON.stringify(docs, undefined, 0, { relaxed: false }));
      console.log(`${name}: ${docs.length}`);
    }
    console.log(`\nBackup written to ${dir} (it contains password hashes and user data: keep it private)`);
  }
} catch (e) {
  console.error(String(e instanceof Error ? e.message : e));
  process.exitCode = 1;
} finally {
  await client.close();
}
