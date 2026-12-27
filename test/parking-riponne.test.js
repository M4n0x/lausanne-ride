// The car park of the Place de la Riponne and the mouths of tunnels (report 72): no sheet in an opening, the front as on the photos. Owner: riponne.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import assets from '../src/core/assets.js';
import { Heightfield } from '../src/core/heightfield.js';
import { CollisionWorld } from '../src/physics/collision.js';
import { buildRoads, decodeAreas } from '../src/world/roads/build.js';
import { registerColliders } from '../src/world/walls/colliders.js';
import { buildWallArrays } from '../src/world/walls/index.js';
import { parseWalls, unpackWalls, WALLS_FILE } from '../src/world/walls/format.js';
import { loadGroundHoles, HOLE_SLOTS } from '../src/world/terrain/ground-shader.js';
import { at, frame, edge, top, withFront, POSTS, START, END, HALL, HOLES, BAND } from '../src/world/riponne/parking.js';

const [hf, roads, render, raw, areas] = await Promise.all([Heightfield.load(), assets.loadJSON('roads/roads.json'), assets.loadJSON('roads/render.json'), assets.loadJSON(WALLS_FILE), assets.loadBinary('roads/areas.bin.gz')]);
const walls = parseWalls(raw), ground = (x, z) => hf.getHeight(x, z);

/** Triangles [a, b, c] of what is laid on the ground near (x, z) */
function* laid(geos, x, z, r) {
  for (const g of ['asphalt', 'sidewalk', 'gravel', 'pavers', 'slabs', 'curb']) {
    const { position: P, index: I } = geos[g].arrays();
    for (let i = 0; i < I.length; i += 3) if (Math.hypot(P[I[i] * 3] - x, P[I[i] * 3 + 2] - z) < r) yield [g, [0, 1, 2].map((j) => [P[I[i + j] * 3], P[I[i + j] * 3 + 1], P[I[i + j] * 3 + 2]])];
  }
}

/** Steeper than any street (75 %)? A long triangle of a ramp through a tunnel climbs, too. */
const steep = ([a, b, c]) => { const u = b.map((v, k) => v - a[k]), v = c.map((q, k) => q - a[k]), n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; return Math.abs(n[1]) < 0.8 * Math.hypot(...n); };

test('no pavement, kerb or street hangs down in the mouth of a tunnel or a car park (report 72)', async () => {
  const heads = unpackWalls(raw).walls.filter((w) => w.k === 'portal' && w.open?.[0] > 3), bad = [];
  assert.ok(heads.length > 12);
  const by = (w) => heads.some(({ p }) => { for (let i = 0; i < w.pts.length; i += 2) if (Math.hypot(w.pts[i] - p[0], w.pts[i + 1] - p[1]) < 60) return true; return false; });
  const { geos } = await buildRoads({ roads: { ways: roads.ways.filter(by) }, render: { ...render, corners: [], islands: [] }, bridges: { structures: [], decks: [] }, areaData: decodeAreas(areas), hf });
  for (const { id, p, s, open, y0 } of heads) {
    const x = (p[0] + p[4]) / 2, z = (p[1] + p[5]) / 2, l = Math.hypot(p[4] - p[0], p[5] - p[1]), u = [(p[4] - p[0]) / l, (p[5] - p[1]) / l], n = [-u[1] * s, u[0] * s];
    for (const [g, T] of laid(geos, x, z, 15)) {
      const c = [0, 2].map((k) => (T[0][k] + T[1][k] + T[2][k]) / 3 - (k ? z : x)), Y = T.map((v) => v[1]), lo = Math.min(...Y), out = c[0] * n[0] + c[1] * n[1];
      if (Math.abs(c[0] * u[0] + c[1] * u[1]) < open[0] / 2 && out > -3 && out < 1.5 && lo < y0 + open[1] && Math.max(...Y) - lo > 1 && steep(T)) bad.push(`${id}: ${g} climbs ${(Math.max(...Y) - lo).toFixed(1)} m`);
    }
  }
  assert.deepEqual([...new Set(bad)], []);
  // ...and the sloping street in the tunnel 45873086 is still there, from mouth to mouth
  const [m, k] = heads.filter((w) => w.id === 45873086).map(({ p }) => [(p[0] + p[4]) / 2, (p[1] + p[5]) / 2]), over = [];
  const asphalt = [...laid(geos, (m[0] + k[0]) / 2, (m[1] + k[1]) / 2, 30)].filter(([g]) => g === 'asphalt').map(([, T]) => T);
  for (let f = 0.02; f < 1; f += 0.04) {
    const x = m[0] + (k[0] - m[0]) * f, z = m[1] + (k[1] - m[1]) * f, side = (p, q) => (q[0] - p[0]) * (z - p[2]) - (q[2] - p[2]) * (x - p[0]);
    if (!asphalt.some(([a, b, c]) => { const s = [side(a, b), side(b, c), side(c, a)]; return s.every((v) => v >= -1e-6) || s.every((v) => v <= 1e-6); })) over.push(f.toFixed(2));
  }
  assert.deepEqual(over, [], 'no street in the tunnel');
});

