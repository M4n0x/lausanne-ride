// w19: no edge of more than 3 m over a drop of 1 m or more that a walker reaches stands open (SIA 358), but for the places listed with their reason in
// pipeline/props/guards.json. The seven reports of a "missing fence" (70, 87, 91, 95, 98, 116) were all of this kind.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { loadWorld } from '../src/robot/load-world.js';
import { openEdges } from '../tools/open-edges.mjs';
import { parseProps, footOf } from '../src/world/props/format.js';
import { offFronts } from '../pipeline/props/fronts.mjs';

const W = await loadWorld(), found = openEdges(W);
const read = (f) => JSON.parse(fs.readFileSync(new URL(f, import.meta.url)));
const known = read('../pipeline/props/guards.json'), props = read('../public/data/props/props.json');

test('no open edge of more than 3 m over a drop, but for the listed ones', () => {
  const listed = [...known.open, ...known.none];
  const bad = found.open.filter((c) => c.m > 3 && !listed.some(([x, z, r]) => Math.hypot(c.x - x, c.z - z) < r)).map((c) => `${c.m.toFixed(1)} m at (${c.x.toFixed(1)}, ${c.z.toFixed(1)}), ${c.drop.toFixed(1)} m deep`);
  assert.deepEqual(bad, [], 'run pipeline/props/guards.mjs, look there, then give it a railing or list it in pipeline/props/guards.json with the reason');
  assert.ok(listed.every((l) => l.length === 4 && l[3].length > 10), 'every one with a reason');
});

test('far more of the edges have a guard than not', () => {
  assert.ok(found.guardedM > 12000 && found.openM < 0.15 * found.guardedM, `${found.openM.toFixed(0)} m open, ${found.guardedM.toFixed(0)} m guarded`);
});

test('no low railing stands at the foot of the wall it should crown', () => {
  // (368 of 13,314 m did: their lines on the map run up to 0.4 m outside the wall)
  const ground = (x, z) => W.heightfield.getHeight(x, z), top = footOf({ hung: true }, ground);
  let m = 0; const bad = [];
  for (const f of parseProps(props).fences) if (!f.hung && !f.chainlink && f.height <= 1.2) f.pts.slice(1).forEach(([bx, bz], k) => {
    const [ax, az] = f.pts[k], l = Math.hypot(bx - ax, bz - az), at = (t) => [ax + (bx - ax) * t, az + (bz - az) * t];
    if (l >= 0.5 && [0.25, 0.5, 0.75].every((t) => top(...at(t)) - ground(...at(t)) > 1.2)) { m += l; bad.push(at(0.5).map((v) => v.toFixed(1)).join(', ')); }
  });
  assert.ok(m < 45, `${m.toFixed(0)} m of railings below their wall: ${bad.slice(0, 8).join(' | ')}`);
});

test('railings by rule stand on the upper level, and none across the middle of a way', () => {
  assert.ok(props.guards > 500, `${props.guards} railings by rule`);
  const F = parseProps(props).fences.slice(-props.guards), ground = (x, z) => W.heightfield.getHeight(x, z);
  let n = 0, low = 0;
  for (const f of F) { const y = footOf(f, ground); for (const [x, z] of f.pts) { n++; low += y(x, z) - Math.min(...[-0.8, 0, 0.8].flatMap((a) => [-0.8, 0, 0.8].map((b) => ground(x + a, z + b)))) < 0.6; } }
  assert.ok(low < 0.05 * n, `${low} of ${n} posts have no drop beside them`);
  const S = F.flatMap((f) => f.pts.slice(1).map((b, k) => [...f.pts[k], ...b])), bad = [];
  const cross = (a, b, c, d, e, f, g, h) => { const o = (px, pz, qx, qz, rx, rz) => Math.sign((qx - px) * (rz - pz) - (qz - pz) * (rx - px)); return o(a, b, c, d, e, f) * o(a, b, c, d, g, h) < 0 && o(e, f, g, h, a, b) * o(e, f, g, h, c, d) < 0; };
  for (const w of W.roads.ways) if (!w.tunnel && !w.area && !w.bridge) for (let i = 0; i + 3 < w.pts.length; i += 2) {
    const p = w.pts.slice(i, i + 4);
    for (const s of S) if (Math.min(p[0], p[2]) < Math.max(s[0], s[2]) && Math.max(p[0], p[2]) > Math.min(s[0], s[2]) && Math.min(p[1], p[3]) < Math.max(s[1], s[3]) && Math.max(p[1], p[3]) > Math.min(s[1], s[3]) && cross(...p, ...s)) bad.push(`${w.id} at ${s.map((v) => v.toFixed(1))}`);
  }
  assert.deepEqual(bad, []);
});

