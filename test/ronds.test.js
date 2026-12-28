// The small roundabouts (w19): a low dome in the middle of the junction that one rides over and long buses may drive over; cars go round it. Run: npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { assets } from '../src/core/assets.js';
import { Heightfield } from '../src/core/heightfield.js';
import { buildRoads, decodeAreas } from '../src/world/roads/build.js';
import { registerColliders } from '../src/world/roads/colliders.js';
import { SurfaceGrid } from '../src/world/roads/surface.js';
import { CollisionWorld } from '../src/physics/collision.js';
import { domeOf, lift, liftAt } from '../src/physics/domes.js';
import { createBikeState, stepBike, STEP } from '../src/physics/bike-physics.js';
import { LINK_FLAGS, parseNetwork, parseLines, parseParked } from '../src/world/traffic/format.js';
import { buildLanes, connector, createTraffic, elPoint, tooSharp } from '../src/world/traffic/sim.js';
import { parseWires } from '../src/world/traffic/wires.js';
import { parseProps } from '../src/world/props/format.js';
import { layout, SIGN_KINDS } from '../src/world/props/text.js';
import { parsePeople } from '../src/world/people/crowd.js';

const { domes: TABLE } = JSON.parse(await readFile(new URL('../pipeline/roads/roundabouts.json', import.meta.url), 'utf8'));
const hf = await Heightfield.load();
const [roads, render, bridges, ab, mb] = await Promise.all([assets.loadJSON('roads/roads.json'), assets.loadJSON('roads/render.json'), assets.loadJSON('roads/bridges.json'), assets.loadBinary('roads/areas.bin.gz'), assets.loadBinary('roads/markings.json.gz')]);
const markings = JSON.parse(new TextDecoder().decode(mb)), domes = (render.domes || []).map(domeOf);
const near = (x, z, r) => domes.some((q) => Math.hypot(x - q.x, z - q.z) < r);
// (the streets round them are enough)
const ways = roads.ways.filter((w) => w.pts.some((_, i) => !(i & 1) && near(w.pts[i], w.pts[i + 1], 60)));
const built = await buildRoads({ roads: { ways }, render, bridges: { ...bridges, structures: [], decks: [] }, areaData: decodeAreas(ab), hf, markings });

test('five small roundabouts have their dome, where the laser and the photo have it; the sixth, on the Rue de Genève, went for the tram', () => {
  assert.equal(TABLE.length, 5);
  assert.deepEqual(render.domes, TABLE.map((q) => [...q.at, q.dome, q.bands]), 'render.json has them (build_roads.py)');
  // [x, z, radius, cm in the middle], the lead's own measurement
  for (const [x, z, r, cm] of [[-215.95, -1175.45, 1.72, 7], [-1150.45, -579.15, 4.0, 17], [891.85, -1040.6, 2.5, 14], [1225.6, 434.55, 2.1, 13], [33.8, -1137.5, 4.6, 8]]) {
    const q = domes.find((v) => Math.hypot(v.x - x, v.z - z) < 0.2);
    assert.ok(q && Math.abs(q.r - r) < 0.12 && Math.abs(100 * liftAt(q, 0) - cm) < 2, `(${x}, ${z})`);
    for (let d = 0.1; d < q.r; d += 0.1) assert.ok(liftAt(q, d) <= liftAt(q, d - 0.1) + 1e-9 && liftAt(q, d - 0.1) - liftAt(q, d) < 0.034, 'falls outwards, nowhere a step');
  }
  assert.equal(lift(domes, -574.15, -910.65), 0);
});

test('a dome is drawn as high as one rides on it, over the asphalt everywhere, with few triangles', () => {
  assert.equal(built.stats.domes, 5);
  assert.ok(built.stats.domeTriangles <= 1500, `${built.stats.domeTriangles} triangles`);
  const top = new SurfaceGrid(built.geos, ['asphalt', 'sidewalk']), road = new SurfaceGrid(built.geos, ['asphalt']);
  return Promise.all([top.build(), road.build()]).then(() => {
    for (const q of domes) for (let d = 0; d < q.r - 0.15; d += 0.12) for (let k = 0; k < 40; k++) {
      const a = (k / 40) * 2 * Math.PI, x = q.x + d * Math.cos(a), z = q.z + d * Math.sin(a), at = `${d.toFixed(2)} m from (${q.x}, ${q.z}) towards ${k * 9}°`;
      const t = top.top(x, z), y = t.y, g = hf.getHeight(x, z) + lift([q], x, z);
      assert.equal(t.group, 'sidewalk', at);
      assert.ok(Math.abs(y - g) < (d < q.r - 0.45 ? 0.03 : 0.05), `${at}: ${(100 * (y - g)).toFixed(1)} cm off the ground one rides on`);
      assert.ok(y - road.top(x, z).y > -0.012, `${at}: the asphalt shows through`);
    }
  });
});

