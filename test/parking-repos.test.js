// The car park Mon-Repos, Avenue Mon-Repos 5 (w19, report 145: "parking is missing"): a front with fins, letters and boards over an open ground floor one rides through, past the pumps of the station.
// Heights and places were read from the laser survey of 2025 and from a photo of the city once and written down here ([u, …] along the front from its north-west end). Reads public/data only.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { loadWorld } from '../src/robot/load-world.js';
import { createBikeState, stepBike } from '../src/physics/bike-physics.js';
import { Builder } from '../src/world/hero-palud/geom.js';
import { KNOWN } from '../src/world/hero-palud/known.js';
import { RP, HOLES, rpFloor } from '../src/world/hero-palud/parking-repos.js';

const { world, heightfield: hf } = await loadWorld(), h = KNOWN.parkingRepos, F = h.frame(), at = (u, c) => { const p = F(u, 0, c); return [p[0], p[2]]; }, uc = (x, z) => { const q = F.inv([x, 0, z]); return [q[0], q[2]]; };
const make = (lod) => { const B = new Builder(); h.build(B, { lod }); return B; }, near = make('near'), far = make('far');
const tris = (B) => Object.values(B.parts).flatMap(({ pos: P, col }) => Array.from({ length: P.length / 9 }, (_, i) => ({ v: [0, 3, 6].map((k) => F.inv([P[9 * i + k], P[9 * i + k + 1], P[9 * i + k + 2]])), col: col.slice(9 * i, 9 * i + 3) })));
const T = tris(near), top = (u0, u1, c0, c1) => Math.max(...T.flatMap((t) => t.v).filter(([u, , c]) => u >= u0 && u <= u1 && c >= c0 && c <= c1).map((p) => p[1]));

test('the front stands on the surveyed line, as high as in the laser', () => {
  const p = [at(0, 0), at(104.69, 0)]; assert.ok(Math.hypot(p[0][0] - 428.8, p[0][1] + 605.3) < 0.3 && Math.hypot(p[1][0] - 518, p[1][1] + 550.5) < 0.3, 'corners');
  for (const [what, y, seen] of [['railing', top(0, 105, -0.5, -0.41), 512.98], ['parapet', top(0, 105, 0.1, 0.16), 512.03], ['fins', top(60, 104, 0.449, 0.451), 510.6], ['yellow band', top(50.9, 81, 0.419, 0.421), 504.9], ['white board', top(96.1, 104.4, 0.299, 0.301), 505.1], ['blue board', top(95.5, 95.7, 1.4, 1.5), 505.6]]) assert.ok(Math.abs(y - seen) < 0.3, `${what}: ${y.toFixed(2)} for ${seen}`);
  for (const y of [506.45, 509.35]) assert.ok(near.parts.glass.pos.some((_, i, P) => i % 3 === 1 && Math.abs(P[i] - y) < 0.1), `sill at ${y}`);
  const seen = [93.4, 82.6, 71.8, 61.4, 51.1]; RP.pillars.slice(0, 5).forEach((u, i) => assert.ok(Math.abs(u - seen[i]) < 0.6, `pillar ${i}: ${u}`));
});

test('PARKING MON REPOS in blue letters along the top, from far too', () => {
  for (const B of [near, far]) { const blue = tris(B).filter((t) => t.col[2] > 2 * t.col[0] && t.col[1] > 1.5 * t.col[0] && t.v.every((p) => p[1] > 510.7 && p[1] < 511.9 && p[2] > 0.2));
    for (const [text, a, b, n] of [['PARKING', 73.4, 84.3, 7], ['MON', 88.1, 93.7, 3], ['REPOS', 95.6, 103.8, 5]]) { const w = blue.filter((t) => t.v.every((p) => p[0] > a - 0.3 && p[0] < b + 0.3)), us = w.flatMap((t) => t.v.map((p) => p[0])); assert.ok(w.length >= 4 * n, `${text}: ${w.length} triangles`); assert.ok(Math.min(...us) < a + 0.5 && Math.max(...us) > b - 0.6, `${text} from ${Math.min(...us)} to ${Math.max(...us)}`); }
    assert.equal(blue.filter((t) => t.v.every((p) => p[0] < 72)).length, 0); }
});

