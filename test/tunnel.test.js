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
import { neighbours, inside } from '../src/world/walls/junction.js';
import { buildGraph } from '../src/robot/graph.js';
import { mouthField } from '../src/world/roads/build.js';
import { Heightfield } from '../src/core/heightfield.js';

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

test('tunnel and deck with a bend: closed on the outer side, open on the inner one', () => {
  const w = new CollisionWorld({ getHeight: () => 520, lakeLevel: 372.13 });
  const P = [{ x: 0, z: 0, y: 500, top: 505 }, { x: 40, z: 0, y: 500, top: 505 }, { x: 70, z: 22, y: 500, top: 505 }]; // 36°
  w.addTunnel(P, 6, { id: 't' });
  w.addDeck(P.map((p) => ({ ...p, y: 540 })), 6, { id: 'd' });
  for (let f = -30; f <= 60; f += 5) { // round the corner, 2.6 m out on both sides
    const a = (f * Math.PI) / 180;
    for (const r of [0.5, 1.5, 2.6]) {
      const x = 40 + Math.sin(a) * r, z = -Math.cos(a) * r;
      assert.equal(w.groundAt(x, z, 500).y, 500, `floor at ${f}°, ${r} m`);
      assert.equal(w.groundAt(x, z, 540).y, 540, `deck at ${f}°, ${r} m`);
    }
  }
  const c = Math.tan(Math.atan2(22, 30) / 2) * 3; // where the two outer sides meet, `c` past the joint
  assert.ok(w.collide(40 + c, -3, 0.3, 500).hit, 'the outer walls meet in a corner');
  assert.ok(!w.collide(40, 2.5, 0.3, 500).hit, 'the inner walls stop at theirs');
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

// ---- the real data: the through-barrels (Barre, Fraisse, Ouchy, Chauderon with its slip road, Montbenon)
const json = JSON.parse(zlib.gunzipSync(fs.readFileSync(fileURLToPath(new URL('../public/data/walls/walls.json.gz', import.meta.url)))));
const walls = parseWalls(json);
const SIGNED = { 'barrel-45873086': 2.8, 'barrel-1243248404': 2.8 };     // m: the sign at the mouth, where it stands lower than usual (Chemin de Montolivet, w19)

test('walls data: every barrel becomes a tunnel floor; its portals are open over the road', async () => {
  const barrels = walls.filter((w) => w.kind === 'barrel');
  assert.ok(barrels.length >= 6, `${barrels.length} barrels`);
  for (const b of barrels) {
    const ax = tunnelAxis(b.pts);
    assert.equal(ax.length, b.pts.length + 2);
    assert.ok(Math.abs(Math.hypot(ax[0].x - b.pts[0].x, ax[0].z - b.pts[0].z) - TUN_EXT) < 1e-6);
    assert.ok(ax.every((p) => p.top - p.y > (SIGNED[b.id] ?? (b.open[0] > 3 ? 3.5 : 2.3))), 'headroom'); // (the narrow one is for pedestrians, w16: Fraisse)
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
      if (d < p.open[0] / 2 - 0.1) assert.ok(o.yMin > p.y0 + 1.95 || o.yMax < p.y0 + 0.15, `portal ${p.y0}: blocked by a wall ${o.yMin}–${o.yMax}`);
    }
  }
});

// The grid's step up to the hill stood in front of the headwalls as spikes, in closed mouths right across the opening (w15).
test('tunnel mouths: no ground stands in front of the opening', async () => {
  const hf = await Heightfield.load();
  const mouths = walls.filter((w) => w.kind === 'portal' && w.open && w.y0 != null);
  assert.ok(mouths.length > 12);
  for (const w of mouths) {
    const a = w.pts[0], b = w.pts[w.pts.length - 1], L = Math.hypot(b.x - a.x, b.z - a.z), ux = (b.x - a.x) / L, uz = (b.z - a.z) / L;
    const at = (l, o) => [(a.x + b.x) / 2 + ux * l + a.nx * o, (a.z + b.z) / 2 + uz * l + a.nz * o];
    const street = hf.getHeight(...at(0, 5));
    for (let l = -w.open[0] / 2 + 0.3; l < w.open[0] / 2; l += 0.5) for (const o of [0.1, 0.6, 1.2, 2, 2.8]) {
      const [x, z] = at(l, o), up = hf.getHeight(x, z) - Math.max(w.y0, w.y0 + (street - w.y0) * (o / 5));
      assert.ok(up < 0.5, `mouth ${w.id}: ground ${up.toFixed(2)} m over the street at (${x.toFixed(1)}, ${z.toFixed(1)}), ${o} m before it`);
    }
  }
});

test('open tunnels: floor from wall to wall, nothing in the way, walls all along (also where a slip road joins)', async () => {
  const world = new CollisionWorld(await Heightfield.load());
  await registerColliders(world, { assets: { loadJSON: async () => json } });
  const barrels = walls.filter((w) => w.kind === 'barrel');
  assert.ok(barrels.some((w) => w.into), 'Tunnel de Chauderon: its slip road');
  for (const w of barrels) {
    const h = w.open[0] / 2, room = neighbours(w, walls);
    for (let k = 0; k + 1 < w.pts.length; k++) {
      const a = w.pts[k], b = w.pts[k + 1], L = Math.hypot(b.x - a.x, b.z - a.z), ux = (b.x - a.x) / L, uz = (b.z - a.z) / L;
      for (let s = 0; s < L; s += 0.5) {
        const y = a.yb + ((b.yb - a.yb) * s) / L, at = (l) => [a.x + ux * s - uz * l, a.z + uz * s + ux * l];
        for (const l of [-h + 0.6, -h / 2, 0, h / 2, h - 0.6]) {
          const [x, z] = at(l), g = world.groundAt(x, z, y), here = `${w.id} at (${x.toFixed(1)}, ${z.toFixed(1)})`;
          assert.ok(Math.abs(g.y - y) < 0.12, `${here}: floor ${(g.y - y).toFixed(2)} m off`);
          assert.ok(!world.collide(x, z, 0.35, y).hit, `${here}: something in the way`);
        }
        if (k === 0 && s < 0.5) continue;
        for (const l of [-h - 0.02, h + 0.02]) {
          const [x, z] = at(l);
          if (!inside(x, z, room)) assert.ok(world.collide(x, z, 0.35, y).hit, `${w.id}: no wall at (${x.toFixed(1)}, ${z.toFixed(1)})`);
        }
      }
    }
  }
});

// In front of a mouth the street is drawn on an eased grade, the bike rides the tunnel's floor and then the ground: at the
// Tunnel de la Barre it sank into the road up to the saddle (w15).
test('tunnel mouths: the bike rides where the road is drawn', async () => {
  const hf = await Heightfield.load();
  const { mouths } = JSON.parse(fs.readFileSync(fileURLToPath(new URL('../public/data/roads/render.json', import.meta.url))));
  const world = new CollisionWorld(hf);
  await registerColliders(world, { assets: { loadJSON: async () => json } });
  const road = mouthField(hf, mouths);
  assert.ok(mouths.length >= 6);
  for (const [x, z, ux, uz, half, , y0] of mouths) for (const l of [-1, 0, 1].map((k) => k * Math.min(1.5, half - 0.6))) {
    // riding in, from 12 m or from the wall that stands across the way in (w16: the passage beside Avenue William-Fraisse comes
    // out at the foot of the wall along the street)
    const wall = world.raycast(x + ux * 0.3 - uz * l, z + uz * 0.3 + ux * l, ux, uz, 12, y0);
    // (or from the mouth of the next tunnel: in there its floor is the road, w19, Chemin de Montolivet)
    const next = mouths.map((m) => ({ d: (m[0] - x) * ux + (m[1] - z) * uz - 0.5, o: Math.abs((m[1] - z) * ux - (m[0] - x) * uz), a: m[2] * ux + m[3] * uz, y: m[6] })).find((m) => m.d > 0.5 && m.d < 12 && m.o < 2 && m.a < -0.8);
    let y = next ? next.y : Infinity;
    for (let s = Math.min(wall ? wall.dist - 0.4 : 12, next?.d ?? 12); s >= 0; s -= 0.25) {
      const px = x + ux * s - uz * l, pz = z + uz * s + ux * l;
      y = world.groundAt(px, pz, y).y;
      const off = y - road.getHeight(px, pz);
      assert.ok(Math.abs(off) < 0.2, `mouth ${x}, ${z}: ${off.toFixed(2)} m off the road ${s} m before it, ${l} m beside its middle`);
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

test('tunnel: its side walls end under the ground over it, a street over the crown is free (w19)', () => {
  // the ground lies 0.2 m lower than the wall's top between x = 0 and 20, falls to the road at the mouth, and is a hill elsewhere
  const ground = (x) => (x > 45 ? 500 : x >= 0 && x <= 20 ? 504.3 : 508);
  const w = new CollisionWorld({ getHeight: ground, lakeLevel: 372.13 });
  w.addTunnel([{ x: -50, z: 0, y: 500, top: 504.5 }, { x: 50, z: 0, y: 500, top: 504.5 }], 7, { id: 't' });
  assert.ok(!w.collide(10, 3.4, 0.4, 504.3).hit, 'a rider on the street over it');
  for (const x of [-30, 10, 48]) assert.ok(w.collide(x, 3.4, 0.4, 500).hit, `in the tunnel at ${x} the wall holds`);
});
