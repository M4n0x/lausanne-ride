// The entrance of the Hôtel Royal Savoy (report 113): the porch is closed from the tower to the gutter, one rides from the street to both arches, nothing stands in the drive,
// and its asphalt is one piece from the kerb to the house. Model: src/world/hero-palud/savoy-porch.js; ground: pipeline/cover/savoy.json.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { assets } from '../src/core/assets.js';
import { Heightfield } from '../src/core/heightfield.js';
import { CollisionWorld } from '../src/physics/collision.js';
import { createBikeState, stepBike, STEP } from '../src/physics/bike-physics.js';
import { Builder } from '../src/world/hero-palud/geom.js';
import { KNOWN } from '../src/world/hero-palud/known.js';
import { PO, YARD, at, eaves, gutter } from '../src/world/hero-palud/savoy-porch.js';

const hf = await Heightfield.load(), world = new CollisionWorld(hf), F = KNOWN.savoy.frame(), read = (f) => JSON.parse(fs.readFileSync(new URL(`../${f}`, import.meta.url)));
for (const m of ['walls', 'stairs', 'hero-palud', 'props']) await (await import(`../src/world/${m}/colliders.js`)).registerColliders(world, { assets, heightfield: hf, config: {} });
const xz = ([u, c]) => { const p = F(u, 0, c); return [p[0], p[2]]; };
const inside = (R, x, y) => { let n = false; for (let i = 0, j = R.length - 1; i < R.length; j = i++) if ((R[i][1] > y) !== (R[j][1] > y) && x < R[i][0] + ((y - R[i][1]) * (R[j][0] - R[i][0])) / (R[j][1] - R[i][1])) n = !n; return n; };
const toEdge = (R, x, y) => Math.min(...R.map((a, i) => { const b = R[(i + 1) % R.length], d = [b[0] - a[0], b[1] - a[1]], t = Math.max(0, Math.min(1, ((x - a[0]) * d[0] + (y - a[1]) * d[1]) / (d[0] ** 2 + d[1] ** 2 || 1))); return Math.hypot(a[0] + t * d[0] - x, a[1] + t * d[1] - y); }));

/** Heights of all faces over the point [u, c], from the top. */
function faces(T, p) {
  const [x, z] = xz(p), out = [];
  for (const P of T) {
    const x1 = P[0] - x, z1 = P[2] - z, x2 = P[3] - x, z2 = P[5] - z, x3 = P[6] - x, z3 = P[8] - z, a = x2 * z3 - x3 * z2, b = x3 * z1 - x1 * z3, c = x1 * z2 - x2 * z1, s = a + b + c;
    if (Math.abs(s) > 1e-7 && ((a >= 0 && b >= 0 && c >= 0) || (a <= 0 && b <= 0 && c <= 0))) out.push((a * P[1] + b * P[4] + c * P[7]) / s);
  }
  return out.sort((p_, q) => q - p_);
}

test('porch: no gap between roof, gables and eave, near and far; one gutter line under the tiles', () => {
  const ring = eaves();
  for (const lod of ['near', 'far']) {
    const B = new Builder(); KNOWN.savoy.build(B, { lod });
    const all = Object.values(B.parts).flatMap(({ pos: P }) => Array.from({ length: P.length / 9 }, (_, i) => P.slice(9 * i, 9 * i + 9))).filter((P) => Math.max(P[1], P[4], P[7]) > 415 && Math.min(P[1], P[4], P[7]) < 420);
    const holes = [];
    for (let u = 23; u < 43.7; u += 0.23) for (let c = -4.2; c < 4.1; c += 0.23) if (inside(ring, u, c) && toEdge(ring, u, c) > 0.05 && !(faces(all, [u, c])[0] > PO.eave - 0.05)) holes.push([u.toFixed(2), c.toFixed(2)]);
    assert.deepEqual(holes, [], `${lod}: sky between the tiles`);
    if (lod === 'far') continue;
    // the gutter follows the tiles above it, over both arches too: 6 cm inside it the roof lies at its height
    const G = gutter(10), mid = [33.4, -1];
    for (let i = 1; i + 1 < G.length; i++) { const [u, c, y] = G[i], l = Math.hypot(mid[0] - u, mid[1] - c), h = faces(all, [u + ((mid[0] - u) / l) * 0.06, c + ((mid[1] - c) / l) * 0.06]); assert.ok(h.some((v) => Math.abs(v - y) < 0.1), `gutter at ${u.toFixed(1)}, ${c.toFixed(1)}: ${y.toFixed(2)}, roof ${h.map((v) => v.toFixed(2))}`); }
    assert.ok(Math.max(...G.map((p) => p[2])) > PO.eave + 0.8, 'it swings up over the arches');
  }
});

/** A bicycle ridden from point to point at an easy pace: where it is at the end, and its slowest speed on the way after the start. */
function ride(path) {
  const [a, b] = path, st = createBikeState({ x: a[0], z: a[1], heading: Math.atan2(b[0] - a[0], -(b[1] - a[1])) }, world);
  let k = 1, slow = Infinity, t = 0;
  for (; t < 60 && k < path.length; t += STEP) {
    const [x, z] = path[k], d = Math.hypot(x - st.x, z - st.z); if (d < (k + 1 < path.length ? 1.6 : 0.8)) { k++; continue; }
    let e = Math.atan2(x - st.x, -(z - st.z)) - st.heading; e = Math.atan2(Math.sin(e), Math.cos(e));
    stepBike(st, { steer: Math.max(-1, Math.min(1, e * 3)), throttle: st.speed < 3 ? 1 : 0, brake: st.speed > 4 }, STEP, world);
    if (t > 2.5) slow = Math.min(slow, st.speed);
  }
  return { k, st, slow };
}

