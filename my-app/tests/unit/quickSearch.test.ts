import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildIndex, fold, searchCampaign, type CampaignData } from '../../src/lib/quickSearch.ts';

const data: CampaignData = {
  players: [{ _id: 'p1', name: 'Kara Stone', class: 'Fighter', level: '5', itemIds: ['i1', 'gone'] }],
  npcs: [
    { _id: 'n1', name: 'Éowyn', role: 'Smith', group: 'Port Varrow', sceneId: 's1', itemIds: ['i2'] },
    { _id: 'n2', name: 'Borin', role: 'Guard', description: 'Once broke a sword over his knee.', itemIds: [] }
  ],
  items: [
    { _id: 'i1', name: 'Silver Sword', itemType: 'Weapon', ownerPlayerId: 'p1' },
    { _id: 'i2', name: 'Sword of Dawn', itemType: 'Weapon', ownerNpcId: 'n1' },
    { _id: 'i3', name: 'Rusty Key', sceneId: 's1' },
    { _id: 'i4', name: 'Lost Map' },
    { _id: 'i5', name: 'Broken Cup', ownerPlayerId: 'deleted' }
  ],
  scenes: [{ _id: 's1', name: 'The Old Forge', location: 'Port Varrow' }],
  sessions: [
    { _id: 'a', title: 'First', date: '2025-01-01', notes: { loot: 'A sword from the dragon' } },
    { _id: 'b', title: 'Second', date: '2025-02-01', notes: { custom: ['x', 'The sword sang'] } }
  ],
  notes: [{ entityId: 'n2', title: 'Debt', text: 'Owes 50 gold to the harbour master' }]
};
const index = buildIndex(data);
const find = (q: string) => searchCampaign(index, q).hits;
const ids = (q: string) => find(q).map((h) => h.id).join(' ');
const links = (q: string) => find(q)[0].links.map((g) => `${g.label} ${g.links.map((l) => l.name).join(',')}`).join(' | ');

test('names come first, text matches last and sessions newest first', () => {
  assert.equal(ids('sword'), 'i2 i1 n2 b a');
});
test('an item answers who has it and where that is', () => {
  assert.equal(links('silver'), 'Held by Kara Stone');
  assert.equal(links('dawn'), 'Held by Éowyn | in The Old Forge');
  assert.equal(links('rusty'), 'Lies in The Old Forge');
  assert.deepEqual(find('lost map')[0].links, []);
});
test('deleted links are left out', () => {
  assert.deepEqual(find('broken cup')[0].links, []);
  assert.equal(links('kara'), 'Carries Silver Sword');
});
test('npc and scene show what is linked', () => {
  assert.equal(links('eowyn'), 'In The Old Forge | Carries Sword of Dawn');
  assert.equal(links('old forge'), 'NPCs here Éowyn | Items here Rusty Key');
});
test('words can be combined with a linked name, but a linked name alone is not a match', () => {
  assert.equal(ids('sword kara'), 'i1 p1');
  assert.ok(!ids('kara').includes('i1'));
});
test('accents and case do not matter', () => {
  assert.equal(fold('Éowyn Ågren'), 'eowyn agren');
  assert.equal(find('EOWYN')[0].id, 'n1');
  assert.equal(find('E\u0301owyn')[0].id, 'n1');
});
test('folding keeps the length', () => {
  for (const s of ['Straße İ ﬁ é', '🐉 Ö']) assert.equal(fold(s).length, s.length);
});
test('text matches say where they were found', () => {
  assert.equal(find('harbour')[0].snippet, 'Note: Debt: Owes 50 gold to the harbour master');
  assert.equal(find('dragon')[0].snippet, 'Loot: A sword from the dragon');
  assert.equal(find('silver')[0].snippet, '');
});
test('empty search and limit', () => {
  assert.equal(searchCampaign(index, '  ').total, 0);
  const r = searchCampaign(index, 'sword', 2);
  assert.equal(r.hits.length, 2);
  assert.equal(r.total, 5);
});
