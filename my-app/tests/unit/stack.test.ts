import { stackLayout, snapPoint } from '../../src/lib/map/grid.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const ok = (c: boolean, m: string, x: unknown = '') => test(m, () => assert.ok(c, m + (x ? ' ' + JSON.stringify(x) : '')));

for (const type of ['square', 'hex-pointy', 'hex-flat', 'none'] as const) {
  const g = { type, size: 50, offsetX: 0, offsetY: 0, color: '#fff', opacity: 1, snap: true };
  const c = type === 'none' ? { x: 125, y: 125 } : snapPoint(g, { x: 125, y: 125 });
  for (const n of [2, 3, 4, 6, 9]) {
    const tokens = Array.from({ length: n }, (_, i) => ({ id: `t${i}`, x: c.x, y: c.y, size: 1 }));
    const { placed, stacks } = stackLayout(tokens, g);
    const ps = tokens.map((t) => placed.get(t.id)!);
    const r = (p: any) => 50 * 0.44 * p.scale; // drawn radius
    const inside = ps.every((p) => Math.hypot(p.x - c.x, p.y - c.y) + r(p) <= 50 * 0.55);
    let overlap = false;
    for (let i = 0; i < ps.length; i++) for (let j = i + 1; j < ps.length; j++) if (Math.hypot(ps[i].x - ps[j].x, ps[i].y - ps[j].y) < r(ps[i]) + r(ps[j]) - 0.5) overlap = true;
    ok(stacks.length === 1 && stacks[0].count === n && ps.every((p) => p.stacked), `${type}: ${n} tokens form one stack`);
    ok(inside, `${type}: ${n} tokens stay inside the cell`);
    ok(!overlap, `${type}: ${n} tokens don't overlap`);
  }
  // A big creature on the same spot is not shrunk, the small one is not stacked with it
  const big = stackLayout([{ id: 'dragon', x: c.x, y: c.y, size: 3 }, { id: 'hero', x: c.x, y: c.y, size: 1 }], g);
  ok(big.placed.get('dragon')!.scale === 1 && !big.placed.get('hero')!.stacked && big.stacks.length === 0, `${type}: huge creature + hero are not stacked`);
  // The dragged token is excluded and follows its raw position
  const drag = stackLayout([{ id: 'a', x: c.x, y: c.y, size: 1 }, { id: 'b', x: c.x + 3, y: c.y, size: 1 }], g, 'b');
  ok(!drag.placed.get('a')!.stacked && drag.placed.get('b')!.x === c.x + 3, `${type}: dragged token is not stacked`);
  // Tokens on different cells are untouched
  const apart = stackLayout([{ id: 'a', x: c.x, y: c.y, size: 1 }, { id: 'b', x: c.x + 100, y: c.y, size: 1 }], g);
  ok(apart.stacks.length === 0, `${type}: separate cells stay separate`);
}
