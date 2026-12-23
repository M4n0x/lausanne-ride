// Road tunnels (w13): a floor under the hill (CollisionWorld.addTunnel), open through-portals, the robot graph.
// Synthetic hill + the real walls data (public/data, committed). Run: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { CollisionWorld, TUNNEL_REACH } from '../src/physics/collision.js';
import { createBikeState, stepBike, STEP } from '../src/physics/bike-physics.js';
import { parseWalls } from '../src/world/walls/format.js';
import { registerColliders, tunnelAxis, TUN_EXT } from '../src/world/walls/colliders.js';
import { buildGraph } from '../src/robot/graph.js';

// a 10 m hill between x = −20 and 20 (steep 2 m flanks), flat ground at 500 elsewhere; a tunnel through it at
// ground level, 7 m wide, 4.5 m high, its floor reaching 3 m out of each face (like walls/colliders.js)
const hill = (x) => 500 + 10 * Math.min(1, Math.max(0, (20 - Math.abs(x)) / 2 + 1));
function hillWorld() {
  const w = new CollisionWorld({ getHeight: (x) => hill(x), lakeLevel: 372.13 });
  w.addTunnel([{ x: -23, z: 0, y: 500, top: 504.5 }, { x: 23, z: 0, y: 500, top: 504.5 }], 7, { id: 't', wallCut: 3 });
  w.addWall(-20, -10, -20, -3.5, { yMin: 499, yMax: 511 }); // headwalls beside the opening
  w.addWall(-20, 3.5, -20, 10, { yMin: 499, yMax: 511 });
  w.addWall(-20, -3.5, -20, 3.5, { yMin: 504.5, yMax: 511 }); // lintel
  return w;
}
const ride = (w, st, input, seconds) => { for (let i = 0; i < Math.round(seconds / STEP); i++) stepBike(st, input, STEP, w); return st; };

test('tunnel floor: the ground near the floor, the hill above it; ceiling and floor for cameras', () => {
  const w = hillWorld();
  const g = {};
  assert.equal(w.groundAt(0, 0, 500, g).y, 500);
  assert.equal(g.deckKind, 'tunnel');
  assert.equal(g.ceil, 504.5);
  assert.equal(w.groundAt(0, 0, 510, g).y, 510, 'a rider on the hill stays on it');
  assert.equal(g.kind, 'terrain');
  assert.equal(w.groundAt(0, 0, Infinity, g).y, 510, 'spawning: the top surface');
  assert.equal(w.groundAt(0, 0, 500 + TUNNEL_REACH + 0.1, g).y, 510);
  assert.equal(w.groundAt(0, 5, 500, g).y, 510, 'beside the tunnel: the hill');
  assert.equal(w.ceilingAt(0, 0, 502), 504.5);
  assert.equal(w.ceilingAt(0, 0, 510), Infinity);
  assert.equal(w.floorAt(0, 0, 503), 500);
  assert.equal(w.floorAt(0, 0, 511), 510);
  assert.equal(w.ceilingAt(0, 0, NaN), Infinity);
});

test('tunnel: a bike rides through in both directions, the walls keep it in, the hill top stays rideable', () => {
  const w = hillWorld();
  for (const dir of [1, -1]) {
    const st = createBikeState({ x: -40 * dir, z: 0, heading: dir * Math.PI / 2 }, w);
    let maxY = -Infinity;
    for (let i = 0; i < 20 / STEP; i++) { stepBike(st, { throttle: 1 }, STEP, w); if (Math.abs(st.x) < 20) maxY = Math.max(maxY, st.y); }
    assert.ok(st.x * dir > 40, `came out (x ${st.x.toFixed(1)})`);
    assert.ok(maxY < 500.1, `stayed on the floor (max y ${maxY.toFixed(2)})`);
  }
  // steering into the side wall: stays inside
  const st = createBikeState({ x: -30, z: 0, heading: Math.PI / 2 }, w);
  let maxZ = 0;
  for (let i = 0; i < 12 / STEP; i++) { stepBike(st, { throttle: 1, steer: Math.abs(st.x) < 18 ? 1 : 0 }, STEP, w); if (Math.abs(st.x) < 19) maxZ = Math.max(maxZ, Math.abs(st.z)); }
  assert.ok(maxZ < 3.5, `inside the walls (|z| ${maxZ.toFixed(2)})`);
  // on the hill, across the tunnel
  const top = createBikeState({ x: 0, z: -20, heading: Math.PI }, w);
  assert.equal(top.y, 510);
  ride(w, top, { throttle: 1 }, 10);
  assert.ok(top.z > 15 && Math.abs(top.y - 510) < 0.01, `rode over the top (z ${top.z.toFixed(1)}, y ${top.y.toFixed(2)})`);
});