test('Parking Riponne: a white front with two open bays for cars takes the place of the wall and the grey frame', () => {
  const now = withFront(walls), front = now.filter((w) => w.kind === 'front');
  assert.equal(front.length, 1);
  assert.ok(!now.some((w) => w.id === 648051269 || w.id === 'riponne-terrasse-s'), 'the old frame or wall is still there');
  for (const w of now) if (w.id === 'riponne-terrasse-n') for (const p of w.pts) assert.ok(frame(p.x, p.z)[0] > END - 0.1, 'the old wall stands before the front');
  for (const w of now) if (w.kind !== 'front' && w.id !== 'riponne-terrasse-n') assert.equal(w, walls.find((q) => q === w), 'another wall changed');
  const a = buildWallArrays(front, ground), F = [];
  for (let i = 0; i < a.index.length; i += 3) F.push([0, 1, 2].map((j) => { const v = a.index[i + j] * 3, [s, o] = frame(a.position[v], a.position[v + 2]); return [s, a.position[v + 1], o]; }));
  assert.ok(F.length > 600 && F.length < 4000, `${F.length} triangles`);
  assert.ok(a.position.every(Number.isFinite));
  // a floor lies wherever the ground is cut out (the sky showed through)
  const lies = (s, o) => F.some(([p, q, r]) => {
    if (Math.max(p[1], q[1], r[1]) > 501.3) return false;
    const d = (q[0] - p[0]) * (r[2] - p[2]) - (r[0] - p[0]) * (q[2] - p[2]);
    if (Math.abs(d) < 1e-9) return false;
    const f = ((s - p[0]) * (r[2] - p[2]) - (r[0] - p[0]) * (o - p[2])) / d, g = ((q[0] - p[0]) * (o - p[2]) - (s - p[0]) * (q[2] - p[2])) / d;
    return f >= -1e-6 && g >= -1e-6 && f + g <= 1 + 1e-6;
  });
  const bare = [];
  for (const [x0, z0, x1, z1, hw, , low] of HOLES) if (low < 500) {
    const [a, b] = [frame(x0, z0), frame(x1, z1)], [s0, s1, o0, o1] = Math.abs(a[0] - b[0]) < 0.1 ? [HALL.s0, HALL.s1, b[1], a[1]] : [a[0], b[0], a[1] - hw, a[1] + hw];
    for (let s = s0 + 0.07; s < s1; s += 0.35) for (let o = Math.max(o0, s < HALL.s1 ? -HALL.deep : -0.1) + 0.03; o < o1; o += 0.35) if (!lies(s, o)) bare.push(`${s.toFixed(1)}, ${o.toFixed(1)}`);
  }
  assert.deepEqual(bare, [], 'no floor');
  // looking in at the height of a driver: the first thing behind the arm is the end of the hall, 15 m in
  const hit = (s, y) => {
    let best = Infinity;
    for (const [p, q, r] of F) {
      const d = (q[0] - p[0]) * (r[1] - p[1]) - (r[0] - p[0]) * (q[1] - p[1]);
      if (Math.abs(d) < 1e-9) continue;
      const f = ((s - p[0]) * (r[1] - p[1]) - (r[0] - p[0]) * (y - p[1])) / d, g = ((q[0] - p[0]) * (y - p[1]) - (s - p[0]) * (q[1] - p[1])) / d;
      if (f >= 0 && g >= 0 && f + g <= 1) best = Math.min(best, 4 - (p[2] + (q[2] - p[2]) * f + (r[2] - p[2]) * g));
    }
    return best;
  };
  for (const s of [25, 29.5, 34.7, 39]) assert.ok(hit(s, 502) > HALL.deep, `something stands in the bay at ${s} m`);
  for (const s of [8, 20, 53, 62, 80, 95]) assert.ok(hit(s, 502) < 5, `the front is open at ${s} m`);
  for (const s of POSTS.slice(0, 9)) assert.ok(hit(s, 502.2) < 4.5, `no post at ${s}`);
  for (const s of [5, 25, 40, 47, 70, 98]) assert.ok(hit(s, top(s) - 0.4) < 4.5, `no parapet at ${s}`);
});