test('a railing by rule shorter than 1 m goes from one thing to the next: none stands there as a frame by itself (w20x: 115 did, one before the obelisk of the Pont Bessières)', () => {
  const F = parseProps(props).fences, own = F.length - props.guards, long = (f) => f.pts.slice(1).reduce((s, b, k) => s + Math.hypot(b[0] - f.pts[k][0], b[1] - f.pts[k][1]), 0);
  const to = (x, z, a, b, c, d) => { const dx = c - a, dz = d - b, l = dx * dx + dz * dz, t = l ? Math.max(0, Math.min(1, ((x - a) * dx + (z - b) * dz) / l)) : 0; return Math.hypot(x - a - dx * t, z - b - dz * t); };
  const S = F.flatMap((f, i) => f.pts.slice(1).map((b, k) => [i, ...f.pts[k], ...b])), bad = [];
  F.forEach((f, i) => {
    if (i < own || long(f) >= 1) return;
    for (const [x, z] of [f.pts[0], f.pts.at(-1)]) {
      const y = footOf(f, (a, b) => W.heightfield.getHeight(a, b))(x, z);
      if (S.some((s) => s[0] !== i && to(x, z, s[1], s[2], s[3], s[4]) < 0.3)) continue;
      if (W.world.walls.some((w) => w.id !== 'fence' && Math.abs(w.x0 - x) + Math.abs(w.z0 - z) < 60 && w.yMax > y + 0.3 && w.yMin < y + 1 && to(x, z, w.x0, w.z0, w.x1, w.z1) < 0.3)) continue;
      bad.push(`${x.toFixed(1)}, ${z.toFixed(1)}`); break;
    }
  });
  assert.deepEqual(bad, []);
});

// report 143: "fences not making sense against the wall" (Rue Pierre-Viret). The map draws the edge of a plot along the front of its house.
test('no fence and no garden wall runs along a house front over level ground', () => {
  const mapped = props.guards ? props.fences.slice(0, -props.guards) : props.fences, off = offFronts(mapped, W), walls = offFronts(props.walls, W, 0.5);
  assert.deepEqual(off.at, [], 'fences along a front: [x, z, m]');
  assert.deepEqual(walls.at, [], 'garden walls along a front: [x, z, m]');
});

test('a fence ends at the corner of the house, and stays where it guards a drop', () => {
  // a wall of a house along z = 0 from x = 0 to 10, seen from z > 0; `pit`: the ground before it lies 2 m lower
  const world = (pit) => ({ heightfield: { getHeight: (x, z) => (pit && z < 0.25 ? 98 : 100) }, world: { raycast: (x, z, dx, dz, far) => {
    if (dz >= 0 || x < 0 || x > 10 || z < 0) return null;
    const dist = -z / dz;
    return dist <= far ? { dist, kind: 'building', nx: 0, nz: 1 } : null;
  } } });
  const line = [11, -50, 3, 150, 3], cut = offFronts([line, [211, 0, 3, 100, 3], [11, 0, 15, 100, 15]], world(false));
  assert.deepEqual(cut.fences, [[11, -50, 3, 0, 3], [11, 100, 3, 150, 3], [211, 0, 3, 100, 3], [11, 0, 15, 100, 15]]);
  assert.ok(Math.abs(cut.m - 10) < 0.3, `${cut.m} m`);
  assert.deepEqual(offFronts([line], world(true)).fences, [line], 'the railing of a light well stays');
  assert.deepEqual(offFronts([[11, 50, 3, 50, 90]], world(false)).fences, [[11, 50, 3, 50, 90]], 'one that comes up to the wall stays');
});