/** Rides along [[u, c], …], steering for the next point. */
function ride(P) {
  const [x, z] = at(...P[0]), [x1, z1] = at(...P[1]), s = createBikeState({ x, z, y: world.groundAt(x, z, 502).y, heading: Math.atan2(x1 - x, -(z1 - z)) }, world); let k = 1, low = Infinity, high = -Infinity;
  for (let i = 0; i < 120 * 60 && k < P.length; i++) {
    const [tx, tz] = at(...P[k]), d = Math.hypot(tx - s.x, tz - s.z); if (d < 1.1) { k++; continue; }
    let e = Math.atan2(tx - s.x, -(tz - s.z)) - s.heading; e = Math.atan2(Math.sin(e), Math.cos(e)); stepBike(s, { throttle: s.speed > 3.2 ? 0 : 0.6, steer: Math.max(-1, Math.min(1, 2.5 * e)), brake: 0, boost: false }, 1 / 120, world); low = Math.min(low, s.y); high = Math.max(high, s.y);
  }
  return { k, s, low, high, where: uc(s.x, s.z).map((v) => v.toFixed(1)).join(', ') };
}
test('one rides in from the street through the wide entrance, past the pumps and out again, and along the drive before them', () => {
  for (const [name, P] of Object.entries({ hall: [[100, 9], [99, 2], [96.5, -3.2], [91, -5.2], [83, -5.4], [78, -3.5], [75.8, 0], [71, 2.6], [62, 2.4]], 'bay at the first pump': [[98, 4], [93, 3], [88.5, -0.5], [84, -5.2], [78.5, -3.5], [76, 1.8], [68, 2.4]], drive: [[101, 4], [93.6, 2.7], [72, 1.9], [57, 2.2], [52, 2.4]] })) {
    const r = ride(P); assert.equal(r.k, P.length, `${name}: stopped at ${r.where} by ${r.s.lastHit?.id}`); assert.ok(r.low > 500.2 && r.high < 501.4, `${name}: between ${r.low} and ${r.high}`);
  }
});

test('pillars, pumps and walls are solid, and between them it is open', () => {
  const hit = (u, c) => world.collide(...at(u, c), 0.3, rpFloor(u)).hit || world.insideSolid(...at(u, c), rpFloor(u));
  for (const u of RP.pillars) assert.ok(hit(u, 0.1), `pillar at ${u}`); for (const u of RP.pumps) for (const c of [-0.8, -2]) assert.ok(hit(u, c), `pump at ${u}`);
  for (const [u, c] of [[80, -7.4], [92, -7.4], [97, -7.4], [101, -7.4], [57, 0], [66, -3], [104.4, -3], [45, -7.4], [20, 0]]) assert.ok(hit(u, c), `wall at ${u}, ${c}`);
  for (const [u, c] of [[99, 0], [96, -5], [88, 0], [88, -5], [77.5, 0], [77.5, -5], [46, 0], [46, -4]]) { assert.ok(!hit(u, c) && !world.insideSolid(...at(u, c), rpFloor(u)), `closed at ${u}, ${c}`); assert.ok(Math.abs(world.groundAt(...at(u, c), rpFloor(u) + 0.3).y - rpFloor(u)) < 0.1, `floor at ${u}, ${c}`); }
  // from the street to the floor without a step
  for (const u of [98, 88, 77, 46]) assert.ok(Math.abs(hf.getHeight(...at(u, 0.8)) - rpFloor(u)) < 0.15, `step at ${u}: ${(hf.getHeight(...at(u, 0.8)) - rpFloor(u)).toFixed(2)}`);
});

test('no pier of the path on the roof stands in the hall, and no closed gate on its front', async () => {
  const { assets } = await import('../src/core/assets.js'), inHall = (x, z) => { const [u, c] = uc(x, z); return u > 40 && u < 105 && c > -8 && c < 1; };
  for (const b of (await assets.loadJSON('roads/bridges.json')).structures) for (const p of b.piers ?? []) assert.ok(!inHall(p.x, p.z), `pier of ${b.id} at ${p.x}, ${p.z}`);
  const { gates } = JSON.parse(fs.readFileSync(new URL('../pipeline/buildings/gates.json', import.meta.url))); assert.ok(gates.length > 100); for (const g of gates) assert.ok(!inHall(g.l[0], g.l[1]) && !inHall(g.l[2], g.l[3]), `gate at ${g.l}`);
});

test('no hill stands in the hall, and the park on its roof stays', () => {
  const cut = (x, z, y) => HOLES.some(([x0, z0, x1, z1, w, t, low]) => { const L = Math.hypot(x1 - x0, z1 - z0), a = ((x - x0) * (x1 - x0) + (z - z0) * (z1 - z0)) / L, b = ((z - z0) * (x1 - x0) - (x - x0) * (z1 - z0)) / L; return a > 0 && a < L && Math.abs(b) < w && y < t && y > low; });
  for (let u = 41; u < 104.4; u += 0.7) for (let c = -7.3; c < 0; c += 0.4) { const [x, z] = at(u, c), y = hf.getHeight(x, z); assert.ok(y > 511 || y < rpFloor(u) || cut(x, z, y), `ground at ${u.toFixed(1)}, ${c.toFixed(1)}: ${y.toFixed(1)}`); assert.ok(!cut(x, z, 511.5)); }
  assert.ok(world.groundAt(...at(80, -6), 512).y > 511, 'one rides over it');
});
