// API end-to-end test against a running server (npm run build && node build, or npm run dev).
// Creates two throw-away users and removes everything they made afterwards.
//   npm run test:api                         (reads .env, server on http://localhost:3000)
//   BASE_URL=http://localhost:5173 npm run test:api
// The sign-up rate limit (10 per hour per IP) means you can run it about twice an hour against the same server.
import { MongoClient, ObjectId } from 'mongodb';

const B = (process.env.BASE_URL || 'http://localhost:3000').replace(/\/$/, '');
const env = process.env;
if (!env.MONGODB_URI || !env.MONGODB_DB) {
  console.error('MONGODB_URI and MONGODB_DB must be set (node --env-file=.env ...)');
  process.exit(2);
}

let pass = 0, fail = 0;
const ok = (cond, name, extra = '') => {
  if (cond) { pass++; console.log('  PASS', name); }
  else { fail++; console.log('  FAIL', name, extra); }
};
async function req(method, url, { token, body, form } = {}) {
  const headers = { Origin: B };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const res = await fetch(B + url, { method, headers, body: form ?? (body !== undefined ? JSON.stringify(body) : undefined) });
  const text = await res.text();
  let data; try { data = JSON.parse(text); } catch { data = text; }
  return { status: res.status, data };
}
const content = async (t, type, gameId) => (await req('GET', `/api/game-content?${type}=1&gameId=${gameId}`, { token: t })).data;
const find = (list, id) => list.find(x => x._id === id);

const run = Date.now().toString(36);
const emails = [`e2e-a-${run}@example.test`, `e2e-b-${run}@example.test`, `e2e-c-${run}@example.test`];
const client = new MongoClient(env.MONGODB_URI);
await client.connect();
const db = client.db(env.MONGODB_DB);