test('no paint, no cover and no bay lies on a dome', () => {
  const P = built.geos.markings.arrays().position;
  for (let i = 0; i < P.length; i += 3) for (const q of domes) assert.ok(Math.hypot(P[i] - q.x, P[i + 2] - q.z) > q.r - 0.1, `paint at (${P[i].toFixed(1)}, ${P[i + 2].toFixed(1)})`);
  for (let i = 0; i < built.decals.length; i += 7) assert.ok(!domes.some((q) => Math.hypot(built.decals[i] - q.x, built.decals[i + 2] - q.z) < q.r + 0.3), 'a cover or grate');
});

test('one rides over a dome evenly, on top of it, and is not stopped', async () => {
  const world = new CollisionWorld(hf);
  await registerColliders(world, { assets, heightfield: hf });
  for (const q of domes) for (const h of [0, 1.1, 2.3, 4]) for (const v of [3, 7]) {
    const run = q.r + 4, st = createBikeState({ x: q.x - Math.sin(h) * run, z: q.z + Math.cos(h) * run, heading: h }, world);
    st.speed = v;
    let up = 0, last = st.y, jolt = 0, vy = null, least = v;
    for (let t = 0; t < 8 && Math.hypot(st.x - q.x, st.z - q.z) < run + 0.5; t += STEP) {
      stepBike(st, { throttle: 0.6 }, STEP, world);
      const y = st.y, w = (y - last) / STEP;
      assert.ok(Math.abs(y - hf.getHeight(st.x, st.z) - lift([q], st.x, st.z)) < 0.03, `(${q.x}, ${q.z}), ${v} m/s: ${(100 * (y - hf.getHeight(st.x, st.z) - lift([q], st.x, st.z))).toFixed(1)} cm off`);
      if (vy !== null) jolt = Math.max(jolt, Math.abs(y - last));
      up = Math.max(up, y - hf.getHeight(st.x, st.z)); last = y; vy = w; least = Math.min(least, st.speed);
    }
    assert.ok(up > liftAt(q, 0.3) - 0.01, `(${q.x}, ${q.z}): only ${(100 * up).toFixed(0)} cm up`);
    assert.ok(jolt < 0.03 && least > v * 0.7, `(${q.x}, ${q.z}): ${(100 * jolt).toFixed(1)} cm in one step, ${least.toFixed(1)} m/s left of ${v}`);
  }
});

const LINES = parseLines(await assets.loadJSON('traffic/lines.json'));
const NET = parseNetwork(await assets.loadJSON('traffic/network.json'));
test('the outer circle is painted as on the photo: broken, solid before the splitter islands, with teeth at the ways in', () => {
  const L = markings.lines.filter((l) => l[0] === 0), mid = (l) => { const P = l.slice(5), k = Math.floor(P.length / 4) * 2; return [P[k], P[k + 1]]; };
  // [middle of the circle, its radius, m of broken line at least, of solid line, rows of teeth: a point in each]
  for (const [x, z, r, broken, solid, teeth] of [[1225.75, 433.4, 8.42, 30, 8, [[1228.9, 425.4], [1237.2, 434.4]]], [891.85, -1040.7, 10.2, 13, 20, [[886.3, -1032.1]]],
    [-1150.45, -579.75, 9.6, 16, 5, [[-1159.6, -583.6]]], [33.8, -1137.6, 10.9, 14, 1, []], [-215.95, -1175.45, 9.5, 0, 0, [[-225.5, -1174.5]]]]) {
    const sum = [0, 0];
    for (const l of L) {
      const [a, b] = mid(l), P = l.slice(5);
      if (Math.abs(Math.hypot(a - x, b - z) - r) > 1) continue;
      let m = 0, cross = 0;
      for (let i = 2; i < P.length; i += 2) { const dx = P[i] - P[i - 2], dz = P[i + 1] - P[i - 1], d = Math.hypot(dx, dz); m += d; cross += Math.abs(dx * (P[i] - x) + dz * (P[i + 1] - z)) / Math.hypot(P[i] - x, P[i + 1] - z); }
      if (cross < 0.35 * m) sum[l[2] ? 0 : 1] += m;            // (along the circle)
    }
    assert.ok(sum[0] >= broken && sum[1] >= solid, `(${x}, ${z}): ${sum.map((v) => v.toFixed(1))} m broken and solid`);
    for (const [a, b] of teeth) assert.ok(markings.glyphs.some((g) => /tooth|teeth|give/.test(g[0]) && Math.hypot(g[1] - a, g[2] - b) < 0.8), `no tooth at (${a}, ${b})`);
  }
  // no line runs up to the dome of the Rue du Valentin: what the first survey took for one were the wires and their shadow
  for (const l of L) for (let i = 5; i < l.length; i += 2) assert.ok(Math.hypot(l[i] + 215.95, l[i + 1] + 1175.45) > 5, 'a line at the dome');
});

