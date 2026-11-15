import { snapPoint, cellDistance, gridPattern } from '../../src/lib/map/grid.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const ok = (c: boolean, m: string, x: unknown = '') => test(m, () => assert.ok(c, m + (x ? ' ' + JSON.stringify(x) : '')));
const near = (a: any, b: any) => Math.hypot(a.x - b.x, a.y - b.y) < 1e-6;
for (const type of ['hex-pointy', 'hex-flat'] as const) {
  const g = { type, size: 50, offsetX: 7, offsetY: 3, color: '#fff', opacity: 1, snap: true };
  const r = 50 / Math.sqrt(3), w = 50;
  // centres implied by the pattern tile (pointy coords; swapped for flat)
  let centres = [[w / 2, r], [w, 2.5 * r], [1.5 * w, r], [w / 2, 4 * r], [0, 2.5 * r]];
  if (type === 'hex-flat') centres = centres.map(([x, y]) => [y, x]);
  for (const [cx, cy] of centres) {
    const c = { x: cx + 7, y: cy + 3 };
    ok(near(snapPoint(g, c), c), `${type} centre ${cx},${cy} snaps to itself -> ${JSON.stringify(snapPoint(g, c))}`);
    ok(near(snapPoint(g, { x: c.x + 9, y: c.y - 8 }), c), `${type} jitter near ${cx},${cy} snaps back`);
  }
  const a = { x: centres[0][0] + 7, y: centres[0][1] + 3 }, b = { x: centres[2][0] + 7, y: centres[2][1] + 3 }, d = { x: centres[1][0] + 7, y: centres[1][1] + 3 };
  ok(cellDistance(g, a, b) === 1, `${type} neighbour distance 1 (got ${cellDistance(g, a, b)})`);
  ok(cellDistance(g, a, d) === 1, `${type} diagonal neighbour distance 1 (got ${cellDistance(g, a, d)})`);
  const p = gridPattern(g)!;
  ok(type === 'hex-pointy' ? (Math.abs(p.width - w) < 1e-9 && Math.abs(p.height - 3 * r) < 1e-9) : (Math.abs(p.width - 3 * r) < 1e-9 && Math.abs(p.height - w) < 1e-9), `${type} tile size`);
}
const sq = { type: 'square' as const, size: 50, offsetX: 10, offsetY: 0, color: '#fff', opacity: 1, snap: true };
ok(near(snapPoint(sq, { x: 40, y: 20 }), { x: 35, y: 25 }), 'square snaps to centre');
ok(near(snapPoint(sq, { x: 55, y: 45 }, 2), { x: 60, y: 50 }), 'large token snaps to intersection');
ok(cellDistance(sq, { x: 35, y: 25 }, { x: 135, y: 75 }) === 2, '5e diagonal counts as 1');