try {
  console.log('Auth');
  ok((await req('POST', '/api/signup', { body: { email: emails[0], password: 'short', name: 'A' } })).status === 400, 'signup rejects short password');
  for (const [i, e] of emails.slice(0, 2).entries()) {
    ok((await req('POST', '/api/signup', { body: { email: e, password: 'testpassword123', name: 'User' + i } })).status === 201, `signup user ${'AB'[i]}`);
  }
  ok((await req('POST', '/api/signup', { body: { email: emails[0], password: 'testpassword123', name: 'A' } })).status === 409, 'signup rejects duplicate email');
  ok((await req('POST', '/api/login', { body: { email: emails[0], password: 'wrongpassword' } })).status === 401, 'login rejects wrong password');
  const la = await req('POST', '/api/login', { body: { email: emails[0], password: 'testpassword123' } });
  const lb = await req('POST', '/api/login', { body: { email: emails[1], password: 'testpassword123' } });
  ok(la.status === 200 && la.data.token, 'login A');
  ok(lb.status === 200 && lb.data.token, 'login B');
  const A = la.data.token, Bt = lb.data.token;
  const pw = await db.collection('users').findOne({ email: emails[0] });
  ok(pw && pw.password.startsWith('$2') && pw.password !== 'testpassword123', 'password stored as bcrypt hash');

  console.log('Games');
  const g = await req('POST', '/api/games', { token: A, body: { name: 'E2E Game', description: 'test' } });
  ok(g.status === 201, 'A creates game');
  const gameId = g.data.gameId;
  ok((await req('GET', '/api/games', { token: A })).data.some(x => x._id === gameId), 'A lists own game');
  ok((await req('GET', '/api/games', { token: Bt })).data.length === 0, 'B sees no games');
  ok((await req('GET', `/api/games/${gameId}`, { token: A })).status === 200, 'A opens game');
  ok((await req('GET', `/api/games/${gameId}`, { token: Bt })).status === 404, "B cannot open A's game");
  ok((await req('GET', `/api/game-content?npc=1&gameId=${gameId}`, { token: Bt })).status === 404, "B cannot list A's NPCs");

  console.log('Content');
  const mk = async (type, data) => (await req('POST', '/api/game-content', { token: A, body: { type, gameId, data } }));
  const sceneR = await mk('scene', { name: 'Tavern', location: 'Town', _id: 'evil', gameId: 'other', ownerId: 'x' });
  ok(sceneR.status === 201, 'create scene');
  const sceneId = sceneR.data.id;
  const sceneDoc = await db.collection('scenes').findOne({ _id: new ObjectId(sceneId) });
  ok(sceneDoc.gameId === gameId && !('ownerId' in sceneDoc), 'unknown/injected fields ignored');
  const npcId = (await mk('npc', { name: 'Barkeep', role: 'Merchant' })).data.id;
  const playerId = (await mk('player', { name: 'Hero', class: 'Fighter', level: '3' })).data.id;
  const item1 = (await mk('item', { name: 'Sword' })).data.id;
  const item2 = (await mk('item', { name: 'Potion' })).data.id;
  ok(npcId && playerId && item1 && item2, 'create npc, player, 2 items');
  ok((await req('POST', '/api/game-content', { token: Bt, body: { type: 'npc', gameId, data: { name: 'Hack' } } })).status === 404, "B cannot create in A's game");
  ok((await mk('npc', { name: '' })).status === 400, 'rejects empty name');

  console.log('Connections');
  const conn = (t, body) => req('POST', '/api/game-content/connect', { token: t, body });
  ok((await conn(A, { itemId: item1, targetType: 'player', targetId: playerId })).status === 200, 'item1 -> player');
  let items = await content(A, 'item', gameId), players = await content(A, 'player', gameId), npcs = await content(A, 'npc', gameId);
  ok(find(items, item1).ownerPlayerId === playerId && find(players, playerId).itemIds.includes(item1), 'player owns item1');
  ok((await conn(A, { itemId: item1, targetType: 'npc', targetId: npcId })).status === 200, 'item1 -> npc');
  items = await content(A, 'item', gameId); players = await content(A, 'player', gameId); npcs = await content(A, 'npc', gameId);
  ok(find(items, item1).ownerNpcId === npcId && find(items, item1).ownerPlayerId === null, 'item1 owner moved to npc');
  ok(!find(players, playerId).itemIds.includes(item1) && find(npcs, npcId).itemIds.includes(item1), 'item1 only in npc list, removed from player');
  ok((await conn(A, { npcId, sceneId })).status === 200, 'npc -> scene');
  ok((await conn(A, { itemId: item2, targetType: 'scene', targetId: sceneId })).status === 200, 'item2 -> scene');
  npcs = await content(A, 'npc', gameId); items = await content(A, 'item', gameId);
  ok(find(npcs, npcId).sceneId === sceneId && find(items, item2).sceneId === sceneId, 'npc and item2 in scene');
  ok((await conn(Bt, { npcId, sceneId })).status === 404, "B cannot connect A's entities");
  ok((await conn(A, { itemId: item1, targetType: 'users', targetId: playerId })).status === 400, 'invalid targetType rejected');

  console.log('Notes');
  const n1 = await req('POST', '/api/game-content/notes', { token: A, body: { type: 'npc', entityId: npcId, title: 'Secret', text: 'Knows the way' } });
  ok(n1.status === 201 && n1.data.length === 1, 'A adds note');
  const noteId = n1.data[0]._id;
  ok((await req('GET', `/api/game-content/notes?type=npc&entityId=${npcId}`, { token: Bt })).status === 404, "B cannot read A's notes");
  ok((await req('PUT', '/api/game-content/notes', { token: Bt, body: { noteId, title: 'x', text: 'y' } })).status === 404, "B cannot edit A's note");
  ok((await req('PUT', '/api/game-content/notes', { token: A, body: { noteId, title: 'Secret2', text: 'Updated' } })).status === 200, 'A edits note');
  ok((await req('GET', `/api/game-content/notes?type=npc&entityId=${npcId}`, { token: A })).data[0].title === 'Secret2', 'edit persisted');

  console.log('Sessions');
  const s = await req('POST', '/api/sessions', { token: A, body: { gameId, title: 'Session 1', notes: { summary: 'Start', xp: '150', evil: 'x' }, connections: { npcs: [npcId, 'bad'] } } });
  ok(s.status === 201, 'A creates session');
  const sid = s.data.id;
  ok((await req('POST', '/api/sessions', { token: Bt, body: { gameId, title: 'Hack' } })).status === 404, "B cannot add session to A's game");
  let list = (await req('GET', `/api/sessions?gameId=${gameId}`, { token: A })).data;
  ok(list.length === 1 && list[0].notes.xp === 150 && !('evil' in list[0].notes) && list[0].connections.npcs.length === 1, 'session sanitized (xp number, unknown note dropped, bad id dropped)');
  ok((await req('PATCH', `/api/sessions/${sid}`, { token: A, body: { title: 'Session One', notes: { summary: 'Edited', nextPlans: 'Dungeon' } } })).status === 200, 'A edits session');
  ok((await req('PATCH', `/api/sessions/${sid}`, { token: A, body: { isEnded: true } })).status === 200, 'A marks ended');
  ok((await req('POST', `/api/sessions/${sid}/notes`, { token: A, body: { note: 'First note' } })).status === 200, 'A appends note');
  ok((await req('POST', `/api/sessions/${sid}/notes`, { token: A, body: { note: 'Second note' } })).status === 200, 'A appends second note');
  list = (await req('GET', `/api/sessions?gameId=${gameId}`, { token: A })).data;
  const ss = list[0];
  ok(ss.title === 'Session One' && ss.notes.summary === 'Edited' && ss.notes.nextPlans === 'Dungeon' && ss.notes.xp === 150, 'edits persisted, other notes untouched');
  ok(ss.isEnded === true && JSON.stringify(ss.notes.custom) === JSON.stringify(['First note', 'Second note']), 'ended + notes appended');
  ok((await req('PATCH', `/api/sessions/${sid}`, { token: Bt, body: { title: 'Hacked' } })).status === 404, "B cannot edit A's session");
  ok((await req('DELETE', `/api/sessions/${sid}`, { token: Bt })).status === 404, "B cannot delete A's session");

  console.log('Scene image');
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
  const fd = () => { const f = new FormData(); f.append('image', new Blob([png], { type: 'image/png' }), 'a.png'); return f; };
  ok((await req('POST', `/api/scenes/${sceneId}/image`, { token: A, form: fd() })).status === 200, 'A uploads PNG');
  const bad = new FormData(); bad.append('image', new Blob(['<script>alert(1)</script>'], { type: 'text/html' }), 'x.html');
  ok((await req('POST', `/api/scenes/${sceneId}/image`, { token: A, form: bad })).status === 415, 'rejects HTML upload');
  ok((await req('POST', `/api/scenes/${sceneId}/image`, { token: Bt, form: fd() })).status === 404, "B cannot upload to A's scene");
  const img = await fetch(`${B}/api/scenes/${sceneId}/image`, { headers: { Authorization: `Bearer ${A}`, Origin: B } });
  const imgBytes = Buffer.from(await img.arrayBuffer());
  ok(img.status === 200 && img.headers.get('content-type') === 'image/png' && imgBytes.equals(png), 'A downloads same PNG');
  ok((await req('GET', `/api/scenes/${sceneId}/image`, { token: Bt })).status === 404, "B cannot download A's image");

  console.log('Disconnect & delete');
  ok((await req('POST', '/api/game-content/disconnect', { token: Bt, body: { type: 'npc-scene', fromId: npcId } })).status === 404, "B cannot disconnect A's npc");
  ok((await req('POST', '/api/game-content/disconnect', { token: A, body: { type: 'item-npc', fromId: item1 } })).status === 200, 'disconnect item1 from npc');
  npcs = await content(A, 'npc', gameId); items = await content(A, 'item', gameId);
  ok(find(npcs, npcId).itemIds.length === 0 && find(items, item1).ownerNpcId === null, 'item1 fully detached');
  ok((await req('DELETE', `/api/game-content?type=npc&id=${npcId}`, { token: Bt })).status === 404, "B cannot delete A's npc");
  ok((await req('DELETE', `/api/game-content?type=scene&id=${sceneId}`, { token: A })).status === 200, 'A deletes scene');
  npcs = await content(A, 'npc', gameId); items = await content(A, 'item', gameId);
  ok(find(npcs, npcId).sceneId === null && find(items, item2).sceneId === null, 'scene refs cleared from npc and item2');
  ok((await req('DELETE', `/api/game-content?type=npc&id=${npcId}`, { token: A })).status === 200, 'A deletes npc');
  ok((await db.collection('notes').countDocuments({ entityId: npcId })) === 0, "npc's notes deleted with it");
  ok((await req('DELETE', `/api/sessions/${sid}`, { token: A })).status === 200, 'A deletes session');
  ok((await req('GET', `/api/sessions?gameId=${gameId}`, { token: A })).data.length === 0, 'session gone');

  console.log('Health & headers');
  ok((await req('GET', '/api/health')).data.status === 'ok', 'health endpoint reports ok');
  const home = await fetch(B + '/');
  ok(home.headers.get('x-frame-options') === 'DENY' && home.headers.get('x-content-type-options') === 'nosniff', 'security headers set');
  ok(/script-src 'self'/.test(home.headers.get('content-security-policy') || ''), 'CSP header set');
  const prot = await fetch(B + '/my-games', { redirect: 'manual' });
  ok(prot.status === 303 && (prot.headers.get('location') || '').startsWith('/login?next='), 'signed-out visitor is sent to login');

  console.log('Cookie session & CSRF');
  const li = await fetch(B + '/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: B }, body: JSON.stringify({ email: emails[0], password: 'testpassword123' }) });
  const setCookie = li.headers.getSetCookie().find((c) => c.startsWith('session=')) || '';
  ok(/HttpOnly/i.test(setCookie) && /SameSite=Lax/i.test(setCookie), 'login sets an httpOnly SameSite cookie');
  const cookie = setCookie.split(';')[0];
  const viaCookie = (method, url, { origin = B, body } = {}) =>
    fetch(B + url, { method, headers: { Cookie: cookie, 'Content-Type': 'application/json', ...(origin ? { Origin: origin } : {}) }, body: body && JSON.stringify(body) });
  ok((await viaCookie('GET', '/api/games')).status === 200, 'cookie authenticates API calls');
  ok((await viaCookie('POST', '/api/games', { origin: 'https://evil.example', body: { name: 'CSRF' } })).status === 403, 'cross-site POST with cookie is blocked');
  ok((await viaCookie('POST', '/api/logout')).status === 200, 'logout');
  ok((await fetch(B + '/api/games', { headers: { Cookie: 'session=forged.token.value' } })).status === 401, 'forged cookie is rejected');

  console.log('Game settings & delete');
  ok((await req('PATCH', `/api/games/${gameId}`, { token: A, body: { name: 'Renamed', description: 'New text' } })).data.name === 'Renamed', 'A renames game');
  ok((await req('PATCH', `/api/games/${gameId}`, { token: A, body: { name: '  ' } })).status === 400, 'empty name rejected');
  ok((await req('PATCH', `/api/games/${gameId}`, { token: Bt, body: { name: 'Hacked' } })).status === 404, "B cannot rename A's game");
  ok((await req('DELETE', `/api/games/${gameId}`, { token: Bt })).status === 404, "B cannot delete A's game");
  const delNpc = (await mk('npc', { name: 'Doomed' })).data.id;
  await req('POST', '/api/game-content/notes', { token: A, body: { type: 'npc', entityId: delNpc, title: 't', text: 'x' } });
  await req('POST', '/api/sessions', { token: A, body: { gameId, title: 'Doomed session' } });
  ok((await req('DELETE', `/api/games/${gameId}`, { token: A })).status === 200, 'A deletes game');
  const leftovers = (await Promise.all(['npcs', 'players', 'items', 'scenes', 'sessions', 'sceneMaps'].map((c) => db.collection(c).countDocuments({ gameId }))))
    .reduce((a, b) => a + b, 0) + (await db.collection('notes').countDocuments({ entityId: delNpc }));
  ok(leftovers === 0 && !(await db.collection('games').findOne({ _id: new ObjectId(gameId) })), 'everything in the game is deleted', leftovers);

  console.log('Account');
  ok((await req('GET', '/api/account', { token: A })).data.email === emails[0], 'A reads profile');
  ok((await req('PATCH', '/api/account', { token: A, body: { name: 'Alice' } })).data.name === 'Alice', 'A changes name');
  ok((await req('POST', '/api/account/password', { token: A, body: { currentPassword: 'nope', newPassword: 'newpassword456' } })).status === 403, 'password change needs the current password');
  ok((await req('POST', '/api/account/password', { token: A, body: { currentPassword: 'testpassword123', newPassword: 'short' } })).status === 400, 'new password must be long enough');
  ok((await req('POST', '/api/account/password', { token: A, body: { currentPassword: 'testpassword123', newPassword: 'newpassword456' } })).status === 200, 'A changes password');
  ok((await req('POST', '/api/login', { body: { email: emails[0], password: 'newpassword456' } })).status === 200, 'new password works');
  const g2 = (await req('POST', '/api/games', { token: A, body: { name: 'Export me' } })).data.gameId;
  await req('POST', '/api/game-content', { token: A, body: { type: 'npc', gameId: g2, data: { name: 'Exported NPC' } } });
  const exp = await fetch(B + '/api/account/export', { headers: { Authorization: `Bearer ${A}` } });
  const expData = await exp.json();
  ok(/attachment/.test(exp.headers.get('content-disposition') || '') && expData.games[0].npcs[0].name === 'Exported NPC' && !expData.user.password, 'export downloads all data without the password hash');

  console.log('Password reset');
  ok((await req('POST', '/api/password-reset', { body: { email: 'nobody-' + run + '@example.test' } })).status === 200, 'unknown email gets the same answer');
  ok((await req('POST', '/api/password-reset', { body: { email: emails[1] } })).status === 200, 'B asks for a reset');
  const userB = await db.collection('users').findOne({ email: emails[1] });
  const resetDoc = await db.collection('passwordResets').findOne({ userId: String(userB._id) });
  ok(resetDoc && resetDoc.tokenHash.length === 64 && resetDoc.expiresAt > new Date(), 'reset stored as a hash with an expiry');
  // The raw token is only in the e-mail, so plant a known one for the test
  const crypto = await import('node:crypto');
  const raw = 'test-token-' + run;
  await db.collection('passwordResets').updateOne({ _id: resetDoc._id }, { $set: { tokenHash: crypto.createHash('sha256').update(raw).digest('hex') } });
  ok((await req('PUT', '/api/password-reset', { body: { token: 'wrong', password: 'resetpassword789' } })).status === 400, 'wrong token rejected');
  ok((await req('PUT', '/api/password-reset', { body: { token: raw, password: 'resetpassword789' } })).status === 200, 'B sets a new password with the link');
  ok((await req('PUT', '/api/password-reset', { body: { token: raw, password: 'another123456' } })).status === 400, 'a link only works once');
  ok((await req('POST', '/api/login', { body: { email: emails[1], password: 'resetpassword789' } })).status === 200, 'B signs in with the new password');

  console.log('Delete account');
  ok((await req('POST', '/api/signup', { body: { email: emails[2], password: 'testpassword123', name: 'C' } })).status === 201, 'signup user C');
  const C = (await req('POST', '/api/login', { body: { email: emails[2], password: 'testpassword123' } })).data.token;
  const g3 = (await req('POST', '/api/games', { token: C, body: { name: 'C game' } })).data.gameId;
  const cNpc = (await req('POST', '/api/game-content', { token: C, body: { type: 'npc', gameId: g3, data: { name: 'C npc' } } })).data.id;
  await req('POST', '/api/game-content/notes', { token: C, body: { type: 'npc', entityId: cNpc, title: 't', text: 'x' } });
  ok((await req('DELETE', '/api/account', { token: C, body: { password: 'wrong' } })).status === 403, 'deleting needs the password');
  ok((await req('DELETE', '/api/account', { token: C, body: { password: 'testpassword123' } })).status === 200, 'C deletes the account');
  const cId = (await db.collection('users').findOne({ email: emails[2] }))?._id;
  ok(!cId && !(await db.collection('games').findOne({ _id: new ObjectId(g3) })) && (await db.collection('npcs').countDocuments({ gameId: g3 })) === 0, 'account, games and content are gone');
  ok((await req('GET', '/api/games', { token: C })).data.length === 0, "C's old token sees nothing");
} catch (e) {
  fail++;
  console.log('  ERROR', e);
} finally {
  // Remove everything the test created
  const users = await db.collection('users').find({ email: { $in: emails } }).toArray();
  const userIds = users.map(u => String(u._id));
  const games = await db.collection('games').find({ ownerId: { $in: userIds } }).toArray();
  const gameIds = games.map(g => String(g._id));
  for (const c of ['npcs', 'players', 'items', 'scenes', 'sessions', 'sceneMaps']) await db.collection(c).deleteMany({ gameId: { $in: gameIds } });
  await db.collection('notes').deleteMany({ userId: { $in: userIds } });
  await db.collection('passwordResets').deleteMany({ userId: { $in: userIds } });
  await db.collection('games').deleteMany({ ownerId: { $in: userIds } });
  await db.collection('users').deleteMany({ email: { $in: emails } });
  const left = {};
  for (const c of ['users', 'games', 'npcs', 'players', 'items', 'scenes', 'sessions', 'notes']) left[c] = await db.collection(c).countDocuments();
  console.log('\nCleanup done, documents left:', JSON.stringify(left));
  await client.close();
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
}