const PROPS = parseProps(await assets.loadJSON('props/props.json'));
test('nothing stands in the small roundabouts: no lamp, pole, sign or parked car, and no way of the people', async () => {
  const { nodes: N, edges: E } = parsePeople(await assets.loadBinary('people/people.bin.gz'));
  const wires = parseWires(await assets.loadJSON('traffic/wires.json'));
  const free = (k, x, z, r) => { for (const q of TABLE) assert.ok(Math.hypot(x - q.at[0], z - q.at[1]) > r(q), `${k} at (${x}, ${z}) in ${q.name}`); };
  let n = 0;
  for (const [k, list] of Object.entries(PROPS)) if (Array.isArray(list)) for (const p of list) if (Number.isFinite(p?.x) && Number.isFinite(p?.z)) { free(k, p.x, p.z, (q) => q.ring); n++; }
  for (const p of wires.poles) { free('a pole', p.x, p.z, (q) => q.ring); n++; }
  for (const p of parseParked(await assets.loadJSON('traffic/parked.json'))) { free('a parked car', p.x, p.z, (q) => q.ring + 1); n++; }
  assert.ok(n > 5000, `${n} things looked at`);
  for (let e = 0; e < E.n; e++) for (let k = 0, m = 20; k <= m; k++) {
    const a = E.a[e], b = E.b[e];
    free('a way of the people', N.x[a] + ((N.x[b] - N.x[a]) * k) / m, N.z[a] + ((N.z[b] - N.z[a]) * k) / m, (q) => q.dome.at(-2));
  }
});

test('cars go round the middle, always with the dome on their left, and off it by the first exit without going round', () => {
  const { lanes, junctions } = buildLanes(NET), rounds = junctions.filter((j) => j.round), p = {}, w = {};
  assert.equal(rounds.length, 5, 'network.json knows them (build_traffic.py)');
  for (const j of rounds) {
    const { x, z, r, ring, out } = j.round, at = `(${x}, ${z})`;
    let ways = 0, rights = 0;
    for (const a of j.inLanes) for (const b of j.outLanes) {
      const A = lanes[a], B = lanes[b];
      if (A.link === B.link) continue;
      elPoint(A, A.len, p); elPoint(B, 0, w);
      assert.ok(!tooSharp(j, p.dx * w.dx + p.dz * w.dz), `${at}: one gets everywhere`);
      for (const [q, el] of [[p, A], [w, B]]) assert.ok(Math.abs(Math.hypot(q.x - x, q.z - z) - out) < 0.8, `${at}: lane ${el.id} ends ${Math.hypot(q.x - x, q.z - z).toFixed(1)} m from the middle, the outer circle is at ${out}`);
      const P = connector(NET, A, B).pts;
      let sum = 0, far = 0;
      for (let i = 0; i < P.length; i += 2) {
        const d = Math.hypot(P[i] - x, P[i + 1] - z);
        assert.ok(d > r + 1.5 && d > ring - 0.3 && d < out + 1, `${at}, lane ${a} to ${b}: ${d.toFixed(1)} m from the middle`);
        if (i) { let t = Math.atan2(P[i - 1] - z, P[i - 2] - x) - Math.atan2(P[i + 1] - z, P[i] - x); t = Math.atan2(Math.sin(t), Math.cos(t)); assert.ok(t > -0.03, `${at}, lane ${a} to ${b}: it turns back`); sum += t; }
      }
      // (seen from above against the clock: the bearing from the middle falls from the one of the entry to that of the exit, once and no more)
      far = (Math.atan2(P[1] - z, P[0] - x) - Math.atan2(P.at(-1) - z, P.at(-2) - x) + 4 * Math.PI) % (2 * Math.PI);
      assert.ok(Math.abs(sum - far) < 0.05, `${at}, lane ${a} to ${b}: ${(sum * 57.3).toFixed(0)} degrees round, not ${(far * 57.3).toFixed(0)}`);
      ways++; if (far < 1.75) rights++;
    }
    assert.ok(ways >= 6 && rights >= 2, `${at}: ${ways} ways through it, ${rights} by the first exit`);
  }
});

