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
  const gameNotes = await req('GET', `/api/game-content/notes?gameId=${gameId}`, { token: A });
  ok(gameNotes.status === 200 && gameNotes.data.some((n) => n._id === noteId && n.entityId === npcId), 'A lists every note in the game');
  ok((await req('GET', `/api/game-content/notes?gameId=${gameId}`, { token: Bt })).status === 404, "B cannot list the notes in A's game");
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

  console.log('Players & chat');
  const chat = `/api/games/${g2}/messages`;
  const say = (token, text, room = 'general') => req('POST', chat, { token, body: { text, room } });
  ok((await req('GET', chat, { token: Bt })).status === 404 && (await say(Bt, 'hi')).status === 404, 'B has no access to the chat before joining');
  ok((await req('POST', `/api/games/${g2}/invite`, { token: Bt })).status === 404, "B cannot create an invite to A's game");
  const code1 = (await req('POST', `/api/games/${g2}/invite`, { token: A })).data.inviteCode;
  const code = (await req('POST', `/api/games/${g2}/invite`, { token: A })).data.inviteCode;
  ok(code && code !== code1 && (await req('POST', `/api/invites/${code1}`, { token: Bt })).status === 404, 'a replaced invite link stops working');
  const invitePage = await fetch(`${B}/join/${code}`);
  ok(invitePage.status === 200 && (await invitePage.text()).includes('Export me'), 'signed-out visitor sees the invitation');
  const first = (await say(A, 'Welcome!')).data;
  ok((await req('POST', `/api/invites/${code}`)).status === 401, 'joining needs an account');
  ok((await req('POST', `/api/invites/${code}`, { token: Bt })).data.role === 'player', 'B joins as a player');
  await req('POST', `/api/invites/${code}`, { token: Bt });
  ok((await db.collection('gameMembers').countDocuments({ gameId: g2 })) === 1, 'joining twice makes one member');

  await req('PATCH', `/api/games/${g2}`, { token: A, body: { description: 'SECRET-PLOT' } });
  const reach = await Promise.all([`/api/games/${g2}`, `/api/games/${g2}/export`, `/api/game-content?npc=1&gameId=${g2}`, `/api/sessions?gameId=${g2}`].map((u) => req('GET', u, { token: Bt })));
  ok(reach.every((r) => r.status === 404), "player cannot read the DM's game, export, NPCs or sessions", reach.map((r) => r.status).join());
  ok((await req('PATCH', `/api/games/${g2}`, { token: Bt, body: { name: 'x' } })).status === 404 && (await req('DELETE', `/api/games/${g2}`, { token: Bt })).status === 404, 'player cannot change or delete the game');
  const playPage = await (await fetch(`${B}/play/${g2}`, { headers: { Authorization: `Bearer ${Bt}` } })).text();
  ok(playPage.includes('Export me') && !playPage.includes('SECRET-PLOT') && !playPage.includes(code), 'player page shows neither description nor invite code');
  const seen = (await req('GET', chat, { token: Bt })).data;
  ok(seen.messages.length === 1 && seen.messages[0].isDm && !seen.messages[0].mine && seen.messages[0].name === 'Alice', 'player reads earlier messages with the DM marked');
  const members = (await req('GET', `/api/games/${g2}/members`, { token: Bt })).data;
  ok(members.dm === 'Alice' && members.players.length === 1 && !('inviteCode' in members) && !JSON.stringify(members).includes('@'), 'player sees names but no invite code or e-mails');

  const q = (await say(Bt, 'Can my familiar talk?', 'question')).data;
  ok(q._id && q.mine && !q.isDm, 'player writes a question');
  ok((await say(Bt, '   ')).status === 400 && (await say(Bt, 'x'.repeat(2001))).status === 400 && (await say(Bt, 'x', 'nope')).status === 410, 'empty, too long and unknown room are rejected');
  ok((await req('GET', chat + '?room=question', { token: A })).data.messages.length === 1 && (await req('GET', chat, { token: A })).data.messages.length === 1, 'each room only has its own messages');
  ok((await req('GET', chat, { token: A })).data.unread.question === 1, 'unread is counted per room');
  await req('PUT', chat + '/read', { token: A, body: { messageId: first._id } });
  ok((await req('GET', '/api/playing', { token: A })).data.unread[g2] === 1, 'reading one room leaves the others unread');
  ok((await req('GET', '/api/playing', { token: A })).data.unread[g2] === 1, 'DM has one unread message');
  await req('PUT', chat + '/read', { token: A, body: { messageId: q._id } });
  ok((await req('GET', '/api/playing', { token: A })).data.unread[g2] === 0, 'reading clears it');
  const playingB = (await req('GET', '/api/playing', { token: Bt })).data;
  ok(playingB.games.length === 1 && playingB.games[0].dm === 'Alice' && !('description' in playingB.games[0]), 'B lists the campaign as a player');

  const reactTo = (token, emoji, on) => req('PUT', `${chat}/${first._id}/reactions`, { token, body: { emoji, on } });
  await reactTo(Bt, '🎲', true);
  await reactTo(Bt, '🎲', true);
  const reacted = (await reactTo(A, '🎲', true)).data.reactions;
  ok(reacted.length === 1 && reacted[0].count === 2 && reacted[0].mine, 'reactions count each person once');
  ok((await reactTo(A, '🎲', false)).data.reactions[0].count === 1 && (await reactTo(A, '$x', true)).status === 400 && (await reactTo(A, '👍👍', true)).status === 400, 'reaction removed; only single emojis accepted');
  ok((await req('DELETE', `${chat}/${first._id}`, { token: Bt })).status === 404, "player cannot delete the DM's message");
  ok((await reactTo(A, '👩🏽‍🚀', true)).status === 200 && (await reactTo(A, '👩🏽‍🚀', false)).status === 200, 'any emoji can be a reaction');
  ok((await req('DELETE', `${chat}/${q._id}`, { token: A })).status === 404 && (await req('GET', chat + '?room=question', { token: A })).data.messages.length === 1, "not even the DM can delete a player's message");
  ok((await req('DELETE', `${chat}/${q._id}`, { token: Bt })).status === 200, 'a player deletes their own message');
  const changes = (await req('GET', `${chat}?since=${encodeURIComponent(seen.cursor)}`, { token: Bt })).data.messages;
  const changesQ = (await req('GET', `${chat}?room=question&since=${encodeURIComponent(seen.cursor)}`, { token: Bt })).data.messages;
  ok(changesQ.some((m) => m._id === q._id && m.deleted && !m.text) && !changes.some((m) => m._id === q._id) && changes.some((m) => m._id === first._id && m.reactions.length === 1), 'polling reports deletions and reactions');

  await db.collection('messages').insertMany(Array.from({ length: 55 }, (_, i) => ({ gameId: g2, userId: String(userB._id), topic: 'planning', text: 'm' + i, reactions: [], createdAt: new Date(), updatedAt: new Date() })));
  const p1 = (await req('GET', chat + '?room=planning', { token: A })).data;
  const p2 = (await req('GET', `${chat}?room=planning&before=${p1.messages[0]._id}`, { token: A })).data;
  ok(p1.messages.length === 50 && p1.hasMore && p1.messages[49].text === 'm54' && p2.messages.length === 5 && !p2.hasMore && p2.messages[0].text === 'm0', 'older messages are paged');

  console.log('Chat images');
  const gif = Buffer.from('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7', 'base64');
  const sendImages = (token, files, text = '') => {
    const form = new FormData();
    form.set('text', text); form.set('room', 'general');
    for (const data of files) { form.append('image', new Blob([data], { type: 'image/gif' }), 'a.gif'); form.append('size', '1x1'); }
    return req('POST', chat, { token, form });
  };
  const withImage = (await sendImages(Bt, [gif, gif])).data;
  ok(withImage.images?.length === 2 && withImage.images[0].width === 1 && withImage.text === '', 'a message can be only images');
  const imgUrl = `/api/games/${g2}/images/${withImage.images[0].id}`;
  const getImg = (token) => fetch(B + imgUrl, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
  const gotImg = await getImg(A);
  ok(gotImg.headers.get('content-type') === 'image/gif' && Buffer.from(await gotImg.arrayBuffer()).equals(gif), 'others in the campaign see the image unchanged');
  ok((await getImg()).status === 401, 'signed-out visitors cannot fetch it');
  ok((await sendImages(Bt, [Buffer.from('<script>alert(1)</script>')])).status === 415, 'a file that is not an image is rejected whatever it claims to be');
  ok((await sendImages(Bt, [gif, gif, gif, gif, gif])).status === 400 && (await sendImages(Bt, [Buffer.concat([gif, Buffer.alloc(5.2 * 1024 * 1024)])])).status === 413, 'too many and too large are rejected');
  await req('DELETE', `${chat}/${withImage._id}`, { token: Bt });
  ok((await getImg(A)).status === 404 && (await db.collection('chatImages').countDocuments({ gameId: g2 })) === 0, 'deleting the message deletes its images');

  console.log('Chat rooms');
  const roomsUrl = `/api/games/${g2}/rooms`;
  const addRoom = (token, name) => req('POST', roomsUrl, { token, body: { name } });
  const memes = (await addRoom(Bt, '  Memes ')).data;
  ok(memes.name === 'Memes' && (await req('GET', chat, { token: A })).data.rooms.length === 5, 'a player adds a room and the DM sees it');
  ok((await addRoom(A, 'memes')).status === 409 && (await addRoom(A, 'General')).status === 409 && (await addRoom(A, ' ')).status === 400 && (await addRoom(A, 'x'.repeat(41))).status === 400, 'taken, empty and too long names are rejected');
  const dmRoom = (await addRoom(A, 'House rules')).data;
  ok((await req('PATCH', `${roomsUrl}/${dmRoom.id}`, { token: Bt, body: { name: 'x' } })).status === 403 && (await req('PATCH', `${roomsUrl}/general`, { token: A, body: { name: 'x' } })).status === 403, "players cannot change others' rooms, and nobody the standard ones");
  ok((await req('PATCH', `${roomsUrl}/${memes.id}`, { token: A, body: { name: 'Jokes' } })).data.name === 'Jokes', 'DM renames a room');
  ok((await say(Bt, 'haha', memes.id)).status === 201 && (await req('DELETE', `${roomsUrl}/${memes.id}`, { token: A })).status === 409, 'a room others have written in cannot be deleted');
  ok((await req('DELETE', `${roomsUrl}/${memes.id}`, { token: Bt })).status === 200 && (await req('GET', `${chat}?room=${memes.id}`, { token: A })).status === 410, 'its only writer can delete it');

  console.log('Mentions & spoilers');
  const refsUrl = `/api/games/${g2}/refs`;
  const make = async (type, data) => (await req('POST', '/api/game-content', { token: A, body: { type, gameId: g2, data } })).data.id;
  const villain = await make('npc', { name: 'Lord Vex', description: 'SPOILER-desc', role: 'SPOILER-role', status: 'SPOILER-status', group: 'SPOILER-group' });
  const hero = await make('player', { name: 'Kara', class: 'Fighter', level: '5', description: 'SPOILER-kara' });
  const blade = await make('item', { name: 'Moonblade', description: 'SPOILER-item', benefits: 'SPOILER-benefits' });
  const lair = await make('scene', { name: 'Hidden lair', description: 'SPOILER-scene', location: 'SPOILER-loc' });
  await req('POST', '/api/game-content/notes', { token: A, body: { type: 'npc', entityId: villain, title: 'SPOILER-note', text: 'SPOILER' } });
  await req('POST', '/api/game-content/connect', { token: A, body: { itemId: blade, targetType: 'npc', targetId: villain } });
  const share = (token, type, id, data) => req('PATCH', refsUrl, { token, body: { type, ids: [id], ...data } });
  const refs = async (token) => (await req('GET', refsUrl, { token })).data;
  const card = (token, type, id) => req('GET', `${refsUrl}/${type}/${id}`, { token });
  const mentions = (token, text, list) => req('POST', chat, { token, body: { text, room: 'general', refs: list } });
  const [dmRefs, playerRefs] = [await refs(A), await refs(Bt)];
  ok([villain, hero, blade, lair].every((x) => dmRefs.some((r) => r.id === x)) && playerRefs.map((r) => r.name).join() === 'Kara', 'players only find player characters until the DM shares more', JSON.stringify([dmRefs, playerRefs]));
  const hidden = await card(Bt, 'npc', villain);
  ok(hidden.status === 404 && JSON.stringify(hidden.data) === JSON.stringify((await card(Bt, 'npc', 'a'.repeat(24))).data), 'something hidden looks the same as something that does not exist');
  const guess = await mentions(Bt, '@Lord Vex', [{ type: 'npc', id: villain }]);
  ok(guess.status === 400 && JSON.stringify(guess.data) === JSON.stringify((await mentions(Bt, '@x', [{ type: 'npc', id: 'a'.repeat(24) }])).data), 'and cannot be mentioned or guessed by a player');
  ok((await share(Bt, 'npc', villain, { shared: true })).status === 404, 'a player cannot share things');
  await share(A, 'npc', villain, { shared: true, text: 'A pale nobleman at the ball.' });
  await share(A, 'item', blade, { shared: true });
  const seenCards = [await card(Bt, 'npc', villain), await card(Bt, 'item', blade), await card(Bt, 'player', hero), await refs(Bt)];
  ok(seenCards[0].data.text === 'A pale nobleman at the ball.' && !JSON.stringify(seenCards).includes('SPOILER'), 'a shared card shows the text for players and nothing the DM wrote for themselves', JSON.stringify(seenCards));
  ok(seenCards[1].data.holder === null && !JSON.stringify(seenCards[1].data).includes('Vex'), 'players are not told that an NPC has the item');
  await req('POST', '/api/game-content/connect', { token: A, body: { itemId: blade, targetType: 'player', targetId: hero } });
  ok((await card(Bt, 'item', blade)).data.holder.name === 'Kara' && (await card(Bt, 'player', hero)).data.carries[0].name === 'Moonblade', 'but they do see what a player character carries');
  const mentioned = await mentions(Bt, 'Does @Lord Vex know?', [{ type: 'npc', id: villain }, { type: 'item', id: blade }]);
  ok(mentioned.status === 201 && mentioned.data.refs.length === 1 && mentioned.data.refs[0].name === 'Lord Vex', 'a player mentions something shared; unused mentions are dropped');
  await share(A, 'npc', villain, { shared: false });
  ok((await card(Bt, 'npc', villain)).status === 404 && (await card(A, 'npc', villain)).data.shared === false, 'hiding it again closes the card for players');
  await share(A, 'player', hero, { shared: false });
  ok((await refs(Bt)).map((r) => r.name).join() === 'Moonblade' && (await card(Bt, 'item', blade)).data.holder === null, 'a hidden player character is not named either');
  ok(!!lair && !(await refs(Bt)).some((r) => r.type === 'scene'), 'scenes stay hidden');

  console.log('Who can play when');
  const soon = (h) => new Date(Date.now() + h * 3600_000).toISOString();
  const newPoll = (token, dates) => req('POST', chat, { token, body: { text: 'When?', room: 'planning', poll: { dates } } });
  ok((await newPoll(Bt, [soon(5)])).status === 400 && (await newPoll(Bt, [soon(5), soon(-5)])).status === 400 && (await newPoll(Bt, ['x', soon(1)])).status === 400, 'a poll needs at least two dates in the future');
  const [d1, d2] = [soon(30), soon(50)];
  const asked = (await newPoll(Bt, [d2, d1, d1])).data;
  ok(asked.poll.options.length === 2 && asked.poll.options[0].at === d1 && asked.poll.waiting.length === 2, 'a player asks; dates are sorted and nobody has answered');
  const pollUrl = `${chat}/${asked._id}/poll`;
  const vote = (token, option, answer) => req('PUT', pollUrl, { token, body: { option, answer } });
  await vote(Bt, 'o0', 'yes'); await vote(Bt, 'o0', 'maybe');
  const afterVotes = (await vote(A, 'o1', 'yes')).data.poll;
  ok(afterVotes.options[0].maybe.length === 1 && !afterVotes.options[0].yes.length && afterVotes.options[1].yes[0] === 'Alice' && !afterVotes.waiting.length, 'answers can be changed and everyone sees who can when');
  ok((await vote(A, 'o1', null)).data.poll.waiting[0] === 'Alice', 'an answer can be taken back');
  ok((await vote(Bt, 'o7', 'yes')).status === 409 && (await vote(Bt, '$x.y', 'yes')).status === 400 && (await vote(Bt, 'o0', 'evil')).status === 400, 'unknown dates and answers are rejected');
  ok((await req('POST', pollUrl, { token: Bt, body: { option: 'o1' } })).status === 404, 'a player cannot pick the date');
  ok((await req('POST', pollUrl, { token: A, body: { option: 'o1' } })).data.nextSession === d2, 'the DM picks one');
  ok((await vote(Bt, 'o0', 'no')).status === 409, 'then the poll is closed');
  const upcoming = (await req('GET', '/api/next-sessions', { token: Bt })).data;
  ok(upcoming.length === 1 && upcoming[0].at === d2 && upcoming[0].isDm === false && !JSON.stringify(upcoming).includes('SECRET'), 'players get the countdown outside the chat');
  ok((await req('GET', chat, { token: Bt })).data.nextSession === d2, 'and in it');
  ok((await req('DELETE', `/api/games/${g2}/next-session`, { token: Bt })).status === 404 && (await req('PUT', `/api/games/${g2}/next-session`, { token: Bt, body: { at: d1 } })).status === 404, 'players cannot change it');
  await req('DELETE', `/api/games/${g2}/next-session`, { token: A });
  ok((await vote(Bt, 'o0', 'no')).status === 200 && !(await req('GET', '/api/next-sessions', { token: Bt })).data.length, 'removing the date opens the poll again');
  ok((await req('PUT', `/api/games/${g2}/next-session`, { token: A, body: { at: d1 } })).data.at === d1 && (await req('PUT', `/api/games/${g2}/next-session`, { token: A, body: { at: soon(-1) } })).status === 400, 'the DM can also set a date directly, but not in the past');

  const ownerId = (await db.collection('games').findOne({ _id: new ObjectId(g2) })).ownerId;
  ok((await req('DELETE', `/api/games/${g2}/members/${ownerId}`, { token: Bt })).status === 403, 'player cannot remove others');
  const removed = (await req('DELETE', `/api/games/${g2}/members/${userB._id}`, { token: A })).data;
  ok(removed.inviteCode !== code && (await req('GET', chat, { token: Bt })).status === 404 && (await req('POST', `/api/invites/${code}`, { token: Bt })).status === 404, 'a removed player loses access and the old link');
  await req('DELETE', `/api/games/${g2}/invite`, { token: A });
  ok((await req('POST', `/api/invites/${removed.inviteCode}`, { token: Bt })).status === 404, 'invite link turned off');

  console.log('Profile pictures');
  const setPicture = async (token, body) => {
    const r = await fetch(B + '/api/account/avatar', { method: 'PUT', headers: { ...(token && { Authorization: `Bearer ${token}` }), Origin: B, 'Content-Type': 'image/png' }, body });
    return { status: r.status, data: await r.json().catch(() => ({})) };
  };
  const picture = (token, key) => fetch(`${B}/api/avatars/${key}`, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
  const pic1 = (await setPicture(A, gif)).data.avatar;
  ok(pic1 && (await req('GET', '/api/account', { token: A })).data.avatar === pic1, 'A sets a picture');
  const served = await picture(Bt, pic1);
  ok(served.headers.get('content-type') === 'image/gif' && Buffer.from(await served.arrayBuffer()).equals(gif), 'others can see it, with its real type');
  ok((await picture(null, pic1)).status === 401 && (await setPicture(null, gif)).status === 401, 'not without signing in');
  ok((await setPicture(A, '<script>alert(1)</script>')).status === 415 && (await setPicture(A, Buffer.concat([gif, Buffer.alloc(301 * 1024)]))).status === 413, 'other files and large pictures are rejected');
  const pic2 = (await setPicture(A, gif)).data.avatar;
  ok(pic2 !== pic1 && (await picture(A, pic1)).status === 404 && (await picture(A, pic2)).status === 200, 'a new picture replaces the old one');
  const fromA = (await req('POST', chat, { token: A, body: { text: 'look at me', room: 'general' } })).data;
  ok(fromA.avatar === pic2 && (await req('GET', `/api/games/${g2}/members`, { token: A })).data.dmAvatar === pic2, 'it comes with messages and the list of people');
  ok((await req('DELETE', '/api/account/avatar', { token: A })).status === 200 && (await picture(A, pic2)).status === 404 && (await req('GET', '/api/account', { token: A })).data.avatar === null, 'and can be removed');

  console.log('Campaign cover');
  const setCover = async (token, body) => {
    const r = await fetch(`${B}/api/games/${g2}/cover`, { method: 'PUT', headers: { Authorization: `Bearer ${token}`, Origin: B, 'Content-Type': 'image/png' }, body });
    return { status: r.status, data: await r.json().catch(() => ({})) };
  };
  const getCover = (token) => fetch(`${B}/api/games/${g2}/cover`, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
  ok((await setCover(Bt, gif)).status === 404 && (await req('DELETE', `/api/games/${g2}/cover`, { token: Bt })).status === 404, 'only the DM can change the cover');
  ok((await setCover(A, 'text that is not an image')).status === 415 && (await setCover(A, Buffer.concat([gif, Buffer.alloc(401 * 1024)]))).status === 413, 'other files and large pictures are rejected');
  const cover = (await setCover(A, gif)).data.cover;
  ok(cover && (await req('GET', '/api/games', { token: A })).data.find((g) => g._id === g2).cover === cover, 'the DM sets one');
  ok((await getCover(null)).status === 401 && (await getCover(Bt)).status === 404, 'people outside the campaign cannot see it');
  const newLink = (await req('POST', `/api/games/${g2}/invite`, { token: A })).data.inviteCode;
  await req('POST', `/api/invites/${newLink}`, { token: Bt });
  ok((await req('GET', '/api/playing', { token: Bt })).data.games.find((g) => g._id === g2).cover === cover && Buffer.from(await (await getCover(Bt)).arrayBuffer()).equals(gif), 'players see it');
  await req('DELETE', `/api/games/${g2}/members/${userB._id}`, { token: A });
  await req('DELETE', `/api/games/${g2}/invite`, { token: A });
  ok((await req('DELETE', `/api/games/${g2}/cover`, { token: A })).data.cover === null && (await getCover(A)).status === 404, 'it can be removed');
  await setCover(A, gif);

  console.log('E-mail invitations');
  const invite = (token, email) => req('POST', `/api/games/${g2}/invitations`, { token, body: { email } });
  const invitedB = async () => (await req('GET', '/api/playing', { token: Bt })).data.invitations;
  ok((await invite(Bt, emails[2])).status === 404, "B cannot invite to A's game");
  ok((await invite(A, 'not-an-email')).status === 400 && (await invite(A, emails[0])).status === 400, 'invalid and own address rejected');
  const inv = (await invite(A, '  ' + emails[1].toUpperCase())).data;
  const invC = (await invite(A, emails[2])).data;
  ok(inv._id && invC._id && JSON.stringify(Object.keys(inv)) === JSON.stringify(Object.keys(invC)), 'same answer with and without an account');
  ok((await invite(A, emails[1])).data._id === inv._id, 'inviting twice keeps one invitation');
  const openInvites = (await req('GET', `/api/games/${g2}/members`, { token: A })).data.invitations;
  ok(openInvites.length === 2 && openInvites[1].email === emails[1], 'DM sees open invitations');
  ok((await invitedB()).length === 1 && (await invitedB())[0].name === 'Export me' && (await req('GET', chat, { token: Bt })).status === 404, 'B sees the invitation but has no access yet');
  ok((await req('POST', `/api/invitations/${invC._id}`, { token: Bt })).status === 404 && (await req('DELETE', `/api/invitations/${invC._id}`, { token: Bt })).status === 404, "B cannot answer someone else's invitation");
  ok((await req('DELETE', `/api/invitations/${inv._id}`, { token: Bt })).status === 200 && (await invitedB()).length === 0, 'B declines');
  const inv2 = (await invite(A, emails[1])).data;
  ok((await req('DELETE', `/api/games/${g2}/invitations/${inv2._id}`, { token: A })).status === 200 && (await req('POST', `/api/invitations/${inv2._id}`, { token: Bt })).status === 404, 'a cancelled invitation cannot be accepted');
  const inv3 = (await invite(A, emails[1])).data;
  ok((await req('POST', `/api/invitations/${inv3._id}`, { token: Bt })).data.gameId === g2 && (await req('GET', chat, { token: Bt })).status === 200 && (await invitedB()).length === 0, 'B accepts and gets into the chat');
  ok((await invite(A, emails[1])).status === 409, 'a player cannot be invited again');
  ok(!('invitations' in (await req('GET', `/api/games/${g2}/members`, { token: Bt })).data), 'players do not see who is invited');

  console.log('Delete account');
  ok((await req('POST', '/api/signup', { body: { email: emails[2], password: 'testpassword123', name: 'C' } })).status === 201, 'signup user C');
  const C = (await req('POST', '/api/login', { body: { email: emails[2], password: 'testpassword123' } })).data.token;
  const g3 = (await req('POST', '/api/games', { token: C, body: { name: 'C game' } })).data.gameId;
  const cNpc = (await req('POST', '/api/game-content', { token: C, body: { type: 'npc', gameId: g3, data: { name: 'C npc' } } })).data.id;
  await req('POST', '/api/game-content/notes', { token: C, body: { type: 'npc', entityId: cNpc, title: 't', text: 'x' } });
  ok((await req('GET', '/api/playing', { token: C })).data.invitations.length === 1, 'an invitation sent before sign-up is waiting for C');
  const codeC = (await req('POST', `/api/games/${g2}/invite`, { token: A })).data.inviteCode;
  await req('POST', `/api/invites/${codeC}`, { token: C });
  ok((await req('GET', '/api/playing', { token: C })).data.invitations.length === 0, 'joining by link also answers the invitation');
  await say(C, 'from C');
  await reactTo(C, '🎉', true);
  await sendImages(C, [gif], 'picture');
  await vote(C, 'o0', 'yes');
  const picC = (await setPicture(C, gif)).data.avatar;
  const expC = await (await fetch(B + '/api/account/export', { headers: { Authorization: `Bearer ${C}` } })).json();
  ok(expC.chatMessages[0].text === 'from C' && expC.profilePicture.data === gif.toString('base64') && expC.chatImages[0].data === gif.toString('base64') && expC.pollAnswers[0].answers.o0 === 'yes' && expC.playsIn[0].gameId === g2, 'export includes chat messages');
  const cUser = String((await db.collection('users').findOne({ email: emails[2] }))._id);
  ok((await req('DELETE', '/api/account', { token: C, body: { password: 'wrong' } })).status === 403, 'deleting needs the password');
  ok((await req('DELETE', '/api/account', { token: C, body: { password: 'testpassword123' } })).status === 200, 'C deletes the account');
  ok((await picture(A, picC)).status === 404, 'and the picture goes with it');
  const cId = (await db.collection('users').findOne({ email: emails[2] }))?._id;
  ok(!cId && !(await db.collection('games').findOne({ _id: new ObjectId(g3) })) && (await db.collection('npcs').countDocuments({ gameId: g3 })) === 0, 'account, games and content are gone');
  ok((await db.collection('messages').countDocuments({ $or: [{ userId: cUser }, { 'reactions.userId': cUser }] })) === 0 && (await db.collection('chatImages').countDocuments({ userId: cUser })) === 0 && (await db.collection('messages').countDocuments({ [`poll.votes.${cUser}`]: { $exists: true } })) === 0 && !(await db.collection('gameMembers').findOne({ userId: cUser })), "C's messages, reactions and memberships are gone");
  await req('DELETE', `/api/games/${g2}`, { token: A });
  ok((await Promise.all(['gameMembers', 'gameInvitations', 'messages', 'chatReads', 'chatRooms', 'chatImages', 'gameCovers'].map((c) => db.collection(c).countDocuments({ gameId: g2 })))).every((n) => n === 0), 'deleting a game deletes its invitations, chat and members');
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
  for (const c of ['npcs', 'players', 'items', 'scenes', 'sessions', 'sceneMaps', 'gameMembers', 'gameInvitations', 'messages', 'chatReads', 'chatRooms', 'chatImages', 'gameCovers']) await db.collection(c).deleteMany({ gameId: { $in: gameIds } });
  await db.collection('notes').deleteMany({ userId: { $in: userIds } });
  await db.collection('avatars').deleteMany({ userId: { $in: userIds } });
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