// ---- the real data: three through-barrels (Barre, Fraisse, Ouchy)
const json = JSON.parse(zlib.gunzipSync(fs.readFileSync(fileURLToPath(new URL('../public/data/walls/walls.json.gz', import.meta.url)))));
const walls = parseWalls(json);

test('walls data: every barrel becomes a tunnel floor; its portals are open over the road', async () => {
  const barrels = walls.filter((w) => w.kind === 'barrel');
  assert.ok(barrels.length >= 3, `${barrels.length} barrels`);
  for (const b of barrels) {
    const ax = tunnelAxis(b.pts);
    assert.equal(ax.length, b.pts.length + 2);
    assert.ok(Math.abs(Math.hypot(ax[0].x - b.pts[0].x, ax[0].z - b.pts[0].z) - TUN_EXT) < 1e-6);
    assert.ok(ax.every((p) => p.top - p.y > 3.5), 'headroom');
  }
  const segs = [], tunnels = [];
  const world = { addWall: (...a) => segs.push(a), addTunnel: (...a) => tunnels.push(a) };
  const r = await registerColliders(world, { assets: { loadJSON: async () => json } });
  assert.equal(r.tunnels, barrels.length);
  assert.equal(tunnels.length, barrels.length);
  // no portal piece of a through-barrel blocks a rider on the road in the middle of the opening
  for (const p of walls.filter((w) => w.kind === 'portal' && w.thru)) {
    const a = p.pts[0], b = p.pts[p.pts.length - 1], cx = (a.x + b.x) / 2, cz = (a.z + b.z) / 2;
    for (const [x0, z0, x1, z1, o] of segs) {
      const dx = x1 - x0, dz = z1 - z0, l2 = dx * dx + dz * dz || 1;
      const t = Math.min(1, Math.max(0, ((cx - x0) * dx + (cz - z0) * dz) / l2));
      const d = Math.hypot(cx - x0 - dx * t, cz - z0 - dz * t);
      if (d < 2.5) assert.ok(o.yMin > p.y0 + 1.95 || o.yMax < p.y0 + 0.15, `portal ${p.y0}: blocked by a wall ${o.yMin}–${o.yMax}`);
    }
  }
});

test('robot graph: tunnel ways run through the barrels (and only there)', async () => {
  const w = new CollisionWorld({ getHeight: () => 1e4, lakeLevel: 372.13 }); // a hill over everything
  await registerColliders(w, { assets: { loadJSON: async () => json } });
  assert.equal(w.tunnels.length, walls.filter((x) => x.kind === 'barrel').length);
  // a tunnel way along each barrel axis (ys = floor) is in the graph; one beside it is not
  const ways = [];
  w.tunnels.forEach((t, i) => {
    const P = t.points.slice(1, -1);
    ways.push({ id: 1000 + i, kind: 'secondary', tunnel: true, pts: P.flatMap((p) => [p.x, p.z]), ys: P.map((p) => p.y), nodes: P.map((_, k) => `t${i}:${k}`) });
    ways.push({ id: 2000 + i, kind: 'secondary', tunnel: true, pts: P.flatMap((p) => [p.x + 30, p.z]), ys: P.map((p) => p.y), nodes: P.map((_, k) => `u${i}:${k}`) });
  });
  const g = buildGraph({ ways }, { world: w, bounds: { xMin: -1250, xMax: 1250, zMin: -1500, zMax: 1500 } });
  assert.deepEqual(g.ways.map((x) => x.id).sort(), w.tunnels.map((_, i) => 1000 + i));
  assert.equal(g.skipped.tunnel, w.tunnels.length);
});