test('Parking Riponne: the ground is cut out of the bays, not out of the terrace over them, and the front holds a rider back', async () => {
  const u = { uHoleN: { value: 0 } };
  for (const k of ['uHoleA', 'uHoleB', 'uHoleC']) u[k] = { value: Array.from({ length: HOLE_SLOTS }, () => ({ set(...v) { this.v = v; } })) };
  await loadGroundHoles(assets, u);
  assert.ok(HOLES.every((h) => u.uHoleA.value.slice(0, u.uHoleN.value).some(({ v }) => v[0] === h[0] && v[1] === h[1])), 'a hole is missing');
  for (let s = HALL.s0; s < END; s += 1) for (let o = s < 48.7 ? -14 : 0; o < edge(s) - 0.4; o += 0.5) {
    const y = ground(...at(s, o)), lid = s < 48.7 ? HOLES[0][5] : HOLES[1][5];
    assert.ok(y > lid, `the terrace has a hole at ${s.toFixed(0)}, ${o}: ${y.toFixed(2)}`);
  }
  assert.ok(BAND > HALL.ceil && HOLES[0][5] >= HALL.ceil);
  const world = new CollisionWorld(hf);
  await registerColliders(world, { assets });
  for (const s of [3, 25, 33, 44, 60, 97]) { const [x, z] = at(s, edge(s) + 3), [x1, z1] = at(s, edge(s) - 1), h = world.raycast(x, z, x1 - x, z1 - z, 4, 501); assert.ok(h && Math.abs(h.dist - 3) < 0.2, `open at ${s}`); }
});

test('Parking Riponne: the concrete wall along the bus platform is one piece to its real end, no loose stone beside it (report 129)', async () => {
  const front = withFront(walls).find((w) => w.kind === 'front'), a = buildWallArrays([front], ground), props = await assets.loadJSON('props/props.json');
  const end = frame(-124.8, -1012.2)[0];                      // where the wall ends on the map and on the laser of 2025
  assert.ok(Math.abs(START - end) < 0.5, `the wall ends ${(START - end).toFixed(1)} m off`);
  // a face from the ground of the ramp to the top, every half metre
  const F = [];
  for (let i = 0; i < a.index.length; i += 3) F.push([0, 1, 2].map((j) => { const v = a.index[i + j] * 3; return [frame(a.position[v], a.position[v + 2])[0], a.position[v + 1], frame(a.position[v], a.position[v + 2])[1]]; }));
  const face = (s, y) => F.some((T) => {
    if (T.some((v) => Math.abs(v[2] - edge(s)) > 0.25)) return false;
    const S = T.map((p, k) => { const q = T[(k + 1) % 3]; return (q[0] - p[0]) * (y - p[1]) - (q[1] - p[1]) * (s - p[0]); });
    return S.every((v) => v >= -1e-6) || S.every((v) => v <= 1e-6);
  });
  for (let s = START + 0.25; s < 15; s += 0.5) {
    const low = ground(...at(s, edge(s) + 0.5)), up = ground(...at(s, -0.6));
    assert.ok(top(s) > up + 0.6 && top(s) < up + 1.35, `top ${(top(s) - up).toFixed(2)} m over the platform at ${s}`);
    for (const y of [low + 0.05, (low + top(s)) / 2, top(s) - 0.05]) assert.ok(face(s, y), `a hole at ${s.toFixed(1)}, ${y.toFixed(1)}`);
  }
  // the mapped line of the same wall is not drawn a second time
  const loose = props.walls.flatMap((w) => { const out = []; for (let i = 1; i + 1 < w.length; i += 2) { const [s, o] = frame(w[i] * props.unit, w[i + 1] * props.unit); if (s > START - 1.5 && s < 20 && Math.abs(o) < 2) out.push(`${s.toFixed(1)}, ${o.toFixed(1)}`); } return out; });
  assert.deepEqual(loose, [], 'pieces of a stone wall in its line');
  // ... and one cannot ride through it
  const world = new CollisionWorld(hf);
  await registerColliders(world, { assets });
  for (const s of [START + 0.4, -6, -3, -0.5]) { const [x, z] = at(s, edge(s) + 2), [x1, z1] = at(s, edge(s) - 1), h = world.raycast(x, z, x1 - x, z1 - z, 3, 502); assert.ok(h && Math.abs(h.dist - 2) < 0.2, `open at ${s}`); }
});
