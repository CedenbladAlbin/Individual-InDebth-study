import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildPack, campaignGroups, estimateTokens } from '../../src/lib/ai/contextPack.ts';

const data = {
  game: { _id: 'g1', name: 'The Shattered Isles', description: 'Pirates and storms.' },
  scenes: [{ _id: 's1', name: 'Port Varrow', group: 'Varrow', description: 'A harbour town.' }],
  npcs: [
    { _id: 'n1', name: 'Mira Saltwhistle', role: 'Fishmonger', group: 'Varrow', sceneId: 's1', secret: 'Spies for the guild' },
    { _id: 'n2', name: 'Captain Rook', role: 'Pirate', group: 'Black Sails' }
  ],
  players: [{ _id: 'p1', name: 'Aria', class: 'Ranger', level: 5 }],
  items: [{ _id: 'i1', name: 'Rusty Key', ownerPlayerId: 'p1' }],
  sessions: [{ _id: 'x1', title: 'Arrival', date: '2026-01-01', notes: { summary: 'The party lands in Port Varrow.' } }],
  notes: []
};

test('the full pack names the campaign, its people and the task', () => {
  const pack = buildPack(data, { scope: { kind: 'all' }, sessionCount: 0, includeSecrets: true, task: 'Plan the next session.' });
  for (const s of ['The Shattered Isles', 'Mira Saltwhistle', 'Captain Rook', 'Aria', 'Arrival', 'Plan the next session.']) {
    assert.ok(pack.includes(s), `missing ${s}`);
  }
});

test('a group scope leaves out other groups', () => {
  const pack = buildPack(data, { scope: { kind: 'group', group: 'Varrow' }, sessionCount: 0, includeSecrets: true, task: 'x' });
  assert.ok(pack.includes('Mira Saltwhistle'));
  assert.ok(!pack.includes('Captain Rook'));
});

test('groups are listed once, sorted', () => {
  assert.deepEqual(campaignGroups(data), ['Black Sails', 'Varrow']);
});

test('token estimate is about four characters per token', () => {
  assert.equal(estimateTokens('a'.repeat(400)), 100);
});