test('the traffic flows round them: nobody drives over the dome, nobody waits for ever, long buses get through', () => {
  let buses = 0;
  const all = new Map();           // (in a quiet quarter one car a minute: counted over the three runs)
  for (const q of TABLE) for (const seed of [2, 3, 6]) {
    const [x, z] = q.at, sim = createTraffic(NET, { seed, maxCars: 150, maxBuses: 24, lines: LINES.lines, heightAt: () => 0 }), stands = new Map(), inside = new Set();
    let passed = 0, longest = 0;
    for (let i = 0; i < 30 * 150; i++) {
      sim.step(1 / 30, { x: x + 15, z: z + 10 });
      for (const c of sim.cars) {
        const d = Math.hypot(c.x - x, c.z - z);
        if (d < 40 && c.v < 0.3 && !(c.dwell > 0)) { const s = (stands.get(c.id) || 0) + 1 / 30; stands.set(c.id, s); longest = Math.max(longest, s); } else stands.delete(c.id);
        if (d < q.out && !inside.has(c.id)) { inside.add(c.id); passed++; if (c.bus) buses++; } else if (d > q.out) inside.delete(c.id);
        assert.ok(d > q.dome.at(-2) + 1.2, `${q.name}: ${c.bus ? 'a bus' : 'a car'} ${d.toFixed(1)} m from the middle`);
      }
    }
    all.set(q.name, (all.get(q.name) || 0) + passed);
    assert.ok(longest < 60, `${q.name}: one waited ${longest.toFixed(0)} s (seed ${seed})`);
  }
  for (const [name, n] of all) assert.ok(n >= 10, `${name}: ${n} in seven and a half minutes`);
  assert.ok(buses > 0, 'no bus came by');
});

test('the sign with three arrows in a ring, under "give way", stands at every way into every roundabout and faces the driver', () => {
  assert.ok(SIGN_KINDS > 9 && layout(PROPS).cells.has('sign:9'), 'it is drawn');
  const { lanes, junctions } = buildLanes(NET), ring = new Set(), w = {}, signs = PROPS.roadsigns.filter((s) => s.kind === 9), missing = [];
  for (const l of NET.links) if (l.flags & LINK_FLAGS.roundabout) { ring.add(l.a); ring.add(l.b); }
  assert.ok(ring.size > 40);
  let n = 0;
  for (const A of lanes) {
    const l = NET.links[A.link], j = junctions[A.to];
    if (l.flags & LINK_FLAGS.roundabout || l.kind === 'service' || A.k || !(ring.has(A.to) || j.round)) continue;
    // (a link of a few metres: the lane before it)
    const B = A.len < 6 ? lanes.find((o) => o.to === A.from && o.k === 0 && (elPoint(o, o.len, w), w.dx * (A.pts.at(-2) - A.pts[0]) + w.dz * (A.pts.at(-1) - A.pts[1]) > 0.7 * A.len)) : A;
    if (!B) continue;
    elPoint(B, Math.max(0, B.len - 6), w); n++;
    if (!signs.some((s) => Math.hypot(s.x - w.x, s.z - w.z) < 22 && Math.sin(s.heading) * w.dx - Math.cos(s.heading) * w.dz < -0.4)) missing.push([+w.x.toFixed(0), +w.z.toFixed(0)]);
  }
  assert.ok(n > 45, `${n} ways in`); assert.deepEqual(missing, []);
  for (const s of signs) assert.ok(!PROPS.roadsigns.some((o) => o !== s && Math.hypot(o.x - s.x, o.z - s.z) < 1.5), `two poles at (${s.x}, ${s.z})`);
});

test('seen on the aerial photo as well: "30" on two more streets, and the red cycle strip on both sides of the way out of the Chemin de Bellerive', () => {
  // [middle of the figure, the way it is read]
  for (const [x, z, dx, dz] of [[1001.03, -283.72, -0.99, -0.14], [291.39, -1370.92, -0.85, 0.53]]) assert.ok(markings.glyphs.some((g) => g[0] === '30' && Math.hypot(g[1] - x, g[2] - z) < 0.8 && g[3] * dx + g[4] * dz > 0.95), `no 30 at (${x}, ${z})`);
  const red = markings.lines.filter((l) => l[0] === 3);
  for (const [x, z] of [[-1070.7, 474.8], [-1077, 483.7]]) assert.ok(red.some((l) => { const a = l.slice(5); for (let i = 2; i < a.length; i += 2) { const dx = a[i] - a[i - 2], dz = a[i + 1] - a[i - 1], t = ((x - a[i - 2]) * dx + (z - a[i - 1]) * dz) / (dx * dx + dz * dz); if (t >= 0 && t <= 1 && Math.hypot(a[i - 2] + t * dx - x, a[i - 1] + t * dz - z) < l[1] / 2) return true; } return false; }), `no red at (${x}, ${z})`);
});