test('one rides from the street, on either side of the island, over the forecourt, up the steps to both arches, and down again', () => {
  const on = (g, t) => xz(at(g, (g.stairs[0] + g.stairs[1]) / 2, t)), [east, west] = PO.gables, long = (c) => xz([(PO.long.u[0] + PO.long.u[1]) / 2, c]);
  for (const [name, lane] of [['left', [[-440.6, 262], [-440.9, 270], [-441.2, 277]]], ['right', [[-447, 261], [-447, 270], [-446.6, 277]]]]) {
    for (const [to, end] of [['west arch', [[-434, 292], on(west, 9), on(west, 5.5), on(west, 1.6)]], ['east arch', [[-430, 290], xz([36.5, 7.6]), xz([27, 8.4]), xz([21, 8]), on(east, 8), on(east, 5.5), on(east, 1.8)]], ['long steps', [[-430, 290], xz([38, 9]), long(7.4), long(5.5), long(2.2)]]]) {
      const P = [...lane, ...end], up = ride(P); assert.equal(up.k, P.length, `${name} lane, ${to}: stopped at ${up.st.x.toFixed(1)}, ${up.st.z.toFixed(1)}`);
      assert.ok(up.slow > 0.8, `${name} lane, ${to}: a hard stop on the way (${up.slow.toFixed(2)} m/s)`); assert.ok(Math.abs(up.st.y - PO.floor) < 0.1, `${to}: on the landing (${up.st.y.toFixed(2)})`);
      const down = ride([...end].reverse()); assert.equal(down.k, end.length, `${to}, down: stopped at ${down.st.x.toFixed(1)}, ${down.st.z.toFixed(1)}`); assert.ok(down.slow > 0.8, `${to}: a hard stop on the way down (${down.slow.toFixed(2)} m/s)`);
    }
  }
});

test('nobody rides through a pillar, a pier, a machine or the railing over the ramp', () => {
  const hit = ([x, z], y = hf.getHeight(x, z)) => world.collide(x, z, 0.3, y).hit || world.insideSolid(x, z, y);
  for (const p of YARD.pillars) assert.ok(hit(p), `pillar ${p}`);
  for (const [z] of YARD.posts) assert.ok(hit([YARD.island.x, z]), `island ${z}`);
  for (let i = 0; i + 1 < YARD.pit.length; i++) { const [a, b] = [YARD.pit[i], YARD.pit[i + 1]]; assert.ok(hit([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], 411.1), `railing ${i}`); }
  for (const g of PO.gables) for (const s of [-2.2, 2.2]) assert.ok(hit(xz(at(g, s, 0.1)), PO.floor), `pier ${s}`);
});

test('nothing stands in the drive: no fence, lamp, stop or gate of the general build', () => {
  const D = read('public/data/props/props.json'), lane = [[-450, 262], [-449.4, 266.2], [-449.4, 279], [-441, 290], [-428, 293], [-414, 300], [-409, 293], [-420, 287], [-432, 284], [-438.6, 279], [-439.3, 270], [-438, 265.5]], off = [];
  for (const [i, f] of D.fences.entries()) for (let k = 1; k + 3 < f.length; k += 2) for (let s = 0; s <= 1; s += 0.1) { const x = (f[k] + (f[k + 2] - f[k]) * s) / 10, z = (f[k + 1] + (f[k + 3] - f[k + 1]) * s) / 10; if (inside(lane, x, z)) { off.push(`fence ${i}`); s = 2; } }
  const flat = (name, n, a, unit) => { for (let i = 0; i + n <= D[name].length; i += n) { const x = D[name][i + a] / unit, z = D[name][i + a + 1] / unit; if (inside(lane, x, z)) off.push(`${name} ${x}, ${z}`); } };
  flat('lamps', 3, 0, 10); flat('stops', 5, 0, 10); flat('park', 7, 1, 100);
  assert.deepEqual([...new Set(off)], []);
});

test('the forecourt is one warm asphalt from the kerb of the street to the house, with its stone lines on it', async () => {
  const { WARM_ASPHALT } = await import('../src/world/terrain/cover.js'), { pieces } = read('pipeline/cover/savoy.json'), drive = pieces.filter((p) => String(p.rgb) === String(WARM_ASPHALT.rgb)), lines = pieces.filter((p) => String(p.rgb) === String(WARM_ASPHALT.line));
  assert.deepEqual(drive.map((p) => p.n), ['drive', 'ramp of the garage']); assert.ok(lines.length > 10);
  for (const p of [[-453, 262], [-444, 263], [-437, 267], [-436.9, 270.4], [-452, 268], [-438, 279], [-430, 283], [-444, 285], [-425, 300], [-410, 290], [-400, 300], xz([33, 4.5]), xz([44, 3]), xz([24, 5])]) assert.ok(inside(drive[0].p, ...p), `${p} is another ground`);
  for (const l of lines) assert.ok(l.p.some((p) => inside(drive[0].p, ...p)), `line off the drive: ${l.p[0]}`);
  assert.ok(pieces.indexOf(drive[0]) < pieces.indexOf(lines[0]), 'lines lie on the asphalt (the last piece wins)');
  const [r, , b] = WARM_ASPHALT.albedo; assert.ok(r > 1.4 * b && r > 0.35, 'light and warm, not the near black of the streets');
});
