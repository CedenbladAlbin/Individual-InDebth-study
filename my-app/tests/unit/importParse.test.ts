import { parseAiText } from '../../src/lib/ai/importParse.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const ok = (c: boolean, m: string, x: unknown = '') => test(m, () => assert.ok(c, m + (x ? ' ' + JSON.stringify(x) : '')));

// 1. Typical ChatGPT answer: prose + fenced json, smart quotes, trailing comma
const chat = `Here are three NPCs for Port Varrow:

1. **Mira Saltwhistle** - a fishmonger who sells secrets.
2. ...

\`\`\`json
[
  { "name": "Mira Saltwhistle", "role": "Fishmonger", "status": "Friendly", "group": "Port Varrow", "description": "Sells fish and secrets.", "secret": "Spies for the Harbour Guild." },
  { “name”: “Old Bastian”, “occupation”: “Lighthouse keeper”, “attitude”: “Wary”, “faction”: “Port Varrow” },
  { "name": "Dock Boss Kell", "role": "Smuggler", "group": "Port Varrow", },
]
\`\`\`

Let me know if you want more!`;
let r = parseAiText(chat);
ok(r.errors.length === 0 && r.drafts.length === 3, 'fenced JSON with smart quotes and trailing comma', r);
ok(r.drafts.every((d) => d.type === 'npc'), 'detected as NPCs from role/status fields', r.drafts.map((d) => d.type));
ok(r.drafts[1].fields.role === 'Lighthouse keeper' && r.drafts[1].fields.status === 'Wary' && r.drafts[1].group === 'Port Varrow', 'synonyms: occupation→role, attitude→status, faction→group', r.drafts[1]);
ok(r.drafts[0].description.includes('Secret: Spies for the Harbour Guild.'), 'extra fields (secret) kept in the description', r.drafts[0].description);

// 2. Mixed wrapper object with explicit types
r = parseAiText('```json\n{"npcs":[{"name":"Grak"}],"items":[{"name":"Rusty Key","type":"Quest item","effect":"Opens the crypt"}],"locations":[{"name":"Smugglers Cove","danger":"High"}]}\n```');
ok(r.drafts.map((d) => d.type).join(',') === 'npc,item,scene', 'wrapper keys give the type (npcs/items/locations)', r.drafts.map((d) => d.type));
ok(r.drafts[1].fields.itemType === 'Quest item' && r.drafts[1].fields.benefits === 'Opens the crypt', 'item: type→itemType, effect→benefits', r.drafts[1].fields);
ok(r.drafts[2].fields.dangerLevel === 'High', 'scene: danger→dangerLevel', r.drafts[2].fields);

// 3. Explicit "type" field per object, unfenced JSON
r = parseAiText('[{"type":"player","name":"Aria","class":"Ranger","level":5},{"type":"item","name":"Bow of Dawn","rarity":"Rare"}]');
ok(r.drafts[0].type === 'player' && r.drafts[0].fields.class === 'Ranger' && r.drafts[0].fields.level === '5', 'explicit type player with class/level', r.drafts[0]);
ok(r.drafts[1].type === 'item' && r.drafts[1].fields.itemType === 'Rare', 'explicit type item', r.drafts[1]);

// 4. Two separate blocks
r = parseAiText('NPC:\n```json\n{"name":"A","role":"Guard"}\n```\nItem:\n```json\n{"name":"B","itemType":"Weapon"}\n```');
ok(r.drafts.length === 2 && r.drafts[1].type === 'item', 'several JSON blocks in one answer', r.drafts);

// 5. Broken JSON reports an error instead of crashing
r = parseAiText('```json\n[{"name": "Broken", ]\n```');
ok(r.drafts.length === 0 && r.errors.length === 1, 'broken JSON gives a readable error', r.errors);

// 6. No JSON at all
r = parseAiText('Sure! Mira is a fishmonger in Port Varrow.');
ok(!r.foundJson && r.drafts.length === 0, 'plain prose: nothing found');

// 7. Objects without a name are skipped; long names are capped
r = parseAiText(JSON.stringify([{ role: 'x' }, { name: 'N'.repeat(500) }]));
ok(r.drafts.length === 1 && r.drafts[0].name.length === 200, 'nameless objects skipped, names capped at 200', r.drafts.length);

